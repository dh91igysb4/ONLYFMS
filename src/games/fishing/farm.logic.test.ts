// 농장 밭·출하 행동(개인 농장 설계 2026-12-04, 계획 Task 5). 운영 플래그는 켜져 있으므로
// 이 시험은 research.ts의 farmOn을 바꿔 끼워(h.on, 기본 꺼짐) 꺼진 경로와 켠 경로를 모두 검사한다.
import { beforeEach, describe, expect, it, vi } from 'vitest'
const h = vi.hoisted(() => ({ on: false }))
vi.mock('./research.ts', async (orig) => {
  const m = await orig<typeof import('./research.ts')>()
  return { ...m, farmOn: (flags?: Readonly<{ farm: boolean }>) => (flags ? m.farmOn(flags) : h.on) }
})
import { logic, newIsle, type State } from './logic.ts'
import { STOCK_CAP } from './farm/data.ts'
import { newFarm, type FarmState } from './farm/state.ts'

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
  it('farm actions rejected when flag off: 플래그가 꺼지면 모든 농장 행동은 feature_off', async () => {
    const real = await vi.importActual<typeof import('./research.ts')>('./research.ts')
    expect(real.farmOn({ farm: false })).toBe(false)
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

  it('시작 → 이랑 0에 무 6칸(씨앗 무료) → 20분 뒤 거두기 → 창고 무 6 → 판매 baseGold 2,100, gold 없음', () => {
    const r0 = ok(logic.apply(withIsle(), { type: 'farmStart' } as never, ctx()))
    expect(r0.state.farm).toEqual(newFarm())
    expect(r0.gold).toBeUndefined()
    const r1 = ok(logic.apply(r0.state, { type: 'farmPlant', bed: 0, crop: 'radish' } as never, ctx()))
    expect(r1.gold).toBeUndefined()
    expect(r1.state.farm!.plots.slice(0, 6).every((p) => p?.crop === 'radish' && p.readyAt === NOW + 20 * MIN)).toBe(true)
    expect(r1.state.farm!.plots.slice(6).every((p) => p === null)).toBe(true)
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
    expect(full.farm!.plots.slice(0, 6).every((p) => p?.crop === 'radish')).toBe(true)
  })

  it('판매: 본 금액이 다르면 price_mismatch, 창고보다 많으면 bad_items, econRate는 ctx 값을 쓴다', () => {
    const s: State = { ...withIsle(), farm: { ...newFarm(), stock: { potato: 10 } } }
    expect(err(logic.apply(s, { type: 'farmSell', items: { potato: 10 }, seen: 1 } as never, ctx()))).toBe('price_mismatch')
    expect(err(logic.apply(s, { type: 'farmSell', items: { potato: 11 }, seen: 12800 } as never, ctx()))).toBe('bad_items')
    // 한도 6,537(econRate 21,790): 감자 10개 = 10,537
    expect(ok(logic.apply(s, { type: 'farmSell', items: { potato: 10 }, seen: 10537 } as never, ctx(NOW, 0, 21790))).baseGold).toBe(10537)
    // ctx에 econRate가 없으면 econRate(0)(8,190)의 한도 2,457: 12,800 − (이익 8,800 − 2,457) = 6,457
    expect(ok(logic.apply(s, { type: 'farmSell', items: { potato: 10 }, seen: 6457 } as never, ctx())).baseGold).toBe(6457)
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
  const stoveReady = (mats = { wood: 20, stone: 20, iron: 0, crystal: 0, goldOre: 0 }): State => {
    const i = newIsle('crescent')
    return { ...withIsle(), isle: { ...i, mats }, farm: { ...newFarm(), harvestDays: 1 } }
  }
  const build = (s: State, id: string, seen: number, c = ctx()) => logic.apply(s, { type: 'farmBuild', id, seen } as never, c)

  it('조리대: gold -18,000, 재료 차감, built 추가', () => {
    const r = ok(build(stoveReady(), 'stove', 18000))
    expect(r.gold).toBe(-18000)
    expect(r.state.farm!.built).toEqual(['stove'])
    expect(r.state.isle!.mats).toEqual({ wood: 12, stone: 14, iron: 0, crystal: 0, goldOre: 0 })
  })
  it('거절 순서: bad_facility → built → needs → harvest_days → price_mismatch → not_enough_mats → not_enough_gold', () => {
    const s = stoveReady()
    expect(err(build(s, 'nope', 0))).toBe('bad_facility')
    expect(err(build({ ...s, farm: { ...s.farm!, built: ['stove'] } }, 'stove', 18000))).toBe('built')
    expect(err(build(s, 'coop', 26000))).toBe('needs')
    expect(err(build({ ...s, farm: { ...s.farm!, harvestDays: 0 } }, 'stove', 18000))).toBe('harvest_days')
    expect(err(build(stoveReady({ wood: 0, stone: 0, iron: 0, crystal: 0, goldOre: 0 }), 'stove', 1))).toBe('price_mismatch')
    expect(err(build(stoveReady({ wood: 0, stone: 0, iron: 0, crystal: 0, goldOre: 0 }), 'stove', 18000))).toBe('not_enough_mats')
    expect(err(build(s, 'stove', 18000, ctx(NOW, 17999)))).toBe('not_enough_gold')
  })
  it('가드: 플래그 꺼짐·섬 없음·농장 없음', () => {
    expect(err(build(withIsle(), 'stove', 18000))).toBe('no_farm')
    expect(err(build(logic.init(), 'stove', 18000))).toBe('no_isle')
    h.on = false
    expect(err(build(stoveReady(), 'stove', 18000))).toBe('feature_off')
  })
  it('밭 확장 1(field12)을 지으면 plots 24, 저장했다 읽어도 24', () => {
    const s: State = { ...stoveReady(), farm: { ...newFarm(), harvestDays: 7 } }
    const r = ok(build(s, 'field12', 70000)).state
    expect(r.farm!.plots).toHaveLength(24)
    expect(logic.migrate(JSON.parse(JSON.stringify(r)), logic.version).farm!.plots).toHaveLength(24)
  })
  it('econInvest에 시설이 더해지고 기록 farm_built는 0이면 없다', () => {
    const s = stoveReady()
    const r = ok(build(s, 'stove', 18000)).state
    expect(logic.econInvest!(r)).toBe(logic.econInvest!(s) + 19700)
    expect(logic.records!(s).some((x) => x.key === 'farm_built')).toBe(false)
    expect(logic.records!(r).find((x) => x.key === 'farm_built')).toEqual({ key: 'farm_built', value: 1, detail: '1/10' })
  })
})

describe('농장 가축 (v35, 플래그 켬)', () => {
  beforeEach(() => {
    h.on = true
  })
  const coopFarm = (over: Partial<FarmState> = {}): State => ({ ...withIsle(), farm: { ...newFarm(), built: ['stove', 'coop'], ...over } })
  const buy = (s: State, kind: string, seen: number, c = ctx()) => logic.apply(s, { type: 'farmBuyAnimal', kind, seen } as never, c)
  const tend = (s: State, facility: string, c = ctx()) => logic.apply(s, { type: 'farmTend', facility } as never, c)

  it('닭 사기: gold -2,000, 마리 추가', () => {
    const r = ok(buy(coopFarm(), 'chicken', 2000))
    expect(r.gold).toBe(-2000)
    expect(r.state.farm!.animals).toEqual([{ id: 1, kind: 'chicken', fedAt: null, cycles: 0, ready: 0 }])
  })
  it('거절: price_mismatch(숫자 아님 포함)·not_enough_gold·no_facility·full', () => {
    expect(err(buy(coopFarm(), 'chicken', 1))).toBe('price_mismatch')
    expect(err(buy(coopFarm(), 'chicken', '2000' as never))).toBe('price_mismatch')
    expect(err(buy(coopFarm(), 'chicken', 2000, ctx(NOW, 1999)))).toBe('not_enough_gold')
    expect(err(buy(coopFarm(), 'cow', 10500))).toBe('no_facility')
    const three = [1, 2, 3].map((id) => ({ id, kind: 'chicken' as const, fedAt: null, cycles: 0, ready: 0 }))
    expect(err(buy(coopFarm({ animals: three }), 'chicken', 2000))).toBe('full')
  })
  it('돌보기: 먹이값은 gold 음수, 결과에 got·feedCost·unfed', () => {
    const s = coopFarm({ animals: [{ id: 1, kind: 'chicken', fedAt: null, cycles: 0, ready: 0 }] })
    const r = ok(tend(s, 'coop'))
    expect(r.gold).toBe(-160)
    expect(r.result).toMatchObject({ got: {}, feedCost: 160, unfed: 0 })
    const broke = ok(tend(s, 'coop', ctx(NOW, 0)))
    expect(broke.gold).toBeUndefined()
    expect(broke.result).toMatchObject({ unfed: 1 })
  })
  it('가드: 플래그 꺼짐·섬 없음·농장 없음', () => {
    expect(err(tend(withIsle(), 'coop'))).toBe('no_farm')
    expect(err(tend(logic.init(), 'coop'))).toBe('no_isle')
    h.on = false
    expect(err(tend(coopFarm(), 'coop'))).toBe('feature_off')
  })
})

describe('농장 가공 설비 (v36, 플래그 켬)', () => {
  beforeEach(() => {
    h.on = true
  })
  const kitchen = (over: Partial<FarmState> = {}): State => ({ ...withIsle(), farm: { ...newFarm(), built: ['stove', 'mill'], ...over } })
  const mach = (s: State, facility: string, load?: string[], c = ctx()) => logic.apply(s, { type: 'farmMachine', facility, ...(load ? { load } : {}) } as never, c)

  it('넣기: gold -수수료, 결과에 got·fees, 작업 시각은 ctx.now', () => {
    const r = ok(mach(kitchen({ stock: { potato: 3 } }), 'stove', ['soup']))
    expect(r.gold).toBe(-200)
    expect(r.result).toMatchObject({ got: {}, fees: 200 })
    expect(r.state.farm!.queues.stove).toEqual([{ recipe: 'soup', startAt: NOW, doneAt: NOW + 40 * 60_000 }])
  })
  it('꺼내기만 하면 gold 없음', () => {
    const s = kitchen({ queues: { stove: [{ recipe: 'soup', startAt: 0, doneAt: 1 }] } })
    const r = ok(mach(s, 'stove'))
    expect(r.gold).toBeUndefined()
    expect(r.result).toMatchObject({ got: { soup: 1 }, fees: 0 })
    expect(r.state.farm!.stock.soup).toBe(1)
  })
  it('거절은 에러 코드 그대로, 지갑 부족은 not_enough_gold', () => {
    expect(err(mach(kitchen({ stock: { potato: 3 } }), 'stove', ['soup'], ctx(NOW, 199)))).toBe('not_enough_gold')
    expect(err(mach(kitchen(), 'stove', ['soup']))).toBe('no_inputs')
    expect(err(mach(kitchen(), 'coop'))).toBe('bad_facility')
  })
  it('가드: 플래그 꺼짐·섬 없음·농장 없음', () => {
    expect(err(mach(withIsle(), 'stove'))).toBe('no_farm')
    expect(err(mach(logic.init(), 'stove'))).toBe('no_isle')
    h.on = false
    expect(err(mach(kitchen(), 'stove'))).toBe('feature_off')
  })
  it('migrate: v35 세이브(설비 전)는 그대로 읽고, 대기열·사료도 왕복한다 (v36)', () => {
    const v35 = { ...logic.init(), isle: newIsle('crescent'), farm: { ...newFarm(), built: ['stove', 'mill'] as const, stock: { radish: 3 } } }
    expect(logic.migrate(JSON.parse(JSON.stringify(v35)), 35)).toEqual(v35)
    const busy = { ...v35, farm: { ...v35.farm, feed: { chicken: 3 }, queues: { stove: [{ recipe: 'soup', startAt: 5, doneAt: 9 }, { recipe: 'pickle', startAt: 9, doneAt: 20 }] } } }
    expect(logic.migrate(JSON.parse(JSON.stringify(busy)), 36)).toEqual(busy)
  })
})

describe('농장 시설 짓기 seen 형식 (v34 후속)', () => {
  beforeEach(() => {
    h.on = true
  })
  it('seen이 숫자가 아니면 price_mismatch', () => {
    const i = newIsle('crescent')
    const s: State = { ...withIsle(), isle: { ...i, mats: { wood: 20, stone: 20, iron: 0, crystal: 0, goldOre: 0 } }, farm: { ...newFarm(), harvestDays: 1 } }
    expect(err(logic.apply(s, { type: 'farmBuild', id: 'stove' } as never, ctx()))).toBe('price_mismatch')
    expect(err(logic.apply(s, { type: 'farmBuild', id: 'stove', seen: '18000' } as never, ctx()))).toBe('price_mismatch')
  })
})

describe('농장 migrate (v33)', () => {
  it('migrate: v32 세이브 → farm null, 저장된 농장은 migrateFarm으로 읽는다', () => {
    expect(logic.version).toBe(57)
    expect(logic.init().farm).toBeNull()
    expect(logic.migrate({ ...logic.init(), farm: undefined }, 32).farm).toBeNull()
    const saved = { ...newFarm(), stock: { radish: 3 } }
    expect(logic.migrate({ ...logic.init(), farm: saved }, 33).farm).toEqual(saved)
  })
  it('migrate: v48 세이브의 밭(6·12·18칸)은 옛 칸을 그대로 두고 2배로 늘린다 (v49)', () => {
    const planted = { crop: 'potato' as const, readyAt: 123 }
    for (const [built, old] of [[[], 6], [['field12'], 12], [['field12', 'field18'], 18]] as const) {
      const plots = Array.from({ length: old }, (_, i) => (i === old - 1 ? planted : null))
      const v48 = { ...logic.init(), isle: newIsle('crescent'), farm: { ...newFarm(), built: [...built], plots } }
      const m = logic.migrate(JSON.parse(JSON.stringify(v48)), 48).farm!
      expect(m.plots).toHaveLength(old * 2)
      expect(m.plots[old - 1]).toEqual(planted)
      expect(m.plots.slice(old).every((p) => p === null)).toBe(true)
      expect(m.built).toEqual(built)
    }
  })
  it('migrate: v33 세이브(시설 짓기 전)는 그대로 읽는다 (v34)', () => {
    const v33 = { ...logic.init(), isle: newIsle('crescent'), farm: { ...newFarm(), stock: { radish: 3 }, harvestDays: 2 } }
    expect(logic.migrate(JSON.parse(JSON.stringify(v33)), 33)).toEqual(v33)
  })
  it('migrate: v34 세이브(가축 전)는 그대로 읽는다 (v35)', () => {
    const v34 = { ...logic.init(), isle: newIsle('crescent'), farm: { ...newFarm(), built: ['stove', 'coop'] as const, stock: { radish: 3 } } }
    expect(logic.migrate(JSON.parse(JSON.stringify(v34)), 34)).toEqual(v34)
    const withAnimal = { ...v34, farm: { ...v34.farm, animals: [{ id: 2, kind: 'chicken', fedAt: 5, cycles: 0, ready: 1 }] } }
    expect(logic.migrate(JSON.parse(JSON.stringify(withAnimal)), 35)).toEqual(withAnimal)
  })
})
