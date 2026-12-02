// 탄 경로(아이템전 설계 §5.1). 물리 엔진 없이 생성 값만으로 정하는 순수 함수라 모든 화면에서 같다.
// 직진탄(석궁·아이스 건): 만들 때 1m마다 도로 높이와 벗어나는 거리를 한 번 재 둔다.
import { TICK_HZ } from '../constants.ts'
import { arcLength } from '../course/index.ts'
import type { Course, Vec3 } from '../course/types.ts'
import {
  BOLT_EDGE_OUT, BOLT_HEIGHT, BOLT_RANGE, BOLT_SPEED, BOMB_FUSE_SEC, BOMB_SPEED, DRONE_HEIGHT, DRONE_LIFE_SEC, DRONE_SPEED, GRAVITY,
  ORB_SPEED, ORB_UP,
} from './constants.ts'
import type { ItemId } from './constants.ts'

export type BoltSpawn = { id: number; kind: ItemId; owner: number; tick: number; pos: Vec3; yaw: number }
export type Bolt = BoltSpawn & { dx: number; dz: number; range: number; heights: number[] }

const STEP = 1
const WINDOW = 30

/** 가장 가까운 중심선 점의 높이(앞으로 던진 바나나가 놓일 도로 높이) */
export function groundAt(c: Course, x: number, z: number): number {
  return c.centerline[nearestFull(c, x, z)].y
}

function nearestFull(c: Course, x: number, z: number): number {
  let best = 0
  let bd = Infinity
  for (let i = 0; i < c.centerline.length; i++) {
    const p = c.centerline[i]
    const d = (p.x - x) ** 2 + (p.z - z) ** 2
    if (d < bd) { bd = d; best = i }
  }
  return best
}

function nearestNear(c: Course, x: number, z: number, hint: number): number {
  let best = hint
  let bd = Infinity
  const n = c.centerline.length
  for (let i = Math.max(0, hint - WINDOW); i <= Math.min(n - 1, hint + WINDOW); i++) {
    const p = c.centerline[i]
    const d = (p.x - x) ** 2 + (p.z - z) ** 2
    if (d < bd) { bd = d; best = i }
  }
  return best
}

/** 수평 방향(dx, dz)으로 1m마다 도로 높이를 재고, 도로(벽 없는 맵은 가장자리 밖 BOLT_EDGE_OUT)를 벗어나는 거리를 찾는다 */
function march(c: Course, pos: Vec3, dx: number, dz: number, maxD: number): { heights: number[]; range: number } {
  const walled = c.walls !== false
  const heights: number[] = []
  let hint = nearestFull(c, pos.x, pos.z)
  let range = maxD
  for (let d = 0; d <= maxD; d += STEP) {
    const x = pos.x + dx * d
    const z = pos.z + dz * d
    hint = nearestNear(c, x, z, hint)
    const p = c.centerline[hint]
    const off = Math.hypot(x - p.x, z - p.z)
    const limit = c.width[hint] / 2 + (walled ? 0 : BOLT_EDGE_OUT)
    if (off > limit) { range = d; break }
    heights.push(p.y)
  }
  return { heights, range }
}

export function makeBolt(c: Course, s: BoltSpawn): Bolt {
  const dx = Math.sin(s.yaw)
  const dz = Math.cos(s.yaw)
  const m = march(c, s.pos, dx, dz, BOLT_RANGE)
  return { ...s, dx, dz, range: m.range, heights: m.heights.map((h) => h + BOLT_HEIGHT) }
}

// 던지는 것: 폭탄은 땅을 미끄러지다 벽에서 멈추고 BOMB_FUSE_SEC에 터진다. 전기구체는 포물선으로 날다 도로에 닿으면(fuse) 터진다.
export type Lob = BoltSpawn & { dx: number; dz: number; range: number; ground: number[]; fuse: number }
/** 폭탄이 땅 위에 뜬 높이 */
const BOMB_LIFT = 0.4
/** 구체가 날 수 있는 가장 긴 시간 (s) */
const ORB_MAX_SEC = 4

