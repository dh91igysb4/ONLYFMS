// 학교 캠퍼스 3D 로직. 판정할 것이 없는 둘러보기라 「끝내기」(give_up)만 받고 점수는 늘 0이다.
// 순수 함수만, 외부 의존 없음 (Deno 호환).
import type { Ctx, GameLogic, PlatformAction } from '../types.ts'

export type Puzzle = { seed: number }
export type State = { done: boolean }
export type PublicState = { done: boolean }

export const logic: GameLogic<Puzzle, PlatformAction, State, PublicState> = {
  version: 1,

  pickPuzzle(rng) {
    return { seed: Math.floor(rng() * 2147483647) }
  },

  puzzleKey(puzzle) {
    return String(puzzle.seed)
  },

  initState(_puzzle, _ctx: Ctx) {
    return { done: false }
  },

  apply(_puzzle, state, action, _ctx: Ctx) {
    if (state.done) return { error: 'finished' }
    if (action?.type === 'give_up') return { state: { done: true } }
    return { error: 'invalid_input' }
  },

  isFinished(state) {
    return state.done
  },

  score() {
    return 0
  },

  actionCount() {
    return 0
  },

  publicState(state) {
    return { done: state.done }
  },

  reveal() {
    return null
  },
}
