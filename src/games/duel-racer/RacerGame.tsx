// 레이싱 화면: 혼자 연습(설계 §5.5)과 온라인 대국(설계 §6). 물리(Rapier)·3D(Three)·레이스 코드는 여기서만 동적으로 불러온다.
// HUD는 스냅숏을 몇 Hz로만 React 상태에 올린다(매 프레임 setState 금지). 차 그리기는 rAF 루프가 직접 한다.
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import type { MultiGameProps, MultiResult, TimeAttackBoard, TimeAttackResult } from '../ui.ts'
import { CAR_IDS, CARS, COURSE_NAMES, COURSE_REV, PRACTICE_COURSE_IDS, RANKED_CAR, TICK_HZ, type CarId, type PracticeCourseId } from './constants.ts'
import { PAINTS, type PaintId } from './render/paint.ts'
import { carsOfView, courseOfView, fixedCarOfView, modeOfView, seedOfView, loadCar, loadPaint, savePaint, loadPracticeCourse, saveCar, saveDriftTune, savePracticeCourse, loadGhostChoice, saveGhostChoice, loadSound, saveSound, type GhostChoice, type SoundPrefs } from './prefs.ts'
import { GHOST_MAX_CHARS, createGhostRecorder, decodeGhost, ghostPose, type Ghost } from './ghost.ts'
import { resetDriftTune } from './physics/tune.ts'
import { controlsFrom, touchCode } from './input.ts'
import { gameKeys, getKeyMap, isCapturing } from './keymap.ts'
import { KeyBinder } from './KeyBinder.tsx'
import { mergeControls, padControls, padEdges, readPad, type PadInput } from './pad.ts'
import type { Controls } from './physics/controls.ts'
import type { ItemsView, MatchSession, MatchView } from './match.ts'
import { ITEM_IDS, STUN_SEC, YELLOW_GAUGE } from './items/constants.ts'
import { ItemIcon } from './items/icons.tsx'
import type { Race, RaceSnapshot } from './race.ts'
import type { Scene3D } from './render/scene.ts'
import type { Course } from './course/types.ts'
import type { RaceAudio } from './audio/synth.ts'
import { minimapOf } from './render/minimap.ts'
import './racer.css'

type RaceMod = typeof import('./race.ts')
type MatchMod = typeof import('./match.ts')
type MatchProps = Extract<MultiGameProps, { mode: 'match' }>
const HUD_MS = 100
/** 출발 직후 "출발!"을 보이는 시간(s) */
const GO_SEC = 0.8