export function makeLob(c: Course, s: BoltSpawn): Lob {
  const dx = Math.sin(s.yaw)
  const dz = Math.cos(s.yaw)
  if (s.kind === 'bomb') {
    const m = march(c, s.pos, dx, dz, BOMB_SPEED * BOMB_FUSE_SEC)
    return { ...s, dx, dz, range: m.range, ground: m.heights, fuse: s.tick + BOMB_FUSE_SEC * TICK_HZ }
  }
  const m = march(c, s.pos, dx, dz, ORB_SPEED * ORB_MAX_SEC)
  const groundAt = (d: number) => m.heights[Math.min(m.heights.length - 1, Math.max(0, Math.floor(d / STEP)))] ?? s.pos.y
  let fuse = s.tick + ORB_MAX_SEC * TICK_HZ
  for (let k = 1; k <= ORB_MAX_SEC * TICK_HZ; k++) {
    const t = k / TICK_HZ
    const y = s.pos.y + ORB_UP * t - (GRAVITY * t * t) / 2
    if (t > 0.2 && y <= groundAt(ORB_SPEED * t)) { fuse = s.tick + k; break }
  }
  return { ...s, dx, dz, range: m.range, ground: m.heights, fuse }
}

/** 틱 tick의 자리. 던지기 전이거나 터진 뒤면 null */
export function lobPos(l: Lob, tick: number): Vec3 | null {
  if (tick < l.tick || tick > l.fuse) return null
  const t = (tick - l.tick) / TICK_HZ
  const g = (d: number) => l.ground[Math.min(l.ground.length - 1, Math.max(0, Math.floor(d / STEP)))] ?? l.pos.y
  if (l.kind === 'bomb') {
    const d = Math.min(l.range, BOMB_SPEED * t)
    return { x: l.pos.x + l.dx * d, y: g(d) + BOMB_LIFT, z: l.pos.z + l.dz * d }
  }
  const d = ORB_SPEED * t
  return { x: l.pos.x + l.dx * d, y: Math.max(g(d), l.pos.y + ORB_UP * t - (GRAVITY * t * t) / 2), z: l.pos.z + l.dz * d }
}

// 드론: 중심선을 따라 DRONE_SPEED로 앞으로 난다(모든 화면에서 같다). 표적(쏠 때의 1등)은 자기 화면에서 드론이 자기 자리를 지나면 맞는다.
export type Drone = { id: number; owner: number; tick: number; target: number | null; d0: number }

export function makeDrone(c: Course, s: { id: number; owner: number; tick: number; pos: Vec3; target: number | null }): Drone {
  return { id: s.id, owner: s.owner, tick: s.tick, target: s.target, d0: arcLength(c)[nearestFull(c, s.pos.x, s.pos.z)] }
}

/** 코스를 따라 간 거리(m) */
export function droneArc(d: Drone, tick: number): number {
  return d.d0 + (DRONE_SPEED * Math.max(0, tick - d.tick)) / TICK_HZ
}

export function dronePos(c: Course, d: Drone, tick: number): Vec3 | null {
  if (tick < d.tick || tick - d.tick > DRONE_LIFE_SEC * TICK_HZ) return null
  const arc = arcLength(c)
  const a = droneArc(d, tick)
  if (a > arc[c.finish]) return null
  let i = 0
  let lo = 0
  let hi = c.finish
  while (lo < hi) { const mid = (lo + hi) >> 1; if (arc[mid] < a) lo = mid + 1; else hi = mid }
  i = Math.max(1, lo)
  const f = arc[i] === arc[i - 1] ? 0 : (a - arc[i - 1]) / (arc[i] - arc[i - 1])
  const p = c.centerline[i - 1]
  const q = c.centerline[i]
  return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f + DRONE_HEIGHT, z: p.z + (q.z - p.z) * f }
}

/** 틱 tick의 탄 자리. 아직 안 쐈거나 사거리·도로를 벗어났으면 null */
export function boltPos(b: Bolt, tick: number): Vec3 | null {
  if (tick < b.tick) return null
  const d = ((tick - b.tick) / TICK_HZ) * BOLT_SPEED
  if (d > b.range || b.heights.length === 0) return null
  const y = b.heights[Math.min(b.heights.length - 1, Math.floor(d / STEP))]
  return { x: b.pos.x + b.dx * d, y, z: b.pos.z + b.dz * d }
}
