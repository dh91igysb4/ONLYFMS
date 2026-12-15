// 골키퍼 화면. 플랫폼 상태로 판을 시작하고, 같은 시뮬레이션을 로컬에서 60Hz로 돌려 바로 보여 준 뒤
// 걸음마다의 키퍼 입력을 런-길이로 묶어 onAction으로 보낸다. 3D 장면(캠퍼스 운동장)은 동적 import로만 부른다.
// 조작(리매치식): 마우스로 카메라(잠금, 감도·시야는 에임 훈련장 설정), W·A·S·D 이동(카메라 기준),
// 스페이스 다이브(이동 방향 + 카메라가 위를 보는 만큼 높이), 마우스 오른쪽 또는 Shift 누르고 있기 = 버티기.
import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../ui.ts'
import { ATTACKS, DT } from './constants.ts'
import { moveInput, turn, upOf } from './control.ts'
import type { Look } from './control.ts'
import type { Action } from './logic.ts'
import { F_BRACE, F_DIVE, cloneState, scoreOf, step } from './sim.ts'
import type { Result, State } from './sim.ts'
import { hipDegPerCount, loadSettings } from '../aim-range/sens.ts'
import './goalkeeper.css'

type SceneMod = typeof import('./render/scene.ts')
let scenePromise: Promise<SceneMod> | null = null
function loadScene(): Promise<SceneMod> {
  scenePromise ??= import('./render/scene.ts').catch((e: unknown) => {
    scenePromise = null
    throw e
  })
  return scenePromise
}

type Phase = 'menu' | 'loading' | 'running' | 'paused' | 'over' | 'load-failed'
type Live = { attack: number; score: number; up: number; toast: string; toastAt: number; saves: number; catches: number; goals: number }

const FLUSH_TICKS = 60
const DRAG_RAD_PER_PX = 0.005
const TOAST: Record<string, string> = { goal: '실점했습니다', catch: '잡았습니다!', save: '막았습니다!', post: '골대!' }

function isTouch(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches
}

function count(rs: Result[]) {
  return { saves: rs.filter((r) => r === 'save').length, catches: rs.filter((r) => r === 'catch').length, goals: rs.filter((r) => r === 'goal').length }
}

