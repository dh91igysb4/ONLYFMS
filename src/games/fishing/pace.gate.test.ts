// 활동 한도 기준 낚시 진행 속도 게이트(느려서 기본 npm test에서는 빠지고 `npm run test:gate`로 돈다, 약 10분).
import { describe, expect, it } from 'vitest'
import { ECON_CALIBRATION } from '../economy.ts'
import { BUY_ORDER, simulate } from './econSim.ts'

// ---------------------------------------------------------------- 활동 한도 기준 진행 속도 (밸리 경제 개편 설계 §2 실패 조건 1, §8.2)
// 실제 플레이어의 수입 ≈ 시뮬레이션 × ECON_CALIBRATION(한도 곡선이 실측 수입에 맞춰져 있다)이라 "실측 모형"은 incomeScale = ECON_CALIBRATION이다.
// 하루 1시간 하는 사람은 한도에 거의 걸리지 않아야 한다: 실측 모형 한도 있음 ≤ 한도 없음 × 1.05.
// 이상 모형(incomeScale 1)은 곡선의 기준(econSim 그대로)이라 한도가 더 자주 걸린다. 오래 하는 사람은 한도가 의도대로 늦춘다.
describe('활동 한도 기준 하루 여러 시간 (기록, ±5%)', () => {
  const HOURS = [1, 2, 3, 5, 10] as const
  const memo = new Map<string, number>()
  const days = (h: number, scale: number, allowance: boolean) => {
    const key = `${h}|${scale}|${allowance}`
    if (!memo.has(key)) memo.set(key, simulate(BUY_ORDER, { hoursPerDay: h, incomeScale: scale, ...(allowance ? { allowance: true as const } : {}) }).at(-1)!.atDay)
    return memo.get(key)!
  }
  const near = (v: number, want: number) => expect(Math.abs(v - want) / want, `${v} vs ${want}`).toBeLessThan(0.05)

  it('이상 모형 + 한도: 하루 1·2·3·5·10시간 = 28.3 / 23.0 / 21.4 / 20.4 / 18.1일', () => {
    const want = [28.3, 23.0, 21.44, 20.35, 18.08]
    HOURS.forEach((h, i) => near(days(h, 1, true), want[i]))
  })
  it('실측 모형 + 한도: 하루 1·2·3·5·10시간 = 37.6 / 29.6 / 28.3 / 27.1 / 25.0일', () => {
    const want = [37.55, 29.57, 28.28, 27.12, 25.01]
    HOURS.forEach((h, i) => near(days(h, ECON_CALIBRATION, true), want[i]))
  })
  it('실측 모형 + 한도 없음: 하루 1·2·3·5·10시간 = 37.3 / 26.4 / 24.4 / 23.0 / 19.1일 (비교 기준)', () => {
    const want = [37.33, 26.37, 24.41, 23.0, 19.12]
    HOURS.forEach((h, i) => near(days(h, ECON_CALIBRATION, false), want[i]))
  })
  it('실측 모형 하루 1시간: 한도 있음 완료일 ≤ 한도 없음 × 1.05 (실패 조건 1)', () => {
    expect(days(1, ECON_CALIBRATION, true)).toBeLessThanOrEqual(days(1, ECON_CALIBRATION, false) * 1.05)
  })
  it('2시간 이상은 한도가 늦춘다(의도), 그래도 하루 1시간보다는 빨리 끝난다', () => {
    for (const scale of [1, ECON_CALIBRATION]) {
      for (const h of [2, 3, 5, 10]) {
        expect(days(h, scale, true), `${h}h scale ${scale}`).toBeGreaterThan(days(h, scale, false))
        expect(days(h, scale, true), `${h}h scale ${scale}`).toBeLessThanOrEqual(days(1, scale, true))
      }
    }
  })
})
