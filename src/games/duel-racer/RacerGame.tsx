// 레이싱 화면: 혼자 연습(설계 §5.5)과 온라인 대국(설계 §6). 물리(Rapier)·3D(Three)·레이스 코드는 여기서만 동적으로 불러온다.
// HUD는 스냅숏을 몇 Hz로만 React 상태에 올린다(매 프레임 setState 금지). 차 그리기는 rAF 루프가 직접 한다.
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import type { RealtimeGameProps, RealtimeResult } from '../ui.ts'
import { CAR_IDS, CARS, COURSE_NAMES, PRACTICE_COURSE_IDS, RANKED_CAR, TICK_HZ, type CarId, type PracticeCourseId } from './constants.ts'
import { courseOfView, loadCar, loadDriftTune, loadPracticeCourse, saveCar, saveDriftTune, savePracticeCourse } from './prefs.ts'
import { DRIFT_DEFAULTS, TUNE_SPECS, driftTune, resetDriftTune, setDriftTune, tuneChanged } from './physics/tune.ts'
import { GAME_KEYS, controlsFrom } from './input.ts'
import type { MatchSession, MatchView } from './match.ts'
import type { Race, RaceSnapshot } from './race.ts'
import type { Scene3D } from './render/scene.ts'
import type { Course } from './course/types.ts'
import { minimapOf } from './render/minimap.ts'
import './racer.css'

type RaceMod = typeof import('./race.ts')
type MatchMod = typeof import('./match.ts')
type MatchProps = Extract<RealtimeGameProps, { mode: 'match' }>
const HUD_MS = 100

