// 낚시 추첨·가격. 순수 함수만, 외부 의존 없음.
import type { WorldLogic, WorldRecord } from '../types.ts'
import { conditionsAt, isNight, seasonOfWeek, weatherIs, WEATHERS, type Conditions, type Season } from './clock.ts'
import {
  AREAS, areaHasSpecies, areaMinRod, BAGS, bagSize, BUFF_FX, BUFFS, CHALLENGES, DEFAULT_AREAS, FRIDGES, fridgeSize, type FridgeTier, ISLE_LAYOUTS, type IsleLayoutId, HOOK_GRACE_MS, HOOK_WINDOW_MS, isBuffId,
  LEGEND_CHANCE, MAX_FIGHT_MS, MIN_FIGHT_MS, MYTHIC_CHANCE, PERFECT_MAX_MS, PIER_POWER_BONUS, RODS, SELL_DECAY, SPECIES, speciesAvailable, spotOpen, TACKLE_FX, tackleSlots, TACKLES,
  TIDE_GRACE_MIN, UNLOCKS, WEATHER_FX,
  type AreaId, type BagTier, type BuffId, type Challenge, type Rod, type RodTier, type Species, type TackleId, SHOES, type ShoeTier } from './data.ts'
import { teleportFee, teleporterWorld } from './teleport.ts'
import { isFaceCode } from './portrait.ts'
import { DEFAULT_OUTFIT, isShopItem, isWearSlot, newlyEarned, ownsWear, WEAR, WEAR_SLOTS, wearItem, wearKey, type Outfit } from './wardrobe.ts'
import { HOUSE_MOVE_COST, canDecorate, canMoveTo, type TilePos } from './isle.ts'
import { CHOP_TREES, chopTree } from './chop.ts'
import { ownedFacilities } from './facility.ts'
import { applyStats, migrateStats, newStats, type Stats } from './stats.ts'
import { econInvest } from './invest.ts'
import { econRate } from '../economy.ts'
import { migrateFarm, newFarm, type FarmState } from './farm/state.ts'
import { migrateMine, type MineState } from './mine/state.ts'
import type { GemId } from './mine/data.ts'
import { ENERGY_UNSET_AT, bomb, craftBomb, down, enter, hit, leave, mineView, repair, sellGems, settleEnergy, type MineView } from './mine/actions.ts'
import { buySeeds, harvestBed, plantBed, sellItems } from './farm/crops.ts'
import { build as buildFacility, canBuild, facilityOf } from './farm/build.ts'
import { buyAnimal, tend } from './farm/animals.ts'
import { runMachine } from './farm/machines.ts'
import { FACILITIES, type AnimalId, type CropId, type FacilityId, type ItemId, type RecipeId } from './farm/data.ts'
import { goalEvents } from './goalEvents.ts'
import { ensureDaily, migrateAreaMats, migrateDaily, newDaily, progressDaily, rerollDaily, type Daily, type Reward } from './daily.ts'
import { achvScore, grantAchievements, hasTitle, migrateAchv, newAchv, titleText, type Achv } from './achievements.ts'
import { LAMP_NEED, patronTitleOk, isPatronTitle } from './patron.ts'
import { DECOS, DECO_MAX, DECO_ROTATES, decoAt, decoSpan, isDecoId, type DecoId, type DecoPlaced } from './deco.ts'
import { HOUSE_MAX, ISLE_ZONES, MAT_CAP, MAT_KEYS, TOOL_IDS, TOOL_MAX, clearCost, hasMats, houseCost, houseNeedsCleared, minusMats, newMats, toolCost, zoneNeeds, type Mats, type ToolId } from './isleEcon.ts'
import { FURNITURE, FURN_ROTATES, ROOM_MAX, canPlace, furnAt, furnSpan, isFurnId, type FurnId, type Placed } from './home.ts'
import { spanAnchors, type Rot } from './span.ts'
import { SEASON_DEX, isSeasonTitle, migrateSeasonDex, newSeasonDex, progressSeasonDex, seasonDecoOk, seasonTitleOk, type SeasonDex } from './seasonDex.ts'
/** 가구 종류마다 보관함 최대 개수 */
const FURN_CAP = 99
import {
  ATTRACTOR_RARE, BAIT_KINDS, BAIT_RECIPES, AUTO_MEAL_MAX, LICENSE_PRICE, MAX_BAIT_BATCH, RECATCH_SALE_PCT, baitMatches, featureOn, isOrdinary, newEcon, researchChance, researchEligibility, farmOn, mineOn,
  type BaitKind, type Econ,
} from './research.ts'
import {
  ACTIVE_CAP_MS, CALM_ALT, DONATE_NEED, EXPANSIONS, GOLD_BUDGET, GOLD_PCT, MAT_MAX, POTION_IDS, POTION_MAX_MS, POTION_MS, POTIONS, SHINY_CHANCE, SPECIAL_IDS,
  ADV_CALM_ALT, ADV_DOSE_MS, ADV_DOSES, ADV_GOLD_BUDGET, ADV_POTIONS, STOCK_MAX, THEMES, luckRare, potionCap, projectById, stageC, type ThemeId,
  drainPotions, exhibitFee, expansionMats, extractYield, hasMats as hasAreaMats, minusMats as minusAreaMats, newGallery, potionOn, publicGallery, stageB, type Gallery, type PotionId,
} from './gallery.ts'

export type Catch = { species: string; sizeCm: number; biteDelayMs: number }
export type CastCtx = {
  rodTier: RodTier
  power: number
  sizeBonus: number
  area: AreaId
  spot: string
  cond: Conditions
  /** 이미 잡은 전설 어종 id. 다시 나오지 않는다 */
  legends: readonly string[]
  /** 장착한 찌. 서버 추첨에 쓰이는 건 spinner·curious */
  equipped: readonly TackleId[]
  /** 신화 버프. 서버 추첨에 쓰이는 건 imugi-scale(입질). 없으면 빈 목록 */
  buffs?: readonly BuffId[]
  /** 집어 미끼(P1): 일반 rare 가중치에 더 곱하는 배율. 없으면 1 */
  rareMult?: number
  /** 연구 낚시(P1): 대상과 이번 투척의 대상 입질 확률. 있으면 다른 전설·신화 최초 발견 후보는 없다 */
  research?: { target: string; chance: number }
}

type NormalRarity = keyof Rod['weights']
const RARITIES: NormalRarity[] = ['common', 'uncommon', 'rare']

function speciesById(id: string): Species {
  const s = SPECIES.find((x) => x.id === id)
  if (!s) throw new Error(`unknown species: ${id}`)
  return s
}

// 뽑힌 등급에 후보가 없을 때: 아래 등급으로 차례로(common까지), 그래도 없으면 위 등급으로. 전부 비면 [].
export function pickPool(byRarity: Record<NormalRarity, Species[]>, rarity: NormalRarity): Species[] {
  const i = RARITIES.indexOf(rarity)
  const order = [...RARITIES.slice(0, i + 1).reverse(), ...RARITIES.slice(i + 1)]
  for (const r of order) if (byRarity[r].length > 0) return byRarity[r]
  return []
}

// rng 호출 순서 고정, 항상 5번: 전설·신화 판정(r0) → 등급(r1) → 등급 안 어종(r2) → 크기(r3) → 입질(r4).
// 전설·신화가 뽑혀도 r1·r2는 쓰지 않고 소비한다.
// 신화는 r0를 전설과 함께 쓴다: 후보 = 자격 있는 전설 ?? 자격 있는 신화(needs를 모두 잡음). 신화의 needs에 그 자리
// 전설이 모두 들어 있어(data.test) 둘이 동시에 후보일 수 없으므로, 신화가 없는 기존 판의 결과는 그대로다.
export function rollCatch(rng: () => number, c: CastCtx): Catch {
  const rod = RODS.find((r) => r.tier === c.rodTier)
  if (!rod) throw new Error(`unknown rod tier: ${c.rodTier}`)
  const available = SPECIES.filter((s) => speciesAvailable(s, c.area, c.spot, c.cond, c.rodTier))

  const spinner = c.equipped.includes('spinner')
  const curious = c.equipped.includes('curious')
  const r0 = rng()
  const r1 = rng()
  const r2 = rng()
  const special = c.research ? speciesById(c.research.target) : specialCandidate(available, c)
  const chance = !special
    ? 0
    : c.research
      ? c.research.chance
      : special.rarity === 'mythic'
      ? MYTHIC_CHANCE * (curious ? TACKLE_FX.curiousMythic : 1) * (special.legend?.chance ?? 1)
      : LEGEND_CHANCE * (curious ? TACKLE_FX.curiousLegend : 1) * (special.legend?.chance ?? 1) * (c.cond.weather === 'thunder' ? WEATHER_FX.thunderLegend : 1)

  let species: Species
  if (special && r0 < chance) {
    species = special
  } else {
    const weight = (r: NormalRarity) => rod.weights[r] * (r === 'rare' ? (curious ? TACKLE_FX.curiousRare : 1) * (c.rareMult ?? 1) : 1)
    const total = RARITIES.reduce((sum, r) => sum + weight(r), 0)
    let pick = r1 * total
    let rarity: NormalRarity = RARITIES[RARITIES.length - 1]
    for (const r of RARITIES) {
      if (pick < weight(r)) {
        rarity = r
        break
      }
      pick -= weight(r)
    }
    const byRarity: Record<NormalRarity, Species[]> = { common: [], uncommon: [], rare: [] }
    // 전설·신화(legend 필드)는 일반 등급 추첨에 넣지 않는다
    for (const s of available) if (!s.legend && s.rarity !== 'legend' && s.rarity !== 'mythic') byRarity[s.rarity].push(s)
    const pool = pickPool(byRarity, rarity)
    if (pool.length === 0) throw new Error(`no species for ${c.area}/${c.spot} at rod ${c.rodTier}`)
    species = pickBoosted(pool, r2)
  }

  const p = rng() ** (1.5 - Math.min(1.25, c.power + c.sizeBonus))
  const sizeCm = Math.round(species.minCm + p * (species.maxCm - species.minCm))
  const imugi = c.buffs?.includes('imugi-scale') ?? false
  const cloudy = c.cond.weather === 'cloudy' ? WEATHER_FX.cloudyBite : 1
  const biteDelayMs = Math.round((1500 + rng() * 4500) * rod.biteScale * (spinner ? TACKLE_FX.spinnerBite : 1) * (imugi ? BUFF_FX.imugiBite : 1) * cloudy)
  return { species: species.id, sizeCm, biteDelayMs }
}

/** 등급 안 추첨: 가중치 boost(없으면 1). 모두 1이면 pool[⌊r × 길이⌋]와 같다 */
export function pickBoosted(pool: readonly Species[], r: number): Species {
  const total = pool.reduce((a, s) => a + (s.boost ?? 1), 0)
  let pick = r * total
  for (const s of pool) {
    const w = s.boost ?? 1
    if (pick < w) return s
    pick -= w
  }
  return pool[pool.length - 1]
}

/** 이 판의 전설·신화 후보 하나: 자격 있는 전설(힘·안 잡음), 없으면 자격 있는 신화(힘·안 잡음·needs 모두 잡음) */
function specialCandidate(available: readonly Species[], c: CastCtx): Species | undefined {
  const eligible = (s: Species) => !!s.legend && c.power >= s.legend.power && !c.legends.includes(s.id)
  return (
    available.find((s) => s.rarity === 'legend' && eligible(s)) ??
    available.find((s) => s.rarity === 'mythic' && eligible(s) && (s.legend!.needs ?? []).every((id) => c.legends.includes(id)))
  )
}

export function sizePercentile(speciesId: string, sizeCm: number): number {
  const s = speciesById(speciesId)
  const p = (sizeCm - s.minCm) / (s.maxCm - s.minCm)
  return Math.min(1, Math.max(0, p))
}

/** 실제로 팔리는 값: 용왕의 여의주(dragon-pearl)면 물고기마다 ×1.08 반올림. 화면 예상가도 이 함수를 쓴다 */
export function sellPrice(f: { species: string; sizeCm: number; perfect: boolean }, buffs: readonly BuffId[] = []): number {
  const p = price(f.species, f.sizeCm, f.perfect)
  return buffs.includes('dragon-pearl') ? Math.round((p * BUFF_FX.pearlSell) / 100) : p
}

/** 개체 판매가(P1): 연구로 다시 잡은 전설·신화(origin recatch)는 round(판매가 × 50%). 판매·버리기 요금·화면 예상가가 쓴다 */
export function fishSellPrice(f: { species: string; sizeCm: number; perfect: boolean; origin?: FishOrigin; bonus?: number }, buffs: readonly BuffId[] = []): number {
  const p = sellPrice(f, buffs)
  return (f.origin === 'recatch' ? Math.round((p * RECATCH_SALE_PCT) / 100) : p) + (f.bonus ?? 0)
}

export function price(speciesId: string, sizeCm: number, perfect: boolean): number {
  const s = speciesById(speciesId)
  // 0.7 + 0.6p, 1.25를 정수(70 + 60p, 125/100)로 곱해 부동소수 오차로 .5 경계가 어긋나지 않게 한다.
  const scaled = s.basePrice * (70 + 60 * sizePercentile(speciesId, sizeCm)) * (perfect ? 125 : 100)
  return Math.round(scaled / 10000)
}

// ---------------------------------------------------------------- 도전과제
/** 과제 하나의 진행. seen은 distinct 과제가 센 어종 id. done은 한 번 true가 되면 되돌아가지 않는다 */
export type ChallengeProgress = { progress: number; seen?: string[]; done: boolean }
/** 잡은 물고기 하나와 던질 때의 지역·자리·조건 */
export type CatchFacts = { area: AreaId; spot: string; cond: Conditions; species: string; sizeCm: number; perfect: boolean }

/** 이 잡이가 과제 조건을 모두 만족하는가 (distinct의 "새 어종" 여부는 보지 않는다) */
export function challengeMatches(ch: Challenge, c: CatchFacts): boolean {
  const f = ch.filter
  if (ch.area !== c.area) return false
  if (f.spot !== undefined && f.spot !== c.spot) return false
  if (f.perfect && !c.perfect) return false
  if (f.weather !== undefined && !weatherIs(c.cond.weather, f.weather)) return false
  if (f.night && !isNight(c.cond.gameMinute)) return false
  if (f.minSizePct !== undefined && sizePercentile(c.species, c.sizeCm) < f.minSizePct) return false
  return true
}

/** 잡이 하나로 과제 진행을 센다. 깬 과제는 건드리지 않는다. completed는 이번에 깬 과제 id(CHALLENGES 순서) */
export function progressChallenges(
  prev: Readonly<Record<string, ChallengeProgress>>,
  c: CatchFacts,
): { challenges: Record<string, ChallengeProgress>; completed: string[] } {
  const challenges: Record<string, ChallengeProgress> = { ...prev }
  const completed: string[] = []
  for (const ch of CHALLENGES) {
    const old = prev[ch.id]
    if (old?.done || !challengeMatches(ch, c)) continue
    let next: ChallengeProgress
    if (ch.filter.distinct) {
      const seen = old?.seen ?? []
      if (seen.includes(c.species)) continue
      const more = [...seen, c.species]
      next = { progress: more.length, seen: more, done: false }
    } else {
      next = { progress: (old?.progress ?? 0) + 1, done: false }
    }
    if (next.progress >= ch.count) {
      next.done = true
      completed.push(ch.id)
    }
    challenges[ch.id] = next
  }
  return { challenges, completed }
}

/**
 * 그 지역 순간이동기가 켜져 있는가: 지역이 열려 있고 그 지역 과제를 깼다.
 * 과제가 없는 지역(마을회관)은 이동기가 있으면 열려 있는 것만으로 켜진다(v18).
 */
export function teleporterOpen(state: Pick<State, 'areas' | 'challenges'>, area: AreaId): boolean {
  if (!state.areas.includes(area)) return false
  const ch = CHALLENGES.find((c) => c.area === area)
  if (!ch) return teleporterWorld(area) !== null
  return state.challenges[ch.id]?.done === true
}

// ---------------------------------------------------------------- WorldLogic
/**
 * 물고기 출처(v26, 경제 설계 2026-11-27-fishing-economy-design.md §4.2). 판매가·전시 자격을 가른다.
 * legacy: v25 이하 세이브에 있던 개체, first: 최초로 잡은 전설·신화, normal: 그 밖의 새 개체, recatch: 연구로 다시 잡은 전설·신화(P1)
 */
export type FishOrigin = 'legacy' | 'first' | 'normal' | 'recatch'
export const FISH_ORIGINS: readonly FishOrigin[] = ['legacy', 'first', 'normal', 'recatch']
/**
 * id: 세이브 안에서 유일한 양의 정수(v26). 화면이 행동에 함께 보내 스테일 화면이 다른 개체를 건드리지 않게 한다.
 * locked: 가방에서 잠근 물고기. "전부 팔기"에서 빠진다. 잠기지 않았으면 필드가 없다.
 */
