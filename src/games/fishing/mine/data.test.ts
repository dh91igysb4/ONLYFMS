import { describe, expect, it } from 'vitest'
import {
  ENERGY_DAY, MINE_DAILY, MINE_FLOORS, OBJ_HP, BOMB_CAP, BOMB_COST, BOMB_R2, dailyFor, energyMax, energyNow, gemWeights,
  isLiftFloor, liftFloors, objKindsAt, pickNeeded, rollYield, LAKE_FLOORS, YIELDS, bandOf, GEM_AMETHYST_TO, GEM_RUBY_TO,
  GEM_MIX_DEEP, GEM_MIX_MID, GEM_PER_HIT, DROP_KINDS, ROCK_DROPS, gemDropPct, rockDrops, GEMS, type Drop, type ObjKind,
} from './data.ts'

/** 정해진 값을 차례로 돌려주는 rng(끝나면 마지막 값) */
const seq = (...v: number[]) => { let i = 0; return () => v[Math.min(i++, v.length - 1)] }
const share = (f: number, k: ObjKind) => { const w = objKindsAt(f); const t = Object.values(w).reduce((a, b) => a + b!, 0); return (w[k] ?? 0) / t }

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
    expect(share(40, 'iron')).toBeGreaterThan(share(1, 'iron'))
  })
  it('내구도 표', () => {
    expect(OBJ_HP).toEqual({ rock: 1, hard: 2, iron: 2, crystal: 3, goldOre: 4, gem: 3, weed: 1 })
  })
  it('수확: 그 층 구간의 YIELDS, 바위의 덤, 보석 덤', () => {
    expect(rollYield('weed', 1, () => 0.1)).toEqual([])
    expect(rollYield('gem', 6, () => 0)).toEqual([{ gem: 'amethyst' }])
    // 1층(보석 덤 없음): 철광석 = 확률 rng 하나 뒤 개수 고정(1~1)
    expect(rollYield('iron', 1, seq(0))).toEqual([{ mat: 'iron', n: 1 }])
    expect(rollYield('iron', 1, seq(0.999))).toEqual([])
    // 돌바위 1층: 돌 확률 → 덤(철) → (보석 없음)
    expect(rollYield('rock', 1, seq(0, 0))).toEqual([{ mat: 'stone', n: 1 }, { mat: 'iron', n: 1 }])
    expect(rollYield('rock', 1, seq(0.999, 0.999))).toEqual([])
    // 12층 단단한 바위(100%·2~3): 개수 rng → 덤 철·수정 → 보석
    expect(rollYield('hard', 12, seq(0, 0.999, 0.999, 0.999))).toEqual([{ mat: 'stone', n: YIELDS[2].hard.min }])
    expect(rollYield('hard', 12, seq(0.999, 0, 0, 0, 0))).toEqual([{ mat: 'stone', n: YIELDS[2].hard.max }, { mat: 'iron', n: 1 }, { mat: 'crystal', n: 1 }, { gem: 'amethyst' }])
    // 수정 12층(100%·1~1): rng는 보석 덤에만
    expect(rollYield('crystal', 12, seq(0.999))).toEqual([{ mat: 'crystal', n: YIELDS[2].crystal.max }])
    expect(rollYield('goldOre', 30, seq(0, 0.999))).toEqual([{ mat: 'goldOre', n: YIELDS[3].goldOre.min }])
  })
  it('수확 범위: 재료 개수는 늘 YIELDS min~max 안, 덤은 1개씩, 보석 덤은 6층~', () => {
    const kinds = ['rock', 'hard', 'iron', 'crystal', 'goldOre'] as const
    const MAT_OF = { rock: 'stone', hard: 'stone', iron: 'iron', crystal: 'crystal', goldOre: 'goldOre' } as const
    for (const f of [1, 5, 6, 10, 11, 25, 26, 40]) for (const k of kinds) for (const r of [0, 0.3, 0.5, 0.7, 0.999]) {
      const y = rollYield(k, f, () => r)
      const [main, ...rest] = y
      if (main && 'mat' in main && main.mat === MAT_OF[k]) {
        expect(main.n).toBeGreaterThanOrEqual(YIELDS[bandOf(f)][k].min)
        expect(main.n).toBeLessThanOrEqual(YIELDS[bandOf(f)][k].max)
      }
      for (const d of rest) if ('mat' in d && d !== main) expect(d.n).toBe(1)
      if (f < 6) expect(y.some((d: Drop) => 'gem' in d)).toBe(false)
    }
  })
  it('바위 덤: 그 종류가 물체로 나오는 층에서만, 0~100%', () => {
    expect(rockDrops(10).crystal).toBeUndefined()
    expect(rockDrops(25).goldOre).toBeUndefined()
    for (const b of [1, 2, 3] as const) for (const k of DROP_KINDS) {
      const p = ROCK_DROPS[b][k] ?? 0
      expect(p).toBeGreaterThanOrEqual(0)
      expect(p).toBeLessThanOrEqual(100)
    }
  })
  it('보석 덤: 깨는 데 드는 곡괭이질마다 같은 확률(높은 곡괭이는 적게 휘두르는 만큼 준다)', () => {
    expect(gemDropPct('rock', 5)).toBe(0)
    expect(gemDropPct('rock', 6)).toBe(GEM_PER_HIT[1])
    expect(gemDropPct('iron', 6)).toBe(GEM_PER_HIT[1] * 2) // 곡괭이 1단계로 두 번
    expect(gemDropPct('iron', 6, 2)).toBe(GEM_PER_HIT[1]) // 2단계면 한 번
    expect(gemDropPct('goldOre', 30)).toBe(GEM_PER_HIT[3] * 2)
    expect(gemDropPct('goldOre', 30, 4)).toBe(GEM_PER_HIT[3])
  })
  it('깊은 구간은 같은 종류에서 얕은 구간보다 가난하지 않다(확률·최소·최대)', () => {
    for (const k of ['rock', 'hard', 'iron', 'crystal', 'goldOre'] as const) {
      for (const [a, b] of [[1, 2], [2, 3]] as const) {
        expect(YIELDS[b][k].pct, `${k} ${a}→${b}`).toBeGreaterThanOrEqual(YIELDS[a][k].pct)
        expect(YIELDS[b][k].min, `${k} ${a}→${b}`).toBeGreaterThanOrEqual(YIELDS[a][k].min)
        expect(YIELDS[b][k].max, `${k} ${a}→${b}`).toBeGreaterThanOrEqual(YIELDS[a][k].max)
      }
      // 덤·보석 덤도 깊을수록 적지 않다
      for (const [a, b] of [[1, 2], [2, 3]] as const) {
        for (const d of DROP_KINDS) expect(ROCK_DROPS[b][d] ?? 0, `${d} ${a}→${b}`).toBeGreaterThanOrEqual(ROCK_DROPS[a][d] ?? 0)
        expect(GEM_PER_HIT[b]).toBeGreaterThanOrEqual(GEM_PER_HIT[a])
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
    expect(gemWeights(GEM_AMETHYST_TO + 1)).toEqual(GEM_MIX_MID)
    expect(gemWeights(GEM_RUBY_TO)).toEqual(GEM_MIX_MID)
    expect(gemWeights(GEM_RUBY_TO + 1)).toEqual(GEM_MIX_DEEP)
    expect(gemWeights(40)).toEqual(GEM_MIX_DEEP)
    expect(GEM_MIX_DEEP.diamond).toBeGreaterThan(0) // 다이아몬드는 깊은 층에 남는다
    // 똑똑한 사람의 층(10·25·40)의 보석 평균 값이 목표의 보석 하나 값과 크게 다르지 않다(보석 수·값이 함께 ±15%에 들게)
    const avg = (f: number) => { const w = gemWeights(f); const t = Object.values(w).reduce((a, b) => a + b!, 0); return Object.entries(w).reduce((a, [g, n]) => a + (n! / t) * GEMS[g as keyof typeof GEMS].price, 0) }
    for (const [f, b] of [[10, 1], [25, 2], [40, 3]] as const) {
      const r = avg(f) / (MINE_DAILY[b].gemValue / MINE_DAILY[b].gems)
      expect(r, `${f}층`).toBeGreaterThan(0.85)
      expect(r, `${f}층`).toBeLessThan(1.15)
    }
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
