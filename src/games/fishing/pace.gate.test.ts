// 활동 한도 기준 낚시 진행 속도 게이트(느려서 기본 npm test에서는 빠지고 `npm run test:gate`로 돈다, 약 10분).
//
// 마을 금고 바닥 기록(2026-12-05, 게이트 아님, 설계 2026-12-05-village-vault-design.md §5): 바닥 0 → 55,000(5단계)에서
// 신규 낚시 진행(실측 모형 + 한도, 하루 1시간) 구매 중앙값 날 4.39 → 4.20일, 마지막 구매(완료) 37.55 → 37.36일. 바닥은 충전량이 낮은 초반만 올려 전체 진행은 거의 그대로다.
// 감쇠 첫 구간 200마리(v43) 뒤: 중앙값 4.24 → 3.84일, 완료 33.58 → 33.01일.
//
// 판매 감쇠 첫 구간 150 → 200마리(logic v43, 2026-12-08). 낚시는 시간당 약 175~205마리라 150마리면 하루 1시간 하는 사람도 끝 15분이 깎였다.
// 150마리 때(v27~v42) 기록: 이상 모형 + 한도 28.3 / 23.0 / 21.4 / 20.4 / 18.1일, 실측 모형 + 한도 37.6 / 29.6 / 28.3 / 27.1 / 25.0일,
// 실측 모형 + 한도 없음 37.3 / 26.4 / 24.4 / 23.0 / 19.1일. 감쇠를 아예 없애면(검토만, 채택 안 함) 실측 모형 + 한도 33.5 / 22.2 / 16.5 / 11.1 / 6.0일.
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

  it('이상 모형 + 한도: 하루 1·2·3·5·10시간 = 26.3 / 20.5 / 19.2 / 18.2 / 16.3일', () => {
    const want = [26.3, 20.46, 19.19, 18.17, 16.27]
    HOURS.forEach((h, i) => near(days(h, 1, true), want[i]))
  })
  it('실측 모형 + 한도: 하루 1·2·3·5·10시간 = 33.6 / 27.2 / 26.0 / 25.0 / 22.7일', () => {
    const want = [33.58, 27.21, 26.02, 25.02, 22.68]
    HOURS.forEach((h, i) => near(days(h, ECON_CALIBRATION, true), want[i]))
  })
  it('실측 모형 + 한도 없음: 하루 1·2·3·5·10시간 = 33.0 / 22.7 / 20.7 / 19.3 / 17.0일 (비교 기준)', () => {
    const want = [32.98, 22.71, 20.74, 19.26, 17.02]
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

// ---------------------------------------------------------------- 마을 금고 바닥 기록 (금고 설계 2026-12-05-village-vault-design.md §5, 게이트 아님)
// 바닥은 충전량이 낮은 신규 플레이어만 끌어올린다. 실측 모형(ECON_CALIBRATION) + 활동 한도, 하루 1시간.
describe('금고 바닥 기록 (신규, 바닥 0 vs 55,000)', () => {
  const run = (floor: number) => {
    const ms = simulate(BUY_ORDER, { hoursPerDay: 1, incomeScale: ECON_CALIBRATION, allowance: true, floor })
    const days = ms.map((m) => m.atDay).sort((a, b) => a - b)
    return { medianDay: days[Math.floor((days.length - 1) / 2)], lastDay: ms.at(-1)!.atDay }
  }
  it('기록: 금고 바닥 55,000에서 신규 진행(게이트 아님)', () => {
    const base = run(0), floored = run(55_000)
    console.log({ base, floored })
    expect(floored.medianDay).toBeLessThanOrEqual(base.medianDay) // 바닥은 진행을 늦추지 않는다
    expect(floored.lastDay).toBeLessThanOrEqual(base.lastDay)
  }, 600_000)
})