export type Fish = {
  id: number
  origin: FishOrigin
  species: string
  sizeCm: number
  perfect: boolean
  locked?: true
  /** 색이 다른 전설·신화 개체. 판매가·기증 자격에는 영향이 없다. */
  shiny?: true
  /** 금전 포션이 잡을 때 붙인 판매 보너스(G, v27). 감쇠 전에 더한다 */
  bonus?: number
}
export type Pending = {
  species: string
  sizeCm: number
  biteDelayMs: number
  startedAt: number
  /** 챈 시각. null이면 아직 입질에 반응하지 않아 어종·크기를 브라우저에 보내지 않는다 */
  hookedAt: number | null
  /** 던질 때의 지역·자리·조건·힘. 브라우저에 보내지 않는다 */
  area: AreaId
  spot: string
  cond: Conditions
  power: number
  /** 이 투척에 쓴 미끼(P1, v27). 없으면 맨 낚시 */
  bait?: BaitKind
  /** 연구 낚시 대상 어종(전설·신화 미끼일 때) */
  target?: string
}
export type PendingView = {
  biteDelayMs: number
  startedAt: number
  hooked: boolean
  species: string | null
  sizeCm: number | null
}
// 골드는 세이브에 없다(logic.version 14, 지갑 설계 §6): 플랫폼 지갑이 원본이고 ctx.gold로 읽고 apply의 gold로 증감한다.
export type State = {
  /** 판매로 번 골드 누계(기록 total_earned). 사이트 하루 상한으로 줄기 전 금액이다 */
  totalEarned: number
  rodTier: RodTier
  bagTier: BagTier
  /** 신발 단계(v20). 걷기 속도는 화면이 shoeSpeed로 곱한다 */
  shoesTier: ShoeTier
  areas: AreaId[]
  bag: Fish[]
  /** count는 전체 포획 수, shinyCount는 그중 색이 다른 개체 수 */
  dex: Record<string, { count: number; maxCm: number; shinyCount?: number }>
  /** 이미 잡은 전설·신화 어종 id (세이브당 한 마리) */
  legends: string[]
  /** 산 찌(영구). 장착은 equipped */
  tackles: TackleId[]
  /** 장착한 찌. 칸 수(tackleSlots) 이하, 산 것만, 중복 없음 */
  equipped: TackleId[]
  /** 도전과제 진행(과제 id → 진행). 배포 뒤부터 센다 */
  challenges: Record<string, ChallengeProgress>
  /** 가진 옷 `부위:id`(영구, 중복 없음): 산 옷 + 조건을 채워 얻은 업적 옷. 무료 기본은 넣지 않는다 (logic.version 10) */
  wardrobe: string[]
  /** 입은 옷. 부위마다 가진 품목 */
  outfit: Outfit
  /** 3D 얼굴 편집기 코드. 없는 세이브는 기본 얼굴을 쓴다. */
  faceCode?: string
  /** 신화 버프(영구, 늘 켜짐). BUFFS 순서, 중복 없음. 신화를 잡는 resolve에서 더한다 */
  buffs: BuffId[]
  /** 오늘(KST) 판 마릿수(판매 마릿수 감쇠, v15). day가 오늘이 아니면 0으로 본다 */
  sold: Sold
  /** 마을회관 냉장고(보관만, fridgeSize(fridgeTier)칸, v18). 잠금 표시는 그대로 둔다 */
  fridge: Fish[]
  /** 냉장고 단계(v48, buyFridge). 없으면 1단계(15칸). 기본 단계는 저장하지 않는다 */
  fridgeTier?: FridgeTier
  /** 내 섬(v22): 고른 섬 모양. 처음 배를 타기 전엔 null */
  isle: IsleState | null
  pending: Pending | null
  /** 다음 물고기 id(v26). 가방·냉장고의 어떤 id보다 크다 */
  nextFishId: number
  /** 경제 P1(v27): 어분·미끼·연구 해금·대상별 연구 보장 카운터 */
  econ: Econ
  /** 경제 P2(v27): 기증·전시·지역 재료·포션·전시관 확장 */
  gallery: Gallery
  /** 통계(v31, 데일리 과제·업적 설계 2026-11-28): 사건으로만 갱신 */
  stats: Stats
  /** 오늘의 데일리 과제(v31) */
  daily: Daily
  /** 업적 단계·고른 칭호(v31) */
  achv: Achv
  /** 개인 농장(v33). 처음 농장에 가기(farmStart) 전엔 null */
  farm: FarmState | null
  /** 광산(v37). 갱도를 보수(mineRepair)하기 전엔 null */
  mine: MineState | null
  /** 계절 도감(v54): 이번 계절 주에 낚은 제철 어종과 계절마다 완성한 횟수 */
  seasonDex: SeasonDex
}
/** 버리는 곳(v18): 가방(어디서나, 50%)·마을회관 쓰레기통(5%) */
export type DiscardAt = 'bag' | 'trash'
export type Action =
  | { type: 'cast'; area: string; power: number; spot?: string; bait?: BaitKind; target?: string }
  // 경제 P1(v27, 기능 플래그): 일반 물고기 → 어분, 미끼 만들기(price는 화면이 본 골드), 연구 해금
  | { type: 'grind'; items: { index: number; id?: number }[] }
  | { type: 'makeBait'; kind: BaitKind; price: number; count?: number }
  | { type: 'setAutoMeal'; price: number | null }
  | { type: 'buyLicense'; price: number }
  // 경제 P2(v27, 플래그 exhibit·alchemy): 재포획 기증, 영구 전시, 지역 재료 추출, 포션 만들어 마시기, 전시관 확장
  | { type: 'donate'; index: number; id?: number }
  | { type: 'exhibit'; species: string; price: number }
  | { type: 'setExhibitShiny'; species: string; shiny: boolean }
  | { type: 'extract'; items: { index: number; id?: number }[] }
  | { type: 'brew'; potion: PotionId; price: number; alt?: boolean; adv?: boolean }
  // 경제 P3(C단계 제작법으로 만든 병 마시기)·P4(완료 후 목표 사기, 테마 적용)
  | { type: 'drink'; potion: PotionId }
  // 데일리·업적(v31)
  | { type: 'dailyOpen' }
  | { type: 'dailyReroll'; index: number }
  | { type: 'setTitle'; id: string | null }
  | { type: 'buyProject'; id: string; price: number }
  | { type: 'setTheme'; theme: ThemeId | null }
  | { type: 'expand'; stage: number; price: number }
  | { type: 'hook' }
  | { type: 'resolve'; success: boolean; perfect: boolean }
  | { type: 'sell' }
  | { type: 'lock'; index: number; id?: number; locked: boolean }
  // fee: 화면이 본 환경부담금(v16). 서버 값과 다르면 price_changed. species·sizeCm이 그 칸과 다르면 bag_changed
  | { type: 'discard'; index: number; id?: number; fee: number; species: string; sizeCm: number; at?: DiscardAt }
  // 여러 마리 한 번에(v21): fee는 합계. 하나라도 틀리면 아무것도 버리지 않는다
  | { type: 'discardMany'; items: { index: number; id?: number; species: string; sizeCm: number }[]; fee: number; at?: DiscardAt }
  // 마을회관 냉장고(v18): species·sizeCm이 그 칸과 다르면 bag_changed / fridge_changed
  | { type: 'store'; index: number; id?: number; species: string; sizeCm: number }
  | { type: 'takeOut'; index: number; id?: number; species: string; sizeCm: number }
  // price: 화면이 본 가격(v15). 서버 가격과 다르면 price_changed — 배포 사이 옛 화면이 옛 가격을 보고 사지 않게
  | { type: 'buyRod'; tier: number; price: number }
  | { type: 'buyBag'; tier: number; price: number }
  | { type: 'buyFridge'; tier: number; price: number }
  | { type: 'buyShoes'; tier: number; price: number }
  | { type: 'buyTackle'; id: string }
  | { type: 'equip'; ids: string[] }
  | { type: 'unlockArea'; area: string; price: number }
  | { type: 'teleport'; from: string; to: string }
  | { type: 'buyWear'; slot: string; id: string }
  | { type: 'wear'; slot: string; id: string }
  | { type: 'setFace'; code: string }
  // 내 섬(v22): 섬 모양 고르기(한 번만, 무료)
  | { type: 'isleChoose'; layout: string }
  // 내 섬 B(v23): 도구 올리기, 다음 구역 개간. 숲 벌목(v41, 하루 한 번 나무마다; v40까지의 섬 자원 칸 gather는 없앴다)
  | { type: 'chop'; id: string; log: number[] }
  | { type: 'craft'; tool: string; tier: number; price: number }
  | { type: 'clear'; zone: number; price: number }
  // 내 섬 C(v24): 집 짓기, 가구 만들기·놓기·치우기
  | { type: 'build'; level: number; price: number }
  | { type: 'makeFurn'; id: string; price: number }
  | { type: 'place'; id: string; tx: number; ty: number; rot?: 1 }
  | { type: 'pickUp'; tx: number; ty: number }
  // 내 섬 D(v25): 바깥 꾸미기 만들기·놓기·치우기
  | { type: 'makeDeco'; id: string; price: number }
  | { type: 'decorate'; id: string; tx: number; ty: number; rot?: 1 }
  | { type: 'undecorate'; tx: number; ty: number }
  | { type: 'moveDeco'; fx: number; fy: number; tx: number; ty: number; rot?: 1 }
  | { type: 'moveFurn'; fx: number; fy: number; tx: number; ty: number; rot?: 1 }
  | { type: 'moveHouse'; tx: number; ty: number; price: number }
  | { type: 'moveBench'; tx: number; ty: number }
  // 개인 농장(v33, 기능 플래그 farm): 시작·이랑 심기·거두기·출하(seen은 화면이 본 금액)·씨앗 사기
  | { type: 'farmStart' }
  | { type: 'farmPlant'; bed: number; crop: CropId; plots?: number[] }
  | { type: 'farmHarvest'; bed: number }
  | { type: 'farmSell'; items: Partial<Record<ItemId, number>>; seen: number }
  | { type: 'farmBuySeeds'; crop: CropId; n: number }
  // 농장 시설 짓기(v34): seen은 화면이 본 시설 JWD
  | { type: 'farmBuild'; id: FacilityId; seen: number }
  // 농장 가축(v35): 사기(seen은 화면이 본 값)·돌보기(거두기 + 먹이 주기)
  | { type: 'farmBuyAnimal'; kind: AnimalId; seen: number }
  | { type: 'farmTend'; facility: FacilityId }
  // 농장 가공 설비(v36): 끝난 작업 꺼내기 + load(레시피 순서)를 빈 칸에 넣기. 수수료는 지갑에서 gold 음수
  | { type: 'farmMachine'; facility: FacilityId; load?: RecipeId[] }
  // 폐광(v37, 기능 플래그 mine. v42 탐험): 갱도 보수·층 고르기·곡괭이질·폭탄·내려가기·나가기·폭탄 만들기·보석 팔기(seen은 화면이 본 합계).
  // at은 화면이 서 있는 칸(서버는 그 층의 빈 바닥 칸인지와 대상이 옆 칸인지만 본다)
  | { type: 'mineRepair' }
  | { type: 'mineEnter'; floor: number }
  | { type: 'mineHit'; tx: number; ty: number; at: { tx: number; ty: number } }
  | { type: 'mineBomb'; tx: number; ty: number; at: { tx: number; ty: number } }
  | { type: 'mineDown'; at: { tx: number; ty: number } }
  | { type: 'mineLeave' }
  | { type: 'mineCraftBomb'; n: number }
  | { type: 'mineSellGems'; items: Partial<Record<GemId, number>>; seen: number }
// pending의 어종·크기는 `hook` 뒤에만 내보낸다. 다시 던져 어종을 고르는 것을 막는다.
// buffs는 v11 서버부터 나간다: 옛 서버 응답에는 없으니 화면은 없으면 빈 목록으로 본다.
// gold는 지갑 잔액(ctx.gold). v13까지는 세이브의 골드였고 화면은 그대로 view.gold를 읽는다.
// sold는 v15 서버부터 나간다: 옛 서버 응답에는 없으니 화면은 없으면 0마리로 본다.
// shoesTier는 v20, isle은 v22 서버부터 나간다: 옛 서버 응답에는 없으니 화면은 없으면 기본 장화(1)·섬 없음(null)으로 본다.
/** 내 섬 상태(v22 A: layout, v23 B: 개간·도구·재료·오늘 캔 칸) */
export type IsleState = {
  layout: IsleLayoutId
  /** 치운 구역 수 0..ISLE_ZONES(순서대로) */
  cleared: number
  /** 도구 단계 1..TOOL_MAX(처음 1) */
  tools: Record<ToolId, number>
  /** 재료 0..MAT_CAP. 팔 수 없다 */
  mats: Mats
  /** 오늘(KST) 벤 숲 벌목 나무 id(v41~, chop.ts. v40까지는 섬 자원 칸 id였다) */
  gathered: { day: string; ids: string[] }
  /** 집 단계 0..HOUSE_MAX(v24, 0 텐트) */
  house: number
  /** 만들고 놓지 않은 가구 개수(0 없는 키는 지운다) */
  furniture: Partial<Record<FurnId, number>>
  /** 집 안 놓인 가구 */
  placed: Placed[]
  /** 만들고 놓지 않은 바깥 꾸미기 개수(v25) */
  decoBox: Partial<Record<DecoId, number>>
  /** 섬에 놓인 바깥 꾸미기 */
  deco: DecoPlaced[]
  /** 옮긴 집 자리(5×3칸의 왼쪽 위 칸, v47). 없으면 섬 모양의 처음 자리 */
  housePos?: TilePos
  /** 옮긴 작업대 칸(v47). 없으면 처음 자리 */
  benchPos?: TilePos
}
export const newIsle = (layout: IsleLayoutId): IsleState => ({
  layout, cleared: 0, tools: { axe: 1, pick: 1, shovel: 1 }, mats: newMats(), gathered: { day: '', ids: [] },
  house: 0, furniture: {}, placed: [], decoBox: {}, deco: [],
})
// econ은 v27 서버부터 나간다: 옛 서버 응답에는 없으니 화면은 없으면 newEcon()으로 본다.
export type View = Omit<State, 'pending' | 'buffs' | 'sold' | 'fridge' | 'shoesTier' | 'isle' | 'nextFishId' | 'econ' | 'gallery' | 'stats' | 'daily' | 'achv' | 'farm' | 'mine' | 'seasonDex'> & { pending: PendingView | null; seasonDex?: SeasonDex; farm?: FarmState | null; mine?: MineView | null; buffs?: BuffId[]; sold?: Sold; fridge?: Fish[]; shoesTier?: ShoeTier; isle?: State['isle']; econ?: Econ; gallery?: Gallery; stats?: Stats; daily?: Daily; achv?: Achv; gold: number }

type Out = { state: State; result?: unknown; gold?: number; baseGold?: number } | { error: string }
type Ctx = { now: number; rng: () => number; gold: number; econRate?: number; donated?: number }

/** 세이브에 gold를 두던 마지막 버전. 이 버전 이하 세이브의 gold는 world 핸들러가 legacyGold로 지갑에 한 번 옮긴다 */
export const LAST_GOLD_IN_SAVE = 13

function pendingView(p: Pending): PendingView {
  const hooked = p.hookedAt != null
  return {
    biteDelayMs: p.biteDelayMs,
    startedAt: p.startedAt,
    hooked,
    species: hooked ? p.species : null,
    sizeCm: hooked ? p.sizeCm : null,
  }
}

const init = (): State => ({
  totalEarned: 0,
  rodTier: 1,
  bagTier: 1,
  shoesTier: 1,
  areas: [...DEFAULT_AREAS],
  bag: [],
  dex: {},
  legends: [],
  tackles: [],
  equipped: [],
  challenges: {},
  wardrobe: [],
  outfit: { ...DEFAULT_OUTFIT },
  buffs: [],
  sold: { day: '', n: 0 },
  fridge: [],
  isle: null,
  pending: null,
  nextFishId: 1,
  econ: newEcon(),
  gallery: newGallery(),
  stats: newStats(),
  daily: newDaily(),
  achv: newAchv(),
  farm: null,
  mine: null,
  seasonDex: newSeasonDex(),
})

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const knownTackle = (id: unknown): id is TackleId => typeof id === 'string' && TACKLES.some((t) => t.id === id)
const knownSpecies = (id: unknown): id is string => typeof id === 'string' && SPECIES.some((s) => s.id === id)

function cast(state: State, a: Record<string, unknown>, ctx: Ctx): Out {
  // 구버전 화면은 지역 'pier'를 보낸다
  const areaId = a.area === 'pier' ? 'village' : a.area
  const area = AREAS.find((x) => x.id === areaId)
  if (!area || !state.areas.includes(area.id) || !areaHasSpecies(area.id)) return { error: 'bad_area' }
  const spot = a.spot === undefined ? (area.id === 'village' ? 'shore' : area.spots[0]) : a.spot
  if (typeof spot !== 'string' || !area.spots.includes(spot)) return { error: 'bad_spot' }
  const cond = conditionsAt(ctx.now)
  const closed = castClosed(state, area.id, spot, cond.gameMinute)
  if (closed) return { error: closed }
  if (!isNum(a.power) || a.power < 0 || a.power > 1) return { error: 'bad_power' }
  if (state.bag.length >= bagSize(state.bagTier)) return { error: 'bag_full' }
  const used = castBait(state, a, area.id, spot)
  if ('error' in used) return used
  const { bait, target } = used
  const c = rollCatch(ctx.rng, {
    rodTier: state.rodTier,
    power: a.power,
    sizeBonus: spot === 'pier' ? PIER_POWER_BONUS : 0,
    area: area.id,
    spot,
    cond,
    legends: state.legends,
    equipped: state.equipped,
    buffs: state.buffs ?? [],
    ...rareMultOf(state, bait),
    ...(target ? { research: { target, chance: researchChance(target, state.econ.pity[target] ?? 0, state.equipped.includes('curious')) } } : {}),
  })
  const pending: Pending = { ...c, startedAt: ctx.now, hookedAt: null, area: area.id, spot, cond, power: a.power, ...(bait ? { bait } : {}), ...(target ? { target } : {}) }
  // 유효 투척이면 미끼 1개를 쓰고, 연구 대상의 보장 카운터를 1 올린다(놓쳐도 유지, 대상을 잡으면 resolve가 0으로)
  const econ: Econ = !bait
    ? state.econ
    : {
        ...state.econ,
        baits: { ...state.econ.baits, [bait]: state.econ.baits[bait] - 1 },
        pity: target ? { ...state.econ.pity, [target]: (state.econ.pity[target] ?? 0) + 1 } : state.econ.pity,
      }
  return { state: { ...state, pending, econ }, result: pendingView(pending) }
}

/** 일반 rare 가중치 배율: 집어 미끼 ×1.2, 행운 포션 ×1.2(곱해 ×1.44). 1이면 넣지 않는다 */
function rareMultOf(state: State, bait: BaitKind | undefined): { rareMult?: number } {
  const m = (bait === 'attractor' ? ATTRACTOR_RARE : 1) * (featureOn('alchemy') && potionOn(state.gallery, 'luck') ? luckRare(state.gallery) : 1)
  return m === 1 ? {} : { rareMult: m }
}