/** 틱 → mm:ss.cc */
export function formatTicks(ticks: number): string {
  const cs = Math.max(0, Math.round((ticks / TICK_HZ) * 100))
  const m = Math.floor(cs / 6000)
  const s = Math.floor((cs % 6000) / 100)
  const c = cs % 100
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`
}

export function RacerGame(props: MultiGameProps) {
  if (props.mode === 'match') return <MatchGame {...props} />
  return <PracticeGame {...props} />
}

type Drive = {
  keys: MutableRefObject<Set<string>>
  airKeys: MutableRefObject<Set<string>>
  airborneRef: MutableRefObject<boolean>
  press(code: string): void
  release(code: string): void
  /** 연결된 게임패드가 있다(도움말·터치 자동 가속 끄기) */
  padOn: boolean
  /** 키보드·화면 버튼과 게임패드를 합친 이번 조작 */
  controls(airborne: boolean, autoGas: boolean): Controls
}

/**
 * 키보드·화면 버튼 입력. 게임 키는 기본 동작(스크롤)을 막고, 포커스를 잃으면 모두 뗀다.
 * 공중에 뜬 뒤 새로 누른 키는 airKeys에도 넣는다(기울기용). Esc는 나가기, R은 복귀.
 */
function useDrive(onExit: () => void, reset: () => void, start: () => void = () => {}): Drive {
  const keys = useRef(new Set<string>())
  // 공중에 뜬 뒤 새로 누른 키(기울기용). 땅에 닿으면 비운다
  const airKeys = useRef(new Set<string>())
  const airborneRef = useRef(false)
  const exitRef = useRef(onExit)
  exitRef.current = onExit
  const resetRef = useRef(reset)
  resetRef.current = reset
  const startRef = useRef(start)
  startRef.current = start
  // 게임패드(2026-12-03): 화면 프레임마다 읽는다. Back 복귀, Start 시작(한 번 누름에 한 번)
  const padRef = useRef<PadInput | null>(null)
  const [padOn, setPadOn] = useState(false)
  useEffect(() => {
    let raf = 0
    let alive = true
    let was = false
    const poll = () => {
      if (!alive) return
      const cur = readPad()
      const e = padEdges(padRef.current, cur, getKeyMap().pad)
      padRef.current = isCapturing() ? null : cur
      if (!!cur !== was) { was = !!cur; setPadOn(was) }
      if (!isCapturing()) {
        if (e.back) resetRef.current()
        if (e.start) startRef.current()
      }
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => { alive = false; cancelAnimationFrame(raf) }
  }, [])
  const controls = useCallback((airborne: boolean, autoGas: boolean): Controls => {
    const pad = padRef.current
    // 패드가 있으면 터치 자동 가속은 끈다(패드로 가속한다)
    const map = getKeyMap()
    return mergeControls(controlsFrom(keys.current, airborne, airKeys.current, autoGas && !pad, map.kb), pad ? padControls(pad, airborne, map.pad) : null)
  }, [])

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
      if (isCapturing()) return // 조작 설정에서 키를 고르는 중
      if (e.code === 'Escape') {
        exitRef.current()
        return
      }
      const map = getKeyMap()
      if (map.kb.reset.includes(e.code)) {
        resetRef.current()
        return
      }
      if (gameKeys(map).has(e.code)) {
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

  return { keys, airKeys, airborneRef, press, release, padOn, controls }
}

/**
 * 레이스 소리(Web Audio 합성). 소리 모듈은 three·Rapier처럼 동적 import()로만 불러 메인 번들에 들어가지 않는다.
 * 첫 사용자 입력에서 소리를 깨우고(자동 재생 정책), 탭이 숨으면 멈춘다. AudioContext가 없으면 조용히 꺼진다.
 */
function useRaceAudio(): { audio: MutableRefObject<RaceAudio | null>; sound: SoundPrefs; setSound(p: SoundPrefs): void } {
  const audio = useRef<RaceAudio | null>(null)
  const [sound, setSoundState] = useState<SoundPrefs>(loadSound)
  const soundRef = useRef(sound)
  soundRef.current = sound
  useEffect(() => {
    let alive = true
    void import('./audio/synth.ts').then((m) => {
      if (alive) audio.current = m.createRaceAudio(soundRef.current)
    }).catch(() => {})
    const unlock = () => audio.current?.unlock()
    const vis = () => audio.current?.setHidden(document.visibilityState === 'hidden')
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', unlock, true)
    window.addEventListener('touchend', unlock, true)
    document.addEventListener('visibilitychange', vis)
    return () => {
      alive = false
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      window.removeEventListener('touchend', unlock, true)
      document.removeEventListener('visibilitychange', vis)
      audio.current?.dispose()
      audio.current = null
    }
  }, [])
  const setSound = useCallback((p: SoundPrefs) => {
    saveSound(p)
    setSoundState(p)
    audio.current?.setPrefs(p)
  }, [])
  return { audio, sound, setSound }
}

function PracticeGame({ onExit, submitTime, board, loadGhost }: Extract<MultiGameProps, { mode: 'practice' }>) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>('loading')
  // 메뉴(맵·차 고르기) → 레이스 시작을 누르면 카운트다운(사용자 요청 2026-11-29)
  const [stage, setStage] = useState<'menu' | 'race'>('menu')
  const stageRef = useRef(stage)
  stageRef.current = stage
  const [hud, setHud] = useState<RaceSnapshot | null>(null)
  const [best, setBest] = useState<number | null>(null)
  // 타임어택 기록 결과(이번 완주): 올리는 중·결과·못 올림·기록 안 남는 차
  const [record, setRecord] = useState<'sending' | TimeAttackResult | 'error' | 'car' | null>(null)
  const submitRef = useRef(submitTime)
  submitRef.current = submitTime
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
  const [paint, setPaint] = useState<PaintId>(loadPaint)
  const choosePaint = useCallback((id: PaintId) => {
    savePaint(id)
    setPaint(id)
    sceneRef.current?.setCarModel(car, id)
  }, [car])
  // 고스트(스피드 개인전, 2026-12-03): 고른 쪽(1위·내 기록) 기록의 주행을 반투명 차로 함께 달린다
  const [ghostWho, setGhostWho] = useState<GhostChoice>(loadGhostChoice)
  const chooseGhost = useCallback((v: GhostChoice) => {
    saveGhostChoice(v)
    setGhostWho(v)
  }, [])
  const [ghost, setGhost] = useState<{ key: string; ghost: Ghost; label: string } | null>(null)
  const ghostRef = useRef(ghost)
  ghostRef.current = ghost
  const avail = ghostAvail(course, board, !!loadGhost)
  const ghostKey = ghostWho !== 'off' && avail[ghostWho] !== null ? `${course}:${ghostWho}:${avail[ghostWho]}` : null
  const loadGhostRef = useRef(loadGhost)
  loadGhostRef.current = loadGhost
  useEffect(() => {
    if (ghostKey === null || ghostWho === 'off') { setGhost(null); return }
    if (ghostRef.current?.key === ghostKey) return
    let alive = true
    setGhost(null)
    void loadGhostRef.current?.(course, ghostWho).then((g) => {
      const parsed = g ? decodeGhost(g.data) : null
      if (alive) setGhost(g && parsed ? { key: ghostKey, ghost: parsed, label: `고스트 ${ghostWho === 'top' ? `1위 ${g.handle}` : '내 기록'} ${formatTicks(g.ticks)}` } : null)
    }).catch(() => { if (alive) setGhost(null) })
    return () => { alive = false }
  }, [ghostKey, ghostWho, course])
  const reset = useCallback(() => {
    const r = raceRef.current
    if (r) r.mod.requestReset(r.race)
  }, [])
  const padStartRef = useRef<() => void>(() => {})
  const { keys, airKeys, airborneRef, press, release, padOn, controls } = useDrive(onExit, reset, () => padStartRef.current())
  useExitFullscreenOnUnmount(rootRef)
  const { audio, sound, setSound } = useRaceAudio()
  // 드리프트는 모두 같은 기본 손맛(조정 패널은 공개 때 뺐다, 2026-11-29). 옛 저장값은 지운다
  useState(() => {
    resetDriftTune()
    saveDriftTune(null)
    return 0
  })

  // 불러오기 → 레이스·장면 만들기 → rAF 루프. round·맵·차가 바뀌면 새로. 메뉴에서는 차를 세워 둔 채 그리기만 한다
  useEffect(() => {
    let alive = true
    let raf = 0
    let scene: Scene3D | null = null
    let lastT: number | null = null
    let lastHud = -Infinity
    let finished = false
    const rec = createGhostRecorder()
    let ghostModel = false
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
        scene.setCarModel(car, loadPaint())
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
        let ctl: Controls | null = null
        if (stageRef.current === 'race') {
          // 공중이면 방향키가 차 방향·기울기를 조절한다
          const airborne = !mod.snapshot(r.race).car.grounded
          if (!airborne) airKeys.current.clear()
          airborneRef.current = airborne
          ctl = controls(airborne, touch)
          mod.advance(r.race, ms, ctl)
        }
        const snap = mod.snapshot(r.race)
        // 소리: 메뉴에서는 이어지는 소리를 끈다. 도착 뒤에는 밟아도 차가 받지 않으니 엔진도 놓은 소리
        const done = snap.finishTicks !== null
        audio.current?.update(ctl ? { snap, throttle: done ? 0 : ctl.throttle, brake: done ? 0 : ctl.brake, top: CARS[car].top } : null)
        const g = stageRef.current === 'race' ? ghostRef.current : null
        if (g && scene) {
          if (!ghostModel) { scene.setOpponentModel(0, RANKED_CAR); ghostModel = true }
          const t = snap.tick + (snap.finishTicks === null ? (r.race.acc ?? 0) : 0)
          const pose = ghostPose(g.ghost, t)
          const ahead = ghostPose(g.ghost, t + 1)
          const speed = Math.hypot(ahead.pos.x - pose.pos.x, ahead.pos.z - pose.pos.z) * TICK_HZ
          scene.setOpponent(0, { pose, prev: pose, fresh: false, speed }, 1)
        } else scene?.setOpponent(0, null, 0)
        if (stageRef.current === 'race' && snap.finishTicks === null) rec.push(snap.tick, snap.car)
        scene?.draw(snap, r.race.acc ?? 0)
        if (snap.finishTicks !== null && !finished) {
          finished = true
          rec.finish(snap.finishTicks, snap.car)
          setBest((b) => (b === null ? snap.finishTicks : Math.min(b, snap.finishTicks!)))
          const send = submitRef.current
          const rev = COURSE_REV[course]
          if (send && rev) {
            // 명전 기록은 랭크 고정 차로만(내 판단, 설계 §2.4)
            if (car !== RANKED_CAR) setRecord('car')
            else {
              setRecord('sending')
              const data = rec.size() >= 2 ? rec.encode() : ''
              send(course, rev, snap.finishTicks, data && data.length <= GHOST_MAX_CHARS ? data : undefined).then((r) => { if (alive) setRecord(r ?? 'error') }).catch(() => { if (alive) setRecord('error') })
            }
          }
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
    setRecord(null)
    setPhase('loading')
    setStage('race')
    setRound((n) => n + 1)
  }, [])
  const toMenu = useCallback(() => {
    keys.current.clear()
    setRecord(null)
    setPhase('loading')
    setStage('menu')
    setRound((n) => n + 1)
  }, [])
  // 조작 설정 패널(2026-12-03)
  const [keysOpen, setKeysOpen] = useState(false)
  // 메뉴에서 Enter로 시작
  useEffect(() => {
    if (stage !== 'menu' || phase !== 'ready' || keysOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Enter' && !isCapturing()) startRace() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stage, phase, startRace])

  const snap = hud
  const finishedTicks = snap?.finishTicks ?? null
  const racing = phase === 'ready' && stage === 'race'
  // 패드 Start: 메뉴에서 레이스 시작, 완주 화면에서 다시 달리기
  padStartRef.current = () => {
    if (phase !== 'ready' || keysOpen) return
    if (stage === 'menu') startRace()
    else if (finishedTicks !== null) again()
  }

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
            {keysOpen ? (
              <div className="dr-menu-panel"><KeyBinder onClose={() => setKeysOpen(false)} /></div>
            ) : (
            <div className="dr-menu-panel">
              <h2 className="dr-menu-title">{submitTime ? '스피드 개인전' : '레이싱 연습'}<span className="dr-menu-sub">{COURSE_NAMES[course]} · {CARS[car].name}</span></h2>
              <section className="dr-menu-sec">
                <h3>맵</h3>
                <CoursePicker value={course} onChange={chooseCourse} />
                {submitTime && <BoardLine course={course} board={board} />}
              </section>
              {submitTime && loadGhost && COURSE_REV[course] && (
                <section className="dr-menu-sec">
                  <h3>고스트</h3>
                  <GhostPicker value={ghostWho} onChange={chooseGhost} avail={avail} />
                </section>
              )}
              <section className="dr-menu-sec">
                <h3>차</h3>
                <CarPicker value={car} onChange={chooseCar} credit />
                <PaintPicker value={paint} onChange={choosePaint} />
              </section>
              <section className="dr-menu-sec">
                <h3>소리</h3>
                <SoundSettings sound={sound} onChange={setSound} />
              </section>
              <div className="dr-menu-actions">
                <button type="button" className="btn btn-primary dr-start" onClick={startRace}>레이스 시작{!touch && <kbd className="dr-key" aria-hidden="true">Enter</kbd>}</button>
                <button type="button" className="btn btn-ghost" onClick={() => setKeysOpen(true)}>조작 설정</button>
                <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
              </div>
            </div>
            )}
          </div>
        )}
        {racing && snap && (
          <>
            <RaceHud snap={snap} course={mapCourse} />
            {ghost && <p className="dr-ghost-tag" data-testid="racer-ghost">{ghost.label}</p>}
            {finishedTicks !== null && (
              <div className="dr-overlay dr-result" role="status">
                <p className="dr-result-title">완주</p>
                <p className="dr-result-time" data-testid="racer-result-time">{formatTicks(finishedTicks)}</p>
                {best !== null && <p className="dr-result-best">이번 최고 <span data-testid="racer-result-best">{formatTicks(best)}</span></p>}
                {record !== null && <p className="dr-result-best" data-testid="racer-record">{recordText(record)}</p>}
                <div className="dr-result-actions">
                  <button type="button" className="btn btn-primary" onClick={again}>다시 달리기</button>
                  <button type="button" className="btn btn-ghost" onClick={toMenu}>메뉴로</button>
                  <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
                </div>
              </div>
            )}
          </>
        )}
        {racing && !touch && (
          <div className="dr-tools">
            <SoundButton sound={sound} onChange={setSound} />
            <FullscreenButton target={rootRef} inline />
          </div>
        )}
        {racing && <p className="dr-credit">{creditOf(car)}</p>}
      </div>
      {touch && racing && (
        <>
          <div className="dr-corner">
            <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
            <SoundButton sound={sound} onChange={setSound} />
            <FullscreenButton target={rootRef} inline />
          </div>
          <TouchPad press={press} release={release} onReset={reset} />
        </>
      )}
      {!touch && <p className="dr-help">방향키·WASD 운전 · Space 드리프트(오래 버티면 터보) · Shift 니트로 · 공중에서 A/D 옆으로, W/S 빠르게·느리게(차는 스스로 수평) · R 복귀 · Esc 나가기 · 키는 메뉴의 조작 설정에서 바꿀 수 있습니다</p>}
      {padOn && <p className="dr-help">{padHelp('speed', true)}</p>}
    </div>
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

/** 소리 켜기·전체 음량·엔진 음량(연습 메뉴, 레이스 중 소리 버튼 판) */
function SoundSettings({ sound, onChange }: { sound: SoundPrefs; onChange(p: SoundPrefs): void }) {
  const slider = (key: 'volume' | 'engine', label: string) => (
    <label className="dr-sound-row">
      <span>{label}</span>
      <input
        type="range" min={0} max={100} step={1} aria-label={label} disabled={!sound.on}
        value={Math.round(sound[key] * 100)}
        onChange={(e) => onChange({ ...sound, [key]: Number(e.currentTarget.value) / 100 })}
      />
    </label>
  )
  return (
    <div className="dr-sound" role="group" aria-label="소리">
      <button type="button" aria-pressed={sound.on} className={`btn btn-ghost btn-sm dr-ghost${sound.on ? ' is-on' : ''}`} onClick={() => onChange({ ...sound, on: !sound.on })}>
        {sound.on ? '소리 켜짐' : '소리 꺼짐'}
      </button>
      {slider('volume', '전체 음량')}
      {slider('engine', '엔진 소리')}
    </div>
  )
}

/** 레이스 중 소리 버튼: 누르면 소리 설정 판이 열린다 */
function SoundButton({ sound, onChange }: { sound: SoundPrefs; onChange(p: SoundPrefs): void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="dr-snd">
      <button type="button" className="btn btn-ghost" aria-expanded={open} aria-label="소리 설정" onClick={() => setOpen((o) => !o)}>
        {sound.on ? '소리' : '소리 끔'}
      </button>
      {open && <div className="dr-snd-panel"><SoundSettings sound={sound} onChange={onChange} /></div>}
    </div>
  )
}

/** 맵 카드 그림: 위에서 본 코스 모양(SVG path)과 길이(km). 코스 데이터는 메뉴가 뜬 뒤 따로 불러온다 */
type CourseThumb = { d: string; start: [number, number]; km: number }
const THUMB = 56
function useCourseThumbs(): Partial<Record<PracticeCourseId, CourseThumb>> {
  const [thumbs, setThumbs] = useState<Partial<Record<PracticeCourseId, CourseThumb>>>({})
  useEffect(() => {
    let alive = true
    void import('./course/index.ts').then(({ getCourse, arcLength }) => {
      if (!alive) return
      const out: Partial<Record<PracticeCourseId, CourseThumb>> = {}
      for (const id of PRACTICE_COURSE_IDS) {
        const c = getCourse(id)
        const mm = minimapOf(c, THUMB, 5)
        const s = arcLength(c)
        out[id] = { d: mm.d, start: mm.at(c.centerline[0]), km: s[s.length - 1] / 1000 }
      }
      setThumbs(out)
    }).catch(() => {})
    return () => { alive = false }
  }, [])
  return thumbs
}

/** 연습 맵 고르기(메뉴): 코스 모양 카드. 고르면 그 맵으로 새로 만든다 */
function CoursePicker({ value, onChange }: { value: PracticeCourseId; onChange(id: PracticeCourseId): void }) {
  const thumbs = useCourseThumbs()
  return (
    <div className="dr-courses" role="group" aria-label="맵">
      {PRACTICE_COURSE_IDS.map((id) => {
        const t = thumbs[id]
        return (
          <button
            key={id}
            type="button"
            className={id === value ? 'dr-course on' : 'dr-course'}
            aria-label={`맵 ${COURSE_NAMES[id]}`}
            aria-pressed={id === value}
            onClick={() => { if (id !== value) onChange(id) }}
          >
            <svg className="dr-course-map" viewBox={`0 0 ${THUMB} ${THUMB}`} aria-hidden="true">
              {t && <path className="dr-course-road" d={t.d} />}
              {t && <circle className="dr-course-start" cx={t.start[0]} cy={t.start[1]} r={3} />}
            </svg>
            <span className="dr-course-name">{COURSE_NAMES[id]}</span>
            <span className="dr-course-len">{t ? `${t.km.toFixed(1)}km` : '\u00a0'}</span>
          </button>
        )
      })}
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
/** 차 색 고르기(2026-11-30): 동그란 색 칸. 기본은 원래 모델 색 */
function PaintPicker({ value, onChange, floating = false }: { value: PaintId; onChange(id: PaintId): void; floating?: boolean }) {
  return (
    <div className={floating ? 'dr-paints dr-paints-float' : 'dr-paints'} role="group" aria-label="색">
      {PAINTS.map((p) => (
        <button
          key={p.id}
          type="button"
          aria-label={`색 ${p.label}`}
          aria-pressed={value === p.id}
          title={p.label}
          className={`dr-paint${value === p.id ? ' is-on' : ''}${p.id === 'stock' ? ' dr-paint-stock' : ''}`}
          style={{ background: p.swatch }}
          onClick={() => onChange(p.id)}
        />
      ))}
    </div>
  )
}

export function CarPicker({ value, onChange, credit = false }: { value: CarId; onChange(id: CarId): void; credit?: boolean }) {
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
/** 상대 하나의 HUD 표시: 진행도(0..1)와 위치(지도 점) */
type HudOpp = { seat: number; progress: number | null; pos: { x: number; z: number } | null }

function MiniMap({ course, me, opps }: { course: Course; me: { x: number; z: number }; opps: HudOpp[] }) {
  const map = useMemo(() => minimapOf(course, MAP_SIZE, 10), [course])
  const [mx, my] = map.at(me)
  return (
    <svg className="dr-minimap" data-testid="racer-minimap" viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`} aria-label="지도">
      <path className="dr-minimap-road" d={map.d} />
      {opps.map((o) => {
        if (!o.pos) return null
        const [x, y] = map.at(o.pos)
        return <circle key={o.seat} className="dr-minimap-opp" data-testid="racer-minimap-opp" cx={x} cy={y} r={4} />
      })}
      <circle className="dr-minimap-me" data-testid="racer-minimap-me" cx={mx} cy={my} r={4.5} />
    </svg>
  )
}

