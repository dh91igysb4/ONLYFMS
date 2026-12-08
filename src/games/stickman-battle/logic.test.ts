import { describe, expect, test } from 'vitest'
import { actorOf, checkAction, cleanName, logic, TURN_CAP, unitName, type SState } from './logic.ts'
import { manifest } from './manifest.ts'
import { KEY_R, type TurnAction, type Unit } from './physics.ts'

const rng = (v: number) => () => v
const stay: TurnAction = { walk: [], weapon: 'stay' }
const u = (x: number, y: number, hp = 100): Unit => ({ x, y, hp, f: 1 })

function start(options: Record<string, string> = {}, r = 0.1): SState {
  return logic.init(rng(r), { team: '3', map: 'pier', ...options })
}

describe('init', () => {
  test('팀 인원·맵·첫 차례', () => {
    const s = start({ team: '5' }, 0.1)
    expect(s.units[0]).toHaveLength(5)
    expect(s.units[1]).toHaveLength(5)
    expect(s.map).toBe('pier')
    expect(s.turn).toBe(0)
    expect(start({}, 0.9).turn).toBe(1)
    expect(s.units[1][0].x).toBe(1600 - s.units[0][0].x)
  })

  test('무작위 맵·모르는 값은 기본', () => {
    expect(['pier', 'site', 'cliff']).toContain(logic.init(rng(0.99), { team: '9', map: 'random' }).map)
    expect(logic.init(rng(0.5), { team: '9', map: 'random' }).units[0]).toHaveLength(3)
  })

  test('manifest 옵션 기본값이 선택지 안에 있다', () => {
    for (const o of manifest.options) expect(o.choices.map((c) => c.value)).toContain(o.default)
    expect(manifest.category).toBe('duel')
    expect(manifest.duel?.sameScreen).toBe(true)
  })
})

describe('apply', () => {
  test('차례·번갈아·돌아가며', () => {
    let s = start()
    expect(logic.apply(s, 1, stay, rng(0))).toEqual({ error: 'not_your_turn' })
    const order: number[] = []
    for (let k = 0; k < 6; k++) {
      order.push(actorOf(s, s.turn))
      const r = logic.apply(s, s.turn, stay, rng(0))
      if ('error' in r) throw new Error(r.error)
      s = r.state
    }
    expect(order).toEqual([0, 0, 1, 1, 2, 2])
    expect(logic.turnNo(s)).toBe(6)
    expect(actorOf(s, 0)).toBe(0)
  })

  test('죽은 막대 인간은 건너뛴다', () => {
    const s = start()
    s.units[0][1].hp = 0
    s.next = [1, 0]
    expect(actorOf(s, 0)).toBe(2)
    const r = logic.apply(s, 0, stay, rng(0))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.next[0]).toBe(0)
  })

  test('걷기는 서버가 재생한다', () => {
    const s = start()
    const r = logic.apply(s, 0, { walk: [[KEY_R, 30]], weapon: 'stay' }, rng(0))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.units[0][0].x).toBeGreaterThan(s.units[0][0].x)
    expect(r.state.last).toMatchObject({ seat: 0, unit: 0, from: s.units })
  })

  test('잘못된 행동은 거절하고 상태를 바꾸지 않는다', () => {
    const s = start()
    const bad: unknown[] = [
      null,
      { walk: 'x', weapon: 'stay' },
      { walk: [[8, 1]], weapon: 'stay' },
      { walk: [[1, 0]], weapon: 'stay' },
      { walk: [[1, 601]], weapon: 'stay' },
      { walk: [], weapon: 'bazooka' },
      { walk: [], weapon: 'rifle' },
      { walk: [], weapon: 'rifle', aim: [0, 0] },
      { walk: [], weapon: 'rifle', aim: [1.5, 0] },
      { walk: [], weapon: 'kick', aim: [0, 1], power: 50 },
      { walk: [], weapon: 'kick', aim: [1, 0] },
      { walk: [], weapon: 'grenade', aim: [1, -1] },
      { walk: [], weapon: 'grenade', aim: [1, -1], power: 101 },
    ]
    for (const a of bad) {
      expect(checkAction(a)).not.toBeNull()
      const r = logic.apply(s, 0, a as TurnAction, rng(0))
      expect('error' in r).toBe(true)
    }
  })

  test('모르는 키는 저장하지 않는다', () => {
    const s = start()
    const r = logic.apply(s, 0, { walk: [], weapon: 'rifle', aim: [1, 0], power: 50, x: 1 } as TurnAction, rng(0))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.last?.action).toEqual({ walk: [], weapon: 'rifle', aim: [1, 0] })
  })

  test('시간 초과는 가만히', () => {
    const s = start()
    const r = logic.apply(s, 0, logic.timeoutAction(s), rng(0))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.units).toEqual(s.units)
    expect(logic.turnNo(r.state)).toBe(1)
  })
})

