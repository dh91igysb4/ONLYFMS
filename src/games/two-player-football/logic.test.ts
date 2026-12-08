import { describe, expect, test } from 'vitest'
import { logic, parseMode, SHOT_CAP, type Action, type State } from './logic.ts'
import { PULL_BY_LEVEL, TEAMS } from './teams.ts'
import { manifest } from './manifest.ts'
import { FORMATIONS, placeFormation } from './formations.ts'
import { simulate, type World } from './physics.ts'
import { getDuel } from '../index.ts'

/** 미리 정한 진형의 자리 */
const F = (id: string) => (FORMATIONS.find((f) => f.id === id) as (typeof FORMATIONS)[number]).spots

const rng0 = () => 0.1 // 킥오프 좌석 0
const T = 1_000_000 // 처리 시각 기준
const rng1 = () => 0.9 // 킥오프 좌석 1

function must(r: { state: State } | { error: string }): State {
  if ('error' in r) throw new Error(r.error)
  return r.state
}

function act(s: State, seat: 0 | 1, a: Action, now = T): State {
  return must(logic.apply(s, seat, a, rng0, now))
}

/** 둘 다 고른 놀이 단계 */
function playing(rng = rng0, goals = '3', teams: [string, string] = ['ger', 'ger']): State {
  let s = logic.init(rng, { goals })
  s = act(s, 0, { formation: F('2-1-1'), team: teams[0] })
  s = act(s, 1, { formation: F('2-1-1'), team: teams[1] })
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
    s = act(s, 0, { formation: F('1-2-1'), team: 'ger' })
    expect(logic.toMove(s)).toBe(1)
    s = act(s, 1, { formation: F('2-2'), team: 'ger' })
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
    expect(logic.apply(s, 0, { formation: [[1, 2]], team: 'ger' } as unknown as Action, rng0)).toEqual({ error: 'bad_formation' })
    expect(logic.apply(s, 1, { formation: F('2-2'), team: 'ger' }, rng0)).toEqual({ error: 'not_your_turn' })
    expect(logic.apply(playing(), 0, { formation: F('2-2'), team: 'ger' }, rng0)).toEqual({ error: 'playing' })
  })

  test('view_hides_opponent_pick', () => {
    const s = act(logic.init(rng0, {}), 0, { formation: F('2-2'), team: 'ger' })
    expect(logic.view(s, 1).formation).toEqual(['hidden', null])
    expect(logic.view(s, 0).formation).toEqual([F('2-2'), null])
    expect(logic.view(s, null).formation).toEqual(['hidden', null])
    expect(logic.view(s, 1, true).formation).toEqual([F('2-2'), null])
    const p = playing()
    expect(logic.view(p, 1).formation).toEqual([F('2-1-1'), F('2-1-1')])
  })
})

