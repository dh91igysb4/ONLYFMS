// 농장 상태(설계 2026-12-04-personal-farm-design.md). 순수 모듈 — logic.ts를 import하지 않는다.
import {
  ANIMALS, CROPS, FIELD_PLOTS, FACILITIES, GOODS, RECIPES, START_SEEDS, STOCK_CAP,
  type AnimalId, type CropId, type FacilityId, type ItemId, type RecipeId,
} from './data.ts'

export type Plot = { crop: CropId; readyAt: number } | null
/** Task 8이 쓴다 */
export type AnimalSlot = { id: number; kind: AnimalId; fedAt: number | null; cycles: number; ready: number }
/** Task 10이 쓴다 */
export type QueueJob = { recipe: RecipeId; startAt: number; doneAt: number }

export type FarmState = {
  plots: Plot[]
  seeds: Partial<Record<CropId, number>>
  stock: Partial<Record<ItemId, number>>
  feed: Partial<Record<AnimalId, number>>
  built: FacilityId[]
  harvestDays: number
  lastHarvestDay: string
  margin: { day: string; used: number }
  animals: AnimalSlot[]
  queues: Partial<Record<FacilityId, QueueJob[]>>
}

export function newFarm(): FarmState {
  return {
    plots: Array.from({ length: FIELD_PLOTS[0] }, () => null),
    seeds: { ...START_SEEDS },
    stock: {},
    feed: {},
    built: [],
    harvestDays: 0,
    lastHarvestDay: '',
    margin: { day: '', used: 0 },
    animals: [],
    queues: {},
  }
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
const nat = (v: unknown, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function counts<K extends string>(raw: unknown, valid: (k: string) => boolean, cap: number): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {}
  if (!isRec(raw)) return out
  for (const [k, v] of Object.entries(raw)) {
    if (!valid(k)) continue
    const n = nat(v, cap)
    if (n > 0) out[k as K] = n
  }
  return out
}

const isItem = (k: string) => has(CROPS, k) || has(GOODS, k) || (has(RECIPES, k) && !RECIPES[k as RecipeId].feed)

/** 저장된 값을 읽는다. 객체가 아니면 null, 모르는 값은 버리고 던지지 않는다. */
export function migrateFarm(raw: unknown): FarmState | null {
  if (!isRec(raw)) return null
  const f = newFarm()

  // built를 먼저 읽어 밭 크기를 정한다(field18 → 36, field12 → 24, 아니면 12. v48까지는 18·12·6이라 옛 칸은 앞에 그대로 남고 뒤에 빈 칸이 붙는다).
  if (Array.isArray(raw.built)) {
    const ids = new Set(FACILITIES.map((x) => x.id as string))
    f.built = [...new Set(raw.built.filter((x): x is FacilityId => typeof x === 'string' && ids.has(x)))]
  }
  const size = FIELD_PLOTS[f.built.includes('field18') ? 2 : f.built.includes('field12') ? 1 : 0]
  const rawPlots: unknown[] = Array.isArray(raw.plots) ? raw.plots : []
  f.plots = Array.from({ length: size }, (_, i): Plot => {
    const p = rawPlots[i]
    if (!isRec(p) || typeof p.crop !== 'string' || !has(CROPS, p.crop)) return null
    const readyAt = num(p.readyAt)
    return readyAt === null ? null : { crop: p.crop as CropId, readyAt }
  })
  f.seeds = has(raw, 'seeds') ? counts<CropId>(raw.seeds, (k) => has(CROPS, k), STOCK_CAP) : f.seeds
  f.stock = counts<ItemId>(raw.stock, isItem, STOCK_CAP)
  f.feed = counts<AnimalId>(raw.feed, (k) => has(ANIMALS, k), STOCK_CAP)
  f.harvestDays = nat(raw.harvestDays)
  f.lastHarvestDay = typeof raw.lastHarvestDay === 'string' ? raw.lastHarvestDay : ''
  if (isRec(raw.margin)) {
    f.margin = { day: typeof raw.margin.day === 'string' ? raw.margin.day : '', used: nat(raw.margin.used) }
  }
  if (Array.isArray(raw.animals)) {
    for (const a of raw.animals) {
      if (!isRec(a) || typeof a.kind !== 'string' || !has(ANIMALS, a.kind)) continue
      const id = num(a.id)
      if (id === null) continue
      f.animals.push({ id, kind: a.kind as AnimalId, fedAt: num(a.fedAt), cycles: nat(a.cycles), ready: nat(a.ready) })
    }
  }
  if (isRec(raw.queues)) {
    for (const [fid, jobs] of Object.entries(raw.queues)) {
      if (!FACILITIES.some((x) => x.id === fid) || !Array.isArray(jobs)) continue
      const list: QueueJob[] = []
      for (const j of jobs) {
        if (!isRec(j) || typeof j.recipe !== 'string' || !has(RECIPES, j.recipe)) continue
        const startAt = num(j.startAt)
        const doneAt = num(j.doneAt)
        if (startAt !== null && doneAt !== null) list.push({ recipe: j.recipe as RecipeId, startAt, doneAt })
      }
      if (list.length) f.queues[fid as FacilityId] = list
    }
  }
  return f
}

/** 작물 한 개의 마진(판매가 − 씨앗값) */
export function cropMargin(id: CropId): number {
  return CROPS[id].sale - CROPS[id].seed
}

/** 작물이면 cropMargin, 요리면 재료 작물 margin × 개수 합, 축산물은 0 */
export function itemMargin(id: ItemId): number {
  if (has(CROPS, id)) return cropMargin(id as CropId)
  if (has(GOODS, id)) return 0
  let sum = 0
  for (const [k, n] of Object.entries(RECIPES[id as RecipeId].inputs)) {
    if (has(CROPS, k)) sum += cropMargin(k as CropId) * (n ?? 0)
  }
  return sum
}
