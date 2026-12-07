// 농장 진행 시뮬레이션(개인 농장 설계 2026-12-04-personal-farm-design.md §7). 시설별 첫 설치일을 잰다.
// 서버·화면 어디서도 import하지 않는다(world 번들에 들어가지 않는다). 시험(pace.gate.test.ts)만 쓴다.
//
// 방문 모형은 인수인계 run-farm-livestock-economy.mjs(하루 한 번 방문 cadence 1)·run-farm-island-calendar.mjs(요일 방문)를 옮겼고,
// 진행은 실제 농장 함수(plantBed·harvestBed·tend·runMachine·sellQuote·sellItems·canBuild·build)로 한다.
// - 1일차 = 2026-12-07(월). 방문은 고른 요일(월 0 … 일 6)의 KST 21시 ± 60분(시드 난수) 한 번.
// - 한 방문 순서(인수인계와 같음): 설비 꺼내기 → 다 된 요리 팔기(이익 한도 안) → 수확 → 가축(사기·돌보기) → 설비 채우기
//   → 원재료 팔기(요리 재료는 남김) → 섬 채집 → 시설 짓기 → 섬 개간·도구 → 빈 칸 심기.
//   병행(mixed)은 그 뒤 남은 시간(1시간 − 농사·섬 작업 시간) 낚시하고, 끝나고 한 번 더 짓는다.
// - 작물 고르기·가축 사기·요리 고르기·남겨 둘 돈(reserve)은 인수인계 그대로다. 시설은 한 방문에 살 수 있는 만큼 짓는다(실제 게임에 하루 제한이 없다).
// - 섬 채집은 logic.ts `gather` 규칙: 치운 구역 안 자원 칸마다 KST 하루 한 번, 나무는 도끼·돌과 철은 곡괭이 단계만큼, 재료당 999까지.
//   섬 투자 순서: 개간 1 → 개간 2 → 곡괭이 2 → 개간 3 → 개간 4(철광 2개째). 집은 짓지 않는다(농장 시설 조건이 아니다).
// - 낚시 수입은 fishing/econSim.ts 실측 모형(stepIncome × ECON_CALIBRATION, 판매 마릿수 감쇠, 활동 한도 'world')이다.
//   하루 운은 시드 난수로 ×0.75~1.25. 낚시 장비는 BUY_ORDER 순서로, 지금 지을 수 있는(돈만 모자란) 시설값을 남기고 산다.
// - 투자액 = 산 낚시 장비 + 섬(개간·도구, MAT_VALUE 환산) + farmInvest. econRate(투자액)이 농장 이익 한도와 활동 한도 충전량을 정한다.
// - 시작: 신규 0 JWD·재료 0·개간 0, 기존 200,000 JWD·개간 2·나무 20·돌 15·철 4. 둘 다 낚시 장비는 처음(대나무)부터다
//   (기존 유저의 낚시 진도는 정해진 값이 없어 낮은 쪽으로 둔다). 섬 모양은 시드 짝홀(초승달·쌍둥이 만).
// - 광산(광산 설계 2026-12-04-mine-design.md §7, 옵션 mine 기본 true): 동굴(cave)을 해금했고 섬 나무 ≥ REPAIR_WOOD면 갱도 보수
//   (나무 차감, 투자액 REPAIR_WOOD × MAT_VALUE.wood). 방문은 섬 채집 다음·시설 짓기 전, KST 하루 한 번(바위 재생). 시작 층은
//   min(deepest, 곡괭이로 캘 수 있는 가장 깊은 층 − 9) 이하의 가장 깊은 엘리베이터 층(없으면 1층)이고 거기서 최대 10층을
//   층마다 1분(낚시 시간에서 뺀다) 돈다. 그 층 바위를 floorRocks대로 모두 캐고(재료 바위 = rockYield(돌·버팀목·철 1, 수정·금광석 곡괭이 단계만큼), 보석 바위 = 1개를
//   gemWeights 가중 평균 가격으로 바로 팔아 applyAllowance 'world'), 다음 층 곡괭이 조건이 되면 deepest를 늘린다.
//   (계획 문구 "deepest에서 가장 가까운 엘리베이터 층"을 그대로 따르면 곡괭이 2단계에서 deepest 20 뒤로는 20층 하나만 돌게 되어
//   "− 9"로 10층을 채운다.) 섬 계획에 곡괭이 3단계는 더하지 않는다(2단계까지).
// - ironBlocked: 방문 끝에 시설(돈·나무·돌·앞 시설·수확 일수는 되는데 철만 모자람)이나 섬 계획 다음 단계(도구·돈·나무·돌은
//   되는데 철만 모자람)가 하나라도 있으면 그 방문을 센다.
import { ECON_CALIBRATION, allowanceNow, applyAllowance, econRate, rateWithFloor } from '../../economy.ts'
import { BUY_ORDER, applyPurchase, bestSpot, newFishingGear, purchasePrice, stepIncome } from '../econSim.ts'
import { MAT_VALUE } from '../invest.ts'
import { isleNodes } from '../isle.ts'
import { GEMS, LIFT_EVERY, MINE_FLOORS, REPAIR_WOOD, ROCK_MAT, gemWeights, pickNeeded, rockYield, type GemId } from '../mine/data.ts'
import { floorRocks } from '../mine/floors.ts'
import { MAT_CAP, clearCost, toolCost, zoneNeeds, type Cost, type Mats } from '../isleEcon.ts'
import type { IsleLayoutId } from '../data.ts'
import { kstDate } from '../../../shared/kst.ts'
import { buyAnimal, tend } from './animals.ts'
import { build, canBuild, farmInvest } from './build.ts'
import { harvestBed, plantBed, sellItems } from './crops.ts'
import {
  ANIMALS, BED_SIZE, CROPS, FACILITIES, GOODS, MACHINES, QUEUE_SLOTS, RECIPES,
  type AnimalId, type CropId, type FacilityId, type ItemId, type RecipeId,
} from './data.ts'
import { runMachine } from './machines.ts'
import { marginLeft, sellQuote } from './sell.ts'
import { itemMargin, newFarm, type FarmState } from './state.ts'