/** 틱 → mm:ss.cc */
export function formatTicks(ticks: number): string {
  const cs = Math.max(0, Math.round((ticks / TICK_HZ) * 100))
  const m = Math.floor(cs / 6000)
  const s = Math.floor((cs % 6000) / 100)
  const c = cs % 100
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`
}

export function RacerGame(props: RealtimeGameProps) {
  if (props.mode === 'match') return <MatchGame {...props} />
  return <PracticeGame {...props} />
}

type Drive = {
  keys: MutableRefObject<Set<string>>
  airKeys: MutableRefObject<Set<string>>
  airborneRef: MutableRefObject<boolean>
  press(code: string): void
  release(code: string): void
}

/**
 * 키보드·화면 버튼 입력. 게임 키는 기본 동작(스크롤)을 막고, 포커스를 잃으면 모두 뗀다.
 * 공중에 뜬 뒤 새로 누른 키는 airKeys에도 넣는다(기울기용). Esc는 나가기, R은 복귀.
 */
function useDrive(onExit: () => void, reset: () => void): Drive {
  const keys = useRef(new Set<string>())
  // 공중에 뜬 뒤 새로 누른 키(기울기용). 땅에 닿으면 비운다
  const airKeys = useRef(new Set<string>())
  const airborneRef = useRef(false)
  const exitRef = useRef(onExit)
  exitRef.current = onExit
  const resetRef = useRef(reset)
  resetRef.current = reset

  // 키·화면 버튼: 같은 키 집합을 쓴다. 공중에 뜬 뒤 새로 누른 키는 airKeys에도 넣는다(기울기용).
  const press = useCallback((code: string) => {
    if (airborneRef.current && !keys.current.has(code)) airKeys.current.add(code)
    keys.current.add(code)
  }, [])
  const release = useCallback((code: string) => {
    keys.current.delete(code)
    airKeys.current.delete(code)
  }, [])

  // 키: 게임 키는 기본 동작(스크롤)을 막는다. 포커스를 잃으면 모두 뗀다.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        exitRef.current()
        return
      }
      if (e.code === 'KeyR') {
        resetRef.current()
        return
      }
      if (GAME_KEYS.has(e.code)) {
        e.preventDefault()
        if (!e.repeat) press(e.code)
      }
    }
    const up = (e: KeyboardEvent) => release(e.code)
    const releaseAll = () => {
      keys.current.clear()
      airKeys.current.clear()
    }
    const vis = () => { if (document.visibilityState === 'hidden') releaseAll() }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseAll)
    document.addEventListener('visibilitychange', vis)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseAll)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [press, release])

  return { keys, airKeys, airborneRef, press, release }
}

function PracticeGame({ onExit }: Extract<RealtimeGameProps, { mode: 'practice' }>) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>('loading')
  // 메뉴(맵·차 고르기) → 레이스 시작을 누르면 카운트다운(사용자 요청 2026-11-29)
  const [stage, setStage] = useState<'menu' | 'race'>('menu')
  const stageRef = useRef(stage)
  stageRef.current = stage
  const [hud, setHud] = useState<RaceSnapshot | null>(null)
  const [best, setBest] = useState<number | null>(null)
  const [round, setRound] = useState(0)
  const [course, setCourse] = useState<PracticeCourseId>(loadPracticeCourse)
  const [touch] = useState(isTouchDevice)
  const raceRef = useRef<{ mod: RaceMod; race: Race } | null>(null)
  const sceneRef = useRef<Scene3D | null>(null)
  const [mapCourse, setMapCourse] = useState<Course | null>(null)
  const chooseCourse = useCallback((id: PracticeCourseId) => {
    savePracticeCourse(id)
    setBest(null)
    setCourse(id)
  }, [])
  const [car, setCar] = useState<CarId>(loadCar)
  const chooseCar = useCallback((id: CarId) => {
    saveCar(id)
    setCar(id)
  }, [])
  const reset = useCallback(() => {
    const r = raceRef.current
    if (r) r.mod.requestReset(r.race)
  }, [])
  const { keys, airKeys, airborneRef, press, release } = useDrive(onExit, reset)
  useExitFullscreenOnUnmount(rootRef)
  // 드리프트 조정값(연습 전용, 이 브라우저에 기억)
  useState(() => {
    resetDriftTune()
    setDriftTune(loadDriftTune())
    return 0
  })
  const [tuneOpen, setTuneOpen] = useState(false)

  // 불러오기 → 레이스·장면 만들기 → rAF 루프. round·맵·차가 바뀌면 새로. 메뉴에서는 차를 세워 둔 채 그리기만 한다
  useEffect(() => {
    let alive = true
    let raf = 0
    let scene: Scene3D | null = null
    let lastT: number | null = null
    let lastHud = -Infinity
    let finished = false
    setHud(null)
    ;(async () => {
      let mod: RaceMod
      try {
        const [m, sc, rp] = await Promise.all([import('./race.ts'), import('./render/scene.ts'), import('./physics/rapier.ts')])
        const R = await rp.loadRapier()
        if (!alive) return
        mod = m
        const race = m.createRace(R, course, CARS[car])
        const canvas = canvasRef.current
        if (!canvas) throw new Error('canvas')
        try {
          scene = sc.createScene(canvas, race.course)
        } catch (e) {
          m.disposeRace(race)
          throw e
        }
        sceneRef.current = scene
        scene.setCarModel(car)
        raceRef.current = { mod: m, race }
        setMapCourse(race.course)
      } catch {
        if (alive) setPhase('error')
        return
      }
      if (!alive) return
      setPhase('ready')
      const fit = () => {
        const c = canvasRef.current
        if (c && scene) scene.resize(c.clientWidth || 960, c.clientHeight || 540, window.devicePixelRatio || 1)
      }
      fit()
      window.addEventListener('resize', fit)
      document.addEventListener('fullscreenchange', fit)
      const loop = (t: number) => {
        if (!alive) return
        const r = raceRef.current
        if (!r) return
        // 연습은 프레임당 250ms까지만 흘린다(숨긴 탭은 멈춤). 메뉴에서는 흘리지 않는다
        const ms = lastT === null || stageRef.current !== 'race' ? 0 : Math.min(250, t - lastT) || 0
        lastT = t
        if (stageRef.current === 'race') {
          // 공중이면 방향키가 차 방향·기울기를 조절한다
          const airborne = !mod.snapshot(r.race).car.grounded
          if (!airborne) airKeys.current.clear()
          airborneRef.current = airborne
          mod.advance(r.race, ms, controlsFrom(keys.current, airborne, airKeys.current))
        }
        const snap = mod.snapshot(r.race)
        scene?.draw(snap, r.race.acc ?? 0)
        if (snap.finishTicks !== null && !finished) {
          finished = true
          setBest((b) => (b === null ? snap.finishTicks : Math.min(b, snap.finishTicks!)))
          setHud(snap)
        } else if (t - lastHud >= HUD_MS) {
          lastHud = t
          setHud(snap)
        }
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
      cleanupResize = () => {
        window.removeEventListener('resize', fit)
        document.removeEventListener('fullscreenchange', fit)
      }
    })()
    let cleanupResize = () => {}
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      cleanupResize()
      const r = raceRef.current
      raceRef.current = null
      if (r) r.mod.disposeRace(r.race)
      if (sceneRef.current === scene) sceneRef.current = null
      scene?.dispose()
    }
  }, [round, course, car])

  const startRace = useCallback(() => {
    keys.current.clear()
    setStage('race')
    enterFullscreen(rootRef.current)
  }, [])
  const again = useCallback(() => {
    keys.current.clear()
    setPhase('loading')
    setStage('race')
    setRound((n) => n + 1)
  }, [])
  const toMenu = useCallback(() => {
    keys.current.clear()
    setPhase('loading')
    setStage('menu')
    setRound((n) => n + 1)
  }, [])
  // 메뉴에서 Enter로 시작
  useEffect(() => {
    if (stage !== 'menu' || phase !== 'ready') return
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Enter') startRace() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stage, phase, startRace])

  const snap = hud
  const finishedTicks = snap?.finishTicks ?? null
  const racing = phase === 'ready' && stage === 'race'

  return (
    <div ref={rootRef} className={touch ? (racing ? 'dr dr-touch' : 'dr dr-touch dr-touch-menu') : 'dr'}>
      <div className="dr-stage">
        <canvas ref={canvasRef} className="dr-canvas" aria-label="레이스 화면" />
        {phase === 'loading' && <p className="dr-overlay" role="status">불러오는 중…</p>}
        {phase === 'error' && (
          <div className="dr-overlay" role="alert">
            <p>{LOAD_ERROR}</p>
            <button type="button" className="btn btn-primary" onClick={onExit}>나가기</button>
          </div>
        )}
        {phase === 'ready' && stage === 'menu' && (
          <div className="dr-menu">
            <div className="dr-menu-panel">
              <h2 className="dr-menu-title">레이싱 연습</h2>
              <section className="dr-menu-sec">
                <h3>맵</h3>
                <CoursePicker value={course} onChange={chooseCourse} />
              </section>
              <section className="dr-menu-sec">
                <h3>차</h3>
                <CarPicker value={car} onChange={chooseCar} credit />
              </section>
              <div className="dr-menu-actions">
                <button type="button" className="btn btn-primary dr-start" onClick={startRace}>레이스 시작</button>
                <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
              </div>
            </div>
          </div>
        )}
        {racing && snap && (
          <>
            <RaceHud snap={snap} course={mapCourse} />
            {finishedTicks !== null && (
              <div className="dr-overlay dr-result" role="status">
                <p className="dr-result-title">완주</p>
                <p className="dr-result-time" data-testid="racer-result-time">{formatTicks(finishedTicks)}</p>
                {best !== null && <p className="dr-result-best">이번 최고 <span data-testid="racer-result-best">{formatTicks(best)}</span></p>}
                <div className="dr-result-actions">
                  <button type="button" className="btn btn-primary" onClick={again}>다시 달리기</button>
                  <button type="button" className="btn btn-ghost" onClick={toMenu}>메뉴로</button>
                  <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
                </div>
              </div>
            )}
          </>
        )}
        {racing && !touch && <FullscreenButton target={rootRef} />}
        {racing && <p className="dr-credit">{creditOf(car)}</p>}
      </div>
      {touch && racing && (
        <>
          <div className="dr-corner">
            <button type="button" className="btn btn-ghost" onClick={reset}>복귀</button>
            <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
            <FullscreenButton target={rootRef} inline />
          </div>
          <TouchPad press={press} release={release} />
        </>
      )}
      {!touch && <p className="dr-help">방향키·WASD 운전 · Space 드리프트(오래 버티면 터보) · Shift 니트로 · 공중에서 A/D 방향, W/S 기울기 · R 복귀 · Esc 나가기</p>}
      {!touch && (
        <div className="dr-tune-bar">
          <button type="button" className="btn btn-ghost" aria-expanded={tuneOpen} onClick={() => setTuneOpen((o) => !o)}>드리프트 조정</button>
        </div>
      )}
      {!touch && tuneOpen && <TunePanel snap={racing ? snap : null} />}
    </div>
  )
}

/**
 * 드리프트 조정(연습 전용, 2026-11-29 사용자 요청): 슬라이더를 움직이면 달리는 중에도 바로 물리에 반영된다.
 * 값은 이 브라우저에 기억하고, 값 복사로 글로 보낼 수 있다. 대국은 늘 기본값이다.
 */
function TunePanel({ snap }: { snap: RaceSnapshot | null }) {
  const [, bump] = useState(0)
  const save = () => saveDriftTune(tuneChanged() ? { ...driftTune } : null)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(driftTune))
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  const slip = snap?.car.slipDeg ?? 0
  const level = snap?.car.drift?.level ?? 0
  return (
    <section className="dr-tune" aria-label="드리프트 조정">
      <header className="dr-tune-head">
        <h3>드리프트 조정 <small>연습 전용 · 바로 반영</small></h3>
        <p className="dr-tune-live" data-testid="racer-tune-live">
          {snap?.car.drift ? `미끄럼각 ${Math.round(slip)}° · 터보 ${level}단` : '드리프트 중이 아니에요'}
        </p>
      </header>
      <div className="dr-tune-grid">
        {TUNE_SPECS.map((t) => (
          <label key={t.key} className="dr-tune-row" title={t.hint}>
            <span className="dr-tune-label">{t.label}</span>
            <input
              type="range"
              aria-label={t.label}
              min={t.min}
              max={t.max}
              step={t.step}
              value={driftTune[t.key]}
              onChange={(e) => {
                setDriftTune({ [t.key]: Number(e.target.value) })
                save()
                setCopied(false)
                bump((n) => n + 1)
              }}
            />
            <b className={driftTune[t.key] === DRIFT_DEFAULTS[t.key] ? 'dr-tune-val' : 'dr-tune-val dr-tune-changed'}>{driftTune[t.key]}</b>
            <small className="dr-tune-hint">{t.hint}</small>
          </label>
        ))}
      </div>
      <div className="dr-tune-actions">
        <button type="button" className="btn btn-ghost" onClick={() => { resetDriftTune(); save(); setCopied(false); bump((n) => n + 1) }}>기본값</button>
        <button type="button" className="btn btn-ghost" onClick={() => void copy()}>값 복사</button>
        {copied && <span className="dr-tune-copied">복사했어요</span>}
      </div>
    </section>
  )
}

/** 차 모델 원작자 표기 */
export const creditOf = (id: CarId) => `차 모델: ${CARS[id].credit}`

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void }
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void }
const fullscreenElement = () => document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null

/** 전체화면으로(버튼을 누른 그 순간에만 브라우저가 허락한다). 아이폰 사파리처럼 못 하면 조용히 넘어간다 */
function enterFullscreen(el: HTMLElement | null): void {
  if (!el || fullscreenElement()) return
  const e = el as FsEl
  try {
    if (e.requestFullscreen) void e.requestFullscreen().catch(() => {})
    else e.webkitRequestFullscreen?.()
  } catch {
    /* 못 하면 그대로 */
  }
}

function exitFullscreen(): void {
  try {
    if (document.exitFullscreen) void document.exitFullscreen().catch(() => {})
    else (document as FsDoc).webkitExitFullscreen?.()
  } catch {
    /* 이미 나왔다 */
  }
}

/** 화면을 떠날 때 이 화면이 전체화면이면 나온다 */
function useExitFullscreenOnUnmount(root: MutableRefObject<HTMLDivElement | null>): void {
  useEffect(() => () => {
    if (root.current && fullscreenElement() === root.current) exitFullscreen()
  }, [root])
}

/** 전체화면 켜고 끄기 */
function FullscreenButton({ target, inline = false }: { target: MutableRefObject<HTMLDivElement | null>; inline?: boolean }) {
  const toggle = () => {
    if (fullscreenElement()) exitFullscreen()
    else enterFullscreen(target.current)
  }
  return (
    <button type="button" className={inline ? 'btn btn-ghost' : 'btn btn-ghost dr-fs'} onClick={toggle}>
      전체화면
    </button>
  )
}

/** 연습 맵 고르기(메뉴). 고르면 그 맵으로 새로 만든다 */
function CoursePicker({ value, onChange }: { value: PracticeCourseId; onChange(id: PracticeCourseId): void }) {
  return (
    <div className="dr-courses" role="group" aria-label="맵">
      {PRACTICE_COURSE_IDS.map((id) => (
        <button
          key={id}
          type="button"
          className={id === value ? 'dr-row on' : 'dr-row'}
          aria-label={`맵 ${COURSE_NAMES[id]}`}
          aria-pressed={id === value}
          onClick={() => { if (id !== value) onChange(id) }}
        >
          {COURSE_NAMES[id]}
        </button>
      ))}
    </div>
  )
}

/** FM 능력치처럼 1~20(차 7대 범위 안에서 10~18). 차 성능 차이가 작아(평준화) 숫자 폭도 좁다 */
const rating = (k: number) => Math.round(10 + 8 * k)
/** 능력치 색 단계(FM처럼 높을수록 밝은 초록) */
const ratingTier = (r: number) => (r >= 17 ? 'top' : r >= 14 ? 'good' : r >= 12 ? 'mid' : 'low')

/** 성능 0..1(차 7대 범위 안에서 가장 낮은 차 0, 가장 높은 차 1) */
function statBars(id: CarId): [string, number][] {
  const all = CAR_IDS.map((k) => CARS[k])
  const range = (f: (c: (typeof all)[number]) => number, x: number, inv = false) => {
    const v = all.map(f)
    const lo = Math.min(...v)
    const hi = Math.max(...v)
    const k = hi === lo ? 1 : (x - lo) / (hi - lo)
    return inv ? 1 - k : k
  }
  const c = CARS[id]
  return [
    ['최고 속도', range((q) => q.top, c.top)],
    ['가속', range((q) => q.accel, c.accel, true)],
    ['핸들링', range((q) => q.turn, c.turn)],
    ['니트로', range((q) => q.nitro, c.nitro)],
  ]
}

/** 차 고르기(연습 메뉴, 친선 대국 출발 전). 고른 차의 성격과 성능 막대를 함께 보인다 */
function CarPicker({ value, onChange, credit = false }: { value: CarId; onChange(id: CarId): void; credit?: boolean }) {
  const c = CARS[value]
  return (
    <div className="dr-cars">
      <div className="dr-car-list" role="group" aria-label="차">
        {CAR_IDS.map((id) => (
          <button
            key={id}
            type="button"
            className={id === value ? 'dr-row on' : 'dr-row'}
            aria-label={`차 ${CARS[id].name}`}
            aria-pressed={id === value}
            onClick={() => { if (id !== value) onChange(id) }}
          >
            {CARS[id].name}
          </button>
        ))}
      </div>
      <div className="dr-car-info">
        <p className="dr-car-blurb">{c.blurb}</p>
        <p className="dr-car-top">{Math.round(c.top * 3.6)}km/h · 니트로 {Math.round((c.top + c.nitro) * 3.6)}km/h</p>
        {statBars(value).map(([label, k]) => {
          const r = rating(k)
          return (
            <div key={label} className="dr-stat">
              <span>{label}</span>
              <span className="dr-stat-bar"><span style={{ width: `${Math.round((r / 20) * 100)}%` }} /></span>
              <b className={`dr-rating dr-rating-${ratingTier(r)}`} data-testid="racer-stat-rating">{r}</b>
            </div>
          )
        })}
        {credit && <p className="dr-car-credit">{creditOf(value)}</p>}
      </div>
    </div>
  )
}

/** 미니맵 상자 한 변(SVG 좌표) */
const MAP_SIZE = 120

/** 오른쪽 아래 미니맵: 코스 모양, 내 차(라임), 상대 차 */
function MiniMap({ course, me, opp }: { course: Course; me: { x: number; z: number }; opp: { x: number; z: number } | null }) {
  const map = useMemo(() => minimapOf(course, MAP_SIZE, 10), [course])
  const [mx, my] = map.at(me)
  const o = opp ? map.at(opp) : null
  return (
    <svg className="dr-minimap" data-testid="racer-minimap" viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`} aria-label="지도">
      <path className="dr-minimap-road" d={map.d} />
      {o && <circle className="dr-minimap-opp" data-testid="racer-minimap-opp" cx={o[0]} cy={o[1]} r={4} />}
      <circle className="dr-minimap-me" data-testid="racer-minimap-me" cx={mx} cy={my} r={4.5} />
    </svg>
  )
}

