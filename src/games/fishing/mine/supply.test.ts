import { expect, it } from 'vitest'
import { drawGem, liftFloors, pickNeeded } from './data.ts'
import { floorRocks } from './floors.ts'

const ironOver = (floors: number, tier: number) =>
  Array.from({ length: floors }, (_, i) => floorRocks(i + 1).filter((r) => r.kind === 'iron').length).reduce((a, b) => a + b, 0) * tier

it('하루 철 공급: 곡괭이 3단계 1~30층 30~60개, 곡괭이 1단계 1~10층 4~8개 (설계 §7)', () => {
  expect(ironOver(30, 3)).toBeGreaterThanOrEqual(30)
  expect(ironOver(30, 3)).toBeLessThanOrEqual(60)
  expect(ironOver(10, 1)).toBeGreaterThanOrEqual(4)
  expect(ironOver(10, 1)).toBeLessThanOrEqual(8)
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