export type FarmSimOptions = {
  start: 'new' | 'existing'; mode: 'farm' | 'mixed'; weekdays: number[]; seed: number; days: number
  /** 광산 방문(기본 true) */
  mine?: boolean
  /** 마을 금고 바닥(기본 0): 충전량 = rateWithFloor(econRate(투자액), floor) */
  floor?: number
}
export type FarmSimResult = {
  /** 시설마다 처음 지은 날(1일차부터). 못 지었으면 키가 없다 */
  firstBuilt: Partial<Record<FacilityId, number>>
  /** 시설이나 섬 계획 다음 단계가 철만 모자라 미뤄진 방문 수(철 말고 다른 것도 모자라면 세지 않는다) */
  ironBlocked: number
  /** 갱도를 보수한 날(못 했으면 없다) */
  mineOpened?: number
  /** 마지막 날 상태(기록용) */
  end: {
    gold: number; cleared: number; pick: number; mats: Mats; harvestDays: number; fishingBought: number; invest: number
    mineDeepest: number; gemGold: number
  }
}

const DAY_MS = 86_400_000
const MIN_MS = 60_000
const DAY1_21H = Date.parse('2026-12-07T21:00:00+09:00')
const SESSION_MIN = 60
const STEP_H = 0.01

/** 시드 난수(mulberry32) */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const spotMemo = new Map<string, { income: number; fishPerHour: number }>()
function spotOf(g: ReturnType<typeof newFishingGear>) {
  const key = `${g.areas.join(',')}|${g.rodTier}|${g.bagTier}|${g.owned.join(',')}`
  let s = spotMemo.get(key)
  if (!s) {
    const b = bestSpot(g.areas, g.rodTier, g.bagTier, g.owned)
    s = { income: b.income, fishPerHour: b.fishPerHour }
    spotMemo.set(key, s)
  }
  return s
}

