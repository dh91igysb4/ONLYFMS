import { describe, expect, it } from 'vitest'
import { ENERGY_DAY } from './data.ts'
import { MINE42_VERSION, migrateMine, newMine, type MineFloor } from './state.ts'

const NOW = 1_800_000_000_000

const floor = (over: Partial<MineFloor> = {}): MineFloor => ({
  floor: 3, tpl: 1, rows: ['YYY', 'YFY', 'YYY'], up: { tx: 1, ty: 1, facing: 'down' }, lift: null,
  objs: [[1, 1, 'rock', 1], [2, 1, 'gem', 3]], hidden: [1, 1], exit: null, ...over,
})

describe('newMine', () => {
  it('처음 값', () => {
    expect(newMine(NOW)).toEqual({ deepest: 1, gems: {}, bombs: 0, bombsUsed: { day: '', n: 0 }, energy: { v: ENERGY_DAY, at: NOW }, here: null })
  })
})

describe('migrateMine', () => {
  it('v41(15층 기준) deepest 사상', () => {
    const cases: [number, number][] = [[5, 10], [10, 25], [15, 40], [1, 2], [7, 16], [12, 31]]
    for (const [d, want] of cases) expect(migrateMine({ deepest: d }, 41, NOW)!.deepest).toBe(want)
  })
  it('v40(30층 기준)', () => {
    expect(migrateMine({ deepest: 30 }, 40, NOW)!.deepest).toBe(40)
    expect(migrateMine({ deepest: 10 }, 40, NOW)!.deepest).toBe(10)
  })
  it('옛 세이브: 보석 보존, 나머지는 새 값', () => {
    const m = migrateMine({ deepest: 3, gems: { ruby: 4, amethyst: 2 }, gathered: { day: 'x', ids: ['a'] } }, 41, NOW)!
    expect(m.gems).toEqual({ ruby: 4, amethyst: 2 })
    expect(m.here).toBeNull()
    expect(m.bombs).toBe(0)
    expect(m.energy).toEqual({ v: ENERGY_DAY, at: NOW })
    expect('gathered' in m).toBe(false)
  })
  it('객체가 아니면 null', () => {
    for (const v of [null, 3, 'x', [1]]) expect(migrateMine(v, 42, NOW)).toBeNull()
  })
  it('v42는 here·bombs·energy를 읽는다', () => {
    const f = floor()
    const m = migrateMine({ deepest: 12, gems: {}, bombs: 7, energy: { v: 55, at: 123 }, here: f }, MINE42_VERSION, NOW)!
    expect(m.deepest).toBe(12)
    expect(m.bombs).toBe(7)
    expect(m.energy).toEqual({ v: 55, at: 123 })
    expect(m.here).toEqual(f)
  })
  it('v42 exit·lift·hidden 모양 허용', () => {
    const f = floor({ lift: { tx: 1, ty: 1, facing: 'up' }, hidden: null, exit: { tx: 2, ty: 1, kind: 'hole', to: 5 } })
    expect(migrateMine({ deepest: 3, here: f }, 42, NOW)!.here).toEqual(f)
  })
  it('v42 모양이 틀린 here는 null', () => {
    const bad: unknown[] = [
      'x', { ...floor(), rows: 'abc' }, { ...floor(), floor: 1.5 }, { ...floor(), up: { tx: 1, ty: 1, facing: 'north' } },
      { ...floor(), objs: [[1, 1, 'dragon', 1]] }, { ...floor(), objs: [[1, 1, 'rock']] }, { ...floor(), hidden: [1] },
      { ...floor(), exit: { tx: 1, ty: 1, kind: 'door', to: 4 } }, { ...floor(), lift: 5 },
    ]
    for (const here of bad) expect(migrateMine({ deepest: 3, here }, 42, NOW)!.here).toBeNull()
  })
  it('v42 bombs는 0~99로 자르고 모르면 0, 체력이 틀리면 하루치', () => {
    expect(migrateMine({ deepest: 1, bombs: 500 }, 42, NOW)!.bombs).toBe(99)
    expect(migrateMine({ deepest: 1, bombs: -3 }, 42, NOW)!.bombs).toBe(0)
    expect(migrateMine({ deepest: 1, bombs: 'x' }, 42, NOW)!.bombs).toBe(0)
    expect(migrateMine({ deepest: 1, bombs: 3.9 }, 42, NOW)!.bombs).toBe(3)
    expect(migrateMine({ deepest: 1, energy: { v: 'a' } }, 42, NOW)!.energy).toEqual({ v: ENERGY_DAY, at: NOW })
    expect(migrateMine({ deepest: 99 }, 42, NOW)!.deepest).toBe(40)
  })
  it('bombsUsed: v42는 읽고 모양이 틀리면 기본값, 옛 세이브는 기본값', () => {
    const used = { day: '2026-12-08', n: 3 }
    expect(migrateMine({ deepest: 1, bombsUsed: used }, 42, NOW)!.bombsUsed).toEqual(used)
    for (const bad of [null, 'x', { day: 3, n: 1 }, { day: '2026-12-08', n: -1 }, { day: '2026-12-08', n: 1.5 }, { day: '2026-12-08' }]) {
      expect(migrateMine({ deepest: 1, bombsUsed: bad }, 42, NOW)!.bombsUsed).toEqual({ day: '', n: 0 })
    }
    expect(migrateMine({ deepest: 1, bombsUsed: used }, 41, NOW)!.bombsUsed).toEqual({ day: '', n: 0 })
  })
})
