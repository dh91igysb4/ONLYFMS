import { beforeAll, expect, test } from 'vitest'
import { flatCourse } from '../course/testCourses.ts'
import type { Course } from '../course/types.ts'
import { advance, COUNTDOWN_TICKS, createRace } from '../race.ts'
import { carState } from './car.ts'
import { NO_CONTROLS } from './controls.ts'
import { loadRapier, type Rapier } from './rapier.ts'

let R: Rapier
beforeAll(async () => { R = await loadRapier() })

test('a building box on the course is solid: the car cannot drive through it', () => {
  const base = flatCourse(600)
  const course: Course = {
    ...base,
    boxes: [{ kind: 'building', center: { x: 0, y: 10, z: 120 }, half: { x: 40, y: 11, z: 5 }, rot: { pitch: 0, yaw: 0, roll: 0 } }],
  }
  const race = createRace(R, course)
  race.elapsed = COUNTDOWN_TICKS
  for (let t = 0; t < 60 * 8; t++) advance(race, 1000 / 60, { ...NO_CONTROLS, throttle: 1 })
  const s = carState(race.car)
  // 건물 앞면(z = 115)을 넘지 못한다
  expect(s.pos.z).toBeLessThan(115)
  expect(s.pos.z).toBeGreaterThan(90)
})

test('buildings are slippery like walls: scraping along one keeps most of the speed', () => {
  const base = flatCourse(1200)
  // 진행 방향(+z)과 나란한 긴 건물 벽을 왼쪽(+x)에 두고, 살짝 왼쪽으로 꺾어 긁으며 달린다
  const course: Course = {
    ...base,
    boxes: [{ kind: 'building', center: { x: 6, y: 10, z: 600 }, half: { x: 2, y: 11, z: 600 }, rot: { pitch: 0, yaw: 0, roll: 0 } }],
  }
  const race = createRace(R, course)
  race.elapsed = COUNTDOWN_TICKS
  for (let t = 0; t < 60 * 4; t++) advance(race, 1000 / 60, { ...NO_CONTROLS, throttle: 1 })
  for (let t = 0; t < 60 * 3; t++) advance(race, 1000 / 60, { ...NO_CONTROLS, throttle: 1, steer: -0.3 })
  const s = carState(race.car)
  expect(s.pos.x).toBeLessThan(4.5)
  expect(s.speed).toBeGreaterThan(30)
})
