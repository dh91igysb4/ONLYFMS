// 탄 경로(아이템전 설계 §5.1). 물리 엔진 없이 생성 값만으로 정하는 순수 함수라 모든 화면에서 같다.
// 직진탄(석궁·아이스 건): 만들 때 1m마다 도로 높이와 벗어나는 거리를 한 번 재 둔다.
import { TICK_HZ } from '../constants.ts'
import type { Course, Vec3 } from '../course/types.ts'
import { BOLT_EDGE_OUT, BOLT_HEIGHT, BOLT_RANGE, BOLT_SPEED } from './constants.ts'
import type { ItemId } from './constants.ts'

export type BoltSpawn = { id: number; kind: ItemId; owner: number; tick: number; pos: Vec3; yaw: number }
export type Bolt = BoltSpawn & { dx: number; dz: number; range: number; heights: number[] }

const STEP = 1
const WINDOW = 30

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

export function makeBolt(c: Course, s: BoltSpawn): Bolt {
  const dx = Math.sin(s.yaw)
  const dz = Math.cos(s.yaw)
  const walled = c.walls !== false
  const heights: number[] = []
  let hint = nearestFull(c, s.pos.x, s.pos.z)
  let range = BOLT_RANGE
  for (let d = 0; d <= BOLT_RANGE; d += STEP) {
    const x = s.pos.x + dx * d
    const z = s.pos.z + dz * d
    hint = nearestNear(c, x, z, hint)
    const p = c.centerline[hint]
    const off = Math.hypot(x - p.x, z - p.z)
    const limit = c.width[hint] / 2 + (walled ? 0 : BOLT_EDGE_OUT)
    if (off > limit) { range = d; break }
    heights.push(p.y + BOLT_HEIGHT)
  }
  return { ...s, dx, dz, range, heights }
}

/** 틱 tick의 탄 자리. 아직 안 쐈거나 사거리·도로를 벗어났으면 null */
export function boltPos(b: Bolt, tick: number): Vec3 | null {
  if (tick < b.tick) return null
  const d = ((tick - b.tick) / TICK_HZ) * BOLT_SPEED
  if (d > b.range || b.heights.length === 0) return null
  const y = b.heights[Math.min(b.heights.length - 1, Math.floor(d / STEP))]
  return { x: b.pos.x + b.dx * d, y, z: b.pos.z + b.dz * d }
}
