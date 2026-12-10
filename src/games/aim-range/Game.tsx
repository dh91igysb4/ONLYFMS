// 에임 훈련장 화면 (설계 §8). 플랫폼 상태로 판을 시작하고, 같은 로직을 로컬에서 먼저 돌려 바로 반응한 뒤
// 쏜 기록·걸음 기록을 묶어 onAction으로 보낸다. 3D 장면은 동적 import로만 불러 메인 번들에 넣지 않는다.
// 지연: Pointer Lock unadjustedMovement(OS 가속 끔) + pointerrawupdate(프레임을 기다리지 않고 폴링마다 시점 갱신),
// 판정은 클릭 이벤트 시각과 그 순간의 시점으로 한다(프레임 경계와 무관).
import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../ui.ts'
import type { Vec } from './aim.ts'
import { addKick } from './aim.ts'
import { playHit, playShot } from './audio.ts'
import { AIM_LIMIT, AIM_UNIT, BODY, DURATION_MS, FLICK, HEAD, LEAD, SPRAY, STRAFE, TICKS } from './constants.ts'
import type { Mode } from './constants.ts'
import { headAdvance, isShotMode, logic, stepTick, tickMs } from './logic.ts'
import type { Action, State } from './logic.ts'
import {
  CROSS_COLORS, cm360, hipDegPerCount, hipFov, loadBest, loadSettings, saveBest, saveSettings, scopedDegPerCount, scopedFov,
} from './sens.ts'
import type { Settings } from './sens.ts'
import { bodyAt, motionFor } from './targets.ts'
import './aim-range.css'

type SceneMod = typeof import('./render/scene.ts')
let scenePromise: Promise<SceneMod> | null = null
function loadScene(): Promise<SceneMod> {
  scenePromise ??= import('./render/scene.ts').catch((e: unknown) => {
    scenePromise = null
    throw e
  })
  return scenePromise
}

const MODE_NAME: Record<Mode, string> = {
  flick: '플릭',
  strafe: '무빙 한 발',
  lead: '투사체 리드',
  track: '추적',
  head: '머리 높이',
  spray: '반동 제어',
}
const MODE_HELP: Record<Mode, string> = {
  flick: '떠 있는 과녁 3개 중 아무거나 맞히면 다른 자리에 새로 생깁니다.',
  strafe: '좌우로 방향을 바꾸는 과녁을 한 발씩 맞힙니다. 0.5초에 한 발입니다.',
  lead: '탄이 날아가는 시간이 있습니다. 움직이는 과녁의 앞을 쏴야 합니다.',
  track: '마우스를 누른 채 움직이는 과녁에 조준을 붙여 두세요. 누른 채 빗나간 시간은 점수가 없습니다.',
  head: '머리 크기 과녁이 잠깐 떴다 사라집니다. 사라지기 전에 맞히세요.',
  spray: '누르고 있으면 연사합니다. 위로 튀는 반동을 마우스를 당겨 잡아 과녁에 붙여 두세요.',
}
const RECOIL_NAME: Record<string, string> = { low: '약', mid: '중', high: '강', custom: '직접 조절' }

type Phase = 'menu' | 'loading' | 'running' | 'paused' | 'over' | 'no-webgl' | 'load-failed'
type Live = { left: number; hits: number; shots: number; score: number }

const PITCH_MAX = (79 * Math.PI) / 180
const toAim = (rad: number): number => Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, Math.round(Math.tan(rad) * AIM_UNIT)))
const fromAim = (v: number): number => Math.atan(v / AIM_UNIT)
const FLUSH_SHOTS_MS = 1000
const FLUSH_TICKS = 60

function minGapOf(m: Mode): number {
  return m === 'flick' ? FLICK.minGap : m === 'head' ? HEAD.minGap : m === 'strafe' ? STRAFE.minGap : LEAD.minGap
}

function isTouchOnly(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches
}

