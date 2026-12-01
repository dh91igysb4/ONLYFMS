// 아이템 뽑기(아이템전 설계 §4.3): 순위 칸별 표, 같은 입력이면 같은 결과
import { expect, test } from 'vitest'
import { ITEM_IDS } from './constants.ts'
import { bucketOf, rollItem, ROLL_TABLE } from './roll.ts'

test('every column of the table sums to 100; every item appears somewhere', () => {
  for (const col of Object.values(ROLL_TABLE)) expect(Object.values(col).reduce((a, b) => a + (b ?? 0), 0)).toBe(100)
  const all = new Set(Object.values(ROLL_TABLE).flatMap((c) => Object.keys(c)))
  for (const id of ITEM_IDS) expect(all.has(id)).toBe(true)
})

test('cat and drone only for the back of the field; gull and remote never for the front', () => {
  for (const k of ['first', 'front', 'mid'] as const) { expect(ROLL_TABLE[k].cat ?? 0).toBe(0); expect(ROLL_TABLE[k].drone ?? 0).toBe(0) }
  for (const k of ['first', 'front'] as const) { expect(ROLL_TABLE[k].gull ?? 0).toBe(0); expect(ROLL_TABLE[k].remote ?? 0).toBe(0) }
})

test('gear only in the first-place column', () => {
  expect(ROLL_TABLE.first.gear).toBeGreaterThan(0)
  for (const k of ['front', 'mid', 'back'] as const) expect(ROLL_TABLE[k].gear ?? 0).toBe(0)
})

test('bucket: rank 1 first, last place back, 2 players have only first and back', () => {
  expect(bucketOf(1, 6)).toBe('first')
  expect(bucketOf(2, 6)).toBe('front') // 0.2
  expect(bucketOf(3, 6)).toBe('front') // 0.4
  expect(bucketOf(4, 6)).toBe('mid') // 0.6
  expect(bucketOf(5, 6)).toBe('back') // 0.8
  expect(bucketOf(2, 2)).toBe('back')
  expect(bucketOf(1, 1)).toBe('first')
  expect(bucketOf(null, 4)).toBe('mid')
})

test('same seed, seat and count give the same item; different counts vary', () => {
  expect(rollItem(123, 2, 5, 3, 6)).toBe(rollItem(123, 2, 5, 3, 6))
  const seen = new Set(Array.from({ length: 60 }, (_, n) => rollItem(7, 0, n, 6, 6)))
  expect(seen.size).toBeGreaterThan(2)
  for (let n = 0; n < 200; n++) {
    expect(rollItem(99, 1, n, 2, 6)).not.toBe('gear')
    expect(Object.keys(ROLL_TABLE.first)).toContain(rollItem(99, 1, n, 1, 6))
  }
})

test('roll frequencies roughly follow the table', () => {
  const N = 4000
  let gear = 0
  for (let n = 0; n < N; n++) if (rollItem(42, 3, n, 1, 4) === 'gear') gear++
  expect(gear / N).toBeGreaterThan(0.3)
  expect(gear / N).toBeLessThan(0.4)
})
