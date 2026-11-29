import { beforeAll, expect, test } from 'vitest'
import { NET_HZ, RACE_SECONDS, TICK_HZ, type CarId } from './constants.ts'
import { flatCourse } from './course/testCourses.ts'
import type { RacerReport } from './logic.ts'
import { createMatch, disposeMatch, matchView, setMatchCar, stepMatch, type LinkLike, type MatchSession } from './match.ts'
import { decode, encode } from './net/codec.ts'
import { NO_CONTROLS, type Controls } from './physics/controls.ts'
import { loadRapier, type Rapier } from './physics/rapier.ts'
import { COUNTDOWN_TICKS, snapshot } from './race.ts'

let R: Rapier
beforeAll(async () => { R = await loadRapier() })

const GAS: Controls = { ...NO_CONTROLS, throttle: 1 }
const START = 100_000
const COUNTDOWN_MS = (COUNTDOWN_TICKS / TICK_HZ) * 1000

/** 서로 이어진 가짜 연결 둘. sent에 보낸 패킷 종류를 남긴다 */
function links(): [LinkLike & { sent: string[] }, LinkLike & { sent: string[] }] {
  const cbs: ((d: ArrayBuffer) => void)[][] = [[], []]
  const mk = (me: 0 | 1) => ({
    sent: [] as string[],
    send(d: ArrayBuffer) {
      this.sent.push(decode(d)?.kind ?? 'bad')
      for (const cb of cbs[1 - me]) cb(d)
    },
    onMessage(cb: (d: ArrayBuffer) => void) { cbs[me].push(cb); return () => {} },
  })
  return [mk(0), mk(1)]
}

function duo(o: { course?: ReturnType<typeof flatCourse>; versions?: [number, number]; cars?: [CarId, CarId] } = {}) {
  const [la, lb] = links()
  const reports: [RacerReport[], RacerReport[]] = [[], []]
  const course = o.course ?? flatCourse()
  const a = createMatch(R, { mySeat: 0, startAt: START, link: la, report: (r) => reports[0].push(r), course, version: o.versions?.[0], car: o.cars?.[0] ?? 'bx300' })
  const b = createMatch(R, { mySeat: 1, startAt: START, link: lb, report: (r) => reports[1].push(r), course, version: o.versions?.[1], car: o.cars?.[1] ?? 'bx300' })
  return { a, b, la, lb, reports }
}

/** 두 세션을 같은 서버 시각으로 dt마다 진행 */
function run(s: MatchSession[], from: number, to: number, controls: Controls[] = [], dt = 1000 / 60) {
  for (let t = from; t <= to; t += dt) s.forEach((x, i) => stepMatch(x, t, controls[i] ?? NO_CONTROLS))
}

test('countdown until startAt, then both cars run from the same tick', () => {
  const { a, b } = duo()
  stepMatch(a, START - COUNTDOWN_MS - 2000, NO_CONTROLS)
  expect(matchView(a).phase).toBe('waiting')
  expect(a.race.elapsed).toBe(0)
  stepMatch(a, START - 2000, NO_CONTROLS)
  expect(matchView(a).phase).toBe('countdown')
  expect(snapshot(a.race).countdown).toBe(2)
  run([a, b], START - 2000, START + 400, [GAS, GAS])
  for (const x of [a, b]) stepMatch(x, START + 500, GAS)
  expect(matchView(a).phase).toBe('racing')
  expect(snapshot(a.race).tick).toBe(30)
  expect(snapshot(b.race).tick).toBe(30)
  // 출발 칸은 좌석마다 옆으로 비켜 선다
  expect(Math.abs(snapshot(a.race).car.pos.x - snapshot(b.race).car.pos.x)).toBeGreaterThan(4)
  disposeMatch(a)
  disposeMatch(b)
})

test('a 30 s gap catches up to the server clock in one step', () => {
  const { a, b } = duo()
  stepMatch(a, START, NO_CONTROLS)
  stepMatch(a, START + 30_000, NO_CONTROLS)
  expect(snapshot(a.race).tick).toBe(30 * TICK_HZ)
  disposeMatch(a)
  disposeMatch(b)
})

