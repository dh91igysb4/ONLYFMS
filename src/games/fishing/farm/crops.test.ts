import { describe, expect, it } from 'vitest'
import { STOCK_CAP } from './data.ts'
import { migrateFarm, newFarm, type FarmState } from './state.ts'
import { buySeeds, harvestBed, plantBed, sellItems } from './crops.ts'

// 2026-12-04 12:00 KST
const NOW = Date.UTC(2026, 11, 4, 3, 0, 0)
const MIN = 60_000
const RICH = 100000
const err = (r: unknown) => (r as { error?: string }).error
const ok = <T extends object>(r: T | { error: string }): T => {
  if ('error' in r) throw new Error(r.error)
  return r
}
const farm12 = (): FarmState => migrateFarm({ ...newFarm(), built: ['field12'] })!

describe('plantBed', () => {
  it('새 농장 이랑 0에 무 6칸: 씨앗 12개 중 6개를 써서 씨앗값 0, readyAt = now + 20분', () => {
    const r = ok(plantBed(newFarm(), 0, 'radish', undefined, NOW))
    expect(r.seedCost).toBe(0)
    expect(r.farm.seeds.radish ?? 0).toBe(6)
    expect(r.farm.plots.slice(0, 6)).toEqual(Array.from({ length: 6 }, () => ({ crop: 'radish', readyAt: NOW + 20 * MIN })))
    expect(r.farm.plots.slice(6).every((p) => p === null)).toBe(true)
  })
  it('씨앗이 없으면 모자란 만큼 씨앗값: 감자 6칸 2,400', () => {
    const r = ok(plantBed(newFarm(), 0, 'potato', undefined, NOW))
    expect(r.seedCost).toBe(2400)
    // 무 씨앗은 그대로
    expect(r.farm.seeds.radish).toBe(12)
  })
  it('씨앗이 일부 있으면 먼저 쓰고 나머지만 산다', () => {
    const f = { ...newFarm(), seeds: { potato: 4 } }
    const r = ok(plantBed(f, 0, 'potato', undefined, NOW))
    expect(r.seedCost).toBe(800)
    expect(r.farm.seeds.potato ?? 0).toBe(0)
  })
  it('칸을 고르면 그 칸만 심는다(이랑 안 번호)', () => {
    const r = ok(plantBed(newFarm(), 0, 'radish', [1, 3], NOW))
    expect(r.farm.plots.slice(0, 6).map((p) => p?.crop ?? null)).toEqual([null, 'radish', null, 'radish', null, null])
    expect(r.farm.seeds.radish).toBe(10)
  })
  it('빈 칸만: 고르지 않으면 빈 칸만 심고, 고른 칸이 차 있으면 plot_busy, 빈 칸이 없으면 bed_full', () => {
    const half = ok(plantBed(newFarm(), 0, 'radish', [0, 1, 2], NOW)).farm
    const rest = ok(plantBed(half, 0, 'wheat', undefined, NOW))
    expect(rest.farm.plots.slice(0, 6).map((p) => p?.crop)).toEqual(['radish', 'radish', 'radish', 'wheat', 'wheat', 'wheat'])
    expect(err(plantBed(half, 0, 'wheat', [2], NOW))).toBe('plot_busy')
    expect(err(plantBed(rest.farm, 0, 'wheat', undefined, NOW))).toBe('bed_full')
  })
  it('밭 칸 수보다 큰 작물은 crop_locked: 12칸 밭 딸기·당근, 24칸 밭 딸기', () => {
    expect(err(plantBed(newFarm(), 0, 'berry', undefined, NOW))).toBe('crop_locked')
    expect(err(plantBed(newFarm(), 0, 'carrot', undefined, NOW))).toBe('crop_locked')
    expect(err(plantBed(farm12(), 1, 'berry', undefined, NOW))).toBe('crop_locked')
    expect(ok(plantBed(farm12(), 1, 'carrot', undefined, NOW)).farm.plots.slice(6, 12).every((p) => p?.crop === 'carrot')).toBe(true)
  })
  it('잘못된 이랑·칸·작물은 거절', () => {
    expect(err(plantBed(newFarm(), 2, 'radish', undefined, NOW))).toBe('bad_bed')
    expect(err(plantBed(newFarm(), -1, 'radish', undefined, NOW))).toBe('bad_bed')
    expect(err(plantBed(newFarm(), 0.5, 'radish', undefined, NOW))).toBe('bad_bed')
    expect(err(plantBed(newFarm(), 0, 'zzz' as never, undefined, NOW))).toBe('bad_crop')
    expect(err(plantBed(newFarm(), 0, 'radish', [6], NOW))).toBe('bad_plots')
    expect(err(plantBed(newFarm(), 0, 'radish', [0, 0], NOW))).toBe('bad_plots')
    expect(err(plantBed(newFarm(), 0, 'radish', [], NOW))).toBe('bad_plots')
    expect(err(plantBed(newFarm(), 0, 'radish', 'x' as never, NOW))).toBe('bad_plots')
  })
})

