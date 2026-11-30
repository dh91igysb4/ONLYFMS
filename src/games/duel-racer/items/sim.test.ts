// 탄 경로(아이템전 설계 §5.1): 물리 엔진 없이 생성 틱·자리·방향만으로 정한다
import { expect, test } from 'vitest'
import { TICK_HZ } from '../constants.ts'
import { getCourse } from '../course/index.ts'
import { tangentAt } from '../course/road.ts'
import { BOLT_HEIGHT, BOLT_RANGE, BOLT_SPEED } from './constants.ts'
import { boltPos, makeBolt } from './sim.ts'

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