test('each side receives the other at NET_HZ (every tick) and places the opponent', () => {
  expect(NET_HZ).toBe(TICK_HZ)
  const { a, b, la } = duo()
  run([a, b], START - 100, START + 2000, [GAS, GAS])
  const sent = la.sent.length
  run([a, b], START + 2000 + 1000 / 60, START + 3000, [GAS, GAS])
  const states = la.sent.slice(sent).filter((k) => k === 'state').length
  expect(states).toBeGreaterThanOrEqual(NET_HZ - 3)
  expect(states).toBeLessThanOrEqual(NET_HZ + 1)
  const v = matchView(a)
  expect(v.opponent).not.toBeNull()
  expect(v.opponent!.fresh).toBe(true)
  const bz = snapshot(b.race).car.pos.z
  expect(Math.abs(v.opponent!.pose.pos.z - bz)).toBeLessThan(3)
  // 진행 막대에 쓸 상대 진행도(0..1)
  expect(v.oppProgress).not.toBeNull()
  expect(v.oppProgress!).toBeGreaterThan(0)
  expect(Math.abs(v.oppProgress! - snapshot(b.race).progress)).toBeLessThan(0.02)
  disposeMatch(a)
  disposeMatch(b)
})

test('reports the moment it finishes; the later finisher carries the earlier time (최종 리뷰 C2)', () => {
  const { a, b, reports } = duo({ course: flatCourse(300) })
  run([a, b], START - 100, START + 25_000, [GAS, { ...GAS, throttle: 0.6 }], 50)
  const fa = snapshot(a.race).finishTicks!
  const fb = snapshot(b.race).finishTicks!
  expect(fa).not.toBeNull()
  expect(fb).toBeGreaterThan(fa)
  // 먼저 들어온 쪽은 기다리지 않고 바로 보고한다(나가도 기록이 남게)
  expect(reports[0]).toEqual([{ my: fa, seen: { 1: null }, met: true }])
  expect(reports[1]).toEqual([{ my: fb, seen: { 0: fa }, met: true }])
  expect(matchView(a).phase).toBe('done')
  expect(matchView(b).oppProgress).toBe(1)
  disposeMatch(a)
  disposeMatch(b)
})

test('opponent never finishing → reports once at the finish with opp null', () => {
  const { a, b, reports } = duo({ course: flatCourse(300) })
  run([a, b], START - 100, START + 20_000, [GAS, NO_CONTROLS], 50)
  const fa = snapshot(a.race).finishTicks!
  expect(fa).not.toBeNull()
  expect(reports[0]).toEqual([{ my: fa, seen: { 1: null }, met: true }])
  stepMatch(a, START + 60_000, NO_CONTROLS)
  expect(reports[0]).toHaveLength(1)
  disposeMatch(a)
  disposeMatch(b)
})

test('opening long after the race ended is a DNF without simulating the whole race', () => {
  const [l] = links()
  const reports: RacerReport[] = []
  const s = createMatch(R, { mySeat: 0, startAt: START, link: l, report: (r) => reports.push(r), course: flatCourse(), car: 'bx300' })
  const t0 = performance.now()
  stepMatch(s, START + (RACE_SECONDS + 40) * 1000, NO_CONTROLS)
  expect(performance.now() - t0).toBeLessThan(500)
  expect(matchView(s).phase).toBe('done')
  expect(matchView(s).myFinish).toBeNull()
  expect(l.sent).toContain('finish')
  // 상대 소식을 한 번도 못 들었다(met 없음)
  expect(reports).toEqual([{ my: null, seen: { 1: null } }])
  disposeMatch(s)
})

test('version mismatch in hello stops both sides before the start and reports abort (최종 리뷰 I2)', () => {
  const { a, b, reports } = duo({ versions: [2, 1] })
  run([a, b], START - COUNTDOWN_MS - 1000, START + 1000, [GAS, GAS], 50)
  expect(matchView(b).phase).toBe('version_mismatch')
  expect(matchView(a).phase).toBe('version_mismatch')
  // 새로고침할 쪽은 옛 버전
  expect(matchView(b).stale).toBe(true)
  expect(matchView(a).stale).toBe(false)
  expect(b.race.elapsed).toBe(0)
  expect(a.race.elapsed).toBe(0)
  for (const r of reports) expect(r).toEqual([{ my: null, seen: {}, met: true, abort: true }])
  disposeMatch(a)
  disposeMatch(b)
})