/** 시간·진행 막대(위), 속도·니트로 게이지(왼쪽 아래), 미니맵(오른쪽 아래), 카운트다운·터보·이탈 안내(가운데). 연습과 대국 공용 */
function RaceHud({ snap, course = null, opps = [], noNitro = false }: {
  snap: RaceSnapshot
  course?: Course | null
  opps?: HudOpp[]
  /** 아이템전: 니트로 게이지를 숨긴다 */
  noNitro?: boolean
}) {
  const gauge = Math.max(0, Math.min(1, snap.nitro.gauge))
  const level = snap.car.drift?.level ?? 0
  return (
    <>
      <div className="dr-top">
        <p className="dr-time" data-testid="racer-time">{formatTicks(Math.max(0, snap.tick))}</p>
        <div className="dr-progress" aria-label="진행">
          <div className="dr-progress-fill" style={{ width: `${Math.round(snap.progress * 100)}%` }} />
          {opps.map((o) => o.progress !== null && (
            <span key={o.seat} className="dr-progress-opp" data-testid="racer-progress-opp" aria-label="상대 위치" style={{ left: `${Math.round(o.progress * 100)}%` }} />
          ))}
        </div>
      </div>
      <div className="dr-meter">
        <p className="dr-speed"><span data-testid="racer-speed">{Math.round(Math.abs(Number(snap.car.speed)) * 3.6)}</span><small>km/h</small></p>
        {!noNitro && (
          <div className={`dr-nitro${snap.nitro.burning ? ' dr-nitro-burn' : ''}${gauge >= 1 ? ' dr-nitro-full' : ''}`} aria-label="니트로">
            <span className="dr-nitro-fill" data-testid="racer-nitro-fill" style={{ width: `${Math.round(gauge * 100)}%` }} />
          </div>
        )}
      </div>
      {course?.centerline?.length ? <MiniMap course={course} me={snap.car.pos} opps={opps} /> : null}
      {snap.countdown !== null && <p key={snap.countdown} className={`dr-countdown dr-count-${Math.min(3, snap.countdown)}`} data-testid="racer-countdown">{snap.countdown}</p>}
      {snap.countdown === null && snap.finishTicks === null && snap.tick >= 0 && snap.tick < TICK_HZ * GO_SEC && <p key="go" className="dr-countdown dr-go" data-testid="racer-go">출발!</p>}
      {level > 0 && <p className={`dr-turbo dr-turbo-${level}`} data-testid="racer-turbo">터보 {level}</p>}
      {snap.offCourse && !snap.respawn && <p className="dr-offcourse" role="status">코스로 돌아갑니다</p>}
      {snap.respawn ? <p className="dr-offcourse" role="status" data-testid="racer-respawn">복귀 중 {snap.respawn.toFixed(1)}</p> : null}
    </>
  )
}

