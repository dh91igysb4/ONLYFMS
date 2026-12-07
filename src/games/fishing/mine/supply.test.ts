import { describe, expect, it } from 'vitest'
import { BOMB_COST, MINE_DAILY, type DailyTarget } from './data.ts'
import { mulberry32, simAvg, simBomb, type SimDay } from './sim.ts'

// 폐광 하루 수급(탐험 개편 설계 2026-12-08-mine-explore-design.md §4.6). sim.ts의 단순한 사람이 체력 하루치를 다 쓴 평균을
// MINE_DAILY와 비교한다. (조정) 상수를 바꾸면 이 시험이 지킨다.
//
// 조정 결과(2026-12-08, 작업 5. 컨트롤러 결정: 구간별 수확 허용·체력 하루치 150 이하·폭탄 기준 = 1~25층 재료 ÷ 값 개수 1.0~2.5):
// - ENERGY_DAY 100 → 120. BOMB_COST 돌 5·철 1 → 돌 2·철 1. gen.ts EXIT_BASE 0.02 → 0, EXIT_LEFT_K 1 → 0.5(HOLE_SHARE 0.2·밀도·MAX_ROOM 그대로).
// - 보석 구간 경계 15/30 → GEM_AMETHYST_TO 20 / GEM_RUBY_TO 36.
// - 구간별 가중치 KIND_WEIGHTS(1~10 / 11~25 / 26~40): rock 1450/400/30, weed 300, iron 45/70/100, gem 20/30/90(6층~),
//   hard -/550/850, crystal -/60/175, goldOre -/-/110. (옛 rock 100·weed 20·iron 20+층/2·gem 4·hard 30·crystal 20·goldOre 15)
// - 구간별 수확 YIELDS(확률 % · 개수): rock 31%·1 / 51%·1 / 71%·2~3, hard -/90%·2/100%·4~5, iron 1~2 / 2~3 / 3,
//   crystal -/2~3/4~5, goldOre -/-/4~5. (옛 rock 50%·1, hard 80%·1, 광석 1~2)
// 측정(DAYS 600, SEED 아래, 목표 대비):
//   곡괭이 1: 돌 28.8(−4%) 철 15.3(+2%) 보석 2.05(+3%) 값 3,075(+3%), 층 4.4
//   곡괭이 2: 돌 55.2(0%) 철 31.0(+3%) 수정 21.0(+5%) 보석 5.03(+1%) 값 8,591(+4%)
//   곡괭이 3: 돌 80.0(0%) 철 38.6(−3%) 수정 60.7(+1%) 금광석 29.2(−3%) 보석 8.90(−1%) 값 19,262(−2%)
//   곡괭이 4(기록): 돌 87.6 철 44.1 수정 71.3 금광석 34.5 보석 9.99 값 22,598 → 3단계 대비 재료 +14%·보석 값 +17%
//   폭탄: 1~25층 평균 재료 4.33개 ÷ 값 3개 = 1.44
// 300일 표본은 시드에 따라 ±14%까지 흔들려서 600일로 잰다.
const DAYS = 600
const SEED = 20261208
const KEYS = ['stone', 'iron', 'crystal', 'goldOre', 'gems', 'gemValue'] as const
const avgOf = (pick: number) => simAvg(pick, DAYS, SEED + pick)
const total = (d: SimDay | DailyTarget) => d.stone + d.iron + d.crystal + d.goldOre

describe('폐광 하루 수급 시뮬레이션', () => {
  for (const pick of [1, 2, 3] as const) {
    it(`곡괭이 ${pick}단계 평균이 MINE_DAILY의 ±15%`, () => {
      const a = avgOf(pick)
      const want = MINE_DAILY[pick]
      console.log(`곡괭이 ${pick}`, a)
      for (const k of KEYS) {
        if (want[k] === 0) expect(a[k], k).toBe(0)
        else {
          expect(a[k], k).toBeGreaterThanOrEqual(want[k] * 0.85)
          expect(a[k], k).toBeLessThanOrEqual(want[k] * 1.15)
        }
      }
    })
  }

  it('곡괭이 4단계 평균을 기록하고, 3단계 대비 이득(재료·보석 값 합)이 30% 이하', () => {
    const a3 = avgOf(3)
    const a4 = avgOf(4)
    console.log('곡괭이 4', a4)
    expect(total(a4) / total(a3)).toBeLessThanOrEqual(1.3)
    expect(a4.gemValue / a3.gemValue).toBeLessThanOrEqual(1.3)
  })

  it('폭탄 하나의 평균 재료(1~25층 고르게, 돌·철·수정·금광석) ÷ BOMB_COST 개수가 1.0~2.5, 값은 2개 이상·철 1개 이상', () => {
    const cost = BOMB_COST.stone + BOMB_COST.iron
    expect(cost).toBeGreaterThanOrEqual(2)
    expect(BOMB_COST.iron).toBeGreaterThanOrEqual(1)
    const rng = mulberry32(SEED)
    const N = 2000
    let items = 0
    for (let i = 0; i < N; i++) items += simBomb(1 + Math.floor(rng() * 25), rng).items
    const ratio = items / N / cost
    console.log('폭탄 평균 재료', items / N, '비율', ratio)
    expect(ratio).toBeGreaterThanOrEqual(1)
    expect(ratio).toBeLessThanOrEqual(2.5)
  })
})
