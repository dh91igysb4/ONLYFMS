import { expect, test } from 'vitest'
import { COURSE_IDS } from '../constants.ts'
import { getCourse } from '../course/index.ts'
import { flatCourse } from '../course/testCourses.ts'
import { THEMES } from './themes.ts'
import { lampSpots, shouldSkid, signSpots } from './props.ts'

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