/** cast의 미끼(P1): 없으면 맨 낚시. 거절(플래그 꺼짐·미끼 없음·자격 없음)이면 미끼를 쓰지 않는다 */
function castBait(state: State, a: Record<string, unknown>, area: AreaId, spot: string): { bait?: BaitKind; target?: string } | { error: string } {
  if (a.bait === undefined) return {}
  const bait = a.bait
  if (typeof bait !== 'string' || !BAIT_KINDS.includes(bait as BaitKind)) return { error: 'bad_action' }
  const kind = bait as BaitKind
  if (!featureOn(kind === 'attractor' ? 'bait' : 'research')) return { error: 'feature_off' }
  if (state.econ.baits[kind] < 1) return { error: 'no_bait' }
  if (kind === 'attractor') return { bait: kind }
  if (!state.econ.license) return { error: 'no_license' }
  if (typeof a.target !== 'string' || !baitMatches(kind, a.target)) return { error: 'bad_target' }
  const why = researchEligibility(a.target, { legends: state.legends, area, spot, rodTier: state.rodTier, power: a.power as number })
  if (why) return { error: why }
  return { bait: kind, target: a.target }
}

/**
 * 지역 최소 낚싯대(need_rod)와 물때 자리(spot_closed). 화면·서버 시계 차이를 봐주려고 TIDE_GRACE_MIN분 전에
 * 열려 있었어도 받는다(추첨은 실제 now 조건).
 */
function castClosed(state: State, area: AreaId, spot: string, gameMinute: number): 'need_rod' | 'spot_closed' | null {
  if (state.rodTier < areaMinRod(area)) return 'need_rod'
  if (!spotOpen(area, spot, gameMinute) && !spotOpen(area, spot, gameMinute - TIDE_GRACE_MIN)) return 'spot_closed'
  return null
}

/** 잡은 어종이 주는 신화 버프(아직 없을 때만). 버프 목록은 BUFFS 순서 */
function gainBuff(buffs: readonly BuffId[], speciesId: string): { buffs: BuffId[]; buff?: BuffId } {
  const b = speciesById(speciesId).legend?.buff
  if (!b || buffs.includes(b)) return { buffs: [...buffs] }
  return { buffs: orderBuffs([...buffs, b]), buff: b }
}
const orderBuffs = (ids: readonly BuffId[]): BuffId[] => BUFFS.map((b) => b.id).filter((id) => ids.includes(id))

function hook(state: State, now: number): Out {
  const p = state.pending
  if (!p) return { error: 'no_pending' }
  if (p.hookedAt != null) return { error: 'bad_action' }
  const bite = p.startedAt + p.biteDelayMs
  if (now < bite) return { error: 'too_early' }
  if (now > bite + HOOK_WINDOW_MS + HOOK_GRACE_MS) return { error: 'too_late' }
  return { state: { ...state, pending: { ...p, hookedAt: now } }, result: { species: p.species, sizeCm: p.sizeCm } }
}

function resolve(state: State, a: Record<string, unknown>, { now, rng }: Ctx): Out {
  const p = state.pending
  if (!p) return { error: 'no_pending' }
  if (typeof a.success !== 'boolean' || typeof a.perfect !== 'boolean') return { error: 'bad_action' }
  // 포션 활동 시간(§6.3 잠정): 투척에서 거두기까지, 한 번에 최대 ACTIVE_CAP_MS
  const gallery0 = { ...state.gallery, potions: drainPotions(state.gallery.potions, Math.max(0, Math.min(ACTIVE_CAP_MS, now - p.startedAt))) }
  if (!a.success) return { state: { ...state, pending: null, gallery: gallery0 }, result: { caught: null } }
  if (p.hookedAt == null) return { error: 'not_hooked' }
  if (now < p.hookedAt + MIN_FIGHT_MS) return { error: 'too_early' }
  // 서버 싸움 시간 검사(§6.1): 너무 늦은 성공은 놓친 것, 늦은 퍼펙트는 일반 포획
  if (now > p.hookedAt + MAX_FIGHT_MS) return { state: { ...state, pending: null, gallery: gallery0 }, result: { caught: null, rejected: 'fight_time' } }
  const perfect = a.perfect && now <= p.hookedAt + PERFECT_MAX_MS
  const isLegend = !!speciesById(p.species).legend
  // 입질·크기 추첨과 독립적이다. 시간 검사를 통과한 전설·신화의 포획 성공 때만 서버에서 한 번 뽑는다.
  const shiny = isLegend && rng() < SHINY_CHANCE
  // 연구 낚시로 대상을 잡았으면 recatch(판매가 50%), 대상 보장 카운터는 0. 놓치면(위 success false) 카운터 유지
  const recatch = isLegend && p.target === p.species
  // 전설·신화는 실수로 팔리지 않게 잠근 채 넣는다 (가방에서 풀 수 있다)
  const fish: Fish = {
    id: state.nextFishId,
    origin: recatch ? 'recatch' : isLegend ? 'first' : 'normal',
    species: p.species,
    sizeCm: p.sizeCm,
    perfect,
    ...(isLegend ? { locked: true as const } : {}),
    ...(shiny ? { shiny: true as const } : {}),
  }
  const prev = state.dex[p.species]
  // 자동 어분(v30): 기준 판매가 이하 일반 물고기는 가방 대신 어분 1개. 처음 잡은 어종과 최대 크기 기록 갱신은 남긴다
  const autoMeal = featureOn('bait') && state.econ.autoMeal !== undefined && !isLegend && isOrdinary(p.species)
    && prev !== undefined && p.sizeCm <= prev.maxCm && fishSellPrice(fish, state.buffs ?? []) <= state.econ.autoMeal
  // 금전 포션(이 투척 동안 켜져 있었으면): 일반 개체에 판매가 15% 보너스, 남은 예산까지(어분이 될 물고기는 쓰지 않는다)
  let gallery = gallery0
  if (!autoMeal && !isLegend && featureOn('alchemy') && potionOn(state.gallery, 'gold') && state.gallery.goldBudget > 0) {
    const bonus = Math.min(state.gallery.goldBudget, Math.round((fishSellPrice(fish, state.buffs ?? []) * GOLD_PCT) / 100))
    if (bonus > 0) {
      fish.bonus = bonus
      gallery = { ...gallery, goldBudget: state.gallery.goldBudget - bonus }
    }
  }
  const shinyCount = (prev?.shinyCount ?? 0) + (shiny ? 1 : 0)
  const dex = {
    ...state.dex,
    [p.species]: {
      count: (prev?.count ?? 0) + 1,
      maxCm: Math.max(prev?.maxCm ?? 0, p.sizeCm),
      ...(shinyCount ? { shinyCount } : {}),
    },
  }
  // 이미 전시 중이면 다른 색을 처음 발견했을 때만 바꾼다. 이후에는 플레이어가 고른 색을 유지한다.
  if (shiny && shinyCount === 1 && gallery.exhibits.includes(p.species)) gallery = exhibitColor(gallery, p.species, true)
  const legends = isLegend && !state.legends.includes(p.species) ? [...state.legends, p.species] : state.legends
  // 과제는 던질 때 저장한 지역·자리·조건으로 센다. 그 값이 없는(비정상) pending이면 과제만 건너뛴다
  const facts = catchFacts(p, perfect)
  const judged = facts ? progressChallenges(state.challenges, facts) : { challenges: state.challenges, completed: [] }
  const gained = gainBuff(state.buffs ?? [], p.species)
  let econ = state.econ
  if (recatch) {
    const { [p.species]: _done, ...pity } = state.econ.pity
    econ = { ...state.econ, pity }
  }
  if (autoMeal) econ = { ...econ, meal: econ.meal + 1 }
  return {
    state: { ...state, bag: autoMeal ? state.bag : [...state.bag, fish], nextFishId: state.nextFishId + 1, dex, legends, challenges: judged.challenges, buffs: gained.buffs, pending: null, econ, gallery },
    result: {
      caught: fish,
      ...(autoMeal ? { autoMeal: true } : {}),
      ...(judged.completed.length > 0 ? { completed: judged.completed } : {}),
      ...(gained.buff ? { buff: gained.buff } : {}),
    },
  }
}

function catchFacts(p: Pending, perfect: boolean): CatchFacts | null {
  const raw = p as Partial<Pending>
  if (!AREAS.some((x) => x.id === raw.area) || typeof raw.spot !== 'string' || !isObj(raw.cond)) return null
  const cond = raw.cond as Conditions
  if (!isNum(cond.gameMinute) || typeof cond.weather !== 'string') return null
  return { area: raw.area as AreaId, spot: raw.spot, cond, species: p.species, sizeCm: p.sizeCm, perfect }
}

// ---------------------------------------------------------------- 판매 마릿수 감쇠 (설계 2026-11-25, v15)
export type Sold = { day: string; n: number }
const KST_MS = 9 * 3600 * 1000
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** now(ms)의 KST 날짜 'YYYY-MM-DD' */
export function kstDay(now: number): string {
  return new Date(now + KST_MS).toISOString().slice(0, 10)
}

/** 오늘(KST) 판 마릿수. 저장된 날짜가 오늘이 아니면 0 */
export function soldToday(sold: Sold, now: number): number {
  return sold.day === kstDay(now) ? sold.n : 0
}

/** 오늘 nth번째(1부터) 판 물고기의 판매가 배율(%) */
export function sellRatePct(nth: number): number {
  for (const [upTo, pct] of SELL_DECAY) if (nth <= upTo) return pct
  return SELL_DECAY[SELL_DECAY.length - 1][1]
}

/** 오늘 이미 before마리 판 뒤 fish를 순서대로 팔 때의 합. 물고기마다 round(sellPrice × 배율 / 100). 화면 예상가도 이 함수를 쓴다 */
export function decayedSale(fish: readonly (Pick<Fish, 'species' | 'sizeCm' | 'perfect'> & { origin?: FishOrigin })[], buffs: readonly BuffId[], before: number): { earned: number; count: number } {
  let earned = 0
  fish.forEach((f, i) => {
    earned += Math.round((fishSellPrice(f, buffs) * sellRatePct(before + i + 1)) / 100)
  })
  return { earned, count: fish.length }
}

function parseSold(v: unknown): Sold {
  if (isObj(v) && typeof v.day === 'string' && DAY_RE.test(v.day) && isNum(v.n) && Number.isInteger(v.n) && v.n >= 0) return { day: v.day, n: v.n }
  return { day: '', n: 0 }
}

function sell(state: State, now: number): Out {
  // 잠긴 물고기는 팔지 않고 순서 그대로 남긴다
  const selling = state.bag.filter((f) => !f.locked)
  if (selling.length === 0) return { error: 'bag_empty' }
  const before = soldToday(state.sold, now)
  const { earned } = decayedSale(selling, state.buffs ?? [], before)
  return {
    state: {
      ...state,
      totalEarned: state.totalEarned + earned,
      bag: state.bag.filter((f) => f.locked),
      sold: { day: kstDay(now), n: before + selling.length },
    },
    result: { earned },
    gold: earned,
  }
}

/**
 * 버리기 환경부담금(마을회관 설계 §5, v18): 판매가(감쇠 전, 버프 포함)의 가방 50%·쓰레기통 5% 올림, 최소 1 G.
 * 화면도 이 함수를 쓴다.
 */
export function discardFee(f: Pick<Fish, 'species' | 'sizeCm' | 'perfect'> & { origin?: FishOrigin }, buffs: readonly BuffId[], at: DiscardAt = 'bag'): number {
  return Math.max(1, Math.ceil(fishSellPrice(f, buffs) / (at === 'trash' ? 20 : 2)))
}

function discard(state: State, a: Record<string, unknown>, gold: number): Out {
  const i = a.index
  if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= state.bag.length) return { error: 'bad_action' }
  const f = state.bag[i]
  // 화면이 본 물고기와 다르면(다른 탭·응답 유실로 칸이 밀림) 버리지 않는다
  if (a.species !== f.species || a.sizeCm !== f.sizeCm || !sameId(a.id, f)) return { error: 'bag_changed' }
  if (f.locked) return { error: 'locked' }
  if (a.at !== undefined && a.at !== 'bag' && a.at !== 'trash') return { error: 'bad_action' }
  const fee = discardFee(f, state.buffs ?? [], a.at === 'trash' ? 'trash' : 'bag')
  if (a.fee !== fee) return { error: 'price_changed' }
  if (gold < fee) return { error: 'not_enough_gold' }
  return { state: { ...state, bag: state.bag.filter((_, j) => j !== i) }, result: { fee }, gold: -fee }
}

const validIndex = (i: unknown, len: number): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < len
/** 화면이 물고기 id를 보냈으면 그 칸의 개체와 같아야 한다. 안 보냈으면(v25 화면) 위치·어종·크기만 본다 */
const sameId = (id: unknown, f: Fish): boolean => id === undefined || id === f.id

/**
 * 여러 마리 한 번에 버리기(v21). 요청 한 번(마리마다 보내면 요청이 많아진다). 모두 검사하고 하나라도 틀리면 아무것도 버리지 않는다.
 * fee는 화면이 본 합계(마리마다 discardFee를 더한 값)
 */
function discardMany(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!Array.isArray(a.items) || a.items.length === 0) return { error: 'bad_action' }
  if (a.at !== undefined && a.at !== 'bag' && a.at !== 'trash') return { error: 'bad_action' }
  const at: DiscardAt = a.at === 'trash' ? 'trash' : 'bag'
  const picked = new Set<number>()
  let fee = 0
  for (const it of a.items as unknown[]) {
    if (!isObj(it) || !validIndex(it.index, state.bag.length) || picked.has(it.index)) return { error: 'bad_action' }
    const f = state.bag[it.index]
    if (it.species !== f.species || it.sizeCm !== f.sizeCm || !sameId(it.id, f)) return { error: 'bag_changed' }
    if (f.locked) return { error: 'locked' }
    picked.add(it.index)
    fee += discardFee(f, state.buffs ?? [], at)
  }
  if (a.fee !== fee) return { error: 'price_changed' }
  if (gold < fee) return { error: 'not_enough_gold' }
  return { state: { ...state, bag: state.bag.filter((_, j) => !picked.has(j)) }, result: { fee, n: picked.size }, gold: -fee }
}

/** 가방 칸 → 냉장고 끝(잠금 유지) */
function store(state: State, a: Record<string, unknown>): Out {
  if (state.pending) return { error: 'busy' }
  if (!validIndex(a.index, state.bag.length)) return { error: 'bad_action' }
  const f = state.bag[a.index]
  if (a.species !== f.species || a.sizeCm !== f.sizeCm || !sameId(a.id, f)) return { error: 'bag_changed' }
  if (state.fridge.length >= fridgeSize(state.fridgeTier)) return { error: 'fridge_full' }
  const i = a.index
  return { state: { ...state, bag: state.bag.filter((_, j) => j !== i), fridge: [...state.fridge, f] } }
}

/** 냉장고 칸 → 가방 끝 */
function takeOut(state: State, a: Record<string, unknown>): Out {
  if (state.pending) return { error: 'busy' }
  if (!validIndex(a.index, state.fridge.length)) return { error: 'bad_action' }
  const f = state.fridge[a.index]
  if (a.species !== f.species || a.sizeCm !== f.sizeCm || !sameId(a.id, f)) return { error: 'fridge_changed' }
  if (state.bag.length >= bagSize(state.bagTier)) return { error: 'bag_full' }
  const i = a.index
  return { state: { ...state, fridge: state.fridge.filter((_, j) => j !== i), bag: [...state.bag, f] } }
}

function lock(state: State, a: Record<string, unknown>): Out {
  const i = a.index
  if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= state.bag.length) return { error: 'bad_action' }
  if (typeof a.locked !== 'boolean') return { error: 'bad_action' }
  if (!sameId(a.id, state.bag[i])) return { error: 'bag_changed' }
  const { locked: _was, ...rest } = state.bag[i]
  const fish: Fish = a.locked ? { ...rest, locked: true } : rest
  return { state: { ...state, bag: state.bag.map((f, j) => (j === i ? fish : f)) } }
}

function buyRod(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!Number.isInteger(a.tier) || a.tier !== state.rodTier + 1) return { error: 'bad_tier' }
  const rod = RODS.find((r) => r.tier === a.tier)
  if (!rod) return { error: 'bad_tier' }
  if (a.price !== rod.price) return { error: 'price_changed' }
  if (gold < rod.price) return { error: 'not_enough_gold' }
  return { state: { ...state, rodTier: rod.tier }, gold: -rod.price }
}

function buyBag(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!Number.isInteger(a.tier) || a.tier !== state.bagTier + 1) return { error: 'bad_tier' }
  const bag = BAGS.find((b) => b.tier === a.tier)
  if (!bag) return { error: 'bad_tier' }
  if (a.price !== bag.price) return { error: 'price_changed' }
  if (gold < bag.price) return { error: 'not_enough_gold' }
  return { state: { ...state, bagTier: bag.tier }, gold: -bag.price }
}

/** 냉장고 늘리기(v48): 다음 단계만, 화면이 본 가격이 다르면 price_changed */
function buyFridge(state: State, a: Record<string, unknown>, gold: number): Out {
  if (state.pending) return { error: 'busy' }
  const now = state.fridgeTier ?? 1
  if (!Number.isInteger(a.tier) || a.tier !== now + 1) return { error: 'bad_tier' }
  const fridge = FRIDGES.find((f) => f.tier === a.tier)
  if (!fridge) return { error: 'bad_tier' }
  if (a.price !== fridge.price) return { error: 'price_changed' }
  if (gold < fridge.price) return { error: 'not_enough_gold' }
  return { state: { ...state, fridgeTier: fridge.tier }, gold: -fridge.price }
}

