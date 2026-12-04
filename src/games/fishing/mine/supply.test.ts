import { expect, it } from 'vitest'
import { drawGem, liftFloors, pickNeeded, rockYield } from './data.ts'
import { floorRocks } from './floors.ts'

// 철광석 바위는 곡괭이 단계와 상관없이 1개(2026-12-05 사용자 결정: 곡괭이 3·4단계에서 하루 54·72개가 나와 철 수요 약 213개를 다 덮어 철이 의미를 잃었다)
const ironOver = (floors: number) =>
  Array.from({ length: floors }, (_, i) => floorRocks(i + 1).filter((r) => r.kind === 'iron').length * rockYield('iron', 3)).reduce((a, b) => a + b, 0)

it('하루 철 공급은 곡괭이 단계와 무관: 1~30층 18개, 1~10층 5개', () => {
  expect(ironOver(30)).toBe(18)
  expect(ironOver(10)).toBe(5)
  expect([1, 2, 3, 4].map((t) => rockYield('iron', t))).toEqual([1, 1, 1, 1])
  expect([1, 2, 3, 4].map((t) => rockYield('rock', t))).toEqual([1, 2, 3, 4])
  expect(rockYield('crystal', 3)).toBe(3)
  expect(rockYield('goldOre', 2)).toBe(2)
})

it('보석 뽑기는 층 범위를 지킨다', () => {
  const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }
  expect(drawGem(9, seq([0.99]))).toBe('amethyst')
  expect(drawGem(16, seq([0.99]))).toBe('ruby')
  expect(drawGem(26, seq([0.99]))).toBe('diamond')
  expect(drawGem(25, seq([0.99]))).not.toBe('diamond')
  expect(drawGem(26, seq([0]))).toBe('amethyst')
})

it('엘리베이터 층 목록', () => {
  expect(liftFloors(1)).toEqual([1])
  expect(liftFloors(14)).toEqual([1, 5, 10])
  expect(liftFloors(30)).toEqual([1, 5, 10, 15, 20, 25, 30])
  expect([1, 10, 11, 20, 21, 30].map(pickNeeded)).toEqual([1, 1, 2, 2, 3, 3])
})
