// 폐광 탐험 행동의 순수 규칙(탐험 개편 설계 2026-12-08-mine-explore-design.md §4.1~4.4·§4.7). logic 연결은 mine.logic.test.ts.
import { describe, expect, it } from 'vitest'
import { newIsle, type IsleState } from '../logic.ts'
import { MAT_CAP, type Mats } from '../isleEcon.ts'
import { BOMB_CAP, BOMB_DAILY, BOMB_COST, ENERGY_DAY, ENTER_ENERGY, GEMS, GEM_CAP, GEM_RUBY_TO, YIELDS, energyMax } from './data.ts'
import { ENERGY_UNSET_AT, bomb, craftBomb, down, energyAt, enter, gemsQuote, hit, leave, mineView, sellGems, settleEnergy } from './actions.ts'
import { newMine, type MineFloor, type MineObj, type MineState } from './state.ts'

const NOW = Date.UTC(2026, 11, 8, 3)
const DAY = 86_400_000
const mats = (m: Partial<Mats> = {}): Mats => ({ wood: 0, stone: 0, iron: 0, crystal: 0, goldOre: 0, ...m })
const isle = (pick = 1, m: Partial<Mats> = {}): IsleState => ({ ...newIsle('crescent'), tools: { axe: 1, pick, shovel: 1 }, mats: mats(m) })
/** 7×7 방(안쪽 5×5 바닥), 도착 칸 (1,1) */
const ROWS = ['WWWWWWW', 'W_____W', 'W_____W', 'W_____W', 'W_____W', 'W_____W', 'WWWWWWW']
const room = (objs: MineObj[], over: Partial<MineFloor> = {}): MineFloor => ({
  floor: 3, tpl: 0, rows: ROWS, up: { tx: 1, ty: 1, facing: 'up' }, lift: null, objs, hidden: null, exit: null, ...over,
})
const at = (m: Partial<MineState>, here: MineFloor | null): MineState => ({ ...newMine(NOW), ...m, here })
const ok = <T,>(r: T | { error: string }): T => {
  if (r && typeof r === 'object' && 'error' in r) throw new Error((r as { error: string }).error)
  return r as T
}
/** 물체가 많이 남아 무작위 출구가 거의 안 나오게 채우는 돌바위(맨 아래 줄) */
const FILL: MineObj[] = [[1, 5, 'rock', 1], [2, 5, 'rock', 1], [3, 5, 'rock', 1], [4, 5, 'rock', 1], [5, 5, 'rock', 1]]

describe('체력', () => {
  it('energyAt: 값이 없는 표시(at < 0)는 하루치, 아니면 시간 비례로 차고 3일치까지', () => {
    expect(energyAt({ v: 3, at: ENERGY_UNSET_AT }, NOW)).toBe(ENERGY_DAY)
    expect(energyAt({ v: 0, at: NOW }, NOW + DAY / 2)).toBe(ENERGY_DAY / 2)
    expect(energyAt({ v: 0, at: NOW }, NOW + 10 * DAY)).toBe(energyMax())
  })
  it('settleEnergy: 표시는 지금 시각 하루치로, 아니면 그대로(같은 객체)', () => {
    const m = { ...newMine(NOW), energy: { v: ENERGY_DAY, at: ENERGY_UNSET_AT } }
    expect(settleEnergy(m, NOW + 5).energy).toEqual({ v: ENERGY_DAY, at: NOW + 5 })
    const n = newMine(NOW)
    expect(settleEnergy(n, NOW + 5)).toBe(n)
  })
})

describe('mineView', () => {
  it('숨은 칸·틀 번호는 내보내지 않고 체력은 내림 정수', () => {
    const m = at({ energy: { v: 10.7, at: NOW }, bombs: 3, gems: { ruby: 1 }, deepest: 7 }, room([[3, 3, 'rock', 1], [4, 3, 'iron', 2]], { hidden: [3, 3] }))
    const v = mineView(m, NOW)
    expect(v).toEqual({
      deepest: 7, gems: { ruby: 1 }, bombs: 3, bombsLeftToday: BOMB_DAILY, energy: 10, energyMax: energyMax(), energyDay: ENERGY_DAY,
      here: { floor: 3, rows: ROWS, up: { tx: 1, ty: 1, facing: 'up' }, lift: null, objs: [[3, 3, 'rock', 1], [4, 3, 'iron', 2]], exit: null },
    })
    expect(JSON.stringify(v)).not.toContain('hidden')
    expect(mineView({ ...m, energy: { v: 0, at: ENERGY_UNSET_AT } }, NOW).energy).toBe(ENERGY_DAY)
    expect(mineView({ ...m, here: null }, NOW).here).toBeNull()
  })
})

