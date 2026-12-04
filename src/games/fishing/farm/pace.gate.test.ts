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
import { describe, expect, it } from 'vitest'
import { FACILITIES, type FacilityId } from './data.ts'
import { simulateFarm, type FarmSimOptions } from './farmSim.ts'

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

const runs = new Map<string, Partial<Record<FacilityId, number>>[]>()
function firstBuilt(s: Scenario) {
  if (!runs.has(s.id)) runs.set(s.id, SEEDS.map((seed) => simulateFarm({ start: s.start, mode: s.mode, weekdays: s.weekdays, seed, days: DAYS }).firstBuilt))
  return runs.get(s.id)!
}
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
      table[s.id] = row
    }
    console.table(table)
    expect(Object.keys(table)).toHaveLength(8)
  }, 600_000)
})
