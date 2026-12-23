// 레벨 도전 (설계 docs/superpowers/specs/2026-12-23-aim-range-reticle-ladder-design.md §2).
// 움직이는 봇을 제한 시간 안에 정해진 수만큼 잡으면 다음 레벨로 간다. 순수 함수, 사칙연산·Math.sqrt만.
// 시간은 고정 걸음(STEP_MS)으로 나아가고, 쏨·이동은 사건 [시각, 종류, a, b]로 들어온다. 같은 사건이면 결과가 같다.
import { AIM_LIMIT, AIM_UNIT, EYE_Y, LADDER, WEAPONS } from './constants.ts'
import type { Weapon } from './constants.ts'
import { dirOf, validAim } from './aim.ts'
import type { Vec } from './aim.ts'
import { randAt } from './targets.ts'

/** 봇 하나. t0부터 (x, z)에서 (vx, vz) mm/s로 등속. 죽었으면 alive가 false이고 until에 새로 뜬다 */
export type Bot = { id: number; alive: boolean; hp: number; t0: number; x: number; z: number; vx: number; vz: number; until: number; k: number }
/** 날아가는 탄: t0에 (x, y, z)를 떠난 단위 방향 d */
export type Bolt = { t0: number; x: number; y: number; z: number; d: Vec }
export type Ladder = {
  t: number
  /** 끝낸 걸음 수 */
  step: number
  level: number
  kills: number
  /** 이 레벨이 끝나는 시각(ms) */
  levelEnd: number
  /** 깬 가장 높은 레벨과, 그보다 높은 레벨에서 채운 가장 큰 몫(1/1000) */
  cleared: number
  part: number
  fails: number
  /** 지금까지 만든 봇 수 */
  n: number
  bots: Bot[]
  bolts: Bolt[]
  ammo: number
  nextShot: number
  reloadUntil: number
  /** 플레이어 자리(mm)와 속도(mm/s) */
  px: number
  pz: number
  pvx: number
  pvz: number
  shots: number
  hits: number
  heads: number
  totalKills: number
  over: boolean
}

export const EV = { shot: 0, move: 1, reload: 2, tick: 3 } as const
/** 이동 키 비트 */
export const KEY = { fwd: 1, back: 2, left: 4, right: 8 } as const

export const levelMs = (level: number): number => LADDER.levelMs - LADDER.cutMs * Math.max(0, level - LADDER.cutFrom)
export const needOf = (level: number, w: Weapon): number => Math.min(WEAPONS[w].needMax, LADDER.needMin + Math.floor((level - 1) / LADDER.needEvery))

/** 방향을 바꾸기까지의 시간 범위(ms). 레벨 turnCap까지 줄어들고, 투사체 무기는 조금 길다 */
export function turnRange(level: number, w: Weapon): [number, number] {
  const u = (Math.min(level, LADDER.turnCap) - 1) / (LADDER.turnCap - 1)
  const k = WEAPONS[w].speed > 0 ? LADDER.projectileTurn : 1
  const at = (r: readonly [number, number]): number => Math.round((r[0] + (r[1] - r[0]) * u) * k)
  return [at(LADDER.turnLo), at(LADDER.turnHi)]
}

const lerp = (lo: number, hi: number, u: number): number => Math.round(lo + (hi - lo) * u)

/** 다음 등속 구간. strafePct는 좌우로만, 나머지는 여덟 방향 가운데 하나 */
function turn(seed: string, b: Bot, t: number, level: number, w: Weapon): Bot {
  const x = botX(b, t)
  const z = botZ(b, t)
  const r = (s: number): number => randAt(seed, s, b.id * 4096 + b.k)
  const [lo, hi] = turnRange(level, w)
  const dur = lerp(lo, hi, r(20))
  let dx = r(21) < 0.5 ? -1 : 1
  let dz = 0
  if (r(22) * 100 >= LADDER.strafePct) {
    const i = Math.floor(r(23) * 8)
    dx = [1, 1, 0, -1, -1, -1, 0, 1][i]
    dz = [0, 1, 1, 1, 0, -1, -1, -1][i]
  }
  const v = dx !== 0 && dz !== 0 ? LADDER.botSpeed * 0.7071 : LADDER.botSpeed
  // 구간 끝이 범위를 벗어나면 안쪽으로 돈다
  const reach = (v * dur) / 1000
  if (Math.abs(x + dx * reach) > LADDER.x) dx = x > 0 ? -1 : 1
  if (dz !== 0 && z + dz * reach > LADDER.zMax) dz = -1
  if (dz !== 0 && z + dz * reach < LADDER.zMin) dz = 1
  return { ...b, t0: t, x, z, vx: Math.round(dx * v), vz: Math.round(dz * v), until: t + dur, k: b.k + 1 }
}

