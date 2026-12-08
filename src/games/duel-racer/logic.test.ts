// 레이싱 멀티 판정(로직 v9, 멀티 설계 §4): 2~6명 보고를 맞춰 좌석별 완주 틱을 낸다.
import { expect, test } from 'vitest'
import { CAR_IDS, COURSE_IDS, MATCH_SECONDS, RACE_SECONDS, START_DELAY_SEC, TICK_HZ } from './constants.ts'
import { logic, type RacerReport, type RacerState } from './logic.ts'
import { manifest } from './manifest.ts'

const fresh = (n = 3, opts: Record<string, string> = { course: 'neon-1', car: 'free' }) => logic.init(() => 0, opts, n)
function all(reports: RacerReport[], opts?: Record<string, string>): RacerState {
  let s = fresh(reports.length, opts)
  reports.forEach((r, seat) => {
    const out = logic.report(s, seat, r)
    if ('error' in out) throw new Error(out.error)
    s = out.state
  })
  return s
}
/** 모두가 서로의 기록을 본 보통 판 */
function agreed(my: (number | null)[]): RacerReport[] {
  return my.map((m, i) => ({
    my: m,
    seen: Object.fromEntries(my.map((v, j) => [String(j), v]).filter(([j]) => Number(j) !== i)),
    met: true,
  }))
}

test('init: chosen course and car, empty reports per seat', () => {
  expect(fresh(4, { course: 'canyon', car: 'm5' })).toEqual({ course: 'canyon', car: 'm5', mode: 'speed', seed: 0, cars: ['m5', 'm5', 'm5', 'm5'], reports: [null, null, null, null] })
  expect(fresh(2, { course: 'canyon' }).car).toBe('free')
  expect(fresh(2, { course: 'canyon', car: 'tank' }).car).toBe('free')
})

test('init: item mode and a 32-bit seed from the server rng', () => {
  const vals = [0.5, 0.25]
  const st = logic.init(() => vals.shift() ?? 0, { course: 'canyon', mode: 'item' }, 2)
  expect(st.mode).toBe('item')
  expect(st.seed).toBe(Math.floor(0.5 * 2 ** 32))
  expect(logic.init(() => 0.999999999, { course: 'canyon', mode: 'turbo' }, 2)).toMatchObject({ mode: 'speed' })
  expect(logic.init(() => 0.999999999, { course: 'canyon' }, 2).seed).toBeLessThan(2 ** 32)
  expect(logic.view(st)).toEqual({ course: 'canyon', car: 'free', mode: 'item', seed: st.seed, seats: 2, cars: ['free', 'free'] })
})

test('init picks a random course for random or unknown', () => {
  expect(logic.init(() => 0, { course: 'random' }, 2).course).toBe(COURSE_IDS[0])
  expect(logic.init(() => 0.99, { course: 'random' }, 2).course).toBe(COURSE_IDS.at(-1))
  expect(logic.init(() => 0.5, { course: 'mars' }, 2).course).toBe(COURSE_IDS[2])
})

test('manifest: multi category, course and car options, 6 players, start delay', () => {
  expect(manifest.category).toBe('multi')
  expect(manifest.modes).toEqual({ daily: false, contest: false, free: false })
  expect(manifest.multi).toMatchObject({ maxPlayers: 6, startDelaySec: START_DELAY_SEC, raceSeconds: RACE_SECONDS, matchSeconds: MATCH_SECONDS })
  expect(manifest.multi!.timeAttack!.courses.map((c) => c.key)).toEqual([...COURSE_IDS])
  const course = manifest.options.find((o) => o.key === 'course')!
  expect(course.choices.map((c) => c.value)).toEqual(['random', ...COURSE_IDS])
  const car = manifest.options.find((o) => o.key === 'car')!
  expect(car.choices.map((c) => c.value)).toEqual(['free', ...CAR_IDS])
  expect(car.default).toBe('free')
  expect(logic.version).toBe(26)
  expect(manifest.multi!.pick).toEqual({ option: 'car', free: 'free', seconds: 45 })
  const mode = manifest.options.find((o) => o.key === 'mode')!
  expect(mode.choices.map((c) => c.value)).toEqual(['speed', 'item'])
  expect(mode.default).toBe('speed')
})

test('report validation', () => {
  const s = fresh(3)
  expect('error' in logic.report(s, 0, null)).toBe(true)
  expect('error' in logic.report(s, 0, { my: 0, seen: {} })).toBe(true)
  expect('error' in logic.report(s, 0, { my: RACE_SECONDS * TICK_HZ + 1, seen: {} })).toBe(true)
  expect('error' in logic.report(s, 0, { my: 100, seen: { 1: 1.5 } })).toBe(true)
  expect('error' in logic.report(s, 0, { my: 100, seen: { 7: 100 } })).toBe(true)
  expect('error' in logic.report(s, 3, { my: 100, seen: {} })).toBe(true)
  expect('error' in logic.report(s, 0, { my: 100, seen: {}, cars: { 0: 'tank' } })).toBe(true)
  const ok = logic.report(s, 0, { my: 100, seen: { 1: null }, met: true })
  expect('state' in ok).toBe(true)
  if ('state' in ok) expect('error' in logic.report(ok.state, 0, { my: 90, seen: {} })).toBe(true)
})

