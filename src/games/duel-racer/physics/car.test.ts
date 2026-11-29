import { beforeAll, expect, test } from 'vitest'
import { ACCEL_TIME, CARS, LANDING_ASSIST_MAX_DEG, NITRO_SPEED, TOP_SPEED, type CarSpec } from '../constants.ts'
import { flatCourse, grassCourse, rampCourse, walledCourse } from '../course/testCourses.ts'
import type { Course } from '../course/types.ts'
import { NO_CONTROLS, type Controls } from './controls.ts'
import { AIR_PITCH_RATE, AIR_PUSH, AIR_TURN_RATE, AIR_YAW_RATE, DRAFT_SPEED, DRIFT_LEVELS, OFFROAD_SPEED, STEER_YAW_RATE, carState, createCar, stepCar, type Car } from './car.ts'
import { loadRapier, type Rapier } from './rapier.ts'
import { createWorld, type PhysWorld } from './world.ts'

const DT = 1 / 60
let R: Rapier
beforeAll(async () => {
  R = await loadRapier()
})

function setup(course: Course, pose = course.start, roll = 0, spec?: CarSpec): { w: PhysWorld; car: Car } {
  const w = createWorld(R, course)
  const car = createCar(w, pose, roll, spec)
  return { w, car }
}

function tick(w: PhysWorld, car: Car, c: Controls, boost = false) {
  stepCar(car, c, boost, DT)
  w.world.step()
}

function run(w: PhysWorld, car: Car, c: Controls, seconds: number, boost = false, each?: (t: number) => void) {
  const n = Math.round(seconds / DT)
  for (let k = 0; k < n; k++) {
    tick(w, car, c, boost)
    each?.((k + 1) * DT)
  }
}

const GAS: Controls = { ...NO_CONTROLS, throttle: 1 }

// 출발 직후 차가 내려앉을 시간
function settle(w: PhysWorld, car: Car) {
  run(w, car, NO_CONTROLS, 0.5)
}

test('reaches 90% of top speed within ACCEL_TIME', () => {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  let reached = Infinity
  run(w, car, GAS, ACCEL_TIME + 1, false, (t) => {
    if (reached === Infinity && carState(car).speed >= 0.9 * TOP_SPEED) reached = t
  })
  expect(reached).toBeLessThanOrEqual(ACCEL_TIME + 0.5)
})

test('never exceeds TOP_SPEED without boost', () => {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  let max = 0
  run(w, car, GAS, 10, false, () => { max = Math.max(max, carState(car).speed) })
  expect(max).toBeLessThanOrEqual(TOP_SPEED * 1.02)
})

test('boost exceeds TOP_SPEED up to NITRO_SPEED', () => {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  run(w, car, GAS, 6)
  let max = 0
  run(w, car, GAS, 5, true, () => { max = Math.max(max, carState(car).speed) })
  expect(max).toBeGreaterThan(TOP_SPEED)
  expect(max).toBeLessThanOrEqual(NITRO_SPEED * 1.02)
})

test('steering right responds on the next tick (angVel.y < 0)', () => {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  run(w, car, GAS, 1.5)
  expect(carState(car).speed).toBeGreaterThan(25)
  tick(w, car, { ...GAS, steer: 1 })
  expect(carState(car).angVel.y).toBeLessThan(0)
})

test('car state reports the front wheel steering angle (for drawing): right steer is negative', () => {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  run(w, car, GAS, 0.5)
  tick(w, car, { ...GAS, steer: 1 })
  expect(carState(car).steer).toBeLessThan(-0.05)
  tick(w, car, GAS)
  expect(Math.abs(carState(car).steer)).toBeLessThan(0.02)
})

test('does not roll over at full steer and top speed', () => {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  run(w, car, GAS, 6)
  let minUp = 1
  run(w, car, { ...GAS, steer: 1 }, 3, false, () => { minUp = Math.min(minUp, carState(car).up.y) })
  expect(minUp).toBeGreaterThan(0.7)
})

function dropTest(rollDeg: number): number {
  const c = flatCourse()
  const { w, car } = setup(c, { pos: { ...c.start.pos, y: c.start.pos.y + 3 }, yaw: 0 }, (rollDeg * Math.PI) / 180)
  let landedAt = -1
  let upAfter = NaN
  run(w, car, NO_CONTROLS, 3, false, (t) => {
    const s = carState(car)
    if (landedAt < 0 && (s.grounded || s.pos.y < c.start.pos.y + 0.6)) landedAt = t
    if (landedAt >= 0 && Number.isNaN(upAfter) && t >= landedAt + (rollDeg <= LANDING_ASSIST_MAX_DEG ? 0.5 : 1)) upAfter = s.up.y
  })
  return upAfter
}

