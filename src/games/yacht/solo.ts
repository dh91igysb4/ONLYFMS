import { logic, type YAction, type YState } from './logic.ts'
import { CATEGORIES } from './scoring.ts'

export function freshSolo(): YState {
  return logic.init(() => 0, {})
}

export function soloComplete(state: YState): boolean {
  return CATEGORIES.every((category) => state.sheets[0][category] !== undefined)
}

/** 굴리기와 채점은 대전 규칙을 그대로 쓰고, 기록 후에도 0번 좌석에서 다음 턴을 시작한다. */
export function playSolo(state: YState, action: YAction, rng: () => number): YState {
  if (soloComplete(state)) return state
  const result = logic.apply(state, 0, action, rng)
  if ('error' in result) return state
  return result.state.seat === 0 ? result.state : { ...result.state, seat: 0 }
}
