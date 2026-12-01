// 아이템 뽑기(아이템전 설계 §4.3). 순수 함수. 같은 seed·좌석·횟수·순위면 같은 결과.
import type { ItemId } from './constants.ts'

export type Bucket = 'first' | 'front' | 'mid' | 'back'

/** 칸별 확률(%, 설계 §4.3 최종 표) */
export const ROLL_TABLE: Record<Bucket, Partial<Record<ItemId, number>>> = {
  first: { gear: 35, banana: 25, banana3: 15, blue: 10, shield: 15 },
  front: { banana: 15, banana3: 10, bomb: 15, blue: 15, ice: 10, bow: 10, orb: 10, rocket: 5, shield: 10 },
  mid: { bomb: 10, blue3: 15, yellow: 10, ice: 10, bow: 10, orb: 10, rocket: 15, shield: 10, gull: 5, remote: 5 },
  back: { blue3: 15, yellow: 15, rocket: 15, shield: 10, cat: 15, drone: 10, gull: 10, remote: 10 },
}

/** 순위(1부터)와 인원으로 칸. 순위를 모르면 중간 */
export function bucketOf(rank: number | null, field: number): Bucket {
  if (rank === null) return 'mid'
  if (rank <= 1 || field <= 1) return 'first'
  const r = (rank - 1) / (field - 1)
  return r <= 0.4 ? 'front' : r <= 0.7 ? 'mid' : 'back'
}

/** 32비트 섞기 */
function mix(a: number, b: number): number {
  let h = (a ^ Math.imul(b, 0x9e3779b1)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/** 0..1 난수: seed·좌석·n번째 상자 */
export function itemRandom(seed: number, seat: number, n: number): number {
  return mix(mix(seed >>> 0, seat + 1), n + 1) / 2 ** 32
}

export function rollItem(seed: number, seat: number, n: number, rank: number | null, field: number): ItemId {
  const col = ROLL_TABLE[bucketOf(rank, field)]
  let x = itemRandom(seed, seat, n) * 100
  const entries = Object.entries(col) as [ItemId, number][]
  for (const [id, w] of entries) {
    if (x < w) return id
    x -= w
  }
  return entries[entries.length - 1][0]
}
