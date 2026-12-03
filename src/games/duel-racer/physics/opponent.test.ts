import { beforeAll, expect, test } from 'vitest'
import { CAR_HALF, GHOST_EXTRAP_MAX_MS, GHOST_LEAD_MAX_MS, GHOST_MARGIN, HIT_MAX_DV, TICK_HZ } from '../constants.ts'
import { flatCourse } from '../course/testCourses.ts'
import type { StatePacket } from '../net/codec.ts'
import { advance, COUNTDOWN_TICKS, createRace, type Race } from '../race.ts'
import { carState, resetCar } from './car.ts'
import { NO_CONTROLS } from './controls.ts'
import { contactTrust, createOpponent, placeOpponent, receiveState, resolveContact, setLatency, type Opponent } from './opponent.ts'
import { loadRapier, type Rapier } from './rapier.ts'

let R: Rapier
beforeAll(async () => { R = await loadRapier() })
const TICK_MS = 1000 / TICK_HZ
const Q0 = { x: 0, y: 0, z: 0, w: 1 }

function setup(): { race: Race; opp: Opponent } {
  const race = createRace(R, flatCourse())
  race.elapsed = COUNTDOWN_TICKS // 출발한 상태에서 시작
  resetCar(race.car, { pos: { x: 0, y: 1.2, z: 100 }, yaw: 0 })
  advance(race, 30 * TICK_MS, NO_CONTROLS) // 바닥에 내려앉게
  return { race, opp: createOpponent(race.pw) }
}
const pkt = (tick: number, pos: StatePacket['pos'], vel: StatePacket['vel'], yawRate = 0): StatePacket =>
  ({ kind: 'state', tick, pos, quat: Q0, vel, yawRate, nitro: false })

/** 상대를 놓고 한 틱 돌린 뒤 충돌을 푼다 */
function stepWith(race: Race, opp: Opponent, tick: number) {
  placeOpponent(opp, tick)
  advance(race, TICK_MS, NO_CONTROLS)
  return resolveContact(opp, race.car, tick)
}

test('ghost body is the car box enlarged by GHOST_MARGIN', () => {
  const { opp } = setup()
  const he = opp.collider.halfExtents()!
  expect(he.x).toBeCloseTo(CAR_HALF.x + GHOST_MARGIN)
  expect(he.z).toBeCloseTo(CAR_HALF.z + GHOST_MARGIN)
  expect(opp.collider.isSensor()).toBe(true)
})

test('a faster opponent rear-ending me pushes me forward (equal-mass impulse)', () => {
  const { race, opp } = setup()
  const me = carState(race.car)
  receiveState(opp, pkt(50, { x: me.pos.x, y: me.pos.y, z: me.pos.z - 4.2 }, { x: 0, y: 0, z: 10 }), 50)
  const r = stepWith(race, opp, 50)
  expect(r).toBe('hit')
  const v = carState(race.car).vel.z
  // (1 + 0.35) / 2 × 10 = 6.75 m/s 가까이(상한 HIT_MAX_DV 아래)
  expect(v).toBeGreaterThan(5)
  expect(v).toBeLessThan(8)
})

test('a hard side hit from a ghost pushes me sideways but never spins me (2026-11-30: unfair by connection)', () => {
  const a = setup()
  const me = carState(a.race.car)
  receiveState(a.opp, pkt(50, { x: me.pos.x - 2.1, y: me.pos.y, z: me.pos.z }, { x: 9, y: 0, z: 0 }), 50)
  expect(stepWith(a.race, a.opp, 50)).toBe('hit')
  expect(carState(a.race.car).vel.x).toBeGreaterThan(3)
  expect(Math.abs(carState(a.race.car).angVel.y)).toBeLessThan(1)
})

