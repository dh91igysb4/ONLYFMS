import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { orbitRig } from '../../../valley-blockout/view-rig.mjs'
import { mouseLook } from '../../../valley-blockout/mouse-look.mjs'
import type { Player } from './walk.ts'
import type { Phase } from './scene.ts'
import { viewOf } from './rotView.ts'

const quarter = Math.PI / 2
const directions = ['up', 'left', 'down', 'right'] as const
const fromPlayer = (p: Player) => p.heading == null
  ? directions.indexOf(p.facing) * quarter : (6 - p.heading) * Math.PI / 4
const degrees = (angle: number) => (angle * 180 / Math.PI + 360) % 360
const basePitch = .81

// 1인칭 마우스 감도 배율(이 브라우저에만 저장). 1이 원래 감도다.
export const LOOK_SENS_KEY = 'fishing-look-sens'
export const LOOK_SENS_MIN = .2
export const LOOK_SENS_MAX = 3
export function clampSens(v: number): number {
  return Number.isFinite(v) ? Math.min(LOOK_SENS_MAX, Math.max(LOOK_SENS_MIN, Math.round(v * 10) / 10)) : 1
}
function savedSens(): number {
  try {
    const raw = localStorage.getItem(LOOK_SENS_KEY)
    return raw == null ? 1 : clampSens(Number(raw))
  } catch { return 1 }
}

type Drag = { id: number; x: number; y: number; moved: boolean; mouse: boolean; main: boolean; waiting: boolean }
type LookInput = {
  canvas: RefObject<HTMLCanvasElement>
  enabled: boolean
  blocked: boolean
  initialView(): number
  saveView(view: number): void
  state: { player: Player; phase: Phase }
  trigger(down: boolean): void
  tap(key: string): void
  cancel(): void
}

export function useGameLook(input: LookInput) {
  const { canvas, enabled, blocked, saveView } = input
  const [orbit] = useState(() => {
    const rig = orbitRig()
    rig.arrive(input.initialView() * Math.PI / 4)
    return rig
  })
  const [eye] = useState(() => {
    const rig = orbitRig()
    rig.setFirstPerson(true)
    return rig
  })
  const [first, setFirst] = useState(false)
  const [locked, setLocked] = useState(false)
  const [fallback, setFallback] = useState(false)
  const [sens, setSensState] = useState(savedSens)
  const sensRef = useRef(sens)
  sensRef.current = sens
  const capture = useRef<ReturnType<typeof mouseLook> | null>(null)
  const drag = useRef<Drag | null>(null)
  const latest = useRef(input)
  latest.current = input
  const fps = enabled && first
  const rig = fps ? eye : orbit

  useEffect(() => {
    const el = canvas.current
    if (!enabled || !el) return
    const mouse = mouseLook(el, {
      move(dx, dy) {
        if (!latest.current.blocked && Number.isFinite(dx) && Number.isFinite(dy)) eye.mouse(dx * sensRef.current, dy * sensRef.current)
      },
      button(down) {
        if (!latest.current.blocked) latest.current.trigger(down)
      },
      change(held, failed) {
        setLocked(held)
        setFallback(failed)
        if (!held) latest.current.cancel()
      },
    })
    capture.current = mouse
    return () => {
      mouse.dispose()
      capture.current = null
      drag.current = null
    }
  }, [canvas, enabled, eye])
  useEffect(() => {
    drag.current = null
    if (blocked || !fps) capture.current?.release()
  }, [blocked, fps])

  function toggle(mouse: boolean) {
    if (!enabled) return
    drag.current = null
    if (first) capture.current?.release()
    else {
      eye.arrive(fromPlayer(input.state.player))
      if (mouse) capture.current?.request()
    }
    setFirst(!first)
  }

  // Aim follows the lens, including while stationary, strafing or backing up.
  // The original four-way target lookup and eight-way network pose stay intact.
  function face(player: Player): Player {
    if (!fps) return player
    const facing = directions[(Math.round(eye.yaw / quarter) + 4) % 4]
    const heading = (Math.round(6 - eye.yaw * 4 / Math.PI) + 8) % 8
    if (player.facing === facing && player.heading === heading) return player
    return { ...player, facing, heading }
  }

  function turn(d: -1 | 1) {
    rig.turn(d, true)
    if (!fps) saveView(viewOf(degrees(orbit.yaw)))
  }

  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (!enabled) return false
    if (blocked || document.pointerLockElement === e.currentTarget || drag.current) return true
    const main = e.button === 0
    // A bite must respond on press. A waiting tap can wait until release,
    // so dragging the view does not count as a premature hook.
    if (main && (input.state.phase === 'bite' || input.state.phase === 'fighting')) return false
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, main,
      mouse: e.pointerType === 'mouse', waiting: input.state.phase === 'waiting' }
    return true
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const p = drag.current
    if (!p || e.pointerId !== p.id || blocked) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y
    if (!p.moved && Math.hypot(dx, dy) < (p.mouse ? 3 : 7)) return
    p.x = e.clientX
    p.y = e.clientY
    p.moved = true
    if (fps && p.mouse) eye.mouse(dx * sensRef.current, dy * sensRef.current)
    else rig.drag(dx, dy, e.currentTarget.clientWidth, e.currentTarget.clientHeight, basePitch)
  }
  function finish(e: PointerEvent<HTMLCanvasElement>, cancelled = false) {
    const p = drag.current
    if (!p || p.id !== e.pointerId) return false
    if (!cancelled) move(e)
    drag.current = null
    if (cancelled || blocked) return true
    if (p.moved) {
      if (!fps) saveView(viewOf(degrees(orbit.yaw)))
    } else if (p.main && fps && p.mouse) capture.current?.request()
    else if (p.main && p.waiting && input.state.phase === 'waiting') input.tap(`canvas:${p.id}`)
    return true
  }
  function setSens(v: number) {
    const next = clampSens(v)
    sensRef.current = next
    setSensState(next)
    try { localStorage.setItem(LOOK_SENS_KEY, String(next)) } catch { /* 저장이 막혀도 이번 판에는 쓴다 */ }
  }
  return {
    fps, locked, fallback, toggle, sens, setSens, face, turn, start, move, finish,
    cancelDrag: () => { drag.current = null },
    unlock: () => capture.current?.release(),
    arrive: (p: Player) => { if (fps) eye.arrive(fromPlayer(p)) },
    yaw: () => enabled ? degrees(rig.yaw) : viewOf(degrees(orbit.yaw)) * 45,
    pitch: () => rig.pitch(basePitch),
  }
}
