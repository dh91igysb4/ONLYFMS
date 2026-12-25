// 도로 소품 배치(가로등·간판)와 타이어 자국 판정. 순수 함수(그리기는 scene.ts).
import { sideAt, tangentAt } from '../course/road.ts'
import type { Course, Vec3 } from '../course/types.ts'
import { THEMES } from './themes.ts'

export type Lamp = { i: number; pos: Vec3; arm: Vec3; yaw: number }

/** 도로 가장자리 바로 밖(offset m)에 every m마다 번갈아 선 가로등. arm은 등이 기우는 방향(도로 안쪽, 단위) */
export function lampSpots(c: Course, every: number, offset: number): Lamp[] {
  const out: Lamp[] = []
  let acc = every / 2
  let side = 1
  for (let i = 1; i < c.centerline.length; i++) {
    const a = c.centerline[i - 1]
    const b = c.centerline[i]
    acc += Math.hypot(b.x - a.x, b.z - a.z)
    if (acc < every) continue
    acc = 0
    const s = sideAt(c, i)
    const t = tangentAt(c, i)
    const d = c.width[i] / 2 + offset
    out.push({
      i,
      pos: { x: b.x + s.x * d * side, y: b.y, z: b.z + s.z * d * side },
      arm: { x: -s.x * side, y: 0, z: -s.z * side },
      yaw: Math.atan2(t.x, t.z),
    })
    side = -side
  }
  return out
}

export type Sign = { pos: Vec3; yaw: number; size: { w: number; h: number }; color: number }

/** 시가지 건물 앞면(도로 쪽)에 붙는 네온 간판: every번째 건물마다 하나 */
export function signSpots(c: Course, every: number): Sign[] {
  const out: Sign[] = []
  let k = 0
  for (const b of c.boxes) {
    if (b.kind !== 'building') continue
    if (k++ % every !== 0) continue
    // 건물 로컬 x(옆)의 어느 쪽이 도로인지: 가장 가까운 중심선 점 쪽
    let best = c.centerline[0]
    let bd = Infinity
    for (let i = 0; i < c.centerline.length; i += 3) {
      const p = c.centerline[i]
      const d = (p.x - b.center.x) ** 2 + (p.z - b.center.z) ** 2
      if (d < bd) { bd = d; best = p }
    }
    const cy = Math.cos(b.rot.yaw)
    const sy = Math.sin(b.rot.yaw)
    // 로컬 +x 축(월드): (cos yaw, 0, -sin yaw)
    const ax = cy
    const az = -sy
    const toward = Math.sign((best.x - b.center.x) * ax + (best.z - b.center.z) * az) || 1
    const face = b.half.x + 0.15
    const h = Math.min(6, b.half.y * 0.3 + 2)
    out.push({
      pos: { x: b.center.x + ax * face * toward, y: b.center.y - b.half.y + 6 + h / 2, z: b.center.z + az * face * toward },
      yaw: b.rot.yaw + (toward > 0 ? Math.PI / 2 : -Math.PI / 2),
      size: { w: Math.min(b.half.z * 1.4, 9), h },
      color: k,
    })
  }
  return out
}

/** 타이어 자국: 땅에 붙어 미끄러지거나(옆 미끄럼) 세게 감속할 때. 느릴 때는 남기지 않는다 */
export function shouldSkid(s: { grounded: boolean; slipDeg: number; speed: number; decel: number }): boolean {
  if (!s.grounded || Math.abs(s.speed) < 8) return false
  return s.slipDeg > 12 || s.decel > 15
}

/** 연석: 도로 가장자리 밖으로 CURB_OFFSET m(가장자리에 붙는 띠의 가운데) */
export const CURB_OFFSET = 0.45
/** 이보다 세게 꺾이는(rad/m, 반지름 약 100m 아래) 곳에만 연석 */
const CURB_TURN = 1 / 100

export type Curb = { i: number; pos: Vec3; yaw: number; color: 0 | 1 }

/** 굽은 곳 양쪽 가장자리에 step 점마다 놓는 빨강·흰 연석. color는 번갈아 0·1 */
export function curbSpots(c: Course, step: number): Curb[] {
  const out: Curb[] = []
  const n = c.centerline.length
  for (let i = 2; i < n - 2; i += step) {
    const ta = tangentAt(c, i - 2)
    const tb = tangentAt(c, i + 2)
    const a = c.centerline[i - 2]
    const b = c.centerline[i + 2]
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const turn = Math.abs(Math.atan2(ta.x * tb.z - ta.z * tb.x, ta.x * tb.x + ta.z * tb.z)) / len
    if (turn < CURB_TURN) continue
    const p = c.centerline[i]
    const s = sideAt(c, i)
    const t = tangentAt(c, i)
    const sl = Math.hypot(s.x, s.z) || 1
    const d = c.width[i] / 2 + CURB_OFFSET
    const color = (Math.floor(i / step) % 2) as 0 | 1
    for (const k of [1, -1]) {
      out.push({ i, pos: { x: p.x + (s.x / sl) * d * k, y: p.y + s.y * d * k, z: p.z + (s.z / sl) * d * k }, yaw: Math.atan2(t.x, t.z), color })
    }
  }
  return out
}

