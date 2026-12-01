// 탄 경로(아이템전 설계 §5.1): 물리 엔진 없이 생성 틱·자리·방향만으로 정한다
import { expect, test } from 'vitest'
import { TICK_HZ } from '../constants.ts'
import { arcLength, getCourse } from '../course/index.ts'
import { tangentAt } from '../course/road.ts'
import { BOLT_HEIGHT, BOLT_RANGE, BOLT_SPEED, BOMB_FUSE_SEC, BOMB_SPEED, DRONE_HEIGHT, DRONE_LIFE_SEC, DRONE_SPEED, GRAVITY, ORB_UP } from './constants.ts'
import { boltPos, droneArc, dronePos, lobPos, makeBolt, makeDrone, makeLob } from './sim.ts'

const c = getCourse('neon-1')
const i0 = 40
const p0 = c.centerline[i0]
const t0 = tangentAt(c, i0)
const yaw = Math.atan2(t0.x, t0.z)

test('a bolt flies straight at BOLT_SPEED from its spawn tick, at road height', () => {
  const b = makeBolt(c, { id: 1, kind: 'bow', owner: 0, tick: 100, pos: p0, yaw })
  expect(boltPos(b, 99)).toBeNull()
  const at = boltPos(b, 100 + TICK_HZ / 4)!
  expect(Math.hypot(at.x - p0.x, at.z - p0.z)).toBeCloseTo(BOLT_SPEED / 4, 0)
  expect(at.y).toBeGreaterThan(p0.y + BOLT_HEIGHT - 1)
  expect(at.y).toBeLessThan(p0.y + BOLT_HEIGHT + 1)
})

test('a bolt is gone after its range', () => {
  const b = makeBolt(c, { id: 1, kind: 'ice', owner: 0, tick: 0, pos: p0, yaw })
  expect(b.range).toBeLessThanOrEqual(BOLT_RANGE)
  expect(boltPos(b, Math.ceil(((BOLT_RANGE + 1) / BOLT_SPEED) * TICK_HZ))).toBeNull()
})

test('a bolt fired sideways leaves the road and stops early', () => {
  const b = makeBolt(c, { id: 2, kind: 'ice', owner: 0, tick: 0, pos: p0, yaw: yaw + Math.PI / 2 })
  expect(b.range).toBeLessThan(c.width[i0] / 2 + 10)
})

test('same spawn gives the same path', () => {
  const s = { id: 3, kind: 'bow' as const, owner: 1, tick: 10, pos: p0, yaw: yaw + 0.1 }
  const a = makeBolt(c, s)
  const b = makeBolt(c, s)
  expect(a.range).toBe(b.range)
  expect(boltPos(a, 40)).toEqual(boltPos(b, 40))
})

// 2단계: 폭탄(땅 미끄럼), 전기구체(포물선), 드론(중심선)
test('bomb slides forward at BOMB_SPEED on the road and blows at the fuse', () => {
  const b = makeLob(c, { id: 5, kind: 'bomb', owner: 0, tick: 0, pos: p0, yaw })
  const at = lobPos(b, TICK_HZ / 2)!
  expect(Math.hypot(at.x - p0.x, at.z - p0.z)).toBeCloseTo(BOMB_SPEED / 2, 0)
  expect(b.fuse).toBe(BOMB_FUSE_SEC * TICK_HZ)
  expect(lobPos(b, b.fuse + 1)).toBeNull()
})

test('a bomb thrown at a wall stops there and waits', () => {
  const b = makeLob(c, { id: 6, kind: 'bomb', owner: 0, tick: 0, pos: p0, yaw: yaw + Math.PI / 2 })
  const a = lobPos(b, TICK_HZ)!
  const z = lobPos(b, 2 * TICK_HZ)!
  expect(a).toEqual(z)
})

test('orb flies a parabola and lands (fuse) when it reaches the road', () => {
  const o = makeLob(c, { id: 7, kind: 'orb', owner: 0, tick: 0, pos: p0, yaw })
  const tLand = (2 * ORB_UP) / GRAVITY // 평지 기준
  expect(o.fuse / TICK_HZ).toBeGreaterThan(tLand * 0.6)
  expect(o.fuse / TICK_HZ).toBeLessThan(tLand * 1.6)
  const top = lobPos(o, Math.round((ORB_UP / GRAVITY) * TICK_HZ))!
  expect(top.y).toBeGreaterThan(p0.y + 2)
})

test('drone follows the centerline at DRONE_SPEED above the road', () => {
  const d = makeDrone(c, { id: 8, owner: 1, tick: 0, pos: p0, target: 3 })
  const arc = arcLength(c)
  expect(droneArc(d, TICK_HZ)).toBeCloseTo(arc[i0] + DRONE_SPEED, 0)
  const at = dronePos(c, d, TICK_HZ)!
  expect(at.y).toBeGreaterThan(p0.y + DRONE_HEIGHT - 3)
  expect(dronePos(c, d, (DRONE_LIFE_SEC + 1) * TICK_HZ)).toBeNull()
})