describe('enter·down·leave', () => {
  it('enter: liftFloors 안의 층만, 곡괭이 구간, 언제나 새 층', () => {
    expect(enter(at({ deepest: 3 }, null), isle(1), 5, () => 0.5, NOW)).toEqual({ error: 'bad_floor' })
    const m = at({ deepest: 12 }, room([]))
    for (const f of [0, 2, 15, 1.5, '1', null]) expect(enter(m, isle(2), f, () => 0.5, NOW)).toEqual({ error: 'bad_floor' })
    const r = ok(enter(m, isle(1), 1, () => 0.5, NOW))
    expect(r.mine.here!.floor).toBe(1)
    expect(r.mine.here).not.toBe(m.here)
    expect(enter(at({ deepest: 15 }, null), isle(1), 15, () => 0.5, NOW)).toEqual({ error: 'need_pick' })
    expect(ok(enter(at({ deepest: 15 }, null), isle(2), 15, () => 0.5, NOW)).mine.here!.floor).toBe(15)
  })
  it('enter: 체력 ENTER_ENERGY(1)를 쓰고, 모자라면 no_energy(층은 그대로)', () => {
    expect(ENTER_ENERGY).toBe(1)
    const m = at({ deepest: 12, energy: { v: 5, at: NOW } }, room([]))
    const r = ok(enter(m, isle(1), 10, () => 0.5, NOW))
    expect(r.mine.energy).toEqual({ v: 4, at: NOW })
    // 값이 없는 표시(옛 세이브)는 하루치에서 뺀다
    expect(ok(enter({ ...m, energy: { v: 0, at: ENERGY_UNSET_AT } }, isle(1), 1, () => 0.5, NOW)).mine.energy).toEqual({ v: ENERGY_DAY - 1, at: NOW })
    const tired = { ...m, energy: { v: 0.5, at: NOW } }
    expect(enter(tired, isle(1), 1, () => 0.5, NOW)).toEqual({ error: 'no_energy' })
    // 시간이 지나 1이 차면 들어간다
    expect(ok(enter(tired, isle(1), 1, () => 0.5, NOW + DAY / ENERGY_DAY)).mine.here!.floor).toBe(1)
  })
  it('down: 나온 출구 옆 빈 바닥에서, 깊이 기록은 도착한 층으로', () => {
    const exit = { tx: 3, ty: 3, kind: 'hole' as const, to: 6 }
    const m = at({ deepest: 3 }, room([[2, 2, 'rock', 1]], { exit }))
    const r = ok(down(m, isle(1), { tx: 3, ty: 4 }, () => 0.5))
    expect(r.mine.here!.floor).toBe(6)
    expect(r.mine.deepest).toBe(6)
    expect(ok(down({ ...m, deepest: 9 }, isle(1), { tx: 4, ty: 3 }, () => 0.5)).mine.deepest).toBe(9)
    for (const spot of [{ tx: 3, ty: 3 }, { tx: 4, ty: 4 }, { tx: 3, ty: 5 }, { tx: 0, ty: 3 }, null, { tx: '3', ty: 4 }]) {
      expect(down(m, isle(1), spot, () => 0.5)).toEqual({ error: 'bad_spot' })
    }
    // 물체 칸에 서 있다고 하면 거절
    expect(down(at({}, room([[3, 2, 'rock', 1]], { exit })), isle(1), { tx: 3, ty: 2 }, () => 0.5)).toEqual({ error: 'bad_spot' })
    expect(down(at({}, room([])), isle(1), { tx: 3, ty: 4 }, () => 0.5)).toEqual({ error: 'no_exit' })
    expect(down(at({}, null), isle(1), { tx: 3, ty: 4 }, () => 0.5)).toEqual({ error: 'no_floor' })
  })
  it('leave: 층을 버린다(층이 없어도)', () => {
    expect(leave(at({}, room([]))).mine.here).toBeNull()
    expect(leave(at({}, null)).mine.here).toBeNull()
  })
})

