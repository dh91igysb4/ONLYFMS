// 낚시 경제 시뮬레이션(결정적). 실제 어종·낚싯대·찌 데이터와 price()로 시간당 수입과
// "장비·해금을 다 사기까지 걸리는 플레이 시간"을 계산한다. 테스트(gold.test.ts)가 이 값을 고정해
// 데이터·가격이 바뀌어 진행 속도가 목표(하루 1시간 약 25일, 21~31일, 설계 2026-11-25-fishing-species-expansion-design.md. 그 전에는 약 30일, 2026-11-25-fishing-sell-decay-design.md)에서 벗어나면 실패한다.
// 하루의 수입은 판매 마릿수 감쇠(data.ts SELL_DECAY, logic.sellRatePct와 같은 구간)로 줄인다. 낚시 수입은 사이트 하루 상한을 받지 않는다(2026-11-25).
// 서버·화면 어디서도 import하지 않는다(world 번들에 들어가지 않는다). 순수 함수만.
//
// 가정은 지갑 설계 §4의 REF 계산과 같다.
// - 조건 평균: 계절 4개 균등, 게임 시각 0~1439분 10분 간격 균등, 날씨는 계절별 비율(clock.ts WEATHER_SHARE, 무지개는 맑음에 넣어 센다).
// - 추첨: rollCatch와 같은 규칙(등급 가중치, 후보 없는 등급은 pickPool, 등급 안은 boost 가중). 전설은 빼고 센다
//   (세이브당 한 번뿐인 수입이라 시간당 수입에 넣지 않는다 — 다 사는 시간을 조금 길게 잡는 쪽).
// - 크기: 던지기 힘 0.8(부두는 +PIER_POWER_BONUS) → p = u^(1.5 − min(1.25, 힘)), price() 그대로(cm 반올림 포함).
//   성공한 물고기의 20%가 퍼펙트.
// - 시간: 던질 때마다 평균 입질 지연 (1500 + 4500/2) × biteScale(× 회전 찌 0.7) + 미니게임 8초 + 다음 던지기 3초.
//   성공률 80%(난이도·바 크기·화면 찌와 무관한 고정값. 진행 속도 고정 검사는 이 가정에 기댄다:
//   동굴 수입의 대부분인 용암장어(난이도 0.9)는 실제로는 낚싯대가 낮을수록 덜 잡힌다). 가방이 찰 때마다 상점 왕복 TRIP_SEC[지역]초.
// - 낚시 5부: 물때 자리(tideSpots)는 열린 시각만 그 자리, 닫힌 시각은 같은 지역 첫 늘 열린 자리에서 낚는다고 본다.
//   지역 최소 낚싯대(areaMinRod)보다 낮으면 그 지역 수입 0. 신화 버프는 얻을 수 있게 되는 즉시 얻었다고 본다(buffsAt):
//   이무기의 비늘은 입질, 용왕의 여의주는 판매가에 넣고, 백룡의 숨결(바)은 성공률 고정 가정이라 넣지 않는다.
import { WEATHER_SHARE, WEATHERS, type Conditions, type Season } from './clock.ts'
import {
  AREAS, areaMinRod, BAGS, BUFF_FX, PIER_POWER_BONUS, RODS, SELL_DECAY, SPECIES, speciesAvailable, spotOpen, TACKLE_FX, tackleSlots, TACKLES, UNLOCKS,
  type AreaId, type BagTier, type BuffId, type Rod, type RodTier, type Species, type TackleId,
} from './data.ts'
import { allowanceNow, applyAllowance } from '../economy.ts'
import { pickPool, price } from './logic.ts'

export const SIM = {
  power: 0.8,
  perfectRate: 0.2,
  successRate: 0.8,
  fightSec: 8,
  recastSec: 3,
} as const
/** 가방이 찼을 때 상점(마을)까지 다녀오는 시간(초). 마을 물가 30초는 REF 계산과 같다. 먼 곳은 걷거나 배·순간이동 */
export const TRIP_SEC: Record<AreaId, number> = { village: 30, river: 45, forest: 60, lake: 60, cave: 90, island: 75, tideflat: 45, swamp: 90, summit: 90, wreck: 120, gorge: 75, cape: 75, floe: 120, hall: 0, hall2: 0, isle: 0, home: 0, farm: 0, mine: 0 }

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter']
type NormalRarity = keyof Rod['weights']
const RARITIES: NormalRarity[] = ['common', 'uncommon', 'rare']
const SIZE_STEPS = 400

