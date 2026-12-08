// 농장 진행 속도 게이트(개인 농장 설계 2026-12-04-personal-farm-design.md §7). 느려서 기본 npm test에서는 빠지고
// `npm run test:gate -- src/games/fishing/farm/pace.gate.test.ts`로 돈다(약 1~2분).
//
// 통과 기준: 낚시 병행·주 5회(월~금) 유저(신규·기존 각각, 시드 20개)의 80% 이상이 60일 안에 시설 10개를 모두 짓는다.
// 다른 6개 시나리오(농사만·주 3회)는 첫 설치일만 기록한다(단언 없음).
//
// 결과(2026-12-04, 시설 값은 설계 §4.4 인수인계 수치 그대로 — 조정 없음). 모형은 farmSim.ts 머리 주석.
// - 신규 병행 주 5회: 20/20이 60일 안에 완성. 훈제기(마지막) 중앙값 37일·최대 53일(초승달이 철·돌이 늦어 느리다)
// - 기존 병행 주 5회: 20/20, 훈제기 33~36일
// - 기록만(훈제기 중앙값~최대): 신규 병행 주 3회 61~89일, 기존 병행 주 3회 57~59일, 기존 농사만 주 5회 52일·주 3회 87일,
//   신규 농사만 주 5회는 90일 안에 돼지우리·훈제기를 못 짓고(밭 18칸 87일), 주 3회는 밭 12칸 85일에서 멈춘다
// 기준을 넉넉히 넘지만 사용자가 정한 것은 60일 하한뿐이라 가격을 올리지 않았다.
//
// 광산 다시 재기(2026-12-04, 광산 설계 2026-12-04-mine-design.md §7. 광산 수치 조정 없음 — 바위 구성·보석가·도구 4단계 그대로).
// 광산은 동굴을 해금하는 병행 시나리오에서만 열린다. 철 막힘 = 시설이나 섬 계획 다음 단계가 철만 모자라 미뤄진 방문 수(시드 20개 합).
// | 시나리오(병행)   | 60일 완성 없음→있음 | 훈제기 중앙값~최대 없음→있음 | 철 막힘 없음→있음 | 광산 연 날 중앙값~최대 |
// | new-mixed-5      | 100% → 100%         | 37~53 → 43~44               | 241 → 0           | 12~17                  |
// | existing-mixed-5 | 100% → 100%         | 33~36 → 32~38               | 0 → 0             | 2~2                    |
// | new-mixed-3      | 0% → 0%             | 61~89 → 71~73               | 241 → 0           | 22~29                  |
// | existing-mixed-3 | 100% → 70%          | 57~59 → 54~64               | 0 → 0             | 3~3                    |
// 신규 주 5회는 철 기다림이 사라져 가장 늦은 회차가 당겨지고(최대 53→44일), 광산에 하루 10분을 쓰는 만큼 낚시가 줄어 중앙값은 늦어진다
// (보석 판매도 world 수입이라 활동 한도까지 전액, 넘은 몫은 50%로 들어오고 시뮬레이션은 applyAllowance로 그대로 센다). 곡괭이 2단계라 광산은 20층까지(중앙값 deepest 20), 하루 10~19층 철 12개.
//
// 철광석 바위 1개로 다시 재기(2026-12-05, 로직 v38: 철광석 바위는 곡괭이 단계와 상관없이 1개. 다른 수치 조정 없음). 위 표와 같은 값이 나온다:
// 병행 주 5회 신규·기존 100%, 훈제기 신규 43~44·기존 32~38, 철 막힘 신규 241 → 0·기존 0 → 0, 광산 연 날·깊이 그대로(20층).
// 90일 끝 철 재고(시드 20개 최소~최대, 병행 주 5회): 신규 422~424, 기존 544~558. 광산 철이 하루 최대 18개로 줄었어도 막히지 않는다.
//
// 마을 금고 바닥 기록(2026-12-05, 게이트 아님, 설계 2026-12-05-village-vault-design.md §5): 바닥 0 → 55,000(5단계)에서
// 신규 병행 주 5회 농장 60일 완성 100% → 100%, 마지막 시설(훈제기) 중앙값 43일 → 43일 (바닥은 충전량이 낮은 초반만 올린다).
// 자원 역할 나누기 다시 재기(2026-12-07, 로직 v41, 설계 2026-12-07-resource-roles-design.md §8. 수치 조정 없음):
// 섬 자원 칸 → 숲 벌목 31그루(도끼 1), 폐광 15층(곡괭이 2단계면 하루 1~10층, 돌 55·철 30). 병행 주 5회 신규 100%·훈제기 36~37일,
// 기존 100%·32~33일, 폐광 연 날 신규 4·기존 2, 철 막힘 신규 0·기존 20. 농사만 시나리오는 동굴을 열지 않아 돌·철이 0이다(기록만).
// 폐광 탐험 개편 다시 재기(2026-12-08, 설계 2026-12-08-mine-explore-design.md §4.6, 작업 5): 광산 공급을 층 돌기 대신 dailyFor(곡괭이)
// (MINE_DAILY 목표 표, mine/supply.gate.test.ts가 ±15%로 지킨다)로 하루 한 번 더한다. 병행 주 5회 신규 100%·훈제기 36~37일,
// 기존 100%·32~33일, 폐광 연 날 신규 4·기존 2, 철 막힘 신규 0·기존 20(광산 없으면 1268), 광산 깊이(곡괭이 2단계 reach) 25.
import { describe, expect, it } from 'vitest'
import { FACILITIES, type FacilityId } from './data.ts'
import { simulateFarm, type FarmSimOptions, type FarmSimResult } from './farmSim.ts'

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1)
const DAYS = 90
const TARGET_DAY = 60
const MIN_REACH = 0.8
const WEEK5 = [0, 1, 2, 3, 4]
const WEEK3 = [0, 2, 4]

