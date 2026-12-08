// 네온 라이더 게임 로직. 시뮬(sim.ts)을 플랫폼 GameLogic 약속으로 감싼다. 시간은 ctx가 아니라 틱으로 센다.
// 순수 함수만, 외부 의존 없음 (Deno 호환).
import type { Ctx, GameLogic, PlatformAction } from '../types.ts'
import { carById } from './cars.ts'
import { getCourse } from './course.ts'
import { decodeHold } from './input.ts'
import { initSim, scoreOf, step } from './sim.ts'
import type { SimState } from './sim.ts'

export type Puzzle = { seed: string; car?: string }
export type State = { seed: string; sim: SimState }
export type Action = { type: 'i'; d: number[] }
export type PublicState = State

const ERR_INPUT = 'invalid_input'
const ERR_DONE = 'finished'

const hex8 = (n: number): string => (n >>> 0).toString(16).padStart(8, '0')

export const logic: GameLogic<Puzzle, Action, State, PublicState> = {
  version: 10,

  pickPuzzle(rng, options) {
    let seed = ''
    for (let k = 0; k < 4; k++) seed += hex8(Math.floor(rng() * 4294967296))
    return { seed, car: carById(options?.car).id }
  },

  puzzleKey(puzzle) {
    return puzzle.seed
  },

  initState(puzzle, _ctx: Ctx) {
    return { seed: puzzle.seed, sim: initSim(getCourse(puzzle.seed), puzzle.car) }
  },

  apply(_puzzle, state, action: Action | PlatformAction, _ctx: Ctx) {
    if (state.sim.dead !== null) return { error: ERR_DONE }
    switch (action?.type) {
      case 'give_up':
        return { state: { seed: state.seed, sim: { ...state.sim, dead: 'give_up' } } }
      case 'i': {
        const holds = decodeHold((action as Action).d)
        if (holds === null) return { error: ERR_INPUT }
        const course = getCourse(state.seed)
        let sim = state.sim
        for (const h of holds) {
          sim = step(sim, h, course)
          if (sim.dead !== null) break
        }
        return { state: { seed: state.seed, sim } }
      }
      default:
        return { error: ERR_INPUT }
    }
  },

  isFinished(state) {
    return state.sim.dead !== null
  },

  score(state) {
    return scoreOf(state.sim)
  },

  actionCount(state) {
    return state.sim.tick
  },

  publicState(state) {
    return state
  },

  reveal() {
    return null
  },
}
