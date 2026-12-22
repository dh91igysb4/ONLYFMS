import { describe, expect, test } from 'vitest'
import { rngFromSeed } from '../../shared/rng.ts'
import type { Ctx, PlatformAction } from '../types.ts'
import type { YAction } from './logic.ts'
import { CATEGORIES, type Category } from './scoring.ts'
import { freshSolo, SCORE_MAX, soloLogic as game } from './solo.ts'

const ctx: Ctx = { now: 0, startedAt: 0, deadline: null }
const puzzleFrom = (seed: number) => game.pickPuzzle(rngFromSeed(new Uint8Array(16).fill(seed)), {})
const puzzle = puzzleFrom(7)
const start = () => game.initState(puzzle, ctx)
type State = ReturnType<typeof start>
const roll = (...keep: number[]): YAction => ({ type: 'roll', keep })
const score = (category: Category): YAction => ({ type: 'score', category })

function act(state: State, action: YAction | PlatformAction, p = puzzle, clock = ctx) {
  const result = game.apply(p, state, action, clock)
  if ('error' in result) throw new Error(result.error)
  return result.state
}

describe('yacht solo', () => {
  test('13라운드 완주 후 시드와 행동 기록으로 모든 주사위와 점수를 재현한다', () => {
    const seed = 7
    const log = CATEGORIES.flatMap((c) => [roll(), roll(4, 1), roll(4, 1, 2), score(c)])
    let state = start()
    const history = log.map((action) => {
      expect(game.isFinished(state, ctx)).toBe(false)
      state = act(state, action)
      const view = game.publicState(state)
      expect(view.seat).toBe(0)
      expect(view.sheets[1]).toEqual({})
      expect(view.bonus[1]).toBe(0)
      return view
    })
    expect(game.isFinished(state, ctx)).toBe(true)
    expect(game.actionCount(state)).toBe(39)
    expect(game.publicState(state).sheets[0].yacht).toBe(0)
    expect(game.score(state, ctx)).toBeGreaterThan(0)
    expect(game.apply(puzzle, state, roll(), ctx)).toEqual({ error: 'finished' })
    expect(game.apply(puzzle, state, { type: 'give_up' }, ctx)).toEqual({ error: 'finished' })

    const saved = JSON.parse(JSON.stringify({ seed, log })) as { seed: number; log: YAction[] }
    const p = puzzleFrom(saved.seed)
    expect(game.puzzleKey(p)).toBe(game.puzzleKey(puzzle))
    const other = puzzleFrom(8)
    expect(game.puzzleKey(other)).not.toBe(game.puzzleKey(puzzle))
    expect(act(game.initState(other, ctx), roll(), other).board.dice).not.toEqual(history[0].dice)
    let replay = game.initState(p, ctx)
    saved.log.forEach((action, i) => {
      replay = act(replay, action, p, { ...ctx, now: 5000 * i })
      expect(game.publicState(replay)).toEqual(history[i])
    })
    expect(game.score(replay, ctx)).toBe(game.score(state, ctx))
  })

  test('고정·최근 기록은 대전과 같고, 기권하면 부분 점수로 보상을 받을 수 없다', () => {
    const first = act(start(), roll())
    const second = act(first, roll(4, 1))
    const { dice, kept } = game.publicState(second)
    expect(kept).toEqual([1, 4])
    for (const i of [1, 4]) expect(dice[i]).toBe(first.board.dice[i])
    const points = dice.reduce((sum, n) => sum + n, 0)
    const recorded = act(second, score('choice'))
    const last = { seat: 0, category: 'choice' }
    expect(game.publicState(recorded)).toEqual({ ...freshSolo(), sheets: [{ choice: points }, {}], last })
    const next = act(recorded, roll())
    expect(game.publicState(next).last).toEqual(last)
    expect(game.score(next, ctx)).toBe(points)
    const quit = act(next, { type: 'give_up' })
    expect(game.isFinished(quit, ctx)).toBe(true)
    expect(game.score(quit, ctx)).toBe(0)
    expect(game.actionCount(quit)).toBe(3)
    expect(game.apply(puzzle, quit, score('aces'), ctx)).toEqual({ error: 'finished' })
    expect(game.score(act(start(), { type: 'give_up' }), ctx)).toBe(0)
  })

  test('잘못된 행동이 상태와 다음 굴림을 바꾸거나 임의 점수를 주입할 수 없다', () => {
    const initial = start()
    expect(game.apply(puzzle, initial, score('aces'), ctx)).toEqual({ error: 'roll_first' })
    expect(game.apply(puzzle, initial, roll(0), ctx)).toEqual({ error: 'invalid_keep' })
    const first = act(initial, roll())
    const before = structuredClone(first)
    for (const bad of [null, {}, { type: 'finish', score: 1575 }, roll(1, 1), roll(5), score('bad' as Category)]) {
      expect(game.apply(puzzle, first, bad as YAction, ctx)).toHaveProperty('error')
    }
    const forged = { ...roll(), dice: [6, 6, 6, 6, 6], bonus: [9999, 0], rollCount: 0 }
    const second = act(first, forged)
    expect(second).toEqual(act(before, roll()))
    expect(first).toEqual(before)
    const third = act(second, roll())
    expect(game.apply(puzzle, third, roll(), ctx)).toEqual({ error: 'no_rolls_left' })
    const next = act(act(third, score('choice')), roll())
    expect(game.apply(puzzle, next, score('choice'), ctx)).toEqual({ error: 'category_filled' })
  })

  test('공개 상태는 시드 없는 YState 복사본이며 화면의 변경이 채점에 반영되지 않는다', () => {
    expect(game.publicState(start())).toEqual(freshSolo())
    expect(game.reveal(puzzle)).toBeNull()
    const state = act(start(), roll())
    const view = game.publicState(state)
    view.dice.fill(6)
    view.sheets[0].choice = 9999
    view.bonus[0] = 9999
    expect(game.score(state, ctx)).toBe(0)
    expect(act(state, score('choice'))).toEqual(act(act(start(), roll()), score('choice')))
  })

  test('조커의 강제 상단과 추가 요트 12회를 적용한 최고점은 1575점이다', () => {
    let state = start()
    // 확률에 의존하지 않고 각 기록 직전의 완벽한 굴림을 구성한다.
    const categories: Category[] = ['yacht', ...CATEGORIES.filter((c) => c !== 'yacht')]
    for (const [i, c] of categories.entries()) {
      const rolled = act(state, roll())
      const dice = Array(5).fill(i >= 1 && i <= 6 ? i : 6)
      const yacht = { ...rolled, board: { ...rolled.board, dice } }
      if (i === 1) expect(game.apply(puzzle, yacht, score('fullHouse'), ctx)).toEqual({ error: 'category_not_allowed' })
      state = act(yacht, score(c))
    }
    expect(game.publicState(state).bonus).toEqual([1200, 0])
    expect(game.score(state, ctx)).toBe(1575)
    expect(SCORE_MAX).toBe(1575)
  })
})