/** 인수인계 cropFor(cadence 1): 하루 한 번 방문에 맞춘 칸별 작물 */
function cropFor(farm: FarmState, i: number): CropId {
  if (!farm.built.includes('stove')) return 'pumpkin'
  if (farm.plots.length === 6) return (['pumpkin', 'pumpkin', 'pumpkin', 'pumpkin', 'potato', 'radish'] as const)[i]
  return ([
    'pumpkin', 'pumpkin', 'pumpkin', 'pumpkin', 'pumpkin', 'pumpkin', 'potato', 'radish', 'carrot', 'onion', 'tomato', 'wheat',
    'pumpkin', 'pumpkin', 'pumpkin', 'tomato', 'wheat', 'berry',
  ] as const)[i]
}

const isCrop = (k: string): k is CropId => Object.hasOwn(CROPS, k)
const isGoods = (k: string) => Object.hasOwn(GOODS, k)
const rawValue = (inputs: Partial<Record<string, number>>) =>
  Object.entries(inputs).reduce((a, [id, n]) => a + (n ?? 0) * (isCrop(id) ? CROPS[id].sale : GOODS[id as keyof typeof GOODS].sale), 0)
/** 인수인계 queueRecipes의 품목 가치: 요리는 판매가 − 수수료 − 재료 판매가, 사료는 사료 개수 × 상점 먹이값 − 수수료 − 재료 판매가 */
const recipeGain = (id: RecipeId) => {
  const r = RECIPES[id]
  return (r.feed ? r.qty * ANIMALS[r.feed].feedPrice : r.sale) - r.fee - rawValue(r.inputs)
}
const RECIPE_ORDER = (Object.keys(RECIPES) as RecipeId[]).filter((id) => recipeGain(id) > 0).sort((a, b) => recipeGain(b) - recipeGain(a))
const FOOD_IDS = (Object.keys(RECIPES) as RecipeId[]).filter((id) => !RECIPES[id].feed) as ItemId[]
const goodsFacility = (g: string): FacilityId => Object.values(ANIMALS).find((a) => a.goods === g)!.facility

type Isle = { layout: IsleLayoutId; cleared: number; pick: number; axe: number; mats: Mats; gatheredDay: string }
type IsleStep = { kind: 'clear'; zone: number } | { kind: 'pick'; tier: number }
const ISLE_PLAN: readonly IsleStep[] = [
  { kind: 'clear', zone: 1 }, { kind: 'clear', zone: 2 }, { kind: 'pick', tier: 2 }, { kind: 'clear', zone: 3 }, { kind: 'clear', zone: 4 },
]
const worth = (c: Cost) =>
  c.gold + c.wood * MAT_VALUE.wood + c.stone * MAT_VALUE.stone + c.iron * MAT_VALUE.iron +
  (c.crystal ?? 0) * MAT_VALUE.crystal + (c.goldOre ?? 0) * MAT_VALUE.goldOre
/** 그 층 보석 하나의 기대 판매가(gemWeights 가중 평균) */
function gemValue(floor: number): number {
  const w = gemWeights(floor)
  const ids = Object.keys(w) as GemId[]
  const total = ids.reduce((a, id) => a + w[id]!, 0)
  return total === 0 ? GEMS.amethyst.price : ids.reduce((a, id) => a + w[id]! * GEMS[id].price, 0) / total
}
/** 곡괭이 단계로 캘 수 있는 가장 깊은 층 */
const pickCap = (pick: number) => (pick >= 3 ? 15 : pick === 2 ? 10 : 5)