const sizeCache = new Map<string, number>()
/** 성공한 한 마리의 기대 판매가(크기 분포·퍼펙트 20% 평균) */
function expectedPrice(s: Species, spot: string): number {
  const bonus = spot === 'pier' ? PIER_POWER_BONUS : 0
  const key = `${s.id}|${bonus}`
  const hit = sizeCache.get(key)
  if (hit !== undefined) return hit
  const e = 1.5 - Math.min(1.25, SIM.power + bonus)
  let sum = 0
  for (let i = 0; i < SIZE_STEPS; i++) {
    const p = ((i + 0.5) / SIZE_STEPS) ** e
    const cm = Math.round(s.minCm + p * (s.maxCm - s.minCm))
    sum += (1 - SIM.perfectRate) * price(s.id, cm, false) + SIM.perfectRate * price(s.id, cm, true)
  }
  const v = sum / SIZE_STEPS
  sizeCache.set(key, v)
  return v
}

export type Gear = { rodTier: RodTier; bagTier: BagTier; equipped: readonly TackleId[]; buffs?: readonly BuffId[] }

/**
 * 한 자리에서 성공한 한 마리의 기대 판매가(조건 평균, 전설·신화 제외).
 * minutes가 있으면 그 게임 시각(분)만 평균한다(물때 자리의 열린·닫힌 시각).
 */
export function fishValue(
  area: AreaId, spot: string, rodTier: Gear['rodTier'], equipped: readonly TackleId[], minutes?: (gameMinute: number) => boolean,
): number {
  const rod = RODS.find((r) => r.tier === rodTier)!
  const curious = equipped.includes('curious')
  const weight = (r: NormalRarity) => rod.weights[r] * (curious && r === 'rare' ? TACKLE_FX.curiousRare : 1)
  const total = RARITIES.reduce((a, r) => a + weight(r), 0)
  // 지역·자리·낚싯대만으로 먼저 거른다(계절·시간·날씨는 아래에서)
  const here = SPECIES.filter((s) => !s.legend && s.rarity !== 'legend' && s.rarity !== 'mythic' && s.area === area && (!s.spots || s.spots.includes(spot)) && s.minRod <= rodTier)
  let sum = 0
  let wsum = 0
  for (const season of SEASONS) {
    for (let gameMinute = 0; gameMinute < 1440; gameMinute += 10) {
      if (minutes && !minutes(gameMinute)) continue
      for (const weather of WEATHERS) {
        const w = WEATHER_SHARE[season][weather] ?? 0
        if (w <= 0) continue
        const cond: Conditions = { gameMinute, gameDay: 0, season, weather }
        const byRarity: Record<NormalRarity, Species[]> = { common: [], uncommon: [], rare: [] }
        for (const s of here) {
          if (speciesAvailable(s, area, spot, cond, rodTier)) byRarity[s.rarity as NormalRarity].push(s)
        }
        let v = 0
        for (const r of RARITIES) {
          const pool = pickPool(byRarity, r)
          if (pool.length === 0) continue
          // 등급 안은 boost 가중(rollCatch pickBoosted)
          const bw = pool.reduce((a, s) => a + (s.boost ?? 1), 0)
          v += (weight(r) / total) * (pool.reduce((a, s) => a + (s.boost ?? 1) * expectedPrice(s, spot), 0) / bw)
        }
        sum += w * v
        wsum += w
      }
    }
  }
  return wsum > 0 ? sum / wsum : 0
}

/** 그 자리가 열려 있는 하루 중 비율(10분 간격). 물때 없는 자리는 1 */
export function openFraction(area: AreaId, spot: string): number {
  let open = 0
  for (let m = 0; m < 1440; m += 10) if (spotOpen(area, spot, m)) open++
  return open / 144
}

/** 그 시각들에 성공한 한 마리의 기대 판매가 × 판매가 버프 */
function valueAt(area: AreaId, spot: string, gear: Gear, minutes?: (gameMinute: number) => boolean): number {
  const pearl = gear.buffs?.includes('dragon-pearl') ? BUFF_FX.pearlSell / 100 : 1
  return fishValue(area, spot, gear.rodTier, gear.equipped, minutes) * pearl
}

/** 한 자리의 기대 시간당 판매 수입(G/h). 물때 자리는 닫힌 시각에 같은 지역 첫 늘 열린 자리로 옮겨 낚는다 */
export function hourlyIncome(area: AreaId, spot: string, gear: Gear): number {
  return spotRates(area, spot, gear).income
}

