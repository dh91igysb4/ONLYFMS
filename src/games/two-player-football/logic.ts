// Two player football 규칙 (설계 docs/superpowers/specs/2026-12-08-two-player-football-design.md §4, §6).
// 순수 함수, 외부 의존 없음.
import type { DuelLogic, DuelResult, Seat } from '../types.ts'
import { DEFAULT_FORMATION, FORMATIONS, placeLineup, validLineup } from './formations.ts'
import { FIELD, PULL_MAX, simulate, type Vec, type World } from './physics.ts'

export type { Seat }

/** 목표 골 선택지(manifest 옵션 goals) */
export const GOAL_CHOICES = [1, 2, 3, 5] as const
const DEFAULT_GOALS = 3
/** 대국이 끝나지 않는 경우를 막는 안전 상한: 슛(쉬기 포함) 합계 */
export const SHOT_CAP = 120

export type Last =
  | { seat: Seat; kind: 'formation' }
  | { seat: Seat; kind: 'pass' }
  | { seat: Seat; kind: 'shot'; piece: number; dx: number; dy: number; from: World; conceded: Seat | null }

/** 진형: 좌석 0 기준 원판 5개 자리(0번이 골키퍼). 좌석 1은 좌우를 뒤집어 놓는다 */
export type Lineup = Vec[]

export type State = {
  v: 2
  goals: number
  phase: 'pick' | 'play'
  formation: [Lineup | null, Lineup | null]
  kickoff: Seat
  /** 고르기 단계에는 null */
  world: World | null
  score: [number, number]
  /** 슛·쉬기 합계 */
  shots: number
  turn: Seat
  /** 처리한 행동 수(진형·슛·쉬기). turnNo */
  moves: number
  last: Last | null
}

export type Action = { formation: Lineup } | { piece: number; dx: number; dy: number } | { pass: true }

export type View = Omit<State, 'formation'> & {
  formation: [Lineup | 'hidden' | null, Lineup | 'hidden' | null]
}

function kickoffWorld(f: [Lineup, Lineup]): World {
  return { discs: [...placeLineup(f[0], 0), ...placeLineup(f[1], 1)], ball: [FIELD.w / 2, FIELD.h / 2] }
}

const DEFAULT_LINEUP: Lineup = (FORMATIONS.find((f) => f.id === DEFAULT_FORMATION) ?? FORMATIONS[0]).spots

function isOver(s: State): boolean {
  return s.score[0] >= s.goals || s.score[1] >= s.goals || s.shots >= SHOT_CAP
}

const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x)

export const logic: DuelLogic<State, Action, View> = {
  version: 2,

  init(rng, options) {
    const g = Number(options.goals)
    const goals = (GOAL_CHOICES as readonly number[]).includes(g) ? g : DEFAULT_GOALS
    return {
      v: 2,
      goals,
      phase: 'pick',
      formation: [null, null],
      kickoff: rng() < 0.5 ? 0 : 1,
      world: null,
      score: [0, 0],
      shots: 0,
      turn: 0,
      moves: 0,
      last: null,
    }
  },

  toMove: (s) => s.turn,

  apply(s, seat, action) {
    if (isOver(s)) return { error: 'game_over' }
    if (seat !== s.turn) return { error: 'not_your_turn' }
    const a = action as Record<string, unknown>

    if ('formation' in a) {
      if (s.phase !== 'pick') return { error: 'playing' }
      if (!validLineup(a.formation)) return { error: 'bad_formation' }
      const formation: State['formation'] = [...s.formation]
      formation[seat] = a.formation.map(([x, y]) => [x, y] as Vec)
      const done = formation[0] !== null && formation[1] !== null
      return {
        state: {
          ...s,
          formation,
          phase: done ? 'play' : 'pick',
          world: done ? kickoffWorld(formation as [Lineup, Lineup]) : null,
          turn: done ? s.kickoff : 1,
          moves: s.moves + 1,
          last: { seat, kind: 'formation' },
        },
      }
    }

    if (s.phase !== 'play' || !s.world) return { error: 'picking' }

    if (a.pass === true) {
      return { state: { ...s, shots: s.shots + 1, turn: seat === 0 ? 1 : 0, moves: s.moves + 1, last: { seat, kind: 'pass' } } }
    }

    const { piece, dx, dy } = a
    if (!isInt(piece) || piece < 0 || piece > 4 || !isInt(dx) || !isInt(dy)) return { error: 'bad_shot' }
    const len2 = dx * dx + dy * dy
    if (len2 < 1 || len2 > PULL_MAX * PULL_MAX) return { error: 'bad_shot' }

    const from = s.world
    const out = simulate(from, { index: seat * 5 + piece, dx, dy })
    const score: [number, number] = [...s.score]
    let world = out.end
    let turn: Seat = seat === 0 ? 1 : 0
    if (out.conceded !== null) {
      score[out.conceded === 0 ? 1 : 0] += 1
      world = kickoffWorld(s.formation as [Lineup, Lineup])
      turn = out.conceded
    }
    return {
      state: {
        ...s,
        world,
        score,
        shots: s.shots + 1,
        turn,
        moves: s.moves + 1,
        last: { seat, kind: 'shot', piece, dx, dy, from, conceded: out.conceded },
      },
    }
  },

  timeoutAction: (s) => (s.phase === 'pick' ? { formation: DEFAULT_LINEUP.map(([x, y]) => [x, y] as Vec) } : { pass: true }),

  turnNo: (s) => s.moves,

  result(s): DuelResult {
    if (!isOver(s)) return { over: false }
    const [a, b] = s.score
    return { over: true, winner: a === b ? null : a > b ? 0 : 1, scores: [a, b] }
  },

  view(s, viewer, ended) {
    const hide = s.phase === 'pick' && !ended
    const formation = s.formation.map((f, i) => (hide && f !== null && i !== viewer ? 'hidden' : f)) as View['formation']
    return { ...s, formation }
  },
}
