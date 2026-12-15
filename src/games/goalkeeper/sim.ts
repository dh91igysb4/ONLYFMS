// 골키퍼 판 시뮬레이션(순수, 결정적: 사칙연산·Math.sqrt만, 삼각함수 없음). 60Hz 걸음 하나에 키퍼 입력 하나를 받는다.
// 리매치(Sloclap) 골키퍼 메커니즘을 따른다: 박스 안에서만 장갑, 이동 방향 + 다이브 키로 몸을 날리고, 버티기 자세로 몸에 오는 공을 잡는다.
// 공격 하나 = 틈 → 키커 드리블 → 힘 모으기(길수록 강한 슛, 화면에서 읽을 수 있다) → 슛 → (쳐낸 공을 다른 키커가 다시 차는 리바운드) → 결과.
import {
  ATTACKS, BALL_R, BAR_Y, BOUNCE, BOUNCE_FRICTION, BOX_HALF_X, BOX_Z, CATCH_BONUS_PCT, CATCH_V, DRAG, DRIBBLE_V, DT, END_T,
  FIELD_HALF_X, FIELD_LEN, FLIGHT_MAX, GAP_T, GRAV, KEEPER, MOUTH_X, MOUTH_Y, NET_DEPTH, PARRY_E, PARRY_KEEP, POST_BOUNCE, POST_R,
  POST_X, ROLL_DECEL, RUNNER_V, SCORE_MAX, TICK_HZ,
} from './constants.ts'

export type Kind = 'power' | 'curl' | 'low' | 'chip'
export type Plan = {
  kind: Kind
  /** 일대일: 박스 앞까지 파고들고, 키퍼가 나와 있으면 칩슛으로 바꾼다 */
  one: boolean
  start: [number, number]
  kick: [number, number]
  /** 힘 0~1: 힘 모으는 시간과 공 속도 */
  power: number
  speed: number
  /** 감아차기 회전 크기(1/s), 휘는 쪽은 차는 자리로 정한다(curlSpin) */
  spin: number
  side: -1 | 1
  /** 기둥 안쪽에서 떨어진 거리, 높이 */
  margin: number
  ty: number
  /** 키퍼 반대쪽을 노릴 확률 */
  smart: number
  /** 이 확률 굴림 값(0~1): smart보다 작으면 키퍼 반대쪽 */
  roll: number
  rebound: boolean
  runner: [number, number]
  windup: number
  /** 이 공격의 점수(막으면 받는다) */
  d: number
}

export type Ball = { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number }
/** m: 엉덩이가 박스 밖으로 나가지 않는 가장 먼 거리 */
export type Dive = { t: number; dx: number; dz: number; u: number; x0: number; z0: number; jump: boolean; m: number }
export type Keeper = { x: number; z: number; vx: number; vz: number; dive: Dive | null; down: number; downDx: number; downDz: number; brace: boolean; touchAt: number }
export type Phase = 'gap' | 'dribble' | 'windup' | 'flight' | 'end'
export type Result = 'goal' | 'catch' | 'save'
export type Person = { x: number; z: number; fx: number; fz: number; run: number }

/** 슈팅 거리(메뉴 옵션 dist): mix 판이 갈수록 가까워짐(박스 둘레 → 일대일), near 일대일·박스 안, mid 박스 앞, far 먼 거리 */
export type Dist = 'mix' | 'near' | 'mid' | 'far'
export const DISTS: readonly Dist[] = ['mix', 'near', 'mid', 'far']

export type State = {
  seed: string
  dist: Dist
  tick: number
  attack: number
  phase: Phase
  /** 이 단계에 들어온 걸음 */
  phaseAt: number
  plan: Plan
  kicker: Person
  runner: Person & { on: boolean }
  ball: Ball
  /** 공을 가진 쪽 */
  held: 'kicker' | 'runner' | 'keeper' | null
  keeper: Keeper
  touched: boolean
  reboundUsed: boolean
  /** 마지막 슛 걸음 */
  kickAt: number
  /** 공이 골문을 지났다(그물 안) */
  inNet: boolean
  results: Result[]
  earned: number
  total: number
  done: boolean
  /** 화면 연출용 마지막 사건: 'kick' | 'parry' | 'catch' | 'goal' | 'post' | 'save' 와 그 걸음 */
  ev: string
  evAt: number
}

