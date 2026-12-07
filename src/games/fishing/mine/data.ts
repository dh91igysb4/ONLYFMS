// 폐광 상수·물체·체력·폭탄·보석(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md). 순수 모듈.
// 40층, 5층마다 엘리베이터, 곡괭이 구간 1~10·11~25·26~40층. 층 모양은 서버가 만든다(floors.ts).
// (조정)이 붙은 값은 시뮬레이션(작업 5)으로 맞춘다.
import type { AreaId } from '../data.ts'
import type { Mats } from '../isleEcon.ts'

export const MINE_FLOORS = 40
export const LIFT_EVERY = 5
/** 갱도 보수 비용(나무, 사용자 결정 2026-12-04) */
export const REPAIR_WOOD = 20
/** 보석 종류별 보관 상한 */
export const GEM_CAP = 999

/** 그 층에 들어가는 데 필요한 곡괭이 단계: 1~10층 1, 11~25층 2, 26~40층 3 */
export function pickNeeded(floor: number): 1 | 2 | 3 {
  return floor <= 10 ? 1 : floor <= 25 ? 2 : 3
}

/** 폐광 물체 종류 */
export type ObjKind = 'rock' | 'hard' | 'iron' | 'crystal' | 'goldOre' | 'gem' | 'weed'
/** 물체 내구도. 곡괭이질 한 번에 곡괭이 단계만큼 깎인다 */
export const OBJ_HP: Readonly<Record<ObjKind, number>> = { rock: 1, hard: 2, iron: 2, crystal: 3, goldOre: 4, gem: 3, weed: 1 }

/** 곡괭이 구간: 1~10층 1, 11~25층 2, 26~40층 3(pickNeeded와 같다). 수확·가중치 표의 열 */
export type Band = 1 | 2 | 3
export const bandOf = (floor: number): Band => pickNeeded(floor)

/**
 * 구간별 물체 종류 가중치(조정, 작업 5 수급 시뮬레이션 supply.test.ts). 종류가 나오는 층은 고정이다:
 * hard·crystal 11층~, goldOre 26층~, gem 6층~, rock·iron·weed 전 층. 철은 깊은 구간일수록 많다.
 */
export const KIND_WEIGHTS: Readonly<Record<Band, Readonly<Partial<Record<ObjKind, number>>>>> = {
  1: { rock: 1450, weed: 300, iron: 45, gem: 20 },
  2: { rock: 400, weed: 300, iron: 70, gem: 30, hard: 550, crystal: 60 },
  3: { rock: 30, weed: 300, iron: 100, gem: 90, hard: 850, crystal: 175, goldOre: 110 },
}

/** 층 f의 물체 종류별 가중치: 구간 표에서 6층 아래는 보석을 뺀다 */
export function objKindsAt(floor: number): Partial<Record<ObjKind, number>> {
  const w: Partial<Record<ObjKind, number>> = { ...KIND_WEIGHTS[bandOf(floor)] }
  if (floor < 6) delete w.gem
  return w
}

/** 재료가 나오는 물체 */
export type MatKind = 'rock' | 'hard' | 'iron' | 'crystal' | 'goldOre'
/** 수확 규칙: pct(%) 확률로 min~max개(고르게). pct가 100이면 언제나 */
export type YieldSpec = { pct: number; min: number; max: number }
/**
 * 구간별 수확(조정, 작업 5 수급 시뮬레이션 supply.test.ts). 같은 종류는 깊은 구간이 얕은 구간보다 가난하지 않다(pct·min·max 모두).
 * 돌바위·단단한 바위는 돌, 철광석·수정·금광석은 그 재료. 그 구간에 나오지 않는 종류(1구간 hard·crystal, 1·2구간 goldOre)는
 * 다음 구간 값을 그대로 둔다(생성되지 않으므로 쓰이지 않는다).
 */
export const YIELDS: Readonly<Record<Band, Readonly<Record<MatKind, YieldSpec>>>> = {
  1: {
    rock: { pct: 31, min: 1, max: 1 }, hard: { pct: 90, min: 2, max: 2 }, iron: { pct: 100, min: 1, max: 2 },
    crystal: { pct: 100, min: 2, max: 3 }, goldOre: { pct: 100, min: 4, max: 5 },
  },
  2: {
    rock: { pct: 51, min: 1, max: 1 }, hard: { pct: 90, min: 2, max: 2 }, iron: { pct: 100, min: 2, max: 3 },
    crystal: { pct: 100, min: 2, max: 3 }, goldOre: { pct: 100, min: 4, max: 5 },
  },
  3: {
    rock: { pct: 71, min: 2, max: 3 }, hard: { pct: 100, min: 4, max: 5 }, iron: { pct: 100, min: 3, max: 3 },
    crystal: { pct: 100, min: 4, max: 5 }, goldOre: { pct: 100, min: 4, max: 5 },
  },
}
const MAT_OF_KIND: Readonly<Record<MatKind, keyof Mats>> = { rock: 'stone', hard: 'stone', iron: 'iron', crystal: 'crystal', goldOre: 'goldOre' }