/** 타임어택 결과 한 줄 */
function recordText(r: 'sending' | TimeAttackResult | 'error' | 'car'): string {
  if (r === 'sending') return '기록 올리는 중…'
  if (r === 'error') return '기록을 올리지 못했습니다'
  if (r === 'car') return `기록은 ${CARS[RANKED_CAR].name}로 달릴 때만 남습니다`
  return r.improved ? '신기록!' : `내 최고 ${formatTicks(r.best)}`
}

/** 고른 맵에서 고를 수 있는 고스트(그 기록 틱, 없으면 null). 틱은 고스트가 바뀌었는지 알아보는 데도 쓴다 */
function ghostAvail(course: string, board: TimeAttackBoard | undefined, can: boolean): Record<'top' | 'mine', number | null> {
  const b = can && COURSE_REV[course] ? board?.find((x) => x.course === course) : undefined
  return {
    top: b?.top?.ghost ? b.top.ticks : null,
    mine: b?.mine && b.mineGhost ? b.mine : null,
  }
}

const GHOST_CHOICES: { id: GhostChoice; label: string }[] = [{ id: 'off', label: '끄기' }, { id: 'top', label: '1위' }, { id: 'mine', label: '내 기록' }]

function GhostPicker({ value, onChange, avail }: { value: GhostChoice; onChange(v: GhostChoice): void; avail: Record<'top' | 'mine', number | null> }) {
  const none = avail.top === null && avail.mine === null
  // 고른 쪽 고스트가 이 맵에 없으면 끄기로 보인다(고른 값은 다른 맵을 위해 그대로 둔다)
  const shown: GhostChoice = value !== 'off' && avail[value] === null ? 'off' : value
  return (
    <>
      <div className="dr-ghosts" role="group" aria-label="고스트">
        {GHOST_CHOICES.map((c) => {
          const off = c.id !== 'off' && avail[c.id] === null
          return (
            <button key={c.id} type="button" aria-label={`고스트 ${c.label}`} aria-pressed={shown === c.id} disabled={off}
              className={`btn btn-ghost btn-sm dr-ghost${shown === c.id ? ' is-on' : ''}`} onClick={() => onChange(c.id)}>
              {c.label}
            </button>
          )
        })}
      </div>
      {none && <p className="dr-board">이 맵은 아직 고스트가 없습니다. 기록을 세우면 생깁니다</p>}
    </>
  )
}

