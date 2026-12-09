import { expect, test } from 'vitest'
import { logic, ROUND_MAX as LOGIC_ROUND_MAX, MAX_ROUNDS as LOGIC_MAX_ROUNDS, MAP_CHOICES } from './logic.ts'
import { MAX_ROUNDS, ROUND_MAX } from './match.ts'
import { MAP_IDS } from './maps.ts'
import { manifest } from './manifest.ts'

const rng = () => 0.5
const init = (seats = 3, options: Record<string, string> = { map: 'quarry', goal: '50' }) => logic.init(rng, options, seats)
const rep = (scores: number[], rounds = 5) => ({ scores, rounds })
function reportAll(st: ReturnType<typeof init>, ps: unknown[]) {
  for (let i = 0; i < ps.length; i++) {
    const r = logic.report(st, i, ps[i])
    if ('error' in r) throw new Error(r.error)
    st = r.state
  }
  return st
}

test('서버와 화면의 상수가 같다', () => {
  expect(LOGIC_ROUND_MAX).toBe(ROUND_MAX)
  expect(LOGIC_MAX_ROUNDS).toBe(MAX_ROUNDS)
  expect([...MAP_CHOICES]).toEqual([...MAP_IDS])
  expect(manifest.options.find((o) => o.key === 'map')!.choices.map((c) => c.value)).toEqual(['random', ...MAP_IDS])
})

test('init: 맵·목표·씨앗, 무작위 맵은 서버 난수', () => {
  const st = init(4, { map: 'random', goal: '70' })
  expect(MAP_CHOICES).toContain(st.map)
  expect(st.goal).toBe(70)
  expect(st.reports).toEqual([null, null, null, null])
  expect(Number.isInteger(st.seed)).toBe(true)
  expect(logic.view(st)).toEqual({ map: st.map, goal: 70, seed: st.seed, seats: 4 })
  expect(init(2, { map: 'x', goal: '13' }).goal).toBe(50)
})

test('보고 형식: 길이·정수·상한·두 번째 보고 거절', () => {
  const st = init(3)
  expect(logic.report(st, 0, rep([1, 2]))).toEqual({ error: 'bad_report' })
  expect(logic.report(st, 0, rep([1, 2, -1]))).toEqual({ error: 'bad_report' })
  expect(logic.report(st, 0, rep([1, 2, 1.5]))).toEqual({ error: 'bad_report' })
  expect(logic.report(st, 0, rep([0, 0, ROUND_MAX * 2 + 1], 2))).toEqual({ error: 'bad_report' })
  expect(logic.report(st, 0, rep([0, 0, 0], 0))).toEqual({ error: 'bad_report' })
  expect(logic.report(st, 0, rep([0, 0, 0], 21))).toEqual({ error: 'bad_report' })
  expect(logic.report(st, 0, null)).toEqual({ error: 'bad_report' })
  const ok = logic.report(st, 0, rep([50, 10, 0]))
  if ('error' in ok) throw new Error()
  expect(logic.report(ok.state, 0, rep([50, 10, 0]))).toEqual({ error: 'already_reported' })
  expect(logic.result(ok.state)).toEqual({ over: false })
})

test('과반이 같은 표로 순위: ticks = 목표 + 60 − 총점(v13)', () => {
  const st = reportAll(init(3), [rep([50, 10, 10]), rep([50, 10, 10]), rep([0, 99, 0])])
  expect(logic.result(st)).toEqual({ over: true, ticks: [60, 100, 100] })
})

test('과반이 없으면 무효, 2명이면 둘이 같아야 한다', () => {
  expect(logic.result(reportAll(init(3), [rep([1, 0, 0]), rep([0, 1, 0]), rep([0, 0, 1])]))).toEqual({ over: true, void: true })
  expect(logic.result(reportAll(init(2), [rep([50, 0]), rep([0, 50])]))).toEqual({ over: true, void: true })
  expect(logic.result(reportAll(init(2), [rep([50, 0]), rep([50, 0])]))).toEqual({ over: true, ticks: [60, 110] })
  // 라운드 수가 다르면 다른 표
  expect(logic.result(reportAll(init(2), [rep([50, 0], 5), rep([50, 0], 6)]))).toEqual({ over: true, void: true })
})

test('기권표(마감까지 안 보냄)는 빼고 센다, 표가 0개면 무효', () => {
  const none = logic.reportTimeout(init(3), 0)
  expect(logic.result(reportAll(init(3), [none, rep([0, 50, 20]), none]))).toEqual({ over: true, ticks: [110, 60, 90] })
  expect(logic.result(reportAll(init(3), [none, none, none]))).toEqual({ over: true, void: true })
  // 4명 중 2표 같고 1표 다름: 3표의 과반(2)
  expect(logic.result(reportAll(init(4), [rep([1, 0, 0, 0]), rep([1, 0, 0, 0]), rep([0, 0, 0, 9]), none]))).toMatchObject({ over: true, ticks: [109, 110, 110, 110] })
})

test('manifest: 멀티 5명, 공개(2026-12-10), 혼자 연습', () => {
  expect(manifest.category).toBe('multi')
  expect(manifest.hidden).toBeFalsy()
  expect(manifest.multi?.maxPlayers).toBe(5)
  expect(manifest.multi?.practice).toBe(true)
  expect(manifest.multi?.matchSeconds).toBe(3600)
})
