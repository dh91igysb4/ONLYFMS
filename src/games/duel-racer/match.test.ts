import { beforeAll, expect, test } from 'vitest'
import { CARS, NET_HZ, RACE_SECONDS, TICK_HZ, type CarId } from './constants.ts'
import { arcLength } from './course/index.ts'
import { CAT_TOP } from './items/constants.ts'
import { flatCourse } from './course/testCourses.ts'
import type { RacerReport } from './logic.ts'
import { createMatch, disposeMatch, matchView, setMatchCar, setMatchPaint, stepMatch, type LinkLike, type MatchSession, type MatchView } from './match.ts'
import { decode, encode } from './net/codec.ts'
import { NO_CONTROLS, type Controls } from './physics/controls.ts'
import { loadRapier, type Rapier } from './physics/rapier.ts'
import { COUNTDOWN_TICKS, snapshot } from './race.ts'
import { NITRO_START } from './nitro.ts'

let R: Rapier
beforeAll(async () => { R = await loadRapier() })

const GAS: Controls = { ...NO_CONTROLS, throttle: 1 }
const START = 100_000
const COUNTDOWN_MS = (COUNTDOWN_TICKS / TICK_HZ) * 1000

type TestLink = LinkLike & { sent: string[] }
/** 서로 이어진 가짜 연결 n개(모두에게 보낸다). sent에 보낸 패킷 종류를 남긴다 */
function links(n = 2): TestLink[] {
  const cbs: ((d: ArrayBuffer, from: number) => void)[][] = Array.from({ length: n }, () => [])
  const mk = (me: number): TestLink => ({
    sent: [] as string[],
    send(d: ArrayBuffer) {
      this.sent.push(decode(d)?.kind ?? 'bad')
      for (let k = 0; k < n; k++) if (k !== me) for (const cb of cbs[k]) cb(d, me)
    },
    onMessage(cb: (d: ArrayBuffer, from: number) => void) { cbs[me].push(cb); return () => {} },
  })
  return Array.from({ length: n }, (_, i) => mk(i))
}
/** 첫 상대(좌석 순서) 그림 */
const opp = (v: MatchView) => v.opponents[0]?.view ?? null

function duo(o: { course?: ReturnType<typeof flatCourse>; versions?: [number, number]; cars?: [CarId, CarId] } = {}) {
  const [la, lb] = links()
  const reports: [RacerReport[], RacerReport[]] = [[], []]
  const course = o.course ?? flatCourse()
  const a = createMatch(R, { mySeat: 0, seats: 2, startAt: START, link: la, report: (r) => reports[0].push(r), course, version: o.versions?.[0], car: o.cars?.[0] ?? 'bx300' })
  const b = createMatch(R, { mySeat: 1, seats: 2, startAt: START, link: lb, report: (r) => reports[1].push(r), course, version: o.versions?.[1], car: o.cars?.[1] ?? 'bx300' })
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
  expect(opp(v)).not.toBeNull()
  expect(opp(v)!.fresh).toBe(true)
  const bz = snapshot(b.race).car.pos.z
  expect(Math.abs(opp(v)!.pose.pos.z - bz)).toBeLessThan(3)
  // 진행 막대에 쓸 상대 진행도(0..1)
  const op = v.opponents[0].progress
  expect(op).not.toBeNull()
  expect(op!).toBeGreaterThan(0)
  expect(Math.abs(op! - snapshot(b.race).progress)).toBeLessThan(0.02)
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
  expect(reports[0]).toEqual([{ my: fa, seen: { 1: null }, cars: { 0: 'bx300', 1: 'bx300' }, met: true }])
  expect(reports[1]).toEqual([{ my: fb, seen: { 0: fa }, cars: { 0: 'bx300', 1: 'bx300' }, met: true }])
  expect(matchView(a).phase).toBe('done')
  expect(matchView(b).opponents[0].progress).toBe(1)
  disposeMatch(a)
  disposeMatch(b)
})

test('opponent never finishing → reports once at the finish with opp null', () => {
  const { a, b, reports } = duo({ course: flatCourse(300) })
  run([a, b], START - 100, START + 20_000, [GAS, NO_CONTROLS], 50)
  const fa = snapshot(a.race).finishTicks!
  expect(fa).not.toBeNull()
  expect(reports[0]).toEqual([{ my: fa, seen: { 1: null }, cars: { 0: 'bx300', 1: 'bx300' }, met: true }])
  stepMatch(a, START + 60_000, NO_CONTROLS)
  expect(reports[0]).toHaveLength(1)
  disposeMatch(a)
  disposeMatch(b)
})