/** 한 자리의 시간당 판매 수입(감쇠 전)과 시간당 잡아 파는 마릿수 */
export function spotRates(area: AreaId, spot: string, gear: Gear): { income: number; fishPerHour: number } {
  if (gear.rodTier < areaMinRod(area)) return { income: 0, fishPerHour: 0 }
  const rod = RODS.find((r) => r.tier === gear.rodTier)!
  const spinner = gear.equipped.includes('spinner')
  const imugi = gear.buffs?.includes('imugi-scale') ? BUFF_FX.imugiBite : 1
  const biteSec = ((1500 + 4500 / 2) / 1000) * rod.biteScale * (spinner ? TACKLE_FX.spinnerBite : 1) * imugi
  const castSec = biteSec + SIM.fightSec + SIM.recastSec
  const bag = BAGS.find((b) => b.tier === gear.bagTier)!.size
  // 합성 지역(테스트)처럼 표에 없는 지역은 가장 먼 왕복으로 본다
  const trip = (TRIP_SEC as Partial<Record<AreaId, number>>)[area] ?? Math.max(...Object.values(TRIP_SEC))
  const secPerFish = castSec / SIM.successRate + trip / bag
  const open = openFraction(area, spot)
  let value: number
  if (open >= 1) value = valueAt(area, spot, gear)
  else {
    const alt = AREAS.find((a) => a.id === area)?.spots.find((s) => openFraction(area, s) >= 1)
    const isOpen = (m: number) => spotOpen(area, spot, m)
    value = open * valueAt(area, spot, gear, isOpen) + (1 - open) * (alt ? valueAt(area, alt, gear, (m) => !isOpen(m)) : 0)
  }
  return { income: (3600 / secPerFish) * value, fishPerHour: 3600 / secPerFish }
}

/**
 * 이 지역들·낚싯대로 얻었다고 보는 신화 버프(BUFFS 순서는 SPECIES 순서를 따른다):
 * 신화의 지역이 열렸고 낚싯대가 그 신화의 minRod 이상. 백룡의 숨결(바 크기)은 성공률 고정 가정이라 넣지 않는다.
 */
export function buffsAt(areas: readonly AreaId[], rodTier: RodTier): BuffId[] {
  const out: BuffId[] = []
  for (const s of SPECIES) {
    const b = s.rarity === 'mythic' ? s.legend?.buff : undefined
    if (b && b !== 'dragon-breath' && areas.includes(s.area) && rodTier >= s.minRod && !out.includes(b)) out.push(b)
  }
  return out
}

/**
 * 열린 지역 가운데 가장 많이 버는 자리와 그 수입. 찌는 칸 수 안에서 가장 좋은 조합으로 낀다.
 * 찌 조합은 2개까지만 본다: 수입에 닿는 찌가 회전·호기심 둘뿐이라서다. 서버 효과 찌가 늘면 3개 조합도 보게 고친다.
 */
export function bestSpot(areas: readonly AreaId[], rodTier: RodTier, bagTier: BagTier, owned: readonly TackleId[]) {
  const slots = tackleSlots(rodTier)
  const combos: TackleId[][] = [[]]
  for (const a of owned) {
    combos.push([a])
    for (const b of owned) if (a < b) combos.push([a, b])
  }
  let best = { area: 'village' as AreaId, spot: 'shore', equipped: [] as TackleId[], income: 0, fishPerHour: 0 }
  const buffs = buffsAt(areas, rodTier)
  for (const area of AREAS) {
    if (!areas.includes(area.id)) continue
    for (const spot of area.spots) {
      for (const equipped of combos) {
        if (equipped.length > slots) continue
        const r = spotRates(area.id, spot, { rodTier, bagTier, equipped, buffs })
        if (r.income > best.income) best = { area: area.id, spot, equipped, income: r.income, fishPerHour: r.fishPerHour }
      }
    }
  }
  return best
}

export type Purchase =
  | { kind: 'rod'; tier: Exclude<RodTier, 1> }
  | { kind: 'bag'; tier: Exclude<BagTier, 1> }
  | { kind: 'unlock'; area: AreaId }
  | { kind: 'tackle'; id: TackleId }

/**
 * 시뮬레이션의 구매 순서. 기존 장비(1~4단계 낚싯대, 40칸까지 가방, 찌 5종, 지역 3곳)는 지도 진행대로
 * 수입을 올리는 것부터(화면 찌는 버는 양을 바꾸지 않아 마지막), 그다음 새 지역(갯벌 → 늪지), 고급 장비(5·6단계 낚싯대, 50·60칸 가방).
 * 새 지역이 가시 바늘 뒤라 기존 품목의 구매 시각은 바뀌지 않는다. 산정 호수는 백골 뒤, 난파선(백골 이상)은 50칸 뒤.
 */
