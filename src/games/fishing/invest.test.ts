import { describe, expect, it } from 'vitest'
import { ECON_CURVE, econRate } from '../economy.ts'
import { BAGS, CHALLENGES, RODS, TACKLES, UNLOCKS } from './data.ts'
import { CHALLENGE_VALUE_PER_PCT, MAT_VALUE, econInvest } from './invest.ts'
import { clearCost, houseCost, toolCost, type Cost } from './isleEcon.ts'
import { logic, newIsle, type State } from './logic.ts'
import type { AreaId } from './data.ts'

const base = (over: Partial<State> = {}): State => ({ ...logic.init(), ...over })
const worth = (c: Cost) => c.gold + c.wood * MAT_VALUE.wood + c.stone * MAT_VALUE.stone + c.iron * MAT_VALUE.iron + (c.crystal ?? 0) * MAT_VALUE.crystal + (c.goldOre ?? 0) * MAT_VALUE.goldOre
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('econInvest', () => {
  it('새 세이브는 0', () => {
    expect(econInvest(base())).toBe(0)
  })
  it('낚싯대 4·가방 3·찌 5개·지역 해금 전부 = 해당 가격 합', () => {
    const areas = [...base().areas, ...(Object.keys(UNLOCKS) as AreaId[])]
    const s = base({ rodTier: 4, bagTier: 3, tackles: TACKLES.map((t) => t.id), areas: [...new Set(areas)] })
    const want =
      sum(RODS.filter((r) => r.tier >= 2 && r.tier <= 4).map((r) => r.price)) +
      sum(BAGS.filter((b) => b.tier >= 2 && b.tier <= 3).map((b) => b.price)) +
      sum(TACKLES.map((t) => t.price)) +
      sum(Object.values(UNLOCKS).map((u) => u!.price))
    expect(econInvest(s)).toBe(want)
    expect(want).toBeGreaterThan(0)
  })
  it('섬 cleared 2·house 1 = clearCost(1..2) + houseCost(1) (재료 환산 포함)', () => {
    const isle = { ...newIsle('a' as never), cleared: 2, house: 1 }
    const s = base({ isle })
    expect(econInvest(s)).toBe(worth(clearCost(1)) + worth(clearCost(2)) + worth(houseCost(1)))
  })
  it('도구 단계마다 toolCost', () => {
    const isle = { ...newIsle('a' as never), tools: { axe: 3, pick: 2, shovel: 1 } }
    expect(econInvest(base({ isle }))).toBe(worth(toolCost(2)!) + worth(toolCost(3)!) + worth(toolCost(2)!))
  })
  it('도구 4단계는 수정 800·금광석 1,200 환산으로 투자액에 든다', () => {
    expect(MAT_VALUE).toEqual({ wood: 100, stone: 150, iron: 400, crystal: 800, goldOre: 1200 })
    const withPick = (pick: number) => base({ isle: { ...newIsle('a' as never), tools: { axe: 1, pick, shovel: 1 } } })
    const d = econInvest(withPick(4)) - econInvest(withPick(3))
    expect(d).toBe(40000 + 30 * 100 + 25 * 400 + 10 * 800 + 10 * 1200)
  })
  it('도전과제 하나 완료 시 pct × CHALLENGE_VALUE_PER_PCT', () => {
    const c = CHALLENGES.find((x) => x.id === 'cave-deep')!
    expect(econInvest(base({ challenges: { [c.id]: { progress: c.count, done: true } } }))).toBe(c.freeBonusPct * CHALLENGE_VALUE_PER_PCT)
    expect(econInvest(base({ challenges: { [c.id]: { progress: 1, done: false } } }))).toBe(0)
  })
})

describe('상수 근거', () => {
  it('CHALLENGE_VALUE_PER_PCT = round10(I* / 기존 10과제 Σpct), I*는 econRate가 5 × econRate(0) 이상이 되는 최소 투자', () => {
    const target = 5 * econRate(0)
    const last = ECON_CURVE[ECON_CURVE.length - 1][0]
    let lo = 0
    let hi = last
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (econRate(mid) >= target) hi = mid
      else lo = mid + 1
    }
    const total = sum(CHALLENGES.slice(0, 10).map((c) => c.freeBonusPct))
    expect(sum(CHALLENGES.map((c) => c.freeBonusPct))).toBe(580)
    expect(total).toBe(400)
    expect(CHALLENGE_VALUE_PER_PCT).toBe(Math.round(lo / total / 10) * 10)
    expect(CHALLENGE_VALUE_PER_PCT).toBe(100)
  })
  it('MAT_VALUE는 섬에 시간 모델이 없어 정한 고정값', () => {
    expect(MAT_VALUE).toEqual({ wood: 100, stone: 150, iron: 400, crystal: 800, goldOre: 1200 })
  })
})
