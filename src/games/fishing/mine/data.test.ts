import { describe, expect, it } from 'vitest'
import {
  ENERGY_DAY, MINE_DAILY, MINE_FLOORS, OBJ_HP, BOMB_CAP, BOMB_COST, BOMB_R2, dailyFor, energyMax, energyNow, gemWeights,
  isLiftFloor, liftFloors, maxYield, objKindsAt, pickNeeded, rollYield, LAKE_FLOORS, YIELDS, bandOf, GEM_AMETHYST_TO, GEM_RUBY_TO,
} from './data.ts'

const HOUR = 3_600_000

describe('폐광 40층 상수', () => {
  it('층·엘리베이터·호수', () => {
    expect(MINE_FLOORS).toBe(40)
    expect(liftFloors(40)).toEqual([1, 5, 10, 15, 20, 25, 30, 35, 40])
    expect(liftFloors(7)).toEqual([1, 5])
    expect(isLiftFloor(40)).toBe(true)
    expect(isLiftFloor(41)).toBe(false)
    expect(isLiftFloor(1)).toBe(false)
    expect(LAKE_FLOORS).toEqual({ 10: 'u', 25: 'q', 40: 'L' })
  })
  it('pickNeeded 경계', () => {
    expect([1, 10].map(pickNeeded)).toEqual([1, 1])
    expect([11, 25].map(pickNeeded)).toEqual([2, 2])
    expect([26, 40].map(pickNeeded)).toEqual([3, 3])
  })
  it('물체 종류는 층에 따라 나온다', () => {
    const k10 = objKindsAt(10)
    expect(k10.hard).toBeUndefined()
    expect(k10.crystal).toBeUndefined()
    expect(k10.goldOre).toBeUndefined()
    expect(k10.rock).toBeGreaterThan(0)
    expect(k10.weed).toBeGreaterThan(0)
    expect(objKindsAt(11).crystal).toBeGreaterThan(0)
    expect(objKindsAt(11).hard).toBeGreaterThan(0)
    expect(objKindsAt(11).goldOre).toBeUndefined()
    expect(objKindsAt(26).goldOre).toBeGreaterThan(0)
    expect(objKindsAt(5).gem).toBeUndefined()
    expect(objKindsAt(6).gem).toBeGreaterThan(0)
    expect(objKindsAt(40).iron!).toBeGreaterThan(objKindsAt(1).iron!)
  })
  it('내구도 표', () => {
    expect(OBJ_HP).toEqual({ rock: 1, hard: 2, iron: 2, crystal: 3, goldOre: 4, gem: 3, weed: 1 })
  })
  it('수확: 그 층 구간의 YIELDS', () => {
    expect(rollYield('weed', 1, () => 0.1)).toBeNull()
    for (const r of [0, 0.4, 0.5, 0.99]) {
      const y = rollYield('iron', 1, () => r)
      expect(y && 'mat' in y && y.mat).toBe('iron')
      expect([1, 2]).toContain(y && 'n' in y ? y.n : 0)
    }
    expect(rollYield('crystal', 12, () => 0.99)).toEqual({ mat: 'crystal', n: YIELDS[2].crystal.max })
    expect(rollYield('goldOre', 30, () => 0)).toEqual({ mat: 'goldOre', n: YIELDS[3].goldOre.min })
    expect(rollYield('rock', 1, () => 0)).toEqual({ mat: 'stone', n: 1 })
    expect(rollYield('rock', 1, () => 0.999)).toBeNull()
    expect(rollYield('hard', 12, () => 0)).toEqual({ mat: 'stone', n: YIELDS[2].hard.min })
    expect(rollYield('gem', 6, () => 0)).toEqual({ gem: 'amethyst' })
    expect(maxYield('gem', 30)).toBe(1)
    expect(maxYield('weed', 1)).toBe(0)
    expect(maxYield('iron', 1)).toBe(YIELDS[1].iron.max)
    expect(maxYield('iron', 40)).toBe(YIELDS[3].iron.max)
    expect(maxYield('goldOre', 26)).toBe(YIELDS[3].goldOre.max)
  })
  it('수확 범위: 나온 개수는 늘 min~max 안이고 maxYield 이하', () => {
    const kinds = ['rock', 'hard', 'iron', 'crystal', 'goldOre'] as const
    for (const f of [1, 10, 11, 25, 26, 40]) for (const k of kinds) for (const r of [0, 0.3, 0.5, 0.7, 0.999]) {
      const y = rollYield(k, f, () => r)
      if (y && 'n' in y) {
        expect(y.n).toBeGreaterThanOrEqual(YIELDS[bandOf(f)][k].min)
        expect(y.n).toBeLessThanOrEqual(maxYield(k, f))
      }
    }
  })
  it('깊은 구간은 같은 종류에서 얕은 구간보다 가난하지 않다(확률·최소·최대)', () => {
    for (const k of ['rock', 'hard', 'iron', 'crystal', 'goldOre'] as const) {
      for (const [a, b] of [[1, 2], [2, 3]] as const) {
        expect(YIELDS[b][k].pct, `${k} ${a}→${b}`).toBeGreaterThanOrEqual(YIELDS[a][k].pct)
        expect(YIELDS[b][k].min, `${k} ${a}→${b}`).toBeGreaterThanOrEqual(YIELDS[a][k].min)
        expect(YIELDS[b][k].max, `${k} ${a}→${b}`).toBeGreaterThanOrEqual(YIELDS[a][k].max)
      }
      for (const b of [1, 2, 3] as const) {
        expect(YIELDS[b][k].min).toBeGreaterThanOrEqual(1)
        expect(YIELDS[b][k].max).toBeGreaterThanOrEqual(YIELDS[b][k].min)
        expect(YIELDS[b][k].pct).toBeGreaterThan(0)
        expect(YIELDS[b][k].pct).toBeLessThanOrEqual(100)
      }
    }
  })
  it('보석 가중치', () => {
    expect(gemWeights(5)).toEqual({})
    expect(gemWeights(6)).toEqual({ amethyst: 100 })
    expect(gemWeights(GEM_AMETHYST_TO)).toEqual({ amethyst: 100 })
    expect(gemWeights(GEM_AMETHYST_TO + 1)).toEqual({ amethyst: 70, ruby: 30 })
    expect(gemWeights(GEM_RUBY_TO)).toEqual({ amethyst: 70, ruby: 30 })
    expect(gemWeights(GEM_RUBY_TO + 1)).toEqual({ amethyst: 50, ruby: 35, diamond: 15 })
    expect(gemWeights(40)).toEqual({ amethyst: 50, ruby: 35, diamond: 15 })
  })
  it('체력', () => {
    expect(energyMax()).toBe(ENERGY_DAY * 3)
    expect(energyNow({ v: 0, at: 1000 }, 1000 + 12 * HOUR)).toBeCloseTo(ENERGY_DAY / 2)
    expect(energyNow({ v: energyMax() - 50, at: 0 }, 24 * HOUR)).toBe(energyMax())
    expect(energyNow({ v: 40, at: 5000 }, 1000)).toBe(40)
  })
  it('폭탄', () => {
    expect(BOMB_COST.iron).toBeGreaterThanOrEqual(1)
    expect(BOMB_COST.stone + BOMB_COST.iron).toBeGreaterThanOrEqual(2)
    expect(BOMB_CAP).toBe(99)
    expect(BOMB_R2).toBe(4)
  })
  it('하루 수급 목표 표', () => {
    expect(MINE_DAILY[1]).toEqual({ stone: 30, iron: 15, crystal: 0, goldOre: 0, gems: 2, gemValue: 3000 })
    expect(MINE_DAILY[2]).toEqual({ stone: 55, iron: 30, crystal: 20, goldOre: 0, gems: 5, gemValue: 8250 })
    expect(MINE_DAILY[3]).toEqual({ stone: 80, iron: 40, crystal: 60, goldOre: 30, gems: 9, gemValue: 19750 })
    expect(dailyFor(4)).toBe(MINE_DAILY[3])
    expect(dailyFor(1)).toBe(MINE_DAILY[1])
  })
})