test('opening long after the race ended is a DNF without simulating the whole race', () => {
  const [l] = links()
  const reports: RacerReport[] = []
  const s = createMatch(R, { mySeat: 0, seats: 2, startAt: START, link: l, report: (r) => reports.push(r), course: flatCourse(), car: 'bx300' })
  const t0 = performance.now()
  stepMatch(s, START + (RACE_SECONDS + 40) * 1000, NO_CONTROLS)
  expect(performance.now() - t0).toBeLessThan(500)
  expect(matchView(s).phase).toBe('done')
  expect(matchView(s).myFinish).toBeNull()
  expect(l.sent).toContain('finish')
  // 상대 소식을 한 번도 못 들었다(met 없음)
  expect(reports).toEqual([{ my: null, seen: { 1: null }, cars: { 0: 'bx300' } }])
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
  const a = createMatch(R, { mySeat: 0, seats: 2, startAt: START, link: la, report: () => {}, course: flatCourse(), car: 'bx300' })
  let seq = 0
  const at = (z: number) => encode({ kind: 'state', tick: ++seq, pos: { x: 20, y: 1, z }, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 0 }, yawRate: 0, nitro: false })
  let t = START + 1000
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { t += 1000 / 60; stepMatch(a, t, NO_CONTROLS) } }
  stepMatch(a, t, NO_CONTROLS)
  lb.send(at(100))
  tick()
  expect(opp(matchView(a))!.pose.pos.z).toBeCloseTo(100, 3)
  lb.send(at(101)) // 1m 보정
  tick()
  expect(opp(matchView(a))!.pose.pos.z).toBeLessThan(100.4)
  tick(40)
  expect(opp(matchView(a))!.pose.pos.z).toBeCloseTo(101, 1)
  // 충돌용 실제 위치는 보정 즉시 새 값
  expect(a.peers.get(1)!.opp.pos!.z).toBeCloseTo(101, 3)
  lb.send(at(300)) // 복귀 같은 큰 순간이동
  tick()
  expect(opp(matchView(a))!.pose.pos.z).toBeCloseTo(300, 3)
  disposeMatch(a)
})

test('the opponent car arrives in hello, also for someone who joins after the start', () => {
  const { a, b } = duo({ cars: ['charger', 'aristocrat'] })
  expect(matchView(a).opponents[0].car).toBeNull()
  run([a, b], START - 2000, START - 1000, [], 50)
  expect(matchView(a).opponents[0].car).toBe('aristocrat')
  expect(matchView(b).opponents[0].car).toBe('charger')
  // 출발 뒤 새로 연 화면(c)도 몇 초 안에 상대 차를 받는다
  const [lc, ld] = links()
  const c = createMatch(R, { mySeat: 0, seats: 2, startAt: START, link: lc, report: () => {}, course: flatCourse(), car: 'rmx' })
  const d = createMatch(R, { mySeat: 1, seats: 2, startAt: START, link: ld, report: () => {}, course: flatCourse(), car: 'p993' })
  stepMatch(d, START + 30_000, NO_CONTROLS) // d는 이미 달리는 중
  run([c, d], START + 30_000, START + 33_000, [], 100)
  expect(matchView(c).opponents[0].car).toBe('p993')
  for (const x of [a, b, c, d]) disposeMatch(x)
})

test('opponent wheel hints: forward speed and a left steer for a left (positive yaw) turn', () => {
  const [la, lb] = links()
  const a = createMatch(R, { mySeat: 0, seats: 2, startAt: START, link: la, report: () => {}, course: flatCourse(), car: 'bx300' })
  stepMatch(a, START + 1000, NO_CONTROLS)
  lb.send(encode({ kind: 'state', tick: 1, pos: { x: 20, y: 1, z: 100 }, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 30 }, yawRate: 0.8, nitro: false }))
  stepMatch(a, START + 1000 + 1000 / 60, NO_CONTROLS)
  const o = opp(matchView(a))!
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
  expect(matchView(b).opponents[0].car).toBe('charger')
  // 출발 뒤에는 바꿀 수 없다
  run([a, b], START - 1900, START + 500)
  expect(setMatchCar(a, 'p993')).toBe(false)
  expect(a.race.car.spec.id).toBe('charger')
})