/** 키퍼 입력: 이동 방향(골대 기준 세계 x·z, −100~100), 다이브 높이(0~100, 카메라가 위를 보는 정도), 버튼(1 버티기, 2 다이브 누름) */
export type Input = { mx: number; mz: number; up: number; f: number }
export const F_BRACE = 1
export const F_DIVE = 2

// ---------------------------------------------------------------- 씨앗

function hash32(s: string, k: number): number {
  let h = 2166136261 ^ k
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export function rngOf(seed: string, k: number): () => number {
  let a = hash32(seed, k)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
const sgn = (v: number): -1 | 1 => (v < 0 ? -1 : 1)

// ---------------------------------------------------------------- 공격 계획

/** 공격 i의 계획(씨앗·번호의 순수 함수) */
export function planOf(seed: string, i: number, range: Dist = 'mix'): Plan {
  const r = rngOf(seed, i + 1)
  const stage = i / (ATTACKS - 1)
  const pick = r()
  let kind: Kind
  let one = false
  let dist: number
  if (range === 'near') {
    // 일대일: 박스 안까지 몰고 와 낮게·세게(키퍼가 나오면 칩슛)
    one = true
    kind = pick < 0.6 ? 'low' : 'power'
    dist = 5.5 + 3 * r()
  } else if (range === 'mid') {
    kind = pick < 0.4 ? 'power' : pick < 0.65 ? 'low' : 'curl'
    dist = 10.5 + 6 * r()
  } else if (range === 'far') {
    kind = pick < 0.55 ? 'power' : pick < 0.75 ? 'low' : 'curl'
    dist = 18 + 8 * r()
  } else {
    if (stage < 0.33) kind = pick < 0.6 ? 'power' : 'low'
    else if (stage < 0.68) kind = pick < 0.35 ? 'power' : pick < 0.6 ? 'low' : 'curl'
    else {
      one = pick < 0.55
      kind = one ? (r() < 0.6 ? 'low' : 'power') : r() < 0.5 ? 'curl' : 'power'
    }
    dist = one ? 5.5 + 3 * r() : stage < 0.33 ? 15 + 7 * r() : stage < 0.68 ? 10.5 + 7 * r() : 12 + 6 * r()
  }
  const kx = clamp((r() * 2 - 1) * Math.min(11, dist * 0.7), -13, 13)
  const kz = Math.max(4.5, Math.sqrt(Math.max(0, dist * dist - kx * kx)))
  const back = 5 + 4 * r()
  const dl = Math.sqrt(kx * kx + kz * kz)
  const jit = (r() * 2 - 1) * 2
  const sx = clamp(kx + (kx / dl) * back + (kz / dl) * jit, -FIELD_HALF_X + 1, FIELD_HALF_X - 1)
  const sz = clamp(kz + (kz / dl) * back - (kx / dl) * jit, 3, FIELD_LEN / 2)
  const power = 0.3 + 0.7 * r()
  const side: -1 | 1 = r() < 0.5 ? -1 : 1
  const speed = one ? (kind === 'low' ? 14 + 5 * power : 15 + 5 * power) : kind === 'power' ? 22 + 8 * power : kind === 'low' ? 19 + 7 * power : 18 + 5 * power
  const spin = kind === 'curl' ? 0.25 + 0.13 * r() : 0
  const margin = 0.25 + 0.9 * r()
  const ty = kind === 'low' ? 0.16 : kind === 'curl' ? 0.6 + 1.4 * r() : 0.3 + 1.7 * r()
  const rebound = r() < 0.25 + 0.4 * stage
  const rs = -sgn(kx)
  const runner: [number, number] = [rs * (4 + 5 * r()), 10 + 5 * r()]
  const d = Math.round(40 + 30 * power + 20 * stage + (kind === 'curl' ? 10 : 0) + (one ? 15 : 0))
  return {
    kind, one, start: [sx, sz], kick: [kx, kz], power, speed, spin, side, margin, ty, smart: 0.35 + 0.45 * stage, roll: r(),
    rebound, runner, windup: 0.35 + 0.6 * power, d,
  }
}

/** 한 판 전체 만점(공격마다 d × (100 + 잡기 덤)) */
export function totalOf(seed: string, range: Dist = 'mix'): number {
  let t = 0
  for (let i = 0; i < ATTACKS; i++) t += planOf(seed, i, range).d * (100 + CATCH_BONUS_PCT)
  return t
}

// ---------------------------------------------------------------- 공

/** 공 한 조각 걸음(골대 기둥·가로대·땅 튕김). 기둥에 맞으면 true */
export function ballStep(b: Ball, dt: number): boolean {
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz)
  const onGround = b.y <= BALL_R + 1e-6 && Math.abs(b.vy) < 1e-6
  let ax = -DRAG * sp * b.vx + b.spin * b.vz
  let az = -DRAG * sp * b.vz - b.spin * b.vx
  let ay = -DRAG * sp * b.vy - GRAV
  if (onGround) {
    ay = 0
    const h = Math.sqrt(b.vx * b.vx + b.vz * b.vz)
    if (h > 1e-6) {
      const dec = Math.min(h, ROLL_DECEL * dt) / dt
      ax -= (b.vx / h) * dec
      az -= (b.vz / h) * dec
    }
    b.spin *= 0.9
  }
  b.vx += ax * dt
  b.vy += ay * dt
  b.vz += az * dt
  b.x += b.vx * dt
  b.y += b.vy * dt
  b.z += b.vz * dt
  if (b.y < BALL_R) {
    b.y = BALL_R
    if (b.vy < -0.6) {
      b.vy = -b.vy * BOUNCE
      b.vx *= BOUNCE_FRICTION
      b.vz *= BOUNCE_FRICTION
    } else b.vy = 0
  }
  // 기둥(세로 원기둥)·가로대(가로 원기둥)
  let hit = false
  const rr = POST_R + BALL_R
  for (const px of [-POST_X, POST_X]) {
    if (b.y > BAR_Y) continue
    const dx = b.x - px, dz = b.z
    const d2 = dx * dx + dz * dz
    if (d2 < rr * rr && d2 > 1e-12) {
      const d = Math.sqrt(d2)
      const nx = dx / d, nz = dz / d
      const vn = b.vx * nx + b.vz * nz
      if (vn < 0) {
        b.vx -= (1 + POST_BOUNCE) * vn * nx
        b.vz -= (1 + POST_BOUNCE) * vn * nz
        hit = true
      }
      b.x = px + nx * rr
      b.z = nz * rr
    }
  }
  if (Math.abs(b.x) <= POST_X) {
    const dy = b.y - BAR_Y, dz = b.z
    const d2 = dy * dy + dz * dz
    if (d2 < rr * rr && d2 > 1e-12) {
      const d = Math.sqrt(d2)
      const ny = dy / d, nz = dz / d
      const vn = b.vy * ny + b.vz * nz
      if (vn < 0) {
        b.vy -= (1 + POST_BOUNCE) * vn * ny
        b.vz -= (1 + POST_BOUNCE) * vn * nz
        hit = true
      }
      b.y = BAR_Y + ny * rr
      b.z = nz * rr
    }
  }
  return hit
}

const SUB = 4

/** 골라인을 지난 자리(키퍼 없이 날린 경우). 못 지나면 null */
export function crossing(b0: Ball, maxT = 4, plane = 0): { x: number; y: number; t: number } | null {
  const b = { ...b0 }
  const dt = DT / SUB
  for (let k = 0; k < maxT / dt; k++) {
    const pz = b.z, px = b.x, py = b.y
    ballStep(b, dt)
    if (pz >= plane && b.z < plane) {
      const f = (pz - plane) / (pz - b.z)
      return { x: px + (b.x - px) * f, y: py + (b.y - py) * f, t: (k + f) * dt }
    }
  }
  return null
}

/** 감아차기 회전 부호: 가속 x = spin × vz(vz < 0)라 spin > 0이면 −x로 휜다 */
export function curlSpin(fromX: number, spin: number): number {
  return (fromX >= 0 ? 1 : -1) * Math.abs(spin)
}

/** 그 자리에서 (tx, ty)를 지나도록 차는 속도(속력 sp, 회전 spin 고정). 맞춰 가며 고친다 */
export function solveKick(x: number, z: number, tx: number, ty: number, sp: number, spin: number, lob: boolean): Ball {
  // 회전이 커서 못 맞추면 회전을 줄인다
  for (const k of [1, 0.5, 0]) {
    const b = solveOnce(x, z, tx, ty, sp, spin * k, lob)
    const c = crossing(b)
    if (c && Math.abs(c.x - tx) < 0.2 && Math.abs(c.y - ty) < 0.2) return b
    if (k === 0) return b
  }
  return solveOnce(x, z, tx, ty, sp, 0, lob)
}

function solveOnce(x: number, z: number, tx: number, ty: number, sp: number, spin: number, lob: boolean): Ball {
  const dx = tx - x, dz = -z, dy = ty - BALL_R
  const dh = Math.sqrt(dx * dx + dz * dz)
  let vx = (dx / dh) * sp, vz = (dz / dh) * sp
  let vy = (dy / dh) * sp + (lob ? 0.55 * sp : (GRAV * dh) / (2 * sp))
  const norm = () => {
    const n = Math.sqrt(vx * vx + vy * vy + vz * vz)
    vx = (vx / n) * sp; vy = (vy / n) * sp; vz = (vz / n) * sp
  }
  norm()
  for (let it = 0; it < 14; it++) {
    const c = crossing({ x, y: BALL_R, z, vx, vy, vz, spin })
    if (!c) {
      vy += 0.15 * sp
      norm()
      continue
    }
    const ex = tx - c.x, ey = ty - c.y
    if (ex * ex + ey * ey < 1e-4) break
    vx += ex / c.t
    vy += ey / c.t
    norm()
  }
  return { x, y: BALL_R, z, vx, vy, vz, spin }
}

// ---------------------------------------------------------------- 키퍼 몸

export type Capsule = { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number }

function diveAxis(d: Dive): [number, number, number] {
  if (d.jump) return [0, 1, 0]
  const u = d.u
  const x = d.dx * (1 - 0.6 * u), y = -0.25 + 1.5 * u, z = d.dz * (1 - 0.6 * u)
  const n = Math.sqrt(x * x + y * y + z * z)
  return [x / n, y / n, z / n]
}

/** 다이브 중 엉덩이 자리 */
export function diveHip(d: Dive): [number, number, number] {
  const s = Math.min(1, d.t / KEEPER.diveT)
  if (d.jump) return [d.x0, KEEPER.hip0 + KEEPER.jumpH * 4 * s * (1 - s), d.z0]
  const disp = Math.min(2 * KEEPER.diveDist * (s - (s * s) / 2), d.m)
  // 낮은 다이브는 엉덩이가 빨리 내려가고 손이 엉덩이보다 낮다, 높은 다이브는 솟는다
  const h = 0.15 + 0.95 * d.u
  const y = KEEPER.hip1 + (KEEPER.hip0 - KEEPER.hip1) * (1 - s) * (1 - s) + h * 4 * s * (1 - s)
  return [d.x0 + d.dx * disp, y, d.z0 + d.dz * disp]
}

/** 지금 키퍼 몸 판정 */
export function keeperBody(k: Keeper): Capsule {
  if (k.dive) {
    const [hx, hy, hz] = diveHip(k.dive)
    const [ax, ay, az] = diveAxis(k.dive)
    return {
      ax: hx - ax * KEEPER.toFeet, ay: Math.max(0.05, hy - ay * KEEPER.toFeet), az: hz - az * KEEPER.toFeet,
      bx: hx + ax * KEEPER.toHands, by: hy + ay * KEEPER.toHands, bz: hz + az * KEEPER.toHands, r: KEEPER.diveR,
    }
  }
  if (k.down > 0 && (k.downDx !== 0 || k.downDz !== 0)) {
    return { ax: k.x - k.downDx * 0.9, ay: 0.25, az: k.z - k.downDz * 0.9, bx: k.x + k.downDx * 1.0, by: 0.25, bz: k.z + k.downDz * 1.0, r: 0.25 }
  }
  if (k.brace) return { ax: k.x, ay: KEEPER.braceLo, az: k.z, bx: k.x, by: KEEPER.braceHi, bz: k.z, r: KEEPER.braceR }
  return { ax: k.x, ay: KEEPER.standLo, az: k.z, bx: k.x, by: KEEPER.standHi, bz: k.z, r: KEEPER.standR }
}

/** 점과 캡슐 축 사이 가장 가까운 점 */
function closest(c: Capsule, x: number, y: number, z: number): [number, number, number] {
  const ux = c.bx - c.ax, uy = c.by - c.ay, uz = c.bz - c.az
  const l2 = ux * ux + uy * uy + uz * uz
  const t = l2 > 0 ? clamp(((x - c.ax) * ux + (y - c.ay) * uy + (z - c.az) * uz) / l2, 0, 1) : 0
  return [c.ax + ux * t, c.ay + uy * t, c.az + uz * t]
}

/** 장갑이 있는가(박스 안) */
export function hasGloves(k: Keeper): boolean {
  const s = KEEPER.boxSlack
  return Math.abs(k.x) <= BOX_HALF_X + s && k.z <= BOX_Z + s
}

// ---------------------------------------------------------------- 판

function reset(s: State): void {
  const p = s.plan
  s.kicker = { x: p.start[0], z: p.start[1], fx: 0, fz: -1, run: 0 }
  s.runner = { x: p.runner[0], z: p.runner[1], fx: -p.runner[0], fz: -p.runner[1], run: 0, on: false }
  const n = Math.sqrt(s.runner.fx * s.runner.fx + s.runner.fz * s.runner.fz) || 1
  s.runner.fx /= n
  s.runner.fz /= n
  s.ball = { x: p.start[0], y: BALL_R, z: p.start[1] - 0.45, vx: 0, vy: 0, vz: 0, spin: 0 }
  s.held = 'kicker'
  s.keeper = { x: 0, z: 0.8, vx: 0, vz: 0, dive: null, down: 0, downDx: 0, downDz: 0, brace: false, touchAt: -1e9 }
  s.touched = false
  s.reboundUsed = false
  s.inNet = false
  s.kickAt = -1
}

export function initState(seed: string, dist: Dist = 'mix'): State {
  const plan = planOf(seed, 0, dist)
  const s = {
    seed, dist, tick: 0, attack: 0, phase: 'gap', phaseAt: 0, plan, results: [], earned: 0, total: totalOf(seed, dist), done: false, ev: '', evAt: -1e9,
  } as unknown as State
  reset(s)
  return s
}

export function cloneState(s: State): State {
  return {
    ...s,
    plan: s.plan,
    kicker: { ...s.kicker },
    runner: { ...s.runner },
    ball: { ...s.ball },
    keeper: { ...s.keeper, dive: s.keeper.dive ? { ...s.keeper.dive } : null },
    results: s.results.slice(),
  }
}

const since = (s: State, at: number) => (s.tick - at) / TICK_HZ

function setPhase(s: State, p: Phase): void {
  s.phase = p
  s.phaseAt = s.tick
}

function event(s: State, e: string): void {
  s.ev = e
  s.evAt = s.tick
}

function finishAttack(s: State, r: Result): void {
  if (s.phase === 'end') return
  s.results.push(r)
  const d = s.plan.d
  s.earned += r === 'catch' ? d * (100 + CATCH_BONUS_PCT) : r === 'save' ? d * 100 : 0
  event(s, r === 'goal' ? 'goal' : r === 'catch' ? 'catch' : 'save')
  setPhase(s, 'end')
}

function keeperStep(s: State, inp: Input): void {
  const k = s.keeper
  const dt = 1 / TICK_HZ
  if (k.dive) {
    k.dive.t += dt
    const [hx, , hz] = diveHip(k.dive)
    k.x = clamp(hx, -BOX_HALF_X, BOX_HALF_X)
    k.z = clamp(hz, KEEPER.minZ - 0.6, BOX_Z)
    if (k.dive.t >= KEEPER.diveT) {
      k.down = k.dive.jump ? 0.12 : KEEPER.recover
      k.downDx = k.dive.jump ? 0 : k.dive.dx
      k.downDz = k.dive.jump ? 0 : k.dive.dz
      k.dive = null
      k.vx = 0
      k.vz = 0
    }
    k.brace = false
    return
  }
  if (k.down > 0) {
    k.down = Math.max(0, k.down - dt)
    if (k.down === 0) {
      k.downDx = 0
      k.downDz = 0
      k.z = Math.max(KEEPER.minZ, k.z)
    }
    k.brace = false
    return
  }
  let mx = clamp(inp.mx, -100, 100) / 100, mz = clamp(inp.mz, -100, 100) / 100
  const ml = Math.sqrt(mx * mx + mz * mz)
  if (ml > 1) {
    mx /= ml
    mz /= ml
  }
  if (inp.f & F_DIVE) {
    const jump = ml < 0.2
    const n = ml > 1e-9 ? Math.sqrt(mx * mx + mz * mz) : 1
    const dx = jump ? 0 : mx / n, dz = jump ? 0 : mz / n
    k.dive = { t: 0, dx, dz, u: clamp(inp.up, 0, 100) / 100, x0: k.x, z0: k.z, jump, m: boxRoom(k.x, k.z, dx, dz) }
    k.brace = false
    return
  }
  k.brace = (inp.f & F_BRACE) !== 0
  const top = k.brace ? KEEPER.braceSpeed : KEEPER.speed
  const tx = mx * top, tz = mz * top
  const dvx = tx - k.vx, dvz = tz - k.vz
  const dv = Math.sqrt(dvx * dvx + dvz * dvz)
  const mv = KEEPER.accel * dt
  if (dv <= mv) {
    k.vx = tx
    k.vz = tz
  } else {
    k.vx += (dvx / dv) * mv
    k.vz += (dvz / dv) * mv
  }
  // 페널티 박스 밖으로는 못 나간다(2026-12-16 사용자 요청). 선에 닿으면 그쪽 속도를 지운다
  const nx = k.x + k.vx * dt, nz = k.z + k.vz * dt
  k.x = clamp(nx, -BOX_HALF_X, BOX_HALF_X)
  k.z = clamp(nz, KEEPER.minZ, BOX_Z)
  if (k.x !== nx) k.vx = 0
  if (nz > BOX_Z) k.vz = 0
}

/** (x, z)에서 (dx, dz) 쪽으로 박스 안에 머무는 가장 먼 거리 */
function boxRoom(x: number, z: number, dx: number, dz: number): number {
  let m = 1e9
  if (dx > 1e-9) m = Math.min(m, (BOX_HALF_X - x) / dx)
  if (dx < -1e-9) m = Math.min(m, (-BOX_HALF_X - x) / dx)
  if (dz > 1e-9) m = Math.min(m, (BOX_Z - z) / dz)
  if (dz < -1e-9) m = Math.min(m, (KEEPER.minZ - 0.6 - z) / dz)
  return Math.max(0, m)
}

function moveTo(p: Person, tx: number, tz: number, v: number): boolean {
  const dx = tx - p.x, dz = tz - p.z
  const d = Math.sqrt(dx * dx + dz * dz)
  const st = v / TICK_HZ
  if (d > 1e-9) {
    p.fx = dx / d
    p.fz = dz / d
  }
  if (d <= st) {
    p.x = tx
    p.z = tz
    return true
  }
  p.x += (dx / d) * st
  p.z += (dz / d) * st
  p.run += st
  return false
}

/** 차는 순간: 키퍼 자리를 보고 노릴 쪽을 정한다 */
function kickBall(s: State, fromX: number, fromZ: number, rebound: boolean): void {
  const p = s.plan
  const k = s.keeper
  // 공 → 골 가운데 줄 위 키퍼의 옆 위치: 키퍼가 오른쪽(+x)에 치우쳤으면 왼쪽을 노린다
  const t = fromZ > 1e-6 ? clamp((fromZ - k.z) / fromZ, 0, 1) : 0
  const lineX = fromX * (1 - t)
  const lean = k.x - lineX
  let side: -1 | 1 = p.side
  if (rebound || p.roll < p.smart) side = lean > 0 ? -1 : 1
  let kind: Kind = p.kind
  let sp = p.speed
  let ty = p.ty
  let spin = p.spin
  let margin = p.margin
  if (rebound) {
    kind = 'power'
    sp = 21
    ty = 0.4
    spin = 0
    margin = 0.5
  } else if (p.one) {
    const dx = fromX - k.x, dz = fromZ - k.z
    // 키퍼가 나와 있으면 머리 위로 넘긴다
    if (k.z > 2.2 && dx * dx + dz * dz > 2.5 * 2.5 && !k.dive) {
      kind = 'chip'
      sp = 11 + 3 * p.power
      ty = 1.7
      margin = 1.2
    }
  }
  // 감아차기는 키커 쪽에서 골 가운데 쪽으로 휜다(바깥을 보고 차서 안으로 감긴다)
  if (kind === 'curl') spin = curlSpin(fromX, spin)
  const tx = side * (MOUTH_X - margin)
  const b = solveKick(fromX, fromZ, tx, ty, sp, spin, kind === 'chip')
  s.ball = b
  s.held = null
  s.kickAt = s.tick
  event(s, 'kick')
}

function contact(s: State): void {
  if (s.held === 'keeper') return
  const k = s.keeper
  if (s.tick - k.touchAt < KEEPER.touchGap * TICK_HZ) return
  const c = keeperBody(k)
  const b = s.ball
  const [cx, cy, cz] = closest(c, b.x, b.y, b.z)
  const nx0 = b.x - cx, ny0 = b.y - cy, nz0 = b.z - cz
  const d2 = nx0 * nx0 + ny0 * ny0 + nz0 * nz0
  const rr = c.r + BALL_R
  if (d2 > rr * rr) return
  k.touchAt = s.tick
  s.touched = true
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz)
  const gloves = hasGloves(k)
  const lim = k.brace ? CATCH_V.brace : k.dive ? CATCH_V.dive : CATCH_V.stand
  if (s.held === 'kicker' || s.held === 'runner') {
    // 드리블 중인 공을 덮쳤다: 장갑이면 잡고, 아니면 걷어 낸 것으로 끝낸다
    s.held = gloves ? 'keeper' : null
    b.vx = 0; b.vy = 0; b.vz = 0
    finishAttack(s, gloves ? 'catch' : 'save')
    return
  }
  if (gloves && sp <= lim && !s.inNet) {
    s.held = 'keeper'
    b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0
    finishAttack(s, 'catch')
    return
  }
  // 쳐내기: 맞은 면에 반사, 속도를 줄이고 운동장 쪽으로
  const d = Math.sqrt(d2) || 1
  const nx = nx0 / d, ny = ny0 / d, nz = nz0 / d
  const vn = b.vx * nx + b.vy * ny + b.vz * nz
  if (vn < 0) {
    b.vx -= (1 + PARRY_E) * vn * nx
    b.vy -= (1 + PARRY_E) * vn * ny
    b.vz -= (1 + PARRY_E) * vn * nz
  }
  b.vx *= PARRY_KEEP
  b.vy *= PARRY_KEEP
  b.vz *= PARRY_KEEP
  b.vz = Math.max(b.vz, 1 + 0.2 * sp)
  b.spin = 0
  b.x = cx + nx * rr
  b.y = Math.max(BALL_R, cy + ny * rr)
  b.z = cz + nz * rr
  event(s, 'parry')
}