test('not over until every seat reported', () => {
  const s = fresh(3)
  const a = logic.report(s, 0, agreed([1, 2, 3])[0])
  if ('error' in a) throw new Error()
  expect(logic.result(a.state)).toEqual({ over: false })
})

test('3 players agree: ticks per seat', () => {
  expect(logic.result(all(agreed([900, 700, 800])))).toEqual({ over: true, ticks: [900, 700, 800] })
})

test('a DNF seat is null', () => {
  expect(logic.result(all(agreed([900, null, 800])))).toEqual({ over: true, ticks: [900, null, 800] })
})

test('two reports disagree about one seat → void', () => {
  const r = agreed([900, 700, 800])
  r[2].seen['0'] = 950
  expect(logic.result(all(r))).toEqual({ over: true, void: true })
})

test('unknown (null or missing) seen entries skip the check', () => {
  const r = agreed([900, 700, 800])
  r[2].seen['0'] = null
  delete r[1].seen['2']
  expect(logic.result(all(r))).toEqual({ over: true, ticks: [900, 700, 800] })
})

test('nobody heard anybody → void; abort → void; all DNF → void', () => {
  const r = agreed([900, 700]).map((x) => ({ ...x, met: false }))
  expect(logic.result(all(r))).toEqual({ over: true, void: true })
  const ab = agreed([900, 700, 800])
  ab[1].abort = true
  expect(logic.result(all(ab))).toEqual({ over: true, void: true })
  expect(logic.result(all(agreed([null, null, null])))).toEqual({ over: true, void: true })
})

test('fixed car: someone seen in another car → void; matching cars are fine', () => {
  const opts = { course: 'coast', car: 'm5' }
  const r = agreed([900, 700]).map((x) => ({ ...x, cars: { 0: 'm5', 1: 'm5' } }))
  expect(logic.result(all(r, opts))).toEqual({ over: true, ticks: [900, 700] })
  r[0].cars = { 0: 'm5', 1: 'aventus' }
  expect(logic.result(all(r, opts))).toEqual({ over: true, void: true })
  // 자유면 차를 보지 않는다
  expect(logic.result(all(r, { course: 'coast', car: 'free' }))).toEqual({ over: true, ticks: [900, 700] })
})

test('reportTimeout is a DNF that saw nobody', () => {
  expect(logic.reportTimeout(fresh(3), 1)).toEqual({ my: null, seen: {} })
})

test('view exposes course, car, mode, seed and seat count only', () => {
  expect(logic.view(fresh(2, { course: 'touge', car: 'p993' }))).toEqual({ course: 'touge', car: 'p993', mode: 'speed', seed: 0, seats: 2, cars: ['p993', 'p993'] })
})

test('init: picked cars per seat on a free room, fixed room ignores picks, bad picks are unknown', () => {
  expect(logic.init(() => 0, { course: 'coast', car: 'free' }, 3, ['m5', 'aventus', 'tank']).cars).toEqual(['m5', 'aventus', 'free'])
  expect(logic.init(() => 0, { course: 'coast', car: 'rmx' }, 2, ['m5', 'aventus']).cars).toEqual(['rmx', 'rmx'])
  expect(logic.init(() => 0, { course: 'coast', car: 'free' }, 2).cars).toEqual(['free', 'free'])
})

test('picked cars: a seat seen in a different car → void; unknown seats are not checked', () => {
  const st = (picks: string[]) => logic.init(() => 0, { course: 'coast', car: 'free' }, 2, picks)
  const run = (s0: RacerState, reports: RacerReport[]) => reports.reduce((s, r, seat) => {
    const o = logic.report(s, seat, r)
    if ('error' in o) throw new Error(o.error)
    return o.state
  }, s0)
  const r = agreed([900, 700]).map((x) => ({ ...x, cars: { 0: 'm5', 1: 'aventus' } }))
  expect(logic.result(run(st(['m5', 'aventus']), r))).toEqual({ over: true, ticks: [900, 700] })
  expect(logic.result(run(st(['m5', 'rmx']), r))).toEqual({ over: true, void: true })
  expect(logic.result(run(st(['m5', 'tank']), r))).toEqual({ over: true, ticks: [900, 700] })
})

test('view of an old state without cars falls back to the room car', () => {
  const old = { course: 'coast', car: 'm5', mode: 'speed' as const, seed: 0, reports: [null, null] }
  expect(logic.view(old).cars).toEqual(['m5', 'm5'])
})