function spawn(seed: string, id: number, t: number, level: number, w: Weapon): Bot {
  const b: Bot = {
    id, alive: true, hp: LADDER.hp, t0: t, x: lerp(-LADDER.x, LADDER.x, randAt(seed, 24, id)),
    z: lerp(LADDER.zMin, LADDER.zMax, randAt(seed, 25, id)), vx: 0, vz: 0, until: t, k: 0,
  }
  return turn(seed, b, t, level, w)
}

const clampX = (x: number): number => Math.max(-LADDER.x, Math.min(LADDER.x, x))
export const botX = (b: Bot, t: number): number => clampX(b.x + (b.vx * (t - b.t0)) / 1000)
export const botZ = (b: Bot, t: number): number => Math.max(LADDER.zMin, Math.min(LADDER.zMax, b.z + (b.vz * (t - b.t0)) / 1000))

/** 시각 t의 눈 자리(x, z). 마지막 걸음부터 등속 */
export function eyeAt(s: Ladder, t: number): [number, number] {
  const dt = (t - s.t) / 1000
  const c = (v: number, m: number): number => Math.max(-m, Math.min(m, v))
  return [c(s.px + s.pvx * dt, LADDER.px), c(s.pz + s.pvz * dt, LADDER.pz)]
}

export function initLadder(seed: string, w: Weapon): Ladder {
  return {
    t: 0, step: 0, level: 1, kills: 0, levelEnd: levelMs(1), cleared: 0, part: 0, fails: 0,
    n: LADDER.count, bots: Array.from({ length: LADDER.count }, (_, i) => spawn(seed, i, 0, 1, w)), bolts: [],
    ammo: WEAPONS[w].ammo, nextShot: 0, reloadUntil: 0, px: 0, pz: 0, pvx: 0, pvz: 0,
    shots: 0, hits: 0, heads: 0, totalKills: 0, over: false,
  }
}

/** 부위마다 (중심에서 벗어난 거리 ÷ 반지름). 1 이하면 맞음. 둘 다 맞으면 더 가운데를 맞힌 부위 */
function part(headD: number, headR: number, bodyD: number, bodyR: number): 'head' | 'body' | null {
  const h = headD / headR
  const b = bodyD / bodyR
  if (h > 1 && b > 1) return null
  return h <= b ? 'head' : 'body'
}
const FOOT = -EYE_Y
const HEAD_Y = FOOT + LADDER.h - LADDER.headR
const BODY_LO = FOOT + LADDER.bodyR
const BODY_HI = FOOT + LADDER.h - 2 * LADDER.headR - LADDER.bodyR

/**
 * 선분 p→q(봇 기준 상대 좌표, 봇 축 = x 0·z 0)가 봇에 닿는가. u는 가장 가까운 점의 자리(0~1).
 * 세로 축까지의 거리를 재므로 머리(구)·몸(세로 캡슐) 모두 같은 u에서 본다.
 */
function sweep(p: Vec, q: Vec, r: number): { u: number; hit: 'head' | 'body' } | null {
  const dx = q[0] - p[0]
  const dz = q[2] - p[2]
  const len = dx * dx + dz * dz
  const u = len > 0 ? Math.max(0, Math.min(1, -(p[0] * dx + p[2] * dz) / len)) : 0
  const x = p[0] + dx * u
  const z = p[2] + dz * u
  const y = p[1] + (q[1] - p[1]) * u
  const flat = x * x + z * z
  const hy = y - HEAD_Y
  const by = y - Math.max(BODY_LO, Math.min(BODY_HI, y))
  const hit = part(Math.sqrt(flat + hy * hy), LADDER.headR + r, Math.sqrt(flat + by * by), LADDER.bodyR + r)
  return hit ? { u, hit } : null
}

