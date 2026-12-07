import { expect, it } from 'vitest'
import { MINE_FLOORS, drawGem, gemWeights, liftFloors, pickNeeded, rockMix, rockYield, type RockKind } from './data.ts'
import { floorRocks } from './floors.ts'

// 폐광 15층(자원 역할 나누기 설계 2026-12-07-resource-roles-design.md §4.2): 구간(5층)별 하루 합계를 이 숫자로 맞춘다.
const kindIn = (from: number, to: number, kind: RockKind) => {
  let n = 0
  for (let f = from; f <= to; f++) n += floorRocks(f).filter((r) => r.kind === kind).length
  return n
}
const band = (from: number, to: number) => (['rock', 'iron', 'crystal', 'goldOre', 'gem'] as const).map((k) => kindIn(from, to, k))

it('15층, 구간별 바위 수(돌·철·수정·금광석·보석)가 설계 표와 같다', () => {
  expect(MINE_FLOORS).toBe(15)
  expect(band(1, 5)).toEqual([30, 15, 0, 0, 2])
  expect(band(6, 10)).toEqual([25, 15, 10, 0, 3])
  expect(band(11, 15)).toEqual([25, 10, 10, 10, 4])
  expect(band(1, 15)).toEqual([80, 40, 20, 10, 9])
})

it('버팀목 더미(나무)는 없다', () => {
  for (let f = 1; f <= MINE_FLOORS; f++) expect(floorRocks(f).map((r) => r.kind)).not.toContain('timber')
})

it('수확량: 돌·철 1개, 수정·금광석은 곡괭이 단계만큼', () => {
  expect([1, 2, 3, 4].map((t) => rockYield('iron', t))).toEqual([1, 1, 1, 1])
  expect([1, 2, 3, 4].map((t) => rockYield('rock', t))).toEqual([1, 1, 1, 1])
  expect(rockYield('crystal', 3)).toBe(3)
  expect(rockYield('goldOre', 2)).toBe(2)
})

it('보석 구성은 30층 때와 같다: 자수정만 4·자수정과 루비 3·셋 다 2', () => {
  const gems = Array.from({ length: MINE_FLOORS }, (_, i) => i + 1).flatMap((f) => Array(rockMix(f).gem).fill(f) as number[])
  const shape = (f: number) => Object.keys(gemWeights(f)).sort().join(',')
  const count = (s: string) => gems.filter((f) => shape(f) === s).length
  expect(gems.length).toBe(9)
  expect(count('amethyst')).toBe(4)
  expect(count('amethyst,ruby')).toBe(3)
  expect(count('amethyst,diamond,ruby')).toBe(2)
  // 새 층 f는 옛 층 2f의 가중치
  expect(gemWeights(3)).toEqual({ amethyst: 100 })
  expect(gemWeights(8)).toEqual({ amethyst: 70, ruby: 30 })
  expect(gemWeights(13)).toEqual({ amethyst: 50, ruby: 35, diamond: 15 })
  expect(gemWeights(2)).toEqual({})
})

it('바위 자리 고정 스냅숏(바뀌면 그날 캔 기록·갇히는 칸에 닿는다)', () => {
  const at = (f: number) => floorRocks(f).map((r) => [r.tx, r.ty])
  expect(at(1)).toEqual([[18, 7], [16, 18], [9, 18], [28, 5], [27, 13], [6, 13], [30, 10], [4, 6], [26, 17]])
  expect(at(8)).toEqual([[5, 3], [19, 6], [31, 7], [35, 4], [14, 15], [7, 7], [32, 9], [30, 13], [11, 9], [15, 17]])
  expect(at(15)).toEqual([[26, 17], [5, 9], [12, 16], [14, 3], [12, 4], [5, 12], [14, 19], [31, 11], [12, 18], [22, 15], [20, 17], [18, 16]])
})

it('보석 뽑기는 층 범위를 지킨다', () => {
  const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }
  expect(drawGem(5, seq([0.99]))).toBe('amethyst')
  expect(drawGem(8, seq([0.99]))).toBe('ruby')
  expect(drawGem(13, seq([0.99]))).toBe('diamond')
  expect(drawGem(12, seq([0.99]))).not.toBe('diamond')
  expect(drawGem(13, seq([0]))).toBe('amethyst')
})

it('엘리베이터 층 목록·곡괭이 구간', () => {
  expect(liftFloors(1)).toEqual([1])
  expect(liftFloors(9)).toEqual([1, 5])
  expect(liftFloors(15)).toEqual([1, 5, 10, 15])
  expect([1, 5, 6, 10, 11, 15].map(pickNeeded)).toEqual([1, 1, 2, 2, 3, 3])
})
