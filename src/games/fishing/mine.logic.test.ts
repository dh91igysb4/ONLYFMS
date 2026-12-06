// 광산 행동(광산 설계 2026-12-04, 계획 작업 3). 운영 플래그는 꺼져 있으므로 research.ts의 mineOn을 바꿔 끼워(h.on) 켠 경로와 꺼진 경로를 본다.
import { beforeEach, describe, expect, it, vi } from 'vitest'
const h = vi.hoisted(() => ({ on: true }))
vi.mock('./research.ts', async (orig) => {
  const m = await orig<typeof import('./research.ts')>()
  return { ...m, mineOn: (flags?: Readonly<{ mine: boolean }>) => (flags ? m.mineOn(flags) : h.on) }
})
import { DEFAULT_AREAS } from './data.ts'
import { econInvest } from './invest.ts'
import { logic, newIsle, type State } from './logic.ts'
import type { Mats } from './isleEcon.ts'
import { floorRocks } from './mine/floors.ts'
import { migrateMine, newMine, type MineState } from './mine/state.ts'
import type { GemId } from './mine/data.ts'
import { descendAction, ladderDown } from './mine/nav.ts'

const NOW = Date.UTC(2026, 11, 4, 3, 0, 0)
type Opt = { now?: number; rng?: () => number; gold?: number }
const mats = (m: Partial<Mats> = {}): Mats => ({ wood: 0, stone: 0, iron: 0, crystal: 0, goldOre: 0, ...m })
const save = (o: { isle?: null; areas?: State['areas']; mats?: Partial<Mats> } = {}): State => {
  const base = logic.init()
  const isle = 'isle' in o && o.isle === null ? null : { ...newIsle('crescent'), mats: mats(o.mats) }
  return { ...base, isle, areas: o.areas ?? [...DEFAULT_AREAS] }
}
const mined = (o: { deepest: number; pick: number; mats?: Partial<Mats>; gems?: Partial<Record<GemId, number>> }): State => {
  const s = save({ areas: [...DEFAULT_AREAS, 'cave'], mats: o.mats })
  return { ...s, isle: { ...s.isle!, tools: { axe: 1, pick: o.pick, shovel: 1 } }, mine: { ...newMine(), deepest: o.deepest, gems: o.gems ?? {} } }
}
const withPending = (s: State): State => ({ ...s, pending: { area: 'village' } as never })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const apply = (s: State, a: any, o: Opt = {}): any => logic.apply(s, a, { now: o.now ?? NOW, rng: o.rng ?? (() => 0.5), gold: o.gold ?? 0 })

beforeEach(() => {
  h.on = true
})