/** 가장 먼저 닿는 봇. from·to는 맵 좌표, 봇 자리는 시각 ta→tb로 움직인다 */
function firstHit(s: Ladder, from: Vec, to: Vec, ta: number, tb: number, r: number): { i: number; hit: 'head' | 'body' } | null {
  let best: { i: number; hit: 'head' | 'body'; u: number } | null = null
  s.bots.forEach((b, i) => {
    if (!b.alive) return
    const h = sweep([from[0] - botX(b, ta), from[1], from[2] - botZ(b, ta)], [to[0] - botX(b, tb), to[1], to[2] - botZ(b, tb)], r)
    if (h && (!best || h.u < best.u)) best = { i, hit: h.hit, u: h.u }
  })
  return best
}

function hurt(s: Ladder, i: number, hit: 'head' | 'body', t: number, w: Weapon): Ladder {
  const W = WEAPONS[w]
  const hp = s.bots[i].hp - W.dmg * (hit === 'head' ? W.head : 1)
  const bots = s.bots.slice()
  const dead = hp <= 0
  bots[i] = dead
    ? { ...bots[i], alive: false, hp: 0, x: botX(bots[i], t), z: botZ(bots[i], t), vx: 0, vz: 0, t0: t, until: t + LADDER.respawnMs }
    : { ...bots[i], hp }
  const crit = hit === 'head' && W.head > 1
  const n: Ladder = { ...s, bots, hits: s.hits + 1, heads: s.heads + (crit ? 1 : 0) }
  return dead ? scored({ ...n, kills: s.kills + 1, totalKills: s.totalKills + 1 }, t, w) : n
}

/** 한 마리 잡은 뒤: 수를 채웠으면 다음 레벨. skipMs 넘게 남기고 깨면 한 레벨을 건너뛴다 */
function scored(s: Ladder, t: number, w: Weapon): Ladder {
  const need = needOf(s.level, w)
  if (s.kills < need) {
    return s.level > s.cleared ? { ...s, part: Math.max(s.part, Math.floor((s.kills * 1000) / need)) } : s
  }
  const cleared = Math.max(s.cleared, s.level)
  const n = { ...s, cleared, part: cleared > s.cleared ? 0 : s.part, kills: 0 }
  if (s.level >= LADDER.maxLevel) return { ...n, over: true }
  const level = Math.min(LADDER.maxLevel, s.level + (s.levelEnd - t > LADDER.skipMs ? 2 : 1))
  return { ...n, level, levelEnd: t + levelMs(level) }
}

const stepTime = (k: number): number => k * LADDER.stepMs

function oneStep(s0: Ladder, seed: string, w: Weapon): Ladder {
  const t = stepTime(s0.step + 1)
  const [px, pz] = eyeAt(s0, t)
  let s: Ladder = { ...s0, step: s0.step + 1 }
  // 날아가는 탄: 앞 걸음부터 이 걸음까지 훑는다
  if (s.bolts.length > 0) {
    const W = WEAPONS[w]
    const left: Bolt[] = []
    for (const b of s.bolts) {
      const from = Math.max(b.t0, t - LADDER.stepMs)
      const at = (q: number): Vec => {
        const m = (W.speed * (q - b.t0)) / 1000
        return [b.x + b.d[0] * m, b.y + b.d[1] * m, b.z + b.d[2] * m]
      }
      const end = at(t)
      const h = firstHit(s, at(from), end, from, t, W.r)
      if (h) s = hurt(s, h.i, h.hit, t, w)
      else if (end[2] < LADDER.zMax + 6000 && end[1] > FOOT) left.push(b)
    }
    s = { ...s, bolts: left }
  }
  s = { ...s, t, px, pz }
  if (s.over) return s
  if (s.bots.some((b) => t >= b.until)) {
    let n = s.n
    const bots = s.bots.map((b) => (t < b.until ? b : b.alive ? turn(seed, b, t, s.level, w) : spawn(seed, n++, t, s.level, w)))
    s = { ...s, n, bots }
  }
  if (s.reloadUntil > 0 && t >= s.reloadUntil) s = { ...s, reloadUntil: 0, ammo: WEAPONS[w].ammo }
  if (t >= s.levelEnd) {
    // 시간 초과: 한 레벨 내려가고 봇 체력이 모두 찬다. fails번째면 끝
    const fails = s.fails + 1
    const level = Math.max(1, s.level - 1)
    s = {
      ...s, fails, kills: 0, over: fails >= LADDER.fails, level: fails >= LADDER.fails ? s.level : level,
      levelEnd: t + levelMs(level), bots: s.bots.map((b) => (b.alive ? { ...b, hp: LADDER.hp } : b)),
    }
  }
  return t >= LADDER.maxMs ? { ...s, over: true } : s
}