type Scenario = { id: string; start: FarmSimOptions['start']; mode: FarmSimOptions['mode']; weekdays: number[] }
const SCENARIOS: Scenario[] = []
for (const start of ['new', 'existing'] as const) {
  for (const mode of ['mixed', 'farm'] as const) {
    for (const weekdays of [WEEK5, WEEK3]) SCENARIOS.push({ id: `${start}-${mode}-${weekdays.length}`, start, mode, weekdays })
  }
}
const GATED = ['new-mixed-5', 'existing-mixed-5']

const runs = new Map<string, FarmSimResult[]>()
function results(s: Scenario) {
  if (!runs.has(s.id)) runs.set(s.id, SEEDS.map((seed) => simulateFarm({ start: s.start, mode: s.mode, weekdays: s.weekdays, seed, days: DAYS })))
  return runs.get(s.id)!
}
const firstBuilt = (s: Scenario): Partial<Record<FacilityId, number>>[] => results(s).map((r) => r.firstBuilt)
const allBy = (fb: Partial<Record<FacilityId, number>>, day: number) => FACILITIES.every((f) => (fb[f.id] ?? Infinity) <= day)
const reach = (s: Scenario) => firstBuilt(s).filter((fb) => allBy(fb, TARGET_DAY)).length / SEEDS.length

describe('농장 진행 속도 (설계 §7)', () => {
  for (const id of GATED) {
    it(`${id}: 시드 20개 중 ${MIN_REACH * 100}% 이상이 ${TARGET_DAY}일 안에 시설 10개 완성`, () => {
      const s = SCENARIOS.find((x) => x.id === id)!
      expect(reach(s)).toBeGreaterThanOrEqual(MIN_REACH)
    }, 600_000)
  }

  it('모든 시나리오 첫 설치일 기록(중앙값~최댓값, 90일 안에 못 지은 회차 수)', () => {
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]
    const table: Record<string, Record<string, string>> = {}
    for (const s of SCENARIOS) {
      const row: Record<string, string> = { [`${TARGET_DAY}일 완성`]: `${Math.round(reach(s) * 100)}%` }
      for (const f of FACILITIES) {
        const days = firstBuilt(s).map((fb) => fb[f.id]).filter((d): d is number => d !== undefined)
        const miss = SEEDS.length - days.length
        row[f.id] = days.length === 0 ? '-' : `${median(days)}~${Math.max(...days)}${miss ? ` (${miss}회 못함)` : ''}`
      }
      const opened = results(s).map((r) => r.mineOpened).filter((d): d is number => d !== undefined)
      row['광산 연 날'] = opened.length === 0 ? '-' : `${median(opened)}~${Math.max(...opened)}`
      row['철 막힘'] = String(results(s).reduce((a, r) => a + r.ironBlocked, 0))
      row['광산 깊이'] = String(median(results(s).map((r) => r.end.mineDeepest)))
      table[s.id] = row
    }
    console.table(table)
    expect(Object.keys(table)).toHaveLength(8)
  }, 600_000)

  it('광산이 있으면 병행 주 5회의 철 막힌 방문이 늘지 않는다(합계 비교)', () => {
    for (const id of GATED) {
      const s = SCENARIOS.find((x) => x.id === id)!
      // 광산이 실제로 열리고 내려갔는지(안 열렸으면 아래 비교가 공허하게 통과한다)
      for (const r of results(s)) {
        expect(r.mineOpened).toBeDefined()
        expect(r.end.mineDeepest).toBeGreaterThan(1)
      }
      const sum = (mine: boolean) => SEEDS.reduce((a, seed) => a + simulateFarm({ ...s, seed, days: DAYS, mine }).ironBlocked, 0)
      const withMine = sum(true), without = sum(false)
      console.log(id, { withMine, without })
      expect(withMine).toBeLessThanOrEqual(without)
    }
  }, 600_000)

  it('기록: 금고 바닥 55,000에서 신규 병행 주 5회(게이트 아님)', () => {
    const s = SCENARIOS.find((x) => x.id === 'new-mixed-5')!
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]
    const run = (floor: number) => {
      const fbs = SEEDS.map((seed) => simulateFarm({ ...s, seed, days: DAYS, floor }).firstBuilt)
      const last = fbs.map((fb) => Math.max(...FACILITIES.map((f) => fb[f.id] ?? Infinity)))
      return { medianDay: median(last), reach: fbs.filter((fb) => allBy(fb, TARGET_DAY)).length / SEEDS.length }
    }
    const base = run(0), floored = run(55_000)
    console.log({ base, floored })
    expect(floored.medianDay).toBeLessThanOrEqual(base.medianDay) // 바닥은 진행을 늦추지 않는다
    expect(floored.reach).toBeGreaterThanOrEqual(base.reach)
  }, 600_000)
})