export function simulateFarm(opts: FarmSimOptions): FarmSimResult {
  const rand = rng(opts.seed)
  const floor = opts.floor ?? 0
  const existing = opts.start === 'existing'
  const mixed = opts.mode === 'mixed'
  let farm = newFarm()
  let gold = existing ? 200_000 : 0
  const isle: Isle = {
    layout: opts.seed % 2 === 0 ? 'crescent' : 'twin',
    cleared: existing ? 2 : 0, pick: 1, axe: 1,
    mats: existing ? { wood: 20, stone: 15, iron: 4, crystal: 0, goldOre: 0 } : { wood: 0, stone: 0, iron: 0, crystal: 0, goldOre: 0 }, gatheredDay: '',
  }
  const nodes = isleNodes(isle.layout)
  let isleInvest = 0
  for (let k = 1; k <= isle.cleared; k++) isleInvest += worth(clearCost(k))
  let islePlanAt = ISLE_PLAN.findIndex((s) => !(s.kind === 'clear' && s.zone <= isle.cleared))
  const gear = newFishingGear()
  let fishInvest = 0
  let nextBuy = 0
  let allowance = 0
  let allowanceAt: number | null = null
  const firstBuilt: Partial<Record<FacilityId, number>> = {}
  const useMine = opts.mine ?? true
  let mineDeepest = 0
  let mineDay = ''
  let mineOpened: number | undefined
  let gemGold = 0
  let ironBlocked = 0

  const invest = () => fishInvest + isleInvest + farmInvest(farm)
  const reserve = () => farm.plots.length * 800 + 1000

  for (let day = 1; day <= opts.days; day++) {
    if (!opts.weekdays.includes((day - 1) % 7)) continue
    const jitter = Math.round((rand() * 2 - 1) * 60) * MIN_MS
    const luck = 0.75 + rand() * 0.5
    let now = DAY1_21H + (day - 1) * DAY_MS + jitter
    let seconds = 0

    const sell = (items: Partial<Record<ItemId, number>>) => {
      if (Object.keys(items).length === 0) return
      const rate = rateWithFloor(econRate(invest()), floor)
      const q = sellQuote(farm, items, now, rate)
      const r = sellItems(farm, items, q.pay, now, rate)
      if ('error' in r) throw new Error(`sell ${r.error}`)
      farm = r.farm
      gold += r.pay
      seconds += 12
    }
    /** 짓기: 표 순서대로 지을 수 있는 시설을 모두(밭 확장은 씨앗값 6칸 몫을 더 남긴다) */
    const buildAll = () => {
      for (let again = true; again;) {
        again = false
        for (const f of FACILITIES) {
          if (!('ok' in canBuild(farm, isle, f.id))) continue
          const extra = f.id === 'field12' || f.id === 'field18' ? BED_SIZE * 800 : 0
          if (gold < f.gold + reserve() + extra) continue
          const r = build(farm, isle, f.id)
          farm = r.farm
          isle.mats = r.isle.mats
          gold -= f.gold
          firstBuilt[f.id] ??= day
          seconds += 22
          again = true
        }
      }
    }
    /** 돈만 모자라 못 짓는 시설 가운데 가장 싼 것의 값(낚시 장비를 살 때 남겨 둔다) */
    const pendingFacilityGold = () => {
      let min = 0
      for (const f of FACILITIES) {
        if (!('ok' in canBuild(farm, isle, f.id))) continue
        const need = f.gold + reserve() + (f.id === 'field12' || f.id === 'field18' ? BED_SIZE * 800 : 0)
        if (min === 0 || need < min) min = need
      }
      return min
    }

    // 1. 설비 꺼내기 → 2. 다 된 요리 팔기(재료 작물 몫이 이익 한도 안인 만큼만, 나머지는 다음 날)
    for (const m of MACHINES) {
      if (!farm.built.includes(m)) continue
      const r = runMachine(farm, m, [], now, gold)
      if ('error' in r) throw new Error(`collect ${r.error}`)
      if (Object.keys(r.got).length) seconds += 12
      farm = r.farm
    }
    {
      const rate = rateWithFloor(econRate(invest()), floor)
      let left = marginLeft(farm, now, rate)
      const items: Partial<Record<ItemId, number>> = {}
      for (const id of FOOD_IDS) {
        const have = farm.stock[id] ?? 0
        if (!have) continue
        const m = itemMargin(id)
        const n = m === 0 ? have : Math.min(have, Math.floor(left / m))
        if (n > 0) {
          items[id] = n
          left -= n * m
        }
      }
      sell(items)
    }
    // 3. 수확
    for (let b = 0; b < farm.plots.length / BED_SIZE; b++) {
      const r = harvestBed(farm, b, now)
      if ('error' in r) continue
      farm = r.farm
      seconds += 4 * Object.values(r.got).reduce((a, n) => a + (n ?? 0), 0)
    }
    // 4. 가축: 남겨 둘 돈을 넘으면 사고, 돌보기(먹이는 사료 먼저, 없으면 800을 남기고 산다)
    for (const kind of Object.keys(ANIMALS) as AnimalId[]) {
      const def = ANIMALS[kind]
      if (!farm.built.includes(def.facility)) continue
      while (farm.animals.filter((a) => a.kind === kind).length < def.limit && gold >= reserve() + def.price + def.feedPrice) {
        const r = buyAnimal(farm, kind, now)
        if ('error' in r) break
        farm = r.farm
        gold -= r.cost
        seconds += 7
      }
      if (!farm.animals.some((a) => a.kind === kind)) continue
      const r = tend(farm, def.facility, now, Math.max(0, gold - 800))
      if ('error' in r) throw new Error(`tend ${r.error}`)
      farm = r.farm
      gold -= r.feedCost
      seconds += 6 * farm.animals.filter((a) => a.kind === kind).length
    }
    // 5. 설비 채우기: 가치 높은 순으로 재료·수수료가 되는 것(사료는 재고 + 대기열 몫이 마리 수 × 2 미만일 때)
    const enabled = (id: RecipeId) => {
      const r = RECIPES[id]
      return farm.built.includes(r.machine) && (!r.feed || farm.built.includes(ANIMALS[r.feed].facility))
    }
    for (const m of MACHINES) {
      if (!farm.built.includes(m)) continue
      const queue = farm.queues[m] ?? []
      const stock: Partial<Record<string, number>> = { ...farm.stock }
      const load: RecipeId[] = []
      let fees = 0
      for (let free = QUEUE_SLOTS - queue.length; free > 0; free--) {
        const pick = RECIPE_ORDER.find((id) => {
          const r = RECIPES[id]
          if (r.machine !== m || !enabled(id) || gold < fees + r.fee + 800) return false
          if (!Object.entries(r.inputs).every(([k, n]) => (stock[k] ?? 0) >= (n ?? 0))) return false
          if (!r.feed) return true
          const queued = [...queue.map((j) => j.recipe), ...load].filter((x) => x === id).length * r.qty
          return (farm.feed[r.feed] ?? 0) + queued < ANIMALS[r.feed].limit * 2
        })
        if (!pick) break
        for (const [k, n] of Object.entries(RECIPES[pick].inputs)) stock[k] = (stock[k] ?? 0) - (n ?? 0)
        fees += RECIPES[pick].fee
        load.push(pick)
      }
      if (load.length === 0) continue
      const r = runMachine(farm, m, load, now, gold)
      if ('error' in r) throw new Error(`load ${r.error}`)
      farm = r.farm
      gold -= r.fees
      seconds += 10 * load.length
    }
    // 6. 원재료 팔기: 돈이 넉넉하면 대기열이 빈 설비의 요리 재료를 한 판 몫 남긴다
    {
      const keep: Partial<Record<string, number>> = {}
      if (gold >= reserve()) {
        for (const id of Object.keys(RECIPES) as RecipeId[]) {
          const r = RECIPES[id]
          if (!enabled(id) || (farm.queues[r.machine]?.length ?? 0) >= QUEUE_SLOTS) continue
          const missing = Object.keys(r.inputs).some((k) => (isCrop(k) ? CROPS[k].plots > farm.plots.length : !farm.built.includes(goodsFacility(k))))
          if (missing) continue
          for (const [k, n] of Object.entries(r.inputs)) keep[k] = Math.max(keep[k] ?? 0, n ?? 0)
        }
      }
      const items: Partial<Record<ItemId, number>> = {}
      for (const [id, n] of Object.entries(farm.stock)) {
        if (!(isCrop(id) || isGoods(id))) continue
        const surplus = (n ?? 0) - (keep[id] ?? 0)
        if (surplus > 0) items[id as ItemId] = surplus
      }
      sell(items)
    }
    // 7. 섬 채집(logic.ts gather 규칙)
    const today = kstDate(now)
    if (isle.gatheredDay !== today) {
      isle.gatheredDay = today
      const open = nodes.filter((n) => n.zone <= isle.cleared)
      for (const n of open) {
        const res = n.kind === 'tree' ? 'wood' : n.kind === 'rock' ? 'stone' : 'iron'
        const got = n.kind === 'tree' ? isle.axe : isle.pick
        if (isle.mats[res] + got <= MAT_CAP) isle.mats[res] += got
      }
      seconds += 40 + open.length * 6
    }
    // 7b. 광산: 보수(동굴 해금·나무 REPAIR_WOOD) → 하루 한 번 최대 10층
    if (useMine && mineDeepest === 0 && gear.areas.includes('cave') && isle.mats.wood >= REPAIR_WOOD) {
      isle.mats = { ...isle.mats, wood: isle.mats.wood - REPAIR_WOOD }
      isleInvest += REPAIR_WOOD * MAT_VALUE.wood
      mineDeepest = 1
      mineOpened = day
      seconds += 15
    }
    if (mineDeepest > 0 && mineDay !== today) {
      mineDay = today
      allowance = allowanceNow(allowance, allowanceAt, now, invest(), floor)
      allowanceAt = now
      const reach = Math.max(1, Math.min(mineDeepest, pickCap(isle.pick) - 9))
      let f = Math.max(1, Math.floor(reach / LIFT_EVERY) * LIFT_EVERY)
      for (let visited = 0; visited < 10 && f <= MINE_FLOORS && pickNeeded(f) <= isle.pick; visited++, f++) {
        for (const r of floorRocks(f)) {
          if (r.kind === 'gem') {
            const g = applyAllowance(Math.round(gemValue(f)), allowance, 'world')
            gold += g.got
            gemGold += g.got
            allowance = g.allowance
          } else {
            const mat = ROCK_MAT[r.kind]
            isle.mats = { ...isle.mats, [mat]: Math.min(MAT_CAP, isle.mats[mat] + rockYield(r.kind, isle.pick)) }
          }
        }
        seconds += 60
        if (f + 1 <= MINE_FLOORS && pickNeeded(f + 1) <= isle.pick) mineDeepest = Math.max(mineDeepest, f + 1)
      }
    }
    // 8. 짓기 → 9. 섬 개간·도구(계획 순서, 남겨 둘 돈을 넘을 때)
    buildAll()
    if (islePlanAt >= 0 && islePlanAt < ISLE_PLAN.length) {
      const step = ISLE_PLAN[islePlanAt]
      const cost = step.kind === 'clear' ? clearCost(step.zone) : toolCost(step.tier)!
      const need = step.kind === 'clear' ? zoneNeeds(step.zone) : null
      const toolsOk = !need || (isle.axe >= need.axe && isle.pick >= need.pick && need.shovel <= 1)
      const m = isle.mats
      if (toolsOk && gold >= cost.gold + reserve() && m.wood >= cost.wood && m.stone >= cost.stone && m.iron >= cost.iron) {
        isle.mats = { ...m, wood: m.wood - cost.wood, stone: m.stone - cost.stone, iron: m.iron - cost.iron }
        gold -= cost.gold
        isleInvest += worth(cost)
        if (step.kind === 'clear') isle.cleared = step.zone
        else isle.pick = step.tier
        islePlanAt++
        seconds += 15
      }
    }
    // 10. 빈 칸 심기(씨앗 재고 먼저, 모자라면 산다. 원하는 작물 씨앗값이 없으면 무로, 그것도 없으면 비워 둔다)
    for (let b = 0; b < farm.plots.length / BED_SIZE; b++) {
      const groups = new Map<CropId, number[]>()
      let budget = gold
      const seeds: Partial<Record<CropId, number>> = { ...farm.seeds }
      for (let p = 0; p < BED_SIZE; p++) {
        const i = b * BED_SIZE + p
        if (farm.plots[i] !== null) continue
        let crop = cropFor(farm, i)
        if (!(seeds[crop] ?? 0) && budget < CROPS[crop].seed) crop = 'radish'
        if (seeds[crop] ?? 0) seeds[crop] = seeds[crop]! - 1
        else if (budget >= CROPS[crop].seed) budget -= CROPS[crop].seed
        else continue
        groups.set(crop, [...(groups.get(crop) ?? []), p])
      }
      for (const [crop, plots] of groups) {
        const r = plantBed(farm, b, crop, plots, now)
        if ('error' in r) throw new Error(`plant ${r.error}`)
        if (r.seedCost > gold) throw new Error('plant gold')
        farm = r.farm
        gold -= r.seedCost
        seconds += 4 * plots.length
      }
    }
    seconds += 40

    // 11. 낚시(병행): 남은 시간, 지금 지을 수 있는 시설값을 남기고 장비를 산다. 끝나면 한 번 더 짓는다
    if (mixed) {
      allowance = allowanceNow(allowance, allowanceAt, now, invest(), floor)
      allowanceAt = now
      const steps = Math.max(0, Math.round((SESSION_MIN - seconds / 60) / 60 / STEP_H))
      let soldToday = 0
      let spot = spotOf(gear)
      for (let s = 0; s < steps; s++) {
        const { got, fish } = stepIncome(spot, STEP_H, soldToday, ECON_CALIBRATION * luck)
        soldToday += fish
        const r = applyAllowance(got, allowance, 'world')
        gold += r.got
        allowance = r.allowance
        while (nextBuy < BUY_ORDER.length) {
          const p = BUY_ORDER[nextBuy]
          const cost = purchasePrice(p)
          if (gold - cost < pendingFacilityGold()) break
          gold -= cost
          fishInvest += cost
          applyPurchase(gear, p)
          nextBuy++
          spot = spotOf(gear)
        }
      }
      now += SESSION_MIN * MIN_MS
      buildAll()
    }
    if (gold < 0) throw new Error('gold < 0')
    // 철만 모자라 미뤄진 방문 세기
    {
      const m = isle.mats
      const facilityIron = FACILITIES.some((f) => {
        if (farm.built.includes(f.id) || !f.needs.every((n) => farm.built.includes(n)) || farm.harvestDays < f.harvestDays) return false
        return m.iron < f.iron && m.wood >= f.wood && m.stone >= f.stone && gold >= f.gold + reserve()
      })
      let isleIron = false
      if (islePlanAt >= 0 && islePlanAt < ISLE_PLAN.length) {
        const step = ISLE_PLAN[islePlanAt]
        const cost = step.kind === 'clear' ? clearCost(step.zone) : toolCost(step.tier)!
        const need = step.kind === 'clear' ? zoneNeeds(step.zone) : null
        const toolsOk = !need || (isle.axe >= need.axe && isle.pick >= need.pick && need.shovel <= 1)
        isleIron = toolsOk && m.iron < cost.iron && m.wood >= cost.wood && m.stone >= cost.stone && gold >= cost.gold + reserve()
      }
      if (facilityIron || isleIron) ironBlocked++
    }
  }

  return {
    firstBuilt,
    ironBlocked,
    mineOpened,
    end: {
      gold, cleared: isle.cleared, pick: isle.pick, mats: { ...isle.mats }, harvestDays: farm.harvestDays, fishingBought: nextBuy, invest: invest(),
      mineDeepest, gemGold,
    },
  }
}
