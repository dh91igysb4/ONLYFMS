import { describe, expect, it } from 'vitest'
import { runMachine } from './machines.ts'
import { newFarm, type FarmState } from './state.ts'

const H = 3_600_000
const M = 60_000
const farm = (over: Partial<FarmState> = {}): FarmState => ({ ...newFarm(), built: ['stove', 'oven', 'mill'], ...over })
const fine = <T,>(r: T | { error: string }): T => {
  if (typeof r === 'object' && r !== null && 'error' in r) throw new Error(String((r as { error: string }).error))
  return r as T
}

describe('runMachine 넣기', () => {
  it('조리대에 감자수프 2개: 감자 6 차감, 수수료 400, 둘째 startAt = 첫째 doneAt', () => {
    const f = farm({ stock: { potato: 7 } })
    const r = fine(runMachine(f, 'stove', ['soup', 'soup'], 1000, 5000))
    expect(r.fees).toBe(400)
    expect(r.farm.stock).toEqual({ potato: 1 })
    expect(r.farm.queues.stove).toEqual([
      { recipe: 'soup', startAt: 1000, doneAt: 1000 + 40 * M },
      { recipe: 'soup', startAt: 1000 + 40 * M, doneAt: 1000 + 80 * M },
    ])
    expect(f.stock).toEqual({ potato: 7 })
    expect(f.queues).toEqual({})
  })
  it('남은 작업이 있으면 새 작업은 그 doneAt부터', () => {
    const f = farm({ stock: { potato: 3, radish: 3 }, queues: { stove: [{ recipe: 'soup', startAt: 0, doneAt: 40 * M }] } })
    const r = fine(runMachine(f, 'stove', ['pickle'], 10 * M, 1000))
    expect(r.farm.queues.stove![1]).toEqual({ recipe: 'pickle', startAt: 40 * M, doneAt: 65 * M })
  })
  it('queue second slot starts when first ends, even offline: 5시간 뒤 꺼내면 수프 2개', () => {
    const f = farm({ stock: { potato: 6 } })
    const a = fine(runMachine(f, 'stove', ['soup', 'soup'], 0, 1000))
    const b = fine(runMachine(a.farm, 'stove', [], 5 * H, 0))
    expect(b.got).toEqual({ soup: 2 })
    expect(b.farm.stock).toEqual({ soup: 2 })
    expect(b.farm.queues.stove).toBeUndefined()
    const mid = fine(runMachine(a.farm, 'stove', [], 50 * M, 0))
    expect(mid.got).toEqual({ soup: 1 })
    expect(mid.farm.queues.stove).toHaveLength(1)
  })
  it('빈 칸보다 많이 넣으면 queue_full(넣기 전체 취소, 꺼내기도 취소)', () => {
    const f = farm({ stock: { potato: 9 }, queues: { stove: [{ recipe: 'soup', startAt: 0, doneAt: 10 }] } })
    expect(runMachine(f, 'stove', ['soup', 'soup'], 5, 5000)).toEqual({ error: 'queue_full' })
    expect(runMachine(f, 'stove', ['soup', 'soup', 'soup'], 100, 5000)).toEqual({ error: 'queue_full' })
    // 끝난 작업을 꺼내면 자리가 난다
    expect(fine(runMachine(f, 'stove', ['soup', 'soup'], 100, 5000)).farm.queues.stove).toHaveLength(2)
  })
  it('재료 부족 no_inputs, 합산해서 본다', () => {
    expect(runMachine(farm({ stock: { potato: 5 } }), 'stove', ['soup', 'soup'], 0, 5000)).toEqual({ error: 'no_inputs' })
  })
  it('수수료가 지갑보다 크면 not_enough_gold, 꺼내기도 반영하지 않는다', () => {
    const f = farm({ stock: { potato: 6 }, queues: { stove: [{ recipe: 'pickle', startAt: 0, doneAt: 10 }] } })
    expect(runMachine(f, 'stove', ['soup'], 100, 199)).toEqual({ error: 'not_enough_gold' })
    expect(fine(runMachine(f, 'stove', ['soup'], 100, 200)).fees).toBe(200)
  })
  it('bad_facility · no_facility · bad_recipe', () => {
    expect(runMachine(farm(), 'coop', [], 0, 0)).toEqual({ error: 'bad_facility' })
    expect(runMachine(farm(), 'dairy', [], 0, 0)).toEqual({ error: 'no_facility' })
    expect(runMachine(farm({ stock: { wheat: 2 } }), 'stove', ['bread'], 0, 999)).toEqual({ error: 'bad_recipe' })
    expect(runMachine(farm(), 'stove', ['nope' as never], 0, 999)).toEqual({ error: 'bad_recipe' })
  })
})

describe('runMachine 꺼내기', () => {
  it('닭 사료 → feed.chicken += 3 (창고에는 안 쌓인다)', () => {
    const f = farm({ stock: { radish: 1 } })
    const a = fine(runMachine(f, 'mill', ['chickenFeed'], 0, 100))
    expect(a.fees).toBe(40)
    const b = fine(runMachine(a.farm, 'mill', [], 30 * M, 0))
    expect(b.farm.feed).toEqual({ chicken: 3 })
    expect(b.got).toEqual({})
    expect(b.farm.stock).toEqual({})
  })
  it('stock full keeps item in place', () => {
    const f = farm({ stock: { soup: 999 }, queues: { stove: [{ recipe: 'soup', startAt: 0, doneAt: 10 }] } })
    const r = fine(runMachine(f, 'stove', [], 100, 0))
    expect(r.got).toEqual({})
    expect(r.farm.stock.soup).toBe(999)
    expect(r.farm.queues.stove).toEqual([{ recipe: 'soup', startAt: 0, doneAt: 10 }])
  })
  it('창고가 차서 남은 작업 뒤에 넣으면 새 작업은 지금부터 시작한다(지난 doneAt에서 바로 끝나지 않는다)', () => {
    const f = farm({ stock: { soup: 999, potato: 3 }, queues: { stove: [{ recipe: 'soup', startAt: 0, doneAt: 40 * M }] } })
    const r = fine(runMachine(f, 'stove', ['soup'], 10 * H, 1000))
    expect(r.farm.queues.stove).toEqual([
      { recipe: 'soup', startAt: 0, doneAt: 40 * M },
      { recipe: 'soup', startAt: 10 * H, doneAt: 10 * H + 40 * M },
    ])
    const later = fine(runMachine(r.farm, 'stove', [], 10 * H + 1, 0))
    expect(later.farm.queues.stove).toHaveLength(2)
  })
  it('사료 999면 그 작업은 남는다', () => {
    const f = farm({ feed: { chicken: 998 }, queues: { mill: [{ recipe: 'chickenFeed', startAt: 0, doneAt: 10 }] } })
    const r = fine(runMachine(f, 'mill', [], 100, 0))
    expect(r.farm.feed).toEqual({ chicken: 998 })
    expect(r.farm.queues.mill).toHaveLength(1)
  })
})
