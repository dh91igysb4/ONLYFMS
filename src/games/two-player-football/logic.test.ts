import { describe, expect, test } from 'vitest'
import { logic, SHOT_CAP, type Action, type State } from './logic.ts'
import { manifest } from './manifest.ts'
import { placeFormation } from './formations.ts'
import { simulate, type World } from './physics.ts'
import { getDuel } from '../index.ts'

const rng0 = () => 0.1 // 킥오프 좌석 0
const rng1 = () => 0.9 // 킥오프 좌석 1

function must(r: { state: State } | { error: string }): State {
  if ('error' in r) throw new Error(r.error)
  return r.state
}

function act(s: State, seat: 0 | 1, a: Action): State {
  return must(logic.apply(s, seat, a, rng0))
}

/** 둘 다 고른 놀이 단계 */
function playing(rng = rng0, goals = '3'): State {
  let s = logic.init(rng, { goals })
  s = act(s, 0, { formation: '2-1-1' })
  s = act(s, 1, { formation: '2-1-1' })
  return s
}

/** 공이 왼쪽 골문 앞에 있고 index 쪽 원판이 공 바로 오른쪽에 있는 세계 */
function goalWorld(s: State, index: number): World {
  const w: World = JSON.parse(JSON.stringify(s.world))
  w.ball = [30, 320]
  w.discs[0] = [60, 120]
  w.discs[index] = [90, 320]
  return w
}

describe('init', () => {
  test('init_reads_goals_option', () => {
    expect(logic.init(rng0, { goals: '5' }).goals).toBe(5)
    expect(logic.init(rng0, { goals: '1' }).goals).toBe(1)
    expect(logic.init(rng0, { goals: '7' }).goals).toBe(3)
    expect(logic.init(rng0, {}).goals).toBe(3)
  })

  test('init_starts_in_pick_with_seat0', () => {
    const s = logic.init(rng1, {})
    expect(s.phase).toBe('pick')
    expect(logic.toMove(s)).toBe(0)
    expect(s.kickoff).toBe(1)
    expect(s.world).toBeNull()
    expect(logic.result(s)).toEqual({ over: false })
  })
})

describe('formation pick', () => {
  test('pick_order_and_placement', () => {
    let s = logic.init(rng1, {})
    s = act(s, 0, { formation: '1-2-1' })
    expect(logic.toMove(s)).toBe(1)
    s = act(s, 1, { formation: '2-2' })
    expect(s.phase).toBe('play')
    expect(s.world?.discs).toEqual([...placeFormation('1-2-1', 0), ...placeFormation('2-2', 1)])
    expect(s.world?.ball).toEqual([500, 320])
    expect(logic.toMove(s)).toBe(1)
    expect(s.moves).toBe(2)
    expect(logic.turnNo(s)).toBe(2)
    expect(s.shots).toBe(0)
  })

  test('pick_errors', () => {
    const s = logic.init(rng0, {})
    expect(logic.apply(s, 0, { piece: 0, dx: 10, dy: 0 }, rng0)).toEqual({ error: 'picking' })
    expect(logic.apply(s, 0, { pass: true }, rng0)).toEqual({ error: 'picking' })
    expect(logic.apply(s, 0, { formation: '4-4-2' } as unknown as Action, rng0)).toEqual({ error: 'bad_formation' })
    expect(logic.apply(s, 1, { formation: '2-2' }, rng0)).toEqual({ error: 'not_your_turn' })
    expect(logic.apply(playing(), 0, { formation: '2-2' }, rng0)).toEqual({ error: 'playing' })
  })

  test('view_hides_opponent_pick', () => {
    const s = act(logic.init(rng0, {}), 0, { formation: '2-2' })
    expect(logic.view(s, 1).formation).toEqual(['hidden', null])
    expect(logic.view(s, 0).formation).toEqual(['2-2', null])
    expect(logic.view(s, null).formation).toEqual(['hidden', null])
    expect(logic.view(s, 1, true).formation).toEqual(['2-2', null])
    const p = playing()
    expect(logic.view(p, 1).formation).toEqual(['2-1-1', '2-1-1'])
  })
})

