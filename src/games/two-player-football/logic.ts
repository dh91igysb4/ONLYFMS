// Two player football 규칙 (설계 docs/superpowers/specs/2026-12-08-two-player-football-design.md §4, §6,
// v3 확장 2026-12-09-two-player-football-teams-time-design.md: 국가대표 팀·득점 뒤 재배치·시간제).
// 순수 함수, 외부 의존 없음.
import type { DuelLogic, DuelResult, Seat } from '../types.ts'
import { DEFAULT_FORMATION, FORMATIONS, placeLineup, validLineup } from './formations.ts'
import { FIELD, simulate, type Vec, type World } from './physics.ts'
import { DEFAULT_TEAM, isTeamId, pullMaxOf, teamById, timeMulOf } from './teams.ts'

export type { Seat }

/** 목표 골 선택지(manifest 옵션 goals의 숫자 값) */
export const GOAL_CHOICES = [1, 2, 3, 5] as const
/** 시간제 선택지(분, manifest 옵션 goals의 't3'·'t5') */
export const MINUTE_CHOICES = [3, 5] as const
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
  v: 3
  /** n골 먼저면 n, 시간제면 null */
  goals: number | null
  /** 시간제 경기 길이(ms), n골 먼저면 null */
  timeMs: number | null
  /** pick: 처음 팀·진형 고르기, place: 득점 뒤 다시 배치, play: 경기 */
  phase: 'pick' | 'place' | 'play'
  formation: [Lineup | null, Lineup | null]
  team: [string | null, string | null]
  /** 첫 킥오프 좌석 */
  kickoff: Seat
  /** 다시 배치가 끝나면 킥오프할 좌석(실점한 쪽) */
  kickAfter: Seat
  /** 다시 배치에서 이미 놓은 좌석 */
  placed: [boolean, boolean]
  /** 경기장. 고르기·다시 배치 단계에는 null */
  world: World | null
  score: [number, number]
  /** 슛·쉬기 합계 */
  shots: number
  turn: Seat
  /** 처리한 행동 수(진형·슛·쉬기). turnNo */
  moves: number
  last: Last | null
  /** 시간제: 첫 킥오프 시각(ms, 서버 시각). 시작 전·n골 먼저면 null */
  clockStart: number | null
  /** 시간제: 시간이 끝났는데 동점이라 다음 골이 나면 끝 */
  golden: boolean
  /** 시간제: 끝남(시간 뒤 점수 차 또는 골든골) */
  ended: boolean
}

export type Action =
  | { formation: Lineup; team?: string }
  | { piece: number; dx: number; dy: number }
  | { pass: true }

export type View = Omit<State, 'formation' | 'team'> & {
  formation: [Lineup | 'hidden' | null, Lineup | 'hidden' | null]
  team: [string | 'hidden' | null, string | 'hidden' | null]
}

function kickoffWorld(f: [Lineup, Lineup]): World {
  return { discs: [...placeLineup(f[0], 0), ...placeLineup(f[1], 1)], ball: [FIELD.w / 2, FIELD.h / 2] }
}

const DEFAULT_LINEUP: Lineup = (FORMATIONS.find((f) => f.id === DEFAULT_FORMATION) ?? FORMATIONS[0]).spots
const copyLineup = (l: Lineup): Lineup => l.map(([x, y]) => [x, y] as Vec)
const other = (s: Seat): Seat => (s === 0 ? 1 : 0)

function isOver(s: State): boolean {
  if (s.shots >= SHOT_CAP || s.ended) return true
  return s.goals !== null && (s.score[0] >= s.goals || s.score[1] >= s.goals)
}

const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x)

/** 시간제: 경기 행동(슛·쉬기) 뒤 시간·골든골 판정 */
function afterPlay(s: State, now: number, scored: boolean): State {
  if (s.timeMs === null || s.clockStart === null) return s
  if (s.golden) return scored ? { ...s, ended: true } : s
  if (now < s.clockStart + s.timeMs) return s
  if (s.score[0] !== s.score[1]) return { ...s, ended: true }
  return { ...s, golden: true }
}

/** 옵션 goals: '1'·'2'·'3'·'5'(n골 먼저) 또는 't3'·'t5'(분) */
export function parseMode(v: string | undefined): { goals: number | null; timeMs: number | null } {
  if (v && v.startsWith('t')) {
    const m = Number(v.slice(1))
    if ((MINUTE_CHOICES as readonly number[]).includes(m)) return { goals: null, timeMs: m * 60_000 }
  }
  const g = Number(v)
  return { goals: (GOAL_CHOICES as readonly number[]).includes(g) ? g : DEFAULT_GOALS, timeMs: null }
}

