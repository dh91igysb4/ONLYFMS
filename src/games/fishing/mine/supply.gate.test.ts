import { describe, expect, it } from 'vitest'
import { BOMB_COST, BOMB_DAILY, MINE_DAILY, type DailyTarget } from './data.ts'
import { bestRational, mulberry32, simAvg, simAvgRational, simBomb, sweepOpts, type RationalOpts, type SimDay } from './sim.ts'

// 폐광 하루 수급(탐험 개편 설계 2026-12-08-mine-explore-design.md §4.6·§8). (조정) 상수를 바꾸면 이 시험이 지킨다.
//
// 기준은 똑똑한 사람(sim.ts simDayRational, 최종 검토 결정 2026-12-08): mineEnter는 체력 1(ENTER_ENERGY)만 들고 언제나 새 층이며 광석 종류가
// 보이므로 갈 수 있는 맨 아래 구간의 엘리베이터 층으로 다시 들어가며 광석까지 가장 싼 길을 판다. 엘리베이터 층 × 문턱(길 값) 후보 가운데
// 목표 대비 몫(haulOf)이 가장 큰 설정을 고르고 그 평균이 MINE_DAILY의 ±15% 안이어야 한다. 단순한 사람(simDay, 무작위 엘리베이터 층에서
// 광석 먼저·사다리 따라 내려감)은 위쪽 한도(각 목표 +15% 이하)만 본다. 다 깨는 사람(sweep)은 보석 값 위쪽 한도(+15%)만 본다.
//
// 조정 결과(2026-12-08 최종 수정). 옛 값(체력 120, 광석 위주)은 똑똑한 사람이 목표의 2~3배를 가져갔다(곡괭이 3단계 보석 값 46.6k).
// - 체력 하루치 ENERGY_DAY 120 → 80. 1구간 철광석은 곡괭이질 두 번에 철 하나라 언제나 주면 철만 골라 캐는 길이 목표의 두 배가 된다 → 60%.
// - 바위가 광석보다 곡괭이질당 값이 조금 높게(목표 대비, 문턱 0의 몫보다 10~25% 높게): 광석은 적고 수확을 줄이고(YIELDS),
//   바위 덤 재료(ROCK_DROPS 철 10/40/70%, 수정 -/17/80%, 금광석 -/-/4%)를 더했다.
// - 보석: 재료가 나오는 모든 물체가 곡괭이질 한 번마다 GEM_PER_HIT(2.2/6.4/10.4%)의 보석 덤(실제 곡괭이 단계 기준)이라
//   어떻게 캐도(광석만·다 깨기·곡괭이 4단계) 보석 수입이 같다. 보석 바위는 약 40층에 하나로 드물다.
//   보석 종류: 자수정만 6~25층, 26~36층 70/30, 37~40층 74/21/5(똑똑한 사람의 층 평균 값이 목표의 보석 하나 값과 맞게).
// - EXIT_BASE 0 → 0.2(사다리가 자주 나와 단순한 사람이 바위만 오래 깨지 않는다). BOMB_COST 돌 3·철 1, BOMB_DAILY 2.
// - v44(사용자 결정 2026-12-08): 층 입장(mineEnter)에 체력 1(ENTER_ENERGY). 입장이 공짜면 한 광석만 노리고 층을 다시 뽑는 사람이
//   그 광석을 목표의 3~6배 가져갔다(곡괭이 3단계 +199~233%, 4단계 금광석 +564%). 입장 체력이 1단계 수급을 13~16% 깎아 ENERGY_DAY 80 → 84.
//   입장 체력이 있으면 똑똑한 사람은 40층보다 30·35층 엘리베이터에서 사다리를 따라 내려간다.
// 측정(v44, DAYS 600, 고르기 100일, SEED 아래, 목표 대비):
//   곡괭이 1(10층·문턱 10): 돌 26.2(−13%) 철 13.8(−8%) 보석 1.9(−7%) 값 2,795(−7%)
//   곡괭이 2(25층·문턱 4): 돌 55.6(+1%) 철 29.8(−1%) 수정 19.0(−5%) 보석 5.1(+2%) 값 7,688(−7%)
//   곡괭이 3(30층·문턱 4): 돌 76.3(−5%) 철 39.5(−1%) 수정 61.0(+2%) 금광석 32.6(+9%) 보석 8.6(−4%) 값 19,335(−2%)
//   곡괭이 4(30층·문턱 4): 돌 +12% 철 +16% 수정 +18% 금광석 +34% 보석 값 −2%(시험은 3단계 대비 30% 이하)
//   단순한 사람: 1단계 돌 −13% 철 +9% 값 −44% / 2단계 돌 −70% 철 −5% 수정 −7% 값 −17% / 3단계 돌 −80% 철 −15% 수정 −33% 금광석 −28% 값 −36%
//   다 깨는 사람(기록, 보석 값만 시험): 1단계 값 −9% / 2단계 값 −1% / 3단계 값 −3%
//   폭탄 하루 2개(재료 그대로 셈): 1단계 돌 +12% 값 +4% / 2단계 돌 +34% 철 +14% 값 +4% / 3단계 돌 +29% 철 +21% 수정 +16% 금광석 +14% 값 +14%
//   한 광석만 노리기(기록, 300일, 그 광석 목표 대비): 1단계 철 +4% / 2단계 철 +71% 수정 +51% / 3단계 철 +89% 수정 +99% 금광석 +113% /
//     4단계 금광석 +211%. 입장이 공짜일 때(v43, 체력 80)는 +63% / +138%·+100% / +199~233% / +564%
const DAYS = 600
const PICK_DAYS = 100
const SEED = 20261208
const KEYS = ['stone', 'iron', 'crystal', 'goldOre', 'gems', 'gemValue'] as const
const memo = new Map<string, unknown>()
const once = <T,>(key: string, f: () => T): T => {
  if (!memo.has(key)) memo.set(key, f())
  return memo.get(key) as T
}
/** 곡괭이 단계의 똑똑한 사람(가장 많이 가져가는 설정과 그 평균) */
const rational = (pick: number) => once(`r${pick}`, () => bestRational(pick, PICK_DAYS, DAYS, SEED + pick))
const total = (d: SimDay | DailyTarget) => d.stone + d.iron + d.crystal + d.goldOre
const pct = (a: number, b: number) => `${Math.round((a / b - 1) * 100)}%`
const T = 180_000

