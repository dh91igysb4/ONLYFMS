import { describe, expect, it } from 'vitest'
import { farmMarginCap } from '../../economy.ts'
import { newFarm } from './state.ts'
import { marginLeft, sellQuote } from './sell.ts'

const NOW = Date.UTC(2026, 11, 4, 3, 0, 0)
const TODAY = '2026-12-04'
// 한도가 넉넉한 econRate
const RICH = 100000

describe('sellQuote', () => {
  it('한도가 넉넉하면 감자 2개 = 2,560, marginUsed 1,760', () => {
    expect(sellQuote(newFarm(), { potato: 2 }, NOW, RICH)).toEqual({ pay: 2560, marginUsed: 1760, capped: false })
  })
  it('한도 6,537에서 감자 10개 = 10,537, capped', () => {
    const f = newFarm()
    const rate = Math.ceil((6537 * 100) / 30)
    expect(farmMarginCap(rate)).toBe(6537)
    expect(sellQuote(f, { potato: 10 }, NOW, rate)).toEqual({ pay: 10537, marginUsed: 6537, capped: true })
  })
  it('감자수프 1개는 margin 2,640 차감', () => {
    const q = sellQuote(newFarm(), { soup: 1 }, NOW, RICH)
    expect(q.marginUsed).toBe(2640)
    expect(q.pay).toBe(4900)
  })
  it('달걀은 margin을 쓰지 않는다', () => {
    expect(sellQuote(newFarm(), { egg: 3 }, NOW, RICH)).toEqual({ pay: 1500, marginUsed: 0, capped: false })
  })
  it('새 KST 날이면 한도가 다시 찬다, 오늘이면 이어서 쓴다', () => {
    const cap = farmMarginCap(RICH)
    const f = newFarm()
    f.margin = { day: '어제', used: cap }
    expect(marginLeft(f, NOW, RICH)).toBe(cap)
    f.margin = { day: TODAY, used: cap }
    expect(marginLeft(f, NOW, RICH)).toBe(0)
    const q = sellQuote(f, { potato: 1 }, NOW, RICH)
    expect(q).toEqual({ pay: 400, marginUsed: 0, capped: true })
  })
  it('KST 자정 경계: UTC 15:00부터 다음 날', () => {
    const f = newFarm()
    f.margin = { day: TODAY, used: 5 }
    const cap = farmMarginCap(RICH)
    expect(marginLeft(f, Date.UTC(2026, 11, 4, 14, 59), RICH)).toBe(cap - 5)
    expect(marginLeft(f, Date.UTC(2026, 11, 4, 15, 0), RICH)).toBe(cap)
  })
  it('합계가 음수가 되지 않고 빈 입력·0개는 0', () => {
    const f = newFarm()
    f.margin = { day: TODAY, used: 10 ** 9 }
    expect(sellQuote(f, { radish: 1, soup: 2 }, NOW, 0).pay).toBeGreaterThanOrEqual(0)
    expect(sellQuote(f, {}, NOW, RICH)).toEqual({ pay: 0, marginUsed: 0, capped: false })
    expect(sellQuote(f, { potato: 0 }, NOW, RICH)).toEqual({ pay: 0, marginUsed: 0, capped: false })
  })
  it('모르는 품목과 잘못된 개수는 무시하고 던지지 않는다', () => {
    const bad = { zzz: 5, potato: -1, radish: 1.5, wheat: NaN, chickenFeed: 2 } as never
    expect(sellQuote(newFarm(), bad, NOW, RICH)).toEqual({ pay: 0, marginUsed: 0, capped: false })
    expect(sellQuote(newFarm(), { ...(bad as object), potato: 2 } as never, NOW, RICH).pay).toBe(2560)
  })
})
