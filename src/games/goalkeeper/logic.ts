// 골키퍼 로직. 순수 함수만, 외부 의존 없음(Deno 호환), 삼각함수 없음.
// 판은 씨앗의 함수이고(공격 20개의 키커 자리·슛 종류·힘), 화면은 60Hz 걸음마다 키퍼 입력만 넘긴다:
// { type: 'a', d: [mx, mz, up, f, n, …] } (같은 입력이 n걸음 이어진 런-길이). 시뮬레이션은 sim.ts.
import type { Ctx, GameLogic, PlatformAction } from '../types.ts'
import { MAX_TICKS } from './constants.ts'
import { cloneState, DISTS, initState, scoreOf, step } from './sim.ts'
import type { Dist, State } from './sim.ts'

/** dist가 없는 옛 판(v1)은 mix */
export type Puzzle = { seed: string; dist?: Dist }
export type Action = { type: 'a'; d: number[] } | { type: 'end' }
export type PublicState = State
export type { State }

const ERR_INPUT = 'invalid_input'
const ERR_DONE = 'finished'
const hex8 = (n: number): string => (n >>> 0).toString(16).padStart(8, '0')
const isInt = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi

const distOf = (v: unknown): Dist => (DISTS.includes(v as Dist) ? (v as Dist) : 'mix')

/** 입력 묶음 하나의 걸음 상한(화면은 1초쯤마다 보낸다) */
export const MAX_TICKS_PER_ACTION = 1200

export const logic: GameLogic<Puzzle, Action, State, PublicState> = {
  // v2: 슈팅 거리 옵션 dist(2026-12-16). mix는 v1 판과 같다
  version: 2,

  pickPuzzle(rng, options) {
    let seed = ''
    for (let k = 0; k < 4; k++) seed += hex8(Math.floor(rng() * 4294967296))
    return { seed, dist: distOf(options?.dist) }
  },

  puzzleKey(puzzle) {
    const d = distOf(puzzle.dist)
    return d === 'mix' ? puzzle.seed : `${puzzle.seed}:${d}`
  },

  initState(puzzle, _ctx: Ctx) {
    return initState(puzzle.seed, distOf(puzzle.dist))
  },

  apply(_puzzle, state, action: Action | PlatformAction, _ctx: Ctx) {
    if (state.done) return { error: ERR_DONE }
    switch (action?.type) {
      case 'give_up':
      case 'end':
        return { state: { ...state, done: true } }
      case 'a': {
        const d = (action as { d: unknown }).d
        if (!Array.isArray(d) || d.length === 0 || d.length % 5 !== 0) return { error: ERR_INPUT }
        let total = 0
        for (let i = 0; i < d.length; i += 5) {
          if (!isInt(d[i], -100, 100) || !isInt(d[i + 1], -100, 100) || !isInt(d[i + 2], 0, 100) || !isInt(d[i + 3], 0, 3) || !isInt(d[i + 4], 1, MAX_TICKS_PER_ACTION)) {
            return { error: ERR_INPUT }
          }
          total += d[i + 4]
        }
        if (total > MAX_TICKS_PER_ACTION || state.tick + total > MAX_TICKS) return { error: ERR_INPUT }
        const s = cloneState(state)
        for (let i = 0; i < d.length && !s.done; i += 5) {
          const inp = { mx: d[i], mz: d[i + 1], up: d[i + 2], f: d[i + 3] }
          for (let j = 0; j < d[i + 4] && !s.done; j++) step(s, inp)
        }
        return { state: s }
      }
      default:
        return { error: ERR_INPUT }
    }
  },

  isFinished(state) {
    return state.done
  },

  score(state) {
    return scoreOf(state)
  },

  actionCount(state) {
    return state.results.length
  },

  publicState(state) {
    return state
  },

  reveal() {
    return null
  },
}
