import { describe, expect, it, vi } from 'vitest'
import { conditionsAt } from './clock.ts'
import { MAX_FIGHT_MS, MIN_FIGHT_MS, SPECIES } from './data.ts'
import { SHINY_CHANCE, SPECIAL_IDS } from './gallery.ts'
import { fishSellPrice, logic, type Action, type State } from './logic.ts'

const now = Date.UTC(2026, 11, 20, 7)
const ctx = { now, rng: () => 0.5, gold: 1_000_000 }
const land = { type: 'resolve', success: true, perfect: false } as const
const hookedAt = now - MIN_FIGHT_MS
function play(state: State, action: Action, c = ctx) {
  const r = logic.apply(state, action, c)
  if ('error' in r) throw new Error(r.error)
  return r
}
// 오늘 과제를 미리 뽑아 아래 rng 호출 수에 데일리 추첨이 섞이지 않게 한다.
const base = play(logic.init(), { type: 'dailyOpen' }).state
function hooked(species: string, state = base): State {
  const s = SPECIES.find((s) => s.id === species)!
  return { ...state, pending: {
    species, sizeCm: s.minCm, biteDelayMs: 2000, startedAt: hookedAt - 2000, hookedAt, area: s.area,
    spot: s.spots?.[0] ?? 'shore', cond: conditionsAt(now), power: 1, ...(state.legends.includes(species) ? { target: species } : {}),
  } }
}
const shiny = { ...ctx, rng: () => 0 }