/** 걸음 하나 */
export function step(s: State, inp: Input): void {
  if (s.done) return
  s.tick++
  keeperStep(s, inp)
  const p = s.plan
  switch (s.phase) {
    case 'gap':
      if (since(s, s.phaseAt) >= GAP_T) setPhase(s, 'dribble')
      break
    case 'dribble': {
      const arrived = moveTo(s.kicker, p.kick[0], p.kick[1], DRIBBLE_V)
      if (arrived) {
        // 골 쪽을 보고 선다
        const dx = -s.kicker.x, dz = -s.kicker.z
        const n = Math.sqrt(dx * dx + dz * dz) || 1
        s.kicker.fx = dx / n
        s.kicker.fz = dz / n
        setPhase(s, 'windup')
      }
      break
    }
    case 'windup':
      if (since(s, s.phaseAt) >= p.windup) {
        kickBall(s, s.ball.x, s.ball.z, false)
        setPhase(s, 'flight')
      }
      break
    case 'flight': {
      const r = s.runner
      if (r.on && s.held === null) {
        if (moveTo(r, s.ball.x, s.ball.z + 0.4, RUNNER_V) || (r.x - s.ball.x) ** 2 + (r.z - s.ball.z - 0.4) ** 2 < 0.36) {
          r.on = false
          s.reboundUsed = true
          kickBall(s, s.ball.x, s.ball.z, true)
        }
      }
      break
    }
    case 'end':
      if (since(s, s.phaseAt) >= END_T) {
        s.attack++
        if (s.attack >= ATTACKS) {
          s.done = true
          return
        }
        s.plan = planOf(s.seed, s.attack, s.dist)
        reset(s)
        setPhase(s, 'gap')
      }
      break
  }
  // 공
  const b = s.ball
  if (s.held === 'kicker') {
    const ki = s.kicker
    b.x = ki.x + ki.fx * 0.45
    b.z = ki.z + ki.fz * 0.45
    b.y = BALL_R
  } else if (s.held === 'keeper') {
    const c = keeperBody(s.keeper)
    b.x = (c.ax + c.bx) / 2 + 0.0
    b.y = Math.max(BALL_R, c.by - 0.45)
    b.z = c.bz + 0.25
  } else if (s.held === null) {
    const dt = DT / SUB
    for (let k = 0; k < SUB; k++) {
      const pz = b.z, px = b.x, py = b.y
      if (ballStep(b, dt)) event(s, 'post')
      if (!s.inNet && pz >= -BALL_R && b.z < -BALL_R) {
        const f = (pz + BALL_R) / (pz - b.z)
        const cx = px + (b.x - px) * f, cy = py + (b.y - py) * f
        if (Math.abs(cx) < MOUTH_X && cy < MOUTH_Y) {
          s.inNet = true
          if (s.phase === 'flight') finishAttack(s, 'goal')
        }
      }
      if (s.inNet) {
        // 그물: 뒤로 더 못 가고 멈춘다
        if (b.z < -NET_DEPTH + BALL_R) {
          b.z = -NET_DEPTH + BALL_R
          b.vz = 0
          b.vx *= 0.3
        }
        b.x = clamp(b.x, -MOUTH_X + BALL_R, MOUTH_X - BALL_R)
        if (b.y > MOUTH_Y - BALL_R) {
          b.y = MOUTH_Y - BALL_R
          b.vy = Math.min(0, b.vy)
        }
      }
      if (s.phase === 'flight' && !s.inNet) contact(s)
      if (s.held !== null) break
    }
  }
  if (s.phase === 'gap' || s.phase === 'dribble' || s.phase === 'windup') contact(s)
  // 공격 끝 판정(슛 뒤)
  if (s.phase === 'flight' && s.held === null && !s.inNet) {
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz)
    const out = Math.abs(b.x) > FIELD_HALF_X + 0.5 || b.z < -BALL_R || b.z > FIELD_LEN
    const resting = sp < 0.5 && b.y <= BALL_R + 1e-3
    const canRebound = p.rebound && s.touched && !s.reboundUsed && b.z < 14 && !out
    if (canRebound && !s.runner.on && sp < 7) s.runner.on = true
    const settled = s.touched && !canRebound && !s.runner.on && since(s, s.keeper.touchAt) > 0.8
    if (out || settled || (resting && !canRebound) || since(s, s.kickAt) > FLIGHT_MAX) finishAttack(s, 'save')
  }
}

export function scoreOf(s: State): number {
  return s.total > 0 ? Math.min(SCORE_MAX, Math.floor((s.earned * SCORE_MAX) / s.total)) : 0
}