test('landing assist rights a tilted car', () => {
  expect(dropTest(30)).toBeGreaterThan(0.95)
})

test('no assist beyond LANDING_ASSIST_MAX_DEG', () => {
  expect(dropTest(120)).toBeLessThan(0.5)
})

function jumpLanding(speed: number): { minUpInAir: number; endUp: number } {
  const c = rampCourse()
  const { w, car } = setup(c, { pos: { x: 0, y: 1.1, z: 300 }, yaw: 0 })
  run(w, car, NO_CONTROLS, 0.3)
  car.body.setLinvel({ x: 0, y: 0, z: speed }, true)
  let air = false
  let minUp = 1
  run(w, car, GAS, 6, false, () => {
    const s = carState(car)
    if (!s.grounded && s.pos.z > 395) air = true
    if (air) minUp = Math.min(minUp, s.up.y)
  })
  return { minUpInAir: minUp, endUp: carState(car).up.y }
}

test('without air input the car stays level over a jump and lands on its wheels', () => {
  for (const v of [30, 45, 55]) {
    const r = jumpLanding(v)
    expect(r.minUpInAir).toBeGreaterThan(0.9)
    expect(r.endUp).toBeGreaterThan(0.95)
  }
})

function wallHit(deg: number, speed: number): { speed: number; headingDeg: number } {
  const yaw = (-deg * Math.PI) / 180
  const { w, car } = setup(walledCourse(), { pos: { x: 0, y: 1.1, z: 50 }, yaw })
  run(w, car, NO_CONTROLS, 0.3)
  car.body.setLinvel({ x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed }, true)
  run(w, car, GAS, 1.5)
  const s = carState(car)
  const q = s.quat
  const fx = 2 * (q.x * q.z + q.w * q.y)
  const fz = 1 - 2 * (q.x * q.x + q.y * q.y)
  return { speed: s.speed, headingDeg: Math.abs((Math.atan2(fx, fz) * 180) / Math.PI) }
}

test('glancing a wall slides along it instead of stopping', () => {
  for (const deg of [10, 25]) {
    const r = wallHit(deg, 40)
    expect(r.speed).toBeGreaterThan(25)
    expect(r.headingDeg).toBeLessThan(12)
  }
})

test('a steep wall hit loses speed but turns the car along the wall', () => {
  const r = wallHit(45, 40)
  expect(r.headingDeg).toBeLessThan(20)
  expect(r.speed).toBeGreaterThan(10)
})

function spinLanding(speed: number): { x: number; headingDeg: number; landHeading: number } {
  const { w, car } = setup(rampCourse(), { pos: { x: 0, y: 1.1, z: 300 }, yaw: 0 })
  run(w, car, NO_CONTROLS, 0.3)
  car.body.setLinvel({ x: 0, y: 0, z: speed }, true)
  let air = false
  let landed = false
  let landHeading = 0
  let airTicks = 0
  const heading = () => {
    const q = carState(car).quat
    return (Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 180) / Math.PI
  }
  for (let k = 0; k < 60 * 7; k++) {
    const s0 = carState(car)
    if (!s0.grounded && s0.pos.z > 395) air = true
    if (air && !landed && s0.grounded) {
      landed = true
      landHeading = heading()
    }
    // 공중에서 0.7초 동안 바깥 힘으로 돌린다(2단계: 상대와 부딪혀 도는 경우), 착지 1.2초 뒤까지
    if (air && !landed && ++airTicks <= 42) car.body.setAngvel({ x: 0, y: -2.4, z: 0 }, true)
    tick(w, car, GAS)
    if (landed && --budget <= 0) break
  }
  return { x: carState(car).pos.x, headingDeg: Math.abs(heading()), landHeading }
}
let budget = 0

test('landing sideways while spinning keeps going down the road and straightens', () => {
  budget = 72
  const r = spinLanding(55)
  expect(Math.abs(r.landHeading)).toBeGreaterThan(30)
  expect(Math.abs(r.x)).toBeLessThan(5)
  expect(r.headingDeg).toBeLessThan(15)
})

