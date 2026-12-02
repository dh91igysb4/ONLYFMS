// 슬립스트림(2026-12-03, 아이템전): 앞차 바로 뒤를 따라가면 게이지가 차고, 가득 차면 부스트
import { expect, test } from 'vitest'
import { SLIP_BOOST_SEC, SLIP_COOLDOWN_SEC, SLIP_FAR, SLIP_FILL_SEC, SLIP_KICK, SLIP_NEAR, inWake, slipReady, stepSlip } from './slip.ts'

const me = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 30 }

test('in the wake: a car ahead within range and nearly in line; not beside, behind or too far', () => {
  expect(inWake(me, [{ x: 0.5, y: 0, z: 10 }])).toBe(true)
  expect(inWake(me, [{ x: 0, y: 0, z: SLIP_NEAR - 1 }])).toBe(false)
  expect(inWake(me, [{ x: 0, y: 0, z: SLIP_FAR + 1 }])).toBe(false)
  expect(inWake(me, [{ x: 5, y: 0, z: 10 }])).toBe(false)
  expect(inWake(me, [{ x: 0, y: 0, z: -10 }])).toBe(false)
  expect(inWake({ ...me, speed: 5 }, [{ x: 0, y: 0, z: 10 }])).toBe(false)
  // 차 방향을 따라 잰다
  expect(inWake({ ...me, yaw: Math.PI / 2 }, [{ x: 10, y: 0, z: 0 }])).toBe(true)
})

test('charge fills over SLIP_FILL_SEC in the wake, fires once, drains outside', () => {
  let c = 0
  let fired = 0
  const dt = 1 / 60
  for (let i = 0; i < Math.round(SLIP_FILL_SEC * 60) + 2; i++) {
    const r = stepSlip(c, true, dt)
    c = r.charge
    if (r.fire) fired++
  }
  expect(fired).toBe(1)
  expect(c).toBeLessThan(0.1)
  c = 0.5
  c = stepSlip(c, false, 0.25).charge
  expect(c).toBeLessThan(0.5)
  expect(stepSlip(0, false, 1).charge).toBe(0)
})

test('nerf (2026-12-03): fills slower, shorter boost, smaller kick, shorter range, and a cooldown after firing', () => {
  expect(SLIP_FILL_SEC).toBeGreaterThanOrEqual(2)
  expect(SLIP_BOOST_SEC).toBeLessThanOrEqual(1)
  expect(SLIP_KICK).toBeLessThanOrEqual(2)
  expect(SLIP_FAR).toBeLessThanOrEqual(20)
  expect(slipReady(10, 10 - SLIP_COOLDOWN_SEC + 0.5)).toBe(false)
  expect(slipReady(10, 10 - SLIP_COOLDOWN_SEC - 0.1)).toBe(true)
  expect(slipReady(0, -Infinity)).toBe(true)
})
