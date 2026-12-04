// 낚시 진행 속도 게이트. npm run test:gate에서 실행한다.
import { describe, expect, it } from 'vitest'
import { ALLOWANCE_HOURS_PER_DAY, ECON_CALIBRATION } from '../economy.ts'
import { BUY_ORDER, simulate } from './econSim.ts'

describe('활동 한도 기준 낚시 진행', () => {
  const results = new Map<string, number>()
  function days(hoursPerDay: number, allowance: boolean): number {
    const key = `${hoursPerDay}:${allowance}`
    const prior = results.get(key)
    if (prior !== undefined) return prior
    const day = simulate(BUY_ORDER, {
      hoursPerDay,
      incomeScale: ECON_CALIBRATION,
      ...(allowance ? { allowance: true as const } : {}),
    }).at(-1)!.atDay
    results.set(key, day)
    return day
  }

  for (const hours of [1, ALLOWANCE_HOURS_PER_DAY]) {
    it(`하루 ${hours}시간: 한도 적용 장비 완료일은 한도 없는 경우의 105% 이내`, () => {
      const uncapped = days(hours, false)
      const capped = days(hours, true)
      expect(capped).toBeGreaterThanOrEqual(uncapped)
      expect(capped).toBeLessThanOrEqual(uncapped * 1.05)
    }, 300_000)
  }

  it('하루 3시간은 하루 1시간보다 먼저 장비를 갖춘다', () => {
    expect(days(ALLOWANCE_HOURS_PER_DAY, true)).toBeLessThan(days(1, true))
  })
})