test('full steer turns at most STEER_YAW_RATE (not twitchy)', () => {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  run(w, car, GAS, 1.5)
  let maxRate = 0
  run(w, car, { ...GAS, steer: 1 }, 1, false, () => { maxRate = Math.max(maxRate, Math.abs(carState(car).angVel.y)) })
  expect(maxRate).toBeLessThanOrEqual(STEER_YAW_RATE * 1.1)
  expect(maxRate).toBeGreaterThan(STEER_YAW_RATE * 0.7)
})


/** 점프대에서 떠오른 뒤 첫 공중 틱까지 달린다 */
function toAir(speed = 50) {
  const { w, car } = setup(rampCourse(), { pos: { x: 0, y: 1.1, z: 300 }, yaw: 0 })
  run(w, car, NO_CONTROLS, 0.3)
  car.body.setLinvel({ x: 0, y: 0, z: speed }, true)
  for (let k = 0; k < 600; k++) {
    const s = carState(car)
    if (!s.grounded && s.pos.z > 400 && s.pos.y > 1.5) break
    tick(w, car, GAS)
  }
  return { w, car }
}
const headingOf = (q: { x: number; y: number; z: number; w: number }) =>
  Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
const pitchOf = (q: { x: number; y: number; z: number; w: number }) => {
  // 차 앞(로컬 +z)의 수직 성분: 음수면 앞이 아래
  const fy = 2 * (q.y * q.z - q.w * q.x)
  return Math.asin(Math.max(-1, Math.min(1, fy)))
}

test('air yaw input turns the car at about AIR_YAW_RATE (right = angVel.y < 0)', () => {
  const { w, car } = toAir()
  let rate = 0
  for (let k = 0; k < 20; k++) {
    tick(w, car, { ...GAS, yaw: 1 })
    rate = carState(car).localAngVel.y
  }
  expect(rate).toBeLessThan(-AIR_YAW_RATE * 0.7)
  expect(rate).toBeGreaterThan(-AIR_YAW_RATE * 1.1)
})

test('air pitch input tilts the nose (W = down) at about AIR_PITCH_RATE and the angle stays after release', () => {
  const { w, car } = toAir()
  const start = pitchOf(carState(car).quat)
  for (let k = 0; k < 15; k++) tick(w, car, { ...GAS, pitch: 1 })
  expect(carState(car).localAngVel.x).toBeGreaterThan(AIR_PITCH_RATE * 0.7)
  const tilted = pitchOf(carState(car).quat)
  expect(tilted - start).toBeLessThan(-0.3)
  for (let k = 0; k < 15; k++) tick(w, car, GAS)
  // 손을 떼도 수평으로 되돌아가지 않는다(멈추기만 한다)
  expect(pitchOf(carState(car).quat) - start).toBeLessThan((tilted - start) * 0.8)
})

test('air A/D turns the travel direction and the car together at about AIR_TURN_RATE, keeping speed (2026-11-30)', () => {
  const travel = (car: ReturnType<typeof toAir>['car']) => { const v = carState(car).vel; return Math.atan2(v.x, v.z) }
  const hspeed = (car: ReturnType<typeof toAir>['car']) => { const v = carState(car).vel; return Math.hypot(v.x, v.z) }
  const a = toAir()
  const t0 = travel(a.car)
  const h0 = headingOf(carState(a.car).quat)
  const v0 = hspeed(a.car)
  for (let k = 0; k < 30; k++) tick(a.w, a.car, { ...GAS, airX: 1 })
  // 오른쪽 = yaw 감소. 0.5초에 AIR_TURN_RATE × 0.5 rad 쯤
  const dt = t0 - travel(a.car)
  expect(dt).toBeGreaterThan(AIR_TURN_RATE * 0.5 * 0.7)
  expect(dt).toBeLessThan(AIR_TURN_RATE * 0.5 * 1.3)
  expect(h0 - headingOf(carState(a.car).quat)).toBeGreaterThan(AIR_TURN_RATE * 0.5 * 0.6)
  expect(Math.abs(hspeed(a.car) - v0)).toBeLessThan(v0 * 0.08)
})

test('air W/S speeds up or slows down by about AIR_PUSH', () => {
  const fwd = (car: ReturnType<typeof toAir>['car']) => { const v = carState(car).vel; return Math.hypot(v.x, v.z) }
  const c = toAir()
  const d = toAir()
  for (let k = 0; k < 30; k++) { tick(c.w, c.car, { ...GAS, airZ: -1 }); tick(d.w, d.car, GAS) }
  expect(fwd(d.car) - fwd(c.car)).toBeGreaterThan(AIR_PUSH * 0.5 * 0.7)
})

