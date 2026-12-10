import { describe, expect, it } from 'vitest'
import { build, canBuild, farmInvest } from './build.ts'
import { newFarm, type FarmState } from './state.ts'

const isle = (wood = 100, stone = 100, iron = 100) => ({ mats: { wood, stone, iron, crystal: 0, goldOre: 0 } })
const farm = (over: Partial<FarmState> = {}): FarmState => ({ ...newFarm(), ...over })

describe('canBuild', () => {
  it('조리대: 수확한 날 0이면 harvest_days, 1이면 짓기', () => {
    expect(canBuild(farm(), isle(), 'stove')).toEqual({ error: 'harvest_days' })
    expect(canBuild(farm({ harvestDays: 1 }), isle(), 'stove')).toEqual({ ok: true })
  })
  it('닭장은 조리대 전 needs, 돼지우리는 밭 18칸과 외양간 둘 다 필요', () => {
    expect(canBuild(farm(), isle(), 'coop')).toEqual({ error: 'needs' })
    const f = farm({ built: ['field12', 'barn', 'field18'] })
    expect(canBuild(f, isle(), 'pen')).toEqual({ ok: true })
    expect(canBuild(farm({ built: ['field12', 'field18'] }), isle(), 'pen')).toEqual({ error: 'needs' })
    expect(canBuild(farm({ built: ['field12', 'barn'] }), isle(), 'pen')).toEqual({ error: 'needs' })
  })
  it('이미 지었으면 built, 재료 부족은 not_enough_mats', () => {
    expect(canBuild(farm({ built: ['stove'], harvestDays: 1 }), isle(), 'stove')).toEqual({ error: 'built' })
    expect(canBuild(farm({ harvestDays: 1 }), isle(7, 6, 0), 'stove')).toEqual({ error: 'not_enough_mats' })
    expect(canBuild(farm({ harvestDays: 1 }), isle(8, 5, 0), 'stove')).toEqual({ error: 'not_enough_mats' })
  })
  it('seen이 다르면 price_mismatch(재료 부족보다 먼저, harvest_days보다 나중)', () => {
    expect(canBuild(farm({ harvestDays: 1 }), isle(0, 0, 0), 'stove', 1)).toEqual({ error: 'price_mismatch' })
    expect(canBuild(farm(), isle(), 'stove', 1)).toEqual({ error: 'harvest_days' })
    expect(canBuild(farm({ harvestDays: 1 }), isle(0, 0, 0), 'stove', 18000)).toEqual({ error: 'not_enough_mats' })
  })
})

describe('build', () => {
  it('조리대: 나무 8·돌 6 차감, 입력 불변', () => {
    const f = farm({ harvestDays: 1 })
    const i = isle(10, 10, 3)
    const r = build(f, i, 'stove')
    expect(r.farm.built).toEqual(['stove'])
    expect(r.isle.mats).toEqual({ wood: 2, stone: 4, iron: 3, crystal: 0, goldOre: 0 })
    expect(f.built).toEqual([])
    expect(i.mats.wood).toBe(10)
  })
  it('밭 확장 하나가 이랑 2줄: 처음 12칸 → field12 24칸 → field18 36칸(기존 칸 유지)', () => {
    const planted = { crop: 'radish' as const, readyAt: 5 }
    const f = farm({ harvestDays: 21, plots: [planted, ...Array.from({ length: 11 }, () => null)] })
    const r1 = build(f, isle(), 'field12')
    expect(r1.farm.plots).toHaveLength(24)
    expect(r1.farm.plots[0]).toEqual(planted)
    expect(r1.farm.plots.slice(12).every((p) => p === null)).toBe(true)
    expect(build(r1.farm, r1.isle, 'field18').farm.plots).toHaveLength(36)
  })
})

describe('farmInvest', () => {
  it('지은 게 없으면 0, 조리대 = 18,000 + 8×100 + 6×150 = 19,700', () => {
    expect(farmInvest(farm())).toBe(0)
    expect(farmInvest(farm({ built: ['stove'] }))).toBe(19700)
  })
  it('시설을 더하면 늘기만 한다', () => {
    expect(farmInvest(farm({ built: ['stove', 'coop'] }))).toBe(19700 + 26000 + 14 * 100 + 9 * 150)
  })
})
