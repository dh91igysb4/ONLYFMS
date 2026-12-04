import { describe, expect, it } from 'vitest'
import { animalReady, buyAnimal, tend } from './animals.ts'
import { newFarm, type AnimalSlot, type FarmState } from './state.ts'

const H = 3_600_000
const farm = (over: Partial<FarmState> = {}): FarmState => ({ ...newFarm(), built: ['stove', 'coop'], ...over })
const slot = (over: Partial<AnimalSlot> = {}): AnimalSlot => ({ id: 1, kind: 'chicken', fedAt: null, cycles: 0, ready: 0, ...over })
const fine = <T,>(r: T | { error: string }): T => {
  if (typeof r === 'object' && r !== null && 'error' in r) throw new Error(String((r as { error: string }).error))
  return r as T
}

describe('buyAnimal', () => {
  it('닭은 2,000, 배고프게 들어오고 id는 1부터 (가장 큰 id)+1', () => {
    const r1 = fine(buyAnimal(farm(), 'chicken', 0))
    expect(r1.cost).toBe(2000)
    expect(r1.farm.animals).toEqual([slot({ id: 1 })])
    const r2 = fine(buyAnimal(farm({ animals: [slot({ id: 4 })] }), 'chicken', 0))
    expect(r2.farm.animals.map((a) => a.id)).toEqual([4, 5])
  })
  it('시설이 없으면 no_facility, limit이면 full, 모르는 종은 bad_animal, 입력 불변', () => {
    expect(buyAnimal(farm({ built: [] }), 'chicken', 0)).toEqual({ error: 'no_facility' })
    expect(buyAnimal(farm(), 'cow', 0)).toEqual({ error: 'no_facility' })
    const f = farm({ animals: [slot({ id: 1 }), slot({ id: 2 }), slot({ id: 3 })] })
    expect(buyAnimal(f, 'chicken', 0)).toEqual({ error: 'full' })
    expect(buyAnimal(farm(), 'dog' as never, 0)).toEqual({ error: 'bad_animal' })
    const g = farm()
    buyAnimal(g, 'chicken', 0)
    expect(g.animals).toEqual([])
  })
})

describe('tend', () => {
  it('닭: 먹이(160) → 6시간 뒤 달걀 1, 새 먹이 160', () => {
    const t0 = 1000
    const a = fine(tend(farm({ animals: [slot()] }), 'coop', t0, 1000))
    expect(a.feedCost).toBe(160)
    expect(a.farm.animals[0].fedAt).toBe(t0)
    const early = fine(tend(a.farm, 'coop', t0 + 6 * H - 1, 1000))
    expect(early.got).toEqual({})
    expect(early.feedCost).toBe(0)
    const b = fine(tend(a.farm, 'coop', t0 + 6 * H, 1000))
    expect(b.got).toEqual({ egg: 1 })
    expect(b.farm.stock.egg).toBe(1)
    expect(b.feedCost).toBe(160)
    expect(b.farm.animals[0]).toEqual(slot({ fedAt: t0 + 6 * H, cycles: 0, ready: 0 }))
    expect(b.unfed).toBe(0)
  })
  it('돼지: 먹이 2번(24시간씩) 뒤 고기 4, 우리에서 빠진다', () => {
    const f = farm({ built: ['pen'], animals: [slot({ kind: 'pig' })] })
    const a = fine(tend(f, 'pen', 0, 10_000))
    expect(a.feedCost).toBe(550)
    const b = fine(tend(a.farm, 'pen', 24 * H, 10_000))
    expect(b.got).toEqual({})
    expect(b.farm.animals[0]).toEqual(slot({ kind: 'pig', fedAt: 24 * H, cycles: 1 }))
    const c = fine(tend(b.farm, 'pen', 48 * H, 10_000))
    expect(c.got).toEqual({ pork: 4 })
    expect(c.farm.stock.pork).toBe(4)
    expect(c.farm.animals).toEqual([])
    expect(c.feedCost).toBe(0)
  })
  it('사료 재고가 있으면 JWD를 안 쓴다', () => {
    const r = fine(tend(farm({ animals: [slot()], feed: { chicken: 1 } }), 'coop', 0, 0))
    expect(r.feedCost).toBe(0)
    expect(r.unfed).toBe(0)
    expect(r.farm.animals[0].fedAt).toBe(0)
    expect(r.farm.feed).toEqual({})
  })
  it('지갑 0이면 unfed가 마리 수, 일부만 살 수 있으면 산 만큼만', () => {
    const f = farm({ animals: [slot({ id: 1 }), slot({ id: 2 })] })
    const none = fine(tend(f, 'coop', 0, 0))
    expect(none.unfed).toBe(2)
    expect(none.farm.animals.every((a) => a.fedAt === null)).toBe(true)
    const one = fine(tend(f, 'coop', 0, 200))
    expect(one.unfed).toBe(1)
    expect(one.feedCost).toBe(160)
    expect(one.farm.animals.map((a) => a.fedAt)).toEqual([0, null])
  })
  it('stock full keeps item in place (그 마리만 보류, 돼지는 안 빠진다)', () => {
    const f = farm({ stock: { egg: 999 }, animals: [slot({ fedAt: 0 })] })
    const r = fine(tend(f, 'coop', 6 * H, 1000))
    expect(r.got).toEqual({})
    expect(r.farm.stock.egg).toBe(999)
    expect(r.farm.animals[0].ready).toBe(1)
    const p = farm({ built: ['pen'], stock: { pork: 998 }, animals: [slot({ kind: 'pig', fedAt: 0, cycles: 1 })] })
    const q = fine(tend(p, 'pen', 24 * H, 10_000))
    expect(q.farm.animals).toEqual([slot({ kind: 'pig', fedAt: null, cycles: 2, ready: 4 })])
    expect(q.feedCost).toBe(0)
  })
  it('다른 우리 가축은 건드리지 않는다, 오류 거절', () => {
    const f = farm({ built: ['coop', 'barn'], animals: [slot(), slot({ id: 2, kind: 'cow' })] })
    const r = fine(tend(f, 'coop', 0, 10_000))
    expect(r.farm.animals[1]).toEqual(slot({ id: 2, kind: 'cow' }))
    expect(tend(f, 'stove', 0, 0)).toEqual({ error: 'bad_facility' })
    expect(tend(farm({ built: [] }), 'coop', 0, 0)).toEqual({ error: 'no_facility' })
    expect(tend(farm(), 'coop', 0, 0)).toEqual({ error: 'no_animals' })
  })
})

describe('animalReady (화면용: 지금 돌보면 거둘 개수)', () => {
  it('쌓인 것 + 끝난 주기 몫, 돼지는 둘째 주기가 끝나야 고기 4', () => {
    expect(animalReady(slot(), 0)).toBe(0)
    expect(animalReady(slot({ fedAt: 0 }), 6 * H - 1)).toBe(0)
    expect(animalReady(slot({ fedAt: 0 }), 6 * H)).toBe(1)
    expect(animalReady(slot({ ready: 1 }), 0)).toBe(1)
    const pig = (o: Partial<AnimalSlot>) => slot({ kind: 'pig', ...o })
    expect(animalReady(pig({ fedAt: 0, cycles: 0 }), 24 * H)).toBe(0)
    expect(animalReady(pig({ fedAt: 0, cycles: 1 }), 24 * H)).toBe(4)
    expect(animalReady(pig({ cycles: 2, ready: 4 }), 0)).toBe(4)
  })
})