test('turning in the air changes where the car goes after landing', () => {
  const { w, car } = toAir()
  // 약 0.25초 오른쪽으로(약 30°)
  for (let k = 0; k < 15; k++) tick(w, car, { ...GAS, yaw: 1 })
  // 착지할 때까지 기다린 뒤 진행 방향을 본다(오래 가속하면 폭 20m 시험 도로 밖으로 나간다)
  for (let k = 0; k < 600 && !carState(car).grounded; k++) tick(w, car, GAS)
  run(w, car, GAS, 0.5)
  const s = carState(car)
  const h = headingOf(s.quat)
  const travel = Math.atan2(s.vel.x, s.vel.z)
  expect(h).toBeLessThan(-0.2)
  expect(Math.abs(travel - h)).toBeLessThan(0.1)
})

test('each car keeps its own top speed, nitro speed and turn rate', () => {
  for (const spec of [CARS.aventus, CARS.rmx, CARS.aristocrat]) {
    const { w, car } = setup(flatCourse(), undefined, 0, spec)
    settle(w, car)
    let max = 0
    run(w, car, GAS, 12, false, () => { max = Math.max(max, carState(car).speed) })
    expect(max, spec.id).toBeGreaterThan(spec.top * 0.97)
    expect(max, spec.id).toBeLessThanOrEqual(spec.top * 1.02)
    let boosted = 0
    run(w, car, GAS, 6, true, () => { boosted = Math.max(boosted, carState(car).speed) })
    expect(boosted, spec.id).toBeGreaterThan(spec.top + spec.nitro * 0.8)
    expect(boosted, spec.id).toBeLessThanOrEqual((spec.top + spec.nitro) * 1.02)
  }
  // 회전: 핸들링 좋은 차가 더 빨리 돈다
  const rate = (spec: CarSpec) => {
    const { w, car } = setup(flatCourse(), undefined, 0, spec)
    settle(w, car)
    run(w, car, GAS, 1.5)
    let m = 0
    run(w, car, { ...GAS, steer: 1 }, 1, false, () => { m = Math.max(m, Math.abs(carState(car).angVel.y)) })
    return m
  }
  expect(rate(CARS.rmx)).toBeGreaterThan(rate(CARS.charger) * 1.05)
})

test('quicker cars reach 90% of their top speed sooner', () => {
  const t90 = (spec: CarSpec) => {
    const { w, car } = setup(flatCourse(), undefined, 0, spec)
    settle(w, car)
    let reached = Infinity
    run(w, car, GAS, 8, false, (t) => { if (reached === Infinity && carState(car).speed >= 0.9 * spec.top) reached = t })
    return reached
  }
  expect(t90(CARS.charger)).toBeLessThan(t90(CARS.aristocrat) - 0.1)
})

// ---------------------------------------------------------------- 드리프트(마리오카트식, 2026-11-29)
const headingOfQ = (q: { x: number; y: number; z: number; w: number }) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
const slipOf = (car: Car) => {
  const s = carState(car)
  let d = headingOfQ(s.quat) - Math.atan2(s.vel.x, s.vel.z)
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return d
}
function cruise(speed: number) {
  const { w, car } = setup(flatCourse())
  settle(w, car)
  car.body.setLinvel({ x: 0, y: 0, z: speed }, true)
  run(w, car, GAS, 0.3)
  return { w, car }
}

test('drift (Space + steer) turns tighter than normal steering and slides with the nose in, wheels stay on the road (the hop is only drawn)', () => {
  const { w, car } = cruise(45)
  const DRIFT_R: Controls = { ...GAS, steer: 1, drift: true }
  const y0 = carState(car).pos.y
  let maxY = y0
  let maxRate = 0
  let midSlip = 0
  run(w, car, DRIFT_R, 1.2, false, (t) => {
    const s = carState(car)
    maxY = Math.max(maxY, s.pos.y)
    if (t > 0.5) maxRate = Math.max(maxRate, Math.abs(s.angVel.y))
    if (Math.abs(t - 0.9) < 0.01) midSlip = slipOf(car)
  })
  expect(carState(car).drift?.dir).toBe(1)
  // 물리 차체는 뛰지 않는다(뛰면 떠 있는 동안 직진하다 착지 때 홱 꺾였다, 2026-11-29). 뛰는 모습은 그림만
  expect(maxY).toBeLessThan(y0 + 0.05)
  expect(maxRate).toBeGreaterThan(STEER_YAW_RATE * 1.3)
  // 오른쪽 드리프트: 머리가 진행 방향보다 안쪽(오른쪽 = yaw 작은 쪽)
  // 기본값(2026-11-29 사용자 세팅)은 옆으로 크게 미끄러진다: 약 40°
  expect(midSlip).toBeLessThan(-0.3)
  expect(midSlip).toBeGreaterThan(-1.2)
  // 바퀴 그립이 섞여(기본 0.56) 드리프트하면 속도가 조금 깎인다. 터보가 되돌려 준다
  expect(carState(car).speed).toBeGreaterThan(45 * 0.75)
})

