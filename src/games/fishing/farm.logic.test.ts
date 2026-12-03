// 농장 밭·출하 행동(개인 농장 설계 2026-12-04, 계획 Task 5). 운영 플래그는 꺼져 있고,
// 켠 경로는 research.ts의 farmOn만 바꿔 끼워(h.on) 검사한다.
import { beforeEach, describe, expect, it, vi } from 'vitest'
const h = vi.hoisted(() => ({ on: false }))
vi.mock('./research.ts', async (orig) => {
  const m = await orig<typeof import('./research.ts')>()
  return { ...m, farmOn: (flags: Readonly<{ farm: boolean }> = m.FARM_FLAGS) => h.on || m.farmOn(flags) }
})
import { logic, newIsle, type State } from './logic.ts'
import { STOCK_CAP } from './farm/data.ts'
import { newFarm } from './farm/state.ts'

// 2026-12-04 12:00 KST
const NOW = Date.UTC(2026, 11, 4, 3, 0, 0)
const MIN = 60_000
const ctx = (now = NOW, gold = 1_000_000, econRate?: number) => ({ now, rng: () => 0.5, gold, ...(econRate !== undefined ? { econRate } : {}) })
const err = (r: unknown) => (r as { error?: string }).error
type Ok = { state: State; gold?: number; baseGold?: number; result?: unknown }
const ok = (r: unknown): Ok => {
  const e = err(r)
  if (e) throw new Error(e)
  return r as Ok
}
const withIsle = (): State => ({ ...logic.init(), isle: newIsle('crescent') })

beforeEach(() => {
  h.on = false
})

describe('농장 플래그', () => {
  it('farm actions rejected when flag off: 운영 기본값은 꺼짐이고 모든 농장 행동은 feature_off', async () => {
    const real = await vi.importActual<typeof import('./research.ts')>('./research.ts')
    expect(real.FARM_FLAGS.farm).toBe(false)
    expect(real.farmOn()).toBe(false)
    expect(real.farmOn({ farm: true })).toBe(true)
    const s: State = { ...withIsle(), farm: { ...newFarm(), stock: { radish: 6 } } }
    expect(err(logic.apply(withIsle(), { type: 'farmStart' } as never, ctx()))).toBe('feature_off')
    for (const a of [
      { type: 'farmPlant', bed: 0, crop: 'radish' },
      { type: 'farmHarvest', bed: 0 },
      { type: 'farmSell', items: { radish: 6 }, seen: 2100 },
      { type: 'farmBuySeeds', crop: 'radish', n: 1 },
    ]) {
      expect(err(logic.apply(s, a as never, ctx())), a.type).toBe('feature_off')
    }
  })
})

