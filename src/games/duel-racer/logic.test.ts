import { expect, test } from 'vitest'
import { COURSE_IDS, MATCH_SECONDS, RACE_SECONDS, START_DELAY_SEC, TICK_HZ } from './constants.ts'
import { logic, type RacerReport, type RacerState } from './logic.ts'
import { manifest } from './manifest.ts'

const fresh = () => logic.init(() => 0, { course: 'neon-1' })
/** 둘이 서로 소식을 들은 보통 대국 */
const met = (r: Omit<RacerReport, 'met'>): RacerReport => ({ ...r, met: true })
function both(r0: RacerReport, r1: RacerReport): RacerState {
  const a = logic.report!(fresh(), 0, r0)
  if ('error' in a) throw new Error(a.error)
  const b = logic.report!(a.state, 1, r1)
  if ('error' in b) throw new Error(b.error)
  return b.state
}

test('init uses the chosen course with no reports', () => {
  expect(logic.init(() => 0, { course: 'canyon' })).toEqual({ course: 'canyon', reports: [null, null] })
  expect(logic.init(() => 0, { course: 'neon-street' }).course).toBe('neon-street')
})

test('init picks a random course for random (or a missing / unknown choice)', () => {
  expect(logic.init(() => 0, { course: 'random' }).course).toBe(COURSE_IDS[0])
  expect(logic.init(() => 0.99, { course: 'random' }).course).toBe(COURSE_IDS[COURSE_IDS.length - 1])
  expect(logic.init(() => 0.3, {}).course).toBe(COURSE_IDS[1])
  expect(logic.init(() => 0.5, { course: 'mars' }).course).toBe(COURSE_IDS[2])
  // 고난도 맵도 무작위로 나올 수 있다
  expect(logic.init(() => 0.9, { course: 'random' }).course).toBe('touge')
})

test('manifest offers 무작위 and every course, default random', () => {
  const opt = manifest.options.find((o) => o.key === 'course')!
  expect(opt.label).toBe('맵')
  expect(opt.default).toBe('random')
  expect(opt.choices.map((c) => c.value)).toEqual(['random', ...COURSE_IDS])
  expect(opt.choices[0].label).toBe('무작위')
})

test('turn-based actions are refused', () => {
  expect(logic.apply(fresh(), 0, {} as never, () => 0)).toEqual({ error: 'realtime_only' })
})

test('report accepts ticks in (0, RACE_SECONDS*TICK_HZ] or null', () => {
  const max = RACE_SECONDS * TICK_HZ
  for (const my of [0, -1, 1.5, max + 1, '10', undefined]) {
    expect(logic.report!(fresh(), 0, { my, opp: null })).toEqual({ error: 'bad_report' })
  }
  for (const opp of [0, 1.5, max + 1, 'x']) {
    expect(logic.report!(fresh(), 0, { my: 100, opp })).toEqual({ error: 'bad_report' })
  }
  expect(logic.report!(fresh(), 0, null)).toEqual({ error: 'bad_report' })
  expect('state' in logic.report!(fresh(), 0, { my: max, opp: 1 })).toBe(true)
  expect('state' in logic.report!(fresh(), 0, { my: null, opp: null })).toBe(true)
  // opp 생략은 모름(null)으로
  const r = logic.report!(fresh(), 1, { my: 10 })
  expect('state' in r && r.state.reports[1]).toEqual({ my: 10, opp: null })
})

test('second report from the same seat is refused', () => {
  const a = logic.report!(fresh(), 0, { my: 100, opp: null })
  if ('error' in a) throw new Error()
  expect(logic.report!(a.state, 0, { my: 90, opp: null })).toEqual({ error: 'already_reported' })
})

test('shorter time wins when both agree', () => {
  expect(logic.result(both(met({ my: 4300, opp: 4500 }), { my: 4500, opp: 4300 }))).toEqual({ over: true, winner: 0, scores: [4300, 4500] })
  expect(logic.result(both(met({ my: 4600, opp: 4500 }), { my: 4500, opp: 4600 }))).toEqual({ over: true, winner: 1, scores: [4600, 4500] })
})

test('equal times draw', () => {
  expect(logic.result(both(met({ my: 4300, opp: 4300 }), { my: 4300, opp: 4300 }))).toEqual({ over: true, winner: null, scores: [4300, 4300] })
})