describe('폐광 하루 수급: 똑똑한 사람이 기준', () => {
  for (const pick of [1, 2, 3] as const) {
    it(`곡괭이 ${pick}단계: 똑똑한 사람의 평균이 MINE_DAILY의 ±15%, 바로 옆 광석만 캐고 다시 들어가기(문턱 0)는 최선이 아니다`, () => {
      const { opts, avg } = rational(pick)
      const want = MINE_DAILY[pick]
      expect(opts.threshold, JSON.stringify(opts)).toBeGreaterThan(0)
      for (const k of KEYS) {
        if (want[k] === 0) expect(avg[k], k).toBe(0)
        else {
          expect(avg[k], `${k} ${pct(avg[k], want[k])}`).toBeGreaterThanOrEqual(want[k] * 0.85)
          expect(avg[k], `${k} ${pct(avg[k], want[k])}`).toBeLessThanOrEqual(want[k] * 1.15)
        }
      }
    }, T)
  }

  it('곡괭이 4단계(똑똑한 사람)의 3단계 대비 이득(재료 합·보석 값)이 30% 이하', () => {
    const a3 = rational(3).avg
    const a4 = rational(4).avg
    expect(total(a4) / total(a3)).toBeLessThanOrEqual(1.3)
    expect(a4.gemValue / a3.gemValue).toBeLessThanOrEqual(1.3)
  }, T)

  for (const pick of [1, 2, 3] as const) {
    it(`곡괭이 ${pick}단계: 단순한 사람은 각 목표의 +15% 이하(위쪽 한도)`, () => {
      const a = simAvg(pick, DAYS, SEED + pick)
      const want = MINE_DAILY[pick]
      for (const k of KEYS) expect(a[k], `${k} ${pct(a[k], want[k] || 1)}`).toBeLessThanOrEqual(want[k] * 1.15)
    }, T)

    it(`곡괭이 ${pick}단계: 다 깨는 사람(똑똑한 사람의 층)도 보석 값은 +15% 이하(어떻게 캐도 보석 수입이 몰리지 않는다)`, () => {
      const lift = rational(pick).opts.lift
      const a = simAvgRational(pick, DAYS, SEED + 10 + pick, sweepOpts(lift))
      const want = MINE_DAILY[pick]
      expect(a.gemValue, pct(a.gemValue, want.gemValue)).toBeLessThanOrEqual(want.gemValue * 1.15)
    }, T)
  }
})

describe('폭탄', () => {
  it('폭탄 하나의 평균 재료(1~25층 고르게, 돌·철·수정·금광석) ÷ BOMB_COST 개수가 1.0~2.5, 값은 2개 이상·철 1개 이상, 하루 2개 이상', () => {
    const cost = BOMB_COST.stone + BOMB_COST.iron
    expect(cost).toBeGreaterThanOrEqual(2)
    expect(BOMB_COST.iron).toBeGreaterThanOrEqual(1)
    expect(BOMB_DAILY).toBeGreaterThanOrEqual(2)
    const rng = mulberry32(SEED)
    const N = 2000
    let items = 0
    for (let i = 0; i < N; i++) items += simBomb(1 + Math.floor(rng() * 25), rng).items
    const ratio = items / N / cost
    expect(ratio).toBeGreaterThanOrEqual(1)
    expect(ratio).toBeLessThanOrEqual(2.5)
  })

  for (const pick of [1, 2, 3] as const) {
    it(`폭탄을 넣은 하루(곡괭이 ${pick}단계, 똑똑한 사람, BOMB_DAILY개를 새 층마다): (재료 − 폭탄 값)과 보석 값이 MINE_DAILY의 +25% 이하`, () => {
      const opts: RationalOpts = rational(pick).opts
      const a = simAvgRational(pick, DAYS, SEED + 20 + pick, opts, BOMB_DAILY)
      const want = MINE_DAILY[pick]
      expect(a.bombs).toBeGreaterThan(BOMB_DAILY - 0.1) // 실제로 거의 다 터뜨렸다(안 쓰면 공허하게 통과)
      const net = total(a) - a.bombs * (BOMB_COST.stone + BOMB_COST.iron)
      expect(net, pct(net, total(want))).toBeLessThanOrEqual(total(want) * 1.25)
      expect(a.gemValue, pct(a.gemValue, want.gemValue)).toBeLessThanOrEqual(want.gemValue * 1.25)
    }, T)
  }
})