test('the opponent nitro flag reaches the view (for exhaust flames)', () => {
  const { a, b } = duo()
  run([a, b], START - 100, START + 500, [GAS, GAS])
  expect(opp(matchView(a))?.nitro).toBe(false)
  b.race.nitro = { gauge: 1, burning: false, idle: 10 }
  run([a, b], START + 500 + 1000 / 60, START + 800, [GAS, { ...GAS, nitro: true }])
  expect(opp(matchView(a))?.nitro).toBe(true)
})

test('the drawn opponent follows smoothly every tick (no sawtooth from the glide correction)', () => {
  const { a, b } = duo()
  run([a, b], START - 100, START + 1500, [GAS, GAS])
  let worst = 0
  for (let t = START + 1500; t < START + 3000; t += 1000 / 60) {
    stepMatch(a, t, GAS)
    stepMatch(b, t, GAS)
    const v = matchView(a)
    worst = Math.max(worst, Math.abs(snapshot(b.race).car.pos.z - opp(v)!.pose.pos.z))
  }
  // 한 틱 늦게 받는 만큼(최고속 0.9m/틱)만 뒤처진다
  expect(worst).toBeLessThan(1.5)
})

test('3 players: every report sees the others, rank among 3, a seat each on the grid', () => {
  const ls = links(3)
  const reports: RacerReport[][] = [[], [], []]
  const course = flatCourse(300)
  const ms = [0, 1, 2].map((i) => createMatch(R, { mySeat: i, seats: 3, startAt: START, link: ls[i], report: (r) => reports[i].push(r), course, car: 'bx300' }))
  // 출발 칸이 셋 다 다르다
  const ps = ms.map((m) => snapshot(m.race).car.pos)
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z)).toBeGreaterThan(4)
  // 화면은 매 프레임 matchView를 부른다(상대 진행도 단서가 조금씩 따라간다)
  for (let t = START - 100; t <= START + 6000; t += 50) ms.forEach((m, i) => { stepMatch(m, t, [GAS, { ...GAS, throttle: 0.8 }, { ...GAS, throttle: 0.6 }][i]); matchView(m) })
  const v0 = matchView(ms[0])
  expect(v0.field).toBe(3)
  expect(v0.opponents.map((o) => o.seat)).toEqual([1, 2])
  expect(v0.rank).toBe(1)
  expect(matchView(ms[2]).rank).toBe(3)
  run(ms, START + 6000, START + 40_000, [GAS, { ...GAS, throttle: 0.8 }, { ...GAS, throttle: 0.6 }], 50)
  const f = ms.map((m) => snapshot(m.race).finishTicks!)
  expect(f.every((x) => x !== null)).toBe(true)
  // 마지막에 들어온 사람은 앞선 둘의 기록을 안다
  expect(reports[2][0].seen).toEqual({ 0: f[0], 1: f[1] })
  expect(reports[2][0].my).toBe(f[2])
  expect(matchView(ms[1]).rank).toBe(2)
  for (const m of ms) disposeMatch(m)
})

test('catch-up boost: whoever is far behind the leader gets a boost in proportion; the leader gets none', () => {
  const ls = links(2)
  const course = flatCourse(3000)
  const a = createMatch(R, { mySeat: 0, seats: 2, startAt: START, link: ls[0], report: () => {}, course, car: 'bx300' })
  const b = createMatch(R, { mySeat: 1, seats: 2, startAt: START, link: ls[1], report: () => {}, course, car: 'bx300' })
  // a만 달리고 b는 6초 서 있다가 출발한다(화면은 매 프레임 matchView를 부른다)
  for (let t = START - 100; t <= START + 6000; t += 50) { stepMatch(a, t, GAS); stepMatch(b, t, NO_CONTROLS); matchView(a); matchView(b) }
  for (let t = START + 6050; t <= START + 9000; t += 50) { stepMatch(a, t, GAS); stepMatch(b, t, GAS); matchView(a); matchView(b) }
  expect(matchView(a).draft).toBe(0)
  expect(matchView(b).draft).toBeGreaterThan(0.5)
  disposeMatch(a)
  disposeMatch(b)
})

