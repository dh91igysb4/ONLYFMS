import { describe, expect, test } from 'vitest'
import { apply, initMatch, PICK_MS, type MatchState } from './match.ts'
import { ALIVE_MS, GRACE_MS, Session, type Msg, type Net } from './session.ts'

/** 가짜 메시: 보낸 메시지는 flush 때 모두에게 간다. cut: 끊긴 좌석(보내지도 받지도 못함) */
function hub(n: number) {
  const queue: { m: Msg; from: number }[] = []
  const subs: ((m: Msg, from: number) => void)[][] = Array.from({ length: n }, () => [])
  const cut = new Set<number>()
  const nets: Net[] = Array.from({ length: n }, (_, me) => ({
    send(m) { if (!cut.has(me)) queue.push({ m: JSON.parse(JSON.stringify(m)), from: me }) },
    onMessage(cb) { subs[me].push(cb); return () => {} },
  }))
  const flush = () => {
    while (queue.length) {
      const { m, from } = queue.shift()!
      for (let s = 0; s < n; s++) if (s !== from && !cut.has(s)) for (const cb of subs[s]) cb(m, from)
    }
  }
  return { nets, flush, cut }
}

function table(n: number, o: { versions?: number[]; state?: (at: number) => MatchState } = {}) {
  let now = 1_000_000
  const clock = () => now
  const h = hub(n)
  const st = o.state ? o.state(now) : initMatch({ seats: n, map: 'quarry', goal: 50, seed: 42, at: now })
  const ss = h.nets.map((net, i) => new Session({ state: st, mySeat: i, now: clock, net, version: o.versions?.[i] }))
  const step = (ms: number, k = 1) => {
    for (let i = 0; i < k; i++) {
      now += ms
      for (const [i2, s] of ss.entries()) if (!h.cut.has(i2)) s.tick()
      h.flush()
    }
  }
  return { ss, step, h, advance: (ms: number) => { now += ms } }
}