/** 시각 t까지 나아간 상태(걸음 단위) */
export function advance(s: Ladder, seed: string, w: Weapon, t: number): Ladder {
  while (!s.over && stepTime(s.step + 1) <= t) s = oneStep(s, seed, w)
  return s
}

export const canShoot = (s: Ladder, t: number): boolean => !s.over && t >= s.nextShot && s.reloadUntil === 0 && s.ammo > 0

/** 이동 키와 보는 쪽(tan yaw)으로 만든 속도(mm/s). 뒤로는 느리다 */
export function moveVel(mask: number, a: number): [number, number] {
  const f = (mask & KEY.fwd ? 1 : 0) - (mask & KEY.back ? 1 : 0)
  const r = (mask & KEY.right ? 1 : 0) - (mask & KEY.left ? 1 : 0)
  if (f === 0 && r === 0) return [0, 0]
  const x = a / AIM_UNIT
  const n = Math.sqrt(1 + x * x) * Math.sqrt(f * f + r * r)
  const v = f < 0 ? (r === 0 ? LADDER.backSpeed : LADDER.backDiagSpeed) : LADDER.speed
  return [Math.round(((f * x + r) / n) * v), Math.round(((f - r * x) / n) * v)]
}

function shootAt(s: Ladder, t: number, a: number, b: number, w: Weapon): Ladder {
  const W = WEAPONS[w]
  const ammo = s.ammo - 1
  const n: Ladder = { ...s, ammo, shots: s.shots + 1, nextShot: t + W.gapMs, reloadUntil: ammo === 0 ? t + W.reloadMs : 0 }
  const d = dirOf(a, b)
  const len = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2])
  const u: Vec = [d[0] / len, d[1] / len, d[2] / len]
  const [x, z] = eyeAt(s, t)
  if (W.speed > 0) return { ...n, bolts: [...n.bolts, { t0: t, x, y: 0, z, d: u }] }
  const far = 60_000
  const h = firstHit(n, [x, 0, z], [x + u[0] * far, u[1] * far, z + u[2] * far], t, t, W.r)
  return h ? hurt(n, h.i, h.hit, t, w) : n
}

/** 사건 묶음 [t, 종류, a, b, …]을 처리한다. 잘못된 사건이 있으면 null */
export function runEvents(s0: Ladder, seed: string, w: Weapon, d: unknown): Ladder | null {
  if (!Array.isArray(d) || d.length === 0 || d.length % 4 !== 0 || d.length > LADDER.maxEvents * 4) return null
  let s = s0
  let last = s0.t
  for (let i = 0; i < d.length; i += 4) {
    const [t, kind, a, b] = d.slice(i, i + 4) as number[]
    if (!Number.isInteger(t) || t < last || t > LADDER.maxMs) return null
    last = t
    s = advance(s, seed, w, t)
    if (s.over) return s
    if (kind === EV.shot) {
      if (!validAim(a, b) || !canShoot(s, t)) return null
      s = shootAt(s, t, a, b, w)
      if (s.over) return s
    } else if (kind === EV.move) {
      if (!Number.isInteger(a) || Math.abs(a) > AIM_LIMIT || !Number.isInteger(b) || b < 0 || b > 15) return null
      const [vx, vz] = moveVel(b, a)
      // 마지막 걸음부터 지금까지 옛 속도로 간 만큼을 먼저 옮기고, 새 속도가 지금부터 들게 자리를 맞춘다
      const [x, z] = eyeAt(s, t)
      const dt = (t - s.t) / 1000
      s = { ...s, px: x - vx * dt, pz: z - vz * dt, pvx: vx, pvz: vz }
    } else if (kind === EV.reload) {
      if (s.reloadUntil === 0 && s.ammo < WEAPONS[w].ammo) s = { ...s, reloadUntil: t + WEAPONS[w].reloadMs }
    } else if (kind !== EV.tick) return null
  }
  return s
}

/** 점수의 바탕 값(레벨 × 1000) */
export const ladderRaw = (s: Ladder): number => s.cleared * 1000 + s.part