test('a finisher beats a DNF', () => {
  expect(logic.result(both(met({ my: 4300, opp: null }), { my: null, opp: 4300 }))).toEqual({ over: true, winner: 0, scores: [4300, 0] })
})

test('cross-check mismatch voids', () => {
  expect(logic.result(both(met({ my: 4300, opp: 4500 }), { my: 4500, opp: 4400 }))).toEqual({ over: true, winner: null, void: true })
  // 상대 기록을 모르면(opp null) 맞춰 보지 않는다
  expect(logic.result(both(met({ my: 4300, opp: null }), { my: null, opp: null }))).toEqual({ over: true, winner: 0, scores: [4300, 0] })
})

test('unknown opp (null) skips the cross-check', () => {
  expect(logic.result(both(met({ my: 4300, opp: null }), { my: 4500, opp: null }))).toEqual({ over: true, winner: 0, scores: [4300, 4500] })
})

test('both DNF voids', () => {
  expect(logic.result(both(met({ my: null, opp: null }), { my: null, opp: null }))).toEqual({ over: true, winner: null, void: true })
})

test('a match where nobody ever heard the other voids (출발 전 연결 실패, 설계 §7)', () => {
  expect(logic.result(both({ my: 4300, opp: null }, { my: null, opp: null }))).toEqual({ over: true, winner: null, void: true })
  expect(logic.result(both({ my: 4300, opp: null, met: false }, { my: 4500, opp: null, met: false }))).toEqual({ over: true, winner: null, void: true })
})

test('abort (version mismatch before the start) voids', () => {
  expect(logic.result(both(met({ my: 4300, opp: null }), { my: null, opp: null, abort: true }))).toEqual({ over: true, winner: null, void: true })
  expect(logic.report!(fresh(), 0, { my: null, opp: null, abort: 'yes' })).toEqual({ error: 'bad_report' })
  expect(logic.report!(fresh(), 0, { my: null, opp: null, met: 1 })).toEqual({ error: 'bad_report' })
})

test('reportTimeout is a DNF with unknown opp', () => {
  expect(logic.reportTimeout!(fresh())).toEqual({ my: null, opp: null })
})

test('result is not over until both seats reported', () => {
  expect(logic.result(fresh())).toEqual({ over: false })
  const a = logic.report!(fresh(), 1, { my: 100, opp: null })
  if ('error' in a) throw new Error()
  expect(logic.result(a.state)).toEqual({ over: false })
  expect(logic.turnNo(a.state)).toBe(1)
})

test('manifest turnSeconds is the single MATCH_SECONDS choice and realtime.startDelaySec is START_DELAY_SEC', () => {
  // 레이스 시간 제한은 사실상 없다(2026-11-29): 서버 마감용 안전 상한만 15분
  expect(RACE_SECONDS).toBe(900)
  expect(MATCH_SECONDS).toBe(START_DELAY_SEC + 900 + 60)
  expect(manifest.duel?.turnSeconds).toEqual({ choices: [MATCH_SECONDS], default: MATCH_SECONDS })
  expect(manifest.duel?.realtime).toEqual({ raceSeconds: RACE_SECONDS, startDelaySec: START_DELAY_SEC })
  expect(manifest.category).toBe('duel')
  // 공개(2026-11-29)
  expect(manifest.hidden).toBe(false)
  expect(manifest.duel?.sameScreen).toBe(false)
  expect(manifest.modes).toEqual({ daily: false, contest: false, free: false })
  // v4(2026-11-29): 차 고르기·hello에 차, 고난도 맵 추가 — 옛 화면과 대국하지 않게
  // v5(2026-11-29): 드리프트·잔디·벽 없는 맵·코스 이탈 복귀·차 평준화 — 물리가 달라 옛 화면과 대국하지 않게
  // v6(2026-11-29): 최고속 190km/h·맵 원래 길이·시간 제한 없음(15분 안전 상한)·드리프트 손질
  // v7(2026-11-29): 드리프트 시작이 끊김 없이(물리 점프 없앰), 터보 세기 조정
  // v8(2026-11-29): 드리프트 기본 손맛을 사용자 세팅으로(physics/tune.ts)
  expect(logic.version).toBe(8)
})