describe('판 진행', () => {
  test('방장은 0번, 요청은 방장이 순서를 정해 모두 같은 상태', () => {
    const { ss, step, h } = table(3)
    expect(ss.map((s) => s.host())).toEqual([0, 0, 0])
    ss[2].pick(1)
    ss[1].pick(1) // 늦게 닿은 같은 칸은 거절
    h.flush()
    step(10)
    expect(ss[0].state.hand[2]).toBe(ss[0].state.box[1].item)
    expect(ss[0].state.hand[1]).toBeNull()
    for (const s of ss) expect(s.state).toEqual(ss[0].state)
  })
  test('모두 집으면 마감 전에 배치로 넘어간다(2인 판은 두 개씩)', () => {
    const { ss, step, h } = table(2)
    ss[0].pick(0)
    ss[1].pick(1)
    h.flush()
    step(100)
    expect(ss[1].state.phase).toBe('pick')
    ss[0].pick(2)
    ss[1].pick(3)
    h.flush()
    step(100)
    expect(ss[1].state.phase).toBe('place')
    expect(ss[1].state).toEqual(ss[0].state)
  })
  test('마감이 지나면 방장이 넘기고 못 집은 좌석은 대신 집어 준다', () => {
    const { ss, step } = table(3)
    step(PICK_MS + 10)
    for (const s of ss) {
      expect(s.state.phase).toBe('place')
      expect(s.state.hand.every((x) => x !== null)).toBe(true)
    }
  })
  test('방장이 끊기면 다음 좌석이 이어받고, 끊긴 좌석은 기다리지 않는다', () => {
    const { ss, step, h } = table(3)
    step(GRACE_MS + 100) // 처음 유예가 지나고 심장 박동으로 서로 살아 있음
    h.cut.add(0)
    step(200, Math.ceil(ALIVE_MS / 200) + 2)
    expect(ss[1].host()).toBe(1)
    expect(ss[2].host()).toBe(1)
    ss[1].pick(0)
    ss[2].pick(1)
    h.flush()
    step(100)
    // 0번은 기다리지 않고 배치로, 0번 몫은 대신 집어 준다
    expect(ss[2].state.phase).toBe('place')
    expect(ss[2].state.hand[0]).not.toBeNull()
    expect(ss[2].state).toEqual(ss[1].state)
  })
  test('늦게 따라온 좌석은 상태 전체(snap)로 따라잡는다', () => {
    const { ss, step, h } = table(3)
    h.cut.add(2)
    ss[0].pick(0)
    ss[1].pick(1)
    h.flush()
    step(100)
    expect(ss[2].state.seq).toBe(0)
    h.cut.delete(2)
    step(1000, 4)
    expect(ss[2].state).toEqual(ss[0].state)
  })
  test('순서가 뒤바뀐 사건도 번호 순서로 적용한다', () => {
    const { ss } = table(2)
    const s = ss[1]
    const st0 = s.state
    s.receive({ k: 'ev', e: { t: 'pick', seq: 2, seat: 1, slot: 1 } }, 0)
    expect(s.state).toBe(st0)
    s.receive({ k: 'ev', e: { t: 'pick', seq: 1, seat: 0, slot: 0 } }, 0)
    expect(s.state.seq).toBe(2)
    expect(s.state.hand).toEqual([s.state.box[0].item, s.state.box[1].item])
  })
  test('혼자 연습: 연결 없이 내가 방장', () => {
    let now = 0
    const s = new Session({ state: initMatch({ seats: 1, map: 'canal', goal: 50, seed: 1, practice: true, at: 0 }), mySeat: 0, now: () => now, net: null })
    s.pick(1)
    now += 50
    s.tick()
    expect(s.state.phase).toBe('place')
  })
  test('방장이 둘이던 동안 갈라진 상태도 다시 이어지면 하나로 모인다', () => {
    const { ss, step, h } = table(3)
    step(GRACE_MS + 100)
    // 0번만 따로 떨어져 서로 끊긴 줄 안다: 0번도, 1번도 스스로 방장
    h.cut.add(0)
    step(200, Math.ceil(ALIVE_MS / 200) + 2)
    expect(ss[0].host()).toBe(0)
    expect(ss[1].host()).toBe(1)
    ss[0].pick(0) // 0번 쪽 1번 사건
    ss[2].pick(0) // 1번 쪽 1번 사건: 같은 번호, 다른 내용
    h.flush()
    step(100)
    expect(ss[0].state.seq).toBe(ss[1].state.seq)
    expect(ss[0].state).not.toEqual(ss[1].state)
    h.cut.delete(0)
    step(500, 8)
    expect(ss[1].state).toEqual(ss[0].state)
    expect(ss[2].state).toEqual(ss[0].state)
  })
  test('달리기 기록이 빠지면 다시 보낸다', () => {
    const run = (at: number) => {
      let st = initMatch({ seats: 2, map: 'quarry', goal: 50, seed: 42, at })
      st = apply(st, { t: 'next', seq: 1, at }).state
      st = apply(st, { t: 'next', seq: 2, at }).state
      return st
    }
    const { ss, step, h } = table(2, { state: run })
    expect(ss[1].state.phase).toBe('run')
    h.cut.add(1)
    ss[1].submitRun([0, 10])
    h.flush()
    h.cut.delete(1)
    step(100)
    expect(ss[0].state.runs[1]).toBeNull()
    step(500, 5)
    expect(ss[0].state.runs[1]).toEqual([0, 10])
    expect(ss[1].state).toEqual(ss[0].state)
  })
  test('게임 코드 버전이 다른 좌석을 알려 준다', () => {
    const { ss, step } = table(3, { versions: [7, 7, 6] })
    step(1000, 2)
    expect(ss[0].staleSeats()).toEqual([2])
    expect(ss[2].staleSeats()).toEqual([0, 1])
  })
})
