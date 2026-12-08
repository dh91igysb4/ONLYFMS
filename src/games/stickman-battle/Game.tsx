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

type Fx = { kind: 'boom' | 'shot' | 'splash' | 'dmg'; x: number; y: number; x1?: number; y1?: number; t: number; text?: string }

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

  // 내 차례 시작
  useEffect(() => {
    if (!myTurn || mode !== 'idle') return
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
    if (w === 'grenade') action.power = Math.max(1, Math.min(100, Math.round(pw ?? 1)))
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
    if (weaponRef.current !== 'grenade') {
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
      for (const e of sim.events) addFx(fxRef.current, e, sim)
      sim.events = []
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
      else {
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
    const viewW = wholeRef.current ? WORLD_W : wide ? 1100 : 600
    const viewH = wholeRef.current ? WORLD_H : wide ? 620 : 660
    const scale = cw / viewW
    const ch = Math.round(viewH * scale)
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
    const clampX = (x: number) => Math.max(viewW / 2, Math.min(WORLD_W - viewW / 2, x))
    const clampY = (y: number) => Math.max(viewH / 2, Math.min(WORLD_H - viewH / 2, y))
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
    ctx.fillRect(-200, -200, WORLD_W + 400, WORLD_H + 400)
    // 물
    ctx.fillStyle = WATER
    ctx.fillRect(-200, mp.water, WORLD_W + 400, WORLD_H - mp.water + 400)
    ctx.fillStyle = WATER_TOP
    const wave = (now / 400) % (Math.PI * 2)
    for (let x = -200; x < WORLD_W + 200; x += 40) {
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
    for (let s = 0; s < units.length; s++) {
      for (let i = 0; i < units[s].length; i++) {
        const u = units[s][i]
        if (u.hp <= 0) continue
        const isActive = !finished && active.seat === s && active.i === i
        const aiming = isActive && modeRef.current === 'aim'
        drawStick(ctx, aiming ? { ...u, f: faceRef.current } : u, TEAM[s], aiming ? null : u.x)
        // 이름표: 이름 + 체력
        ctx.font = 'bold 13px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillStyle = INK
        ctx.fillText(pendingNamesRef.current[s]?.[i] || unitName(cur, s as 0 | 1, i), u.x, u.y - UNIT_H - 20)
        ctx.fillStyle = TEAM[s]
        ctx.fillRect(u.x - 12, u.y - UNIT_H - 16, (24 * u.hp) / HP_MAX, 3)
        if (isActive && (modeRef.current === 'idle' || modeRef.current === 'walk' || modeRef.current === 'weapon')) {
          const bob = Math.sin(now / 200) * 3
          ctx.fillStyle = TEAM[s]
          ctx.beginPath()
          ctx.moveTo(u.x - 7, u.y - UNIT_H - 42 + bob)
          ctx.lineTo(u.x + 7, u.y - UNIT_H - 42 + bob)
          ctx.lineTo(u.x, u.y - UNIT_H - 32 + bob)
          ctx.fill()
        }
        if (isActive && modeRef.current === 'aim') drawAim(ctx, u)
      }
    }
    // 수류탄
    if (sim?.grenade) {
      const g = sim.grenade
      ctx.fillStyle = '#3f7d2c'
      ctx.beginPath()
      ctx.arc(g.x, g.y - 4, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = INK
      ctx.font = 'bold 12px sans-serif'
      ctx.fillText(`${Math.ceil(g.fuse / 60)}`, g.x, g.y - 14)
    }
    // 효과
    const fx = fxRef.current
    for (const f of fx) f.t++
    fxRef.current = fx.filter((f) => f.t < (f.kind === 'dmg' ? 70 : 30))
    for (const f of fxRef.current) {
      const k = f.t / 30
      if (f.kind === 'boom') {
        ctx.fillStyle = `rgba(255, ${Math.round(180 - 120 * k)}, 40, ${1 - k})`
        ctx.beginPath()
        ctx.arc(f.x, f.y, 20 + 60 * k, 0, Math.PI * 2)
        ctx.fill()
      } else if (f.kind === 'shot') {
        ctx.strokeStyle = `rgba(255, 230, 120, ${1 - k})`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(f.x, f.y)
        ctx.lineTo(f.x1 as number, f.y1 as number)
        ctx.stroke()
      } else if (f.kind === 'splash') {
        ctx.strokeStyle = `rgba(255, 255, 255, ${1 - k})`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(f.x, f.y, 6 + 24 * k, Math.PI, 0)
        ctx.stroke()
      } else if (f.kind === 'dmg') {
        ctx.fillStyle = `rgba(200, 20, 20, ${1 - f.t / 70})`
        ctx.font = 'bold 16px sans-serif'
        ctx.fillText(f.text as string, f.x, f.y - f.t * 0.6)
      }
    }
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
    const [ax, ay] = aimVector(faceRef.current, angleRef.current)
    const len = Math.sqrt(ax * ax + ay * ay)
    const hx = u.x
    const hy = u.y - HAND_Y
    ctx.strokeStyle = 'rgba(20,20,20,0.7)'
    ctx.setLineDash([6, 6])
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(hx, hy)
    ctx.lineTo(hx + (ax / len) * 70, hy + (ay / len) * 70)
    ctx.stroke()
    ctx.setLineDash([])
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
    if (weaponRef.current === 'grenade') setPower(Math.round(Math.min(100, Math.sqrt(dx * dx + dy * dy) / 1.4)))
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
  else if (!myTurn) hint = mode === 'replay' ? `${names[v.turn === 0 ? 1 : 0]}의 행동` : `${names[v.turn]} 차례예요`
  else if (mode === 'walk') hint = `${unitName(v, v.turn, actorIdx)} 차례: ◀ ▶로 걷고 점프, 다 걸었으면 「이동 끝」`
  else if (mode === 'weapon') hint = '무기를 고르세요'
  else if (mode === 'aim') {
    hint = weapon === 'grenade'
      ? '화면을 끌어 방향·힘을 정해 던지거나, ▲▼로 각도를 정하고 「던지기」를 누르고 있다 놓으세요'
      : weapon === 'rifle'
        ? '화면을 끌어 조준해 쏘거나, ▲▼로 각도를 정하고 「쏘기」'
        : '◀ ▶로 방향을 정하고 「차기」'
  }

  const walkLeft = Math.max(0, WALK_STEPS_MAX - hud.steps)

  return (
    <div className="stickman">
      {header && <div className="stack">{header}</div>}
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
        <button type="button" className="btn btn-ghost stickman-whole" onClick={() => setWhole((w) => !w)}>
          {whole ? '가까이 보기' : '전체 보기'}
        </button>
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
            {walkLeft < 180 && <p className="muted stickman-hint">걸을 시간이 {Math.ceil(walkLeft / 60)}초 남았어요</p>}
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
              {weapon === 'grenade' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onPointerDown={(e) => { e.preventDefault(); startPower() }}
                  onPointerUp={releasePower}
                  onPointerLeave={releasePower}
                >
                  던지기
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => fireCurrent()}>
                  {weapon === 'rifle' ? '쏘기' : '차기'}
                </button>
              )}
            </div>
            <p className="muted stickman-hint">
              {weapon !== 'kick' && `각도 ${angle}°`}{weapon === 'grenade' && ` · 힘 ${power}`}
            </p>
            {weapon === 'grenade' && (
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
            <p className="muted stickman-hint">이름은 {NAME_MAX}글자까지예요. 다음 행동을 보낼 때 상대에게도 보여요.</p>
          </form>
        )}
      </div>
      {footer && <div className="stack">{footer}</div>}
    </div>
  )
}

function addFx(fx: Fx[], e: SimEvent, sim: TurnSim) {
  if (e.t === 'boom') fx.push({ kind: 'boom', x: e.x, y: e.y, t: 0 })
  else if (e.t === 'shot') fx.push({ kind: 'shot', x: e.x0, y: e.y0, x1: e.x1, y1: e.y1, t: 0 })
  else if (e.t === 'splash') fx.push({ kind: 'splash', x: e.x, y: e.y, t: 0 })
  else if (e.t === 'hit' && e.dmg > 0) {
    const u = sim.units[e.seat][e.i]
    fx.push({ kind: 'dmg', x: u.x, y: u.y - UNIT_H - 26, t: 0, text: `-${e.dmg}` })
  }
}

/** 막대 인간 하나. walkX가 있으면 그 x로 다리를 흔든다 */
function drawStick(ctx: CanvasRenderingContext2D, u: Unit, team: string, walkX: number | null) {
  const x = u.x
  const y = u.y
  const swing = walkX === null ? 4 : Math.sin(walkX / 6) * 6
  ctx.strokeStyle = INK
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  // 다리
  ctx.moveTo(x, y - 18)
  ctx.lineTo(x - swing, y)
  ctx.moveTo(x, y - 18)
  ctx.lineTo(x + swing, y)
  // 몸
  ctx.moveTo(x, y - 18)
  ctx.lineTo(x, y - 33)
  // 팔(바라보는 쪽으로)
  ctx.moveTo(x, y - 30)
  ctx.lineTo(x + u.f * 10, y - HAND_Y + 2)
  ctx.moveTo(x, y - 30)
  ctx.lineTo(x - u.f * 6, y - 20)
  ctx.stroke()
  // 머리
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.arc(x, y - 38, 6, 0, Math.PI * 2)
  ctx.fill()
  // 팀 머리띠
  ctx.strokeStyle = team
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(x - 6, y - 40)
  ctx.lineTo(x + 6, y - 40)
  ctx.lineTo(x - u.f * 10, y - 43)
  ctx.stroke()
}
