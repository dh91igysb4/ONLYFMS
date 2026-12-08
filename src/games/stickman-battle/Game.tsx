// 스틱맨 배틀 화면 (설계 §7). 2D 캔버스 + 아래 조작 버튼.
// 내 차례: 걷기(입력을 걸음마다 기록) → 무기 고르기 → 조준·발사. 행동을 보내면 같은 물리로 바로 그리고, 서버 값이 오면 맞춘다.
// 상대 행동은 view.last의 from에서 같은 시뮬레이션을 돌려 그대로 보여 준다.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { DuelGameProps } from '../ui.ts'
import { actorOf, cleanName, HP_MAX, NAME_MAX, unitName, type SState } from './logic.ts'
import { getMap, WORLD_H, WORLD_W, type MapDef } from './maps.ts'
import {
  HAND_Y, KEY_J, KEY_L, KEY_R, TurnSim, UNIT_H, WALK_BUDGET, WALK_STEPS_MAX,
  type SimEvent, type TurnAction, type Unit, type Weapon,
} from './physics.ts'
import './stickman.css'

type Mode = 'idle' | 'walk' | 'weapon' | 'aim' | 'firing' | 'waiting' | 'replay'
type AimWeapon = Exclude<Weapon, 'stay'>

const STEP_MS = 1000 / 60
/** 상대 행동 재생이 끝난 뒤 결과를 보여 주는 시간(걸음, 0.8초) */
const REPLAY_HOLD = 48
/** 조준 각도 범위(도, 수평 위쪽이 +) */
const ANGLE_MIN = -80
const ANGLE_MAX = 85
/** 수류탄 힘이 0에서 100까지 차는 시간(ms) */
const POWER_FILL_MS = 1400

// 캔버스 내부 색(CLAUDE.md 색 예외: 스틱맨 배틀 캔버스 내부 색)
const TEAM = ['#d8473a', '#3a6fd8']
const INK = '#151515'
const THEME: Record<MapDef['theme'], { sky: [string, string]; ground: string; top: string; edge: string }> = {
  sea: { sky: ['#9cc8f0', '#e6f2fb'], ground: '#8a8f99', top: '#4f9a3c', edge: '#5d626b' },
  site: { sky: ['#f2c58a', '#fbe9cf'], ground: '#9a7b52', top: '#d9a441', edge: '#5f4a2e' },
  rock: { sky: ['#b7b3d6', '#ece9f6'], ground: '#7c6d60', top: '#6aa04a', edge: '#4d4239' },
}
const WATER = '#2f6fb3'
const WATER_TOP = '#5c97d1'

/** 내 막대 인간 이름을 이 기기에 저장해 둔다(다음 대국에도 쓴다) */
const NAMES_KEY = 'stickman-battle-names'

function loadNames(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(NAMES_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').map(cleanName).slice(0, 5) : []
  } catch {
    return []
  }
}

function saveNames(names: string[]) {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names))
  } catch {
    // 저장하지 못해도 이번 대국에는 보낸다
  }
}

/** 보낼 이름: 팀 인원만큼, 정리한 값 */
export function namesFor(saved: string[], team: number): string[] {
  return Array.from({ length: team }, (_, i) => cleanName(saved[i] ?? ''))
}

type Part = { x: number; y: number; vx: number; vy: number; r: number }
type Fx = {
  kind: 'boom' | 'shot' | 'splash' | 'dmg' | 'kick'
  x: number
  y: number
  x1?: number
  y1?: number
  t: number
  text?: string
  /** 폭발 파편·연기(화면 전용 난수) */
  parts?: Part[]
  smoke?: Part[]
}
/** 막대 인간이 든 무기와 자세. dx·dy는 조준 방향(화면 좌표) */
type Pose = { weapon: AimWeapon | 'throw'; dx: number; dy: number; /** 발차기: 0 접은 다리 ~ 1 뻗은 다리 */ ext?: number; /** 발차기: 모은 힘 0~1 */ charge?: number }
/** 힘을 모아 쓰는 무기 */
const powered = (w: Weapon) => w === 'grenade' || w === 'kick'
const FX_LIFE: Record<Fx['kind'], number> = { boom: 54, shot: 22, splash: 30, dmg: 70, kick: 20 }

function rleAdd(rec: [number, number][], bits: number) {
  const last = rec[rec.length - 1]
  if (last && last[0] === bits) last[1]++
  else rec.push([bits, 1])
}

function expand(walk: [number, number][]): number[] {
  const out: number[] = []
  for (const [b, n] of walk) for (let k = 0; k < n; k++) out.push(b)
  return out
}

/** 각도(도)와 바라보는 쪽 → 정수 조준 벡터(화면 좌표, y 아래로). 삼각함수는 화면에서만 쓰고 서버에는 정수만 간다 */
export function aimVector(face: 1 | -1, deg: number): [number, number] {
  const r = (deg * Math.PI) / 180
  const x = Math.round(Math.cos(r) * 1000) * face
  const y = -Math.round(Math.sin(r) * 1000)
  return [x === 0 ? face : x, y]
}