test('car colours travel in hello and can change before the start', () => {
  const ls = links(2)
  const a = createMatch(R, { mySeat: 0, seats: 2, startAt: START, link: ls[0], report: () => {}, course: flatCourse(), car: 'bx300', paint: 'blue' })
  const b = createMatch(R, { mySeat: 1, seats: 2, startAt: START, link: ls[1], report: () => {}, course: flatCourse(), car: 'm5' })
  run([a, b], START - 3000, START - 2400, [], 50)
  expect(matchView(b).opponents[0].paint).toBe('blue')
  expect(setMatchPaint(a, 'yellow')).toBe(true)
  run([a, b], START - 2400, START - 1800, [], 50)
  expect(matchView(b).opponents[0].paint).toBe('yellow')
  expect(matchView(a).opponents[0].paint).toBe('stock')
  disposeMatch(a)
  disposeMatch(b)
})

// 아이템전(아이템전 설계 §3·§5)
function itemDuo() {
  const [la, lb] = links()
  const course = flatCourse()
  const base = { seats: 2, startAt: START, course, car: 'bx300' as CarId, mode: 'item' as const, seed: 7 }
  const a = createMatch(R, { ...base, mySeat: 0, link: la, report: () => {} })
  const b = createMatch(R, { ...base, mySeat: 1, link: lb, report: () => {} })
  return { a, b, la, lb }
}
const NITRO: Controls = { ...GAS, nitro: true }

test('item mode: no nitro; speed mode keeps it', () => {
  const { a, b } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 3000, [NITRO, GAS])
  expect(a.race.nitro.burning).toBe(false)
  expect(snapshot(a.race).nitro).toEqual(NITRO_START)
  expect(snapshot(b.race).nitro).toEqual(NITRO_START)
  expect(matchView(a).items).not.toBeNull()
  const sp = duo()
  expect(sp.a.items).toBeNull()
  expect(matchView(sp.a).items).toBeNull()
})

test('item mode: a banana I drop shows up on the other screen with the same id', () => {
  const { a, b } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 1000, [GAS, GAS])
  a.items!.slots = [{ item: 'banana', uses: 1, gauge: 4 }]
  // 짧게 눌렀다 떼면 뒤에 놓는다
  run([a, b], START + 1001, START + 1050, [NITRO, GAS])
  run([a, b], START + 1051, START + 1100, [GAS, GAS])
  const [id] = [...a.items!.objects.keys()]
  expect(id >>> 16).toBe(0)
  expect([...b.items!.objects.keys()]).toEqual([id])
})

test('item mode: stepping on a banana stuns me, tells the other screen, and my flags carry the stun', () => {
  const { a, b, la, lb } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 1000, [NITRO, NO_CONTROLS])
  const at = snapshot(b.race).car.pos
  la.send(encode({ kind: 'spawn', id: 0x5, item: 'banana', tick: a.race.elapsed, pos: at, yaw: 0, target: null }), true)
  expect(b.items!.objects.has(5)).toBe(true)
  run([a, b], START + 1001, START + 1300, [NO_CONTROLS, NO_CONTROLS])
  expect(b.items!.status.stun).toBeGreaterThan(0)
  expect(b.items!.objects.has(5)).toBe(false)
  expect(lb.sent).toContain('hit')
  expect(matchView(a).opponents[0].view?.stun).toBe(true)
})

test('item mode: a stunned car stops and ignores the gas', () => {
  const { a, b } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 2500, [GAS, GAS])
  expect(snapshot(a.race).car.speed).toBeGreaterThan(10)
  a.items!.status.stun = 1.2
  run([a, b], START + 2501, START + 3000, [GAS, GAS])
  expect(Math.abs(snapshot(a.race).car.speed)).toBeLessThan(2)
})

test('ping/pong measures the round trip to each peer and feeds the ghost lead', () => {
  const { a, b } = duo()
  run([a, b], START - COUNTDOWN_MS, START + 3000, [GAS, GAS])
  const rtt = a.peers.get(1)!.opp.rttMs
  expect(rtt).not.toBeNull()
  // 가짜 연결은 바로 닿으므로 왕복은 한 화면 진행 간격 남짓
  expect(rtt!).toBeLessThan(50)
  expect(b.peers.get(0)!.opp.rttMs).not.toBeNull()
})

