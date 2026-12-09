// 펨트랩 서버 판정(설계 §4.1). 판 하나 = 매치 전체. 고르기·배치·달리기는 브라우저끼리 진행하고,
// 서버는 끝에 각자 보낸 최종 점수표를 대조해 과반이 같은 표로 순위를 정한다(과반이 없으면 무효·환불).
// 순수 함수만, 외부 의존 없음(Deno 호환). physics·화면을 import하지 않는다.
import type { MultiLogic, MultiResult } from '../types.ts'

export const MAP_CHOICES = ['quarry', 'canal', 'mine', 'valley', 'bridge', 'peak', 'grove', 'isles', 'rail'] as const
export const GOAL_CHOICES = [30, 50, 70] as const
export const DEFAULT_GOAL = 50
export const MAX_ROUNDS = 20
/** 한 라운드 최대 점수(골인 10 + 첫 골인 2 + 혼자 6 + 함정 6 + 역전 8 + 금화 18, v13). match.ts ROUND_MAX와 같다 */
export const ROUND_MAX = 50
/** ticks = (목표 + TICK_PAD) − 총점. 늘 양수(총점 < 목표 + 라운드 최대) */
export const TICK_PAD = 60

export type TrapReport = { scores: number[]; rounds: number }
export type TrapState = { map: string; goal: number; seed: number; reports: (TrapReport | 'none' | null)[] }
export type TrapView = { map: string; goal: number; seed: number; seats: number }

const sameReport = (a: TrapReport, b: TrapReport) => a.rounds === b.rounds && a.scores.length === b.scores.length && a.scores.every((v, i) => v === b.scores[i])

export const logic: MultiLogic<TrapState, TrapView> = {
  version: 13,
  init(rng, options, seats) {
    const chosen = (MAP_CHOICES as readonly string[]).includes(options.map) ? options.map : null
    const map = chosen ?? MAP_CHOICES[Math.min(MAP_CHOICES.length - 1, Math.floor(rng() * MAP_CHOICES.length))]
    const g = Number(options.goal)
    const goal = (GOAL_CHOICES as readonly number[]).includes(g) ? g : DEFAULT_GOAL
    const seed = Math.min(2 ** 32 - 1, Math.floor(rng() * 2 ** 32))
    return { map, goal, seed, reports: Array.from({ length: seats }, () => null) }
  },
  report(state, seat, payload) {
    const n = state.reports.length
    if (!Number.isInteger(seat) || seat < 0 || seat >= n) return { error: 'bad_seat' }
    if (state.reports[seat] !== null) return { error: 'already_reported' }
    let r: TrapReport | 'none'
    if (payload === 'none') r = 'none'
    else {
      if (typeof payload !== 'object' || payload === null) return { error: 'bad_report' }
      const q = payload as Record<string, unknown>
      const rounds = q.rounds
      if (!Number.isInteger(rounds) || (rounds as number) < 1 || (rounds as number) > MAX_ROUNDS) return { error: 'bad_report' }
      if (!Array.isArray(q.scores) || q.scores.length !== n) return { error: 'bad_report' }
      const cap = ROUND_MAX * (rounds as number)
      if (!q.scores.every((v) => Number.isInteger(v) && v >= 0 && v <= cap)) return { error: 'bad_report' }
      r = { scores: [...(q.scores as number[])], rounds: rounds as number }
    }
    const reports = [...state.reports]
    reports[seat] = r
    return { state: { ...state, reports } }
  },
  reportTimeout() {
    return 'none'
  },
  result(state): MultiResult {
    if (state.reports.some((r) => r === null)) return { over: false }
    const votes = state.reports.filter((r): r is TrapReport => r !== null && r !== 'none')
    if (votes.length === 0) return { over: true, void: true }
    for (const v of votes) {
      const same = votes.filter((w) => sameReport(v, w)).length
      if (same * 2 > votes.length) {
        return { over: true, ticks: v.scores.map((s) => Math.max(1, state.goal + TICK_PAD - s)) }
      }
    }
    return { over: true, void: true }
  },
  view(state) {
    return { map: state.map, goal: state.goal, seed: state.seed, seats: state.reports.length }
  },
}