export function Game({ view, mySeat, toMove, finished, busy, error, onAction, names, header, footer }: DuelGameProps) {
  const v = view as SState
  const myTurn = !finished && mySeat !== null && toMove === mySeat && v.turn === mySeat

  const [mode, setModeState] = useState<Mode>('idle')
  const modeRef = useRef<Mode>('idle')
  const setMode = useCallback((m: Mode) => {
    modeRef.current = m
    setModeState(m)
  }, [])
  const [weapon, setWeapon] = useState<AimWeapon>('grenade')
  const weaponRef = useRef<AimWeapon>('grenade')
  const [angle, setAngle] = useState(45)
  const angleRef = useRef(45)
  const [face, setFace] = useState<1 | -1>(1)
  const faceRef = useRef<1 | -1>(1)
  const [power, setPower] = useState(0)
  const powerStateRef = useRef(0)
  powerStateRef.current = power
  const powerRef = useRef<{ start: number } | null>(null)
  const [hud, setHud] = useState({ budget: WALK_BUDGET, steps: 0 })
  const [whole, setWhole] = useState(false)
  const [savedNames, setSavedNames] = useState<string[]>(loadNames)
  const savedNamesRef = useRef(savedNames)
  savedNamesRef.current = savedNames
  const [editing, setEditing] = useState<{ seat: 0 | 1; names: string[] } | null>(null)
  /** 이번 화면에서 정한 이름(좌석별). 다음 행동에 실어 보내고 비운다 */
  const pendingNamesRef = useRef<(string[] | null)[]>([null, null])
  /** 같은 화면 대전이면 mySeat가 두 좌석을 오간다. 그때는 이 기기에 저장한 이름을 자동으로 쓰지 않는다 */
  const seatsSeenRef = useRef(new Set<number>())
  if (mySeat !== null) seatsSeenRef.current.add(mySeat)
  const shared = seatsSeenRef.current.size > 1

  const simRef = useRef<TurnSim | null>(null)
  const recRef = useRef<[number, number][]>([])
  const queueRef = useRef<number[]>([])
  const pendingRef = useRef<TurnAction | null>(null)
  const keysRef = useRef({ l: false, r: false, j: false })
  const fxRef = useRef<Fx[]>([])
  /** 방금 쏜·던진·찬 사람의 자세(잠깐 보인다) */
  const lastGrenadeRef = useRef<object | null>(null)
  /** 상대 행동을 다 보여 준 뒤 기다리는 걸음 수 */
  const replayHoldRef = useRef(0)
  const actPoseRef = useRef<{ seat: number; i: number; pose: Pose; left: number } | null>(null)
  const viewRef = useRef(v)
  viewRef.current = v
  const seenMovesRef = useRef(v.moves)
  const localMovesRef = useRef(-1)
  const startedForRef = useRef(-1)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const camRef = useRef<{ x: number; y: number } | null>(null)
  const dragRef = useRef<{ x: number; y: number } | null>(null)
  const wholeRef = useRef(false)
  wholeRef.current = whole
  const [full, setFull] = useState(false)
  const fullRef = useRef(false)
  fullRef.current = full
  const rootRef = useRef<HTMLDivElement | null>(null)
  /** 브라우저 전체화면(Fullscreen API)이 실제로 켜졌는가. 안 되는 기기(아이폰 등)는 화면을 덮는 방식만 쓴다 */
  const realFsRef = useRef(false)

  const toggleFull = useCallback(() => {
    if (!fullRef.current) {
      setFull(true)
      const el = rootRef.current
      const p = el?.requestFullscreen?.()
      if (p) p.then(() => { realFsRef.current = true }).catch(() => {})
    } else {
      setFull(false)
      if (realFsRef.current && document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
      realFsRef.current = false
    }
  }, [])

  useEffect(() => {
    const onChange = () => {
      // Esc 등으로 브라우저 전체화면이 끝나면 함께 끈다
      if (realFsRef.current && !document.fullscreenElement) {
        realFsRef.current = false
        setFull(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullRef.current && !realFsRef.current) setFull(false)
    }
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
      if (realFsRef.current && document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  }, [])

  const setAim = useCallback((f: 1 | -1, deg: number) => {
    const d = Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, Math.round(deg)))
    faceRef.current = f
    angleRef.current = d
    setFace(f)
    setAngle(d)
  }, [])

  // 새 행동이 오면: 내가 이미 그린 행동이면 맞추기만, 아니면 처음부터 다시 그린다
  useEffect(() => {
    if (v.moves === seenMovesRef.current) return
    seenMovesRef.current = v.moves
    if (v.moves === localMovesRef.current) {
      if (modeRef.current === 'waiting') {
        simRef.current = null
        setMode('idle')
      }
      return
    }
    if (!v.last) return
    const sim = new TurnSim(getMap(v.map), v.last.from, v.last.seat, v.last.unit)
    simRef.current = sim
    queueRef.current = expand(v.last.action.walk)
    pendingRef.current = v.last.action
    replayHoldRef.current = REPLAY_HOLD
    setMode('replay')
  }, [v, setMode])

  // 서버가 내 행동을 거절하면 내 차례를 처음부터
  useEffect(() => {
    if (!error) return
    if (modeRef.current === 'firing' || modeRef.current === 'waiting') {
      simRef.current = null
      localMovesRef.current = -1
      startedForRef.current = -1
      setMode('idle')
    }
  }, [error, setMode])

  const beginWalk = useCallback(() => {
    const cur = viewRef.current
    const idx = actorOf(cur, cur.turn)
    if (idx < 0) return
    simRef.current = new TurnSim(getMap(cur.map), cur.units, cur.turn, idx)
    recRef.current = []
    const u = cur.units[cur.turn][idx]
    setAim(u.f, angleRef.current)
    setHud({ budget: WALK_BUDGET, steps: 0 })
    setMode('walk')
  }, [setAim, setMode])

  // 내 차례 시작. 상대 행동을 다시 보여 주는 중이면 끝난 뒤에 시작한다
  // (같은 그림에서 바로 앞 효과가 'replay'로 바꿨어도 mode 상태는 아직 'idle'이라 modeRef로 본다)
  useEffect(() => {
    if (!myTurn || mode !== 'idle' || modeRef.current !== 'idle') return
    if (startedForRef.current === v.moves) return
    startedForRef.current = v.moves
    beginWalk()
  }, [myTurn, mode, v.moves, beginWalk])

  const endWalk = useCallback(() => {
    if (modeRef.current === 'walk') setMode('weapon')
  }, [setMode])

  const fire = useCallback((w: Weapon, aim?: [number, number], pw?: number) => {
    const sim = simRef.current
    if (!sim || !(modeRef.current === 'weapon' || modeRef.current === 'aim')) return
    const action: TurnAction = { walk: recRef.current.map(([b, n]) => [b, n] as [number, number]), weapon: w }
    if (w !== 'stay') action.aim = aim
    if (powered(w)) action.power = Math.max(1, Math.min(100, Math.round(pw ?? 1)))
    // 정한 이름(같은 화면이 아니면 이 기기에 저장한 이름)이 지금 보이는 이름과 다르면 함께 보낸다
    const cur = viewRef.current
    const team = cur.units[cur.turn].length
    const pending = pendingNamesRef.current[cur.turn]
    const source = pending ?? (seatsSeenRef.current.size > 1 ? null : savedNamesRef.current)
    if (source) {
      const want = namesFor(source, team)
      const have = namesFor(cur.names?.[cur.turn] ?? [], team)
      if (want.some((n, i) => n !== have[i])) action.names = want
    }
    pendingNamesRef.current[cur.turn] = null
    localMovesRef.current = viewRef.current.moves + 1
    sim.fire(action)
    powerRef.current = null
    setPower(0)
    setMode('firing')
    onAction(action)
  }, [onAction, setMode])

  const fireCurrent = useCallback((pw?: number) => {
    fire(weaponRef.current, aimVector(faceRef.current, angleRef.current), pw)
  }, [fire])

  const pickWeapon = useCallback((w: Weapon) => {
    if (modeRef.current !== 'weapon' && modeRef.current !== 'aim') return
    if (w === 'stay') {
      fire('stay')
      return
    }
    weaponRef.current = w
    setWeapon(w)
    if (w === 'kick') setAim(faceRef.current, 0)
    setMode('aim')
  }, [fire, setAim, setMode])

  const startPower = useCallback(() => {
    if (modeRef.current !== 'aim') return
    if (!powered(weaponRef.current)) {
      fireCurrent()
      return
    }
    if (!powerRef.current) powerRef.current = { start: performance.now() }
  }, [fireCurrent])

  const releasePower = useCallback(() => {
    const p = powerRef.current
    if (!p || modeRef.current !== 'aim') return
    const pw = Math.min(100, ((performance.now() - p.start) / POWER_FILL_MS) * 100)
    fireCurrent(pw)
  }, [fireCurrent])

  // 키보드(원작과 같은 키): 걷기 ←→, 점프 스페이스·↑, 이동 끝 Enter. 무기 1~4. 조준 ←→ 방향, ↑↓ 각도, 스페이스(수류탄은 누르고 있다 놓기)
  useEffect(() => {
    if (!myTurn) return
    function down(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      const m = modeRef.current
      const k = e.key
      let used = true
      if (m === 'walk') {
        if (k === 'ArrowLeft') keysRef.current.l = true
        else if (k === 'ArrowRight') keysRef.current.r = true
        else if (k === ' ' || k === 'ArrowUp') keysRef.current.j = true
        else if (k === 'Enter') endWalk()
        else used = false
      } else if (m === 'weapon' || m === 'aim') {
        if (k === '1') pickWeapon('grenade')
        else if (k === '2') pickWeapon('rifle')
        else if (k === '3') pickWeapon('kick')
        else if (k === '4') pickWeapon('stay')
        else if (m === 'aim' && k === 'ArrowLeft') setAim(-1, angleRef.current)
        else if (m === 'aim' && k === 'ArrowRight') setAim(1, angleRef.current)
        else if (m === 'aim' && k === 'ArrowUp' && weaponRef.current !== 'kick') setAim(faceRef.current, angleRef.current + 2)
        else if (m === 'aim' && k === 'ArrowDown' && weaponRef.current !== 'kick') setAim(faceRef.current, angleRef.current - 2)
        else if (m === 'aim' && k === ' ') {
          if (!e.repeat) startPower()
        } else if (m === 'aim' && (k === 'x' || k === 'X')) setMode('weapon')
        else used = false
      } else used = false
      if (used) e.preventDefault()
    }
    function up(e: KeyboardEvent) {
      const k = e.key
      if (k === 'ArrowLeft') keysRef.current.l = false
      else if (k === 'ArrowRight') keysRef.current.r = false
      else if (k === ' ' || k === 'ArrowUp') keysRef.current.j = false
      if (k === ' ') releasePower()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      keysRef.current = { l: false, r: false, j: false }
    }
  }, [myTurn, endWalk, pickWeapon, setAim, startPower, releasePower, setMode])

  // 한 걸음(60Hz)
  const tick = useCallback(() => {
    const sim = simRef.current
    const m = modeRef.current
    if (!sim) return
    const pushEvents = () => {
      for (const e of sim.events) {
        addFx(fxRef.current, e, sim)
        const a = sim.actor
        if (e.t === 'shot') actPoseRef.current = { seat: sim.seat, i: sim.idx, pose: { weapon: 'rifle', dx: e.x1 - e.x0, dy: e.y1 - e.y0 }, left: 40 }
        else if (e.t === 'kick') actPoseRef.current = { seat: sim.seat, i: sim.idx, pose: { weapon: 'kick', dx: a.u.f, dy: 0, ext: 0 }, left: 20 }
      }
      sim.events = []
      const g0 = lastGrenadeRef.current
      lastGrenadeRef.current = sim.grenade
      if (sim.grenade && sim.grenade !== g0) {
        actPoseRef.current = { seat: sim.seat, i: sim.idx, pose: { weapon: 'throw', dx: sim.grenade.vx, dy: sim.grenade.vy }, left: 16 }
      }
    }
    if (m === 'walk') {
      const k = keysRef.current
      const bits = (k.l ? KEY_L : 0) | (k.r ? KEY_R : 0) | (k.j ? KEY_J : 0)
      if (sim.stepWalk(bits)) {
        rleAdd(recRef.current, bits)
        setHud({ budget: sim.budget, steps: sim.walkSteps })
        if (sim.walkSteps >= WALK_STEPS_MAX) setMode('weapon')
      }
      if (sim.actor.dead) {
        // 걷다 빠지면 그대로 행동을 보낸다(무기는 쓰지 않는다)
        modeRef.current = 'weapon'
        fire('stay')
      }
    } else if (m === 'weapon' || m === 'aim') {
      // 공중에서 이동을 끝냈으면 서버와 같은 규칙으로 땅에 내려 놓는다
      if (!sim.idle(0)) {
        const before = sim.walkSteps
        sim.stepWalk(0)
        sim.walkSteps = before
      }
    } else if (m === 'replay') {
      if (sim.phase === 'walk') {
        const q = queueRef.current
        if (q.length > 0) sim.stepWalk(q.shift() as number)
        else if (!sim.idle(0)) sim.stepWalk(0)
        else sim.fire(pendingRef.current as TurnAction)
      } else if (sim.phase === 'settle') sim.stepSettle()
      else if (replayHoldRef.current > 0) {
        // 결과(깎인 체력)를 잠깐 보여 준 뒤 넘어간다
        replayHoldRef.current--
      } else {
        simRef.current = null
        setMode('idle')
      }
    } else if (m === 'firing') {
      if (sim.phase === 'settle') sim.stepSettle()
      else if (sim.phase === 'done') {
        if (viewRef.current.moves >= localMovesRef.current) {
          simRef.current = null
          setMode('idle')
        } else setMode('waiting')
      }
    }
    pushEvents()
  }, [fire, setMode])

  // 그리기·걸음 고리
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (now: number) => {
      acc += Math.min(250, now - last)
      last = now
      while (acc >= STEP_MS) {
        tick()
        acc -= STEP_MS
      }
      const p = powerRef.current
      if (p) {
        const pw = Math.min(100, ((now - p.start) / POWER_FILL_MS) * 100)
        setPower(Math.round(pw))
      }
      draw(now)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])

  /** 지금 모은 힘 0~1(누르고 있는 중이면 시간, 아니면 끌기로 정한 힘) */
  function chargeNow(): number {
    const p = powerRef.current
    if (p) return Math.min(1, (performance.now() - p.start) / POWER_FILL_MS)
    return powerStateRef.current / 100
  }

  function draw(now: number) {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext?.('2d')
    if (!ctx) return
    const cur = viewRef.current
    const mp = getMap(cur.map)
    const sim = simRef.current
    const units: Unit[][] = sim ? sim.units : cur.units
    const cw = Math.max(240, wrap.clientWidth)
    // 넓은 화면은 맵의 2/3쯤, 폰은 가까이(세로로 조금 길게). 「전체 보기」는 맵 전체
    const wide = cw >= 700
    let viewW = wholeRef.current ? WORLD_W : wide ? 1100 : 600
    let viewH = wholeRef.current ? WORLD_H : wide ? 620 : 660
    let ch: number
    if (fullRef.current) {
      // 전체화면: 무대 칸을 꽉 채운다. 폭을 기준으로 맞추고, 세로가 맵보다 길면 세로에 맞춘다
      ch = Math.max(160, wrap.clientHeight)
      const aspect = ch / cw
      viewH = viewW * aspect
      if (viewH > WORLD_H || wholeRef.current) {
        // 전체 보기는 맵 세로 전체가 보이게 옆을 넓힌다
        viewH = WORLD_H
        viewW = WORLD_H / aspect
      }
    } else ch = Math.round(viewH * (cw / viewW))
    const scale = cw / viewW
    const dpr = window.devicePixelRatio || 1
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr)
      canvas.height = Math.round(ch * dpr)
      canvas.style.height = `${ch}px`
    }
    // 카메라: 수류탄 > 움직이는 사람 > 차례인 사람
    let tx = WORLD_W / 2
    let ty = WORLD_H / 2
    if (sim?.grenade) {
      tx = sim.grenade.x
      ty = sim.grenade.y
    } else if (sim) {
      const moving = sim.bodies.find((b) => b.moving && !b.dead)
      const a = moving?.u ?? sim.actor.u
      tx = a.x
      ty = a.y - UNIT_H
    } else {
      const idx = actorOf(cur, cur.turn)
      if (idx >= 0) {
        tx = cur.units[cur.turn][idx].x
        ty = cur.units[cur.turn][idx].y - UNIT_H
      }
    }
    const clampX = (x: number) => (viewW >= WORLD_W ? WORLD_W / 2 : Math.max(viewW / 2, Math.min(WORLD_W - viewW / 2, x)))
    const clampY = (y: number) => (viewH >= WORLD_H ? WORLD_H / 2 : Math.max(viewH / 2, Math.min(WORLD_H - viewH / 2, y)))
    const goal = { x: clampX(tx), y: clampY(ty) }
    const cam = camRef.current ?? goal
    cam.x += (goal.x - cam.x) * 0.12
    cam.y += (goal.y - cam.y) * 0.12
    camRef.current = cam
    const ox = cam.x - viewW / 2
    const oy = cam.y - viewH / 2

    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -ox * dpr * scale, -oy * dpr * scale)
    const th = THEME[mp.theme]
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H)
    sky.addColorStop(0, th.sky[0])
    sky.addColorStop(1, th.sky[1])
    ctx.fillStyle = sky
    ctx.fillRect(-3000, -200, WORLD_W + 6000, WORLD_H + 400)
    // 물
    ctx.fillStyle = WATER
    ctx.fillRect(-3000, mp.water, WORLD_W + 6000, WORLD_H - mp.water + 400)
    ctx.fillStyle = WATER_TOP
    const wave = (now / 400) % (Math.PI * 2)
    for (let x = -3000; x < WORLD_W + 3000; x += 40) {
      ctx.fillRect(x, mp.water - 2 + Math.sin(wave + x / 60) * 2, 30, 4)
    }
    // 지형
    for (const r of mp.rects) {
      ctx.fillStyle = th.ground
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.fillStyle = th.top
      ctx.fillRect(r.x, r.y, r.w, Math.min(6, r.h))
      ctx.strokeStyle = th.edge
      ctx.lineWidth = 2
      ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2)
    }
    // 막대 인간
    const active = sim ? { seat: sim.seat, i: sim.idx } : { seat: cur.turn, i: actorOf(cur, cur.turn) }
    const act = actPoseRef.current
    if (act) {
      act.left--
      if (act.pose.weapon === 'kick') {
        // 차기: 6걸음에 뻗고, 잠깐 멈췄다가, 5걸음에 접는다
        const l = act.left
        act.pose.ext = l >= 14 ? (20 - l) / 6 : l > 5 ? 1 : l / 5
      }
      if (act.left <= 0) actPoseRef.current = null
    }
    for (let s = 0; s < units.length; s++) {
      for (let i = 0; i < units[s].length; i++) {
        const u = units[s][i]
        if (u.hp <= 0) continue
        const isActive = !finished && active.seat === s && active.i === i
        const m = modeRef.current
        const aiming = isActive && m === 'aim'
        let pose: Pose | null = null
        if (act && act.seat === s && act.i === i) pose = act.pose
        else if (aiming) {
          const [dx, dy] = aimVector(faceRef.current, angleRef.current)
          pose = { weapon: weaponRef.current, dx, dy, ext: 0, charge: chargeNow() }
        } else if (isActive && m === 'weapon') {
          pose = { weapon: weaponRef.current, dx: u.f, dy: weaponRef.current === 'rifle' ? 0.25 : 0, ext: 0, charge: 0 }
        }
        const face: 1 | -1 = pose ? (pose.dx >= 0 ? 1 : -1) : u.f
        drawStick(ctx, { ...u, f: face }, TEAM[s], aiming || pose ? null : u.x, pose, now)
        // 이름표: 이름 + 체력
        ctx.font = 'bold 13px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillStyle = INK
        ctx.fillText(pendingNamesRef.current[s]?.[i] || unitName(cur, s as 0 | 1, i), u.x, u.y - UNIT_H - 20)
        ctx.fillStyle = 'rgba(0,0,0,0.25)'
        ctx.fillRect(u.x - 12, u.y - UNIT_H - 16, 24, 3)
        ctx.fillStyle = TEAM[s]
        ctx.fillRect(u.x - 12, u.y - UNIT_H - 16, (24 * u.hp) / HP_MAX, 3)
        if (isActive && (m === 'idle' || m === 'walk' || m === 'weapon')) {
          const bob = Math.sin(now / 200) * 3
          ctx.fillStyle = TEAM[s]
          ctx.beginPath()
          ctx.moveTo(u.x - 7, u.y - UNIT_H - 42 + bob)
          ctx.lineTo(u.x + 7, u.y - UNIT_H - 42 + bob)
          ctx.lineTo(u.x, u.y - UNIT_H - 32 + bob)
          ctx.fill()
        }
        if (aiming) drawAim(ctx, u)
      }
    }
    // 수류탄
    if (sim?.grenade) {
      const g = sim.grenade
      const rot = g.x / 5
      // 도화선 불똥
      for (let k = 0; k < 3; k++) {
        const a = now / 60 + k * 2.1
        ctx.fillStyle = k === 0 ? 'rgba(255,240,150,0.95)' : 'rgba(255,150,40,0.8)'
        ctx.beginPath()
        ctx.arc(g.x + Math.cos(rot - 1.4) * 7 + Math.cos(a) * 2, g.y - 4 + Math.sin(rot - 1.4) * 7 + Math.sin(a) * 2, 1.4, 0, Math.PI * 2)
        ctx.fill()
      }
      drawGrenade(ctx, g.x, g.y - 4, rot, 1)
      // 남은 시간 말풍선
      const sec = `${Math.ceil(g.fuse / 60)}`
      const urgent = g.fuse <= 60
      ctx.fillStyle = urgent ? 'rgba(200,30,30,0.9)' : 'rgba(255,255,255,0.9)'
      ctx.beginPath()
      ctx.arc(g.x, g.y - 22, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = urgent ? '#ffffff' : INK
      ctx.font = 'bold 11px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(sec, g.x, g.y - 21.5)
      ctx.textBaseline = 'alphabetic'
    }
    // 효과
    const fx = fxRef.current
    for (const f of fx) f.t++
    fxRef.current = fx.filter((f) => f.t < FX_LIFE[f.kind])
    for (const f of fxRef.current) drawFx(ctx, f)
    // 위 머리줄(화면 고정): 팀 이름·남은 인원·체력 합계
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (let s = 0; s < 2; s++) {
      const team = units[s]
      const hp = team.reduce((a, u) => a + Math.max(0, u.hp), 0)
      const left = s === 0
      const x = left ? 8 : cw - 8
      ctx.textAlign = left ? 'left' : 'right'
      ctx.font = 'bold 13px sans-serif'
      ctx.fillStyle = TEAM[s]
      ctx.fillText(`${names[s]} · ${team.filter((u) => u.hp > 0).length}명`, x, 18)
      const bw = Math.min(140, cw * 0.3)
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.fillRect(left ? x : x - bw, 24, bw, 7)
      ctx.fillStyle = TEAM[s]
      const fw = (bw * hp) / (HP_MAX * team.length)
      ctx.fillRect(left ? x : x - fw, 24, fw, 7)
    }
  }

  function drawAim(ctx: CanvasRenderingContext2D, u: Unit) {
    const w = weaponRef.current
    const [ax, ay] = aimVector(faceRef.current, angleRef.current)
    const len = Math.sqrt(ax * ax + ay * ay)
    const nx = ax / len
    const ny = ay / len
    const hx = u.x
    const hy = u.y - HAND_Y
    if (w === 'kick') {
      // 찰 수 있는 거리
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.beginPath()
      ctx.arc(u.x + faceRef.current * 20, u.y - 14, 14, 0, Math.PI * 2)
      ctx.fill()
      return
    }
    // 점선 조준선(점이 바깥으로 흘러간다)
    const reach = w === 'rifle' ? 120 : 80
    const shift = (performance.now() / 40) % 12
    for (let d = 26 + shift; d < reach; d += 12) {
      const k = 1 - d / reach
      ctx.fillStyle = `rgba(20,20,20,${0.25 + 0.5 * k})`
      ctx.beginPath()
      ctx.arc(hx + nx * d, hy + ny * d, 1.3 + 1.2 * k, 0, Math.PI * 2)
      ctx.fill()
    }
    if (w === 'rifle') {
      // 조준경 십자
      const cx = hx + nx * reach
      const cy = hy + ny * reach
      ctx.strokeStyle = 'rgba(200,30,30,0.85)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(cx, cy, 7, 0, Math.PI * 2)
      ctx.moveTo(cx - 11, cy)
      ctx.lineTo(cx - 3, cy)
      ctx.moveTo(cx + 3, cy)
      ctx.lineTo(cx + 11, cy)
      ctx.moveTo(cx, cy - 11)
      ctx.lineTo(cx, cy - 3)
      ctx.moveTo(cx, cy + 3)
      ctx.lineTo(cx, cy + 11)
      ctx.stroke()
    }
  }

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (modeRef.current !== 'aim') return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY }
  }
  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const d = dragRef.current
    if (!d || modeRef.current !== 'aim') return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (dx * dx + dy * dy < 64) return
    const f: 1 | -1 = dx >= 0 ? 1 : -1
    const deg = weaponRef.current === 'kick' ? 0 : (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI
    setAim(f, deg)
    if (powered(weaponRef.current)) setPower(Math.round(Math.min(100, Math.sqrt(dx * dx + dy * dy) / 1.4)))
  }
  function onPointerUp(e: ReactPointerEvent<HTMLCanvasElement>) {
    const d = dragRef.current
    dragRef.current = null
    if (!d || modeRef.current !== 'aim') return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    const len = Math.sqrt(dx * dx + dy * dy)
    if (len < 12) return
    fireCurrent(Math.min(100, len / 1.4))
  }

  const hold = (key: 'l' | 'r' | 'j') => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault()
      keysRef.current[key] = true
    },
    onPointerUp: () => { keysRef.current[key] = false },
    onPointerLeave: () => { keysRef.current[key] = false },
    onPointerCancel: () => { keysRef.current[key] = false },
  })

  const canAct = myTurn && !busy
  const actorIdx = actorOf(v, v.turn)
  let hint = ''
  if (finished) hint = ''
  else if (mode === 'replay') hint = `${names[v.last?.seat ?? (v.turn === 0 ? 1 : 0)]}의 행동을 보는 중`
  else if (!myTurn) hint = `${names[v.turn]} 차례입니다`
  else if (mode === 'walk') hint = `${unitName(v, v.turn, actorIdx)} 차례: ◀ ▶로 걷고 점프(오래 누를수록 높이), 다 걸었으면 「이동 끝」`
  else if (mode === 'weapon') hint = '무기를 고르세요'
  else if (mode === 'aim') {
    hint = weapon === 'grenade'
      ? '화면을 끌어 방향·힘을 정해 던지거나, ▲▼로 각도를 정하고 「던지기」를 누르고 있다 놓으세요'
      : weapon === 'rifle'
        ? '화면을 끌어 조준해 쏘거나, ▲▼로 각도를 정하고 「쏘기」'
        : '화면을 옆으로 끌어 방향·세기를 정해 차거나, ◀ ▶로 방향을 정하고 「차기」를 누르고 있다 놓으세요'
  }

  const walkLeft = Math.max(0, WALK_STEPS_MAX - hud.steps)

  return (
    <div className={`stickman${full ? ' stickman-full' : ''}`} ref={rootRef}>
      {header && <div className="stack stickman-header">{header}</div>}
      <div className="stickman-stage" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="stickman-canvas"
          aria-label="전장"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { dragRef.current = null }}
        />
        <div className="stickman-tools">
          <button type="button" className="btn btn-ghost" onClick={() => setWhole((w) => !w)}>
            {whole ? '가까이 보기' : '전체 보기'}
          </button>
          <button type="button" className="btn btn-ghost" aria-pressed={full} onClick={toggleFull}>
            {full ? '전체화면 끝' : '전체화면'}
          </button>
        </div>
      </div>
      <div className="stickman-controls" aria-label="조작">
        {hint && <p className="muted stickman-hint">{hint}</p>}
        {canAct && mode === 'walk' && (
          <>
            <div className="stickman-meter" aria-label="남은 이동 거리">
              <span style={{ width: `${(100 * hud.budget) / WALK_BUDGET}%` }} />
            </div>
            <div className="stickman-row">
              <button type="button" className="btn" aria-label="왼쪽으로 걷기" {...hold('l')}>◀</button>
              <button type="button" className="btn" aria-label="점프" {...hold('j')}>점프</button>
              <button type="button" className="btn" aria-label="오른쪽으로 걷기" {...hold('r')}>▶</button>
              <button type="button" className="btn btn-primary" onClick={endWalk}>이동 끝</button>
            </div>
            {walkLeft < 180 && <p className="muted stickman-hint">걸을 시간이 {Math.ceil(walkLeft / 60)}초 남았습니다</p>}
          </>
        )}
        {canAct && (mode === 'weapon' || mode === 'aim') && (
          <div className="stickman-row">
            {([['grenade', '수류탄'], ['rifle', '총'], ['kick', '발차기'], ['stay', '가만히']] as [Weapon, string][]).map(([w, label], n) => (
              <button
                key={w}
                type="button"
                className={`btn${mode === 'aim' && weapon === w ? ' btn-primary' : ''}`}
                aria-pressed={mode === 'aim' && weapon === w}
                onClick={() => pickWeapon(w)}
              >
                <span className="stickman-key">{n + 1}</span>{label}
              </button>
            ))}
          </div>
        )}
        {canAct && mode === 'aim' && (
          <>
            <div className="stickman-row">
              <button type="button" className="btn" aria-label="왼쪽 보기" onClick={() => setAim(-1, angle)}>◀</button>
              {weapon !== 'kick' && (
                <>
                  <button type="button" className="btn" aria-label="각도 올리기" onClick={() => setAim(face, angle + 5)}>▲</button>
                  <button type="button" className="btn" aria-label="각도 내리기" onClick={() => setAim(face, angle - 5)}>▼</button>
                </>
              )}
              <button type="button" className="btn" aria-label="오른쪽 보기" onClick={() => setAim(1, angle)}>▶</button>
              {powered(weapon) ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onPointerDown={(e) => { e.preventDefault(); startPower() }}
                  onPointerUp={releasePower}
                  onPointerLeave={releasePower}
                >
                  {weapon === 'grenade' ? '던지기' : '차기'}
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => fireCurrent()}>
                  쏘기
                </button>
              )}
            </div>
            <p className="muted stickman-hint">
              {weapon !== 'kick' && `각도 ${angle}° · `}{powered(weapon) ? `힘 ${power}` : ''}
            </p>
            {powered(weapon) && (
              <div className="stickman-meter stickman-power" aria-label="힘"><span style={{ width: `${power}%` }} /></div>
            )}
          </>
        )}
        {canAct && (mode === 'weapon' || mode === 'aim') && (
          <button type="button" className="btn btn-ghost" onClick={beginWalk}>다시 걷기</button>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {mySeat !== null && !finished && editing === null && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              const seat = myTurn ? v.turn : mySeat
              const team = v.units[seat].length
              const from = pendingNamesRef.current[seat] ?? (v.names?.[seat]?.some((n) => n) ? v.names[seat] : shared ? [] : savedNames)
              setEditing({ seat, names: namesFor(from, team) })
            }}
          >
            내 막대 인간 이름 정하기
          </button>
        )}
        {editing !== null && (
          <form
            className="stickman-names"
            aria-label="내 막대 인간 이름"
            onSubmit={(e) => {
              e.preventDefault()
              const cleaned = editing.names.map(cleanName)
              pendingNamesRef.current[editing.seat] = cleaned
              if (!shared) {
                // 팀 인원보다 많이 저장해 둔 이름은 남긴다(다음 대국 인원이 더 많을 수 있다)
                const merged = [...cleaned, ...savedNames.slice(cleaned.length)]
                saveNames(merged)
                setSavedNames(merged)
              }
              setEditing(null)
            }}
          >
            {editing.names.map((n, i) => (
              <input
                key={i}
                className="input"
                aria-label={`${i + 1}번 이름`}
                placeholder={`${i + 1}번`}
                maxLength={NAME_MAX * 2}
                value={n}
                onChange={(e) => setEditing({ ...editing, names: editing.names.map((x, k) => (k === i ? e.target.value : x)) })}
              />
            ))}
            <div className="stickman-row">
              <button type="submit" className="btn btn-primary">저장</button>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>취소</button>
            </div>
            <p className="muted stickman-hint">이름은 {NAME_MAX}글자까지입니다. 다음 행동을 보낼 때 상대에게도 보입니다.</p>
          </form>
        )}
      </div>
      {footer && <div className="stack stickman-footer">{footer}</div>}
    </div>
  )
}