function buyShoes(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!Number.isInteger(a.tier) || a.tier !== state.shoesTier + 1) return { error: 'bad_tier' }
  const shoes = SHOES.find((s) => s.tier === a.tier)
  if (!shoes) return { error: 'bad_tier' }
  if (a.price !== shoes.price) return { error: 'price_changed' }
  if (gold < shoes.price) return { error: 'not_enough_gold' }
  return { state: { ...state, shoesTier: shoes.tier }, gold: -shoes.price }
}

function buyTackle(state: State, a: Record<string, unknown>, gold: number): Out {
  const t = TACKLES.find((x) => x.id === a.id)
  if (!t) return { error: 'bad_tackle' }
  if (state.tackles.includes(t.id)) return { error: 'already_owned' }
  if (gold < t.price) return { error: 'not_enough_gold' }
  return { state: { ...state, tackles: [...state.tackles, t.id] }, gold: -t.price }
}

function unlockArea(state: State, a: Record<string, unknown>, gold: number): Out {
  const id = a.area
  // 프로토타입 키(__proto__ 등)가 걸리지 않게 자기 키만 본다
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(UNLOCKS, id)) return { error: 'bad_area' }
  const area = id as AreaId
  const u = UNLOCKS[area]!
  if (state.pending) return { error: 'busy' }
  if (state.areas.includes(area)) return { error: 'already_open' }
  if (u.minRod !== undefined && state.rodTier < u.minRod) return { error: 'need_rod' }
  if (a.price !== u.price) return { error: 'price_changed' }
  if (gold < u.price) return { error: 'not_enough_gold' }
  return { state: { ...state, areas: [...state.areas, area] }, gold: -u.price }
}

/** 이동기가 있는 알려진 지역 id인가(자기 키만 본다: '__proto__' 같은 키가 걸리지 않게) */
function teleporterArea(id: unknown): id is AreaId {
  return typeof id === 'string' && AREAS.some((a) => a.id === id) && teleporterWorld(id as AreaId) !== null
}

// 화면이 알려 준 from을 믿는다(설계 §8.4). 둘 다 켜진 이동기이고 골드가 요금 이상이면 요금을 뺀다.
function teleport(state: State, a: Record<string, unknown>, gold: number): Out {
  const { from, to } = a
  if (!teleporterArea(from) || !teleporterArea(to)) return { error: 'bad_teleporter' }
  if (from === to) return { error: 'same' }
  if (state.pending) return { error: 'busy' }
  if (!teleporterOpen(state, from) || !teleporterOpen(state, to)) return { error: 'not_open' }
  const fee = teleportFee(from, to)
  if (gold < fee) return { error: 'not_enough_gold' }
  return { state, result: { from, to, fee }, gold: -fee }
}

function equip(state: State, a: Record<string, unknown>): Out {
  if (state.pending) return { error: 'busy' }
  const ids = a.ids
  if (!Array.isArray(ids) || !ids.every(knownTackle) || new Set(ids).size !== ids.length) return { error: 'bad_tackle' }
  if (!ids.every((id) => state.tackles.includes(id))) return { error: 'not_owned' }
  if (ids.length > tackleSlots(state.rodTier)) return { error: 'too_many' }
  return { state: { ...state, equipped: [...ids] } }
}

// 옷 사기(설계 옷장 §5.2). 다른 낚시 구매처럼 지갑에서 뺀다(logic.version 14).
function buyWear(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!isWearSlot(a.slot)) return { error: 'bad_wear' }
  const w = wearItem(a.slot, a.id)
  if (!w) return { error: 'bad_wear' }
  if (w.unlock) return { error: 'not_for_sale' }
  if (!isShopItem(w) || ownsWear(state, w.slot, w.id)) return { error: 'already_owned' }
  if (gold < w.price) return { error: 'not_enough_gold' }
  return {
    gold: -w.price,
    state: {
      ...state,
      wardrobe: [...state.wardrobe, wearKey(w.slot, w.id)],
      outfit: { ...state.outfit, [w.slot]: w.id },
    },
  }
}

// 옷 입기. 성능과 무관해서 낚시 중에도 된다
function wear(state: State, a: Record<string, unknown>): Out {
  if (!isWearSlot(a.slot)) return { error: 'bad_wear' }
  const w = wearItem(a.slot, a.id)
  if (!w) return { error: 'bad_wear' }
  if (!ownsWear(state, w.slot, w.id)) return { error: 'not_owned' }
  return { state: { ...state, outfit: { ...state.outfit, [w.slot]: w.id } } }
}

/** 조건을 채운 업적 옷을 wardrobe에 넣는다(한 번 얻으면 데이터가 늘어도 잃지 않게). 새로 얻은 게 없으면 같은 객체 */
function grantEarned(state: State, donated = 0): State {
  const earned = newlyEarned({ ...state, donated })
  return earned.length === 0 ? state : { ...state, wardrobe: [...state.wardrobe, ...earned] }
}

/**
 * v13 이하 세이브에 들어 있던 골드(0 이상 정수, 소수는 내림). world 핸들러가 migrate 직전에 한 번 지갑으로 옮긴다
 * (장부 unique (user, 'migrate', 'fishing')가 두 번 들어가지 않게 지킨다). v14부터는 세이브에 골드가 없어 0.
 */
function legacyGold(raw: unknown, fromVersion: number): number {
  if (fromVersion > LAST_GOLD_IN_SAVE || !isObj(raw)) return 0
  const g = raw.gold
  return isNum(g) && g >= 0 ? Math.floor(g) : 0
}

// 옛 세이브의 gold는 읽지 않는다(legacyGold가 지갑으로 옮긴다).
/** 계절 도감(seasonDex)이 생긴 버전 */
const SEASON_DEX_VERSION = 54
const SHINY_VERSION = 57

function migrate(raw: unknown, fromVersion: number): State {
  const base = init()
  if (!isObj(raw)) return base
  const nonNeg = (v: unknown, d: number) => (isNum(v) && v >= 0 ? v : d)
  const rodTier = RODS.some((r) => r.tier === raw.rodTier) ? (raw.rodTier as State['rodTier']) : base.rodTier
  const bagTier = BAGS.some((b) => b.tier === raw.bagTier) ? (raw.bagTier as State['bagTier']) : base.bagTier
  // 알려진 지역만 남기고 기본 지역은 항상 포함한다
  const knownAreas = AREAS.map((x) => x.id) as string[]
  const extra = Array.isArray(raw.areas)
    ? raw.areas.filter((x): x is AreaId => typeof x === 'string' && knownAreas.includes(x))
    : []
  const areas = [...new Set<AreaId>([...DEFAULT_AREAS, ...extra])]
  const fishList = (v: unknown): Fish[] => {
    const out: Fish[] = []
    if (!Array.isArray(v)) return out
    for (const f of v) {
      if (isObj(f) && knownSpecies(f.species) && isNum(f.sizeCm) && typeof f.perfect === 'boolean') {
        // v4까지는 잠금이 없었다: 가방에 있던 전설은 잠가 둔다. v5부터는 저장된 잠금 그대로.
        const locked = fromVersion < 5 ? !!speciesById(f.species).legend : f.locked === true
        // v25 이하 개체는 모두 legacy. id는 아래 numberFish가 붙인다(v26부터는 저장된 id·origin을 먼저 살린다)
        const origin: FishOrigin = fromVersion >= FISH_ID_VERSION && FISH_ORIGINS.includes(f.origin as FishOrigin) ? (f.origin as FishOrigin) : 'legacy'
        const id = fromVersion >= FISH_ID_VERSION && isNum(f.id) ? f.id : 0
        const bonus = fromVersion >= 27 && isNum(f.bonus) && Number.isInteger(f.bonus) && f.bonus > 0 ? f.bonus : 0
        const shiny = fromVersion >= SHINY_VERSION && f.shiny === true && SPECIAL_IDS.includes(f.species)
        out.push({
          id, origin, species: f.species, sizeCm: f.sizeCm, perfect: f.perfect,
          ...(locked ? { locked: true as const } : {}), ...(bonus ? { bonus } : {}), ...(shiny ? { shiny: true as const } : {}),
        })
      }
    }
    return out
  }
  const bag = fishList(raw.bag)
  // v17 이하에는 냉장고가 없다. v47 이하에는 냉장고 단계가 없다(1단계)
  const fridgeTier = FRIDGES.some((f) => f.tier > 1 && f.tier === raw.fridgeTier) ? (raw.fridgeTier as FridgeTier) : undefined
  const fridge = fishList(raw.fridge).slice(0, fridgeSize(fridgeTier))
  const dex: State['dex'] = {}
  if (isObj(raw.dex)) {
    for (const [id, e] of Object.entries(raw.dex)) {
      if (!knownSpecies(id) || !isObj(e) || !isNum(e.count) || !isNum(e.maxCm)) continue
      dex[id] = { count: e.count, maxCm: e.maxCm }
      if (fromVersion >= SHINY_VERSION && SPECIAL_IDS.includes(id) && isNum(e.shinyCount) && Number.isSafeInteger(e.shinyCount)) {
        const n = Math.min(e.shinyCount, Math.floor(e.count))
        if (n > 0) dex[id].shinyCount = n
      }
    }
  }
  // 전설은 저장된 목록 + 도감에 있는 전설 어종 (v2 세이브에는 목록이 없다)
  const legendIds = new Set(SPECIES.filter((s) => s.legend).map((s) => s.id))
  const savedLegends = Array.isArray(raw.legends) ? raw.legends : []
  const legends = [...legendIds].filter((id) => savedLegends.includes(id) || id in dex)
  // v4 이하에는 찌가 없다. 알려진 id만, 중복 없이. 장착은 산 것만, 칸 수까지(앞에서부터 남긴다)
  const uniqueTackles = (v: unknown): TackleId[] => (Array.isArray(v) ? [...new Set(v.filter(knownTackle))] : [])
  const tackles = uniqueTackles(raw.tackles)
  const equipped = uniqueTackles(raw.equipped).filter((id) => tackles.includes(id)).slice(0, tackleSlots(rodTier))
  // v7 이하에는 과제가 없다(배포 뒤부터 센다). 알려진 과제만, 진행은 0 이상 정수, seen은 distinct 과제의 알려진 어종만
  const challenges: State['challenges'] = {}
  if (isObj(raw.challenges)) {
    for (const ch of CHALLENGES) {
      if (!Object.prototype.hasOwnProperty.call(raw.challenges, ch.id)) continue
      const e = raw.challenges[ch.id]
      if (!isObj(e)) continue
      const entry: ChallengeProgress = { progress: isNum(e.progress) && e.progress >= 0 ? Math.floor(e.progress) : 0, done: e.done === true }
      if (ch.filter.distinct) {
        const seen = Array.isArray(e.seen) ? [...new Set(e.seen.filter(knownSpecies))] : []
        entry.progress = seen.length
        entry.seen = seen
      }
      challenges[ch.id] = entry
    }
  }
  // v9 이하에는 옷장이 없다. 알려진 상점 품목 키만 중복 없이. 입은 옷은 부위마다 가진 품목만, 아니면 기본값
  // wardrobe는 알려진 상점·업적 품목 키만(업적 옷은 저장된 것이 곧 소유). 그다음 지금 조건을 채운 업적 옷을 더한다(v9 세이브 포함)
  const ownable = new Set(WEAR.filter((w) => isShopItem(w) || w.unlock).map((w) => wearKey(w.slot, w.id)))
  const kept = Array.isArray(raw.wardrobe) ? [...new Set(raw.wardrobe.filter((k): k is string => typeof k === 'string' && ownable.has(k)))] : []
  const wardrobe = [...kept, ...newlyEarned({ wardrobe: kept, legends, challenges, dex })]
  const facts = { wardrobe, legends, challenges, dex }
  const rawOutfit = isObj(raw.outfit) ? raw.outfit : {}
  const outfit = { ...DEFAULT_OUTFIT }
  for (const slot of WEAR_SLOTS) {
    const id = Object.prototype.hasOwnProperty.call(rawOutfit, slot) ? rawOutfit[slot] : undefined
    if (typeof id === 'string' && ownsWear(facts, slot, id)) outfit[slot] = id
  }
  const buffs = migrateBuffs(raw.buffs, legends)
  const numbered = numberFish(bag.slice(0, bagSize(bagTier)), fridge, fromVersion >= FISH_ID_VERSION ? raw.nextFishId : undefined)
  // v21 이하에는 섬이 없다. 모르는 모양도 null(다시 고른다)
  const isle = migrateIsle(raw.isle, fromVersion)
  const legacyDaily = fromVersion < 58
  const gallery = fromVersion >= ECON_VERSION ? migrateGallery(raw.gallery, legends, dex, legacyDaily && fromVersion >= 56) : newGallery()
  return {
    totalEarned: nonNeg(raw.totalEarned, base.totalEarned),
    rodTier,
    bagTier,
    shoesTier: SHOES.some((x) => x.tier === raw.shoesTier) ? (raw.shoesTier as ShoeTier) : base.shoesTier,
    areas,
    bag: numbered.bag,
    dex,
    legends,
    tackles,
    equipped,
    challenges,
    wardrobe,
    outfit,
    ...(isFaceCode(raw.faceCode) ? { faceCode: raw.faceCode } : {}),
    buffs,
    sold: parseSold(raw.sold),
    fridge: numbered.fridge,
    ...(fridgeTier ? { fridgeTier } : {}),
    isle,
    pending: migratePending(raw.pending, fromVersion),
    nextFishId: numbered.nextFishId,
    econ: fromVersion >= ECON_VERSION ? migrateEcon(raw.econ, legends) : newEcon(),
    gallery,
    // v30 이하는 도감·기증·전시로 소급(stats.ts migrateStats), 데일리는 다음 행동에 뽑힌다, 업적은 다음 행동에 소급 지급
    stats: migrateStats(fromVersion >= GOALS_VERSION ? raw.stats : undefined, dex, gallery),
    daily: fromVersion >= GOALS_VERSION ? migrateDaily(raw.daily, legacyDaily ? { isle, rodTier } : undefined) : newDaily(),
    achv: fromVersion >= GOALS_VERSION ? migrateAchv(raw.achv) : newAchv(),
    // v32 이하에는 농장이 없다(null). 객체가 아니면 null
    farm: migrateFarm(raw.farm),
    // v36 이하에는 광산이 없다(null). 망가진 모양은 고쳐 읽는다. v41 이하는 deepest를 40층 기준으로 옮긴다(mine/state.ts).
    // migrate에는 시계가 없어 체력 시각은 표시 ENERGY_UNSET_AT(하루치로 읽고, 다음 행동에서 그 시각으로 잰다: apply·mine/actions.ts)
    mine: migrateMine(raw.mine, fromVersion, ENERGY_UNSET_AT),
    // v53 이하에는 계절 도감이 없다(빈 도감, 다음 포획부터 센다)
    seasonDex: fromVersion >= SEASON_DEX_VERSION ? migrateSeasonDex(raw.seasonDex) : newSeasonDex(),
  }
}

/** v27 gallery: 알려진 칸만. 전시·기증은 발견한 전설·신화만, 재료·시간·예산은 범위 안 정수 */
function migrateGallery(raw: unknown, legends: readonly string[], dex: State['dex'], legacyMats: boolean): Gallery {
  const base = newGallery()
  if (!isObj(raw)) return base
  const int = (v: unknown, max: number) => (isNum(v) && Number.isInteger(v) && v > 0 ? Math.min(v, max) : 0)
  const exhibits = Array.isArray(raw.exhibits) ? [...new Set(raw.exhibits.filter((id): id is string => typeof id === 'string' && SPECIAL_IDS.includes(id) && legends.includes(id)))] : []
  const selected = Array.isArray(raw.shinyExhibits) ? raw.shinyExhibits : []
  const shinyExhibits = exhibits.filter((id) => dex[id]?.shinyCount && selected.includes(id))
  const donated: Gallery['donated'] = {}
  if (isObj(raw.donated)) for (const [id, n] of Object.entries(raw.donated)) if (SPECIAL_IDS.includes(id) && legends.includes(id) && !exhibits.includes(id) && int(n, DONATE_NEED) > 0) donated[id] = int(n, DONATE_NEED)
  const mats = migrateAreaMats(raw.mats, legacyMats)
  const potions: Gallery['potions'] = {}
  if (isObj(raw.potions)) for (const id of POTION_IDS) if (int(raw.potions[id], 2 * POTION_MAX_MS) > 0) potions[id] = int(raw.potions[id], 2 * POTION_MAX_MS)
  const stock: Gallery['stock'] = {}
  if (isObj(raw.stock)) for (const id of POTION_IDS) if (int(raw.stock[id], STOCK_MAX) > 0) stock[id] = int(raw.stock[id], STOCK_MAX)
  const projects = Array.isArray(raw.projects) ? [...new Set(raw.projects.filter((id): id is string => typeof id === 'string' && !!projectById(id)))] : []
  const theme = typeof raw.theme === 'string' && projects.includes(`${raw.theme}-bg`) ? (raw.theme as ThemeId) : null
  return { donated, exhibits, ...(shinyExhibits.length ? { shinyExhibits } : {}), mats, potions, goldBudget: int(raw.goldBudget, 2 * ADV_GOLD_BUDGET), expansions: int(raw.expansions, EXPANSIONS.length), stock, projects, theme }
}

/** 경제 P1이 생긴 버전 */
const ECON_VERSION = 27
/** 통계·데일리·업적이 세이브에 들어간 버전 */
const GOALS_VERSION = 31

/** v27 이상 econ: 알려진 칸만, 음이 아닌 정수만. 보장 카운터는 발견한 전설·신화만 */
function migrateEcon(raw: unknown, legends: readonly string[]): Econ {
  const base = newEcon()
  if (!isObj(raw)) return base
  const count = (v: unknown) => (isNum(v) && Number.isInteger(v) && v >= 0 ? v : 0)
  const baits = isObj(raw.baits) ? raw.baits : {}
  const pity: Econ['pity'] = {}
  if (isObj(raw.pity)) for (const [id, n] of Object.entries(raw.pity)) if (legends.includes(id) && count(n) > 0) pity[id] = count(n)
  return {
    meal: count(raw.meal),
    baits: { attractor: count(baits.attractor), legend: count(baits.legend), mythic: count(baits.mythic) },
    license: raw.license === true,
    pity,
    ...(isNum(raw.autoMeal) && Number.isInteger(raw.autoMeal) && raw.autoMeal >= 1 && raw.autoMeal <= AUTO_MEAL_MAX ? { autoMeal: raw.autoMeal } : {}),
  }
}