test('lead: the ghost is pushed ahead by the one-way latency too (capped), so both screens see each other near the present', () => {
  const { opp } = setup()
  receiveState(opp, pkt(10, { x: 0, y: 1, z: 100 }, { x: 0, y: 0, z: 30 }), 10)
  setLatency(opp, 120) // 편도 60ms
  // (11 - 10 + 1) = 2틱 + 60ms
  expect(placeOpponent(opp, 11)!.pose.pos.z).toBeCloseTo(100 + 30 * (2 / TICK_HZ + 0.06), 5)
  setLatency(opp, 2000)
  expect(placeOpponent(opp, 11)!.pose.pos.z).toBeCloseTo(100 + 30 * (2 / TICK_HZ + GHOST_LEAD_MAX_MS / 1000), 5)
  setLatency(opp, null)
  expect(placeOpponent(opp, 11)!.pose.pos.z).toBeCloseTo(100 + 30 * (2 / TICK_HZ), 5)
})

test('trust: slow or stale ghosts hit softer', () => {
  expect(contactTrust(null, 0)).toBe(1)
  expect(contactTrust(150, 3)).toBe(1)
  expect(contactTrust(300, 3)).toBe(0.5)
  expect(contactTrust(600, 3)).toBe(0.25)
  expect(contactTrust(150, 20)).toBe(0.5)
  expect(contactTrust(600, 20)).toBe(0.125)
})

test('a ghost seen over a slow connection rear-ends me with half the impulse', () => {
  const run = (rtt: number | null) => {
    const { race, opp } = setup()
    const me = carState(race.car)
    setLatency(opp, rtt)
    // 편도 지연만큼 앞으로 밀리므로 그만큼 뒤에 둔다
    const back = rtt ? 10 * Math.min(GHOST_LEAD_MAX_MS, rtt / 2) / 1000 : 0
    receiveState(opp, pkt(50, { x: me.pos.x, y: me.pos.y, z: me.pos.z - 4.2 - back }, { x: 0, y: 0, z: 10 }), 50)
    expect(stepWith(race, opp, 50)).toBe('hit')
    return carState(race.car).vel.z
  }
  const fast = run(100)
  const slow = run(300)
  expect(slow).toBeLessThan(fast * 0.6)
  expect(slow).toBeGreaterThan(fast * 0.4)
})

test('extrapolation counts from when the packet arrived (not the sender tick) and caps at GHOST_EXTRAP_MAX_MS', () => {
  const { opp } = setup()
  // 보낸 쪽 시계가 앞서 있어도(보낸 틱 100 > 내 틱 13) 받은 뒤 흐른 만큼 앞으로 간다 — 두 기기 시계 차이와 무관
  receiveState(opp, pkt(100, { x: 50, y: 1, z: 100 }, { x: 0, y: 0, z: 30 }), 12)
  const p = placeOpponent(opp, 13)!
  expect(p.fresh).toBe(true)
  expect(p.pose.pos.z).toBeCloseTo(100 + 30 * (2 / TICK_HZ), 5) // (13 - 12 + 1)틱
  expect(placeOpponent(opp, 14)!.pose.pos.z).toBeCloseTo(100 + 30 * (3 / TICK_HZ), 5)
  const capped = placeOpponent(opp, 40)!
  expect(capped.pose.pos.z).toBeCloseTo(100 + 30 * GHOST_EXTRAP_MAX_MS / 1000, 5)
  // 늦게 온 옛 패킷은 무시한다(순서 없는 전송)
  receiveState(opp, pkt(50, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }), 41)
  expect(placeOpponent(opp, 41)!.pose.pos.x).toBe(50)
})