test('drawn opponent glides to a corrected position instead of jumping; big jumps (respawn) snap', () => {
  const [la, lb] = links()
  const a = createMatch(R, { mySeat: 0, startAt: START, link: la, report: () => {}, course: flatCourse(), car: 'bx300' })
  let seq = 0
  const at = (z: number) => encode({ kind: 'state', tick: ++seq, pos: { x: 20, y: 1, z }, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 0 }, yawRate: 0, nitro: false })
  let t = START + 1000
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { t += 1000 / 60; stepMatch(a, t, NO_CONTROLS) } }
  stepMatch(a, t, NO_CONTROLS)
  lb.send(at(100))
  tick()
  expect(matchView(a).opponent!.pose.pos.z).toBeCloseTo(100, 3)
  lb.send(at(101)) // 1m 보정
  tick()
  expect(matchView(a).opponent!.pose.pos.z).toBeLessThan(100.4)
  tick(40)
  expect(matchView(a).opponent!.pose.pos.z).toBeCloseTo(101, 1)
  // 충돌용 실제 위치는 보정 즉시 새 값
  expect(a.opp.pos!.z).toBeCloseTo(101, 3)
  lb.send(at(300)) // 복귀 같은 큰 순간이동
  tick()
  expect(matchView(a).opponent!.pose.pos.z).toBeCloseTo(300, 3)
  disposeMatch(a)
})

test('the opponent car arrives in hello, also for someone who joins after the start', () => {
  const { a, b } = duo({ cars: ['charger', 'aristocrat'] })
  expect(matchView(a).oppCar).toBeNull()
  run([a, b], START - 2000, START - 1000, [], 50)
  expect(matchView(a).oppCar).toBe('aristocrat')
  expect(matchView(b).oppCar).toBe('charger')
  // 출발 뒤 새로 연 화면(c)도 몇 초 안에 상대 차를 받는다
  const [lc, ld] = links()
  const c = createMatch(R, { mySeat: 0, startAt: START, link: lc, report: () => {}, course: flatCourse(), car: 'rmx' })
  const d = createMatch(R, { mySeat: 1, startAt: START, link: ld, report: () => {}, course: flatCourse(), car: 'p993' })
  stepMatch(d, START + 30_000, NO_CONTROLS) // d는 이미 달리는 중
  run([c, d], START + 30_000, START + 33_000, [], 100)
  expect(matchView(c).oppCar).toBe('p993')
  for (const x of [a, b, c, d]) disposeMatch(x)
})

test('opponent wheel hints: forward speed and a left steer for a left (positive yaw) turn', () => {
  const [la, lb] = links()
  const a = createMatch(R, { mySeat: 0, startAt: START, link: la, report: () => {}, course: flatCourse(), car: 'bx300' })
  stepMatch(a, START + 1000, NO_CONTROLS)
  lb.send(encode({ kind: 'state', tick: 1, pos: { x: 20, y: 1, z: 100 }, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 30 }, yawRate: 0.8, nitro: false }))
  stepMatch(a, START + 1000 + 1000 / 60, NO_CONTROLS)
  const o = matchView(a).opponent!
  expect(o.speed).toBeGreaterThan(25)
  expect(o.steer).toBeGreaterThan(0.02)
  expect(o.steer).toBeLessThanOrEqual(0.5)
  disposeMatch(a)
})

test('my car sets my physics; I can change it only before the start and the opponent learns the new one', () => {
  const { a, b } = duo({ cars: ['rmx', 'bx300'] })
  expect(a.race.car.spec.id).toBe('rmx')
  expect(setMatchCar(a, 'charger')).toBe(true)
  expect(a.race.car.spec.id).toBe('charger')
  run([a, b], START - 2600, START - 1900)
  expect(matchView(b).oppCar).toBe('charger')
  // 출발 뒤에는 바꿀 수 없다
  run([a, b], START - 1900, START + 500)
  expect(setMatchCar(a, 'p993')).toBe(false)
  expect(a.race.car.spec.id).toBe('charger')
})

test('the opponent nitro flag reaches the view (for exhaust flames)', () => {
  const { a, b } = duo()
  run([a, b], START - 100, START + 500, [GAS, GAS])
  expect(matchView(a).opponent?.nitro).toBe(false)
  b.race.nitro = { gauge: 1, burning: false, idle: 10 }
  run([a, b], START + 500 + 1000 / 60, START + 800, [GAS, { ...GAS, nitro: true }])
  expect(matchView(a).opponent?.nitro).toBe(true)
})

test('the drawn opponent follows smoothly every tick (no sawtooth from the glide correction)', () => {
  const { a, b } = duo()
  run([a, b], START - 100, START + 1500, [GAS, GAS])
  let worst = 0
  for (let t = START + 1500; t < START + 3000; t += 1000 / 60) {
    stepMatch(a, t, GAS)
    stepMatch(b, t, GAS)
    const v = matchView(a)
    worst = Math.max(worst, Math.abs(snapshot(b.race).car.pos.z - v.opponent!.pose.pos.z))
  }
  // 한 틱 늦게 받는 만큼(최고속 0.9m/틱)만 뒤처진다
  expect(worst).toBeLessThan(1.5)
})
