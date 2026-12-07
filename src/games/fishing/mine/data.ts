// 광산 상수·바위 구성·보석(광산 설계 docs/superpowers/specs/2026-12-04-mine-design.md, 계획 2026-12-04-mine.md). 순수 모듈.
// 층 1~15(자원 역할 나누기 2026-12-07-resource-roles-design.md §4.2), 5층마다 엘리베이터, 5층 구간별 곡괭이 단계.
// 층마다 바위 구성은 FLOOR_MIX 표(구간 합계가 설계 표와 같다), 보석 가중치는 옛 30층의 2f층 값을 쓴다.
import type { AreaId } from '../data.ts'
import type { Mats } from '../isleEcon.ts'

export const MINE_FLOORS = 15
export const LIFT_EVERY = 5
/** 갱도 보수 비용(나무, 사용자 결정 2026-12-04) */
export const REPAIR_WOOD = 20
/** 보석 종류별 보관 상한 */
export const GEM_CAP = 999

/** 그 층 바위를 캐는 데 필요한 곡괭이 단계: 1~5층 1, 6~10층 2, 11~15층 3 */
export function pickNeeded(floor: number): 1 | 2 | 3 {
  return floor <= 5 ? 1 : floor <= 10 ? 2 : 3
}

/** 폐광 바위 종류(NodeKind의 부분집합). 돌바위는 'rock'(나무는 숲 벌목에서만 나온다, 2026-12-07) */
export type RockKind = 'rock' | 'iron' | 'crystal' | 'goldOre' | 'gem'

/** 재료 바위 → 얻는 섬 재료(보석 바위는 mine.gems로 간다) */
export const ROCK_MAT: Readonly<Record<Exclude<RockKind, 'gem'>, keyof Mats>> = { rock: 'stone', iron: 'iron', crystal: 'crystal', goldOre: 'goldOre' }

/**
 * 재료 바위 하나의 수확량. 서버(actions.dig)와 farmSim이 함께 쓴다.
 * 철광석(2026-12-05)·돌바위는 곡괭이 단계와 상관없이 1개, 수정·금광석은 곡괭이 단계만큼.
 */
export function rockYield(kind: Exclude<RockKind, 'gem'>, pickTier: number): number {
  return kind === 'crystal' || kind === 'goldOre' ? pickTier : 1
}

export type FloorMix = { rock: number; iron: number; crystal: number; goldOre: number; gem: number }
const mix = (rock: number, iron: number, crystal: number, goldOre: number, gem: number): FloorMix => ({ rock, iron, crystal, goldOre, gem })
/**
 * 층마다 바위 구성(1층부터). 구간 합계(설계 §4.2 표): 1~5 돌 30·철 15·보석 2, 6~10 돌 25·철 15·수정 10·보석 3,
 * 11~15 돌 25·철 10·수정 10·금광석 10·보석 4. 보석 바위는 가중치 모양별로 30층 때와 같은 수(자수정만 4·자수정과 루비 3·셋 다 2)가
 * 되게 3·5·6·7 / 9·11·12 / 13·15층에 둔다.
 */
const FLOOR_MIX: readonly FloorMix[] = [
  mix(6, 3, 0, 0, 0), mix(6, 3, 0, 0, 0), mix(6, 3, 0, 0, 1), mix(6, 3, 0, 0, 0), mix(6, 3, 0, 0, 1),
  mix(5, 3, 2, 0, 1), mix(5, 3, 2, 0, 1), mix(5, 3, 2, 0, 0), mix(5, 3, 2, 0, 1), mix(5, 3, 2, 0, 0),
  mix(5, 2, 2, 2, 1), mix(5, 2, 2, 2, 1), mix(5, 2, 2, 2, 1), mix(5, 2, 2, 2, 0), mix(5, 2, 2, 2, 1),
]
const NO_MIX = mix(0, 0, 0, 0, 0)

/** 층 f의 바위 종류별 수(층 밖이면 모두 0) */
export function rockMix(floor: number): FloorMix {
  return (Number.isInteger(floor) && FLOOR_MIX[floor - 1]) || NO_MIX
}

/** 층 f의 바위 수(9~12) */
export function rockCount(floor: number): number {
  const m = rockMix(floor)
  return m.rock + m.iron + m.crystal + m.goldOre + m.gem
}

export type GemId = 'amethyst' | 'ruby' | 'diamond'
export const GEM_IDS: readonly GemId[] = ['amethyst', 'ruby', 'diamond']
export const GEMS: Readonly<Record<GemId, { name: string; price: number }>> = {
  amethyst: { name: '자수정', price: 1500 },
  ruby: { name: '루비', price: 4000 },
  diamond: { name: '다이아몬드', price: 9000 },
}

/** 층 f의 보석 가중치(옛 30층의 2f층 값): 3~7 자수정만, 8~12 자수정·루비, 13~15 셋 다. 3층 아래는 빈 객체(보석 바위가 없다) */
export function gemWeights(floor: number): Partial<Record<GemId, number>> {
  const old = floor * 2
  if (old < 6) return {}
  if (old <= 15) return { amethyst: 100 }
  if (old <= 25) return { amethyst: 70, ruby: 30 }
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

/** 호수 층과 그 물 글자: 5층 동굴 웅덩이(cave1), 10층 수정 웅덩이(cave2), 15층 용암(cave3) */
export const LAKE_FLOORS: Readonly<Record<5 | 10 | 15, 'u' | 'q' | 'L'>> = { 5: 'u', 10: 'q', 15: 'L' }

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