export function Game({ publicState, finished, score: finalScore, error, onAction }: GameProps) {
  const ps = publicState as State
  const mode = ps.mode
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ onAction, finished })
  latest.current = { onAction, finished }
  const engine = useRef<{ start(): void; fullscreen(): void } | null>(null)

  const [settings, setSettings] = useState<Settings>(() => loadSettings())
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const [phase, setPhase] = useState<Phase>(() => (ps.done ? 'over' : 'menu'))
  const [live, setLive] = useState<Live>({ left: DURATION_MS, hits: ps.hits, shots: ps.shots, score: 0 })
  const [accelWarn, setAccelWarn] = useState(false)
  const [result, setResult] = useState<{ state: State; best: boolean; prevBest: number } | null>(null)
  const startedRef = useRef(false)

  useEffect(() => saveSettings(settings), [settings])

  useEffect(() => {
    if (startedRef.current) return
    let cancelled = false
    let raf = 0
    let scene: import('./render/scene.ts').SceneHandle | null = null
    const canvas = canvasRef.current
    if (!canvas) return
    const puzzle = { seed: ps.seed, mode: ps.mode, recoil: ps.recoil }
    let cur: State = ps
    let yaw = 0
    let pitch = 0
    let down = false
    let t0 = 0 // 판 시각 0의 performance.now()
    let pausedAt = 0
    let running = false
    let ended = false
    let flash = 0
    let lastShotT = -1e9
    let pendingShots: number[] = []
    let lastFlush = 0
    let pendingTicks: number[] = [] // [a, b, p, n, …] 런-길이
    let flushedTick = cur.tick
    const flying: { t: number; a: number; b: number }[] = []
    const scoped = mode === 'spray'
    const segs = mode === 'strafe' || mode === 'lead' || mode === 'track' ? motionFor(ps.seed, mode) : null

    const degPerCount = (): number => (scoped ? scopedDegPerCount(settingsRef.current) : hipDegPerCount(settingsRef.current))
    const fov = (): number => (scoped ? scopedFov(settingsRef.current) : hipFov(settingsRef.current))
    const gameT = (stamp: number): number => stamp - t0

    function send(a: Action): void {
      latest.current.onAction(a)
    }
    function flushShots(): void {
      if (pendingShots.length === 0) return
      send({ type: 's', d: pendingShots })
      pendingShots = []
    }
    function flushTicks(): void {
      if (pendingTicks.length === 0) return
      send({ type: 'a', d: pendingTicks })
      pendingTicks = []
      flushedTick = cur.tick
    }
    function pushTick(a: number, b: number, p: number): void {
      const n = pendingTicks.length
      if (n >= 4 && pendingTicks[n - 4] === a && pendingTicks[n - 3] === b && pendingTicks[n - 2] === p) pendingTicks[n - 1]++
      else pendingTicks.push(a, b, p, 1)
    }

    /** 시각 tMs(판 시각) 전의 걸음을 지금 조준·누름으로 처리한다(추적·반동 제어) */
    function runTicks(tMs: number): void {
      if (isShotMode(mode)) return
      while (cur.tick < TICKS && tickMs(cur.tick) <= tMs) {
        const a = toAim(yaw)
        const b = toAim(pitch)
        const p = down ? 1 : 0
        const before = cur.hits
        const shotsBefore = cur.shots
        cur = stepTick(cur, a, b, p === 1)
        pushTick(a, b, p)
        if (mode === 'spray' && cur.shots > shotsBefore && settingsRef.current.sound) playShot()
        if (cur.hits > before) {
          flash = 1
          if (mode === 'spray' && settingsRef.current.sound) playHit()
        }
      }
      if (cur.tick - flushedTick >= FLUSH_TICKS) flushTicks()
      if (cur.tick >= TICKS) finish()
    }

    function onMove(e: PointerEvent | MouseEvent): void {
      if (!running || document.pointerLockElement !== canvas) return
      // 이 움직임 전에 지난 걸음은 움직이기 전 조준으로 기록한다
      runTicks(gameT(e.timeStamp))
      const k = (degPerCount() * Math.PI) / 180
      yaw += e.movementX * k
      pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, pitch - e.movementY * k))
    }

    function onDown(e: MouseEvent): void {
      if (e.button !== 0) return
      if (!running) return
      const t = Math.round(gameT(e.timeStamp))
      if (isShotMode(mode)) {
        if (t < 0 || t >= DURATION_MS || t < lastShotT + minGapOf(mode)) return
        const a = toAim(yaw)
        const b = toAim(pitch)
        const r = logic.apply(puzzle, cur, { type: 's', d: [t, a, b] }, ctxNow())
        if ('error' in r) return
        const hit = r.state.hits > cur.hits
        cur = r.state
        lastShotT = t
        pendingShots.push(t, a, b)
        if (mode === 'lead') flying.push({ t, a, b })
        if (settingsRef.current.sound) (hit ? playHit : playShot)()
        if (hit) flash = 1
      } else {
        runTicks(t)
        down = true
      }
    }
    function onUp(e: MouseEvent): void {
      if (e.button !== 0 || !running) return
      runTicks(gameT(e.timeStamp))
      down = false
    }
    const ctxNow = () => ({ now: Date.now(), startedAt: 0, deadline: null })

    function finish(): void {
      if (ended) return
      ended = true
      running = false
      if (isShotMode(mode)) {
        flushShots()
        send({ type: 'end' })
        cur = { ...cur, done: true }
      } else {
        // 남은 걸음은 안 누름으로 채운다
        while (cur.tick < TICKS) {
          const a = toAim(yaw)
          const b = toAim(pitch)
          cur = stepTick(cur, a, b, false)
          pushTick(a, b, 0)
        }
        cur = { ...cur, done: true }
        flushTicks()
      }
      if (document.pointerLockElement) document.exitPointerLock()
      const score = logic.score(cur, ctxNow())
      const key = mode === 'spray' ? `spray:${cur.recoil}` : mode
      const prevBest = loadBest()[key] ?? 0
      const best = !(mode === 'spray' && cur.recoil === 'custom') && saveBest(key, score)
      setResult({ state: cur, best, prevBest })
      setPhase('over')
    }

    function pause(): void {
      if (!running) return
      running = false
      down = false
      pausedAt = performance.now()
      flushShots()
      setPhase('paused')
    }
    function resume(): void {
      if (ended) return
      t0 += performance.now() - pausedAt
      running = true
      setPhase('running')
    }

    async function lock(): Promise<void> {
      try {
        // unadjustedMovement: OS 마우스 가속을 끈 원시 이동(Chrome·Edge)
        await (canvas!.requestPointerLock as (o?: object) => Promise<void> | void).call(canvas, { unadjustedMovement: true })
      } catch {
        setAccelWarn(true)
        try {
          await canvas!.requestPointerLock()
        } catch {
          // 잠금을 못 하면 화면을 눌러 다시 시도한다
        }
      }
    }

    function onLockChange(): void {
      if (document.pointerLockElement === canvas) {
        if (!startedRef.current) {
          startedRef.current = true
          t0 = performance.now()
          lastFlush = 0
          running = true
          if (mode === 'spray' && cur.recoil === 'custom' && cur.tick === 0 && cur.custom === null) {
            const s = settingsRef.current
            const v = { up: s.customUp, side: s.customSide, rpm: s.customRpm }
            const r = logic.apply(puzzle, cur, { type: 'c', v }, ctxNow())
            if (!('error' in r)) {
              cur = r.state
              send({ type: 'c', v })
            }
          }
          setPhase('running')
        } else if (!ended) resume()
      } else if (running) pause()
    }
    function onVisibility(): void {
      if (document.visibilityState === 'hidden') pause()
    }

    function frame(): void {
      raf = requestAnimationFrame(frame)
      const now = performance.now()
      const t = ended ? DURATION_MS : running ? gameT(now) : pausedAt ? pausedAt - t0 : 0
      if (running) {
        if (t >= DURATION_MS) {
          runTicks(DURATION_MS)
          finish()
        } else {
          runTicks(t)
          if (isShotMode(mode) && t - lastFlush >= FLUSH_SHOTS_MS) {
            flushShots()
            lastFlush = t
          }
        }
      }
      flash = Math.max(0, flash - 0.08)
      if (!scene) return
      // 화면 각: 반동 제어는 마우스 조준 + 지금 반동
      let vy = yaw
      let vp = pitch
      if (mode === 'spray' && (cur.kr !== 0 || cur.ku !== 0)) {
        const [a, b] = addKick(toAim(yaw), toAim(pitch), cur.kr, cur.ku)
        vy = fromAim(a)
        vp = fromAim(b)
      }
      const spheres: { c: Vec; r: number }[] = []
      let body: Vec | null = null
      const shots: Vec[] = []
      if (mode === 'flick') for (const c of cur.spots) spheres.push({ c, r: FLICK.r })
      else if (mode === 'head') {
        const s = headAdvance(cur, t)
        if (t >= s.born && t < s.born + HEAD.life) spheres.push({ c: s.spots[0], r: HEAD.r })
      } else if (mode === 'spray') spheres.push({ c: cur.spots[0], r: SPRAY.r })
      else if (segs) body = bodyAt(segs, t)
      if (mode === 'lead') {
        for (let i = flying.length - 1; i >= 0; i--) {
          const f = flying[i]
          const dist = ((t - f.t) / 1000) * LEAD.speed
          const x = f.a / AIM_UNIT
          const y = (f.b / AIM_UNIT) * Math.sqrt(1 + x * x)
          const len = Math.sqrt(x * x + y * y + 1)
          const z = dist / len
          if (z > BODY.zMax || t < f.t) {
            flying.splice(i, 1)
            continue
          }
          shots.push([x * z, y * z - 120, z])
        }
      }
      scene.render({ yaw: vy, pitch: vp, fov: fov(), spheres, body, shots, flash })
      setLive((l) => {
        const left = Math.max(0, Math.ceil((DURATION_MS - t) / 1000))
        const score = logic.score(cur, ctxNow())
        return l.left === left && l.hits === cur.hits && l.shots === cur.shots && l.score === score
          ? l
          : { left, hits: cur.hits, shots: cur.shots, score }
      })
    }

    // 전체화면: 판 중이면(잠긴 채 F 키, 멈춘 화면의 단추) 들어간 뒤 다시 잠가 이어 한다. 시작 전에는 잠그지 않는다
    function toggleFullscreen(): void {
      const el = stageRef.current
      if (!el) return
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined)
        return
      }
      void el.requestFullscreen?.().then(
        () => {
          if (startedRef.current && !ended && document.pointerLockElement !== canvas) void lock()
        },
        () => undefined,
      )
    }
    function onKey(e: KeyboardEvent): void {
      if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return
      e.preventDefault()
      toggleFullscreen()
    }

    const rawSupported = 'onpointerrawupdate' in document
    const moveEvent = rawSupported ? 'pointerrawupdate' : 'mousemove'
    document.addEventListener(moveEvent, onMove as EventListener)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('mouseup', onUp)
    document.addEventListener('pointerlockchange', onLockChange)
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('keydown', onKey)

    engine.current = {
      start() {
        void lock()
      },
      fullscreen: toggleFullscreen,
    }

    loadScene().then(
      (mod) => {
        if (cancelled) return
        try {
          scene = mod.createScene(canvas)
        } catch {
          setPhase('no-webgl')
          return
        }
        const ro = new ResizeObserver(() => scene?.resize())
        ro.observe(canvas)
        raf = requestAnimationFrame(frame)
        const prevDispose = scene.dispose
        scene.dispose = () => {
          ro.disconnect()
          prevDispose()
        }
      },
      () => !cancelled && setPhase('load-failed'),
    )

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      document.removeEventListener(moveEvent, onMove as EventListener)
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('mouseup', onUp)
      document.removeEventListener('pointerlockchange', onLockChange)
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('keydown', onKey)
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      // 판 중간에 화면을 떠나면 보낸 데까지로 끝낸다(남은 기록은 버린다)
      scene?.dispose()
      scene = null
      engine.current = null
    }
    // 판 하나에 한 번만 시작한다. 새 판은 플랫폼이 key로 다시 만든다.
  }, [])

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings((s) => ({ ...s, [k]: v }))
  const shownScore = finished && finalScore !== null ? finalScore : live.score

  if (isTouchOnly()) {
    return (
      <section className="ar ar-fallback">
        <p>에임 훈련장은 PC 마우스 전용입니다. PC에서 열어 주세요.</p>
        {!finished && <button type="button" className="btn" onClick={() => onAction({ type: 'give_up' })}>나가기</button>}
      </section>
    )
  }
  if (phase === 'load-failed') {
    return (
      <section className="ar ar-fallback">
        <p role="alert">게임을 불러오지 못했습니다. 새로고침해 주세요.</p>
      </section>
    )
  }

  const acc = live.shots > 0 ? Math.round((live.hits / live.shots) * 100) : 0
  const s = settings
  return (
    <section className="ar">
      <div ref={stageRef} className={`ar-stage${mode === 'spray' ? ' ar-scoped' : ''}`}>
        <canvas
          ref={canvasRef}
          className="ar-canvas"
          aria-label={`${MODE_NAME[mode]} 화면`}
          role="img"
          onClick={() => (phase === 'running' || phase === 'menu' || phase === 'over' ? undefined : engine.current?.start())}
        />
        {mode === 'spray' && <div className="ar-scope" aria-hidden="true" />}
        <div className={`ar-cross ar-cross-${s.crosshair}`} style={{ color: s.color }} aria-hidden="true" />
        <div className="ar-hud" aria-live="off">
          <span>{live.left}초</span>
          <span>{MODE_NAME[mode]}{mode === 'spray' ? ` · ${RECOIL_NAME[ps.recoil]}` : ''}</span>
          <span>
            {mode === 'track' ? `${Math.round((live.hits / Math.max(1, live.shots)) * 100)}%` : `${live.hits}/${live.shots} (${acc}%)`}
            {' · '}
            {shownScore}점
          </span>
        </div>

        {phase === 'menu' && !finished && (
          <div className="ar-menu">
            <h2>{MODE_NAME[mode]}{mode === 'spray' ? ` · 반동 ${RECOIL_NAME[ps.recoil]}` : ''}</h2>
            <p className="ar-help">{MODE_HELP[mode]} 한 판은 60초입니다.</p>
            {mode === 'spray' && ps.recoil === 'custom' && (
              <p className="ar-note">직접 조절 판은 연습용이라 기록과 JWD가 없습니다.</p>
            )}
            <div className="ar-form">
              <label>
                감도 기준
                <select className="input" value={s.game} onChange={(e) => set('game', e.target.value as Settings['game'])}>
                  <option value="ow">오버워치</option>
                  <option value="r6">레인보우식스 시즈</option>
                  <option value="cm">직접 입력(cm/360)</option>
                </select>
              </label>
              <label>
                DPI
                <input className="input" type="number" min={100} max={32000} step={50} value={s.dpi} onChange={(e) => set('dpi', Number(e.target.value))} />
              </label>
              {s.game === 'cm' ? (
                <label>
                  cm/360
                  <input className="input" type="number" min={1} max={300} step={0.1} value={s.cm360} onChange={(e) => set('cm360', Number(e.target.value))} />
                </label>
              ) : (
                <label>
                  게임 안 감도
                  <input className="input" type="number" min={0.01} max={100} step={0.01} value={s.sens} onChange={(e) => set('sens', Number(e.target.value))} />
                </label>
              )}
              {s.game !== 'ow' && (
                <label>
                  세로 시야각
                  <input className="input" type="number" min={60} max={90} step={1} value={s.fov} onChange={(e) => set('fov', Number(e.target.value))} />
                </label>
              )}
              {s.game === 'r6' && mode === 'spray' && (
                <label>
                  2.5배율 조준 감도
                  <input className="input" type="number" min={1} max={200} step={1} value={s.ads} onChange={(e) => set('ads', Number(e.target.value))} />
                </label>
              )}
              <label>
                조준점
                <select className="input" value={s.crosshair} onChange={(e) => set('crosshair', e.target.value as Settings['crosshair'])}>
                  <option value="dot">점</option>
                  <option value="cross">십자</option>
                </select>
              </label>
              <div className="ar-colors" role="radiogroup" aria-label="조준점 색">
                {CROSS_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={s.color === c}
                    aria-label={c}
                    className="ar-color"
                    style={{ background: c }}
                    onClick={() => set('color', c)}
                  />
                ))}
              </div>
              <label className="ar-check">
                <input type="checkbox" checked={s.sound} onChange={(e) => set('sound', e.target.checked)} /> 효과음
              </label>
              {mode === 'spray' && ps.recoil === 'custom' && (
                <>
                  <label>
                    수직 반동 {s.customUp}%
                    <input type="range" min={0} max={300} step={5} value={s.customUp} onChange={(e) => set('customUp', Number(e.target.value))} />
                  </label>
                  <label>
                    좌우 반동 {s.customSide}%
                    <input type="range" min={0} max={300} step={5} value={s.customSide} onChange={(e) => set('customSide', Number(e.target.value))} />
                  </label>
                  <label>
                    연사 속도 {s.customRpm} RPM
                    <input type="range" min={300} max={1200} step={10} value={s.customRpm} onChange={(e) => set('customRpm', Number(e.target.value))} />
                  </label>
                </>
              )}
            </div>
            <p className="ar-note">
              지금 감도: 한 바퀴 {cm360(s).toFixed(1)}cm · 세로 시야각 {hipFov(s).toFixed(1)}°
              {mode === 'spray' ? ` · 조준 시 ${scopedFov(s).toFixed(1)}°` : ''}
            </p>
            <button type="button" className="btn btn-primary ar-start" onClick={() => engine.current?.start()}>
              시작
            </button>
            <p className="ar-note">시작하면 마우스가 화면에 잠깁니다. Esc를 누르면 멈추고, F를 누르면 전체화면이 켜지고 꺼집니다.</p>
          </div>
        )}
        {phase === 'paused' && (
          <button type="button" className="ar-overlay" onClick={() => engine.current?.start()}>
            멈췄습니다. 눌러서 계속하세요.
          </button>
        )}
        {phase === 'no-webgl' && <p className="ar-overlay">이 기기에서는 3D 화면을 지원하지 않습니다.</p>}
        {(phase === 'over' || finished) && result && (
          <div className="ar-result" role="status">
            <h2>{shownScore}점</h2>
            {result.best && <p className="ar-best">이 모드 최고 기록입니다 (이전 {result.prevBest}점)</p>}
            <dl>
              {mode === 'track' ? (
                <>
                  <dt>과녁 위 시간</dt>
                  <dd>{Math.round((result.state.on / TICKS) * 100)}%</dd>
                  <dt>누른 시간 중 명중</dt>
                  <dd>{Math.round((result.state.hits / Math.max(1, result.state.shots)) * 100)}%</dd>
                </>
              ) : (
                <>
                  <dt>명중</dt>
                  <dd>{result.state.hits} / {result.state.shots}</dd>
                  <dt>정확도</dt>
                  <dd>{Math.round((result.state.hits / Math.max(1, result.state.shots)) * 100)}%</dd>
                  {(mode === 'flick' || mode === 'head') && result.state.hits > 0 && (
                    <>
                      <dt>평균 반응</dt>
                      <dd>{Math.round(result.state.rtSum / result.state.hits)}ms</dd>
                    </>
                  )}
                </>
              )}
            </dl>
          </div>
        )}
        <button type="button" className="ar-full" onClick={() => engine.current?.fullscreen()}>
          전체화면 (F)
        </button>
      </div>
      {accelWarn && <p className="ar-note">이 브라우저는 원시 마우스 입력을 지원하지 않습니다. OS 마우스 가속이 켜져 있으면 꺼 주세요(Chrome·Edge 권장).</p>}
      {phase === 'running' || phase === 'paused' ? (
        <button type="button" className="btn ar-quit" onClick={() => onAction({ type: 'give_up' })}>
          그만하기
        </button>
      ) : null}
      {error && <p className="ar-error" role="alert">{error}</p>}
    </section>
  )
}
