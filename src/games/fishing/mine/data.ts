// 광산 상수·바위 구성·보석(광산 설계 docs/superpowers/specs/2026-12-04-mine-design.md, 계획 2026-12-04-mine.md). 순수 모듈.
// 층 1~30, 5층마다 엘리베이터, 깊이별 곡괭이 단계. 바위 구성·보석 가중치는 계획 "계획이 정한 것"의 식 그대로다.
import type { AreaId } from '../data.ts'
import type { Mats } from '../isleEcon.ts'

export const MINE_FLOORS = 30
export const LIFT_EVERY = 5
/** 갱도 보수 비용(나무, 사용자 결정 2026-12-04) */
export const REPAIR_WOOD = 20
/** 보석 종류별 보관 상한 */
export const GEM_CAP = 999

/** 그 층 바위를 캐는 데 필요한 곡괭이 단계: 1~10층 1, 11~20층 2, 21~30층 3 */
export function pickNeeded(floor: number): 1 | 2 | 3 {
  return floor <= 10 ? 1 : floor <= 20 ? 2 : 3
}

/** 폐광 바위 종류(NodeKind의 부분집합). 돌바위는 섬과 같은 'rock', 무너진 버팀목 더미는 'timber'(나무) */
export type RockKind = 'rock' | 'iron' | 'crystal' | 'goldOre' | 'gem' | 'timber'

/** 재료 바위 → 얻는 섬 재료(보석 바위는 mine.gems로 간다) */
export const ROCK_MAT: Readonly<Record<Exclude<RockKind, 'gem'>, keyof Mats>> = { rock: 'stone', iron: 'iron', crystal: 'crystal', goldOre: 'goldOre', timber: 'wood' }

/**
 * 재료 바위 하나의 수확량. 서버(actions.dig)와 farmSim이 함께 쓴다.
 * 철광석(2026-12-05)·돌바위·버팀목 더미(2026-12-07 폐광 개편)는 곡괭이 단계와 상관없이 1개, 수정·금광석은 곡괭이 단계만큼.
 */
export function rockYield(kind: Exclude<RockKind, 'gem'>, pickTier: number): number {
  return kind === 'crystal' || kind === 'goldOre' ? pickTier : 1
}

/** 층 f의 특수 바위 수(나머지 자리는 셋씩 묶어 버팀목 더미 둘·돌바위 하나, floorRocks) */
export function rockMix(floor: number): { iron: number; gem: number; crystal: number; goldOre: number } {
  const f = floor
  return {
    iron: (f >= 3 && f % 2 === 1 ? 1 : 0) + (f >= 21 && f % 4 === 2 ? 1 : 0) + (f === 10 ? 1 : 0),
    gem: f >= 6 && f % 3 === 0 ? 1 : 0,
    crystal: f >= 11 ? 1 : 0,
    goldOre: f >= 21 ? 1 : 0,
  }
}

/** 층 f의 바위 수(8~14) */
export function rockCount(floor: number): number {
  return 8 + ((floor * 5) % 7)
}

export type GemId = 'amethyst' | 'ruby' | 'diamond'
export const GEM_IDS: readonly GemId[] = ['amethyst', 'ruby', 'diamond']
export const GEMS: Readonly<Record<GemId, { name: string; price: number }>> = {
  amethyst: { name: '자수정', price: 1500 },
  ruby: { name: '루비', price: 4000 },
  diamond: { name: '다이아몬드', price: 9000 },
}

/** 층 f의 보석 가중치: 6~15 자수정만, 16~25 자수정·루비, 26~30 셋 다. 6층 아래는 빈 객체(보석 바위가 없다) */
export function gemWeights(floor: number): Partial<Record<GemId, number>> {
  if (floor < 6) return {}
  if (floor <= 15) return { amethyst: 100 }
  if (floor <= 25) return { amethyst: 70, ruby: 30 }
  return { amethyst: 50, ruby: 35, diamond: 15 }
}

/** 보석 하나 뽑기. rng는 [0,1). 가중치가 없는 층은 자수정 */
export function drawGem(floor: number, rng: () => number): GemId {
  const w = gemWeights(floor)
  const ids = GEM_IDS.filter((id) => (w[id] ?? 0) > 0)
  if (ids.length === 0) return 'amethyst'
  const total = ids.reduce((a, id) => a + w[id]!, 0)
  let r = rng() * total
  for (const id of ids) {
    r -= w[id]!
    if (r < 0) return id
  }
  return ids[ids.length - 1]
}

/** 호수 층과 그 물 글자: 10층 동굴 웅덩이(cave1), 20층 수정 웅덩이(cave2), 30층 용암(cave3) */
export const LAKE_FLOORS: Readonly<Record<10 | 20 | 30, 'u' | 'q' | 'L'>> = { 10: 'u', 20: 'q', 30: 'L' }

export function isLiftFloor(floor: number): boolean {
  return Number.isInteger(floor) && floor >= LIFT_EVERY && floor <= MINE_FLOORS && floor % LIFT_EVERY === 0
}

/** 입구에서 고를 수 있는 층: 1층 + deepest 이하 엘리베이터 층(오름차순) */
export function liftFloors(deepest: number): number[] {
  const out = [1]
  for (let f = LIFT_EVERY; f <= Math.min(deepest, MINE_FLOORS); f += LIFT_EVERY) out.push(f)
  return out
}

/** 호수 층에서 낚시할 때 서버 cast에 보내는 지역 */
export const MINE_CAST_AREA: AreaId = 'cave'