test('item mode: robot cat drives itself even with no input; a gull from the other screen blinds only me', () => {
  const { a, b } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 500, [NO_CONTROLS, NO_CONTROLS])
  a.items!.slots = [{ item: 'cat', uses: 1, gauge: 4 }]
  run([a, b], START + 501, START + 2500, [{ ...NO_CONTROLS, nitro: true }, NO_CONTROLS])
  expect(snapshot(a.race).car.speed).toBeGreaterThan(10)
  expect(Math.abs(snapshot(b.race).car.speed)).toBeLessThan(1)
  expect(matchView(b).opponents[0].view?.cat).toBe(true)
  b.items!.slots = [{ item: 'gull', uses: 1, gauge: 4 }]
  run([a, b], START + 2501, START + 2600, [NO_CONTROLS, { ...NO_CONTROLS, nitro: true }])
  expect(matchView(a).items!.blind).toBeGreaterThan(0)
  expect(matchView(b).items!.blind).toBe(0)
})

const yawOf = (m: ReturnType<typeof itemDuo>['a']) => {
  const q = snapshot(m.race).car.quat
  return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
}

test('item mode: remote inverts my steering', () => {
  const { a, b } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 2000, [GAS, GAS])
  a.items!.status.invert = 4
  const yaw0 = yawOf(a)
  run([a, b], START + 2001, START + 2600, [{ ...GAS, steer: 1 }, GAS])
  const left = yawOf(a) - yaw0
  const c = itemDuo()
  run([c.a, c.b], START - COUNTDOWN_MS, START + 2000, [GAS, GAS])
  const y1 = yawOf(c.a)
  run([c.a, c.b], START + 2001, START + 2600, [{ ...GAS, steer: 1 }, GAS])
  const right = yawOf(c.a) - y1
  expect(Math.abs(right)).toBeGreaterThan(0.05)
  expect(Math.sign(left)).toBe(-Math.sign(right))
})

test('item mode: X uses the second slot through the match; a booster kicks the car forward at once', () => {
  const { a, b } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 1500, [GAS, GAS])
  a.items!.slots = [{ item: 'gear', uses: 1, gauge: 4 }, { item: 'blue', uses: 1, gauge: 4 }]
  const v0 = snapshot(a.race).car.speed
  run([a, b], START + 1501, START + 1520, [{ ...GAS, item2: true }, GAS])
  expect(a.items!.slots.map((x) => x.item)).toEqual(['gear'])
  expect(snapshot(a.race).car.speed - v0).toBeGreaterThan(5)
})

test('item mode: robot cat rides the course at full speed through hairpins without leaving the road (2026-12-03)', () => {
  const [la, lb] = links()
  const base = { seats: 2, startAt: START, course: 'touge', car: 'bx300' as CarId, mode: 'item' as const, seed: 7 }
  const a = createMatch(R, { ...base, mySeat: 0, link: la, report: () => {} })
  const b = createMatch(R, { ...base, mySeat: 1, link: lb, report: () => {} })
  run([a, b], START - COUNTDOWN_MS, START + 500, [NO_CONTROLS, NO_CONTROLS])
  const arc = arcLength(a.race.course)
  const d0 = arc[a.race.progressIndex]
  a.items!.slots = [{ item: 'cat', uses: 1, gauge: 4 }]
  run([a, b], START + 501, START + 4500, [{ ...NO_CONTROLS, item1: true }, NO_CONTROLS])
  const top = CARS.bx300.top * CAT_TOP
  const gone = arc[a.race.progressIndex] - d0
  expect(gone).toBeGreaterThan(top * 3.5)
  // 중심선에서 벗어나지 않았다
  const c = a.race.course
  const p = snapshot(a.race).car.pos
  const q = c.centerline[a.race.progressIndex]
  expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(c.width[a.race.progressIndex] / 2)
  expect(a.race.resetRequested).toBe(false)
})

test('item mode has the catch-up boost too (2026-12-03): the car behind the leader gets it, the leader does not', () => {
  const { a, b } = itemDuo()
  run([a, b], START - COUNTDOWN_MS, START + 6000, [GAS, NO_CONTROLS])
  expect(b.race.car.draft).toBeGreaterThan(0)
  expect(a.race.car.draft).toBe(0)
})