describe('names', () => {
  test('행동에 실은 이름이 내 팀에만 붙는다', () => {
    const s = start()
    const r = logic.apply(s, 0, { ...stay, names: ['철수', '영희', ''] }, rng(0))
    if ('error' in r) throw new Error(r.error)
    expect(r.state.names).toEqual([['철수', '영희', ''], []])
    expect(unitName(r.state, 0, 0)).toBe('철수')
    expect(unitName(r.state, 0, 2)).toBe('3번')
    expect(unitName(r.state, 1, 0)).toBe('1번')
    const r2 = logic.apply(r.state, 1, { ...stay, names: ['A'] }, rng(0))
    if ('error' in r2) throw new Error(r2.error)
    expect(r2.state.names).toEqual([['철수', '영희', ''], ['A', '', '']])
  })

  test('잘못된 이름은 거절', () => {
    const s = start()
    for (const names of [['아주아주아주긴이름입니다'], [' 앞공백'], ['a\u0001'], [1], 'x', ['', '', '', '', '', '']]) {
      expect(logic.apply(s, 0, { ...stay, names } as unknown as TurnAction, rng(0))).toHaveProperty('error', 'invalid_names')
    }
    expect(cleanName('  a\u0001  b ')).toBe('a b')
  })

  test('v1 상태(이름 없음)도 읽는다', () => {
    const s = start()
    delete s.names
    expect(unitName(s, 1, 1)).toBe('2번')
    expect(logic.apply(s, 0, stay, rng(0))).toHaveProperty('state')
  })
})

describe('result', () => {
  const flatState = (a: Unit[], b: Unit[], moves = 0): SState => ({
    v: 1, map: 'pier', units: [a, b], next: [0, 0], turn: 0, moves, last: null,
  })

  test('상대 팀을 모두 쓰러뜨리면 이긴다', () => {
    // 부두 왼쪽 땅 위에서 바로 옆 상대를 총으로
    const s = flatState([u(60, 700)], [u(100, 700, 30)])
    const r = logic.apply(s, 0, { walk: [], weapon: 'rifle', aim: [1, 0] }, rng(0))
    if ('error' in r) throw new Error(r.error)
    expect(logic.result(r.state)).toEqual({ over: true, winner: 0, scores: [1, 0] })
    expect(logic.apply(r.state, 1, stay, rng(0))).toEqual({ error: 'game_over' })
  })

  test('동시 전멸은 무승부', () => {
    expect(logic.result(flatState([u(60, 700, 0)], [u(100, 700, 0)]))).toEqual({ over: true, winner: null, scores: [0, 0] })
  })

  test('안전 상한이면 남은 체력 합계', () => {
    expect(logic.result(flatState([u(60, 700, 50)], [u(100, 700, 40)], TURN_CAP - 1))).toEqual({ over: false })
    expect(logic.result(flatState([u(60, 700, 50)], [u(100, 700, 40)], TURN_CAP))).toEqual({ over: true, winner: 0, scores: [1, 1] })
    expect(logic.result(flatState([u(60, 700, 40)], [u(100, 700, 40)], TURN_CAP))).toMatchObject({ winner: null })
  })
})