/** 메뉴의 고른 코스 기록: 1위와 내 기록 */
function BoardLine({ course, board }: { course: string; board?: TimeAttackBoard }) {
  if (!COURSE_REV[course]) return <p className="dr-board" data-testid="racer-board">이 맵은 기록이 없습니다</p>
  const b = board?.find((x) => x.course === course)
  const top = b?.top ? `1위 ${b.top.handle} ${formatTicks(b.top.ticks)}` : '아직 기록 없음'
  const mine = b?.mine ? ` · 내 기록 ${formatTicks(b.mine)}` : ''
  return <p className="dr-board" data-testid="racer-board">{top}{mine}</p>
}

/** 게임패드 도움말 한 줄(pad.ts 배치) */
function padHelp(mode: string, practice: boolean): string {
  const x = mode === 'item' ? 'X·Y 아이템 1·2번 칸' : 'X 니트로'
  return `패드: RT·A 가속 · LT·B 브레이크 · 스틱·십자키 조향 · RB·LB 드리프트 · ${x} · Back 복귀${practice ? ' · Start 시작·다시 달리기' : ''}`
}

const LOAD_ERROR = '이 브라우저에서는 레이스를 열 수 없습니다'
/** 그릴 상대 차 칸 수(render/scene.ts OPP_MAX와 같다. scene은 레이스 화면에서만 불러오므로 값을 따로 둔다) */
const OPP_SLOTS = 5
/** 추격 부스트 가득일 때 최고 속도 증가(km/h, physics/car.ts DRAFT_SPEED 4m/s) */
const DRAFT_KMH = 14
/** 이름표를 보이는 최대 거리(m) */
const TAG_MAX_DIST = 160
/** 상대 차를 그리는 데 쓰는 HUD 갱신 간격과 같은 주기로 연결 상태도 읽는다 */
type MatchHud = { view: MatchView; link: string }