export const BUY_ORDER: readonly Purchase[] = [
  { kind: 'rod', tier: 2 },
  { kind: 'bag', tier: 2 },
  { kind: 'unlock', area: 'lake' },
  { kind: 'rod', tier: 3 },
  { kind: 'tackle', id: 'spinner' },
  { kind: 'unlock', area: 'cave' },
  { kind: 'bag', tier: 3 },
  { kind: 'tackle', id: 'curious' },
  { kind: 'rod', tier: 4 },
  { kind: 'unlock', area: 'island' },
  { kind: 'tackle', id: 'cork' },
  { kind: 'tackle', id: 'trap' },
  { kind: 'tackle', id: 'barbed' },
  // 낚시 5부: 새 지역 해금은 기존 품목 뒤(기존 품목 구매 시각 불변)
  { kind: 'unlock', area: 'tideflat' },
  { kind: 'unlock', area: 'swamp' },
  { kind: 'rod', tier: 5 },
  { kind: 'unlock', area: 'summit' },
  { kind: 'bag', tier: 4 },
  { kind: 'unlock', area: 'wreck' },
  { kind: 'rod', tier: 6 },
  { kind: 'bag', tier: 5 },
]

export function purchasePrice(p: Purchase): number {
  switch (p.kind) {
    case 'rod':
      return RODS.find((r) => r.tier === p.tier)!.price
    case 'bag':
      return BAGS.find((b) => b.tier === p.tier)!.price
    case 'unlock':
      return UNLOCKS[p.area]!.price
    case 'tackle':
      return TACKLES.find((t) => t.id === p.id)!.price
  }
}

export function purchaseLabel(p: Purchase): string {
  switch (p.kind) {
    case 'rod':
      return RODS.find((r) => r.tier === p.tier)!.name
    case 'bag':
      return `가방 ${BAGS.find((b) => b.tier === p.tier)!.size}칸`
    case 'unlock':
      return `${AREAS.find((a) => a.id === p.area)!.name} 해금`
    case 'tackle':
      return TACKLES.find((t) => t.id === p.id)!.name
  }
}

/** 낚시에서 한 번 사면 끝나는 것 전부의 합계(낚싯대·가방·찌·지역 해금). 순간이동 요금은 넣지 않는다 */
export function totalSinks(): number {
  return (
    RODS.reduce((a, r) => a + r.price, 0) +
    BAGS.reduce((a, b) => a + b.price, 0) +
    TACKLES.reduce((a, t) => a + t.price, 0) +
    Object.values(UNLOCKS).reduce((a, u) => a + (u?.price ?? 0), 0)
  )
}

export type Milestone = { label: string; price: number; atHours: number; atDay: number; incomeAfter: number; where: string }
/** 판매 마릿수 감쇠 구간: [오늘 판 마릿수 상한, 배율 %] (data.ts SELL_DECAY 모양) */
export type DecayTiers = readonly (readonly [upTo: number, pct: number])[]
/**
 * 하루 플레이 시간과 판매 마릿수 감쇠. decay를 생략하면 실제 감쇠(SELL_DECAY).
 * day를 아예 넘기지 않으면 감쇠 없이 이어서 플레이.
 * incomeScale(기본 1): 낚시 판매 수입에 감쇠·한도 전에 곱한다. 실제 수입 ≈ 시뮬레이션 × ECON_CALIBRATION이라 "실측 모형"은 이 값을 ECON_CALIBRATION으로 둔다.
 * allowance: true이면 판매 수입마다 활동 한도(applyAllowance 'world')를 적용한다. 투자액 = 지금까지 산 것의 누적 가격,
 * 매일 같은 시각에 접속한다고 보고 하루 경계에서 allowanceNow로 충전한다(첫날은 하루치).
 * floor(기본 0): 마을 금고 바닥. 충전량 = rateWithFloor(econRate(투자액), floor)(설계 2026-12-05-village-vault-design.md).
 */
export type DayPlan = { hoursPerDay: number; decay?: DecayTiers; allowance?: true; incomeScale?: number; floor?: number }

/**
 * 오늘 이미 soldToday마리 판 뒤 fish마리(소수 가능)를 마리당 per G에 팔 때 들어오는 양.
 * logic.decayedSale과 같은 구간이되 시뮬레이션이라 반올림하지 않는다.
 */
