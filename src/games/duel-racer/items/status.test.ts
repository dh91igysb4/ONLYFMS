// 내 차 상태 이상(아이템전 설계 §4.1): 기절·빙결·면역·실드·기어
import { expect, test } from 'vitest'
import { CAT_SEC, CAT_TOP, FREEZE_SEC, GEAR_LOSS, GEAR_MAX, GULL_SEC, IMMUNE_SEC, REMOTE_SEC, SHIELD_SEC, SHIELD_TOP, STUN_SEC } from './constants.ts'
import { addGears, applyCast, applyHit, lockOf, loseGears, newStatus, startCat, startShield, tickStatus, topMulOf } from './status.ts'

const run = (s: ReturnType<typeof newStatus>, sec: number) => { for (let t = 0; t < Math.round(sec * 60); t++) tickStatus(s, 1 / 60) }

test('stun locks for STUN_SEC, then immune for IMMUNE_SEC', () => {
  const s = newStatus()
  expect(applyHit(s, 'stun')).toBe(true)
  expect(lockOf(s)).toBe('stun')
  run(s, STUN_SEC - 0.05)
  expect(lockOf(s)).toBe('stun')
  run(s, 0.1)
  expect(lockOf(s)).toBe(null)
  expect(applyHit(s, 'freeze')).toBe(false)
  run(s, IMMUNE_SEC)
  expect(applyHit(s, 'freeze')).toBe(true)
  expect(lockOf(s)).toBe('freeze')
  expect(s.freeze).toBeCloseTo(FREEZE_SEC)
})

test('a hit while locked replaces the remaining time, it does not add up', () => {
  const s = newStatus()
  applyHit(s, 'freeze')
  run(s, 1.5)
  expect(applyHit(s, 'stun')).toBe(true)
  expect(lockOf(s)).toBe('stun')
  expect(s.freeze).toBe(0)
  expect(s.stun).toBeCloseTo(STUN_SEC)
})

test('shield blocks stun and freeze while it lasts and speeds up', () => {
  const s = newStatus()
  startShield(s)
  expect(topMulOf(s)).toBeCloseTo(SHIELD_TOP)
  expect(applyHit(s, 'stun')).toBe(false)
  expect(applyHit(s, 'freeze')).toBe(false)
  run(s, SHIELD_SEC + 0.05)
  expect(topMulOf(s)).toBe(1)
  expect(applyHit(s, 'stun')).toBe(true)
})

test('gears: +1% top speed each, capped, lost on hits and respawns', () => {
  const s = newStatus()
  addGears(s, 2)
  expect(topMulOf(s)).toBeCloseTo(1.02)
  addGears(s, 20)
  expect(s.gears).toBe(GEAR_MAX)
  applyHit(s, 'stun')
  expect(s.gears).toBe(GEAR_MAX - GEAR_LOSS)
  loseGears(s)
  expect(s.gears).toBe(GEAR_MAX - 2 * GEAR_LOSS)
  loseGears(s)
  loseGears(s)
  expect(s.gears).toBe(0)
})

test('gull blinds and remote inverts; the shield does not stop them', () => {
  const s = newStatus()
  startShield(s)
  applyCast(s, 'gull')
  applyCast(s, 'remote')
  expect(s.blind).toBeCloseTo(GULL_SEC)
  expect(s.invert).toBeCloseTo(REMOTE_SEC)
  run(s, REMOTE_SEC + 0.05)
  expect(s.blind).toBe(0)
  expect(s.invert).toBe(0)
})

test('robot cat: faster, no stun or freeze while it lasts', () => {
  const s = newStatus()
  startCat(s)
  expect(topMulOf(s)).toBeCloseTo(CAT_TOP)
  expect(applyHit(s, 'stun')).toBe(false)
  expect(applyHit(s, 'freeze')).toBe(false)
  run(s, CAT_SEC + 0.05)
  expect(topMulOf(s)).toBe(1)
  expect(applyHit(s, 'stun')).toBe(true)
})