describe('harvestBed', () => {
  const planted = () => ok(plantBed(newFarm(), 0, 'radish', undefined, NOW)).farm
  it('다 자란 칸 모두 창고로, 수확한 날 하루 늘어남', () => {
    const r = ok(harvestBed(planted(), 0, NOW + 20 * MIN))
    expect(r.got).toEqual({ radish: 6 })
    expect(r.farm.stock.radish).toBe(6)
    expect(r.farm.plots.every((p) => p === null)).toBe(true)
    expect(r.farm.harvestDays).toBe(1)
    expect(r.farm.lastHarvestDay).toBe('2026-12-04')
  })
  it('같은 KST 날 다시 거두면 하루를 더 세지 않고, 다음 날이면 센다', () => {
    const a = ok(harvestBed(planted(), 0, NOW + 20 * MIN)).farm
    const b = ok(harvestBed(ok(plantBed(a, 0, 'radish', undefined, NOW + 30 * MIN)).farm, 0, NOW + 60 * MIN)).farm
    expect(b.harvestDays).toBe(1)
    const tomorrow = NOW + 24 * 60 * MIN
    const c = ok(harvestBed(ok(plantBed(b, 0, 'radish', undefined, tomorrow)).farm, 0, tomorrow + 20 * MIN)).farm
    expect(c.harvestDays).toBe(2)
  })
  it('덜 자란 칸은 남기고, 다 자란 칸이 없으면 nothing_ready', () => {
    const mixed = ok(plantBed(ok(plantBed(newFarm(), 0, 'radish', [0, 1], NOW)).farm, 0, 'wheat', undefined, NOW)).farm
    const r = ok(harvestBed(mixed, 0, NOW + 20 * MIN))
    expect(r.got).toEqual({ radish: 2 })
    expect(r.farm.plots.filter((p) => p?.crop === 'wheat')).toHaveLength(4)
    expect(err(harvestBed(planted(), 0, NOW + 19 * MIN))).toBe('nothing_ready')
    expect(err(harvestBed(planted(), 2, NOW + 20 * MIN))).toBe('bad_bed')
  })
  it('stock full keeps item in place: 창고가 999면 칸은 그대로, 하나도 못 거두면 stock_full', () => {
    const f = { ...planted(), stock: { radish: STOCK_CAP } }
    expect(err(harvestBed(f, 0, NOW + 20 * MIN))).toBe('stock_full')
    const g = { ...planted(), stock: { radish: STOCK_CAP - 2 } }
    const r = ok(harvestBed(g, 0, NOW + 20 * MIN))
    expect(r.got).toEqual({ radish: 2 })
    expect(r.farm.stock.radish).toBe(STOCK_CAP)
    expect(r.farm.plots.filter((p) => p?.crop === 'radish')).toHaveLength(4)
  })
})

describe('buySeeds', () => {
  it('씨앗값 × n, 재고에 더한다', () => {
    const r = ok(buySeeds(newFarm(), 'potato', 5))
    expect(r.cost).toBe(2000)
    expect(r.farm.seeds.potato).toBe(5)
    expect(ok(buySeeds(newFarm(), 'radish', 1)).farm.seeds.radish).toBe(13)
  })
  it('잠긴 작물·잘못된 수·999 넘김은 거절', () => {
    expect(err(buySeeds(newFarm(), 'tomato', 1))).toBe('crop_locked')
    expect(err(buySeeds(newFarm(), 'zzz' as never, 1))).toBe('bad_crop')
    for (const n of [0, -1, 1.5, '3']) expect(err(buySeeds(newFarm(), 'radish', n as never))).toBe('bad_count')
    expect(err(buySeeds(newFarm(), 'radish', STOCK_CAP - 11))).toBe('seed_full')
    expect(ok(buySeeds(newFarm(), 'radish', STOCK_CAP - 12)).farm.seeds.radish).toBe(STOCK_CAP)
  })
})

describe('sellItems', () => {
  const stocked = (): FarmState => ({ ...newFarm(), stock: { radish: 6, egg: 2 } })
  it('일부 개수만 팔면 나머지는 창고에 남는다', () => {
    const r = ok(sellItems(stocked(), { radish: 2 }, 700, NOW, RICH))
    expect(r.farm.stock).toEqual({ radish: 4, egg: 2 })
  })
  it('본 금액과 같으면 창고에서 빼고 margin을 오늘 날짜로 더한다', () => {
    const r = ok(sellItems(stocked(), { radish: 6 }, 2100, NOW, RICH))
    expect(r.pay).toBe(2100)
    expect(r.farm.stock).toEqual({ egg: 2 })
    expect(r.farm.margin).toEqual({ day: '2026-12-04', used: 1200 })
    const again = ok(sellItems({ ...r.farm, stock: { radish: 1 } }, { radish: 1 }, 350, NOW, RICH))
    expect(again.farm.margin.used).toBe(1400)
  })
  it('본 금액이 다르면 price_mismatch', () => {
    expect(err(sellItems(stocked(), { radish: 6 }, 2000, NOW, RICH))).toBe('price_mismatch')
    expect(err(sellItems(stocked(), { radish: 6 }, '2100' as never, NOW, RICH))).toBe('price_mismatch')
  })
  it('창고보다 많이·모르는 품목·0·소수·빈 목록은 bad_items', () => {
    for (const items of [{ radish: 7 }, { potato: 1 }, { zzz: 1 }, { radish: 0 }, { radish: 1.5 }, { radish: -1 }, {}, { chickenFeed: 1 }, null, []]) {
      expect(err(sellItems(stocked(), items as never, 0, NOW, RICH)), JSON.stringify(items)).toBe('bad_items')
    }
  })
})