export function decayedIncome(fish: number, per: number, soldToday: number, decay: DecayTiers = SELL_DECAY): number {
  let got = 0
  let left = fish
  let n = soldToday
  for (const [upTo, pct] of decay) {
    if (left <= 0) break
    const use = Math.min(left, Math.max(upTo - n, 0))
    got += (use * per * pct) / 100
    n += use
    left -= use
  }
  return got
}

/** 낚시 진행 상태(산 장비·열린 지역). simulate와 농장 진행 시뮬레이션(farm/farmSim.ts)이 함께 쓴다 */
export type FishingGear = { rodTier: RodTier; bagTier: BagTier; areas: AreaId[]; owned: TackleId[] }

/** 처음 상태: 대나무·20칸·기본 지역·찌 없음 */
export function newFishingGear(): FishingGear {
  return { rodTier: 1, bagTier: 1, areas: ['village', 'river', 'forest'], owned: [] }
}

/** 산 품목을 gear에 반영한다(제자리 변경) */
export function applyPurchase(gear: FishingGear, p: Purchase): void {
  if (p.kind === 'rod') gear.rodTier = p.tier
  else if (p.kind === 'bag') gear.bagTier = p.tier
  else if (p.kind === 'unlock') gear.areas.push(p.area)
  else gear.owned.push(p.id)
}

/**
 * 지금 자리(bestSpot 결과)에서 hours 동안 낚아 판 수입(판매 마릿수 감쇠 반영, 활동 한도 전)과 판 마릿수.
 * simulate의 하루 계획 한 걸음과 같은 셈이다. fishPerHour가 0이면 수입도 0.
 */
export function stepIncome(
  spot: { income: number; fishPerHour: number }, hours: number, soldToday: number, incomeScale = 1, decay?: DecayTiers,
): { got: number; fish: number } {
  if (spot.fishPerHour <= 0) return { got: 0, fish: 0 }
  const raw = spot.income * hours * incomeScale
  const fish = spot.fishPerHour * hours
  return { got: decayedIncome(fish, raw / fish, soldToday, decay), fish }
}

/**
 * 처음(대나무·20칸·기본 지역·0 G)부터 order대로 산다. 살 수 있게 되는 순간 바로 산다.
 * 그 사이에는 그때 가진 것으로 가장 많이 버는 자리에서 낚시한다. 각 구매 시각(플레이 시간, day가 있으면 날짜)을 돌려준다.
 * 시간은 STEP_H(0.01시간) 단위로 나아간다. 판 마릿수는 잡는 대로 판다고 본다(가방이 차면 파는 왕복은 수입 속도에 들어 있다).
 */
export function simulate(order: readonly Purchase[] = BUY_ORDER, day?: DayPlan): Milestone[] {
  const STEP_H = 0.01
  const gear = newFishingGear()
  let gold = 0
  let steps = 0
  let soldToday = 0
  let invest = 0
  let allowance = day?.allowance ? allowanceNow(0, null, 0, 0, day.floor ?? 0) : 0
  const DAY_MS = 86_400_000
  const out: Milestone[] = []
  let now = bestSpot(gear.areas, gear.rodTier, gear.bagTier, gear.owned)
  for (const p of order) {
    const cost = purchasePrice(p)
    while (gold < cost) {
      if (day && now.fishPerHour > 0) {
        const { got: inc, fish } = stepIncome(now, STEP_H, soldToday, day.incomeScale ?? 1, day.decay)
        soldToday += fish
        if (day.allowance) {
          const r = applyAllowance(inc, allowance, 'world')
          gold += r.got
          allowance = r.allowance
        } else gold += inc
      } else gold += now.income * STEP_H * (day?.incomeScale ?? 1)
      steps++
      if (day && Math.round(steps * STEP_H * 1e6) % Math.round(day.hoursPerDay * 1e6) === 0) {
        soldToday = 0
        if (day.allowance) {
          const d = Math.round(steps * STEP_H * 1e6) / Math.round(day.hoursPerDay * 1e6)
          allowance = allowanceNow(allowance, (d - 1) * DAY_MS, d * DAY_MS, invest, day.floor ?? 0)
        }
      }
    }
    gold -= cost
    invest += cost
    applyPurchase(gear, p)
    now = bestSpot(gear.areas, gear.rodTier, gear.bagTier, gear.owned)
    const hours = steps * STEP_H
    out.push({
      label: purchaseLabel(p),
      price: cost,
      atHours: hours,
      atDay: day ? hours / day.hoursPerDay : hours,
      incomeAfter: now.income,
      where: `${now.area}/${now.spot}`,
    })
  }
  return out
}