export const logic: DuelLogic<State, Action, View> = {
  version: 3,

  init(rng, options) {
    const { goals, timeMs } = parseMode(options.goals)
    const kickoff: Seat = rng() < 0.5 ? 0 : 1
    return {
      v: 3,
      goals,
      timeMs,
      phase: 'pick',
      formation: [null, null],
      team: [null, null],
      kickoff,
      kickAfter: kickoff,
      placed: [false, false],
      world: null,
      score: [0, 0],
      shots: 0,
      turn: 0,
      moves: 0,
      last: null,
      clockStart: null,
      golden: false,
      ended: false,
    }
  },

  toMove: (s) => s.turn,

  apply(s, seat, action, _rng, now = 0) {
    if (isOver(s)) return { error: 'game_over' }
    if (seat !== s.turn) return { error: 'not_your_turn' }
    const a = action as Record<string, unknown>

    if ('formation' in a) {
      if (s.phase === 'play') return { error: 'playing' }
      if (!validLineup(a.formation)) return { error: 'bad_formation' }
      const formation: State['formation'] = [...s.formation]
      formation[seat] = copyLineup(a.formation)

      if (s.phase === 'pick') {
        if (!isTeamId(a.team)) return { error: 'bad_team' }
        const team: State['team'] = [...s.team]
        team[seat] = a.team
        const done = formation[0] !== null && formation[1] !== null
        return {
          state: {
            ...s,
            formation,
            team,
            phase: done ? 'play' : 'pick',
            world: done ? kickoffWorld(formation as [Lineup, Lineup]) : null,
            turn: done ? s.kickoff : 1,
            moves: s.moves + 1,
            last: { seat, kind: 'formation' },
            clockStart: done && s.timeMs !== null ? now : s.clockStart,
          },
        }
      }

      // 득점 뒤 다시 배치: 먼저 놓은 쪽 다음 상대, 둘 다 놓으면 실점한 쪽 킥오프
      const placed: [boolean, boolean] = [...s.placed]
      placed[seat] = true
      const done = placed[0] && placed[1]
      return {
        state: {
          ...s,
          formation,
          placed: done ? [false, false] : placed,
          phase: done ? 'play' : 'place',
          world: done ? kickoffWorld(formation as [Lineup, Lineup]) : null,
          turn: done ? s.kickAfter : other(seat),
          moves: s.moves + 1,
          last: { seat, kind: 'formation' },
        },
      }
    }

    if (s.phase !== 'play' || !s.world) return { error: 'picking' }

    if (a.pass === true) {
      const n = { ...s, shots: s.shots + 1, turn: other(seat), moves: s.moves + 1, last: { seat, kind: 'pass' } as Last }
      return { state: afterPlay(n, now, false) }
    }

    const { piece, dx, dy } = a
    if (!isInt(piece) || piece < 0 || piece > 4 || !isInt(dx) || !isInt(dy)) return { error: 'bad_shot' }
    const len2 = dx * dx + dy * dy
    const max = pullMaxOf(teamById(s.team[seat]))
    if (len2 < 1 || len2 > max * max) return { error: 'bad_shot' }

    const from = s.world
    const out = simulate(from, { index: seat * 5 + piece, dx, dy })
    const score: [number, number] = [...s.score]
    const last: Last = { seat, kind: 'shot', piece, dx, dy, from, conceded: out.conceded }
    if (out.conceded === null) {
      const n: State = { ...s, world: out.end, shots: s.shots + 1, turn: other(seat), moves: s.moves + 1, last }
      return { state: afterPlay(n, now, false) }
    }
    const scorer = other(out.conceded)
    score[scorer] += 1
    // 득점: 득점한 쪽 먼저, 실점한 쪽 다음에 다시 배치하고 실점한 쪽이 킥오프
    const n: State = {
      ...s,
      world: null,
      phase: 'place',
      placed: [false, false],
      kickAfter: out.conceded,
      score,
      shots: s.shots + 1,
      turn: scorer,
      moves: s.moves + 1,
      last,
    }
    return { state: afterPlay(n, now, true) }
  },

  timeoutAction(s) {
    if (s.phase === 'pick') return { formation: copyLineup(DEFAULT_LINEUP), team: DEFAULT_TEAM }
    if (s.phase === 'place') return { formation: copyLineup(s.formation[s.turn] ?? DEFAULT_LINEUP) }
    return { pass: true }
  },

  turnSecondsFor(s, seat, base) {
    return base * timeMulOf(teamById(s.team[seat]))
  },

  turnNo: (s) => s.moves,

  result(s): DuelResult {
    if (!isOver(s)) return { over: false }
    const [a, b] = s.score
    return { over: true, winner: a === b ? null : a > b ? 0 : 1, scores: [a, b] }
  },

  view(s, viewer, ended) {
    // 고르기·다시 배치 동안은 상대의 팀·진형을 가린다(먼저 고른 쪽이 불리하지 않게)
    const hidePick = s.phase === 'pick' && !ended
    const hidePlace = s.phase === 'place' && !ended
    const formation = s.formation.map((f, i) =>
      (hidePick || hidePlace) && f !== null && i !== viewer ? 'hidden' : f) as View['formation']
    const team = s.team.map((t, i) => (hidePick && t !== null && i !== viewer ? 'hidden' : t)) as View['team']
    return { ...s, formation, team }
  },
}