function addFx(fx: Fx[], e: SimEvent, sim: TurnSim) {
  if (e.t === 'boom') {
    const parts: Part[] = []
    for (let k = 0; k < 14; k++) {
      const a = Math.PI * (1 + Math.random())
      const sp = 120 + Math.random() * 260
      parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1.5 + Math.random() * 2.5 })
    }
    const smoke: Part[] = []
    for (let k = 0; k < 7; k++) {
      smoke.push({ x: e.x + (Math.random() - 0.5) * 50, y: e.y + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 20, vy: -20 - Math.random() * 30, r: 12 + Math.random() * 12 })
    }
    fx.push({ kind: 'boom', x: e.x, y: e.y, t: 0, parts, smoke })
  } else if (e.t === 'shot') {
    fx.push({ kind: 'shot', x: e.x0, y: e.y0, x1: e.x1, y1: e.y1, t: 0 })
    if (e.head) fx.push({ kind: 'dmg', x: e.x1, y: e.y1 - 24, t: 0, text: '헤드샷!' })
  }
  else if (e.t === 'splash') fx.push({ kind: 'splash', x: e.x, y: e.y, t: 0 })
  else if (e.t === 'kick') {
    // e는 찬 사람
    const u = sim.units[e.seat][e.i]
    fx.push({ kind: 'kick', x: u.x, y: u.y - 16, x1: u.f, t: 0 })
  } else if (e.t === 'hit' && e.dmg > 0) {
    const u = sim.units[e.seat][e.i]
    fx.push({ kind: 'dmg', x: u.x, y: u.y - UNIT_H - 26, t: 0, text: `-${e.dmg}` })
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, r0: number, r1: number, rot: number) {
  ctx.beginPath()
  for (let k = 0; k < n * 2; k++) {
    const r = k % 2 === 0 ? r1 : r0
    const a = rot + (Math.PI * k) / n
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    if (k === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function drawFx(ctx: CanvasRenderingContext2D, f: Fx) {
  const life = FX_LIFE[f.kind]
  const k = f.t / life
  if (f.kind === 'boom') {
    const dt = 1 / 60
    // 연기(뒤에)
    for (const p of f.smoke ?? []) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      const a = Math.max(0, 0.55 * (1 - k))
      ctx.fillStyle = `rgba(70,70,70,${a})`
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r * (0.6 + k), 0, Math.PI * 2)
      ctx.fill()
    }
    // 충격파 고리
    if (k < 0.5) {
      ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k * 2)})`
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(f.x, f.y, 20 + 140 * k, 0, Math.PI * 2)
      ctx.stroke()
    }
    // 불덩이: 흰 속 → 노랑 → 주황 → 빨강
    if (k < 0.6) {
      const q = k / 0.6
      const r = 26 + 46 * Math.sqrt(q)
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r)
      grad.addColorStop(0, `rgba(255,255,230,${1 - q})`)
      grad.addColorStop(0.35, `rgba(255,220,80,${1 - q})`)
      grad.addColorStop(0.7, `rgba(255,120,30,${0.9 * (1 - q)})`)
      grad.addColorStop(1, 'rgba(200,40,20,0)')
      ctx.fillStyle = grad
      star(ctx, f.x, f.y, 9, r * 0.75, r, f.t * 0.03)
      ctx.fill()
    }
    // 파편
    ctx.fillStyle = `rgba(60,45,30,${1 - k})`
    for (const p of f.parts ?? []) {
      p.vy += 700 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r)
    }
  } else if (f.kind === 'shot') {
    const x1 = f.x1 as number
    const y1 = f.y1 as number
    const dx = x1 - f.x
    const dy = y1 - f.y
    const len = Math.sqrt(dx * dx + dy * dy) || 1
    // 예광탄 줄(굵은 빛 + 가는 속)
    ctx.lineCap = 'round'
    ctx.strokeStyle = `rgba(255,200,80,${0.5 * (1 - k)})`
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(f.x, f.y)
    ctx.lineTo(x1, y1)
    ctx.stroke()
    ctx.strokeStyle = `rgba(255,255,220,${1 - k})`
    ctx.lineWidth = 1.5
    ctx.stroke()
    // 총구 불꽃
    if (f.t < 6) {
      const mx = f.x + (dx / len) * 26
      const my = f.y + (dy / len) * 26
      ctx.fillStyle = 'rgba(255,230,120,0.95)'
      star(ctx, mx, my, 5, 3, 9 - f.t, Math.atan2(dy, dx))
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.beginPath()
      ctx.arc(mx, my, 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
    // 맞은 자리 불똥
    ctx.strokeStyle = `rgba(255,220,120,${1 - k})`
    ctx.lineWidth = 1.5
    ctx.beginPath()
    for (let n = 0; n < 6; n++) {
      const a = (Math.PI * 2 * n) / 6 + 0.3
      const r0 = 2 + f.t * 0.6
      ctx.moveTo(x1 + Math.cos(a) * r0, y1 + Math.sin(a) * r0)
      ctx.lineTo(x1 + Math.cos(a) * (r0 + 4), y1 + Math.sin(a) * (r0 + 4))
    }
    ctx.stroke()
  } else if (f.kind === 'kick') {
    // 발이 지나간 자리(호) + 끝에 작은 충격
    const dir = (f.x1 as number) >= 0 ? 1 : -1
    if (f.t >= 3) {
      ctx.strokeStyle = `rgba(255,255,255,${0.85 * (1 - k)})`
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      ctx.beginPath()
      if (dir > 0) ctx.arc(f.x, f.y + 6, 20, -0.9, 0.5)
      else ctx.arc(f.x, f.y + 6, 20, Math.PI - 0.5, Math.PI + 0.9)
      ctx.stroke()
    }
    if (f.t >= 5 && f.t < 14) {
      ctx.fillStyle = `rgba(255,235,120,${1 - k})`
      star(ctx, f.x + dir * 24, f.y + 2, 6, 3, 8, 0.3)
      ctx.fill()
    }
  } else if (f.kind === 'splash') {
    ctx.strokeStyle = `rgba(255, 255, 255, ${1 - k})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(f.x, f.y, 6 + 24 * k, Math.PI, 0)
    ctx.stroke()
    ctx.fillStyle = `rgba(220,240,255,${1 - k})`
    for (let n = -2; n <= 2; n++) {
      ctx.beginPath()
      ctx.arc(f.x + n * 7, f.y - 30 * Math.sin(Math.PI * k) * (1 - Math.abs(n) * 0.25), 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (f.kind === 'dmg') {
    ctx.fillStyle = `rgba(200, 20, 20, ${1 - k})`
    ctx.font = 'bold 16px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(f.text as string, f.x, f.y - f.t * 0.6)
  }
}

/** 수류탄 그림(x, y 가운데, rot 돌린 각도) */
function drawGrenade(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, sc: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(sc, sc)
  // 몸통
  const grad = ctx.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, 6.5)
  grad.addColorStop(0, '#7fa04a')
  grad.addColorStop(1, '#2f4a18')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.ellipse(0, 1, 4.6, 5.6, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#1e3010'
  ctx.lineWidth = 0.8
  ctx.stroke()
  // 홈(격자)
  ctx.strokeStyle = 'rgba(20,35,10,0.7)'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  ctx.moveTo(-4.4, 1)
  ctx.lineTo(4.4, 1)
  ctx.moveTo(-3.6, -2)
  ctx.lineTo(3.6, -2)
  ctx.moveTo(-3.6, 4)
  ctx.lineTo(3.6, 4)
  ctx.moveTo(0, -4.4)
  ctx.lineTo(0, 6.4)
  ctx.stroke()
  // 머리쇠·손잡이·고리
  ctx.fillStyle = '#9aa0a6'
  ctx.fillRect(-2, -6.6, 4, 2.4)
  ctx.strokeStyle = '#c7ccd1'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(1.6, -6)
  ctx.quadraticCurveTo(5, -5, 4.6, 0.5)
  ctx.stroke()
  ctx.strokeStyle = '#d9b44a'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.arc(-3.2, -6.4, 1.7, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

/** 총 그림. 원점이 손, +x가 총구 쪽 */
function drawRifle(ctx: CanvasRenderingContext2D) {
  // 개머리
  ctx.fillStyle = '#7a4b22'
  ctx.beginPath()
  ctx.moveTo(-9, -1.5)
  ctx.lineTo(1, -2.2)
  ctx.lineTo(1, 2.2)
  ctx.lineTo(-9, 4.5)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#4a2c12'
  ctx.lineWidth = 0.7
  ctx.stroke()
  // 몸통·손잡이·탄창
  ctx.fillStyle = '#2b2f33'
  ctx.fillRect(1, -2.6, 12, 4.6)
  ctx.fillStyle = '#1b1e21'
  ctx.fillRect(3, 2, 2.4, 3.6)
  ctx.beginPath()
  ctx.moveTo(8, 2)
  ctx.lineTo(11, 2)
  ctx.lineTo(12.4, 7)
  ctx.lineTo(9.4, 7)
  ctx.closePath()
  ctx.fill()
  // 총열·총구
  ctx.fillStyle = '#3d4248'
  ctx.fillRect(13, -1.3, 13, 2.4)
  ctx.fillStyle = '#121416'
  ctx.fillRect(25, -1.8, 2.6, 3.4)
  // 조준경
  ctx.fillStyle = '#16191c'
  ctx.fillRect(4, -6, 9, 2.8)
  ctx.fillRect(7, -3.4, 2, 1)
  ctx.fillStyle = '#6fb7ff'
  ctx.fillRect(12.4, -5.6, 1, 2)
  // 빛
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(1, -2.6, 25, 1)
}

/** 막대 인간 하나. walkX가 있으면 그 x로 다리를 흔든다. pose가 있으면 무기를 든 자세 */
function drawStick(ctx: CanvasRenderingContext2D, u: Unit, team: string, walkX: number | null, pose: Pose | null = null, now = 0) {
  const x = u.x
  const y = u.y
  const f = u.f
  const swing = walkX === null ? 4 : Math.sin(walkX / 6) * 6
  const sx = x
  const sy = y - 30
  let nx = f as number
  let ny = 0
  if (pose) {
    const len = Math.sqrt(pose.dx * pose.dx + pose.dy * pose.dy) || 1
    nx = pose.dx / len
    ny = pose.dy / len
  }
  ctx.strokeStyle = INK
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  // 다리
  // 발차기 다리: 접은 자세(힘을 모을수록 무릎을 높이 당긴다) → 뻗은 자세
  let foot: [number, number] | null = null
  if (pose?.weapon === 'kick') {
    const e = pose.ext ?? 0
    const c = pose.charge ?? 0
    const kx = (8 - 2 * c) * (1 - e) + 11 * e
    const ky = (22 + 4 * c) * (1 - e) + 20 * e
    const fx = (3 - 5 * c) * (1 - e) + 22 * e
    const fy = (11 + 3 * c) * (1 - e) + 22 * e
    ctx.moveTo(x, y - 18)
    ctx.lineTo(x - f * 5, y)
    ctx.moveTo(x, y - 18)
    ctx.lineTo(x + f * kx, y - ky)
    ctx.lineTo(x + f * fx, y - fy)
    foot = [x + f * (fx + 1), y - fy]
  } else {
    ctx.moveTo(x, y - 18)
    ctx.lineTo(x - swing, y)
    ctx.moveTo(x, y - 18)
    ctx.lineTo(x + swing, y)
  }
  // 몸(발차기는 살짝 뒤로)
  const lean = pose?.weapon === 'kick' ? -f * (2 + 3 * (pose.ext ?? 0)) : 0
  ctx.moveTo(x, y - 18)
  ctx.lineTo(x + lean, y - 33)
  // 팔
  let grenadeAt: [number, number] | null = null
  if (pose?.weapon === 'rifle') {
    // 두 팔로 총을 겨눈다
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx + nx * 9, sy + ny * 9)
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx + nx * 17 - ny * f * 2, sy + ny * 17 + nx * f * 2)
  } else if (pose?.weapon === 'grenade') {
    // 던질 팔을 뒤로 젖히고 다른 팔로 방향을 가리킨다
    const bx = sx - nx * 11
    const by = sy - 8
    ctx.moveTo(sx, sy)
    ctx.lineTo(bx, by)
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx + nx * 10, sy + ny * 10)
    grenadeAt = [bx, by - 3]
  } else if (pose?.weapon === 'throw') {
    // 막 던진 팔
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx + nx * 12, sy + ny * 12)
    ctx.moveTo(sx, sy)
    ctx.lineTo(sx - f * 6, sy + 9)
  } else if (pose?.weapon === 'kick') {
    ctx.moveTo(sx + lean, sy)
    ctx.lineTo(sx + lean - f * 9, sy - 4)
    ctx.moveTo(sx + lean, sy)
    ctx.lineTo(sx + lean + f * 6, sy + 6)
  } else {
    ctx.moveTo(x, y - 30)
    ctx.lineTo(x + f * 10, y - HAND_Y + 2)
    ctx.moveTo(x, y - 30)
    ctx.lineTo(x - f * 6, y - 20)
  }
  ctx.stroke()
  // 신발(발차기)
  if (foot) {
    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.ellipse(foot[0], foot[1], 4, 2.6, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  // 총
  if (pose?.weapon === 'rifle') {
    ctx.save()
    ctx.translate(sx + nx * 9, sy + ny * 9)
    ctx.rotate(Math.atan2(ny, nx))
    if (nx < 0) ctx.scale(1, -1)
    drawRifle(ctx)
    ctx.restore()
  }
  if (grenadeAt) drawGrenade(ctx, grenadeAt[0], grenadeAt[1], Math.sin(now / 300) * 0.2, 0.9)
  // 머리
  const hx = x + lean
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.arc(hx, y - 38, 6, 0, Math.PI * 2)
  ctx.fill()
  // 팀 머리띠
  ctx.strokeStyle = team
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(hx - 6, y - 40)
  ctx.lineTo(hx + 6, y - 40)
  ctx.lineTo(hx - f * 10, y - 43)
  ctx.stroke()
}
