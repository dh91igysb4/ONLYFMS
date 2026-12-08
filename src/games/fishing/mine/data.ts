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
 * 구간별 물체 종류 가중치(조정, 수급 시뮬레이션 supply.gate.test.ts). 종류가 나오는 층은 고정이다:
 * hard·crystal 11층~, goldOre 26층~, gem 6층~, rock·iron·weed 전 층. 철광석 바위 비중은 2구간이 가장 높지만(3구간은 단단한 바위가 많다)
 * 철 수급은 바위 덤(ROCK_DROPS)과 수확(YIELDS) 덕에 깊을수록 많다. 보석 바위는 드물고(보석은 주로 바위의 덤),
 * 광석은 바위보다 적다: 광석만 골라 캐고 다시 들어가는 길보다 바위를 깨며 나아가는 길이 낫게(설계 §8)
 */
export const KIND_WEIGHTS: Readonly<Record<Band, Readonly<Partial<Record<ObjKind, number>>>>> = {
  1: { rock: 3250, weed: 600, iron: 60, gem: 1 },
  2: { rock: 477, weed: 170, iron: 48, gem: 0.3, hard: 408, crystal: 35 },
  3: { rock: 30, weed: 170, iron: 61, gem: 0.6, hard: 1879, crystal: 73, goldOre: 67 },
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
 * 구간별 수확(조정, 수급 시뮬레이션 supply.gate.test.ts). 같은 종류는 깊은 구간이 얕은 구간보다 가난하지 않다(pct·min·max 모두).
 * 돌바위·단단한 바위는 돌, 철광석·수정·금광석은 그 재료. 그 구간에 나오지 않는 종류(1구간 hard·crystal, 1·2구간 goldOre)는
 * 다음 구간 값을 그대로 둔다(생성되지 않으므로 쓰이지 않는다). 1구간 철광석이 60%인 까닭: 곡괭이 1단계는 철광석에 두 번이 들고
 * 바위를 지나는 길이 짧아, 철을 언제나 주면 철만 골라 캐는 길이 하루 목표의 두 배 가까이 된다
 */
export const YIELDS: Readonly<Record<Band, Readonly<Record<MatKind, YieldSpec>>>> = {
  1: {
    rock: { pct: 70, min: 1, max: 1 }, hard: { pct: 100, min: 2, max: 3 }, iron: { pct: 60, min: 1, max: 1 },
    crystal: { pct: 100, min: 1, max: 1 }, goldOre: { pct: 100, min: 2, max: 3 },
  },
  2: {
    rock: { pct: 100, min: 1, max: 1 }, hard: { pct: 100, min: 2, max: 3 }, iron: { pct: 90, min: 1, max: 1 },
    crystal: { pct: 100, min: 1, max: 1 }, goldOre: { pct: 100, min: 2, max: 3 },
  },
  3: {
    rock: { pct: 100, min: 1, max: 2 }, hard: { pct: 100, min: 2, max: 3 }, iron: { pct: 100, min: 1, max: 2 },
    crystal: { pct: 100, min: 2, max: 3 }, goldOre: { pct: 100, min: 2, max: 3 },
  },
}
const MAT_OF_KIND: Readonly<Record<MatKind, keyof Mats>> = { rock: 'stone', hard: 'stone', iron: 'iron', crystal: 'crystal', goldOre: 'goldOre' }

/** 바위가 돌과 따로 주는 덤 재료(스타듀식). 덤 하나는 1개 */
export type DropKind = 'iron' | 'crystal' | 'goldOre'
export const DROP_KINDS: readonly DropKind[] = ['iron', 'crystal', 'goldOre']
/**
 * 구간별 바위(돌바위·단단한 바위) 덤 확률(%, 0~100, 조정). 종류마다 따로 굴려 그 확률로 1개씩 나온다(여럿이 함께 나올 수 있다).
 * 그 종류가 물체로 나오는 층에서만 나온다(수정 11층~, 금광석 26층~, objKindsAt). 깊은 구간이 얕은 구간보다 낮지 않다.
 * 광석만 골라 캐고 바위를 건너뛰는 길이 압도적이지 않게 값의 일부를 바위로 옮긴다(설계 §8)
 */
export const ROCK_DROPS: Readonly<Record<Band, Readonly<Partial<Record<DropKind, number>>>>> = {
  1: { iron: 10 },
  2: { iron: 40, crystal: 17 },
  3: { iron: 70, crystal: 80, goldOre: 4 },
}
/**
 * 보석 덤: 재료가 나오는 물체(바위·광석)는 깨는 데 드는 곡괭이질(그 구간 곡괭이 단계 기준, ceil(OBJ_HP/구간)) 한 번마다
 * GEM_PER_HIT[구간]%의 보석 확률을 갖는다(조정, 6층~, 곡괭이질은 실제 곡괭이 단계 기준, 폭탄은 그 구간 단계). 어떤 물체를 노려 캐도 곡괭이질당 보석 수입이 같아서 캐는 방법에 따라
 * 보석(골드)이 몰리지 않는다(설계 §8). 보석 바위(드묾)는 따로 언제나 보석 하나
 */
export const GEM_PER_HIT: Readonly<Record<Band, number>> = { 1: 2.2, 2: 6.4, 3: 10.4 }

/**
 * 재료가 나오는 물체 하나를 깰 때의 보석 확률(%): GEM_PER_HIT[구간] × 그 곡괭이로 깨는 횟수(ceil(OBJ_HP/pick), pick을 안 주면 그 구간 단계).
 * 높은 곡괭이로 적게 휘두르면 확률도 그만큼 준다(곡괭이질당 같은 보석 수입). 6층 아래는 0
 */
export function gemDropPct(kind: MatKind, floor: number, pick: number = bandOf(floor)): number {
  if (floor < 6) return 0
  return Math.min(100, GEM_PER_HIT[bandOf(floor)] * Math.ceil(OBJ_HP[kind] / Math.max(1, pick)))
}

/** 깨서 나온 것 하나: 재료 n개 또는 보석 하나 */
export type Drop = { mat: keyof Mats; n: number } | { gem: GemId }
/** 물체 하나를 깨서 나온 것들(없으면 빈 배열). 재료와 덤(재료·보석)이 함께 나올 수 있다 */
export type Yield = Drop[]

/**
 * 물체 하나를 깰 때 나오는 것. rng는 [0,1). 재료는 그 층 구간의 YIELDS(pct가 100 미만이면 rng 하나로 확률, min < max면 rng 하나로 개수),
 * 돌바위·단단한 바위는 그다음 덤 재료 표(rockDrops)의 종류마다 rng 하나, 재료가 나오는 물체는 끝으로 보석 덤(gemDropPct)이면 rng 하나로
 * 확률·drawGem(pick은 곡괭이 단계, 폭탄은 생략). 보석 바위는 층 가중치로 보석 하나, 잡초는 없음
 */
export function rollYield(kind: ObjKind, floor: number, rng: () => number, pick?: number): Yield {
  if (kind === 'weed') return []
  if (kind === 'gem') return [{ gem: drawGem(floor, rng) }]
  const out: Drop[] = []
  const y = YIELDS[bandOf(floor)][kind]
  if (y.pct >= 100 || rng() * 100 < y.pct) {
    const n = y.min < y.max ? y.min + Math.min(y.max - y.min, Math.floor(rng() * (y.max - y.min + 1))) : y.min
    out.push({ mat: MAT_OF_KIND[kind], n })
  }
  if (kind === 'rock' || kind === 'hard') {
    const t = rockDrops(floor)
    for (const k of DROP_KINDS) {
      const p = t[k] ?? 0
      if (p > 0 && rng() * 100 < p) out.push({ mat: k, n: 1 })
    }
  }
  const g = gemDropPct(kind, floor, pick)
  if (g > 0 && rng() * 100 < g) out.push({ gem: drawGem(floor, rng) })
  return out
}

/** 그 층 바위(돌바위·단단한 바위 같다)의 덤 표(그 종류가 물체로 나오지 않는 층의 덤은 뺀다) */
export function rockDrops(floor: number): Partial<Record<DropKind, number>> {
  const t = ROCK_DROPS[bandOf(floor)]
  const spawns = objKindsAt(floor)
  const out: Partial<Record<DropKind, number>> = {}
  for (const k of DROP_KINDS) if ((t[k] ?? 0) > 0 && (spawns[k] ?? 0) > 0) out[k] = t[k]
  return out
}

export type GemId = 'amethyst' | 'ruby' | 'diamond'
export const GEM_IDS: readonly GemId[] = ['amethyst', 'ruby', 'diamond']
export const GEMS: Readonly<Record<GemId, { name: string; price: number }>> = {
  amethyst: { name: '자수정', price: 1500 },
  ruby: { name: '루비', price: 4000 },
  diamond: { name: '다이아몬드', price: 9000 },
}

/** 자수정만 나오는 마지막 층, 자수정·루비가 나오는 마지막 층(조정). 그 뒤는 셋 다 */
export const GEM_AMETHYST_TO = 25
export const GEM_RUBY_TO = 36
/**
 * 보석 종류 가중치(조정). 똑똑한 사람은 갈 수 있는 맨 아래 엘리베이터 층(10·25·40)에서 캐므로 그 층의 보석 평균 값이
 * 목표의 보석 하나 값(MINE_DAILY gemValue ÷ gems: 1,500 / 1,650 / 약 2,190)에 가까워야 보석 수와 값이 함께 맞는다.
 * 26~36층 평균 2,250, 37~40층 평균 2,400 JWD
 */
export const GEM_MIX_MID: Readonly<Partial<Record<GemId, number>>> = { amethyst: 70, ruby: 30 }
export const GEM_MIX_DEEP: Readonly<Partial<Record<GemId, number>>> = { amethyst: 74, ruby: 21, diamond: 5 }
/** 층 f의 보석 가중치: 6층 아래 없음, 6~GEM_AMETHYST_TO 자수정, ~GEM_RUBY_TO GEM_MIX_MID, 그 뒤 GEM_MIX_DEEP */
export function gemWeights(floor: number): Partial<Record<GemId, number>> {
  if (floor < 6) return {}
  if (floor <= GEM_AMETHYST_TO) return { amethyst: 100 }
  if (floor <= GEM_RUBY_TO) return { ...GEM_MIX_MID }
  return { ...GEM_MIX_DEEP }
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
export const ENERGY_DAY = 84
export const ENERGY_BANK_DAYS = 3
/**
 * 입구·엘리베이터에서 층에 들어갈 때(mineEnter) 드는 체력(사용자 결정 2026-12-08, v44). 사다리·구멍으로 내려가기·이어 하기·나가기는 공짜.
 * 입장이 공짜면 광석 하나만 노리고 새 층을 계속 다시 뽑는 길이 그 광석을 목표의 3~6배 가져간다(supply.gate.test.ts 측정)
 */
export const ENTER_ENERGY = 1
const DAY_MS = 86_400_000
export const energyMax = (): number => ENERGY_DAY * ENERGY_BANK_DAYS

/** 시각 now의 체력. now가 at보다 이르면 v 그대로, 아니면 시간 비례로 차서 상한까지 */
export function energyNow(e: { v: number; at: number }, now: number): number {
  if (now <= e.at) return e.v
  return Math.min(energyMax(), e.v + ((now - e.at) / DAY_MS) * ENERGY_DAY)
}

/** 폭탄 1개 재료(조정), 보유 상한, 범위(dx²+dy² ≤ BOMB_R2 → 13칸) */
export const BOMB_COST: Readonly<{ stone: number; iron: number }> = { stone: 3, iron: 1 }
export const BOMB_CAP = 99
export const BOMB_R2 = 4
/** 하루(KST)에 터뜨릴 수 있는 폭탄 수(조정). 폭탄은 체력을 안 쓰고 재료로 이득이라 하루 공급을 넘지 않게 막는다 */
export const BOMB_DAILY = 2

export type DailyTarget = { stone: number; iron: number; crystal: number; goldOre: number; gems: number; gemValue: number }
/** 체력 하루치로 캘 때의 수급 목표(곡괭이 구간별, 설계 §4.6). 작업 5의 시뮬레이션이 ±15%로 맞춘다 */
export const MINE_DAILY: Readonly<Record<1 | 2 | 3, DailyTarget>> = {
  1: { stone: 30, iron: 15, crystal: 0, goldOre: 0, gems: 2, gemValue: 3000 },
  2: { stone: 55, iron: 30, crystal: 20, goldOre: 0, gems: 5, gemValue: 8250 },
  3: { stone: 80, iron: 40, crystal: 60, goldOre: 30, gems: 9, gemValue: 19750 },
}
/** 곡괭이 단계 → 목표(4단계 이상은 3을 쓴다) */
export const dailyFor = (pick: number): DailyTarget => MINE_DAILY[pick >= 3 ? 3 : pick <= 1 ? 1 : 2]