/** 칸 하나: 아이콘과 남은 횟수·노란 부스터 게이지. 룰렛 중이면 아이콘이 돌아간다 */
function SlotBox({ slot, spin, big }: { slot: ItemsView['slots'][number] | null; spin: number | null; big: boolean }) {
  const key = big ? 'Z' : 'X'
  const size = big ? 40 : 28
  return (
    <span className={`dr-slot${big ? ' dr-slot-big' : ''}`} data-testid={big ? 'racer-slot-0' : 'racer-slot-1'}>
      {spin !== null ? (
        <span className="dr-slot-spin" aria-label="뽑는 중"><ItemIcon item={ITEM_IDS[Math.floor(spin * 24) % ITEM_IDS.length]} size={size} /></span>
      ) : slot ? (
        <>
          <ItemIcon item={slot.item} size={size} />
          {slot.item === 'yellow'
            ? <span className="dr-item-gauge"><span style={{ width: `${Math.round((slot.gauge / YELLOW_GAUGE) * 100)}%` }} /></span>
            : slot.max > 1 && <span className="dr-slot-uses">×{slot.uses}</span>}
        </>
      ) : (
        <span className="dr-slot-empty" aria-label="빈 칸" />
      )}
      <span className="dr-slot-key" aria-hidden="true">{key}</span>
    </span>
  )
}

/** 아이템전 칸(위 가운데): 칸 2개(앞 칸이 크고 먼저 쓴다), 기어 수, 기절·빙결·실드 등 상태 */
function ItemHud({ items }: { items: ItemsView }) {
  const [a, b] = items.slots
  // 룰렛은 비어 있는 첫 칸에서 돈다
  const spinAt = items.roulette === null ? -1 : items.slots.length
  return (
    <>
      <div className="dr-item" data-testid="racer-item" aria-label="아이템">
        <SlotBox slot={a ?? null} spin={spinAt === 0 ? items.roulette : null} big />
        <SlotBox slot={b ?? null} spin={spinAt === 1 ? items.roulette : null} big={false} />
        <span className="dr-item-gears" data-testid="racer-gears" aria-label={`기어 ${items.gears}`}>
          <ItemIcon item="gear" size={18} />{items.gears}
        </span>
      </div>
      {items.lock && (
        <p className={`dr-item-lock dr-item-${items.lock}`} role="status" data-testid="racer-lock">
          {items.lock === 'stun' ? '기절!' : '얼음!'} {items.lockLeft.toFixed(1)}
        </p>
      )}
      {items.shield > 0 && <p className="dr-item-shield" data-testid="racer-shield">실드 {items.shield.toFixed(1)}</p>}
      {items.cat > 0 && <p className="dr-item-shield dr-item-cat" data-testid="racer-cat">로봇고양이 돌진! {items.cat.toFixed(1)}</p>}
      {items.invert > 0 && <p className="dr-item-invert" role="status" data-testid="racer-invert">좌우 반대! {items.invert.toFixed(1)}</p>}
      {items.warn && (
        <p className="dr-item-warn" role="alert" data-testid="racer-warn" aria-label={`경고: ${items.warn.kind}`}>
          <span className="dr-item-warn-mark">!</span>
          {items.warn.kind === 'rocket' || items.warn.kind === 'drone' || items.warn.kind === 'ice' || items.warn.kind === 'bow' || items.warn.kind === 'orb' || items.warn.kind === 'bomb'
            ? <ItemIcon item={items.warn.kind} size={26} /> : null}
          <span>{Math.round(items.warn.dist)}m</span>
        </p>
      )}
      {(items.slip > 0.05 || items.slipFired) && (
        <p className={`dr-item-slip${items.slipFired ? ' dr-item-slip-on' : ''}`} data-testid="racer-slip">
          {items.slipFired ? '슬립스트림!' : <span className="dr-item-gauge"><span style={{ width: `${Math.round(items.slip * 100)}%` }} /></span>}
        </p>
      )}
      {items.blind > 0 && <div className="dr-item-blind" data-testid="racer-blind" aria-label="갈매기에 가려짐"><span>갈매기!</span></div>}
    </>
  )
}