describe('광산 행동', () => {
  it('보수: 나무 20을 쓰고 1층이 열린다. 두 번은 안 된다', () => {
    const s = save({ areas: [...DEFAULT_AREAS, 'cave'], mats: { wood: 20 } })
    const r = apply(s, { type: 'mineRepair' })
    expect(r.state.isle.mats.wood).toBe(0)
    expect(r.state.mine).toEqual(newMine())
    expect(apply(r.state, { type: 'mineRepair' })).toEqual({ error: 'already_repaired' })
    expect(apply(save({ areas: [...DEFAULT_AREAS], mats: { wood: 20 } }), { type: 'mineRepair' })).toEqual({ error: 'need_cave' })
    expect(apply(save({ areas: [...DEFAULT_AREAS, 'cave'], mats: { wood: 19 } }), { type: 'mineRepair' })).toEqual({ error: 'not_enough_wood' })
  })
  it('내려가기: deepest를 한 층씩, 곡괭이 단계가 모자라면 막힌다', () => {
    const s = mined({ deepest: 10, pick: 1 })
    expect(apply(s, { type: 'mineDescend', floor: 9 }).state.mine.deepest).toBe(10)
    expect(apply(s, { type: 'mineDescend', floor: 10 })).toEqual({ error: 'need_pick' })
    expect(apply(mined({ deepest: 10, pick: 2 }), { type: 'mineDescend', floor: 10 }).state.mine.deepest).toBe(11)
    expect(apply(s, { type: 'mineDescend', floor: 11 })).toEqual({ error: 'bad_floor' })
    expect(apply(mined({ deepest: 30, pick: 3 }), { type: 'mineDescend', floor: 30 })).toEqual({ error: 'bad_floor' })
    expect(apply(s, { type: 'mineDescend', floor: 9 }).result).toEqual({ deepest: 10 })
  })
  it('화면이 만든 내려가기 행동을 그대로 넣으면 받아들여지고 deepest가 한 층 늘어난다', () => {
    const s = mined({ deepest: 1, pick: 1 })
    const r = ladderDown(1, s.mine!, 1)
    if ('blocked' in r || !r.descend) throw new Error('descend expected')
    const out = apply(s, descendAction(r))
    expect(out.error).toBeUndefined()
    expect(out.state.mine.deepest).toBe(2)
    // 한 번 더: 2층 사다리에서 3층으로
    const r2 = ladderDown(2, out.state.mine, 1)
    if ('blocked' in r2 || !r2.descend) throw new Error('descend expected')
    expect(apply(out.state, descendAction(r2)).state.mine.deepest).toBe(3)
  })
  it('캐기: 철광석 바위는 곡괭이 단계와 상관없이 1개, 같은 날 두 번은 안 된다 (2026-12-05 결정)', () => {
    const rock = floorRocks(3).find((r) => r.kind === 'iron')!
    const s = mined({ deepest: 3, pick: 2 })
    const r = apply(s, { type: 'mineDig', floor: 3, id: rock.id })
    expect(r.result).toEqual({ mat: 'iron', n: 1 })
    expect(r.state.isle.mats.iron).toBe(1)
    expect(apply(r.state, { type: 'mineDig', floor: 3, id: rock.id })).toEqual({ error: 'gathered' })
  })
  it('캐기: 돌바위·버팀목 더미는 곡괭이 단계와 상관없이 1개(폐광 개편)', () => {
    const rock = floorRocks(3).find((r) => r.kind === 'rock')!
    const r = apply(mined({ deepest: 3, pick: 4 }), { type: 'mineDig', floor: 3, id: rock.id })
    expect(r.result).toEqual({ mat: 'stone', n: 1 })
    expect(r.state.isle.mats.stone).toBe(1)
    const timber = floorRocks(3).find((x) => x.kind === 'timber')!
    const t = apply(mined({ deepest: 3, pick: 4 }), { type: 'mineDig', floor: 3, id: timber.id })
    expect(t.result).toEqual({ mat: 'wood', n: 1 })
    expect(t.state.isle.mats.wood).toBe(1)
  })
  it('캐기: 나무가 가득이면 버팀목 더미를 캐지 못한다', () => {
    const timber = floorRocks(1).find((x) => x.kind === 'timber')!
    expect(apply(mined({ deepest: 1, pick: 1, mats: { wood: 999 } }), { type: 'mineDig', floor: 1, id: timber.id })).toEqual({ error: 'mats_full' })
  })
  it('KST 날짜가 바뀌면 어제 캔 바위를 다시 캔다', () => {
    const rock = floorRocks(1)[0]
    const day1 = Date.parse('2026-12-08T23:59:00+09:00')
    const day2 = Date.parse('2026-12-09T00:01:00+09:00')
    const r1 = apply(mined({ deepest: 1, pick: 1 }), { type: 'mineDig', floor: 1, id: rock.id }, { now: day1 })
    const r2 = apply(r1.state, { type: 'mineDig', floor: 1, id: rock.id }, { now: day2 })
    expect('error' in r2).toBe(false)
    expect(r2.state.mine.gathered).toEqual({ day: '2026-12-09', ids: [rock.id] })
  })
  it('보석 바위는 보석 1개, 종류는 서버 난수', () => {
    const gem = floorRocks(6).find((r) => r.kind === 'gem')!
    const r = apply(mined({ deepest: 6, pick: 3 }), { type: 'mineDig', floor: 6, id: gem.id }, { rng: () => 0 })
    expect(r.result).toEqual({ gem: 'amethyst' })
    expect(r.state.mine.gems).toEqual({ amethyst: 1 })
  })
  it('가득 차면 캐지 못하고 바위도 남는다', () => {
    const rock = floorRocks(1).find((r) => r.kind === 'rock')!
    const s = mined({ deepest: 1, pick: 1, mats: { stone: 999 } })
    expect(apply(s, { type: 'mineDig', floor: 1, id: rock.id })).toEqual({ error: 'mats_full' })
    const gem = floorRocks(6).find((r) => r.kind === 'gem')!
    const g = mined({ deepest: 6, pick: 1, gems: { amethyst: 999 } })
    expect(apply(g, { type: 'mineDig', floor: 6, id: gem.id }, { rng: () => 0 })).toEqual({ error: 'gems_full' })
    // 거절된 바위는 캔 것으로 남지 않는다: 자리를 비우면 같은 날 같은 바위를 다시 캘 수 있다
    const freed = apply({ ...s, isle: { ...s.isle!, mats: mats({ stone: 0 }) } }, { type: 'mineDig', floor: 1, id: rock.id })
    expect('error' in freed).toBe(false)
    const gFreed = apply({ ...g, mine: { ...g.mine!, gems: { amethyst: 998 } } }, { type: 'mineDig', floor: 6, id: gem.id }, { rng: () => 0 })
    expect(gFreed.result).toEqual({ gem: 'amethyst' })
  })
  it('보석: 그 층에서 나올 종류 중 하나라도 가득이면 뽑기 전에 거절(난수와 무관)', () => {
    const gem = floorRocks(16).find((r) => r.kind === 'gem')
    const id = gem ? gem.id : floorRocks(18).find((r) => r.kind === 'gem')!.id
    const floor = gem ? 16 : 18
    const s = mined({ deepest: floor, pick: 2, gems: { ruby: 999 } })
    for (const v of [0, 0.5, 0.99]) expect(apply(s, { type: 'mineDig', floor, id }, { rng: () => v })).toEqual({ error: 'gems_full' })
  })
  it('조작된 층·바위는 거절', () => {
    const s = mined({ deepest: 5, pick: 1 })
    for (const floor of [0, 6, 31, 2.5, '3']) expect(apply(s, { type: 'mineDig', floor, id: floorRocks(1)[0].id })).toEqual({ error: 'bad_floor' })
    expect(apply(s, { type: 'mineDig', floor: 2, id: floorRocks(1)[0].id })).toEqual({ error: 'bad_rock' })
    expect(apply(s, { type: 'mineDig', floor: 1, id: 7 })).toEqual({ error: 'bad_rock' })
    expect(apply(mined({ deepest: 11, pick: 1 }), { type: 'mineDig', floor: 11, id: floorRocks(11)[0].id })).toEqual({ error: 'need_pick' })
  })
  it('보석 팔기: 화면이 본 값이 맞아야 하고 수입은 world 골드·판매 누계', () => {
    const s = mined({ deepest: 1, pick: 1, gems: { amethyst: 2, ruby: 1 } })
    const r = apply(s, { type: 'mineSellGems', items: { amethyst: 2, ruby: 1 }, seen: 7000 })
    expect(r.gold).toBe(7000)
    expect(r.baseGold).toBeUndefined()
    expect(r.state.mine.gems).toEqual({})
    expect(r.state.totalEarned).toBe(s.totalEarned + 7000)
    expect(apply(s, { type: 'mineSellGems', items: { amethyst: 2 }, seen: 2999 })).toEqual({ error: 'price_mismatch' })
    expect(apply(s, { type: 'mineSellGems', items: { amethyst: 3 }, seen: 4500 })).toEqual({ error: 'not_enough_gems' })
    for (const items of [{ amethyst: 0 }, { amethyst: -1 }, { amethyst: 1.5 }, { topaz: 1 }, {}, null, [1]]) {
      expect(apply(s, { type: 'mineSellGems', items, seen: 0 })).toEqual({ error: 'bad_action' })
    }
  })
  it('낚싯줄을 던진 채로는 광산 행동을 못 한다', () => {
    expect(apply(withPending(mined({ deepest: 1, pick: 1 })), { type: 'mineDig', floor: 1, id: floorRocks(1)[0].id })).toEqual({ error: 'busy' })
  })
  it('섬·보수 없음·플래그 꺼짐', () => {
    expect(apply(save({ isle: null }), { type: 'mineRepair' })).toEqual({ error: 'no_isle' })
    expect(apply(save({}), { type: 'mineDig', floor: 1, id: 'f1r0' })).toEqual({ error: 'no_mine' })
    h.on = false
    expect(apply(save({}), { type: 'mineRepair' })).toEqual({ error: 'feature_off' })
    expect(apply(mined({ deepest: 1, pick: 1 }), { type: 'mineDig', floor: 1, id: floorRocks(1)[0].id })).toEqual({ error: 'feature_off' })
  })
  it('v36 세이브는 mine null, 망가진 mine은 고쳐 읽는다', () => {
    const v36 = structuredClone(save({ mats: { wood: 3 } })) as Partial<State>
    delete v36.mine
    expect(logic.migrate(v36, 36).mine).toBeNull()
    expect(logic.migrate({ ...structuredClone(save({})), mine: 'x' }, 37).mine).toBeNull()
    expect(migrateMine({ deepest: 99, gathered: { day: 3, ids: [1, 'f1r0'] }, gems: { ruby: 5000, topaz: 1, amethyst: -2 } }))
      .toEqual({ deepest: 30, gathered: { day: '', ids: ['f1r0'] }, gems: { ruby: 999 } })
  })
  it('투자액: 보수한 세이브는 나무 20 × 100 = 2,000 더', () => {
    expect(econInvest(mined({ deepest: 1, pick: 1 })) - econInvest(save({ areas: [...DEFAULT_AREAS, 'cave'] }))).toBe(2000)
  })
  it('view는 mine을 그대로 내보낸다', () => {
    const s = mined({ deepest: 4, pick: 1 })
    expect((logic.view(s, { now: NOW, rng: () => 0.5, gold: 0 } as never) as { mine: MineState | null }).mine).toEqual(s.mine)
  })
})