describe('농장 행동 (플래그 켬)', () => {
  beforeEach(() => {
    h.on = true
  })

  it('섬이 없으면 no_isle, 농장이 없으면 no_farm, 두 번 시작은 already_started', () => {
    expect(err(logic.apply(logic.init(), { type: 'farmStart' } as never, ctx()))).toBe('no_isle')
    expect(err(logic.apply(withIsle(), { type: 'farmHarvest', bed: 0 } as never, ctx()))).toBe('no_farm')
    expect(err(logic.apply(withIsle(), { type: 'farmSell', items: {}, seen: 0 } as never, ctx()))).toBe('no_farm')
    const s = ok(logic.apply(withIsle(), { type: 'farmStart' } as never, ctx())).state
    expect(err(logic.apply(s, { type: 'farmStart' } as never, ctx()))).toBe('already_started')
  })

  it('시작 → 무 6칸(씨앗 무료) → 20분 뒤 거두기 → 창고 무 6 → 판매 baseGold 2,100, gold 없음', () => {
    const r0 = ok(logic.apply(withIsle(), { type: 'farmStart' } as never, ctx()))
    expect(r0.state.farm).toEqual(newFarm())
    expect(r0.gold).toBeUndefined()
    const r1 = ok(logic.apply(r0.state, { type: 'farmPlant', bed: 0, crop: 'radish' } as never, ctx()))
    expect(r1.gold).toBeUndefined()
    expect(r1.state.farm!.plots.every((p) => p?.crop === 'radish' && p.readyAt === NOW + 20 * MIN)).toBe(true)
    expect(err(logic.apply(r1.state, { type: 'farmHarvest', bed: 0 } as never, ctx(NOW + 19 * MIN)))).toBe('nothing_ready')
    const r2 = ok(logic.apply(r1.state, { type: 'farmHarvest', bed: 0 } as never, ctx(NOW + 20 * MIN)))
    expect(r2.state.farm!.stock).toEqual({ radish: 6 })
    expect(r2.state.farm!.harvestDays).toBe(1)
    expect(r2.result).toMatchObject({ got: { radish: 6 } })
    const r3 = ok(logic.apply(r2.state, { type: 'farmSell', items: { radish: 6 }, seen: 2100 } as never, ctx(NOW + 21 * MIN)))
    expect(r3.baseGold).toBe(2100)
    expect(r3.gold).toBeUndefined()
    expect(r3.state.farm!.stock).toEqual({})
    expect(r3.state.farm!.margin).toEqual({ day: '2026-12-04', used: 1200 })
  })

  it('감자 6칸은 씨앗이 없으면 gold -2,400, 지갑이 모자라면 not_enough_gold(상태 불변)', () => {
    const s: State = { ...withIsle(), farm: newFarm() }
    const r = ok(logic.apply(s, { type: 'farmPlant', bed: 0, crop: 'potato' } as never, ctx()))
    expect(r.gold).toBe(-2400)
    expect(err(logic.apply(s, { type: 'farmPlant', bed: 0, crop: 'potato' } as never, ctx(NOW, 2399)))).toBe('not_enough_gold')
    expect(s.farm).toEqual(newFarm())
  })

  it('18칸 작물(딸기)은 6칸 밭에서 crop_locked', () => {
    const s: State = { ...withIsle(), farm: newFarm() }
    expect(err(logic.apply(s, { type: 'farmPlant', bed: 0, crop: 'berry' } as never, ctx()))).toBe('crop_locked')
    expect(err(logic.apply(s, { type: 'farmBuySeeds', crop: 'berry', n: 1 } as never, ctx()))).toBe('crop_locked')
  })

  it('씨앗 사기: 씨앗값 × n을 gold로, 지갑이 모자라면 not_enough_gold', () => {
    const s: State = { ...withIsle(), farm: newFarm() }
    const r = ok(logic.apply(s, { type: 'farmBuySeeds', crop: 'wheat', n: 3 } as never, ctx()))
    expect(r.gold).toBe(-630)
    expect(r.state.farm!.seeds.wheat).toBe(3)
    expect(err(logic.apply(s, { type: 'farmBuySeeds', crop: 'wheat', n: 3 } as never, ctx(NOW, 629)))).toBe('not_enough_gold')
  })

  it('stock full keeps item in place: 창고 무 999에서 거두기는 칸 유지', () => {
    const planted = ok(logic.apply({ ...withIsle(), farm: newFarm() }, { type: 'farmPlant', bed: 0, crop: 'radish' } as never, ctx())).state
    const full: State = { ...planted, farm: { ...planted.farm!, stock: { radish: STOCK_CAP } } }
    expect(err(logic.apply(full, { type: 'farmHarvest', bed: 0 } as never, ctx(NOW + 20 * MIN)))).toBe('stock_full')
    expect(full.farm!.plots.every((p) => p?.crop === 'radish')).toBe(true)
  })

  it('판매: 본 금액이 다르면 price_mismatch, 창고보다 많으면 bad_items, econRate는 ctx 값을 쓴다', () => {
    const s: State = { ...withIsle(), farm: { ...newFarm(), stock: { potato: 10 } } }
    expect(err(logic.apply(s, { type: 'farmSell', items: { potato: 10 }, seen: 1 } as never, ctx()))).toBe('price_mismatch')
    expect(err(logic.apply(s, { type: 'farmSell', items: { potato: 11 }, seen: 12800 } as never, ctx()))).toBe('bad_items')
    // 한도 6,537(econRate 21,790): 감자 10개 = 10,537
    expect(ok(logic.apply(s, { type: 'farmSell', items: { potato: 10 }, seen: 10537 } as never, ctx(NOW, 0, 21790))).baseGold).toBe(10537)
    // ctx에 econRate가 없으면 econRate(0)의 한도 2,454: 12,800 − (이익 8,800 − 2,454) = 6,454
    expect(ok(logic.apply(s, { type: 'farmSell', items: { potato: 10 }, seen: 6454 } as never, ctx())).baseGold).toBe(6454)
  })

  it('view에 farm이 나가고 publicView에는 없다', () => {
    const s: State = { ...withIsle(), farm: newFarm() }
    expect(logic.view(s, ctx()).farm).toEqual(newFarm())
    expect(logic.publicView!(s)).not.toHaveProperty('farm')
  })
})