/** 결과 글: 서버 판정(result)이 있으면 등수표(기록·받은 JWD), 없으면 내 기록과 기다림 */
function MatchResult({ view, result, mySeat, names, onExit }: {
  view: MatchView
  result: MultiResult | null
  mySeat: number
  names: string[]
  onExit(): void
}) {
  const time = (t: number | null | undefined) => (typeof t === 'number' && t > 0 ? formatTicks(t) : '미완주')
  if (!result) {
    return (
      <div className="dr-overlay dr-result" role="status">
        <p className="dr-result-title">결과를 기다리는 중…</p>
        <p className="dr-result-best">{names[mySeat]} <span className="dr-match-time" data-testid="racer-my-time">{time(view.myFinish)}</span></p>
      </div>
    )
  }
  // 기록 순(미완주는 뒤)
  const rows = names.map((name, seat) => ({ seat, name, ticks: result.ticks[seat] ?? null, gold: result.gold[seat] ?? 0 }))
    .sort((a, b) => (a.ticks ?? Infinity) - (b.ticks ?? Infinity) || a.seat - b.seat)
  return (
    <div className="dr-overlay dr-result" role="status">
      <p className="dr-result-title">{result.void ? '무효가 된 판입니다' : '결과'}</p>
      {!result.void && (
        <ol className="dr-result-list" data-testid="racer-results">
          {rows.map((r) => (
            <li key={r.seat} className={r.seat === mySeat ? 'dr-result-me' : undefined}>
              <span>{r.name}</span>
              <span className="dr-match-time">{time(r.ticks)}</span>
              {r.gold > 0 && <span className="dr-result-gold">+{r.gold.toLocaleString('ko-KR')} JWD</span>}
            </li>
          ))}
        </ol>
      )}
      <div className="dr-result-actions">
        <button type="button" className="btn btn-primary" onClick={onExit}>방으로</button>
      </div>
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
  // 스피드전·아이템전과 아이템 뽑기 씨앗(아이템전 설계 §3)
  const mode = modeOfView(props.view)
  const seed = seedOfView(props.view)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>('loading')
  const [hud, setHud] = useState<MatchHud | null>(null)
  const [touch] = useState(isTouchDevice)
  const sessionRef = useRef<{ mod: MatchMod; race: RaceMod; s: MatchSession } | null>(null)
  const [mapCourse, setMapCourse] = useState<Course | null>(null)
  const sceneRef = useRef<Scene3D | null>(null)
  // 이름표(2026-11-30): 프레임마다 장면이 알려 준 자리로 직접 옮긴다(React 갱신 없이)
  const tagRefs = useRef<(HTMLSpanElement | null)[]>([])
  // 방 설정이 고정이면 모두 그 차(사용자 요청 2026-11-29). 고르기 단계(2026-12-08)부터는 좌석마다 방에서 고른 차로 정해져 온다
  const roomCar = fixedCarOfView(props.view)
  const seatCars = carsOfView(props.view)
  const fixed = seatCars[mySeat] ?? roomCar
  // 대국은 늘 기본 드리프트(연습 조정값을 쓰지 않는다)
  useState(() => {
    resetDriftTune()
    return 0
  })
  const [car, setCarState] = useState<CarId>(() => fixed ?? loadCar())
  const carRef = useRef(car)
  carRef.current = car
  // 출발 전에 차를 바꾸면 물리 성능·모델을 바꾸고 다음 hello로 상대가 안다
  const chooseCar = useCallback((id: CarId) => {
    const r = sessionRef.current
    if (fixed || !r || !r.mod.setMatchCar(r.s, id)) return
    saveCar(id)
    setCarState(id)
    sceneRef.current?.setCarModel(id, paintRef.current)
  }, [fixed])
  const [paint, setPaintState] = useState<PaintId>(loadPaint)
  const paintRef = useRef(paint)
  paintRef.current = paint
  const choosePaint = useCallback((id: PaintId) => {
    const r = sessionRef.current
    if (!r || !r.mod.setMatchPaint(r.s, id)) return
    savePaint(id)
    setPaintState(id)
    sceneRef.current?.setCarModel(r.s.opts.car, id)
  }, [])
  const nowRef = useRef(props.serverNow)
  nowRef.current = props.serverNow
  const reportRef = useRef(report)
  reportRef.current = report
  const reset = useCallback(() => {
    const r = sessionRef.current
    if (r) r.race.requestReset(r.s.race)
  }, [])
  const { airKeys, airborneRef, press, release, padOn, controls } = useDrive(onExit, reset)
  useExitFullscreenOnUnmount(rootRef)
  const { audio, sound, setSound } = useRaceAudio()

  useEffect(() => {
    let alive = true
    let raf = 0
    let scene: Scene3D | null = null
    let lastHud = -Infinity
    const lastOppCar: (string | null)[] = []
    let lastBump = 0
    const reduceMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let cleanupResize = () => {}
    ;(async () => {
      try {
        const [mm, rm, sc, rp] = await Promise.all([
          import('./match.ts'), import('./race.ts'), import('./render/scene.ts'), import('./physics/rapier.ts'),
        ])
        const R = await rp.loadRapier()
        if (!alive) return
        const s = mm.createMatch(R, { mySeat, seats: names.length, startAt, link, report: (r) => reportRef.current(r), car, paint, course, mode, seed })
        const canvas = canvasRef.current
        if (!canvas) throw new Error('canvas')
        try {
          scene = sc.createScene(canvas, s.race.course)
        } catch (e) {
          mm.disposeMatch(s)
          throw e
        }
        sceneRef.current = scene
        scene.setCarModel(car, loadPaint())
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
        const ctl = controls(airborne, touch)
        r.mod.stepMatch(r.s, nowRef.current(), ctl)
        const view = r.mod.matchView(r.s)
        // 소리: 내 차·아이템·상대 엔진(거리·방향). 옛 버전 판은 조용히
        const finished = view.snap.finishTicks !== null
        audio.current?.update(view.phase === 'version_mismatch' ? null : {
          snap: view.snap, throttle: finished ? 0 : ctl.throttle, brake: finished ? 0 : ctl.brake, top: CARS[fixed ?? carRef.current].top,
          items: view.items, opps: view.opponents,
        })
        // 상대 차와 새로 부딪혔으면 카메라를 잠깐 흔든다(움직임 줄이기 설정이면 흔들지 않는다)
        if (view.bump.n !== lastBump) {
          lastBump = view.bump.n
          if (!reduceMotion) scene?.bump(view.bump.dv)
        }
        for (let i = 0; i < OPP_SLOTS; i++) {
          const o = view.opponents[i]
          if (!o) { scene?.setOpponent(i, null, view.alpha); continue }
          const oc = seatCars[o.seat] ?? roomCar ?? o.car ?? RANKED_CAR
          const look = `${oc}:${o.paint ?? 'stock'}`
          if (look !== lastOppCar[i]) {
            lastOppCar[i] = look
            scene?.setOpponentModel(i, oc, o.paint ?? 'stock')
          }
          scene?.setOpponent(i, o.view, view.alpha)
        }
        if (view.items) {
          const it = view.items
          scene?.setItems({ boxes: it.boxes, objects: it.objects, blasts: it.blasts }, [
            { pos: view.snap.car.pos, stun: it.lock === 'stun', freeze: it.lock === 'freeze', shield: it.shield > 0, cat: it.cat > 0 },
            ...view.opponents.slice(0, OPP_SLOTS).map((o) => o.view?.fresh ? { pos: o.view.pose.pos, stun: o.view.stun, freeze: o.view.freeze, shield: o.view.shield, cat: o.view.cat } : null),
          ])
          // 기절: 차 모델만 한 바퀴 돈다(나는 남은 시간으로, 상대는 기절 비트가 켜진 동안 시계로)
          const spinOf = (left: number) => (left > 0 ? (1 - left / STUN_SEC) * Math.PI * 2 : 0)
          scene?.setSpin(0, it.lock === 'stun' ? spinOf(it.lockLeft) : 0)
          view.opponents.slice(0, OPP_SLOTS).forEach((o, i) => scene?.setSpin(i + 1, o.view?.stun ? (performance.now() / 1000) * Math.PI * 2 / STUN_SEC : 0))
        }
        scene?.draw(view.snap, view.alpha)
        for (let i = 0; i < OPP_SLOTS; i++) {
          const el = tagRefs.current[i]
          if (!el) continue
          const at = view.opponents[i] ? scene?.labelAt(i) : null
          if (!at || at.dist > TAG_MAX_DIST) { el.style.display = 'none'; continue }
          el.style.display = ''
          el.style.left = `${(at.x * 100).toFixed(2)}%`
          el.style.top = `${(at.y * 100).toFixed(2)}%`
          el.style.opacity = String(Math.max(0.35, 1 - at.dist / TAG_MAX_DIST))
        }
        if (t - lastHud >= HUD_MS || view.phase !== before.phase) {
          lastHud = t
          setHud({ view, link: names.some((_, seat) => seat !== mySeat && link.status(seat) === 'relay') ? 'relay' : 'ok' })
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
                  <p>게임이 새로 바뀌었습니다. 새로고침해 주세요</p>
                  <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>새로고침</button>
                </>
              ) : (
                <p>상대 화면이 옛 버전이라 이 대국은 무효가 됩니다</p>
              )}
            </div>
          ) : (
            <>
              <div className="dr-tags" aria-hidden="true">
                {view.opponents.slice(0, OPP_SLOTS).map((o, i) => (
                  <span key={o.seat} ref={(el) => { tagRefs.current[i] = el }} className="dr-tag" data-testid="racer-tag" style={{ display: 'none' }}>{names[o.seat]}</span>
                ))}
              </div>
              <RaceHud snap={view.snap} course={mapCourse} noNitro={mode === 'item'} opps={view.opponents.map((o) => ({ seat: o.seat, progress: o.progress, pos: o.view?.pose.pos ?? null }))} />
              {view.items && view.phase !== 'waiting' && <ItemHud items={view.items} />}
              <div className="dr-opp" aria-label="상대">
                {view.rank !== null && <strong data-testid="racer-rank">{view.rank}/{view.field}위</strong>}
                <span>{`${view.field}명`}</span>
                <span className="dr-map">{COURSE_NAMES[course]}{mode === 'item' ? ' · 아이템전' : ''}</span>
                {hud?.link === 'relay' && <span className="dr-warn">연결이 느립니다</span>}
              </div>
              {view.draft > 0.1 && view.phase === 'racing' && <p className="dr-draft" data-testid="racer-draft">추격 부스트 +{Math.round(view.draft * DRAFT_KMH)}km/h</p>}
              {!view.heard && (view.phase === 'waiting' || view.phase === 'countdown') && (
                <p className="dr-wait" role="status">다른 사람 기다리는 중</p>
              )}
              {(view.phase === 'waiting' || view.phase === 'countdown') && (fixed
                ? <p className="dr-ranked-car">{roomCar ? `이 방은 ${CARS[fixed].name} 고정` : `내 차 ${CARS[fixed].name}`}</p>
                : <CarPicker value={car} onChange={chooseCar} />)}
              {(view.phase === 'waiting' || view.phase === 'countdown') && <PaintPicker value={paint} onChange={choosePaint} floating />}
              {done && <MatchResult view={view} result={result} mySeat={mySeat} names={names} onExit={onExit} />}
            </>
          )
        )}
        {phase === 'ready' && !full && (
          <div className="dr-tools">
            <SoundButton sound={sound} onChange={setSound} />
            <FullscreenButton target={rootRef} inline />
          </div>
        )}
        <p className="dr-credit">{creditOf(car)}</p>
      </div>
      {full && phase === 'ready' && (
        <>
          <div className="dr-corner">
            <button type="button" className="btn btn-ghost" onClick={onExit}>나가기</button>
            <SoundButton sound={sound} onChange={setSound} />
            <FullscreenButton target={rootRef} inline />
          </div>
          <TouchPad press={press} release={release} onReset={reset} item={mode === 'item'} />
        </>
      )}
      {!touch && <p className="dr-help">방향키·WASD 운전 · Space 드리프트(오래 버티면 터보) · {mode === 'item' ? 'Z·X 아이템 1·2번 칸(바나나는 길게 눌렀다 떼면 앞으로)' : 'Shift 니트로'} · 공중에서 A/D 옆으로, W/S 빠르게·느리게(차는 스스로 수평) · R 복귀 · Esc 나가기(레이스를 버리면 미완주)</p>}
      {padOn && <p className="dr-help">{padHelp(mode, false)}</p>}
    </div>
  )
}

/** 터치 위주 기기인지(손가락이 주 입력). 버튼 패드를 띄운다 */
function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
}