describe('custom lineup', () => {
  test('custom_lineup_placed_and_mirrored', () => {
    const mine = [[60, 320], [150, 120], [150, 520], [300, 250], [400, 450]] as [number, number][]
    let s = logic.init(rng0, {})
    s = act(s, 0, { formation: mine, team: 'ger' })
    s = act(s, 1, { formation: F('2-2'), team: 'ger' })
    expect(s.world?.discs).toEqual([...mine, ...F('2-2').map(([x, y]) => [1000 - x, y])])
  })

  test('bad_lineup_rejected', () => {
    const s = logic.init(rng0, {})
    const overlap = F('2-1-1').map((p, i) => (i === 1 ? [F('2-1-1')[2][0], F('2-1-1')[2][1] - 20] : p))
    expect(logic.apply(s, 0, { formation: overlap, team: 'ger' } as Action, rng0)).toEqual({ error: 'bad_formation' })
    expect(logic.apply(s, 0, { formation: F('2-1-1').map(([x, y]) => [1000 - x, y]), team: 'ger' } as Action, rng0)).toEqual({ error: 'bad_formation' })
  })


  test('stored_lineup_is_a_copy', () => {
    const mine = F('1-2-1').map(([x, y]) => [x, y] as [number, number])
    const s = act(logic.init(rng0, {}), 0, { formation: mine, team: 'ger' })
    mine[0][0] = 999
    expect(s.formation[0]?.[0][0]).toBe(60)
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

  test('goal_goes_to_place_scorer_first_then_conceder_kicks_off', () => {
    const s0 = playing(rng1)
    const s: State = { ...s0, world: goalWorld(s0, 5) }
    let n = act(s, 1, { piece: 0, dx: 100, dy: 0 })
    expect(n.score).toEqual([0, 1])
    expect(n.phase).toBe('place')
    expect(n.world).toBeNull()
    expect(n.last && n.last.kind === 'shot' && n.last.conceded).toBe(0)
    // 득점한 좌석 1이 먼저
    expect(logic.toMove(n)).toBe(1)
    expect(logic.apply(n, 0, { formation: F('2-2') }, rng0)).toEqual({ error: 'not_your_turn' })
    expect(logic.apply(n, 1, { piece: 0, dx: 10, dy: 0 }, rng0)).toEqual({ error: 'picking' })
    n = act(n, 1, { formation: F('1-1-2') })
    // 먼저 놓은 쪽 새 배치는 상대에게 가린다
    expect(logic.view(n, 0).formation[1]).toBe('hidden')
    expect(logic.toMove(n)).toBe(0)
    const mine = [[60, 320], [150, 120], [150, 520], [300, 250], [400, 450]] as [number, number][]
    n = act(n, 0, { formation: mine })
    expect(n.phase).toBe('play')
    expect(n.world).toEqual({ discs: [...mine, ...placeFormation('1-1-2', 1)], ball: [500, 320] })
    // 실점한 좌석 0이 킥오프
    expect(logic.toMove(n)).toBe(0)
    expect(n.placed).toEqual([false, false])
    // 팀은 그대로
    expect(n.team).toEqual(['ger', 'ger'])
  })

  test('own_goal_shooter_kicks_off_after_place', () => {
    const s0 = playing(rng0)
    const s: State = { ...s0, world: goalWorld(s0, 1) }
    let n = act(s, 0, { piece: 1, dx: 100, dy: 0 })
    expect(n.score).toEqual([0, 1])
    expect(logic.toMove(n)).toBe(1)
    n = act(n, 1, logic.timeoutAction(n))
    n = act(n, 0, logic.timeoutAction(n))
    expect(n.phase).toBe('play')
    expect(logic.toMove(n)).toBe(0)
  })

  test('place_timeout_keeps_previous_lineup', () => {
    const mine = [[60, 320], [150, 120], [150, 520], [300, 250], [400, 450]] as [number, number][]
    let s0 = logic.init(rng1, {})
    s0 = act(s0, 0, { formation: mine, team: 'kor' })
    s0 = act(s0, 1, { formation: F('2-2'), team: 'bra' })
    let n = act({ ...s0, world: goalWorld(s0, 5) }, 1, { piece: 0, dx: 100, dy: 0 })
    expect(logic.timeoutAction(n)).toEqual({ formation: F('2-2') })
    n = act(n, 1, logic.timeoutAction(n))
    expect(logic.timeoutAction(n)).toEqual({ formation: mine })
  })

  test('power_limits_pull_by_team', () => {
    const s = playing(rng0, '3', ['jpn', 'por'])
    const weak = PULL_BY_LEVEL[0]
    expect(logic.apply(s, 0, { piece: 0, dx: weak + 1, dy: 0 }, rng0)).toEqual({ error: 'bad_shot' })
    expect('state' in logic.apply(s, 0, { piece: 0, dx: weak, dy: 0 }, rng0)).toBe(true)
    const t = act(s, 0, { pass: true })
    expect('state' in logic.apply(t, 1, { piece: 0, dx: PULL_BY_LEVEL[4], dy: 0 }, rng0)).toBe(true)
    expect(logic.apply(t, 1, { piece: 0, dx: PULL_BY_LEVEL[4] + 1, dy: 0 }, rng0)).toEqual({ error: 'bad_shot' })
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

describe('teams', () => {
  test('pick_needs_team', () => {
    const s = logic.init(rng0, {})
    expect(logic.apply(s, 0, { formation: F('2-2') }, rng0)).toEqual({ error: 'bad_team' })
    expect(logic.apply(s, 0, { formation: F('2-2'), team: 'xxx' }, rng0)).toEqual({ error: 'bad_team' })
    const n = act(s, 0, { formation: F('2-2'), team: 'arg' })
    expect(n.team).toEqual(['arg', null])
  })

  test('view_hides_opponent_team_during_pick', () => {
    const s = act(logic.init(rng0, {}), 0, { formation: F('2-2'), team: 'arg' })
    expect(logic.view(s, 1).team).toEqual(['hidden', null])
    expect(logic.view(s, 0).team).toEqual(['arg', null])
    expect(logic.view(s, 1, true).team).toEqual(['arg', null])
    expect(logic.view(playing(rng0, '3', ['arg', 'kor']), 1).team).toEqual(['arg', 'kor'])
  })

  test('turn_seconds_by_team_time', () => {
    const s = playing(rng0, '3', ['kor', 'bel'])
    expect(logic.turnSecondsFor?.(s, 0, 30)).toBeCloseTo(36)
    expect(logic.turnSecondsFor?.(s, 1, 30)).toBeCloseTo(24)
    expect(logic.turnSecondsFor?.(logic.init(rng0, {}), 0, 30)).toBeCloseTo(30)
  })

  test('same_team_allowed', () => {
    const s = playing(rng0, '3', ['bra', 'bra'])
    expect(s.team).toEqual(['bra', 'bra'])
    expect(TEAMS.length).toBe(13)
  })
})

describe('time mode', () => {
  const MIN = 60_000
  function timed(m = 't3'): State {
    let s = logic.init(rng0, { goals: m })
    s = act(s, 0, { formation: F('2-1-1'), team: 'ger' }, T - 5000)
    s = act(s, 1, { formation: F('2-1-1'), team: 'ger' }, T)
    return s
  }

  test('parse_mode', () => {
    expect(parseMode('t3')).toEqual({ goals: null, timeMs: 3 * MIN })
    expect(parseMode('t5')).toEqual({ goals: null, timeMs: 5 * MIN })
    expect(parseMode('t4')).toEqual({ goals: 3, timeMs: null })
    expect(parseMode('2')).toEqual({ goals: 2, timeMs: null })
  })

  test('clock_starts_at_first_kickoff', () => {
    const s = timed()
    expect(s.clockStart).toBe(T)
    expect(s.goals).toBeNull()
  })

  test('not_over_before_time_even_with_many_goals', () => {
    let s = timed()
    s = { ...s, score: [9, 0] }
    s = act(s, 0, { pass: true }, T + 3 * MIN - 1)
    expect(logic.result(s)).toEqual({ over: false })
  })

  test('time_up_with_lead_ends_after_move', () => {
    let s = { ...timed(), score: [2, 1] as [number, number] }
    s = act(s, 0, { pass: true }, T + 3 * MIN)
    expect(logic.result(s)).toEqual({ over: true, winner: 0, scores: [2, 1] })
  })

  test('time_up_draw_goes_golden_then_next_goal_ends', () => {
    let s = { ...timed(), score: [1, 1] as [number, number] }
    s = act(s, 0, { pass: true }, T + 4 * MIN)
    expect(s.golden).toBe(true)
    expect(logic.result(s)).toEqual({ over: false })
    s = act(s, 1, { pass: true }, T + 5 * MIN)
    expect(logic.result(s)).toEqual({ over: false })
    // 좌석 0 차례: 좌석 0 원판으로 오른쪽 골에 넣는다(실점 좌석 1)
    const w: World = JSON.parse(JSON.stringify(s.world))
    w.ball = [970, 320]
    w.discs[4] = [910, 320]
    w.discs[5] = [940, 120]
    s = act({ ...s, world: w }, 0, { piece: 4, dx: -100, dy: 0 }, T + 6 * MIN)
    expect(logic.result(s)).toEqual({ over: true, winner: 0, scores: [2, 1] })
  })

  test('time_mode_shot_cap', () => {
    const s: State = { ...timed(), shots: SHOT_CAP - 1, score: [1, 1] }
    expect(logic.result(act(s, 0, { pass: true }, T + 1))).toEqual({ over: true, winner: null, scores: [1, 1] })
  })
})

describe('timeouts and misc', () => {
  test('timeout_actions', () => {
    const p = logic.init(rng0, {})
    expect(logic.timeoutAction(p)).toEqual({ formation: F('2-1-1'), team: 'ger' })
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
    expect(manifest.hidden).toBe(false)
    expect(manifest.duel).toEqual({ turnSeconds: { choices: [15, 30, 45], default: 30 }, sameScreen: true })
    expect(manifest.options[0].choices.map((c) => c.value)).toEqual(['1', '2', '3', '5', 't3', 't5'])
    expect(manifest.options[0].default).toBe('3')
    expect(getDuel('two-player-football')?.logic).toBe(logic)
  })
})
