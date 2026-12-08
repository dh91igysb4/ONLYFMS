// 폐광 탐험 행동의 logic 연결(탐험 개편 설계 2026-12-08-mine-explore-design.md, v42). research.ts의 mineOn을 바꿔 끼워(h.on) 켠 경로와 꺼진 경로를 본다.
// 규칙 세부는 mine/actions.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest'
const h = vi.hoisted(() => ({ on: true }))
vi.mock('./research.ts', async (orig) => {
  const m = await orig<typeof import('./research.ts')>()
  return { ...m, mineOn: (flags?: Readonly<{ mine: boolean }>) => (flags ? m.mineOn(flags) : h.on) }
})
import { DEFAULT_AREAS } from './data.ts'
import { econInvest } from './invest.ts'
import { logic, newIsle, type State, type View } from './logic.ts'
import { MAT_CAP, type Mats } from './isleEcon.ts'
import { BOMB_COST, BOMB_DAILY, ENERGY_DAY, type GemId } from './mine/data.ts'
import { ENERGY_UNSET_AT, type MineView } from './mine/actions.ts'
import { newMine, type MineFloor, type MineObj } from './mine/state.ts'

const NOW = Date.UTC(2026, 11, 8, 3, 0, 0)
type Opt = { now?: number; rng?: () => number; gold?: number }
const mats = (m: Partial<Mats> = {}): Mats => ({ wood: 0, stone: 0, iron: 0, crystal: 0, goldOre: 0, ...m })
const save = (o: { isle?: null; areas?: State['areas']; mats?: Partial<Mats> } = {}): State => {
  const base = logic.init()
  const isle = 'isle' in o && o.isle === null ? null : { ...newIsle('crescent'), mats: mats(o.mats) }
  return { ...base, isle, areas: o.areas ?? [...DEFAULT_AREAS] }
}
const ROWS = ['WWWWWWW', 'W_____W', 'W_____W', 'W_____W', 'W_____W', 'W_____W', 'WWWWWWW']
const room = (objs: MineObj[], over: Partial<MineFloor> = {}): MineFloor => ({
  floor: 3, tpl: 0, rows: ROWS, up: { tx: 1, ty: 1, facing: 'up' }, lift: null, objs, hidden: null, exit: null, ...over,
})
const FILL: MineObj[] = [[1, 5, 'rock', 1], [2, 5, 'rock', 1], [3, 5, 'rock', 1], [4, 5, 'rock', 1], [5, 5, 'rock', 1]]
const mined = (o: { deepest?: number; pick?: number; mats?: Partial<Mats>; gems?: Partial<Record<GemId, number>>; here?: MineFloor | null; bombs?: number; energy?: number }): State => {
  const s = save({ areas: [...DEFAULT_AREAS, 'cave'], mats: o.mats })
  return {
    ...s,
    isle: { ...s.isle!, tools: { axe: 1, pick: o.pick ?? 1, shovel: 1 } },
    mine: { ...newMine(NOW), deepest: o.deepest ?? 1, gems: o.gems ?? {}, here: o.here ?? null, bombs: o.bombs ?? 0, energy: { v: o.energy ?? ENERGY_DAY, at: NOW } },
  }
}
const withPending = (s: State): State => ({ ...s, pending: { area: 'village' } as never })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const apply = (s: State, a: any, o: Opt = {}): any => logic.apply(s, a, { now: o.now ?? NOW, rng: o.rng ?? (() => 0.5), gold: o.gold ?? 0 })
const view = (s: State, now = NOW): View => logic.view(s, { now, rng: () => 0.5, gold: 0 } as never)
const mv = (s: State, now = NOW): MineView => view(s, now).mine!
/** 시드 난수(mulberry32) */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

beforeEach(() => {
  h.on = true
})