/** 누르고 있는 동안만 켜지는 버튼(카트라이더 러쉬플러스 배치, 2026-11-29). 가속 버튼은 없다: 터치는 자동 가속 */
const PAD: { code: string; label: string; text: string; area: string }[] = [
  { code: touchCode('left'), label: '왼쪽', text: '‹', area: 'left' },
  { code: touchCode('right'), label: '오른쪽', text: '›', area: 'right' },
  { code: touchCode('down'), label: '브레이크', text: '브레이크', area: 'brake' },
  { code: touchCode('nitro'), label: '니트로', text: 'N₂O', area: 'nitro' },
  { code: touchCode('drift'), label: '드리프트', text: 'DRIFT', area: 'drift' },
]

/** 아이템전: 니트로 자리에 1번 칸, 그 옆에 2번 칸 버튼(2026-12-03). 터치 버튼은 키 설정과 상관없는 동작 코드를 누른다 */
const ITEM_PAD: { code: string; label: string; text: string; area: string }[] = [
  { code: touchCode('item1'), label: '아이템 1', text: '1', area: 'nitro' },
  { code: touchCode('item2'), label: '아이템 2', text: '2', area: 'item2' },
]

/** 게임 화면 위에 겹치는 조작 버튼: 왼쪽 아래 방향 두 개(위에 복귀), 오른쪽 아래 큰 드리프트, 그 위 니트로, 왼쪽 브레이크 */
function TouchPad({ press, release, onReset, item = false }: { press(code: string): void; release(code: string): void; onReset(): void; item?: boolean }) {
  return (
    <div className="dr-pad">
      <button type="button" aria-label="복귀" className="dr-pad-btn dr-pad-reset" onClick={onReset} onContextMenu={(e) => e.preventDefault()}>↻</button>
      {(item ? [...PAD.filter((b) => b.area !== 'nitro'), ...ITEM_PAD] : PAD).map((b) => (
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