describe('hit', () => {
  it('내구도는 곡괭이 단계만큼, 깨질 때만 내용물·출구, 체력 1', () => {
    const m = at({}, room([[3, 3, 'iron', 2], ...FILL]))
    // rng 0.5: 철광석 확률(1구간 YIELDS)에 들고 무작위 출구는 안 나온다
    const a = ok(hit(m, isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 2 } }, NOW, () => 0.5))
    expect(a.result).toEqual({ broke: false, hp: 1, got: [], exit: null, lost: false })
    expect(a.mine.here!.objs[0]).toEqual([3, 3, 'iron', 1])
    expect(a.mine.energy).toEqual({ v: ENERGY_DAY - 1, at: NOW })
    const b = ok(hit(a.mine, a.isle, { tx: 3, ty: 3, at: { tx: 2, ty: 3 } }, NOW, () => 0.5))
    expect(b.result).toMatchObject({ broke: true, hp: 0, got: [{ mat: 'iron', n: 1 }], exit: null })
    expect(b.isle.mats.iron).toBe(1)
    expect(b.mine.here!.objs.some((o) => o[0] === 3 && o[1] === 3)).toBe(false)
    // 원본은 그대로
    expect(m.here!.objs[0]).toEqual([3, 3, 'iron', 2])
  })
  it('자리 검사: 대각·두 칸·물체 칸·벽·층 밖은 bad_spot, 빈 대상은 bad_rock', () => {
    const m = at({}, room([[3, 3, 'rock', 1], [3, 2, 'rock', 1], ...FILL]))
    for (const spot of [{ tx: 2, ty: 2 }, { tx: 3, ty: 1 }, { tx: 3, ty: 2 }, { tx: 0, ty: 3 }, { tx: 9, ty: 9 }, null, 'x']) {
      expect(hit(m, isle(1), { tx: 3, ty: 3, at: spot }, NOW, () => 0.5)).toEqual({ error: 'bad_spot' })
    }
    expect(hit(m, isle(1), { tx: 2, ty: 2, at: { tx: 2, ty: 3 } }, NOW, () => 0.5)).toEqual({ error: 'bad_rock' })
    expect(hit(at({}, null), isle(1), { tx: 3, ty: 3, at: { tx: 2, ty: 3 } }, NOW, () => 0.5)).toEqual({ error: 'no_floor' })
  })
  it('잡초는 체력 0에서도 깨고 체력·출구와 무관, 바위는 no_energy', () => {
    const m = at({ energy: { v: 0.5, at: NOW } }, room([[3, 3, 'weed', 1], [4, 4, 'rock', 1]], { hidden: [3, 3] }))
    const r = ok(hit(m, isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0))
    expect(r.result).toEqual({ broke: true, hp: 0, got: [], exit: null, lost: false })
    expect(r.mine.energy).toBe(m.energy)
    expect(hit(m, isle(1), { tx: 4, ty: 4, at: { tx: 4, ty: 3 } }, NOW, () => 0)).toEqual({ error: 'no_energy' })
  })
  it('가방: 상한이어도 깨지는 곡괭이질은 깨고 들어가는 만큼만 넣고 lost, 체력은 평소처럼(설계 §8, 바위가 길을 막지 않게)', () => {
    // 12층 단단한 바위(곡괭이 2로 한 번), rng 0.99: 돌 최대 개수(YIELDS[2].hard.max ≥ 2), 덤·보석 덤·출구 없음
    const m = at({}, room([[3, 3, 'hard', 2], ...FILL], { floor: 12 }))
    const r = ok(hit(m, isle(2, { stone: MAT_CAP - 1 }), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(r.result).toMatchObject({ broke: true, got: [{ mat: 'stone', n: 1 }], lost: true })
    expect(r.isle.mats.stone).toBe(MAT_CAP)
    expect(r.mine.here!.objs.some((o) => o[0] === 3 && o[1] === 3)).toBe(false)
    expect(r.mine.energy.v).toBe(ENERGY_DAY - 1)
    // 이미 가득: 아무것도 안 들어가고(got 빈 배열) lost, 그래도 깨진다
    const full = ok(hit(m, isle(2, { stone: MAT_CAP }), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(full.result).toMatchObject({ broke: true, got: [], lost: true })
    expect(full.isle.mats.stone).toBe(MAT_CAP)
    // 넉넉하면 lost false
    expect(ok(hit(m, isle(2), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99)).result).toMatchObject({ lost: false, got: [{ mat: 'stone', n: YIELDS[2].hard.max }] })
    // 깨지지 않는 곡괭이질은 가방과 무관
    expect(ok(hit(m, isle(1, { stone: MAT_CAP }), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0)).result).toMatchObject({ broke: false, lost: false })
    // 보석: 나온 종류가 가득이면 버리고 lost, 아니면 들어간다
    const g = at({ gems: { ruby: GEM_CAP } }, room([[3, 3, 'gem', 3], ...FILL], { floor: GEM_RUBY_TO }))
    const lostGem = ok(hit(g, isle(3), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(lostGem.result).toMatchObject({ broke: true, got: [], lost: true })
    expect(lostGem.mine.gems.ruby).toBe(GEM_CAP)
    const ok1 = ok(hit({ ...g, gems: { ruby: GEM_CAP - 1 } }, isle(3), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(ok1.result.got).toEqual([{ gem: 'ruby' }])
    expect(ok1.mine.gems.ruby).toBe(GEM_CAP)
  })
  it('숨은 칸 물체를 깨면 그 칸에 사다리(to = 층 + 1)', () => {
    const m = at({}, room([[3, 3, 'rock', 1], ...FILL], { hidden: [3, 3] }))
    const r = ok(hit(m, isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(r.result.exit).toEqual({ tx: 3, ty: 3, kind: 'ladder', to: 4 })
    expect(r.mine.here!.exit).toEqual(r.result.exit)
  })
})

describe('bomb', () => {
  // 대상 (3,3)은 빈 바닥, 서 있는 칸 (3,4)
  const objs: MineObj[] = [
    [3, 2, 'iron', 2], [2, 3, 'weed', 1], [4, 3, 'rock', 1], [5, 3, 'crystal', 3], [3, 1, 'goldOre', 4], // 범위 안
    [1, 1, 'rock', 1], [5, 5, 'iron', 2], // 범위 밖(dx²+dy² = 8)
  ]
  it('범위 안 물체를 내구도와 상관없이 모두 깨고 체력은 쓰지 않는다', () => {
    const m = at({ bombs: 2, energy: { v: 0, at: NOW } }, room(objs))
    const r = ok(bomb(m, isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(r.mine.here!.objs).toEqual([[1, 1, 'rock', 1], [5, 5, 'iron', 2]])
    expect(r.mine.bombs).toBe(1)
    expect(r.mine.energy).toBe(m.energy)
    // 3층(1구간), rng 0.99: 돌바위·철광석(확률 100% 미만)은 확률에 걸려 없음, 나머지는 그 구간 최대, 덤 없음
    const got = { crystal: YIELDS[1].crystal.max, goldOre: YIELDS[1].goldOre.max }
    expect(r.result).toEqual({ broke: 5, got: { mats: got, gems: {} }, lost: false, exit: null })
    expect(r.isle.mats).toEqual(mats(got))
    // 발밑에 놓아도 된다(대상 = 서 있는 칸)
    expect(ok(bomb(m, isle(1), { tx: 3, ty: 4, at: { tx: 3, ty: 4 } }, NOW, () => 0.99)).result.broke).toBe(3)
  })
  it('넘치는 몫은 버리고 lost', () => {
    const m = at({ bombs: 1 }, room(objs))
    const r = ok(bomb(m, isle(1, { goldOre: MAT_CAP - 1 }), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(r.isle.mats.goldOre).toBe(MAT_CAP)
    expect(r.result.got.mats.goldOre).toBe(1)
    expect(r.result.lost).toBe(true)
    const g = ok(bomb(at({ bombs: 1, gems: { amethyst: GEM_CAP } }, room([[3, 2, 'gem', 3], ...FILL], { floor: 8 })), isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(g.mine.gems.amethyst).toBe(GEM_CAP)
    expect(g.result).toMatchObject({ lost: true, got: { gems: {} } })
  })
  it('숨은 칸이 범위 안이면 사다리, 폭탄 없음·자리 오류', () => {
    const m = at({ bombs: 1 }, room(objs, { hidden: [3, 2] }))
    const r = ok(bomb(m, isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.99))
    expect(r.result.exit).toEqual({ tx: 3, ty: 2, kind: 'ladder', to: 4 })
    expect(r.mine.here!.exit).toEqual(r.result.exit)
    expect(bomb({ ...m, bombs: 0 }, isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.5)).toEqual({ error: 'no_bombs' })
    // 대각·먼 칸·벽·물체 칸에 서기·옆 물체 칸(돌바위)을 대상으로
    for (const [tx, ty, spot] of [[3, 3, { tx: 2, ty: 2 }], [2, 2, { tx: 3, ty: 4 }], [0, 4, { tx: 1, ty: 4 }], [4, 3, { tx: 4, ty: 3 }], [4, 3, { tx: 4, ty: 4 }], [3, 2, { tx: 3, ty: 3 }]] as const) {
      expect(bomb(m, isle(1), { tx, ty, at: spot }, NOW, () => 0.5)).toEqual({ error: 'bad_spot' })
    }
    // 나온 출구 칸도 대상이 될 수 없다
    const ex = at({ bombs: 1 }, room(objs, { exit: { tx: 3, ty: 3, kind: 'ladder', to: 4 } }))
    expect(bomb(ex, isle(1), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, NOW, () => 0.5)).toEqual({ error: 'bad_spot' })
  })
})

describe('bomb 하루 한도', () => {
  const objs: MineObj[] = [[3, 2, 'iron', 2], [1, 1, 'rock', 1]]
  const go = (m: MineState, now = NOW) => bomb(m, isle(1, { iron: 5 }), { tx: 3, ty: 3, at: { tx: 3, ty: 4 } }, now, () => 0.99)
  it(`하루 ${BOMB_DAILY}개까지, 다음 개는 bombs_daily(아무것도 바뀌지 않음), KST 다음 날 다시 된다`, () => {
    let m = at({ bombs: BOMB_DAILY + 3 }, room(objs))
    for (let i = 0; i < BOMB_DAILY; i++) {
      expect(mineView(m, NOW).bombsLeftToday).toBe(BOMB_DAILY - i)
      m = ok(go({ ...m, here: room(objs) })).mine
    }
    expect(m.bombsUsed).toEqual({ day: '2026-12-08', n: BOMB_DAILY })
    expect(m.bombs).toBe(3)
    expect(mineView(m, NOW).bombsLeftToday).toBe(0)
    const full = { ...m, here: room(objs) }
    expect(go(full)).toEqual({ error: 'bombs_daily' })
    expect(full.bombs).toBe(3)
    expect(full.here!.objs).toEqual(objs)
    // 폭탄이 없으면 no_bombs가 먼저
    expect(go({ ...full, bombs: 0 })).toEqual({ error: 'no_bombs' })
    // KST 자정 지나면(UTC 15시) 새 날
    const next = Date.UTC(2026, 11, 8, 15, 0, 1)
    expect(mineView(full, next).bombsLeftToday).toBe(BOMB_DAILY)
    const r = ok(go(full, next))
    expect(r.mine.bombsUsed).toEqual({ day: '2026-12-09', n: 1 })
    expect(r.mine.bombs).toBe(2)
  })
})

describe('craftBomb', () => {
  it('폭탄 n개 = BOMB_COST × n, 상한 99', () => {
    const r = ok(craftBomb(newMine(NOW), isle(1, { stone: 2 * BOMB_COST.stone + 2, iron: 2 * BOMB_COST.iron + 1 }), 2))
    expect(r.mine.bombs).toBe(2)
    expect(r.isle.mats).toEqual(mats({ stone: 2, iron: 1 }))
    expect(craftBomb(newMine(NOW), isle(1, { stone: 2 * BOMB_COST.stone - 1, iron: 99 }), 2)).toEqual({ error: 'not_enough_mats' })
    expect(craftBomb(newMine(NOW), isle(1, { stone: 99, iron: 2 * BOMB_COST.iron - 1 }), 2)).toEqual({ error: 'not_enough_mats' })
    expect(craftBomb({ ...newMine(NOW), bombs: BOMB_CAP - 1 }, isle(1, { stone: 99, iron: 99 }), 2)).toEqual({ error: 'bombs_full' })
    for (const n of [0, -1, 1.5, 100, '2', null]) expect(craftBomb(newMine(NOW), isle(1, { stone: 999, iron: 999 }), n)).toEqual({ error: 'bad_action' })
  })
})

describe('보석 팔기(그대로)', () => {
  it('gemsQuote는 종류별 값을 합산하고 읽기만 한다', () => {
    const mine = { ...newMine(NOW), gems: { amethyst: 3, ruby: 2, diamond: 1 } }
    expect(gemsQuote(mine, { amethyst: 3, ruby: 2, diamond: 1 })).toEqual({ pay: 3 * GEMS.amethyst.price + 2 * GEMS.ruby.price + GEMS.diamond.price })
    expect(mine.gems).toEqual({ amethyst: 3, ruby: 2, diamond: 1 })
  })
  it('sellGems는 일부만 팔면 나머지를 남기고, 원본은 바꾸지 않는다', () => {
    const mine = { ...newMine(NOW), gems: { amethyst: 3 } }
    const r = sellGems(mine, { amethyst: 1 }, 1500) as { mine: typeof mine; pay: number }
    expect(r.mine.gems).toEqual({ amethyst: 2 })
    expect(mine.gems).toEqual({ amethyst: 3 })
  })
})
