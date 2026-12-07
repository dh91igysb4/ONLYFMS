import { describe, expect, it } from 'vitest'
import {
  ENERGY_DAY, MINE_DAILY, MINE_FLOORS, OBJ_HP, BOMB_CAP, BOMB_COST, BOMB_R2, dailyFor, energyMax, energyNow, gemWeights,
  isLiftFloor, liftFloors, maxYield, objKindsAt, pickNeeded, rollYield, LAKE_FLOORS,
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
  it('수확', () => {
    expect(rollYield('weed', 1, () => 0.1)).toBeNull()
    for (const r of [0, 0.4, 0.5, 0.99]) {
      const y = rollYield('iron', 1, () => r)
      expect(y && 'mat' in y && y.mat).toBe('iron')
      expect([1, 2]).toContain(y && 'n' in y ? y.n : 0)
    }
    expect(rollYield('crystal', 12, () => 0.99)).toEqual({ mat: 'crystal', n: 2 })
    expect(rollYield('goldOre', 30, () => 0)).toEqual({ mat: 'goldOre', n: 1 })
    expect(rollYield('rock', 1, () => 0)).toEqual({ mat: 'stone', n: 1 })
    expect(rollYield('rock', 1, () => 0.999)).toBeNull()
    expect(rollYield('hard', 12, () => 0)).toEqual({ mat: 'stone', n: 1 })
    expect(rollYield('gem', 6, () => 0)).toEqual({ gem: 'amethyst' })
    expect(maxYield('gem')).toBe(1)
    expect(maxYield('weed')).toBe(0)
    expect(maxYield('iron')).toBe(2)
    expect(maxYield('rock')).toBe(1)
  })
  it('보석 가중치', () => {
    expect(gemWeights(5)).toEqual({})
    expect(gemWeights(6)).toEqual({ amethyst: 100 })
    expect(gemWeights(15)).toEqual({ amethyst: 100 })
    expect(gemWeights(16)).toEqual({ amethyst: 70, ruby: 30 })
    expect(gemWeights(30)).toEqual({ amethyst: 70, ruby: 30 })
    expect(gemWeights(31)).toEqual({ amethyst: 50, ruby: 35, diamond: 15 })
  })
  it('체력', () => {
    expect(energyMax()).toBe(ENERGY_DAY * 3)
    expect(energyNow({ v: 0, at: 1000 }, 1000 + 12 * HOUR)).toBeCloseTo(ENERGY_DAY / 2)
    expect(energyNow({ v: 250, at: 0 }, 24 * HOUR)).toBe(300)
    expect(energyNow({ v: 40, at: 5000 }, 1000)).toBe(40)
  })
  it('폭탄', () => {
    expect(BOMB_COST).toEqual({ stone: 5, iron: 1 })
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