describe('색이 다른 전설·신화', () => {
  it('전설·신화 16종을 최초 또는 연구 낚시로 잡을 때마다 2.5%로 판정한다', () => {
    expect(SPECIAL_IDS).toHaveLength(16)
    expect(SHINY_CHANCE).toBe(0.025)
    for (const id of SPECIAL_IDS) {
      const normal = play(hooked(id), land).state
      const recatch = hooked(id, normal)
      const won = play(recatch, land, { ...ctx, rng: () => 0.024999 }).state
      expect(won.bag[1]).toMatchObject({ species: id, shiny: true, origin: 'recatch' })
      expect(play(recatch, land, { ...ctx, rng: () => 0.025 }).state.bag[1].shiny).toBeUndefined()
    }
  })

  it.each(SPECIAL_IDS)('%s 최초 포획에서 서버가 한 번 추첨한다. 판매가·업적·버프는 일반색과 같다', (id) => {
    const s = hooked(id)
    const rng = vi.fn(() => 0.024999)
    const r = play(s, land, { ...ctx, rng })
    expect(rng).toHaveBeenCalledTimes(1)
    expect(r.result).toMatchObject({ caught: { species: id, locked: true, shiny: true, origin: 'first' } })
    expect(r.state.dex[id]).toMatchObject({ count: 1, shinyCount: 1 })
    const normal = play(s, land, { ...ctx, rng: () => 0.025 }).state
    expect(normal.bag[0]).not.toHaveProperty('shiny')
    expect(normal.dex[id]).not.toHaveProperty('shinyCount')
    expect(fishSellPrice(r.state.bag[0], r.state.buffs)).toBe(fishSellPrice(normal.bag[0], normal.buffs))
    expect(r.state.stats).toEqual(normal.stats)
    expect(r.state.buffs).toEqual(normal.buffs)
    expect(r.state.achv).toEqual(normal.achv)
    expect(logic.records(r.state)).toEqual(logic.records(normal))
  })

  it('일반 어종·실패·시간 초과·중복 처리에는 추첨이 없고 요청에 쓴 색상은 무시한다', () => {
    const rng = vi.fn(() => 0)
    const s = hooked('grouper')
    const forged = { ...land, shiny: true }
    const common = play(hooked('anchovy'), forged, { ...ctx, rng }).state
    expect(common.bag[0]).not.toHaveProperty('shiny')
    expect(common.dex.anchovy).not.toHaveProperty('shinyCount')
    expect(play(s, { ...land, success: false }, { ...ctx, rng }).state.dex).toEqual({})
    expect(play(s, land, { ...ctx, now: hookedAt + MAX_FIGHT_MS + 1, rng }).state.dex).toEqual({})
    expect(logic.apply(s, land, { ...ctx, now: hookedAt, rng })).toEqual({ error: 'too_early' })
    const normal = play(s, forged).state
    expect(normal.bag[0]).not.toHaveProperty('shiny')
    expect(logic.apply(normal, land, { ...ctx, rng })).toEqual({ error: 'no_pending' })
    expect(rng).not.toHaveBeenCalled()
  })

  it('연구 미끼로 재포획해 기증하고 전시해도 도감 기록이 남는다', () => {
    const found = play(hooked('grouper'), land).state
    const s: State = {
      ...found, rodTier: 5, gallery: { ...found.gallery, donated: { grouper: 1 } },
      econ: { ...found.econ, license: true, baits: { ...found.econ.baits, legend: 1 }, pity: { grouper: 49 } },
    }
    const cast = play(s, { type: 'cast', area: 'village', spot: 'pier', power: 1, bait: 'legend', target: 'grouper' }).state
    expect(cast.pending?.species).toBe('grouper')
    const bite = now + cast.pending!.biteDelayMs
    const hook = play(cast, { type: 'hook' }, { ...ctx, now: bite }).state
    // 업데이트 전 입질이 온 채 저장한 연구 낚시도 새 버전에서 이어진다.
    const resumed = logic.migrate(JSON.parse(JSON.stringify(hook)), 56)
    expect(resumed.pending).toEqual(hook.pending)
    const r = play(resumed, land, { ...shiny, now: bite + MIN_FIGHT_MS }).state
    expect(r.bag[1]).toMatchObject({ origin: 'recatch', shiny: true, locked: true })
    expect(r.stats.researchCatches).toBe(1)
    expect(r.econ.pity).toEqual({})
    const given = play(r, { type: 'donate', index: 1, id: r.bag[1].id }).state
    expect(given.bag).toEqual(found.bag)
    const displayed = play(given, { type: 'exhibit', species: 'grouper', price: 100_000 })
    expect(displayed.gold).toBe(-100_000)
    expect(displayed.state.dex.grouper).toMatchObject({ count: 2, shinyCount: 1 })
    expect(displayed.state.gallery.shinyExhibits).toEqual(['grouper'])
  })

  it('이미 전시 중이면 다른 색을 처음 발견했을 때만 바꾸고 이후에는 저장한 색을 유지한다', () => {
    const found = play(hooked('imugi'), land).state
    const s = { ...found, gallery: { ...found.gallery, exhibits: ['imugi'] } }
    const action = { type: 'setExhibitShiny', species: 'imugi', shiny: true } as const
    expect(logic.apply(s, action, ctx)).toEqual({ error: 'not_discovered' })
    const first = play(hooked('imugi', s), land, shiny).state
    expect(first.gallery.shinyExhibits).toEqual(['imugi'])
    expect(logic.apply({ ...first, gallery: base.gallery }, action, ctx)).toEqual({ error: 'not_discovered' })
    expect(logic.apply(first, { ...action, species: 'anchovy' }, ctx)).toEqual({ error: 'bad_action' })
    expect(logic.apply(first, { ...action, shiny: 1 as never }, ctx)).toEqual({ error: 'bad_action' })
    const normal = play(first, { ...action, shiny: false })
    expect(normal).toEqual({ state: { ...first, gallery: s.gallery } })
    const again = play(hooked('imugi', normal.state), land, shiny).state
    const last = play(hooked('imugi', again), land).state
    expect(last.dex.imugi).toMatchObject({ count: 4, shinyCount: 2 })
    expect(last.gallery.shinyExhibits).toBeUndefined()
    expect(play(last, action)).toEqual({ state: { ...last, gallery: first.gallery } })
    expect(play(first, action)).toEqual({ state: first })
  })

  it('냉장고와 가방에서 색과 잠금을 보존하고 판매 후에도 도감에 남긴다', () => {
    const s = play(hooked('grouper'), land, shiny).state
    expect(logic.apply(s, { type: 'sell' }, ctx)).toEqual({ error: 'bag_empty' })
    const { id, species, sizeCm } = s.bag[0]
    const move = { index: 0, id, species, sizeCm }
    const stored = play(s, { type: 'store', ...move }).state
    const saved = logic.migrate(JSON.parse(JSON.stringify(stored)), 57)
    expect(saved.fridge).toEqual(s.bag)
    const back = play(saved, { type: 'takeOut', ...move }).state
    expect(back.bag).toEqual(s.bag)
    const unlocked = play(back, { type: 'lock', index: 0, id, locked: false }).state
    expect(unlocked.bag[0].shiny).toBe(true)
    const sold = play(unlocked, { type: 'sell' }).state
    expect(sold.bag).toEqual([])
    expect(sold.dex.grouper.shinyCount).toBe(1)
  })

  it('v56은 색을 소급하지 않고 v57은 발견·전시가 모두 유효한 선택만 복원한다', () => {
    const old = play(hooked('grouper'), land).state
    const raw = {
      ...old, bag: [{ ...old.bag[0], shiny: true }, { ...old.bag[0], id: 2, species: 'anchovy', shiny: true }],
      dex: {
        grouper: { ...old.dex.grouper, shinyCount: 8 }, anchovy: { count: 1, maxCm: 12, shinyCount: 1 },
        imugi: { count: 1, maxCm: 500, shinyCount: -1 }, 'dragon-king': { count: 2, maxCm: 700, shinyCount: 1 },
      },
      gallery: { ...old.gallery, exhibits: ['grouper', 'imugi'], shinyExhibits: ['imugi', 'grouper', 'grouper', 'anchovy', 'dragon-king'] },
    }
    const legacy = logic.migrate(raw, 56)
    expect(legacy.gallery.exhibits).toEqual(raw.gallery.exhibits)
    expect(legacy.gallery.shinyExhibits).toBeUndefined()
    expect(legacy.dex.grouper).toEqual(old.dex.grouper)
    expect(legacy.bag[0]).toEqual(old.bag[0])
    const saved = logic.migrate(raw, 57)
    expect(saved.bag[0].shiny).toBe(true)
    expect(saved.bag[1].shiny).toBeUndefined()
    expect(saved.dex.grouper.shinyCount).toBe(1)
    expect(saved.dex.anchovy.shinyCount).toBeUndefined()
    expect(saved.dex.imugi.shinyCount).toBeUndefined()
    expect(saved.gallery.shinyExhibits).toEqual(['grouper'])
    expect(logic.migrate(saved, 57)).toEqual(saved)
  })
})
