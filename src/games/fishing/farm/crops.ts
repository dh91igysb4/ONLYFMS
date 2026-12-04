// 농장 밭·출하 규칙(개인 농장 설계 2026-12-04 §4.2·§4.3·§5). 순수 함수만 — logic.ts는 이 함수를 부르기만 한다.
// 실패하면 { error }를 돌려주고 받은 farm은 건드리지 않는다. 날짜는 shared/kst.ts의 kstDate(margin.day와 같은 문자열).
import { kstDate } from '../../../shared/kst.ts'
import { BED_SIZE, CROPS, GOODS, RECIPES, STOCK_CAP, type CropId, type ItemId } from './data.ts'
import { sellQuote } from './sell.ts'
import type { FarmState, Plot } from './state.ts'

type Err = { error: string }
const has = (o: object, k: unknown) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k)
const isCrop = (k: unknown): k is CropId => has(CROPS, k)
const isItem = (k: string): k is ItemId => has(CROPS, k) || has(GOODS, k) || (has(RECIPES, k) && !RECIPES[k as keyof typeof RECIPES].feed)
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 이랑 번호가 맞으면 그 이랑의 첫 칸 번호 */
function bedStart(farm: FarmState, bed: unknown): number | null {
  if (typeof bed !== 'number' || !Number.isInteger(bed) || bed < 0 || bed >= farm.plots.length / BED_SIZE) return null
  return bed * BED_SIZE
}

/** 작물이 지금 밭 칸 수에서 열렸는지 */
function cropOpen(farm: FarmState, crop: CropId): boolean {
  return CROPS[crop].plots <= farm.plots.length
}

/**
 * 이랑 하나에 심는다. plots는 이랑 안 칸 번호(0..5), 없으면 이랑의 빈 칸 모두.
 * 씨앗 재고를 먼저 쓰고 모자란 개수는 씨앗값(seedCost)으로 산다 — 지갑 확인은 부르는 쪽 몫.
 */
export function plantBed(farm: FarmState, bed: number, crop: CropId, plots: number[] | undefined, now: number): { farm: FarmState; seedCost: number } | Err {
  const start = bedStart(farm, bed)
  if (start === null) return { error: 'bad_bed' }
  if (!isCrop(crop)) return { error: 'bad_crop' }
  if (!cropOpen(farm, crop)) return { error: 'crop_locked' }
  let targets: number[]
  if (plots === undefined) {
    targets = []
    for (let i = start; i < start + BED_SIZE; i++) if (farm.plots[i] === null) targets.push(i)
    if (targets.length === 0) return { error: 'bed_full' }
  } else {
    if (!Array.isArray(plots) || plots.length === 0 || new Set(plots).size !== plots.length) return { error: 'bad_plots' }
    if (!plots.every((p) => typeof p === 'number' && Number.isInteger(p) && p >= 0 && p < BED_SIZE)) return { error: 'bad_plots' }
    targets = plots.map((p) => start + p)
    if (targets.some((i) => farm.plots[i] !== null)) return { error: 'plot_busy' }
  }
  const have = farm.seeds[crop] ?? 0
  const used = Math.min(have, targets.length)
  const seedCost = (targets.length - used) * CROPS[crop].seed
  const readyAt = now + CROPS[crop].minutes * 60_000
  const next: Plot[] = farm.plots.slice()
  for (const i of targets) next[i] = { crop, readyAt }
  const seeds = { ...farm.seeds }
  if (have - used > 0) seeds[crop] = have - used
  else delete seeds[crop]
  return { farm: { ...farm, plots: next, seeds }, seedCost }
}

/**
 * 이랑의 다 자란 칸(readyAt ≤ now)을 모두 창고로. 창고가 STOCK_CAP이면 그 칸은 밭에 그대로 둔다.
 * 하나라도 거두면 그 KST 날을 수확한 날로 센다(하루 한 번).
 */
export function harvestBed(farm: FarmState, bed: number, now: number): { farm: FarmState; got: Partial<Record<CropId, number>> } | Err {
  const start = bedStart(farm, bed)
  if (start === null) return { error: 'bad_bed' }
  const next: Plot[] = farm.plots.slice()
  const stock = { ...farm.stock }
  const got: Partial<Record<CropId, number>> = {}
  let ready = 0
  let taken = 0
  for (let i = start; i < start + BED_SIZE; i++) {
    const p = next[i]
    if (p === null || p.readyAt > now) continue
    ready++
    const n = stock[p.crop] ?? 0
    if (n >= STOCK_CAP) continue
    stock[p.crop] = n + 1
    got[p.crop] = (got[p.crop] ?? 0) + 1
    next[i] = null
    taken++
  }
  if (ready === 0) return { error: 'nothing_ready' }
  if (taken === 0) return { error: 'stock_full' }
  const day = kstDate(now)
  const newDay = farm.lastHarvestDay !== day
  return {
    farm: { ...farm, plots: next, stock, harvestDays: farm.harvestDays + (newDay ? 1 : 0), lastHarvestDay: day },
    got,
  }
}

/** 열린 작물 씨앗 n개를 산다(cost = 씨앗값 × n). 씨앗 재고도 STOCK_CAP까지 */
export function buySeeds(farm: FarmState, crop: CropId, n: number): { farm: FarmState; cost: number } | Err {
  if (!isCrop(crop)) return { error: 'bad_crop' }
  if (!cropOpen(farm, crop)) return { error: 'crop_locked' }
  if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) return { error: 'bad_count' }
  const have = farm.seeds[crop] ?? 0
  if (have + n > STOCK_CAP) return { error: 'seed_full' }
  return { farm: { ...farm, seeds: { ...farm.seeds, [crop]: have + n } }, cost: CROPS[crop].seed * n }
}

/**
 * 창고 품목을 판다. 품목·개수가 틀리면 bad_items, 이익 한도를 반영한 금액(sellQuote)이 화면이 본 seen과 다르면 price_mismatch.
 * 성공하면 창고에서 빼고 오늘(KST) margin.used에 쓴 이익을 더한다.
 */
export function sellItems(
  farm: FarmState,
  items: Partial<Record<ItemId, number>>,
  seen: number,
  now: number,
  econRate: number,
): { farm: FarmState; pay: number; capped: boolean } | Err {
  if (!isRec(items)) return { error: 'bad_items' }
  const entries = Object.entries(items)
  if (entries.length === 0) return { error: 'bad_items' }
  for (const [id, n] of entries) {
    if (!isItem(id) || typeof n !== 'number' || !Number.isInteger(n) || n <= 0 || n > (farm.stock[id] ?? 0)) return { error: 'bad_items' }
  }
  const q = sellQuote(farm, items, now, econRate)
  if (q.pay !== seen) return { error: 'price_mismatch' }
  const stock = { ...farm.stock }
  for (const [id, n] of entries as [ItemId, number][]) {
    const left = (stock[id] ?? 0) - n
    if (left > 0) stock[id] = left
    else delete stock[id]
  }
  const day = kstDate(now)
  const used = (farm.margin.day === day ? farm.margin.used : 0) + q.marginUsed
  return { farm: { ...farm, stock, margin: { day, used } }, pay: q.pay, capped: q.capped }
}
