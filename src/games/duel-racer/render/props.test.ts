import { expect, test } from 'vitest'
import { COURSE_IDS } from '../constants.ts'
import { getCourse } from '../course/index.ts'
import { flatCourse } from '../course/testCourses.ts'
import { THEMES } from './themes.ts'
import { CURB_OFFSET, curbSpots, finishGate, lampSpots, pillarSpots, sceneryOpts, scenerySpots, shouldSkid, signSpots } from './props.ts'

test('every course theme has a palette', () => {
  for (const id of COURSE_IDS) {
    const t = THEMES[getCourse(id).theme]
    expect(t).toBeTruthy()
    for (const k of ['bg', 'road', 'lane'] as const) expect(t[k]).toMatch(/^#[0-9a-f]{6}$/i)
    expect(t.fog[1]).toBeGreaterThan(t.fog[0])
  }
})

test('streetlights stand just outside the road edge, alternating sides, about every 30 m', () => {
  const c = flatCourse(600)
  const spots = lampSpots({ ...c, width: c.width.map(() => 12) }, 30, 1.2)
  expect(spots.length).toBeGreaterThanOrEqual(18)
  expect(spots.length).toBeLessThanOrEqual(22)
  for (const s of spots) expect(Math.abs(Math.abs(s.pos.x) - 7.2)).toBeLessThan(0.01)
  expect(Math.sign(spots[0].pos.x)).not.toBe(Math.sign(spots[1].pos.x))
  // 등은 도로 쪽으로 기운다(팔 방향 = 도로 안쪽)
  expect(Math.sign(spots[0].arm.x)).toBe(-Math.sign(spots[0].pos.x))
})

test('street course signs hang on building faces toward the road', () => {
  const c = getCourse('neon-street')
  const signs = signSpots(c, 5)
  expect(signs.length).toBeGreaterThan(30)
  for (const s of signs.slice(0, 20)) expect(s.size.w).toBeGreaterThan(2)
})

test('skid marks when sliding or braking hard on the ground, not in the air or when slow', () => {
  expect(shouldSkid({ grounded: true, slipDeg: 20, speed: 25, decel: 0 })).toBe(true)
  expect(shouldSkid({ grounded: true, slipDeg: 2, speed: 25, decel: 22 })).toBe(true)
  expect(shouldSkid({ grounded: true, slipDeg: 2, speed: 25, decel: 3 })).toBe(false)
  expect(shouldSkid({ grounded: false, slipDeg: 30, speed: 25, decel: 0 })).toBe(false)
  expect(shouldSkid({ grounded: true, slipDeg: 30, speed: 4, decel: 0 })).toBe(false)
})

test('curbs line the edges only on bends, alternating colors', () => {
  const straight = flatCourse(400)
  expect(curbSpots(straight, 2)).toHaveLength(0)
  const c = getCourse('neon-street')
  const curbs = curbSpots(c, 2)
  expect(curbs.length).toBeGreaterThan(20)
  expect(new Set(curbs.slice(0, 6).map((k) => k.color))).toEqual(new Set([0, 1]))
  for (const k of curbs.slice(0, 50)) {
    const p = c.centerline[k.i]
    const d = Math.hypot(k.pos.x - p.x, k.pos.z - p.z)
    expect(Math.abs(d - (c.width[k.i] / 2 + CURB_OFFSET))).toBeLessThan(0.05)
  }
})

test('roadside scenery (trees, cacti) keeps off the road and out of buildings and rocks', () => {
  for (const id of ['coast', 'canyon', 'touge'] as const) {
    const c = getCourse(id)
    const o = sceneryOpts(c)!
    expect(o).toBeTruthy()
    const spots = scenerySpots(c, o)
    expect(spots.length).toBeGreaterThan(40)
    for (const s of spots) {
      expect(s.pos.y).toBe(o.groundY)
      for (let i = 0; i < c.centerline.length; i += 2) {
        const p = c.centerline[i]
        expect(Math.hypot(s.pos.x - p.x, s.pos.z - p.z)).toBeGreaterThan(c.width[i] / 2 + 3)
      }
      for (const b of c.boxes) {
        if (b.kind !== 'building' && b.kind !== 'rock') continue
        expect(Math.hypot(s.pos.x - b.center.x, s.pos.z - b.center.z)).toBeGreaterThan(Math.hypot(b.half.x, b.half.z) + 1)
      }
    }
    // 같은 맵이면 늘 같은 자리
    expect(scenerySpots(c, o)).toEqual(spots)
  }
  // 시가지·고가 도시는 소품 대신 건물
  expect(sceneryOpts(getCourse('neon-street'))).toBeNull()
})

test('bridge pillars hold up the road wherever it is high above the ground', () => {
  const c = { ...flatCourse(400), width: flatCourse(400).width.map(() => 12) }
  const high = pillarSpots(c, 30, -40)
  expect(high.length).toBeGreaterThanOrEqual(11)
  expect(high.length).toBeLessThanOrEqual(14)
  for (const p of high) expect(p.height).toBeGreaterThan(38)
  expect(pillarSpots(c, 30, -1)).toHaveLength(0)
})

test('the finish arch spans the road at the finish line', () => {
  const c = flatCourse(600)
  const g = finishGate({ ...c, width: c.width.map(() => 12) })
  const p = c.centerline[c.finish]
  expect(Math.hypot(g.pos.x - p.x, g.pos.z - p.z)).toBeLessThan(0.01)
  expect(g.span).toBeGreaterThan(12)
  // 평평한 직선 코스는 +z로 간다
  expect(Math.abs(Math.sin(g.yaw))).toBeLessThan(0.01)
})