/** 시간·진행 막대(위), 속도·니트로 게이지(왼쪽 아래), 미니맵(오른쪽 아래), 카운트다운·터보·이탈 안내(가운데). 연습과 대국 공용 */
function RaceHud({ snap, oppProgress = null, course = null, oppPos = null }: {
  snap: RaceSnapshot
  oppProgress?: number | null
  course?: Course | null
  oppPos?: { x: number; z: number } | null
}) {
  const gauge = Math.max(0, Math.min(1, snap.nitro.gauge))
  const level = snap.car.drift?.level ?? 0
  return (
    <>
      <div className="dr-top">
        <p className="dr-time" data-testid="racer-time">{formatTicks(Math.max(0, snap.tick))}</p>
        <div className="dr-progress" aria-label="진행">
          <div className="dr-progress-fill" style={{ width: `${Math.round(snap.progress * 100)}%` }} />
          {oppProgress !== null && (
            <span className="dr-progress-opp" data-testid="racer-progress-opp" aria-label="상대 위치" style={{ left: `${Math.round(oppProgress * 100)}%` }} />
          )}
        </div>
      </div>
      <div className="dr-meter">
        <p className="dr-speed"><span data-testid="racer-speed">{Math.round(Math.abs(Number(snap.car.speed)) * 3.6)}</span><small>km/h</small></p>
        <div className={`dr-nitro${snap.nitro.burning ? ' dr-nitro-burn' : ''}${gauge >= 1 ? ' dr-nitro-full' : ''}`} aria-label="니트로">
          <span className="dr-nitro-fill" data-testid="racer-nitro-fill" style={{ width: `${Math.round(gauge * 100)}%` }} />
        </div>
      </div>
      {course?.centerline?.length ? <MiniMap course={course} me={snap.car.pos} opp={oppPos} /> : null}
      {snap.countdown !== null && <p key={snap.countdown} className="dr-countdown" data-testid="racer-countdown">{snap.countdown}</p>}
      {level > 0 && <p className={`dr-turbo dr-turbo-${level}`} data-testid="racer-turbo">터보 {level}</p>}
      {snap.offCourse && <p className="dr-offcourse" role="status">코스로 돌아가요</p>}
    </>
  )
}