/** 물고기 id·출처가 생긴 버전 */
const FISH_ID_VERSION = 26

/**
 * 가방 → 냉장고 순서로 물고기 id를 정리한다(v26). 저장된 id가 양의 정수이고 앞에서 안 쓰였으면 그대로,
 * 아니면(v25 이하·깨진 값·중복) 새 번호를 붙인다. 새 번호는 저장된 nextFishId와 남은 id 중 큰 값 다음부터라
 * 두 번 migrate해도 같은 결과이고, 지운 개체의 번호를 다시 쓰지 않는다.
 */
function numberFish(bag: Fish[], fridge: Fish[], savedNext: unknown): { bag: Fish[]; fridge: Fish[]; nextFishId: number } {
  const all = [...bag, ...fridge]
  const valid = (id: number) => Number.isSafeInteger(id) && id > 0
  const seen = new Set<number>()
  const keep = all.map((f) => {
    if (!valid(f.id) || seen.has(f.id)) return false
    seen.add(f.id)
    return true
  })
  let next = Math.max(1, isNum(savedNext) && Number.isSafeInteger(savedNext) ? savedNext : 1, ...[...seen].map((id) => id + 1))
  const fixed = all.map((f, i) => (keep[i] ? f : { ...f, id: next++ }))
  return { bag: fixed.slice(0, bag.length), fridge: fixed.slice(bag.length), nextFishId: next }
}

/** 돌림 값(v50): 돌릴 수 있는 것의 1만 1, 나머지는 0 */
const rotOf = (v: unknown, rotates: boolean): Rot => (rotates && v === 1 ? 1 : 0)

/**
 * 놓인 꾸미기를 지금 섬 상태 기준으로 순서대로 다시 놓아 본다(canDecorate). 안 되는 것은 보관함으로(상한 없이 — 잃지 않게).
 * migrate와 개간(clear) 뒤에 쓴다: 개간으로 새로 생긴 땅·자원 칸을 막는 꾸미기가 남지 않게.
 * legacy(v44 이하 세이브): 1칸이던 분수·벤치가 여러 칸이 되므로 옛 칸을 덮는 자리 중 놓을 수 있는 첫 자리로 옮긴다
 */
export function replayDeco(shape: { layout: IsleLayoutId; cleared: number; house: number; housePos?: TilePos; benchPos?: TilePos }, list: readonly DecoPlaced[], box: Partial<Record<DecoId, number>>, legacy = false) {
  const decoBox = { ...box }
  const deco: DecoPlaced[] = []
  for (const d of list) {
    const rot = rotOf(d.rot, DECO_ROTATES.has(d.id))
    const spots = legacy ? spanAnchors(d.tx, d.ty, decoSpan(d.id)) : [d]
    const at = deco.length < DECO_MAX ? spots.find((p) => canDecorate({ ...shape, deco }, p.tx, p.ty, d.id, rot)) : undefined
    if (at) deco.push({ id: d.id, tx: at.tx, ty: at.ty, ...(rot ? { rot } : {}) })
    else decoBox[d.id] = (decoBox[d.id] ?? 0) + 1
  }
  return { deco, decoBox }
}