describe('농장 시설 짓기 (v34, 플래그 켬)', () => {
  beforeEach(() => {
    h.on = true
  })
  const stoveReady = (mats = { wood: 20, stone: 20, iron: 0 }): State => {
    const i = newIsle('crescent')
    return { ...withIsle(), isle: { ...i, mats }, farm: { ...newFarm(), harvestDays: 1 } }
  }
  const build = (s: State, id: string, seen: number, c = ctx()) => logic.apply(s, { type: 'farmBuild', id, seen } as never, c)

  it('조리대: gold -18,000, 재료 차감, built 추가', () => {
    const r = ok(build(stoveReady(), 'stove', 18000))
    expect(r.gold).toBe(-18000)
    expect(r.state.farm!.built).toEqual(['stove'])
    expect(r.state.isle!.mats).toEqual({ wood: 12, stone: 14, iron: 0 })
  })
  it('거절 순서: bad_facility → built → needs → harvest_days → price_mismatch → not_enough_mats → not_enough_gold', () => {
    const s = stoveReady()
    expect(err(build(s, 'nope', 0))).toBe('bad_facility')
    expect(err(build({ ...s, farm: { ...s.farm!, built: ['stove'] } }, 'stove', 18000))).toBe('built')
    expect(err(build(s, 'coop', 26000))).toBe('needs')
    expect(err(build({ ...s, farm: { ...s.farm!, harvestDays: 0 } }, 'stove', 18000))).toBe('harvest_days')
    expect(err(build(stoveReady({ wood: 0, stone: 0, iron: 0 }), 'stove', 1))).toBe('price_mismatch')
    expect(err(build(stoveReady({ wood: 0, stone: 0, iron: 0 }), 'stove', 18000))).toBe('not_enough_mats')
    expect(err(build(s, 'stove', 18000, ctx(NOW, 17999)))).toBe('not_enough_gold')
  })
  it('가드: 플래그 꺼짐·섬 없음·농장 없음', () => {
    expect(err(build(withIsle(), 'stove', 18000))).toBe('no_farm')
    expect(err(build(logic.init(), 'stove', 18000))).toBe('no_isle')
    h.on = false
    expect(err(build(stoveReady(), 'stove', 18000))).toBe('feature_off')
  })
  it('밭 12칸을 지으면 plots 12, 저장했다 읽어도 12', () => {
    const s: State = { ...stoveReady(), farm: { ...newFarm(), harvestDays: 7 } }
    const r = ok(build(s, 'field12', 70000)).state
    expect(r.farm!.plots).toHaveLength(12)
    expect(logic.migrate(JSON.parse(JSON.stringify(r)), 34).farm!.plots).toHaveLength(12)
  })
  it('econInvest에 시설이 더해지고 기록 farm_built는 0이면 없다', () => {
    const s = stoveReady()
    const r = ok(build(s, 'stove', 18000)).state
    expect(logic.econInvest!(r)).toBe(logic.econInvest!(s) + 19700)
    expect(logic.records!(s).some((x) => x.key === 'farm_built')).toBe(false)
    expect(logic.records!(r).find((x) => x.key === 'farm_built')).toEqual({ key: 'farm_built', value: 1, detail: '1/10' })
  })
})

describe('농장 migrate (v33)', () => {
  it('migrate: v32 세이브 → farm null, 저장된 농장은 migrateFarm으로 읽는다', () => {
    expect(logic.version).toBe(34)
    expect(logic.init().farm).toBeNull()
    expect(logic.migrate({ ...logic.init(), farm: undefined }, 32).farm).toBeNull()
    const saved = { ...newFarm(), stock: { radish: 3 } }
    expect(logic.migrate({ ...logic.init(), farm: saved }, 33).farm).toEqual(saved)
  })
  it('migrate: v33 세이브(시설 짓기 전)는 그대로 읽는다 (v34)', () => {
    const v33 = { ...logic.init(), isle: newIsle('crescent'), farm: { ...newFarm(), stock: { radish: 3 }, harvestDays: 2 } }
    expect(logic.migrate(JSON.parse(JSON.stringify(v33)), 33)).toEqual(v33)
  })
})
