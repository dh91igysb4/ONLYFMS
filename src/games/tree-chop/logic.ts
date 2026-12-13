// 나무 베기(설계: 밸리 벌목 미니게임 v51의 무한 모드). 순수 함수만, 외부 의존 없음 (Deno 호환).
// 판 규칙은 밸리와 같은 `fishing/chopGame.ts`를 쓰고, 판 길이만 안전 상한 RUN_MAX_MS로 늘린다:
// 기력이 줄어드는 속도가 계속 빨라져(버티는 데 필요한 속도 초당 2번 + 10초마다 1번) 기력이 바닥나면 끝난다.
// 점수 = 벤 횟수(상한 SCORE_MAX). 행동은 누른 시각(판 시작부터 ms 정수)과 쪽, 끝을 알리는 시각뿐이라
// 씨앗과 행동 열이 같으면 어디서든 결과가 같다(free_play_logs로 다시 돌려 볼 수 있다).
import type { Ctx, GameLogic, PlatformAction } from '../types.ts'
import { advance, branchAt, newChopSim, press, type ChopSim, type Side } from '../fishing/chopGame.ts'

/** 판 길이 안전 상한(ms). 입력 최소 간격 70ms(초당 14번)로도 약 145초에 기력이 바닥나 닿지 않는다 */
export const RUN_MAX_MS = 180_000
/** 점수 상한. 초당 14번으로 끝까지 버텨도 약 2,000번이라 사람 기록은 닿지 않는다 */
export const SCORE_MAX = 2500

export type Puzzle = { seed: number }
/** p: 시각 t에 s(0 왼쪽·1 오른쪽)를 누름. t: 시각 t까지 시계를 돌림(기력이 바닥났는지 알리기) */
export type Action = { type: 'p'; t: number; s: Side } | { type: 't'; t: number }
export type State = ChopSim & { seed: number; quit: boolean }
export type PublicState = {
  seed: number
  t: number
  /** 기력 × 배율(chopGame 내부 단위). 화면은 같은 sim을 돌려 막대를 그린다 */
  e: number
  cuts: number
  misses: number
  stunUntil: number
  last: number
  over: boolean
}

const ERR_INPUT = '잘못된 입력입니다'
const ERR_DONE = '이미 끝났습니다'

const validT = (t: unknown): t is number => Number.isInteger(t) && (t as number) >= 0 && (t as number) <= RUN_MAX_MS

export const logic: GameLogic<Puzzle, Action, State, PublicState> = {
  version: 1,

  pickPuzzle(rng) {
    return { seed: Math.floor(rng() * 0x7fffffff) }
  },

  puzzleKey(p) {
    return String(p.seed)
  },

  initState(puzzle) {
    // last는 −∞ 대신 유한한 값(상태를 JSON으로 옮겨도 같게)
    return { ...newChopSim(), last: -1_000_000, seed: puzzle.seed, quit: false }
  },

  apply(puzzle, state, action: Action | PlatformAction, _ctx: Ctx) {
    if (state.over) return { error: ERR_DONE }
    switch (action?.type) {
      case 'give_up':
        return { state: { ...state, over: true, quit: true } }
      case 'p': {
        const { t, s } = action as { t: unknown; s: unknown }
        if (!validT(t) || (s !== 0 && s !== 1)) return { error: ERR_INPUT }
        return { state: { ...state, ...press(state, puzzle.seed, t, s, RUN_MAX_MS) } }
      }
      case 't': {
        const { t } = action as { t: unknown }
        if (!validT(t)) return { error: ERR_INPUT }
        return { state: { ...state, ...advance(state, t, RUN_MAX_MS) } }
      }
      default:
        return { error: ERR_INPUT }
    }
  },

  isFinished(state) {
    return state.over
  },

  score(state) {
    return Math.min(SCORE_MAX, state.cuts)
  },

  actionCount(state) {
    return state.misses
  },

  publicState(state) {
    return { seed: state.seed, t: state.t, e: state.e, cuts: state.cuts, misses: state.misses, stunUntil: state.stunUntil, last: state.last, over: state.over }
  },

  reveal() {
    return null
  },
}

/** 화면용: 공개 상태 + 씨앗으로 sim을 다시 만든다 */
export const simOf = (p: PublicState): ChopSim => ({ t: p.t, e: p.e, cuts: p.cuts, misses: p.misses, stunUntil: p.stunUntil, last: p.last, over: p.over })
export { branchAt }