/** 내 섬: v21 이하에는 없다(null), v22는 {layout}만(B 기본값), 모르는 모양은 null. 깨진 값은 기본값·범위 안으로 */
function migrateIsle(raw: unknown, fromVersion: number): IsleState | null {
  if (!isObj(raw) || !ISLE_LAYOUTS.some((l) => l.id === raw.layout)) return null
  const base = newIsle(raw.layout as IsleLayoutId)
  const int = (v: unknown, lo: number, hi: number, d: number) => (isNum(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d)
  const t = isObj(raw.tools) ? raw.tools : {}
  const m = isObj(raw.mats) ? raw.mats : {}
  const g = isObj(raw.gathered) ? raw.gathered : {}
  // v40까지의 gathered는 섬 자원 칸 기록이라 비운다(그날 숲 나무를 벨 수 있다)
  const known = new Set(fromVersion >= 41 ? CHOP_TREES.map((t) => t.id) : [])
  // 집(v24): 단계, 보관함(0~99, 모르는 가구 버림), 놓인 가구(방 안·겹침 없이 canPlace 순서대로, 안 되는 것은 보관함으로)
  const house = int(raw.house, 0, HOUSE_MAX, 0)
  const furniture: Partial<Record<FurnId, number>> = {}
  const addFurn = (id: FurnId, n: number) => {
    const v = Math.min(FURN_CAP, (furniture[id] ?? 0) + n)
    if (v > 0) furniture[id] = v
  }
  if (isObj(raw.furniture)) for (const [id, n] of Object.entries(raw.furniture)) if (isFurnId(id)) addFurn(id, int(n, 0, FURN_CAP, 0))
  const placed: Placed[] = []
  if (Array.isArray(raw.placed)) {
    for (const p of raw.placed) {
      if (!isObj(p) || !isFurnId(p.id)) continue
      // v44 이하: 1칸이던 침대·탁자가 여러 칸이 되므로 옛 칸을 덮는 자리 중 놓을 수 있는 첫 자리로 옮긴다
      const id = p.id
      const spots = !isNum(p.tx) || !isNum(p.ty) ? [] : fromVersion < 45 ? spanAnchors(p.tx, p.ty, furnSpan(id)) : [{ tx: p.tx, ty: p.ty }]
      const rot = rotOf(p.rot, FURN_ROTATES.has(id))
      const at = placed.length < ROOM_MAX ? spots.find((q) => canPlace(house, placed, q.tx, q.ty, id, rot)) : undefined
      if (at) placed.push({ id, tx: at.tx, ty: at.ty, ...(rot ? { rot } : {}) })
      else addFurn(id, 1)
    }
  }
  const cleared = int(raw.cleared, 0, ISLE_ZONES, 0)
  // 바깥 꾸미기(v25): 보관함, 놓인 것(지금 섬 모양·개간·집 기준 canDecorate 순서대로, 안 되는 것은 보관함으로)
  const box: Partial<Record<DecoId, number>> = {}
  if (isObj(raw.decoBox)) for (const [id, n] of Object.entries(raw.decoBox)) if (isDecoId(id) && int(n, 0, FURN_CAP, 0) > 0) box[id] = int(n, 0, FURN_CAP, 0)
  const listed: DecoPlaced[] = Array.isArray(raw.deco)
    ? raw.deco.filter((d): d is DecoPlaced => isObj(d) && isDecoId(d.id) && Number.isInteger(d.tx) && Number.isInteger(d.ty))
    : []
  // 옮긴 집·작업대 자리(v47): 꾸미기 없는 섬에서 옮길 수 있는 자리가 아니면 처음 자리로
  const pos = (v: unknown): TilePos | undefined => (isObj(v) && Number.isInteger(v.tx) && Number.isInteger(v.ty) ? { tx: v.tx as number, ty: v.ty as number } : undefined)
  const bare = { layout: base.layout, cleared, house }
  const hp = pos(raw.housePos)
  const housePos = hp && canMoveTo(bare, { house: hp }) ? hp : undefined
  const bp = pos(raw.benchPos)
  const benchPos = bp && canMoveTo({ ...bare, housePos }, { bench: bp }) ? bp : undefined
  const moved = { ...(housePos ? { housePos } : {}), ...(benchPos ? { benchPos } : {}) }
  const { deco, decoBox } = replayDeco({ ...bare, ...moved }, listed, box, fromVersion < 45)
  return {
    layout: base.layout,
    cleared,
    tools: { axe: int(t.axe, 1, TOOL_MAX, 1), pick: int(t.pick, 1, TOOL_MAX, 1), shovel: int(t.shovel, 1, TOOL_MAX, 1) },
    mats: Object.fromEntries(MAT_KEYS.map((k) => [k, int(m[k], 0, MAT_CAP, 0)])) as Mats,
    gathered: {
      day: typeof g.day === 'string' && DAY_RE.test(g.day) ? g.day : '',
      ids: Array.isArray(g.ids) ? [...new Set(g.ids.filter((id): id is string => typeof id === 'string' && known.has(id)))] : [],
    },
    house,
    furniture,
    placed,
    decoBox,
    deco,
    ...moved,
  }
}

/** pending 형식이 지금과 같아진 버전(v18). 그 전 세이브의 진행 중 낚시는 버린다 */
const PENDING_FORMAT_SINCE = 18
const SEASON_IDS: readonly string[] = ['spring', 'summer', 'autumn', 'winter']
// v51까지는 'sun'·'rain'뿐이었고 둘 다 지금 날씨 목록에 그대로 있다
const WEATHER_IDS: readonly string[] = WEATHERS
/**
 * 진행 중 낚시를 버전이 바뀌어도 이어 준다(어종 확장 v19, 배포 순간 낚던 물고기를 잃지 않게).
 * 형식이 같은 버전(PENDING_FORMAT_SINCE 이상)이고 어종·지역·자리를 알고 값이 모두 온전할 때만, 아니면 null
 */
function migratePending(raw: unknown, fromVersion: number): Pending | null {
  if (fromVersion < PENDING_FORMAT_SINCE || !isObj(raw)) return null
  const { species, sizeCm, biteDelayMs, startedAt, hookedAt, area, spot, cond, power } = raw
  const a = AREAS.find((x) => x.id === area)
  if (!knownSpecies(species) || !a || typeof spot !== 'string' || !a.spots.includes(spot)) return null
  if (![sizeCm, biteDelayMs, startedAt, power].every(isNum) || !(hookedAt === null || isNum(hookedAt))) return null
  if (!isObj(cond) || !isNum(cond.gameMinute) || !isNum(cond.gameDay) || !SEASON_IDS.includes(cond.season as string) || !WEATHER_IDS.includes(cond.weather as string)) return null
  return {
    species,
    sizeCm: sizeCm as number,
    biteDelayMs: biteDelayMs as number,
    startedAt: startedAt as number,
    hookedAt: hookedAt as number | null,
    area: a.id,
    spot,
    cond: { gameMinute: cond.gameMinute, gameDay: cond.gameDay, season: cond.season as Conditions['season'], weather: cond.weather as Conditions['weather'] },
    power: power as number,
    // v27: 미끼·연구 대상(알려진 값일 때만)
    ...(fromVersion >= 27 && BAIT_KINDS.includes(raw.bait as BaitKind) ? { bait: raw.bait as BaitKind } : {}),
    ...(fromVersion >= 27 && knownSpecies(raw.target) && speciesById(raw.target).legend ? { target: raw.target } : {}),
  }
}

/** 버프 = 저장된 알려진 BuffId ∪ legends에 든 신화의 buff (v10 이하에는 없다: 전설 목록이 근거라 잃지 않는다) */
function migrateBuffs(saved: unknown, legends: readonly string[]): BuffId[] {
  const fromSave = Array.isArray(saved) ? saved.filter(isBuffId) : []
  const fromLegends = legends.flatMap((id) => {
    const b = SPECIES.find((s) => s.id === id)?.legend?.buff
    return b ? [b] : []
  })
  return orderBuffs([...fromSave, ...fromLegends])
}

function records(state: State): WorldRecord[] {
  let best: { id: string; maxCm: number } | null = null
  for (const [id, e] of Object.entries(state.dex)) if (!best || e.maxCm > best.maxCm) best = { id, maxCm: e.maxCm }
  const biggest: WorldRecord = { key: 'biggest', value: best?.maxCm ?? 0 }
  const name = best && SPECIES.find((s) => s.id === best!.id)?.name
  if (name) biggest.detail = name
  const found = Object.keys(state.dex).length
  const done = CHALLENGES.filter((c) => state.challenges[c.id]?.done).length
  return [
    { key: 'total_earned', value: state.totalEarned },
    biggest,
    { key: 'dex', value: found, detail: `${found}/${SPECIES.length}` },
    { key: 'challenges', value: done, detail: `${done}/${CHALLENGES.length}` },
    // 0구역은 기록하지 않는다(섬만 고른 사람이 명예의 전당 0구역 줄에 몰리지 않게)
    // 꾸미기를 하나라도 가진 적이 있으면 0도 기록한다(모두 치우면 기록이 줄어야 해서)
    ...(state.isle && (state.isle.deco.length > 0 || Object.keys(state.isle.decoBox).length > 0) ? [{ key: 'deco', value: state.isle.deco.length }] : []),
    ...(state.isle && state.isle.house > 0 ? [{ key: 'house', value: state.isle.house, detail: `${state.isle.house}/${HOUSE_MAX}` }] : []),
    ...(state.isle && state.isle.cleared > 0 ? [{ key: 'isle_cleared', value: state.isle.cleared, detail: `${state.isle.cleared}/${ISLE_ZONES}` }] : []),
    // 업적 점수(v31): 한 단계라도 받은 사람만(명예의 전당 0점 줄을 만들지 않게)
    ...((): WorldRecord[] => {
      const a = achvScore(state.achv)
      return a.count > 0 ? [{ key: 'achv', value: a.score, detail: `${a.count}단계` }] : []
    })(),
    // 개인 농장(v34): 지은 시설이 있는 사람만
    ...(state.farm && state.farm.built.length > 0 ? [{ key: 'farm_built', value: state.farm.built.length, detail: `${state.farm.built.length}/${FACILITIES.length}` }] : []),
  ]
}

/** 메인 미리보기용 열린 지역 기록의 키(game_records, detail = 쉼표로 이은 지역 id). 메인 미리보기 설계 §6 */
export const PREVIEW_AREAS_KEY = 'areas'
/** 섬이 있는 사람 기록의 키(game_records, detail = 섬 모양). 고른 뒤에만 쓴다. 친구 섬 목록(world_players)이 읽는다. 내 섬 설계 §5.4 */
export const PREVIEW_ISLE_KEY = 'isle'

/** 칭호 고르기(v31): 가진 칭호의 업적 id 또는 null(안 보이기) */
// ---------------------------------------------------------------- 폐광(v37, v42 탐험). 규칙은 mine/actions.ts
function mineAction(state: State, a: Record<string, unknown>, ctx: Ctx): Out {
  if (!mineOn()) return { error: 'feature_off' }
  if (state.pending) return { error: 'busy' }
  const isle = state.isle
  if (isle === null) return { error: 'no_isle' }
  if (a.type === 'mineRepair') {
    const r = repair(isle, state.mine, state.areas, ctx.now)
    return 'error' in r ? r : { state: { ...state, isle: r.isle, mine: r.mine } }
  }
  const mine = state.mine
  if (mine === null) return { error: 'no_mine' }
  switch (a.type) {
    case 'mineEnter': {
      const r = enter(mine, isle, a.floor, ctx.rng, ctx.now)
      return 'error' in r ? r : { state: { ...state, mine: r.mine }, result: { floor: r.mine.here!.floor } }
    }
    case 'mineHit': {
      const r = hit(mine, isle, a, ctx.now, ctx.rng)
      return 'error' in r ? r : { state: { ...state, isle: r.isle, mine: r.mine }, result: r.result }
    }
    case 'mineBomb': {
      const r = bomb(mine, isle, a, ctx.now, ctx.rng)
      return 'error' in r ? r : { state: { ...state, isle: r.isle, mine: r.mine }, result: r.result }
    }
    case 'mineDown': {
      const r = down(mine, isle, a.at, ctx.rng)
      return 'error' in r ? r : { state: { ...state, mine: r.mine }, result: { floor: r.mine.here!.floor } }
    }
    case 'mineLeave':
      return { state: { ...state, mine: leave(mine).mine } }
    case 'mineCraftBomb': {
      const r = craftBomb(mine, isle, a.n)
      return 'error' in r ? r : { state: { ...state, isle: r.isle, mine: r.mine }, result: { bombs: r.mine.bombs } }
    }
    case 'mineSellGems': {
      const r = sellGems(mine, a.items, a.seen)
      // 보석 판매는 지속형 world 수입(활동 한도를 쓴다)이라 gold로 돌려준다
      return 'error' in r ? r : { state: { ...state, mine: r.mine, totalEarned: state.totalEarned + r.pay }, gold: r.pay, result: { pay: r.pay } }
    }
    default:
      return { error: 'bad_action' }
  }
}

// ---------------------------------------------------------------- 개인 농장(v33). 규칙은 farm/crops.ts
function farmAction(state: State, a: Record<string, unknown>, ctx: Ctx): Out {
  if (!farmOn()) return { error: 'feature_off' }
  if (state.isle === null) return { error: 'no_isle' }
  if (a.type === 'farmStart') return state.farm ? { error: 'already_started' } : { state: { ...state, farm: newFarm() } }
  const farm = state.farm ?? null
  if (farm === null) return { error: 'no_farm' }
  switch (a.type) {
    case 'farmPlant': {
      const r = plantBed(farm, a.bed as number, a.crop as CropId, a.plots as number[] | undefined, ctx.now)
      if ('error' in r) return r
      if (ctx.gold < r.seedCost) return { error: 'not_enough_gold' }
      return { state: { ...state, farm: r.farm }, ...(r.seedCost > 0 ? { gold: -r.seedCost } : {}) }
    }
    case 'farmHarvest': {
      const r = harvestBed(farm, a.bed as number, ctx.now)
      if ('error' in r) return r
      return { state: { ...state, farm: r.farm }, result: { got: r.got } }
    }
    case 'farmSell': {
      const r = sellItems(farm, a.items as Partial<Record<ItemId, number>>, a.seen as number, ctx.now, ctx.econRate ?? econRate(0))
      if ('error' in r) return r
      return { state: { ...state, farm: r.farm }, baseGold: r.pay, result: { pay: r.pay, capped: r.capped } }
    }
    case 'farmBuySeeds': {
      const r = buySeeds(farm, a.crop as CropId, a.n as number)
      if ('error' in r) return r
      if (ctx.gold < r.cost) return { error: 'not_enough_gold' }
      return { state: { ...state, farm: r.farm }, gold: -r.cost }
    }
    case 'farmBuild': {
      const f = FACILITIES.some((x) => x.id === a.id) ? facilityOf(a.id as FacilityId) : undefined
      if (!f) return { error: 'bad_facility' }
      const isle = state.isle
      const c = canBuild(farm, isle, f.id, typeof a.seen === 'number' ? a.seen : Number.NaN)
      if ('error' in c) return c
      if (ctx.gold < f.gold) return { error: 'not_enough_gold' }
      const r = buildFacility(farm, isle, f.id)
      return { state: { ...state, farm: r.farm, isle: r.isle }, gold: -f.gold }
    }
    case 'farmBuyAnimal': {
      const r = buyAnimal(farm, a.kind as AnimalId, ctx.now)
      if ('error' in r) return r
      if (typeof a.seen !== 'number' || a.seen !== r.cost) return { error: 'price_mismatch' }
      if (ctx.gold < r.cost) return { error: 'not_enough_gold' }
      return { state: { ...state, farm: r.farm }, gold: -r.cost }
    }
    case 'farmTend': {
      const r = tend(farm, a.facility as FacilityId, ctx.now, ctx.gold)
      if ('error' in r) return r
      return {
        state: { ...state, farm: r.farm },
        ...(r.feedCost > 0 ? { gold: -r.feedCost } : {}),
        result: { got: r.got, feedCost: r.feedCost, unfed: r.unfed },
      }
    }
    case 'farmMachine': {
      const r = runMachine(farm, a.facility as FacilityId, (a.load ?? []) as RecipeId[], ctx.now, ctx.gold)
      if ('error' in r) return r
      return {
        state: { ...state, farm: r.farm },
        ...(r.fees > 0 ? { gold: -r.fees } : {}),
        result: { got: r.got, fees: r.fees },
      }
    }
    default:
      return { error: 'bad_action' }
  }
}

function setTitle(state: State, a: Record<string, unknown>, donated: number): Out {
  if (a.id === null) return { state: { ...state, achv: { ...state.achv, title: null } } }
  if (typeof a.id === 'string' && isPatronTitle(a.id)) {
    if (!patronTitleOk(a.id, donated)) return { error: 'need_vault_gift' }
    return { state: { ...state, achv: { ...state.achv, title: a.id } } }
  }
  if (typeof a.id === 'string' && isSeasonTitle(a.id)) {
    if (!seasonTitleOk(state.seasonDex, a.id)) return { error: 'need_season_dex' }
    return { state: { ...state, achv: { ...state.achv, title: a.id } } }
  }
  if (typeof a.id !== 'string' || !hasTitle(state.achv, a.id)) return { error: 'no_title' }
  return { state: { ...state, achv: { ...state.achv, title: a.id } } }
}

/** 행동 결과에 붙는 데일리·업적 알림(없으면 결과에 넣지 않는다) */
export type GoalsResult = {
  daily?: string[]; rewards?: Reward[]; allDone?: true; weekly?: true; achv?: { id: string; tier: number; gold: number }[]
  /** 계절 도감(v54): 이번에 새로 채운 제철 어종 수와 이번 주 진행, 다 채운 계절 */
  season?: { added: number; n: number; of: number; cleared?: Season }
}

/**
 * 데일리·업적 처리(설계 §4): 사건 → 통계 → 오늘 과제 진행·보상 → 업적 단계 지급 → 오늘 과제가 없으면 뽑기.
 * 업적 골드는 행동 gold에 합치지 않고 rewardGold로 따로 낸다(활동 한도 밖 reason reward, 밸리 경제 최종 검토 R14).
 * 뽑기를 맨 뒤에 서버 난수로 해서 행동의 낚시 판정 난수 순서를 바꾸지 않는다.
 */
function withGoals(prev: State, r: { state: State; result?: unknown; gold?: number; baseGold?: number }, action: unknown, ctx: Ctx): { state: State; result?: unknown; gold?: number; baseGold?: number; rewardGold?: number } {
  const events = goalEvents(prev, r.state, action, r.result, ctx.now)
  // 세이브는 migrate를 거쳐 들어오지만, 칸이 없는 상태(옛 시험 상태)도 빈 값으로 다룬다
  const s0: State = { ...r.state, econ: r.state.econ ?? newEcon(), gallery: r.state.gallery ?? newGallery(), stats: r.state.stats ?? newStats(), daily: r.state.daily ?? newDaily(), achv: r.state.achv ?? newAchv() }
  let state: State = events.length > 0 ? { ...s0, stats: applyStats(s0.stats, events, ctx.now) } : s0
  const d = progressDaily(state, events, ctx.now)
  state = d.state
  const sd = progressSeasonDex(state.seasonDex ?? newSeasonDex(), events, ctx.now)
  if (sd.added.length > 0) state = { ...state, seasonDex: sd.dex }
  const a = grantAchievements(state)
  state = ensureDaily(a.state, ctx.now, ctx.rng)
  const goals: GoalsResult = {
    ...(d.done.length > 0 ? { daily: d.done } : {}),
    ...(d.rewards.length > 0 ? { rewards: d.rewards } : {}),
    ...(d.allDone ? { allDone: true as const } : {}),
    ...(d.weekly ? { weekly: true as const } : {}),
    ...(a.got.length > 0 ? { achv: a.got } : {}),
    ...(sd.added.length > 0 ? { season: { added: sd.added.length, n: sd.dex.caught.length, of: SEASON_DEX[seasonOfWeek(sd.dex.week)].length, ...(sd.cleared ? { cleared: sd.cleared } : {}) } } : {}),
  }
  const hasGoals = Object.keys(goals).length > 0
  const result = hasGoals ? { ...(isObj(r.result) ? r.result : {}), goals } : r.result
  return {
    state,
    ...(result !== undefined ? { result } : {}),
    ...(r.gold !== undefined ? { gold: r.gold } : {}),
    ...(r.baseGold !== undefined ? { baseGold: r.baseGold } : {}),
    ...(a.gold > 0 ? { rewardGold: a.gold } : {}),
  }
}

export const logic: WorldLogic<State, Action, View> = {
  // 9: 고급 장비(5·6단계 낚싯대, 50·60칸 가방). 세이브 형식은 8과 같다
  // 10: 옷장(wardrobe·outfit, buyWear·wear). v9 세이브는 빈 옷장·기본 옷차림
  // 11: 신화 등급·버프 상태(buffs), 물때 자리(spot_closed)·지역 최소 낚싯대(need_rod) 확인
  // 12: 갯벌·늪지 지역과 어종 19종(신화 이무기). 세이브 형식은 11과 같다(migrate가 새 지역·어종 id를 알게 됨)
  // 13: 산정 호수·난파선 앞바다 지역과 어종 19종(신화 천지 백룡·용왕). 세이브 형식은 12와 같다
  // 14: 골드를 플랫폼 지갑으로(지갑 설계 §6). 세이브에서 gold를 빼고, 판매·구매는 apply의 gold 증감, view.gold는 지갑 잔액.
  //     v13 이하 세이브의 gold는 legacyGold로 한 번 옮긴다(LAST_GOLD_IN_SAVE)
  // 15: 판매 마릿수 감쇠(세이브 sold, 옛 세이브는 0마리)와 후반 가격 조정(설계 2026-11-25-fishing-sell-decay-design.md)
  // 16: 버리기(discard, 환경부담금). 세이브 형식은 15와 같다(설계 2026-11-25-fishing-brag-discard-design.md)
  // 19: 어종 확장 75종(같은 rng에서 추첨 결과가 달라진다). 세이브 형식은 18과 같다(설계 2026-11-25-fishing-species-expansion-design.md)
  // 20: 신발(shoesTier·buyShoes). 옛 세이브는 기본 장화(설계 2026-11-26-fishing-shoes-design.md)
  // 21: 여러 마리 버리기(discardMany). 세이브 형식은 20과 같다(설계 2026-11-26-fishing-discard-many-design.md)
  // 22: 내 섬 A단계(isle 지역, 세이브 isle, isleChoose, publicView). 옛 세이브는 isle null(설계 2026-11-25-my-island-design.md)
  // 23: 내 섬 B단계(개간·재료·작업대: gather·craft·clear, isle에 cleared·tools·mats·gathered). v22 섬은 기본값(설계 2026-11-26-my-isle-b-design.md)
  // 24: 내 섬 C단계(집: build·makeFurn·place·pickUp, isle에 house·furniture·placed, 지역 home). v23 섬은 집 0(설계 2026-11-26-my-isle-c-design.md)
  // 25: 내 섬 D단계(바깥 꾸미기: makeDeco·decorate·undecorate, isle에 decoBox·deco). v24 섬은 꾸미기 없음(설계 2026-11-26-my-isle-d-design.md)
  // 26: 물고기 id·출처(Fish.id·origin, nextFishId). v25 이하 개체는 legacy, 가방 → 냉장고 순서로 1부터. 행동은 id를 받으면 확인
  //     (경제 설계 2026-11-27-fishing-economy-design.md §4.2). 판매가·확률은 그대로
  // 27: 서버 싸움 시간 검사(챈 뒤 180초 넘은 성공은 놓침, 12초 넘은 퍼펙트는 일반), 경제 P1(econ: 어분·미끼·연구 해금·대상별 보장, cast의 bait·target, grind·makeBait·buyLicense, recatch 판매가 50%)과
  //     지역 가격 보정(섬·갯벌·산정 호수 일반 50종), 경제 P2(gallery: 기증·전시·재료·포션·확장, Fish.bonus).
  //     새 행동은 research.ts 기능 플래그가 켜져야 동작(경제 설계 r4)
  // 28: 연구 낚시 대상 입질 확률 전설 3% → 1.5%, 신화 1% → 0.75%(보장 50·100번은 그대로). 세이브 형식은 27과 같다
  // 29: makeBait의 count(미끼 여러 개 한 번에, 최대 MAX_BAIT_BATCH). count 없으면 1개로 28과 같다. 세이브 형식은 28과 같다
  // 30: 자동 어분(econ.autoMeal, setAutoMeal). 기준 판매가 이하 일반 물고기는 잡는 순간 어분, 처음 잡은 어종·최대 크기 갱신은 가방에.
  //     autoMeal이 없는 v29 세이브는 그대로(꺼짐)
  // 31: 데일리 과제·업적(stats·daily·achv, dailyOpen·dailyReroll·setTitle, 업적 골드). v30 세이브는 도감·기증·전시로 통계를 소급하고
  //     다음 행동에 업적 단계를 한꺼번에 지급한다(설계 2026-11-28-fishing-daily-achievements-design.md)
  // 32: 첫 집 재료 인하(나무 20·돌 12)와 초승달 섬 둘째 철광(c15)을 5구역 → 4구역 칸으로 옮김. 자원 칸 id는 순서 번호라 그대로고
  //     세이브 형식도 31과 같다(농장 설계 2026-12-04-personal-farm-design.md §6)
  // 33: 개인 농장 밭·출하(세이브 farm, farmStart·farmPlant·farmHarvest·farmSell·farmBuySeeds, 판매는 baseGold). v32 세이브는 farm null.
  //     행동은 research.ts FARM_FLAGS.farm이 켜져야 동작(개인 농장 설계 2026-12-04-personal-farm-design.md)
  // 34: 농장 시설 짓기(farmBuild: 시설 JWD는 지갑, 재료는 섬 mats, 밭 12·18칸은 plots 확장). 투자액에 지은 시설 합산, 기록 farm_built. 세이브 형식은 33과 같다
  // 35: 농장 가축(farmBuyAnimal·farmTend: 사기·거두기·먹이 주기, 먹이값은 지갑에서 gold 음수). 세이브 형식은 34와 같다
  // 36: 농장 가공 설비(farmMachine: 요리·사료 2칸 대기열, 수수료는 지갑에서 gold 음수). 세이브 형식은 35와 같다(queues·feed는 33부터 있음)
  // 37: 광산(세이브 mine, mineRepair·mineDescend·mineDig·mineSellGems)과 섬 재료 수정·금광석, 도구 4단계. v36 세이브는 mine null·새 재료 0. 행동은 MINE_FLAGS.mine이 켜져야 동작(광산 설계 2026-12-04-mine-design.md)
  // 38: 광산 철광석 바위는 곡괭이 단계와 상관없이 1개(2026-12-05). 세이브 형식 변화 없음
  // 39: 마을 금고 후원 칭호(patron-1~3)·기념 등불·후원자 조끼(ctx.donated 문턱). 세이브 형식 변화 없음
  // 40: 폐광 개편 — 돌바위 자리 3분의 2가 버팀목 더미(timber → 나무), 돌·버팀목은 곡괭이 단계와 상관없이 1개. 이미 길(꽃) 칸에 돌길(꽃밭)은
  //     못 놓고, 그렇게 놓여 있던 것은 migrate의 꾸미기 다시 놓기가 보관함으로 돌린다. 세이브 형식 변화 없음(설계 2026-12-07-abandoned-mine-design.md)
  // 41: 폐광 15층(층당 바위 9~12, 버팀목 더미 없음, 곡괭이 구간 1~5/6~10/11~15, 호수 5·10·15층). migrate는 mine.deepest를
  //     ceil(d/2)(최대 15)로, 그날 캔 폐광 기록은 비운다. 섬 자원 칸·gather를 없애고 숲 벌목 chop(나무 31그루, KST 하루 한 번,
  //     도끼 단계만큼)을 더한다. isle.gathered는 오늘 벤 나무 id가 되고 옛 기록은 비운다(설계 2026-12-07-resource-roles-design.md)
  // 42: 폐광 탐험 — 40층 무작위 층·체력·폭탄(mineEnter·mineHit·mineBomb·mineDown·mineLeave·mineCraftBomb), migrate는 깊이를 곡괭이 구간 비례로 옮기고 그날 캔 기록을 버린다(설계 2026-12-08-mine-explore-design.md)
  // 43: 판매 마릿수 감쇠 첫 구간 150 → 200마리(SELL_DECAY 200·350·500). 세이브 형식 변화 없음
  // 44: 폐광 층 입장(mineEnter, 입구·엘리베이터)에 체력 1(ENTER_ENERGY). 사다리·구멍·이어 하기·나가기는 공짜. 세이브 형식 변화 없음
  // 45: 여러 칸 가구·꾸미기(침대 1×2·탁자 2×1·벤치 2×1·분수 2×2, home FURN_SPAN·deco DECO_SPAN). 놓기·치우기는 덮은 칸 어디서나, migrate는 옛 1칸 자리를 덮는 첫 놓을 자리로 옮기고 안 되면 보관함으로
  // 47: 집·작업대 옮기기(moveHouse 5,000 JWD·moveBench, 세이브 isle.housePos·benchPos), 꾸미기 잔디밭(lawn)·돌길(stonePath) 추가, 옛 돌길(path)은 이름이 흙길
  // 46: 내 섬 집 칸을 3×2에서 5×3으로 키움(문 18×28픽셀, 작업대 한 칸 오른쪽). 새 집 칸에 놓였던 꾸미기는 migrate(replayDeco)가 보관함으로
  // 48: 냉장고 늘리기(buyFridge, 세이브 fridgeTier: 1만 JWD 20칸·3만 30칸·10만 40칸). 옛 세이브는 1단계 15칸, 투자액에 더한다
  // 49: 농장 이랑이 2줄씩 열린다(처음 12칸, field12 24칸, field18 36칸, 무 씨앗 12개). 작물 잠금도 12·24·36칸. migrateFarm이 옛 밭을 앞에 두고 빈 칸을 붙인다
  // 50: 돌려 놓기(place·decorate의 rot 1, 세이브 placed·deco의 rot). 침대 2×1·탁자 1×2·벤치 1×2로도 놓는다. 옛 세이브는 그대로(rot 없음).
  //     도면 편집의 옮기기 moveDeco·moveFurn(놓인 물건을 한 번에 다른 칸·돌림으로)
  // 51: 벌목 미니게임 — 31그루가 KST 날짜마다 하나씩 돌아가며 켜지고(chop.ts treeOfDay), chop은 입력 기록 log를 받아 서버가 다시 돌린다
  //     (chopGame.ts: 30초, 점점 빨리 주는 기력, 잘못 베면 0.5초 멈칫). 나무 = min(35, ⌊벤 횟수 × 35/100⌋) × 도끼 단계, 넘친 몫은 버린다.
  //     데일리 d-gather는 벤 횟수, 업적 자원 캐기는 기본 나무 수만큼 센다. 세이브 형식 변화 없음(isle.gathered는 그날 나무 id 하나)
  // 52: 날씨 개편 — 게임 하루마다 맑음·비였던 날씨가 실제 몇 분~수십 분 이어지는 9종(+무지개) 사슬(clock.ts weatherDay). 어종·과제의
  //     날씨 조건은 날씨 하나 또는 묶음(맑은 날·비·눈·궂은 날). 옛 '비' 조건은 비·눈, 좁은 시간대 전설 8종은 날씨 조건(무지개 청새치는 무지개, ×3).
  //     흐림은 입질 대기 ×0.9, 뇌우는 전설 ×1.5(WEATHER_FX). 세이브 형식 변화 없음(던질 때 저장한 옛 sun·rain 조건은 그대로 읽는다)
  // 53: 제철 개편 — 고급 자리마다 제철 희귀를 계절·날씨로 묶고 나오는 동안 등급 안 가중치 boost(×2~4, pickBoosted).
  //     아로와나 겨울(섞임 싸움), 자치 봄·가을, 피라루쿠 여름, 투구게 가을, 귀상어 여름, 참다랑어 가을·겨울, 톱상어 비·눈, 만새기 맑음,
  //     황복 ×2, 칠성장어·대왕오징어는 밤 조건 뺌. 값도 함께 조정. 늘 나오는 희귀 6종(디스커스·은연어·보우핀·민어·돛새치·줄가자미) 추가.
  //     세이브 형식 변화 없음
  // 54: 계절 도감(seasonDex.ts, 세이브 seasonDex) — 계절 주마다 그 계절 제철 어종을 다 낚으면 계절 칭호(season-*)·계절 꾸미기
  //     (벚나무·파라솔·단풍나무·눈사람). 데일리 「제철 낚기」(d-season), 업적 「여러 날씨에서 낚기」(a-weathers)·숨은 업적 「번개를 낚은 자」
  //     (h-thunder-legend, 통계 weathers). 데일리 뽑기 후보가 늘어 같은 난수의 과제가 달라진다
  // 55: v54 계절 기록을 보존하며 3D 얼굴을 공개 캐릭터 기록에 반영한다.
  // 56: 안개 계곡·등대 갯바위·유빙 바다 및 전설 전시 3종. 기존 세이브의 해금과 전시는 그대로 둔다.
  // 57: 전설·신화 색상 변형(가방·냉장고 개체, 도감 누적 기록, 전시관 색 선택). 이전 기록은 일반색으로 유지한다.
  // 58: 벌목 후 데일리 발급·교체 제외, 신규 지역 보상은 제작에 쓰이는 재료로 전환. 이전 저장분도 같은 방식으로 복원.
  version: 58,
  wallet: true,
  init,
  migrate,
  legacyGold,
  // action은 네트워크에서 온 JSON이라 unknown으로 다루고 필드마다 검증한다.
  apply(state0, action: unknown, ctx) {
    // Optional appearance preference on v51 saves. Editing a face never
    // advances a daily goal, settles energy or grants a wearable.
    if (isObj(action) && action.type === 'setFace') {
      if (!isFaceCode(action.code)) return { error: 'bad_action' }
      return { state: { ...state0, faceCode: action.code } }
    }
    // 전시 색상 변경은 무료이며 게임 진행이나 과제 보상을 건드리지 않는다.
    if (isObj(action) && action.type === 'setExhibitShiny') {
      if (!featureOn('exhibit')) return { error: 'feature_off' }
      const { species, shiny } = action
      if (typeof species !== 'string' || !SPECIAL_IDS.includes(species) || typeof shiny !== 'boolean') return { error: 'bad_action' }
      if (!state0.gallery.exhibits.includes(species) || !state0.dex[species]?.shinyCount) return { error: 'not_discovered' }
      return { state: { ...state0, gallery: exhibitColor(state0.gallery, species, shiny) } }
    }
    // migrate가 남긴 폐광 체력 표시(시계 없음)는 행동 하나에 그 시각 하루치로 바꾼다(mine/actions.ts ENERGY_UNSET_AT)
    const state = state0.mine && state0.mine.energy.at < 0 ? { ...state0, mine: settleEnergy(state0.mine, ctx.now) } : state0
    const r = applyAction(state, action, ctx)
    if ('error' in r) return r
    const g = withGoals(state, r, action, ctx)
    // 행동으로 업적 조건을 채웠으면(잡기·과제 깨기 등) 그 자리에서 옷을 저장한다
    return { ...g, state: grantEarned(g.state, ctx.donated ?? 0) }
  },
  view: (state, ctx): View => {
    // 다음 물고기 번호는 화면에 필요 없다
    const { nextFishId: _next, ...rest } = state
    // 폐광은 숨은 사다리 칸·틀 번호를 빼고 체력은 지금 값(mine/actions.ts mineView)
    return { ...rest, gold: ctx.gold, pending: state.pending && pendingView(state.pending), mine: state.mine && mineView(state.mine, ctx.now) }
  },
  records,
  // 공개 캐릭터 기록. 기존 옷차림 키는 그대로 두고 선택한 외형만 덧붙인다.
  avatar: (state) => JSON.stringify({
    ...state.outfit,
    ...(state.achv?.title ? { title: titleText(state.achv.title) } : {}),
    ...(isFaceCode(state.faceCode) ? { faceCode: state.faceCode } : {}),
  }),
  previewData: (state) => ({
    [PREVIEW_AREAS_KEY]: state.areas.join(','),
    // 섬 모양:치운 구역 수(v23). 옛 값은 모양만이고 화면은 0으로 읽는다
    ...(state.isle ? { [PREVIEW_ISLE_KEY]: `${state.isle.layout}:${state.isle.cleared}:${state.isle.house}` } : {}),
  }),
  // 섬·전시관 구경(world visit): 장면에 보이는 외형만 공개한다.
  publicView: (state) => ({
    isle: state.isle && { layout: state.isle.layout, cleared: state.isle.cleared, house: state.isle.house, placed: state.isle.placed, deco: state.isle.deco, ...(state.isle.housePos ? { housePos: state.isle.housePos } : {}), ...(state.isle.benchPos ? { benchPos: state.isle.benchPos } : {}) },
    outfit: state.outfit,
    // 섬 시설 외형(facility.ts). 남의 섬에서도 보이게
    facilities: ownedFacilities(state.gallery.projects),
    gallery: publicGallery(state.gallery),
  }),
  econInvest,
}

function isleChoose(state: State, a: Record<string, unknown>): Out {
  if (state.pending) return { error: 'busy' }
  if (state.isle) return { error: 'already_chosen' }
  const layout = ISLE_LAYOUTS.find((l) => l.id === a.layout)
  if (!layout) return { error: 'bad_layout' }
  return { state: { ...state, isle: newIsle(layout.id) } }
}

/** 숲 벌목(v51, chop.ts·chopGame.ts): 오늘의 나무에서 한 미니게임 입력 기록을 다시 돌려 나무를 준다 */
function chop(state: State, a: Record<string, unknown>, now: number): Out {
  if (state.pending) return { error: 'busy' }
  const r = chopTree(state.isle, a.id, a.log, now)
  return 'error' in r ? r : { state: { ...state, isle: r.isle }, result: { res: 'wood', n: r.n, base: r.base, cuts: r.cuts, misses: r.misses } }
}

/** 작업대에서 도구를 한 단계 올린다 */
function craft(state: State, a: Record<string, unknown>, gold: number): Out {
  if (state.pending) return { error: 'busy' }
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  if (!TOOL_IDS.includes(a.tool as ToolId)) return { error: 'bad_tool' }
  const tool = a.tool as ToolId
  if (!Number.isInteger(a.tier) || a.tier !== isle.tools[tool] + 1) return { error: 'bad_tier' }
  const cost = toolCost(a.tier as number)
  if (!cost) return { error: 'bad_tier' }
  if (a.price !== cost.gold) return { error: 'price_changed' }
  if (!hasMats(isle.mats, cost)) return { error: 'not_enough_mats' }
  if (gold < cost.gold) return { error: 'not_enough_gold' }
  return { state: { ...state, isle: { ...isle, tools: { ...isle.tools, [tool]: a.tier as number }, mats: minusMats(isle.mats, cost) } }, gold: -cost.gold }
}

/** 다음 구역 개간 */
function clearZone(state: State, a: Record<string, unknown>, gold: number): Out {
  if (state.pending) return { error: 'busy' }
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  if (!Number.isInteger(a.zone) || a.zone !== isle.cleared + 1 || isle.cleared >= ISLE_ZONES) return { error: 'bad_zone' }
  const k = a.zone as number
  const need = zoneNeeds(k)
  if (TOOL_IDS.some((t) => isle.tools[t] < need[t])) return { error: 'need_tool' }
  const cost = clearCost(k)
  if (a.price !== cost.gold) return { error: 'price_changed' }
  if (!hasMats(isle.mats, cost)) return { error: 'not_enough_mats' }
  if (gold < cost.gold) return { error: 'not_enough_gold' }
  // 새로 드러난 땅·자원 칸을 막는 꾸미기는 보관함으로(D)
  const { deco, decoBox } = replayDeco({ layout: isle.layout, cleared: k, house: isle.house, housePos: isle.housePos, benchPos: isle.benchPos }, isle.deco, isle.decoBox)
  return { state: { ...state, isle: { ...isle, cleared: k, mats: minusMats(isle.mats, cost), deco, decoBox } }, gold: -cost.gold, result: { cleared: k } }
}

/** 집을 한 단계 올린다 */
function build(state: State, a: Record<string, unknown>, gold: number): Out {
  if (state.pending) return { error: 'busy' }
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  if (!Number.isInteger(a.level) || a.level !== isle.house + 1 || isle.house >= HOUSE_MAX) return { error: 'bad_level' }
  const n = a.level as number
  if (isle.cleared < houseNeedsCleared(n)) return { error: 'need_clear' }
  const cost = houseCost(n)
  if (a.price !== cost.gold) return { error: 'price_changed' }
  if (!hasMats(isle.mats, cost)) return { error: 'not_enough_mats' }
  if (gold < cost.gold) return { error: 'not_enough_gold' }
  return { state: { ...state, isle: { ...isle, house: n, mats: minusMats(isle.mats, cost) } }, gold: -cost.gold, result: { house: n } }
}

/** 가구 하나를 만들어 보관함에 */
function makeFurn(state: State, a: Record<string, unknown>, gold: number): Out {
  if (state.pending) return { error: 'busy' }
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  const f = FURNITURE.find((x) => x.id === a.id)
  if (!f) return { error: 'bad_furn' }
  if ((isle.furniture[f.id] ?? 0) >= FURN_CAP) return { error: 'furn_full' }
  if (a.price !== f.cost.gold) return { error: 'price_changed' }
  if (!hasMats(isle.mats, f.cost)) return { error: 'not_enough_mats' }
  if (gold < f.cost.gold) return { error: 'not_enough_gold' }
  return {
    state: { ...state, isle: { ...isle, mats: minusMats(isle.mats, f.cost), furniture: { ...isle.furniture, [f.id]: (isle.furniture[f.id] ?? 0) + 1 } } },
    gold: -f.cost.gold,
  }
}

/** 보관함 가구를 집 안 칸에 놓는다 */
function placeFurn(state: State, a: Record<string, unknown>): Out {
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  if (isle.house < 1) return { error: 'no_house' }
  if (!isFurnId(a.id)) return { error: 'bad_furn' }
  const id = a.id
  if ((isle.furniture[id] ?? 0) < 1) return { error: 'no_furn' }
  if (isle.placed.length >= ROOM_MAX) return { error: 'room_full' }
  if (a.rot !== undefined && a.rot !== 0 && !(a.rot === 1 && FURN_ROTATES.has(id))) return { error: 'bad_rot' }
  const rot = rotOf(a.rot, true)
  if (!Number.isInteger(a.tx) || !Number.isInteger(a.ty) || !canPlace(isle.house, isle.placed, a.tx as number, a.ty as number, id, rot)) return { error: 'bad_spot' }
  const furniture = { ...isle.furniture, [id]: (isle.furniture[id] ?? 0) - 1 }
  if (furniture[id] === 0) delete furniture[id]
  return { state: { ...state, isle: { ...isle, furniture, placed: [...isle.placed, { id, tx: a.tx as number, ty: a.ty as number, ...(rot ? { rot } : {}) }] } } }
}

/** 집 안 칸의 가구를 보관함으로 */
function pickUp(state: State, a: Record<string, unknown>): Out {
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  const hit = Number.isInteger(a.tx) && Number.isInteger(a.ty) ? furnAt(isle.placed, a.tx as number, a.ty as number) : undefined
  const i = hit ? isle.placed.indexOf(hit) : -1
  if (i < 0) return { error: 'no_furn_here' }
  const id = isle.placed[i].id
  if ((isle.furniture[id] ?? 0) >= FURN_CAP) return { error: 'furn_full' }
  return { state: { ...state, isle: { ...isle, placed: isle.placed.filter((_, j) => j !== i), furniture: { ...isle.furniture, [id]: (isle.furniture[id] ?? 0) + 1 } } } }
}

/** 바깥 꾸미기 하나를 만들어 보관함에 */
function makeDeco(state: State, a: Record<string, unknown>, gold: number, donated: number): Out {
  if (state.pending) return { error: 'busy' }
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  const d = DECOS.find((x) => x.id === a.id)
  if (!d) return { error: 'bad_deco' }
  if (d.id === 'memorialLamp' && donated < LAMP_NEED) return { error: 'need_vault_gift' }
  if (!seasonDecoOk(state.seasonDex, d.id)) return { error: 'need_season_dex' }
  if ((isle.decoBox[d.id] ?? 0) >= FURN_CAP) return { error: 'deco_full' }
  if (a.price !== d.cost.gold) return { error: 'price_changed' }
  if (!hasMats(isle.mats, d.cost)) return { error: 'not_enough_mats' }
  if (gold < d.cost.gold) return { error: 'not_enough_gold' }
  return {
    state: { ...state, isle: { ...isle, mats: minusMats(isle.mats, d.cost), decoBox: { ...isle.decoBox, [d.id]: (isle.decoBox[d.id] ?? 0) + 1 } } },
    gold: -d.cost.gold,
  }
}

/** 보관함 꾸미기를 섬 칸에 놓는다 */
function decorate(state: State, a: Record<string, unknown>): Out {
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  if (!isDecoId(a.id)) return { error: 'bad_deco' }
  const id = a.id
  if ((isle.decoBox[id] ?? 0) < 1) return { error: 'no_deco' }
  if (isle.deco.length >= DECO_MAX) return { error: 'isle_full' }
  if (a.rot !== undefined && a.rot !== 0 && !(a.rot === 1 && DECO_ROTATES.has(id))) return { error: 'bad_rot' }
  const rot = rotOf(a.rot, true)
  if (!Number.isInteger(a.tx) || !Number.isInteger(a.ty) || !canDecorate(isle, a.tx as number, a.ty as number, id, rot)) return { error: 'bad_spot' }
  const decoBox = { ...isle.decoBox, [id]: (isle.decoBox[id] ?? 0) - 1 }
  if (decoBox[id] === 0) delete decoBox[id]
  return { state: { ...state, isle: { ...isle, decoBox, deco: [...isle.deco, { id, tx: a.tx as number, ty: a.ty as number, ...(rot ? { rot } : {}) }] } } }
}

/** 집을 옮긴다(v47): (tx, ty)는 집 5×3칸의 왼쪽 위 칸. HOUSE_MOVE_COST JWD */
function moveHouse(state: State, a: Record<string, unknown>, gold: number): Out {
  if (state.pending) return { error: 'busy' }
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  if (a.price !== HOUSE_MOVE_COST) return { error: 'price_changed' }
  if (!Number.isInteger(a.tx) || !Number.isInteger(a.ty)) return { error: 'bad_spot' }
  const housePos = { tx: a.tx as number, ty: a.ty as number }
  if (!canMoveTo(isle, { house: housePos })) return { error: 'bad_spot' }
  if (gold < HOUSE_MOVE_COST) return { error: 'not_enough_gold' }
  return { state: { ...state, isle: { ...isle, housePos } }, gold: -HOUSE_MOVE_COST }
}

/** 작업대를 옮긴다(v47, 공짜) */
function moveBench(state: State, a: Record<string, unknown>): Out {
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  if (!Number.isInteger(a.tx) || !Number.isInteger(a.ty)) return { error: 'bad_spot' }
  const benchPos = { tx: a.tx as number, ty: a.ty as number }
  if (!canMoveTo(isle, { bench: benchPos })) return { error: 'bad_spot' }
  return { state: { ...state, isle: { ...isle, benchPos } } }
}

/** 섬 칸의 꾸미기를 보관함으로 */
function undecorate(state: State, a: Record<string, unknown>): Out {
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  const hit = Number.isInteger(a.tx) && Number.isInteger(a.ty) ? decoAt(isle.deco, a.tx as number, a.ty as number) : undefined
  const i = hit ? isle.deco.indexOf(hit) : -1
  if (i < 0) return { error: 'no_deco_here' }
  const id = isle.deco[i].id
  if ((isle.decoBox[id] ?? 0) >= FURN_CAP) return { error: 'deco_full' }
  return { state: { ...state, isle: { ...isle, deco: isle.deco.filter((_, j) => j !== i), decoBox: { ...isle.decoBox, [id]: (isle.decoBox[id] ?? 0) + 1 } } } }
}

/**
 * 놓인 꾸미기·가구를 옮긴다(v50, 도면 편집): (fx, fy)를 덮는 물건을 빼고 (tx, ty)에 rot으로 다시 놓을 수 있으면 한 번에 옮긴다.
 * 못 놓으면 bad_spot이고 아무것도 바뀌지 않는다(보관함을 거치지 않으므로 보관함이 가득해도 된다)
 */
function moveDeco(state: State, a: Record<string, unknown>): Out {
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  const hit = Number.isInteger(a.fx) && Number.isInteger(a.fy) ? decoAt(isle.deco, a.fx as number, a.fy as number) : undefined
  if (!hit) return { error: 'no_deco_here' }
  if (a.rot !== undefined && a.rot !== 0 && !(a.rot === 1 && DECO_ROTATES.has(hit.id))) return { error: 'bad_rot' }
  const rot = rotOf(a.rot, true)
  const rest = isle.deco.filter((d) => d !== hit)
  if (!Number.isInteger(a.tx) || !Number.isInteger(a.ty) || !canDecorate({ ...isle, deco: rest }, a.tx as number, a.ty as number, hit.id, rot)) return { error: 'bad_spot' }
  const moved: DecoPlaced = { id: hit.id, tx: a.tx as number, ty: a.ty as number, ...(rot ? { rot } : {}) }
  return { state: { ...state, isle: { ...isle, deco: isle.deco.map((d) => (d === hit ? moved : d)) } } }
}

function moveFurn(state: State, a: Record<string, unknown>): Out {
  const isle = state.isle
  if (!isle) return { error: 'no_isle' }
  const hit = Number.isInteger(a.fx) && Number.isInteger(a.fy) ? furnAt(isle.placed, a.fx as number, a.fy as number) : undefined
  if (!hit) return { error: 'no_furn_here' }
  if (a.rot !== undefined && a.rot !== 0 && !(a.rot === 1 && FURN_ROTATES.has(hit.id))) return { error: 'bad_rot' }
  const rot = rotOf(a.rot, true)
  const rest = isle.placed.filter((p) => p !== hit)
  if (!Number.isInteger(a.tx) || !Number.isInteger(a.ty) || !canPlace(isle.house, rest, a.tx as number, a.ty as number, hit.id, rot)) return { error: 'bad_spot' }
  const moved: Placed = { id: hit.id, tx: a.tx as number, ty: a.ty as number, ...(rot ? { rot } : {}) }
  return { state: { ...state, isle: { ...isle, placed: isle.placed.map((p) => (p === hit ? moved : p)) } } }
}

/** 일반 물고기 → 어분(P1, 플래그 bait). 잠긴·전설·신화는 안 된다. 하나라도 틀리면 아무것도 갈지 않는다 */
function grind(state: State, a: Record<string, unknown>): Out {
  if (!featureOn('bait')) return { error: 'feature_off' }
  if (!Array.isArray(a.items) || a.items.length === 0 || a.items.length > state.bag.length) return { error: 'bad_action' }
  const picked = new Set<number>()
  for (const it of a.items as unknown[]) {
    if (!isObj(it) || !validIndex(it.index, state.bag.length) || picked.has(it.index)) return { error: 'bad_action' }
    const f = state.bag[it.index]
    if (!sameId(it.id, f)) return { error: 'bag_changed' }
    if (f.locked) return { error: 'locked' }
    if (!isOrdinary(f.species)) return { error: 'not_ordinary' }
    picked.add(it.index)
  }
  return {
    state: { ...state, bag: state.bag.filter((_, j) => !picked.has(j)), econ: { ...state.econ, meal: state.econ.meal + picked.size } },
    result: { meal: picked.size },
  }
}

/** 자동 어분 기준(v30, 플래그 bait): 1..AUTO_MEAL_MAX 정수 G, null이면 끈다 */
function setAutoMeal(state: State, a: Record<string, unknown>): Out {
  if (!featureOn('bait')) return { error: 'feature_off' }
  if (a.price === null) {
    const { autoMeal: _off, ...econ } = state.econ
    return { state: { ...state, econ } }
  }
  const p = a.price
  if (typeof p !== 'number' || !Number.isInteger(p) || p < 1 || p > AUTO_MEAL_MAX) return { error: 'bad_action' }
  return { state: { ...state, econ: { ...state.econ, autoMeal: p } } }
}

/** 미끼 만들기(P1): count개(없으면 1, v29). 모자라면 하나도 만들지 않는다. 집어는 플래그 bait, 전설·신화는 research + 연구 해금 + 그 등급 발견 */
function makeBait(state: State, a: Record<string, unknown>, gold: number): Out {
  if (typeof a.kind !== 'string' || !BAIT_KINDS.includes(a.kind as BaitKind)) return { error: 'bad_action' }
  const kind = a.kind as BaitKind
  if (!featureOn(kind === 'attractor' ? 'bait' : 'research')) return { error: 'feature_off' }
  const r = BAIT_RECIPES[kind]
  const n = a.count === undefined ? 1 : a.count
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_BAIT_BATCH) return { error: 'bad_action' }
  if (a.price !== r.gold) return { error: 'price_changed' }
  if (kind !== 'attractor') {
    if (!state.econ.license) return { error: 'no_license' }
    if (!state.legends.some((id) => speciesById(id).rarity === kind)) return { error: 'not_discovered' }
  }
  if (state.econ.meal < r.meal * n) return { error: 'no_meal' }
  if (gold < r.gold * n) return { error: 'not_enough_gold' }
  const econ: Econ = { ...state.econ, meal: state.econ.meal - r.meal * n, baits: { ...state.econ.baits, [kind]: state.econ.baits[kind] + n } }
  return { state: { ...state, econ }, gold: -r.gold * n }
}