export type Yield = { mat: keyof Mats; n: number } | { gem: GemId } | null

/**
 * 물체 하나를 깰 때 나오는 것. rng는 [0,1). 재료는 그 층 구간의 YIELDS(pct가 100 미만이면 rng 하나로 확률, min < max면 rng 하나로 개수),
 * 보석은 층 가중치, 잡초는 없음
 */
export function rollYield(kind: ObjKind, floor: number, rng: () => number): Yield {
  if (kind === 'weed') return null
  if (kind === 'gem') return { gem: drawGem(floor, rng) }
  const y = YIELDS[bandOf(floor)][kind]
  if (y.pct < 100 && rng() * 100 >= y.pct) return null
  const n = y.min < y.max ? y.min + Math.min(y.max - y.min, Math.floor(rng() * (y.max - y.min + 1))) : y.min
  return { mat: MAT_OF_KIND[kind], n }
}

/** 그 층에서 물체 하나가 줄 수 있는 최대 개수(가방 검사용). 보석 1·잡초 0 */
export function maxYield(kind: ObjKind, floor: number): number {
  if (kind === 'weed') return 0
  if (kind === 'gem') return 1
  return YIELDS[bandOf(floor)][kind].max
}

export type GemId = 'amethyst' | 'ruby' | 'diamond'
export const GEM_IDS: readonly GemId[] = ['amethyst', 'ruby', 'diamond']
export const GEMS: Readonly<Record<GemId, { name: string; price: number }>> = {
  amethyst: { name: '자수정', price: 1500 },
  ruby: { name: '루비', price: 4000 },
  diamond: { name: '다이아몬드', price: 9000 },
}

/** 자수정만 나오는 마지막 층, 자수정·루비가 나오는 마지막 층(조정). 그 뒤는 셋 다 */
export const GEM_AMETHYST_TO = 20
export const GEM_RUBY_TO = 36
/** 층 f의 보석 가중치: 6층 아래 없음, 6~20 자수정, 21~36 자수정·루비, 37~40 셋 다 */
export function gemWeights(floor: number): Partial<Record<GemId, number>> {
  if (floor < 6) return {}
  if (floor <= GEM_AMETHYST_TO) return { amethyst: 100 }
  if (floor <= GEM_RUBY_TO) return { amethyst: 70, ruby: 30 }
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

/** 호수 층과 그 물 글자: 10층 동굴 웅덩이(cave1), 25층 수정 웅덩이(cave2), 40층 용암(cave3) */
export const LAKE_FLOORS: Readonly<Record<10 | 25 | 40, 'u' | 'q' | 'L'>> = { 10: 'u', 25: 'q', 40: 'L' }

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

/** 폐광 체력 하루치(조정). 하루(24시간)에 걸쳐 시간에 비례해 차고 최대 ENERGY_BANK_DAYS일치 */
export const ENERGY_DAY = 120
export const ENERGY_BANK_DAYS = 3
const DAY_MS = 86_400_000
export const energyMax = (): number => ENERGY_DAY * ENERGY_BANK_DAYS

/** 시각 now의 체력. now가 at보다 이르면 v 그대로, 아니면 시간 비례로 차서 상한까지 */
export function energyNow(e: { v: number; at: number }, now: number): number {
  if (now <= e.at) return e.v
  return Math.min(energyMax(), e.v + ((now - e.at) / DAY_MS) * ENERGY_DAY)
}

/** 폭탄 1개 재료(조정), 보유 상한, 범위(dx²+dy² ≤ BOMB_R2 → 13칸) */
export const BOMB_COST: Readonly<{ stone: number; iron: number }> = { stone: 2, iron: 1 }
export const BOMB_CAP = 99
export const BOMB_R2 = 4
/** 하루(KST)에 터뜨릴 수 있는 폭탄 수(조정). 폭탄은 체력을 안 쓰고 재료로 이득이라 하루 공급을 넘지 않게 막는다 */
export const BOMB_DAILY = 5

export type DailyTarget = { stone: number; iron: number; crystal: number; goldOre: number; gems: number; gemValue: number }
/** 체력 하루치로 캘 때의 수급 목표(곡괭이 구간별, 설계 §4.6). 작업 5의 시뮬레이션이 ±15%로 맞춘다 */
export const MINE_DAILY: Readonly<Record<1 | 2 | 3, DailyTarget>> = {
  1: { stone: 30, iron: 15, crystal: 0, goldOre: 0, gems: 2, gemValue: 3000 },
  2: { stone: 55, iron: 30, crystal: 20, goldOre: 0, gems: 5, gemValue: 8250 },
  3: { stone: 80, iron: 40, crystal: 60, goldOre: 30, gems: 9, gemValue: 19750 },
}
/** 곡괭이 단계 → 목표(4단계 이상은 3을 쓴다) */
export const dailyFor = (pick: number): DailyTarget => MINE_DAILY[pick >= 3 ? 3 : pick <= 1 ? 1 : 2]