test('a turning opponent is extrapolated along the curve (yaw rate), not in a straight line', () => {
  const { opp } = setup()
  const w = 1.5 // rad/s, +y 오른손 회전: +z가 +x 쪽으로 돈다
  receiveState(opp, pkt(10, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 30 }, w), 10)
  const p = placeOpponent(opp, 15)! // (15 - 10 + 1) = 6틱 = 0.1초
  const t = 6 / TICK_HZ
  const ex = 30 * (1 - Math.cos(w * t)) / w
  const ez = 30 * Math.sin(w * t) / w
  expect(p.pose.pos.x).toBeCloseTo(ex, 4)
  expect(p.pose.pos.z).toBeCloseTo(ez, 4)
  expect(p.pose.pos.x).toBeGreaterThan(0.1) // 곧게 갔다면 0
  // 자세도 같은 만큼 돈다(y축 회전 quat)
  expect(p.pose.quat.y).toBeCloseTo(Math.sin((w * t) / 2), 5)
  expect(p.pose.quat.w).toBeCloseTo(Math.cos((w * t) / 2), 5)
  // 충돌용 속도도 돌린 방향
  expect(opp.vel.x).toBeCloseTo(30 * Math.sin(w * t), 4)
})

test('stale opponent (>1s) is not fresh and never collides', () => {
  const { race, opp } = setup()
  const me = carState(race.car)
  receiveState(opp, pkt(0, { x: me.pos.x, y: me.pos.y, z: me.pos.z - 4.2 }, { x: 0, y: 0, z: 0 }), 0)
  const p = placeOpponent(opp, TICK_HZ + 1)!
  expect(p.fresh).toBe(false)
  advance(race, TICK_MS, NO_CONTROLS)
  expect(resolveContact(opp, race.car, TICK_HZ + 1)).toBe('none')
  expect(Math.abs(carState(race.car).vel.z)).toBeLessThan(0.5)
})

test('no contact when apart, and nothing before the first packet', () => {
  const { race, opp } = setup()
  expect(placeOpponent(opp, 0)).toBeNull()
  advance(race, TICK_MS, NO_CONTROLS)
  expect(resolveContact(opp, race.car, 0)).toBe('none')
  const me = carState(race.car)
  receiveState(opp, pkt(50, { x: me.pos.x + 10, y: me.pos.y, z: me.pos.z }, { x: 0, y: 0, z: 0 }), 50)
  expect(stepWith(race, opp, 50)).toBe('none')
})

test('no launches (2026-12-03): a very fast ghost hitting me changes my speed by at most HIT_MAX_DV', () => {
  const { race, opp } = setup()
  const me = carState(race.car)
  // 고양이 레일·순간이동 등으로 아주 빠른 유령이 뒤에서 박는다
  receiveState(opp, pkt(50, { x: me.pos.x, y: me.pos.y, z: me.pos.z - 4.2 }, { x: 0, y: 0, z: 95 }), 50)
  expect(stepWith(race, opp, 50)).toBe('hit')
  const v = carState(race.car).vel
  expect(Math.hypot(v.x, v.y, v.z)).toBeLessThanOrEqual(HIT_MAX_DV + 0.5)
})

test('no launches: while still overlapping the same ghost, no second impulse within HIT_COOLDOWN_SEC', () => {
  const { race, opp } = setup()
  const me = carState(race.car)
  const speeds: number[] = []
  for (let k = 0; k < 6; k++) {
    const p = carState(race.car).pos
    receiveState(opp, pkt(50 + k, { x: p.x, y: p.y, z: p.z - 4.0 }, { x: 0, y: 0, z: 40 }), 50 + k)
    stepWith(race, opp, 50 + k)
    speeds.push(carState(race.car).vel.z)
  }
  expect(me.vel.z).toBeCloseTo(0, 0)
  expect(Math.max(...speeds)).toBeLessThanOrEqual(HIT_MAX_DV + 0.5)
})

test('no launches: a ghost well above me (in the air) does not push me', () => {
  const { race, opp } = setup()
  const me = carState(race.car)
  receiveState(opp, pkt(50, { x: me.pos.x, y: me.pos.y + 1.4, z: me.pos.z - 3 }, { x: 0, y: 0, z: 30 }), 50)
  expect(stepWith(race, opp, 50)).toBe('none')
})
