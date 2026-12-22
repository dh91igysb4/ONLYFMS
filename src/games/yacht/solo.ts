import { rngFromSeed } from '../../shared/rng.ts'
import type { GameLogic } from '../types.ts'
import { logic, type YAction, type YState } from './logic.ts'
import { CATEGORIES, total } from './scoring.ts'

/** 상단 105 + 보너스 35 + 하단 235 + 추가 요트 12회 */
export const SCORE_MAX = 1575

type SoloPuzzle = { seed: number[] }
type SoloState = { board: YState; rollCount: number; quit: boolean }

export function freshSolo(): YState {
  return logic.init(() => 0, {})
}

function finished({ board, quit }: SoloState) {
  return quit || CATEGORIES.every((category) => board.sheets[0][category] !== undefined)
}

export const soloLogic: GameLogic<SoloPuzzle, YAction, SoloState, YState> = {
  version: 1,

  // 공용 난수기의 16바이트 중 마지막 한 바이트는 굴림 번호(한 판 최대 39회)로 쓴다.
  pickPuzzle: (rng) => ({ seed: Array.from({ length: 15 }, () => Math.floor(rng() * 256)) }),
  puzzleKey: ({ seed }) => seed.join('-'),
  initState: () => ({ board: freshSolo(), rollCount: 0, quit: false }),

  apply(puzzle, state, action) {
    if (finished(state)) return { error: 'finished' }
    if (action?.type === 'give_up') return { state: { ...state, quit: true } }

    const rng = rngFromSeed(Uint8Array.of(...puzzle.seed, state.rollCount))
    const result = logic.apply(state.board, 0, action, rng)
    if ('error' in result) return result

    // 대전과 같은 굴림·채점을 거치되, 기록 후에도 0번 좌석에서 다음 턴을 시작한다.
    const board = { ...result.state, seat: 0 as const }
    const rollCount = state.rollCount + (action.type === 'roll' ? 1 : 0)
    return { state: { board, rollCount, quit: false } }
  },

  isFinished: finished,
  score: ({ board, quit }) => quit ? 0 : Math.min(SCORE_MAX, total(board.sheets[0], board.bonus[0])),
  actionCount: (state) => state.rollCount,
  publicState: (state) => structuredClone(state.board),
  reveal: () => null,
}