export type SceneryOpts = { count: number; near: [number, number]; groundY: number; maxRise: number; seed: number }
export type Scenery = { pos: Vec3; yaw: number; scale: number; kind: number }

/** 맵마다 길가 소품(해안: 소나무, 협곡: 선인장·작은 바위). 건물로 막힌 맵은 null */
export function sceneryOpts(c: Course): SceneryOpts | null {
  let minY = Infinity
  for (const p of c.centerline) minY = Math.min(minY, p.y)
  const ground = minY - THEMES[c.theme].floor.drop
  if (c.theme === 'coast') return { count: 220, near: [5, 45], groundY: ground, maxRise: 14, seed: 23 }
  if (c.theme === 'alpine') return { count: 320, near: [6, 70], groundY: ground, maxRise: 4, seed: 31 }
  if (c.theme === 'canyon') return { count: 260, near: [18, 140], groundY: ground, maxRise: 4, seed: 29 }
  return null
}

/** 도로·건물·바위를 피해 길가에 흩뿌린 자리. 땅이 도로보다 maxRise m 넘게 아래인 곳은 뺀다(떠 보이지 않게) */
export function scenerySpots(c: Course, o: SceneryOpts): Scenery[] {
  const rnd = rng(o.seed)
  const out: Scenery[] = []
  const n = c.centerline.length
  const solids = c.boxes.filter((b) => b.kind === 'building' || b.kind === 'rock')
  for (let tries = 0; tries < o.count * 20 && out.length < o.count; tries++) {
    const i = Math.floor(rnd() * n)
    const p = c.centerline[i]
    const t = tangentAt(c, i)
    const side = rnd() < 0.5 ? 1 : -1
    const d = c.width[i] / 2 + o.near[0] + rnd() * (o.near[1] - o.near[0])
    const x = p.x + t.z * d * side
    const z = p.z - t.x * d * side
    const yaw = rnd() * Math.PI * 2
    const scale = 0.7 + rnd() * 0.7
    const kind = Math.floor(rnd() * 3)
    let ok = true
    let nearestY = p.y
    let nearestD = Infinity
    for (let j = 0; j < n && ok; j += 2) {
      const q = c.centerline[j]
      const dd = Math.hypot(x - q.x, z - q.z)
      if (dd <= c.width[j] / 2 + 3.5) ok = false
      if (dd < nearestD) { nearestD = dd; nearestY = q.y }
    }
    if (!ok || nearestY - o.groundY > o.maxRise) continue
    for (const b of solids) {
      if (Math.hypot(x - b.center.x, z - b.center.z) <= Math.hypot(b.half.x, b.half.z) + 1.5) { ok = false; break }
    }
    if (!ok) continue
    out.push({ pos: { x, y: o.groundY, z }, yaw, scale, kind })
  }
  return out
}

export type Pillar = { pos: Vec3; height: number; yaw: number }

/** 도로 밑 다리 기둥: every m마다, 도로가 땅보다 3m 넘게 높은 곳. pos는 기둥 밑(땅) */
export function pillarSpots(c: Course, every: number, groundY: number): Pillar[] {
  const out: Pillar[] = []
  let acc = every / 2
  for (let i = 1; i < c.centerline.length; i++) {
    const a = c.centerline[i - 1]
    const b = c.centerline[i]
    acc += Math.hypot(b.x - a.x, b.z - a.z)
    if (acc < every) continue
    acc = 0
    const h = b.y - 0.6 - groundY
    if (h <= 3) continue
    const t = tangentAt(c, i)
    out.push({ pos: { x: b.x, y: groundY, z: b.z }, height: h, yaw: Math.atan2(t.x, t.z) })
  }
  return out
}

/** 도착선 위 아치: 가운데 자리·진행 방향·폭(도로보다 양쪽 1.5m 넓게) */
export function finishGate(c: Course): { pos: Vec3; yaw: number; span: number } {
  const p = c.centerline[c.finish]
  const t = tangentAt(c, c.finish)
  return { pos: { ...p }, yaw: Math.atan2(t.x, t.z), span: c.width[c.finish] + 3 }
}

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