/** 연구 해금(P1, 플래그 research): 계정당 한 번, 전설 1종 이상 발견 */
function buyLicense(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!featureOn('research')) return { error: 'feature_off' }
  if (state.econ.license) return { error: 'owned' }
  if (a.price !== LICENSE_PRICE) return { error: 'price_changed' }
  if (!state.legends.some((id) => speciesById(id).rarity === 'legend')) return { error: 'need_legend' }
  if (gold < LICENSE_PRICE) return { error: 'not_enough_gold' }
  return { state: { ...state, econ: { ...state.econ, license: true } }, gold: -LICENSE_PRICE }
}

/** 재포획 기증(P2, 플래그 exhibit): 연구로 다시 잡은 전설·신화 1마리를 그 어종 전시 준비에 귀속(되팔 수 없다) */
function donate(state: State, a: Record<string, unknown>): Out {
  if (!featureOn('exhibit')) return { error: 'feature_off' }
  if (!validIndex(a.index, state.bag.length)) return { error: 'bad_action' }
  const f = state.bag[a.index]
  if (!sameId(a.id, f)) return { error: 'bag_changed' }
  if (f.origin !== 'recatch') return { error: 'not_recatch' }
  const g = state.gallery
  if (g.exhibits.includes(f.species)) return { error: 'exhibited' }
  const n = g.donated[f.species] ?? 0
  if (n >= DONATE_NEED) return { error: 'donated_full' }
  const i = a.index
  return {
    state: { ...state, bag: state.bag.filter((_, j) => j !== i), gallery: { ...g, donated: { ...g.donated, [f.species]: n + 1 } } },
    result: { donated: n + 1 },
  }
}

