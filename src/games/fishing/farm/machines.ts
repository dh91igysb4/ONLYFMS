// 농장 가공 설비 규칙(개인 농장 설계 2026-12-04 §4.6). 순수 함수만 — logic.ts를 import하지 않는다.
// 실패하면 { error }를 돌려주고 받은 값은 건드리지 않는다(꺼내기도 반영하지 않는다). 수수료는 부르는 쪽이 지갑에서 뺀다.
import { MACHINES, QUEUE_SLOTS, RECIPES, STOCK_CAP, type AnimalId, type FacilityId, type ItemId, type RecipeId } from './data.ts'
import type { FarmState, QueueJob } from './state.ts'

type Err = { error: string }
const has = (o: object, k: unknown) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k)
const MIN_MS = 60_000

export const isMachine = (f: unknown): f is FacilityId => typeof f === 'string' && (MACHINES as readonly string[]).includes(f)

/**
 * 설비 하나를 돌본다: (1) 끝난 작업(doneAt ≤ now)을 순서대로 꺼내고(요리 → 창고, 사료 → feed, 창고·사료가 999를 넘게 되는 작업은 그대로 남는다)
 * (2) load 순서대로 빈 칸(최대 QUEUE_SLOTS)에 넣는다. 새 작업 startAt = max(now, 남은 마지막 작업의 doneAt)(없으면 now. 창고가 차서 남은 끝난 작업 뒤에 넣어도 지금부터 돈다).
 * 넣기가 하나라도 안 되면(bad_recipe·queue_full·no_inputs·not_enough_gold) 꺼내기까지 통째로 취소한다. gold는 지갑 잔액.
 */
export function runMachine(farm: FarmState, facility: FacilityId, load: readonly RecipeId[], now: number, gold: number):
  { farm: FarmState; got: Partial<Record<ItemId, number>>; fees: number } | Err {
  if (!isMachine(facility)) return { error: 'bad_facility' }
  if (!farm.built.includes(facility)) return { error: 'no_facility' }
  if (!Array.isArray(load)) return { error: 'bad_recipe' }
  const jobsIn: readonly RecipeId[] = load
  for (const r of jobsIn) if (!has(RECIPES, r) || RECIPES[r].machine !== facility) return { error: 'bad_recipe' }

  const stock = { ...farm.stock }
  const feed = { ...farm.feed }
  const got: Partial<Record<ItemId, number>> = {}
  const rest: QueueJob[] = []
  for (const j of farm.queues[facility] ?? []) {
    const def = RECIPES[j.recipe]
    if (j.doneAt > now) { rest.push(j); continue }
    if (def.feed) {
      const k: AnimalId = def.feed
      if ((feed[k] ?? 0) + def.qty > STOCK_CAP) { rest.push(j); continue }
      feed[k] = (feed[k] ?? 0) + def.qty
    } else {
      const id = j.recipe as ItemId
      if ((stock[id] ?? 0) + def.qty > STOCK_CAP) { rest.push(j); continue }
      stock[id] = (stock[id] ?? 0) + def.qty
      got[id] = (got[id] ?? 0) + def.qty
    }
  }

  if (rest.length + jobsIn.length > QUEUE_SLOTS) return { error: 'queue_full' }
  let fees = 0
  const need: Record<string, number> = {}
  for (const r of jobsIn) {
    fees += RECIPES[r].fee
    for (const [k, n] of Object.entries(RECIPES[r].inputs)) need[k] = (need[k] ?? 0) + (n ?? 0)
  }
  for (const [k, n] of Object.entries(need)) if ((stock[k as ItemId] ?? 0) < n) return { error: 'no_inputs' }
  if (fees > gold) return { error: 'not_enough_gold' }
  for (const [k, n] of Object.entries(need)) {
    const left = (stock[k as ItemId] ?? 0) - n
    if (left > 0) stock[k as ItemId] = left
    else delete stock[k as ItemId]
  }

  const jobs = [...rest]
  for (const r of jobsIn) {
    const startAt = jobs.length > 0 ? Math.max(now, jobs[jobs.length - 1].doneAt) : now
    jobs.push({ recipe: r, startAt, doneAt: startAt + RECIPES[r].minutes * MIN_MS })
  }
  const queues = { ...farm.queues }
  if (jobs.length > 0) queues[facility] = jobs
  else delete queues[facility]
  return { farm: { ...farm, stock, feed, queues }, got, fees }
}