export function Game({ publicState, finished, score: finalScore, onAction }: GameProps) {
  const ps = publicState as State
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const latest = useRef({ onAction })
  latest.current = { onAction }
  const engine = useRef<{ start(): void; fullscreen(): void; quit(): void; touch(k: 'dive' | 'brace', down: boolean): void; stick(x: number, y: number): void } | null>(null)
  const touch = isTouch()
  const [phase, setPhase] = useState<Phase>(() => (ps.done ? 'over' : 'menu'))
  const [progress, setProgress] = useState(0)
  const [live, setLive] = useState<Live>(() => ({ attack: ps.attack, score: scoreOf(ps), up: 0, toast: '', toastAt: 0, ...count(ps.results) }))

  useEffect(() => {
    if (ps.done) return
    let disposed = false
    let raf = 0
    let scene: import('./render/scene.ts').GoalScene | null = null
    let cur: State = cloneState(ps)
    let prev: State | null = null
    let look: Look = { yaw: 0, pitch: -0.08 }
    const keys = { f: false, b: false, l: false, r: false, brace: false, braceMouse: false, braceTouch: false }
    const stick = { x: 0, y: 0 }
    let diveQueued = false
    let running = false
    let started = false
    let ended = false
    let acc = 0
    let last = 0
    let pending: number[] = []
    let sinceFlush = 0
    let shownEv = cur.evAt
    let radPerCount = (hipDegPerCount(loadSettings()) * Math.PI) / 180

    const send = (a: Action | { type: 'give_up' }) => latest.current.onAction(a)
    function flush() {
      if (pending.length === 0) return
      send({ type: 'a', d: pending })
      pending = []
      sinceFlush = 0
    }
    function push(mx: number, mz: number, up: number, f: number) {
      const n = pending.length
      if (n >= 5 && pending[n - 5] === mx && pending[n - 4] === mz && pending[n - 3] === up && pending[n - 2] === f) pending[n - 1]++
      else pending.push(mx, mz, up, f, 1)
    }

    function tick() {
      const fwd = (keys.f ? 1 : 0) - (keys.b ? 1 : 0) + -stick.y
      const side = (keys.r ? 1 : 0) - (keys.l ? 1 : 0) + stick.x
      const [mx, mz] = moveInput(look.yaw, Math.max(-1, Math.min(1, fwd)), Math.max(-1, Math.min(1, side)))
      const up = upOf(look.pitch)
      const f = (keys.brace || keys.braceMouse || keys.braceTouch ? F_BRACE : 0) | (diveQueued ? F_DIVE : 0)
      diveQueued = false
      prev = cloneState(cur)
      step(cur, { mx, mz, up, f })
      push(mx, mz, up, f)
      if (++sinceFlush >= FLUSH_TICKS) flush()
    }

    function finish() {
      if (ended) return
      ended = true
      running = false
      flush()
      if (document.pointerLockElement) document.exitPointerLock()
      setLive((l) => ({ ...l, attack: cur.attack, score: scoreOf(cur), ...count(cur.results) }))
      setPhase('over')
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame)
      // 시험용(개발 서버만): 시간을 멈춰 한 장면을 느린 소프트웨어 GL로 찍는다
      const frozen = import.meta.env.DEV && (window as unknown as { __gkFreeze?: boolean }).__gkFreeze
      if (running && !frozen) {
        acc += Math.min(0.25, (now - last) / 1000)
        while (acc >= DT && !cur.done) {
          tick()
          acc -= DT
        }
        if (cur.done) finish()
      }
      last = now
      if (!scene) return
      // 시험용(개발 서버만): 그리기를 건너뛰어 느린 소프트웨어 GL에서도 실제 입력 이벤트로 조작을 실시간 시험한다
      if (!(import.meta.env.DEV && (window as unknown as { __gkNoRender?: boolean }).__gkNoRender)) scene.frame(cur, prev, running ? Math.min(1, acc / DT) : 1, look)
      const up = upOf(look.pitch)
      const ev = cur.evAt !== shownEv && TOAST[cur.ev] ? cur.ev : ''
      if (ev) shownEv = cur.evAt
      setLive((l) => {
        const sc = scoreOf(cur)
        const c = count(cur.results)
        const toast = ev ? TOAST[ev] : l.toast
        const toastAt = ev ? now : l.toastAt
        if (l.attack === cur.attack && l.score === sc && l.up === up && l.toast === toast && l.toastAt === toastAt && l.goals === c.goals && l.saves === c.saves && l.catches === c.catches) return l
        return { attack: cur.attack, score: sc, up, toast, toastAt, ...c }
      })
    }

    const canvasEl = () => scene?.canvas ?? null
    async function lock() {
      const el = canvasEl()
      if (!el || touch) return
      radPerCount = (hipDegPerCount(loadSettings()) * Math.PI) / 180
      try {
        await (el.requestPointerLock as (o?: object) => Promise<void> | void).call(el, { unadjustedMovement: true })
      } catch {
        try {
          await el.requestPointerLock()
        } catch {
          // 잠그지 못하면 화면을 눌러 다시 시도한다
        }
      }
    }
    function begin() {
      if (ended) return
      started = true
      running = true
      last = performance.now()
      setPhase('running')
    }
    function pause() {
      if (!running) return
      running = false
      for (const k of Object.keys(keys) as (keyof typeof keys)[]) keys[k] = false
      flush()
      setPhase('paused')
    }
    function onLockChange() {
      if (document.pointerLockElement === canvasEl()) begin()
      else if (running) pause()
    }
    const locked = () => document.pointerLockElement === canvasEl() && canvasEl() !== null

    function onRaw(e: PointerEvent | MouseEvent) {
      if (!locked()) return
      look = turn(look, e.movementX, e.movementY, radPerCount)
    }
    function onMouseDown(e: MouseEvent) {
      if (!locked()) return
      if (e.button === 2) keys.braceMouse = true
      if (e.button === 0) diveQueued = true
    }
    function onMouseUp(e: MouseEvent) {
      if (e.button === 2) keys.braceMouse = false
    }
    const KEY: Record<string, keyof typeof keys> = {
      KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'brace', ShiftRight: 'brace',
    }
    function onKey(down: boolean) {
      return (e: KeyboardEvent) => {
        const t = e.target as HTMLElement | null
        if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return
        if (e.code === 'KeyF' && down && !e.repeat && !e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          toggleFullscreen()
          return
        }
        if (!running) return
        if (e.code === 'Space') {
          if (down && !e.repeat) diveQueued = true
          e.preventDefault()
          return
        }
        const k = KEY[e.code]
        if (!k) return
        keys[k] = down
        e.preventDefault()
      }
    }
    const kd = onKey(true), ku = onKey(false)
    const noMenu = (e: Event) => {
      if (stageRef.current?.contains(e.target as Node)) e.preventDefault()
    }

    // 손가락: 오른쪽 반을 끌면 카메라(왼쪽 반은 화면의 스틱이 맡는다)
    let drag: { id: number; x: number; y: number } | null = null
    function onPointerDown(e: PointerEvent) {
      if (!touch || e.pointerType === 'mouse' || !running) return
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    function onPointerMove(e: PointerEvent) {
      if (!drag || drag.id !== e.pointerId) return
      look = turn(look, e.clientX - drag.x, e.clientY - drag.y, DRAG_RAD_PER_PX)
      drag.x = e.clientX
      drag.y = e.clientY
    }
    function onPointerUp(e: PointerEvent) {
      if (drag?.id === e.pointerId) drag = null
    }
    function onVisibility() {
      if (document.visibilityState === 'hidden') {
        if (locked()) document.exitPointerLock()
        pause()
      }
    }

    function toggleFullscreen() {
      const el = stageRef.current
      if (!el) return
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined)
        return
      }
      void el.requestFullscreen?.().then(
        () => {
          if (started && !ended && !touch) void lock()
        },
        () => undefined,
      )
    }

    const rawMove = 'onpointerrawupdate' in document ? 'pointerrawupdate' : 'mousemove'
    document.addEventListener(rawMove, onRaw as EventListener)
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('mouseup', onMouseUp)
    document.addEventListener('pointerlockchange', onLockChange)
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('contextmenu', noMenu)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)

    engine.current = {
      start() {
        if (touch) begin()
        else void lock()
      },
      fullscreen: toggleFullscreen,
      quit() {
        flush()
        ended = true
        running = false
        if (document.pointerLockElement) document.exitPointerLock()
        send({ type: 'give_up' })
      },
      touch(k, down) {
        if (k === 'dive') {
          if (down && running) diveQueued = true
        } else keys.braceTouch = down
      },
      stick(x, y) {
        stick.x = x
        stick.y = y
      },
    }

    setPhase((p) => (p === 'menu' ? 'loading' : p))
    loadScene()
      .then((mod) => mod.createGoalScene(hostRef.current!, { base: '/campus3d/', onProgress: (d, t) => setProgress(Math.round((d / t) * 100)) }))
      .then(
        (sc) => {
          if (disposed) {
            sc.dispose()
            return
          }
          scene = sc
          const el = sc.canvas
          el.addEventListener('pointerdown', onPointerDown)
          el.addEventListener('pointermove', onPointerMove)
          el.addEventListener('pointerup', onPointerUp)
          el.addEventListener('pointercancel', onPointerUp)
          el.addEventListener('click', () => {
            if (!touch && started && !ended && !locked()) void lock()
          })
          setPhase((p) => (p === 'loading' ? 'menu' : p))
          raf = requestAnimationFrame(frame)
        },
        () => !disposed && setPhase('load-failed'),
      )

    // 시험용: 실제 입력 이벤트로 조작을 시험할 때 상태를 읽는다(화면·판정에는 쓰지 않는다)
    if (import.meta.env.DEV) (window as unknown as { __gk?: () => { state: State; look: Look; running: boolean } }).__gk = () => ({ state: cur, look, running })

    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      flush()
      document.removeEventListener(rawMove, onRaw as EventListener)
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('mouseup', onMouseUp)
      document.removeEventListener('pointerlockchange', onLockChange)
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('contextmenu', noMenu)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      if (document.pointerLockElement) document.exitPointerLock()
      scene?.dispose()
      scene = null
      engine.current = null
    }
    // 판 하나에 한 번만 시작한다. 새 판은 플랫폼이 key로 다시 만든다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const shownScore = finished && finalScore !== null ? finalScore : live.score
  const toastOn = live.toast && performance.now() - live.toastAt < 1300

  return (
    <section className="gk">
      <div ref={stageRef} className="gk-stage">
        <div ref={hostRef} className="gk-host" />
        <div className="gk-hud">
          <span>슛 {Math.min(ATTACKS, live.attack + 1)} / {ATTACKS}</span>
          <span>막기 {live.saves + live.catches} · 실점 {live.goals}</span>
          <span>{shownScore}점</span>
        </div>
        {phase === 'running' && (
          <div className="gk-up" aria-label="다이브 높이">
            <div className="gk-up-fill" style={{ height: `${live.up}%` }} />
            <span>높이</span>
          </div>
        )}
        {phase === 'running' && toastOn && <div key={live.toastAt} className="gk-toast">{live.toast}</div>}
        {(phase === 'menu' || phase === 'loading') && !finished && (
          <div className="gk-panel">
            <h2>골키퍼</h2>
            <p>학교 운동장 북쪽 골대에서 슛 {ATTACKS}개를 막습니다. 키커가 공을 몰고 와서 힘을 모았다가 찹니다. 머리 위 막대가 길게 찰수록 강한 슛입니다.</p>
            {touch ? (
              <ul>
                <li>왼쪽 아래 스틱: 이동 · 오른쪽 화면 끌기: 카메라</li>
                <li>「다이브」: 스틱 방향으로 몸을 날립니다. 카메라를 위로 들수록 높이 뜁니다</li>
                <li>「버티기」 누르고 있기: 몸에 오는 공을 잡습니다</li>
              </ul>
            ) : (
              <ul>
                <li>마우스: 카메라 · W A S D: 이동(카메라 기준)</li>
                <li>스페이스(또는 왼쪽 클릭): 이동 방향으로 다이브. 카메라를 위로 들수록 높이 뜁니다. 방향 없이 누르면 제자리에서 뜁니다</li>
                <li>마우스 오른쪽(또는 Shift) 누르고 있기: 버티기. 몸에 오는 빠른 공도 잡습니다</li>
                <li>페널티 박스 밖으로 나가면 손으로 잡지 못합니다 · F: 전체화면</li>
              </ul>
            )}
            <p>잡으면 막은 점수에 25%를 더 받습니다. 빠르고 구석으로 가는 슛일수록 점수가 큽니다.</p>
            <button type="button" className="btn btn-primary" disabled={phase === 'loading'} onClick={() => engine.current?.start()}>
              {phase === 'loading' ? `불러오는 중 ${progress}%` : '시작'}
            </button>
          </div>
        )}
        {phase === 'paused' && (
          <div className="gk-panel">
            <p>멈췄습니다. 화면을 누르면 이어 합니다.</p>
            <button type="button" className="btn btn-primary" onClick={() => engine.current?.start()}>이어 하기</button>
          </div>
        )}
        {phase === 'load-failed' && (
          <div className="gk-panel">
            <p>운동장 자료를 불러오지 못했습니다. 새로고침해 주세요.</p>
          </div>
        )}
        {(phase === 'over' || finished) && (
          <div className="gk-panel">
            <h2>{shownScore}점</h2>
            <p>잡기 {live.catches} · 쳐내기 {live.saves} · 실점 {live.goals}</p>
          </div>
        )}
        {touch && phase === 'running' && (
          <>
            <Stick onMove={(x, y) => engine.current?.stick(x, y)} />
            <div className="gk-buttons">
              <button type="button" className="gk-tbtn" onPointerDown={() => engine.current?.touch('brace', true)} onPointerUp={() => engine.current?.touch('brace', false)} onPointerCancel={() => engine.current?.touch('brace', false)} onPointerLeave={() => engine.current?.touch('brace', false)}>버티기</button>
              <button type="button" className="gk-tbtn gk-tbtn-dive" onPointerDown={() => engine.current?.touch('dive', true)}>다이브</button>
            </div>
          </>
        )}
        <button type="button" className="gk-full" onClick={() => engine.current?.fullscreen()}>전체화면</button>
      </div>
      {!finished && phase !== 'over' && (
        <button type="button" className="btn gk-quit" onClick={() => engine.current?.quit() ?? onAction({ type: 'give_up' })}>
          그만하기
        </button>
      )}
    </section>
  )
}

/** 화면 스틱(폰): 가운데에서 민 만큼 −1~1 */
function Stick({ onMove }: { onMove(x: number, y: number): void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState<[number, number]>([0, 0])
  const id = useRef<number | null>(null)
  const R = 48
  function at(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect()
    let x = (e.clientX - (r.left + r.width / 2)) / R
    let y = (e.clientY - (r.top + r.height / 2)) / R
    const l = Math.hypot(x, y)
    if (l > 1) {
      x /= l
      y /= l
    }
    setKnob([x, y])
    onMove(x, y)
  }
  return (
    <div
      ref={ref}
      className="gk-stick"
      onPointerDown={(e) => {
        id.current = e.pointerId
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
        at(e)
      }}
      onPointerMove={(e) => id.current === e.pointerId && at(e)}
      onPointerUp={() => {
        id.current = null
        setKnob([0, 0])
        onMove(0, 0)
      }}
      onPointerCancel={() => {
        id.current = null
        setKnob([0, 0])
        onMove(0, 0)
      }}
    >
      <div className="gk-stick-knob" style={{ transform: `translate(${knob[0] * R}px, ${knob[1] * R}px)` }} />
    </div>
  )
}