/** 영구 전시(P2): 최초 발견 + 기증 2마리 + 전시료(전설 10만·신화 25만) */
function exhibit(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!featureOn('exhibit')) return { error: 'feature_off' }
  if (typeof a.species !== 'string' || !SPECIAL_IDS.includes(a.species)) return { error: 'bad_action' }
  const id = a.species
  const g = state.gallery
  if (g.exhibits.includes(id)) return { error: 'exhibited' }
  if (!state.legends.includes(id)) return { error: 'not_discovered' }
  if ((g.donated[id] ?? 0) < DONATE_NEED) return { error: 'need_donation' }
  const fee = exhibitFee(id)!
  if (a.price !== fee) return { error: 'price_changed' }
  if (gold < fee) return { error: 'not_enough_gold' }
  const { [id]: _d, ...donated } = g.donated
  const gallery = { ...g, donated, exhibits: [...g.exhibits, id] }
  return { state: { ...state, gallery: state.dex[id]?.shinyCount ? exhibitColor(gallery, id, true) : gallery }, gold: -fee }
}

/** 받침대 순서로 중복 없이 저장한다. 일반색만 전시하면 추가 필드를 남기지 않는다. */
function exhibitColor(g: Gallery, id: string, shiny: boolean): Gallery {
  const { shinyExhibits: selected = [], ...rest } = g
  const shinyExhibits = g.exhibits.filter((s) => s === id ? shiny : selected.includes(s))
  return shinyExhibits.length ? { ...rest, shinyExhibits } : rest
}

/** 지역 재료 추출(P2, 플래그 alchemy, 첫 신화 전시 뒤): 일반 물고기 → 그 지역 재료 1·2·3 */
function extract(state: State, a: Record<string, unknown>): Out {
  if (!featureOn('alchemy')) return { error: 'feature_off' }
  if (!stageB(state.gallery)) return { error: 'need_mythic_exhibit' }
  if (!Array.isArray(a.items) || a.items.length === 0 || a.items.length > state.bag.length) return { error: 'bad_action' }
  const picked = new Set<number>()
  const mats: Gallery['mats'] = { ...state.gallery.mats }
  for (const it of a.items as unknown[]) {
    if (!isObj(it) || !validIndex(it.index, state.bag.length) || picked.has(it.index)) return { error: 'bad_action' }
    const f = state.bag[it.index]
    if (!sameId(it.id, f)) return { error: 'bag_changed' }
    if (f.locked) return { error: 'locked' }
    const y = extractYield(f.species)
    if (!y) return { error: 'not_ordinary' }
    if ((mats[y.area] ?? 0) + y.n > MAT_MAX) return { error: 'mats_full' }
    mats[y.area] = (mats[y.area] ?? 0) + y.n
    picked.add(it.index)
  }
  return { state: { ...state, bag: state.bag.filter((_, j) => !picked.has(j)), gallery: { ...state.gallery, mats } }, result: { mats } }
}

/** 포션 만들어 바로 마시기(P2, B단계 1병 10분): 같은 포션은 시간만 늘어 최대 20분 */
function brew(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!featureOn('alchemy')) return { error: 'feature_off' }
  if (!stageB(state.gallery)) return { error: 'need_mythic_exhibit' }
  if (typeof a.potion !== 'string' || !POTION_IDS.includes(a.potion as PotionId)) return { error: 'bad_action' }
  const id = a.potion as PotionId
  if (a.alt !== undefined && (a.alt !== true || id !== 'calm')) return { error: 'bad_action' }
  if (a.adv !== undefined && a.adv !== true) return { error: 'bad_action' }
  const g = state.gallery
  // C단계 제작법(기본 13종 전시 뒤): 3병을 보관함에 넣는다(마시기는 drink)
  if (a.adv === true) {
    if (!stageC(g)) return { error: 'need_all_exhibits' }
    const r = a.alt === true ? ADV_CALM_ALT : ADV_POTIONS[id]
    if (a.price !== r.gold) return { error: 'price_changed' }
    if ((g.stock[id] ?? 0) + ADV_DOSES > STOCK_MAX) return { error: 'stock_full' }
    if (!hasAreaMats(g.mats, r.mats)) return { error: 'not_enough_mats' }
    if (gold < r.gold) return { error: 'not_enough_gold' }
    return { state: { ...state, gallery: { ...g, mats: minusAreaMats(g.mats, r.mats), stock: { ...g.stock, [id]: (g.stock[id] ?? 0) + ADV_DOSES } } }, gold: -r.gold }
  }
  const r = a.alt === true ? CALM_ALT : POTIONS[id]
  if (a.price !== r.gold) return { error: 'price_changed' }
  if ((g.potions[id] ?? 0) + POTION_MS > potionCap(g)) return { error: 'potion_full' }
  if (!hasAreaMats(g.mats, r.mats)) return { error: 'not_enough_mats' }
  if (gold < r.gold) return { error: 'not_enough_gold' }
  return {
    state: {
      ...state,
      gallery: { ...g, mats: minusAreaMats(g.mats, r.mats), potions: { ...g.potions, [id]: (g.potions[id] ?? 0) + POTION_MS }, goldBudget: g.goldBudget + (id === 'gold' ? GOLD_BUDGET : 0) },
    },
    gold: -r.gold,
  }
}

/** C단계 병 마시기(P3): 20분, 같은 포션 최대 40분. 금전은 병당 예산 6,000G */
function drink(state: State, a: Record<string, unknown>): Out {
  if (!featureOn('alchemy')) return { error: 'feature_off' }
  if (typeof a.potion !== 'string' || !POTION_IDS.includes(a.potion as PotionId)) return { error: 'bad_action' }
  const id = a.potion as PotionId
  const g = state.gallery
  if ((g.stock[id] ?? 0) < 1) return { error: 'no_potion' }
  if ((g.potions[id] ?? 0) + ADV_DOSE_MS > potionCap(g)) return { error: 'potion_full' }
  const left = (g.stock[id] ?? 0) - 1
  const { [id]: _s, ...rest } = g.stock
  return {
    state: {
      ...state,
      gallery: { ...g, stock: left > 0 ? { ...rest, [id]: left } : rest, potions: { ...g.potions, [id]: (g.potions[id] ?? 0) + ADV_DOSE_MS }, goldBudget: g.goldBudget + (id === 'gold' ? ADV_GOLD_BUDGET : 0) },
    },
  }
}

/** 완료 후 목표 사기(P4, 기본 13종 전시 뒤): 테마 부품·시설, r4 가격·재료. 영구 소유 */
function buyProject(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!featureOn('exhibit')) return { error: 'feature_off' }
  if (!stageC(state.gallery)) return { error: 'need_all_exhibits' }
  const p = typeof a.id === 'string' ? projectById(a.id) : undefined
  if (!p) return { error: 'bad_action' }
  const g = state.gallery
  if (g.projects.includes(p.id)) return { error: 'already_owned' }
  if (a.price !== p.gold) return { error: 'price_changed' }
  if (!hasAreaMats(g.mats, p.mats)) return { error: 'not_enough_mats' }
  if (gold < p.gold) return { error: 'not_enough_gold' }
  return { state: { ...state, gallery: { ...g, mats: minusAreaMats(g.mats, p.mats), projects: [...g.projects, p.id] } }, gold: -p.gold }
}

/** 테마 적용(P4, 무료): 그 테마 배경을 가졌을 때. null이면 기본 */
function setTheme(state: State, a: Record<string, unknown>): Out {
  if (!featureOn('exhibit')) return { error: 'feature_off' }
  if (a.theme !== null && !(typeof a.theme === 'string' && THEMES.some((t) => t.id === a.theme))) return { error: 'bad_action' }
  const theme = a.theme as ThemeId | null
  if (theme && !state.gallery.projects.includes(`${theme}-bg`)) return { error: 'not_owned' }
  return { state: { ...state, gallery: { ...state.gallery, theme } } }
}

/** 전시관 확장(P2, r4 가격): 첫 신화 전시 뒤, 앞 단계 다음. 6지역 재료를 그 단계 양만큼 */
function expand(state: State, a: Record<string, unknown>, gold: number): Out {
  if (!featureOn('exhibit')) return { error: 'feature_off' }
  if (!stageB(state.gallery)) return { error: 'need_mythic_exhibit' }
  const g = state.gallery
  if (a.stage !== g.expansions + 1 || g.expansions >= EXPANSIONS.length) return { error: 'bad_tier' }
  const e = EXPANSIONS[g.expansions]
  if (a.price !== e.gold) return { error: 'price_changed' }
  const need = expansionMats(g.expansions + 1)
  if (!hasAreaMats(g.mats, need)) return { error: 'not_enough_mats' }
  if (gold < e.gold) return { error: 'not_enough_gold' }
  return { state: { ...state, gallery: { ...g, mats: minusAreaMats(g.mats, need), expansions: g.expansions + 1 } }, gold: -e.gold }
}

function applyAction(state: State, action: unknown, ctx: Ctx): Out {
  if (!isObj(action)) return { error: 'bad_action' }
  switch (action.type) {
    case 'cast':
      return cast(state, action, ctx)
    case 'hook':
      return hook(state, ctx.now)
    case 'resolve':
      return resolve(state, action, ctx)
    case 'sell':
      return sell(state, ctx.now)
    case 'lock':
      return lock(state, action)
    case 'store':
      return store(state, action)
    case 'takeOut':
      return takeOut(state, action)
    case 'discard':
      return discard(state, action, ctx.gold)
    case 'discardMany':
      return discardMany(state, action, ctx.gold)
    case 'buyRod':
      return buyRod(state, action, ctx.gold)
    case 'buyBag':
      return buyBag(state, action, ctx.gold)
    case 'buyShoes':
      return buyShoes(state, action, ctx.gold)
    case 'buyFridge':
      return buyFridge(state, action, ctx.gold)
    case 'buyTackle':
      return buyTackle(state, action, ctx.gold)
    case 'equip':
      return equip(state, action)
    case 'unlockArea':
      return unlockArea(state, action, ctx.gold)
    case 'teleport':
      return teleport(state, action, ctx.gold)
    case 'buyWear':
      return buyWear(state, action, ctx.gold)
    case 'wear':
      return wear(state, action)
    case 'isleChoose':
      return isleChoose(state, action)
    case 'chop':
      return chop(state, action, ctx.now)
    case 'craft':
      return craft(state, action, ctx.gold)
    case 'clear':
      return clearZone(state, action, ctx.gold)
    case 'build':
      return build(state, action, ctx.gold)
    case 'makeFurn':
      return makeFurn(state, action, ctx.gold)
    case 'place':
      return placeFurn(state, action)
    case 'pickUp':
      return pickUp(state, action)
    case 'makeDeco':
      return makeDeco(state, action, ctx.gold, ctx.donated ?? 0)
    case 'decorate':
      return decorate(state, action)
    case 'moveHouse':
      return moveHouse(state, action, ctx.gold)
    case 'moveBench':
      return moveBench(state, action)
    case 'undecorate':
      return undecorate(state, action)
    case 'moveDeco':
      return moveDeco(state, action)
    case 'moveFurn':
      return moveFurn(state, action)
    case 'grind':
      return grind(state, action)
    case 'makeBait':
      return makeBait(state, action, ctx.gold)
    case 'setAutoMeal':
      return setAutoMeal(state, action)
    case 'buyLicense':
      return buyLicense(state, action, ctx.gold)
    case 'donate':
      return donate(state, action)
    case 'exhibit':
      return exhibit(state, action, ctx.gold)
    case 'extract':
      return extract(state, action)
    case 'brew':
      return brew(state, action, ctx.gold)
    case 'expand':
      return expand(state, action, ctx.gold)
    case 'drink':
      return drink(state, action)
    case 'buyProject':
      return buyProject(state, action, ctx.gold)
    case 'setTheme':
      return setTheme(state, action)
    case 'dailyOpen':
      // 오늘 과제 뽑기는 apply 감싸기(withGoals)가 한다. 이 행동은 아무것도 바꾸지 않는다
      return { state }
    case 'dailyReroll':
      return rerollDaily(state, action.index, ctx.now, ctx.rng)
    case 'setTitle':
      return setTitle(state, action, ctx.donated ?? 0)
    case 'farmStart':
    case 'farmPlant':
    case 'farmHarvest':
    case 'farmSell':
    case 'farmBuySeeds':
    case 'farmBuild':
    case 'farmBuyAnimal':
    case 'farmTend':
    case 'farmMachine':
      return farmAction(state, action, ctx)
    case 'mineRepair':
    case 'mineEnter':
    case 'mineHit':
    case 'mineBomb':
    case 'mineDown':
    case 'mineLeave':
    case 'mineCraftBomb':
    case 'mineSellGems':
      return mineAction(state, action, ctx)
    default:
      return { error: 'bad_action' }
  }
}
