import { expect, it } from 'vitest'
import { drawGem, liftFloors, pickNeeded, rockMix, rockYield } from './data.ts'
import { floorRocks } from './floors.ts'

// 철광석 바위는 곡괭이 단계와 상관없이 1개(2026-12-05 사용자 결정: 곡괭이 3·4단계에서 하루 54·72개가 나와 철 수요 약 213개를 다 덮어 철이 의미를 잃었다)
const ironOver = (floors: number) =>
  Array.from({ length: floors }, (_, i) => floorRocks(i + 1).filter((r) => r.kind === 'iron').length * rockYield('iron', 3)).reduce((a, b) => a + b, 0)

it('하루 철 공급은 곡괭이 단계와 무관: 1~30층 18개, 1~10층 5개', () => {
  expect(ironOver(30)).toBe(18)
  expect(ironOver(10)).toBe(5)
  expect([1, 2, 3, 4].map((t) => rockYield('iron', t))).toEqual([1, 1, 1, 1])
  expect([1, 2, 3, 4].map((t) => rockYield('rock', t))).toEqual([1, 1, 1, 1])
  expect([1, 2, 3, 4].map((t) => rockYield('timber', t))).toEqual([1, 1, 1, 1])
  expect(rockYield('crystal', 3)).toBe(3)
  expect(rockYield('goldOre', 2)).toBe(2)
})

// 폐광 개편(2026-12-07): 남은 돌바위 자리의 3분의 2가 버팀목 더미. 돌과 나무를 모으는 날짜가 비슷하게(설계 2026-12-07-abandoned-mine-design.md)
const kindOver = (floors: number, kind: 'rock' | 'timber') =>
  Array.from({ length: floors }, (_, i) => floorRocks(i + 1).filter((r) => r.kind === kind).length).reduce((a, b) => a + b, 0)

it('하루 돌·나무 공급(곡괭이 무관): 1~10층 30·73, 1~30층 82·193', () => {
  expect([kindOver(10, 'rock'), kindOver(10, 'timber')]).toEqual([30, 73])
  expect([kindOver(30, 'rock'), kindOver(30, 'timber')]).toEqual([82, 193])
})

it('개편 전과 바위 자리·id·특수 바위 수는 같다(돌 자리만 돌/버팀목으로 나뉜다)', () => {
  for (let f = 1; f <= 30; f++) {
    const rocks = floorRocks(f)
    expect(rocks.map((r) => r.id)).toEqual(rocks.map((_, i) => `f${f}r${i}`))
    const special = rocks.filter((r) => r.kind !== 'rock' && r.kind !== 'timber').length
    const mix = rockMix(f)
    expect(special).toBe(Math.min(rocks.length, mix.iron + mix.gem + mix.crystal + mix.goldOre))
  }
})

it('바위 자리 고정 스냅숏(바뀌면 그날 캔 기록·갇히는 칸에 닿는다)', () => {
  const at = (f: number) => floorRocks(f).map((r) => [r.tx, r.ty])
  expect(at(1)).toEqual([[18, 7], [16, 18], [9, 18], [28, 5], [27, 13], [6, 13], [30, 10], [4, 6], [26, 17], [15, 16], [25, 10], [12, 9], [30, 7]])
  expect(at(12)).toEqual([[27, 9], [25, 14], [14, 8], [11, 12], [14, 6], [8, 4], [24, 16], [22, 5], [19, 18], [27, 7], [15, 20], [13, 14]])
  expect(at(30)).toEqual([[26, 17], [12, 16], [14, 3], [22, 15], [14, 19], [5, 9], [9, 5], [29, 13], [18, 16], [20, 17], [12, 18]])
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