test('steering against the drift widens it, into the drift tightens it', () => {
  const rate = (steer: number) => {
    const { w, car } = cruise(45)
    run(w, car, { ...GAS, steer: 1, drift: true }, 0.4)
    // 바꾼 직후의 넘어가는 구간을 빼고 평균
    run(w, car, { ...GAS, steer, drift: true }, 0.3)
    let sum = 0
    let n = 0
    run(w, car, { ...GAS, steer, drift: true }, 0.5, false, () => { sum += Math.abs(carState(car).angVel.y); n++ })
    return sum / n
  }
  expect(rate(1)).toBeGreaterThan(rate(-1) * 1.4)
})

test('steering against a right drift still turns right (just wider)', () => {
  const { w, car } = cruise(56)
  run(w, car, { ...GAS, steer: 1, drift: true }, 0.1)
  let sum = 0
  let n = 0
  run(w, car, { ...GAS, steer: -1, drift: true }, 1.2, false, (t) => { if (t > 0.4) { sum += carState(car).angVel.y; n++ } })
  // 오른쪽 = yaw 각속도 음수
  expect(sum / n).toBeLessThan(-0.4)
})

test('a long drift charges a mini-turbo: releasing gives a short boost; a short drift gives none', () => {
  const release = (hold: number) => {
    const { w, car } = cruise(60)
    run(w, car, { ...GAS, steer: 1, drift: true }, hold)
    const level = carState(car).drift?.level ?? 0
    const v0 = carState(car).speed
    run(w, car, GAS, 0.7)
    return { level, gain: carState(car).speed - v0, boost: car.boostLeft }
  }
  const short = release(DRIFT_LEVELS[0] * 0.5)
  expect(short.level).toBe(0)
  const long = release(DRIFT_LEVELS[1] + 0.2)
  expect(long.level).toBe(2)
  expect(long.gain).toBeGreaterThan(short.gain + 4)
})

test('Space without steering, or when slow, does not start a drift', () => {
  const a = cruise(45)
  run(a.w, a.car, { ...GAS, drift: true }, 0.5)
  expect(carState(a.car).drift).toBeNull()
  const b = cruise(6)
  b.car.body.setLinvel({ x: 0, y: 0, z: 6 }, true)
  run(b.w, b.car, { ...NO_CONTROLS, steer: 1, drift: true }, 0.5)
  expect(carState(b.car).drift).toBeNull()
})

test('grass (off the road) holds the car to OFFROAD_SPEED of its top speed', () => {
  const { w, car } = setup(grassCourse(), { pos: { x: 40, y: 0.3, z: 100 }, yaw: 0 })
  settle(w, car)
  let max = 0
  run(w, car, GAS, 6, false, () => { max = Math.max(max, carState(car).speed) })
  expect(carState(car).offroad).toBe(true)
  expect(max).toBeLessThanOrEqual(car.spec.top * OFFROAD_SPEED * 1.05)
  expect(max).toBeGreaterThan(car.spec.top * OFFROAD_SPEED * 0.8)
})

test('driving onto the grass fast slows down hard (about a second to the grass limit)', () => {
  const { w, car } = setup(grassCourse(), { pos: { x: 40, y: 0.3, z: 100 }, yaw: 0 })
  settle(w, car)
  car.body.setLinvel({ x: 0, y: 0, z: car.spec.top }, true)
  run(w, car, GAS, 1.2)
  expect(carState(car).speed).toBeLessThan(car.spec.top * OFFROAD_SPEED * 1.15)
})

test('the drift turn eases in over a quarter second (the nose does not snap inward)', () => {
  const { w, car } = cruise(45)
  const rates: number[] = []
  run(w, car, { ...GAS, steer: 1, drift: true }, 0.5, false, () => rates.push(Math.abs(carState(car).angVel.y)))
  // 첫 0.1초는 완전히 돈 회전의 절반 아래
  const full = Math.max(...rates.slice(20))
  expect(Math.max(...rates.slice(0, 6))).toBeLessThan(full * 0.5)
})