describe('shots', () => {
  test('shot_validation', () => {
    const s = playing()
    const bad: Action[] = [
      { piece: 0, dx: 0, dy: 0 },
      { piece: 0, dx: 161, dy: 0 },
      { piece: 0, dx: 120, dy: 107 },
      { piece: 0, dx: 1.5, dy: 0 },
      { piece: 5, dx: 10, dy: 0 },
      { piece: -1, dx: 10, dy: 0 },
      { piece: 0.5, dx: 10, dy: 0 },
      { piece: 0, dx: Number.NaN, dy: 0 },
    ]
    for (const a of bad) expect(logic.apply(s, 0, a, rng0), JSON.stringify(a)).toEqual({ error: 'bad_shot' })
    expect('state' in logic.apply(s, 0, { piece: 0, dx: 160, dy: 0 }, rng0)).toBe(true)
    expect('state' in logic.apply(s, 0, { piece: 0, dx: 96, dy: 128 }, rng0)).toBe(true)
  })

  test('not_your_turn', () => {
    expect(logic.apply(playing(rng0), 1, { piece: 0, dx: 10, dy: 0 }, rng0)).toEqual({ error: 'not_your_turn' })
  })

  test('shot_uses_simulate', () => {
    const s = playing(rng1)
    const n = act(s, 1, { piece: 3, dx: 100, dy: -20 })
    const expected = simulate(s.world as World, { index: 8, dx: 100, dy: -20 })
    expect(n.world).toEqual(expected.end)
    expect(n.last).toEqual({ seat: 1, kind: 'shot', piece: 3, dx: 100, dy: -20, from: s.world, conceded: expected.conceded })
    expect(logic.toMove(n)).toBe(0)
    expect(n.shots).toBe(1)
    expect(n.moves).toBe(3)
  })

  test('goal_resets_and_conceder_kicks_off', () => {
    const s0 = playing(rng1)
    const s: State = { ...s0, world: goalWorld(s0, 5) }
    const n = act(s, 1, { piece: 0, dx: 100, dy: 0 })
    expect(n.score).toEqual([0, 1])
    expect(n.world).toEqual({ discs: [...placeFormation('2-1-1', 0), ...placeFormation('2-1-1', 1)], ball: [500, 320] })
    expect(logic.toMove(n)).toBe(0)
    expect(n.last && n.last.kind === 'shot' && n.last.conceded).toBe(0)
  })

  test('own_goal_shooter_shoots_again', () => {
    const s0 = playing(rng0)
    const s: State = { ...s0, world: goalWorld(s0, 1) }
    const n = act(s, 0, { piece: 1, dx: 100, dy: 0 })
    expect(n.score).toEqual([0, 1])
    expect(logic.toMove(n)).toBe(0)
  })

  test('first_to_n_wins', () => {
    const s0 = playing(rng1, '1')
    const s: State = { ...s0, world: goalWorld(s0, 5) }
    const n = act(s, 1, { piece: 0, dx: 100, dy: 0 })
    expect(logic.result(n)).toEqual({ over: true, winner: 1, scores: [0, 1] })
    expect(logic.apply(n, 0, { pass: true }, rng0)).toEqual({ error: 'game_over' })
  })

  test('shot_cap_compares_score', () => {
    const s: State = { ...playing(rng0), shots: SHOT_CAP - 1, score: [1, 1] }
    expect(logic.result(act(s, 0, { pass: true }))).toEqual({ over: true, winner: null, scores: [1, 1] })
    const t: State = { ...s, score: [2, 1] }
    expect(logic.result(act(t, 0, { pass: true }))).toEqual({ over: true, winner: 0, scores: [2, 1] })
    expect(SHOT_CAP).toBe(120)
  })
})

describe('timeouts and misc', () => {
  test('timeout_actions', () => {
    const p = logic.init(rng0, {})
    expect(logic.timeoutAction(p)).toEqual({ formation: '2-1-1' })
    const p2 = must(logic.apply(p, 0, logic.timeoutAction(p), rng0))
    expect(logic.turnNo(p2)).toBe(1)
    const s = playing(rng0)
    expect(logic.timeoutAction(s)).toEqual({ pass: true })
    const n = act(s, 0, { pass: true })
    expect(n.shots).toBe(1)
    expect(logic.turnNo(n)).toBe(3)
    expect(logic.toMove(n)).toBe(1)
    expect(n.world).toEqual(s.world)
    expect(n.last).toEqual({ seat: 0, kind: 'pass' })
  })

  test('apply_does_not_mutate', () => {
    const s = playing(rng0)
    const copy = JSON.parse(JSON.stringify(s))
    act(s, 0, { piece: 2, dx: -80, dy: 30 })
    expect(s).toEqual(copy)
  })

  test('manifest_and_registry', () => {
    expect(manifest.id).toBe('two-player-football')
    expect(manifest.name).toBe('Two player football')
    expect(manifest.hidden).toBe(true)
    expect(manifest.duel).toEqual({ turnSeconds: { choices: [15, 30, 45], default: 30 }, sameScreen: true })
    expect(manifest.options[0].choices.map((c) => c.value)).toEqual(['1', '2', '3', '5'])
    expect(manifest.options[0].default).toBe('3')
    expect(getDuel('two-player-football')?.logic).toBe(logic)
  })
})