const LOAD_ERROR = '이 브라우저에서는 레이스를 열 수 없어요'
/** 상대 차를 그리는 데 쓰는 HUD 갱신 간격과 같은 주기로 연결 상태도 읽는다 */
type MatchHud = { view: MatchView; link: string }

/** 결과 글: 서버 판정(result)이 있으면 그것으로, 없으면 내 기록과 기다림 */
function MatchResult({ view, result, mySeat, names, onExit }: {
  view: MatchView
  result: RealtimeResult | null
  mySeat: 0 | 1
  names: [string, string]
  onExit(): void
}) {
  const other = mySeat === 0 ? 1 : 0
  const time = (t: number | null | undefined) => (typeof t === 'number' && t > 0 ? formatTicks(t) : '미완주')
  let title: string
  let mine: number | null | undefined = view.myFinish
  let theirs: number | null | undefined = view.oppFinish
  if (result?.void) title = '무효가 된 대국이에요'
  else if (result) {
    title = result.winner === null ? '비겼어요' : result.winner === mySeat ? '이겼어요' : '졌어요'
    if (result.scores) {
      mine = result.scores[mySeat]
      theirs = result.scores[other]
    }
  } else title = '결과를 기다리는 중…'
  return (
    <div className="dr-overlay dr-result" role="status">
      <p className="dr-result-title">{title}</p>
      {!result?.void && (
        <>
          <p className="dr-result-best">{names[mySeat]} <span className="dr-match-time" data-testid="racer-my-time">{time(mine)}</span></p>
          {(result || theirs !== undefined) && (
            <p className="dr-result-best">{names[other]} <span className="dr-match-time" data-testid="racer-opp-time">{time(theirs)}</span></p>
          )}
        </>
      )}
      {result && (
        <div className="dr-result-actions">
          <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
        </div>
      )}
    </div>
  )
}