test('drifting with real keyboard input (the hop turns D into air yaw) never jerks the travel direction', async () => {
  const { controlsFrom } = await import('../input.ts')
  const { w, car } = cruise(40)
  const keys = new Set(['KeyW', 'KeyD', 'Space'])
  let prev = Math.atan2(carState(car).vel.x, carState(car).vel.z)
  let worst = 0
  for (let k = 0; k < 90; k++) {
    const s = carState(car)
    tick(w, car, controlsFrom(keys, !s.grounded, new Set()))
    const v = carState(car).vel
    const h = Math.atan2(v.x, v.z)
    let d = Math.abs(h - prev)
    if (d > Math.PI) d = 2 * Math.PI - d
    worst = Math.max(worst, d)
    prev = h
  }
  expect(carState(car).drift).not.toBeNull()
  // 한 틱에 진행 방향이 0.06rad(약 3.4°)보다 크게 꺾이지 않는다(착지 때 머리 쪽으로 홱 꺾이면 순간이동처럼 보인다)
  expect(worst).toBeLessThan(0.06)
})

test('going from normal steering into a drift turns smoothly: no straight gap, no snap', () => {
  const { w, car } = cruise(35)
  run(w, car, { ...GAS, steer: 1 }, 0.5)
  const normal = Math.abs(carState(car).angVel.y)
  let prev = Math.atan2(carState(car).vel.x, carState(car).vel.z)
  const travel: number[] = []
  const head: number[] = []
  run(w, car, { ...GAS, steer: 1, drift: true }, 0.6, false, () => {
    const s = carState(car)
    const h = Math.atan2(s.vel.x, s.vel.z)
    travel.push(-(h - prev) * 60)
    head.push(-s.angVel.y)
    prev = h
  })
  expect(carState(car).drift).not.toBeNull()
  // 진행 방향이 멈추는(직진) 틱이 없다. 크게 미끄러지는 세팅이라 진입 때 천천히 따라오지만 0으로 떨어지지는 않는다
  expect(Math.min(...travel)).toBeGreaterThan(normal * 0.15)
  // 머리 회전은 일반 조향보다 떨어지지 않는다(0에서 다시 차오르지 않는다)
  expect(Math.min(...head)).toBeGreaterThan(normal * 0.85)
  // 한 틱 사이 진행 회전이 크게 튀지 않는다
  let jump = 0
  for (let i = 1; i < travel.length; i++) jump = Math.max(jump, Math.abs(travel[i] - travel[i - 1]))
  expect(jump).toBeLessThan(0.35)
})

test('a full mini-turbo adds the tuned bonus to top speed', async () => {
  const { driftTune } = await import('./tune.ts')
  const { w, car } = cruise(car0Top())
  run(w, car, { ...GAS, steer: 1, drift: true }, DRIFT_LEVELS[2] + 0.1)
  let max = 0
  run(w, car, GAS, 1.4, false, () => { max = Math.max(max, carState(car).speed) })
  expect(max).toBeGreaterThan(car.spec.top + driftTune.turboBonus * 0.6)
  expect(max).toBeLessThan(car.spec.top + driftTune.turboBonus + 1)
})
function car0Top() { return CARS.bx300.top }

test('drift tuning takes effect live: a stronger turn setting turns faster, reset brings it back', async () => {
  const { setDriftTune, resetDriftTune } = await import('./tune.ts')
  const rate = () => {
    const { w, car } = cruise(35)
    run(w, car, { ...GAS, steer: 1, drift: true }, 0.6)
    let sum = 0
    let n = 0
    run(w, car, { ...GAS, steer: 0, drift: true }, 0.4, false, () => { sum += Math.abs(carState(car).angVel.y); n++ })
    return sum / n
  }
  const base = rate()
  setDriftTune({ turn: 1.9 })
  const strong = rate()
  resetDriftTune()
  expect(strong).toBeGreaterThan(base * 1.25)
  expect(rate()).toBeCloseTo(base, 1)
})

test('catch-up boost raises the top speed by about DRAFT_SPEED', () => {
  const run = (draft: number) => {
    const w = createWorld(R, flatCourse())
    const car = createCar(w, flatCourse().start)
    for (let k = 0; k < 60 * 25; k++) { car.draft = draft; tick(w, car, GAS) }
    return carState(car).speed
  }
  const plain = run(0)
  const drafting = run(1)
  expect(drafting - plain).toBeGreaterThan(DRAFT_SPEED * 0.7)
  expect(drafting - plain).toBeLessThan(DRAFT_SPEED * 1.3)
})
