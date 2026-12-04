// 농장 가축 규칙(개인 농장 설계 2026-12-04 §4.5). 순수 함수만 — logic.ts를 import하지 않는다.
// 실패하면 { error }를 돌려주고 받은 값은 건드리지 않는다. JWD(지갑)는 부르는 쪽이 차감한다(tend는 지갑 잔액을 받아 살 수 있는 만큼만 먹인다).
import { ANIMALS, STOCK_CAP, type AnimalId, type FacilityId, type GoodsId } from './data.ts'
import type { AnimalSlot, FarmState } from './state.ts'

type Err = { error: string }
const has = (o: object, k: unknown) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k)
const MIN_MS = 60_000

export const isAnimal = (k: unknown): k is AnimalId => has(ANIMALS, k)
/** 가축을 기르는 시설(닭장·외양간·돼지우리)인지 */
export const isPenFacility = (f: unknown): f is FacilityId => Object.values(ANIMALS).some((a) => a.facility === f)

/** 가축을 산다: 새 마리는 배고픈 채(fedAt null) 들어오고 id는 (가장 큰 id)+1. 시설이 없으면 no_facility, 마리 수가 limit이면 full. 지갑은 부르는 쪽 몫 */
export function buyAnimal(farm: FarmState, kind: AnimalId, _now: number): { farm: FarmState; cost: number } | Err {
  if (!isAnimal(kind)) return { error: 'bad_animal' }
  const def = ANIMALS[kind]
  if (!farm.built.includes(def.facility)) return { error: 'no_facility' }
  if (farm.animals.filter((a) => a.kind === kind).length >= def.limit) return { error: 'full' }
  const id = farm.animals.reduce((m, a) => Math.max(m, a.id), 0) + 1
  const slot: AnimalSlot = { id, kind, fedAt: null, cycles: 0, ready: 0 }
  return { farm: { ...farm, animals: [...farm.animals, slot] }, cost: def.price }
}

/**
 * 그 우리를 돌본다: (1) 먹이 주기가 끝난 마리의 주기를 채우고 (2) 쌓인 생산물을 창고로 거두고 (3) 배고픈 마리에게 먹인다.
 * 닭·소는 주기 1번마다 생산물이 쌓이고, 돼지는 cycles가 limit(2)를 채워야 고기가 쌓이며 거두면 그 마리는 빠진다.
 * 창고가 999를 넘게 되는 마리는 그대로 두고 거두지 않는다(돼지면 빠지지도 않고 먹이도 못 먹는다).
 * 먹이는 사료 재고 먼저, 없으면 feedPrice로 사며 gold(지갑 잔액)가 모자라면 살 수 있는 만큼만 먹이고 나머지는 unfed로 센다.
 */
export function tend(farm: FarmState, facility: FacilityId, now: number, gold: number):
  { farm: FarmState; got: Partial<Record<GoodsId, number>>; feedCost: number; unfed: number } | Err {
  if (!isPenFacility(facility)) return { error: 'bad_facility' }
  if (!farm.built.includes(facility)) return { error: 'no_facility' }
  if (!farm.animals.some((a) => ANIMALS[a.kind].facility === facility)) return { error: 'no_animals' }

  const stock = { ...farm.stock }
  const feed = { ...farm.feed }
  const got: Partial<Record<GoodsId, number>> = {}
  let wallet = gold
  let feedCost = 0
  let unfed = 0
  const animals: AnimalSlot[] = []

  for (const a0 of [...farm.animals].sort((x, y) => x.id - y.id)) {
    const def = ANIMALS[a0.kind]
    if (def.facility !== facility) { animals.push(a0); continue }
    let a = { ...a0 }
    const ships = def.cycles > 1

    // (1) 끝난 먹이 주기 채우기
    if (a.fedAt !== null && now >= a.fedAt + def.minutes * MIN_MS) {
      a.fedAt = null
      a.cycles += 1
      if (a.cycles >= def.cycles) {
        a.ready += def.qty
        if (!ships) a.cycles = 0
      }
    }

    // (2) 거두기(한 마리 몫이 창고에 다 들어갈 때만)
    if (a.ready > 0 && (stock[def.goods] ?? 0) + a.ready <= STOCK_CAP) {
      stock[def.goods] = (stock[def.goods] ?? 0) + a.ready
      got[def.goods] = (got[def.goods] ?? 0) + a.ready
      a.ready = 0
      if (ships) continue // 출하한 돼지는 우리에서 빠진다
    }

    // (3) 먹이기(출하를 기다리는 돼지는 먹이지 않는다)
    const waiting = ships && a.cycles >= def.cycles
    if (a.fedAt === null && !waiting) {
      if ((feed[a.kind] ?? 0) > 0) {
        feed[a.kind] = feed[a.kind]! - 1
        a.fedAt = now
      } else if (wallet >= def.feedPrice) {
        wallet -= def.feedPrice
        feedCost += def.feedPrice
        a.fedAt = now
      } else {
        unfed += 1
      }
    }
    animals.push(a)
  }
  for (const k of Object.keys(feed) as AnimalId[]) if (feed[k] === 0) delete feed[k]

  return { farm: { ...farm, animals, stock, feed }, got, feedCost, unfed }
}

/** 지금 그 마리를 돌보면 거둘 생산물 개수(쌓인 것 + 끝난 먹이 주기 몫). 화면 상태·도착 알림용, tend (1)과 같은 셈 */
export function animalReady(a: AnimalSlot, now: number): number {
  const def = ANIMALS[a.kind]
  const done = a.fedAt !== null && now >= a.fedAt + def.minutes * MIN_MS
  return a.ready + (done && a.cycles + 1 >= def.cycles ? def.qty : 0)
}