/**
 * 온라인 대국 화면(설계 §6). 서버 시각 기준으로 세션을 따라잡고(프레임 상한 없음), 상대 차·순위·연결 상태를 보인다.
 * 판돈·레이팅·재대결은 플랫폼 결과 카드가 그린다. 나가면(Esc) 레이스를 버리는 것이라 마감 때 미완주로 처리된다.
 */
function MatchGame(props: MatchProps) {
  const { onExit, mySeat, names, startAt, link, report, result } = props
  // 서버가 대국을 시작할 때 정한 맵(로직 view)
  const course = courseOfView(props.view)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>('loading')
  const [hud, setHud] = useState<MatchHud | null>(null)
  const [touch] = useState(isTouchDevice)
  const sessionRef = useRef<{ mod: MatchMod; race: RaceMod; s: MatchSession } | null>(null)
  const [mapCourse, setMapCourse] = useState<Course | null>(null)
  const sceneRef = useRef<Scene3D | null>(null)
  // 친선은 내가 고른 차, 랭크는 두 사람 모두 RANKED_CAR(사용자 요청 2026-11-29)
  const rated = props.rated === true
  // 대국은 늘 기본 드리프트(연습 조정값을 쓰지 않는다)
  useState(() => {
    resetDriftTune()
    return 0
  })
  const [car, setCarState] = useState<CarId>(() => (rated ? RANKED_CAR : loadCar()))
  // 출발 전에 차를 바꾸면 물리 성능·모델을 바꾸고 다음 hello로 상대가 안다
  const chooseCar = useCallback((id: CarId) => {
    const r = sessionRef.current
    if (rated || !r || !r.mod.setMatchCar(r.s, id)) return
    saveCar(id)
    setCarState(id)
    sceneRef.current?.setCarModel(id)
  }, [rated])
  const nowRef = useRef(props.serverNow)
  nowRef.current = props.serverNow
  const reportRef = useRef(report)
  reportRef.current = report
  const reset = useCallback(() => {
    const r = sessionRef.current
    if (r) r.race.requestReset(r.s.race)
  }, [])
  const { keys, airKeys, airborneRef, press, release } = useDrive(onExit, reset)
  useExitFullscreenOnUnmount(rootRef)

  useEffect(() => {
    let alive = true
    let raf = 0
    let scene: Scene3D | null = null
    let lastHud = -Infinity
    let lastOppCar: CarId | null = null
    let cleanupResize = () => {}
    ;(async () => {
      try {
        const [mm, rm, sc, rp] = await Promise.all([
          import('./match.ts'), import('./race.ts'), import('./render/scene.ts'), import('./physics/rapier.ts'),
        ])
        const R = await rp.loadRapier()
        if (!alive) return
        const s = mm.createMatch(R, { mySeat, startAt, link, report: (r) => reportRef.current(r), car, course })
        const canvas = canvasRef.current
        if (!canvas) throw new Error('canvas')
        try {
          scene = sc.createScene(canvas, s.race.course)
        } catch (e) {
          mm.disposeMatch(s)
          throw e
        }
        sceneRef.current = scene
        scene.setCarModel(car)
        sessionRef.current = { mod: mm, race: rm, s }
        setMapCourse(s.race.course)
      } catch {
        if (alive) setPhase('error')
        return
      }
      if (!alive) return
      setPhase('ready')
      const fit = () => {
        const c = canvasRef.current
        if (c && scene) scene.resize(c.clientWidth || 960, c.clientHeight || 540, window.devicePixelRatio || 1)
      }
      fit()
      window.addEventListener('resize', fit)
      cleanupResize = () => window.removeEventListener('resize', fit)
      const loop = (t: number) => {
        if (!alive) return
        const r = sessionRef.current
        if (!r) return
        const before = r.mod.matchView(r.s)
        const airborne = !before.snap.car.grounded
        if (!airborne) airKeys.current.clear()
        airborneRef.current = airborne
        // 서버 시각까지 따라잡는다(대국은 프레임 상한 없음, 설계 §6.3)
        r.mod.stepMatch(r.s, nowRef.current(), controlsFrom(keys.current, airborne, airKeys.current))
        const view = r.mod.matchView(r.s)
        const oppCar = rated ? RANKED_CAR : view.oppCar ?? RANKED_CAR
        if (oppCar !== lastOppCar) {
          lastOppCar = oppCar
          scene?.setOpponentModel(oppCar)
        }
        scene?.setOpponent(view.opponent, view.alpha)
        scene?.draw(view.snap, view.alpha)
        if (t - lastHud >= HUD_MS || view.phase !== before.phase) {
          lastHud = t
          setHud({ view, link: link.status() })
        }
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    })()
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      cleanupResize()
      const r = sessionRef.current
      sessionRef.current = null
      if (r) r.mod.disposeMatch(r.s)
      if (sceneRef.current === scene) sceneRef.current = null
      scene?.dispose()
    }
    // 대국 하나에 세션 하나: 좌석·출발·연결이 바뀌지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mySeat, startAt, link, course])

  const view = hud?.view ?? null
  const other = mySeat === 0 ? 1 : 0
  const done = view?.phase === 'done' || !!result
  // 판정이 나면 화면 전체 터치 배치를 풀어 플랫폼 결과 카드(판돈·레이팅·재대결)가 보이게 한다(최종 리뷰 I6)
  const full = touch && !result

  return (
    <div ref={rootRef} className={full ? 'dr dr-touch' : 'dr'}>
      <div className="dr-stage">
        <canvas ref={canvasRef} className="dr-canvas" aria-label="레이스 화면" />
        {phase === 'loading' && <p className="dr-overlay" role="status">불러오는 중…</p>}
        {phase === 'error' && (
          <div className="dr-overlay" role="alert">
            <p>{LOAD_ERROR}</p>
            <button type="button" className="btn btn-primary" onClick={onExit}>나가기</button>
          </div>
        )}
        {phase === 'ready' && view && (
          view.phase === 'version_mismatch' ? (
            <div className="dr-overlay" role="alert">
              {view.stale ? (
                <>
                  <p>게임이 새로 바뀌었어요. 새로고침해 주세요</p>
                  <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>새로고침</button>
                </>
              ) : (
                <p>상대 화면이 옛 버전이라 이 대국은 무효가 돼요</p>
              )}
            </div>
          ) : (
            <>
              <RaceHud snap={view.snap} oppProgress={view.oppProgress} course={mapCourse} oppPos={view.opponent?.pose.pos ?? null} />
              <div className="dr-opp" aria-label="상대">
                {view.rank !== null && <strong data-testid="racer-rank">{view.rank}위</strong>}
                <span>{`상대 ${names[other]}`}</span>
                <span className="dr-map">{COURSE_NAMES[course]}</span>
                {hud?.link === 'relay' && <span className="dr-warn">연결이 느려요</span>}
              </div>
              {!view.heard && (view.phase === 'waiting' || view.phase === 'countdown') && (
                <p className="dr-wait" role="status">상대 기다리는 중</p>
              )}
              {(view.phase === 'waiting' || view.phase === 'countdown') && (rated
                ? <p className="dr-ranked-car">랭크 대국은 {CARS[RANKED_CAR].name} 고정</p>
                : <CarPicker value={car} onChange={chooseCar} />)}
              {done && <MatchResult view={view} result={result} mySeat={mySeat} names={names} onExit={onExit} />}
            </>
          )
        )}
        {phase === 'ready' && !full && <FullscreenButton target={rootRef} />}
        <p className="dr-credit">{creditOf(car)}</p>
      </div>
      {full && phase === 'ready' && (
        <>
          <div className="dr-corner">
            <button type="button" className="btn btn-ghost" onClick={reset}>복귀</button>
            <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
            <FullscreenButton target={rootRef} inline />
          </div>
          <TouchPad press={press} release={release} />
        </>
      )}
      {!touch && <p className="dr-help">방향키·WASD 운전 · Space 드리프트(오래 버티면 터보) · Shift 니트로 · 공중에서 A/D 방향, W/S 기울기 · R 복귀 · Esc 나가기(레이스를 버리면 미완주)</p>}
    </div>
  )
}

/** 터치 위주 기기인지(손가락이 주 입력). 버튼 패드를 띄운다 */
function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
}

const PAD: { code: string; label: string; text: string; area: string }[] = [
  { code: 'ArrowLeft', label: '왼쪽', text: '◀', area: 'left' },
  { code: 'ArrowRight', label: '오른쪽', text: '▶', area: 'right' },
  { code: 'ShiftLeft', label: '니트로', text: '니트로', area: 'nitro' },
  { code: 'Space', label: '드리프트', text: '드리프트', area: 'drift' },
  { code: 'ArrowDown', label: '브레이크', text: '브레이크', area: 'brake' },
  { code: 'ArrowUp', label: '가속', text: '가속', area: 'gas' },
]

/** 화면 아래 1/3 조작 버튼. 손가락마다 따로 누르고 뗀다(여러 개 동시에) */
function TouchPad({ press, release }: { press(code: string): void; release(code: string): void }) {
  return (
    <div className="dr-pad">
      {PAD.map((b) => (
        <button
          key={b.code}
          type="button"
          aria-label={b.label}
          className={`dr-pad-btn dr-pad-${b.area}`}
          onPointerDown={(e) => {
            e.preventDefault()
            e.currentTarget.setPointerCapture?.(e.pointerId)
            press(b.code)
          }}
          onPointerUp={() => release(b.code)}
          onPointerCancel={() => release(b.code)}
          onLostPointerCapture={() => release(b.code)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {b.text}
        </button>
      ))}
    </div>
  )
}