describe('폐광 탐험 행동(v42)', () => {
  it('logic.version 47', () => {
    expect(logic.version).toBe(47)
  })
  it('보수: 나무 20을 쓰고 체력 하루치로 연다. 두 번은 안 된다', () => {
    const s = save({ areas: [...DEFAULT_AREAS, 'cave'], mats: { wood: 20 } })
    const r = apply(s, { type: 'mineRepair' })
    expect(r.state.isle.mats.wood).toBe(0)
    expect(r.state.mine).toEqual(newMine(NOW))
    expect(apply(r.state, { type: 'mineRepair' })).toEqual({ error: 'already_repaired' })
    expect(apply(save({ areas: [...DEFAULT_AREAS], mats: { wood: 20 } }), { type: 'mineRepair' })).toEqual({ error: 'need_cave' })
    expect(apply(save({ areas: [...DEFAULT_AREAS, 'cave'], mats: { wood: 19 } }), { type: 'mineRepair' })).toEqual({ error: 'not_enough_wood' })
  })
  it('mineEnter 1: view에 층이 있고 숨은 칸은 드러나지 않는다', () => {
    const r = apply(mined({}), { type: 'mineEnter', floor: 1 }, { rng: mulberry32(7) })
    expect(r.result).toEqual({ floor: 1 })
    const here = r.state.mine.here as MineFloor
    expect(here.hidden).not.toBeNull()
    const v = mv(r.state)
    expect(v.here).not.toBeNull()
    expect(Object.keys(v.here!).sort()).toEqual(['exit', 'floor', 'lift', 'objs', 'rows', 'up'])
    expect(JSON.stringify(v)).not.toContain('hidden')
    expect(JSON.stringify(v)).not.toContain('tpl')
    // 숨은 칸 물체도 다른 물체와 같은 모양([x, y, 종류, 내구도])
    const [hx, hy] = here.hidden!
    const o = v.here!.objs.find((x) => x[0] === hx && x[1] === hy)!
    expect(o).toHaveLength(4)
    expect(v.here!.exit).toBeNull()
    expect(v).toMatchObject({ deepest: 1, bombs: 0, energy: ENERGY_DAY - 1, energyDay: ENERGY_DAY, energyMax: ENERGY_DAY * 3 }) // 입장 체력 1
  })
  it('mineEnter: 엘리베이터 층만, 곡괭이 구간, 언제나 새 층', () => {
    expect(apply(mined({ deepest: 1 }), { type: 'mineEnter', floor: 5 })).toEqual({ error: 'bad_floor' })
    expect(apply(mined({ deepest: 15, pick: 1 }), { type: 'mineEnter', floor: 15 })).toEqual({ error: 'need_pick' })
    const s = mined({ deepest: 15, pick: 2, here: room([[3, 3, 'rock', 1]]) })
    const r = apply(s, { type: 'mineEnter', floor: 10 }, { rng: mulberry32(3) })
    expect(r.state.mine.here.floor).toBe(10)
    expect(r.state.mine.deepest).toBe(15)
  })
  it('mineEnter(v44): 체력 1을 쓰고, 0이면 no_energy. 이어 하기·나가기·사다리는 체력을 안 쓴다', () => {
    const r = apply(mined({ deepest: 10, energy: 3 }), { type: 'mineEnter', floor: 10 }, { rng: mulberry32(5) })
    expect(r.state.mine.energy).toEqual({ v: 2, at: NOW })
    expect(apply(mined({ deepest: 10, energy: 0 }), { type: 'mineEnter', floor: 1 })).toEqual({ error: 'no_energy' })
    const left = apply(r.state, { type: 'mineLeave' })
    expect(left.state.mine.energy).toEqual({ v: 2, at: NOW })
  })
  it('v43 세이브(폐광 체력·머무는 층 포함)는 그대로 옮겨진다(세이브 형식 변화 없음)', () => {
    const raw = mined({ deepest: 12, energy: 40, here: room([[3, 3, 'rock', 1]]), bombs: 2 })
    expect(logic.migrate(structuredClone(raw), 43)).toEqual(raw)
  })
  it('mineHit: 돌바위는 곡괭이 1로 한 번, 체력 −1, 물체 사라짐', () => {
    const s = mined({ here: room([[3, 3, 'rock', 1], ...FILL]) })
    const r = apply(s, { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, { rng: () => 0.4 })
    expect(r.result).toMatchObject({ broke: true, hp: 0, got: [{ mat: 'stone', n: 1 }], exit: null })
    expect(r.state.isle.mats.stone).toBe(1)
    expect(r.state.mine.here.objs.some((o: MineObj) => o[0] === 3 && o[1] === 3)).toBe(false)
    expect(mv(r.state).energy).toBe(ENERGY_DAY - 1)
  })
  it('mineHit: 철(hp 2)은 곡괭이 1로 두 번, 곡괭이 2로 한 번', () => {
    const s = mined({ here: room([[3, 3, 'iron', 2], ...FILL]) })
    // rng 0.5: 철광석 확률(1구간 YIELDS)에 들고 무작위 출구는 안 나온다
    const hitIt = (st: State) => apply(st, { type: 'mineHit', tx: 3, ty: 3, at: { tx: 2, ty: 3 } }, { rng: () => 0.5 })
    const a = hitIt(s)
    expect(a.result).toMatchObject({ broke: false, hp: 1 })
    const b = hitIt(a.state)
    expect(b.result).toMatchObject({ broke: true, got: [{ mat: 'iron', n: 1 }] })
    expect(mv(b.state).energy).toBe(ENERGY_DAY - 2)
    const c = hitIt({ ...s, isle: { ...s.isle!, tools: { ...s.isle!.tools, pick: 2 } } })
    expect(c.result).toMatchObject({ broke: true })
  })
  it('잡초는 체력 0에서도 깨진다. 체력 0이면 돌바위는 no_energy', () => {
    const s = mined({ energy: 0, here: room([[3, 3, 'weed', 1], [4, 4, 'rock', 1], ...FILL]) })
    const r = apply(s, { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } })
    expect(r.result).toMatchObject({ broke: true, got: [] })
    expect(apply(s, { type: 'mineHit', tx: 4, ty: 4, at: { tx: 4, ty: 3 } })).toEqual({ error: 'no_energy' })
  })
  it('자리: 대각·두 칸 떨어짐·물체 칸은 bad_spot, 빈 대상은 bad_rock, 층 없음은 no_floor', () => {
    const s = mined({ here: room([[3, 3, 'rock', 1], [4, 3, 'rock', 1], ...FILL]) })
    for (const at of [{ tx: 2, ty: 2 }, { tx: 3, ty: 1 }, { tx: 4, ty: 3 }]) expect(apply(s, { type: 'mineHit', tx: 3, ty: 3, at })).toEqual({ error: 'bad_spot' })
    expect(apply(s, { type: 'mineHit', tx: 2, ty: 2, at: { tx: 2, ty: 3 } })).toEqual({ error: 'bad_rock' })
    expect(apply(mined({}), { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } })).toEqual({ error: 'no_floor' })
  })
  it('돌이 MAT_CAP − 1이어도 깨지는 단단한 바위는 깨진다: 들어가는 만큼만, lost, 체력 −1', () => {
    // 12층 단단한 바위(곡괭이 2로 한 번), rng 0.99: 돌 최대 개수, 덤·보석 덤 없음
    const s = mined({ pick: 2, deepest: 15, mats: { stone: MAT_CAP - 1 }, here: room([[3, 3, 'hard', 2], ...FILL], { floor: 12 }) })
    const r = apply(s, { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, { rng: () => 0.99 })
    expect(r.result).toMatchObject({ broke: true, lost: true, got: [{ mat: 'stone', n: 1 }] })
    expect(r.state.isle.mats.stone).toBe(MAT_CAP)
    expect(mv(r.state).energy).toBe(ENERGY_DAY - 1)
  })
  it('숨은 칸 물체를 깨면 사다리(to 4), view에도 같은 exit', () => {
    const s = mined({ here: room([[3, 3, 'rock', 1], ...FILL], { hidden: [3, 3] }) })
    const r = apply(s, { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, { rng: () => 0.99 })
    expect(r.result.exit).toEqual({ tx: 3, ty: 3, kind: 'ladder', to: 4 })
    expect(mv(r.state).here!.exit).toEqual(r.result.exit)
  })
  it('1층에서 숨은 칸 → mineDown → 2층, deepest 2', () => {
    const s = mined({ here: room([[3, 3, 'rock', 1], ...FILL], { floor: 1, hidden: [3, 3] }) })
    const r = apply(s, { type: 'mineHit', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, { rng: () => 0.99 })
    expect(r.result.exit).toMatchObject({ kind: 'ladder', to: 2 })
    expect(apply(r.state, { type: 'mineDown', at: { tx: 2, ty: 2 } })).toEqual({ error: 'bad_spot' })
    const d = apply(r.state, { type: 'mineDown', at: { tx: 3, ty: 4 } }, { rng: mulberry32(9) })
    expect(d.result).toEqual({ floor: 2 })
    expect(d.state.mine.here.floor).toBe(2)
    expect(d.state.mine.deepest).toBe(2)
    expect(apply(s, { type: 'mineDown', at: { tx: 3, ty: 4 } })).toEqual({ error: 'no_exit' })
    // 10층 사다리(to 11)는 곡괭이 2단계부터
    const ten = mined({ deepest: 10, here: room([], { floor: 10, exit: { tx: 3, ty: 3, kind: 'ladder', to: 11 } }) })
    expect(apply(ten, { type: 'mineDown', at: { tx: 3, ty: 4 } })).toEqual({ error: 'need_pick' })
  })
  it('mineBomb: 범위 안 물체는 모두 사라지고 범위 밖은 그대로, 체력은 그대로, 폭탄 −1', () => {
    // 대상 (3,3)은 빈 바닥(서 있는 칸 (3,4)의 옆 칸)
    const objs: MineObj[] = [[3, 2, 'iron', 2], [4, 3, 'rock', 1], [5, 3, 'crystal', 3], [1, 1, 'rock', 1], [5, 5, 'iron', 2]]
    const s = mined({ bombs: 1, energy: 7, here: room(objs) })
    const r = apply(s, { type: 'mineBomb', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, { rng: () => 0.99 })
    expect(r.state.mine.here.objs).toEqual([[1, 1, 'rock', 1], [5, 5, 'iron', 2]])
    expect(r.state.mine.bombs).toBe(0)
    expect(mv(r.state).energy).toBe(7)
    expect(r.result).toMatchObject({ broke: 3, lost: false })
    expect(apply(r.state, { type: 'mineBomb', tx: 3, ty: 3, at: { tx: 3, ty: 4 } })).toEqual({ error: 'no_bombs' })
    expect(mv(r.state).bombsLeftToday).toBe(BOMB_DAILY - 1)
    // 물체 칸에는 못 놓는다
    expect(apply(s, { type: 'mineBomb', tx: 4, ty: 3, at: { tx: 4, ty: 4 } })).toEqual({ error: 'bad_spot' })
  })
  it(`mineBomb: 하루 ${BOMB_DAILY}개까지, 넘으면 bombs_daily(폭탄·층·재료 그대로), 다음 날 다시`, () => {
    const objs: MineObj[] = [[3, 2, 'iron', 2], [1, 1, 'rock', 1]]
    const bombIt = (st: State, now = NOW) => apply({ ...st, mine: { ...st.mine!, here: room(objs) } }, { type: 'mineBomb', tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, { now, rng: () => 0.99 })
    let s = mined({ bombs: BOMB_DAILY + 2, here: room(objs) })
    for (let i = 0; i < BOMB_DAILY; i++) s = bombIt(s).state
    expect(mv(s).bombsLeftToday).toBe(0)
    const before = { ...s, mine: { ...s.mine!, here: room(objs) } }
    const mats0 = before.isle!.mats
    expect(bombIt(before)).toEqual({ error: 'bombs_daily' })
    expect(before.mine!.bombs).toBe(2)
    expect(before.mine!.here!.objs).toEqual(objs)
    expect(before.isle!.mats).toBe(mats0)
    const next = Date.UTC(2026, 11, 8, 15, 0, 1) // KST 12-09 00:00:01
    const r = bombIt(before, next)
    expect(r.error).toBeUndefined()
    expect(r.state.mine.bombs).toBe(1)
    expect(mv(r.state, next).bombsLeftToday).toBe(BOMB_DAILY - 1)
  })
  it('mineCraftBomb: BOMB_COST씩, 재료 부족, 99개 상한', () => {
    const two = { stone: 2 * BOMB_COST.stone, iron: 2 * BOMB_COST.iron }
    const r = apply(mined({ mats: two }), { type: 'mineCraftBomb', n: 2 })
    expect(r.state.isle.mats).toEqual(mats())
    expect(r.state.mine.bombs).toBe(2)
    expect(apply(mined({ mats: { ...two, stone: two.stone - 1 } }), { type: 'mineCraftBomb', n: 2 })).toEqual({ error: 'not_enough_mats' })
    expect(apply(mined({ bombs: 98, mats: { stone: 99, iron: 99 } }), { type: 'mineCraftBomb', n: 2 })).toEqual({ error: 'bombs_full' })
    expect(apply(save({ areas: [...DEFAULT_AREAS, 'cave'], mats: { stone: 10, iron: 2 } }), { type: 'mineCraftBomb', n: 2 })).toEqual({ error: 'no_mine' })
  })
  it('mineLeave: 층이 사라진다. 체력 0이어도, 층이 없어도', () => {
    const r = apply(mined({ energy: 0, here: room([[3, 3, 'rock', 1]]) }), { type: 'mineLeave' })
    expect(r.state.mine.here).toBeNull()
    expect(mv(r.state).here).toBeNull()
    expect(apply(mined({}), { type: 'mineLeave' }).state.mine.here).toBeNull()
  })
  it('같은 난수·같은 행동이면 같은 결과', () => {
    const run = () => {
      let s = apply(mined({ deepest: 5 }), { type: 'mineEnter', floor: 5 }, { rng: mulberry32(42) }).state as State
      const here = s.mine!.here!
      // 물체 옆 빈 바닥 칸 하나(층의 절반쯤이 물체라 늘 있다)
      const occupied = new Set(here.objs.map((o) => `${o[0]},${o[1]}`))
      let t: { tx: number; ty: number } | undefined
      let target: MineObj | undefined
      here.rows.forEach((r, ty) => [...r].forEach((ch, tx) => {
        if (t || ch !== '_' || occupied.has(`${tx},${ty}`)) return
        const o = here.objs.find((x) => Math.abs(x[0] - tx) + Math.abs(x[1] - ty) === 1)
        if (o) { t = { tx, ty }; target = o }
      }))
      expect(target).toBeDefined()
      const r = apply(s, { type: 'mineHit', tx: target![0], ty: target![1], at: t }, { rng: mulberry32(43) })
      expect(r.error).toBeUndefined()
      s = r.state
      return { mine: s.mine, result: r.result }
    }
    expect(run()).toEqual(run())
  })
  it('옛 행동(mineDescend·mineDig)은 없다', () => {
    expect(apply(mined({}), { type: 'mineDescend', floor: 1 })).toEqual({ error: 'bad_action' })
    expect(apply(mined({}), { type: 'mineDig', floor: 1, id: 'f1r0' })).toEqual({ error: 'bad_action' })
  })
  it('보석 팔기: 화면이 본 값이 맞아야 하고 수입은 world 골드·판매 누계', () => {
    const s = mined({ gems: { amethyst: 2, ruby: 1 } })
    const r = apply(s, { type: 'mineSellGems', items: { amethyst: 2, ruby: 1 }, seen: 7000 })
    expect(r.gold).toBe(7000)
    expect(r.baseGold).toBeUndefined()
    expect(r.state.mine.gems).toEqual({})
    expect(r.state.totalEarned).toBe(s.totalEarned + 7000)
    expect(apply(s, { type: 'mineSellGems', items: { amethyst: 2 }, seen: 2999 })).toEqual({ error: 'price_mismatch' })
  })
  it('낚싯줄을 던진 채로는 광산 행동을 못 한다', () => {
    for (const a of [{ type: 'mineEnter', floor: 1 }, { type: 'mineLeave' }, { type: 'mineCraftBomb', n: 1 }]) {
      expect(apply(withPending(mined({})), a)).toEqual({ error: 'busy' })
    }
  })
  it('섬·보수 없음·플래그 꺼짐', () => {
    expect(apply(save({ isle: null }), { type: 'mineRepair' })).toEqual({ error: 'no_isle' })
    for (const a of [{ type: 'mineEnter', floor: 1 }, { type: 'mineHit', tx: 1, ty: 1, at: { tx: 1, ty: 2 } }, { type: 'mineBomb', tx: 1, ty: 1, at: { tx: 1, ty: 1 } }, { type: 'mineDown', at: { tx: 1, ty: 1 } }, { type: 'mineLeave' }]) {
      expect(apply(save({}), a)).toEqual({ error: 'no_mine' })
    }
    h.on = false
    expect(apply(save({}), { type: 'mineRepair' })).toEqual({ error: 'feature_off' })
    expect(apply(mined({}), { type: 'mineEnter', floor: 1 })).toEqual({ error: 'feature_off' })
  })
  it('v41 세이브: deepest 15 → 40, 보석 보존, 층 없음, 체력은 하루치(첫 행동 때 시각을 잰다), v42로 다시 읽어도 같다', () => {
    const v41 = { ...structuredClone(save({ areas: [...DEFAULT_AREAS, 'cave'], mats: { stone: 7 } })), mine: { deepest: 15, gathered: { day: '2026-12-08', ids: ['f9r0'] }, gems: { ruby: 2 } } }
    const m = logic.migrate(structuredClone(v41), 41)
    expect(m.mine).toEqual({ deepest: 40, gems: { ruby: 2 }, bombs: 0, bombsUsed: { day: '', n: 0 }, energy: { v: ENERGY_DAY, at: ENERGY_UNSET_AT }, here: null })
    expect(m.isle!.mats.stone).toBe(7)
    expect(logic.migrate(structuredClone(m), 42)).toEqual(m)
    // 며칠이 지나도 첫 행동 전에는 하루치로 보이고, 행동 하나(무엇이든)에 그 시각부터 잰다
    expect(mv(m, NOW + 5 * 86_400_000).energy).toBe(ENERGY_DAY)
    const r = apply(m, { type: 'mineLeave' })
    expect(r.state.mine.energy).toEqual({ v: ENERGY_DAY, at: NOW })
    expect(apply(m, { type: 'setAutoMeal', price: null }).state.mine.energy).toEqual({ v: ENERGY_DAY, at: NOW })
  })
  it('v40 세이브(30층 기준): deepest는 15층 기준을 거쳐 40층 기준으로, 재료·도구는 그대로', () => {
    const at = (deepest: number) => {
      const s = mined({ deepest, pick: 3, mats: { stone: 7, iron: 4, wood: 9 } })
      return { ...structuredClone(s), mine: { deepest, gathered: { day: '2026-12-07', ids: ['f12r3'] }, gems: { ruby: 2 } } }
    }
    for (const [d, want] of [[30, 40], [10, 10], [20, 25], [1, 2]] as const) {
      const m = logic.migrate(at(d), 40)
      expect(m.mine).toEqual({ deepest: want, gems: { ruby: 2 }, bombs: 0, bombsUsed: { day: '', n: 0 }, energy: { v: ENERGY_DAY, at: ENERGY_UNSET_AT }, here: null })
      expect(m.isle!.mats).toEqual(mats({ stone: 7, iron: 4, wood: 9 }))
      expect(m.isle!.tools.pick).toBe(3)
    }
  })
  it('v36 세이브는 mine null, 망가진 mine은 null', () => {
    const v36 = structuredClone(save({ mats: { wood: 3 } })) as Partial<State>
    delete v36.mine
    expect(logic.migrate(v36, 36).mine).toBeNull()
    expect(logic.migrate({ ...structuredClone(save({})), mine: 'x' }, 37).mine).toBeNull()
  })
  it('투자액: 보수한 세이브는 나무 20 × 100 = 2,000 더(층·체력·폭탄과 무관)', () => {
    const base = econInvest(save({ areas: [...DEFAULT_AREAS, 'cave'] }))
    expect(econInvest(mined({})) - base).toBe(2000)
    expect(econInvest(mined({ deepest: 30, bombs: 50, here: room([[3, 3, 'rock', 1]]) })) - base).toBe(2000)
  })
})
