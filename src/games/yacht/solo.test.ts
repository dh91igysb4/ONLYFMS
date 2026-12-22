import { describe, expect, test, vi } from 'vitest'
import type { YAction } from './logic.ts'
import { CATEGORIES, type Category, total } from './scoring.ts'
import { freshSolo, playSolo, soloComplete } from './solo.ts'

const roll = (...keep: number[]): YAction => ({ type: 'roll', keep })
const score = (category: Category): YAction => ({ type: 'score', category })
const six = () => 0.99

describe('yacht solo', () => {
  test('keeps dice across rerolls and starts a fresh turn on the same seat after scoring', () => {
    const start = freshSolo()
    const first = playSolo(start, roll(), () => 0)
    const rng = vi.fn(six)
    const second = playSolo(first, roll(4, 1), rng)
    expect(rng).toHaveBeenCalledTimes(3)
    expect(second).toMatchObject({ dice: [6, 1, 6, 6, 1], kept: [1, 4], rolls: 2 })
    expect(first.dice).toEqual([1, 1, 1, 1, 1])

    const recorded = playSolo(second, score('choice'), rng)
    expect(recorded).toEqual({
      ...start,
      sheets: [{ choice: 20 }, {}],
      last: { seat: 0, category: 'choice' },
    })
    const next = playSolo(recorded, roll(), rng)
    expect(next).toMatchObject({ seat: 0, rolls: 1, kept: [], last: recorded.last })
    expect(playSolo(next, score('choice'), rng)).toBe(next)
    expect(start).toEqual(freshSolo())
  })

  test('invalid actions and a fourth roll preserve state and consume no randomness', () => {
    const rng = vi.fn(six)
    const start = freshSolo()
    expect(playSolo(start, score('aces'), rng)).toBe(start)
    expect(playSolo(start, roll(0), rng)).toBe(start)
    const first = playSolo(start, roll(), six)
    expect(playSolo(first, roll(1, 1), rng)).toBe(first)
    expect(playSolo(first, roll(5), rng)).toBe(first)
    const third = playSolo(playSolo(first, roll(), six), roll(), six)
    expect(third.rolls).toBe(3)
    expect(playSolo(third, roll(), rng)).toBe(third)
    expect(rng).not.toHaveBeenCalled()
  })

  test('honors the forced joker slot, then awards joker points and extra yacht bonuses', () => {
    const yacht = playSolo(playSolo(freshSolo(), roll(), six), score('yacht'), six)
    const second = playSolo(yacht, roll(), six)
    expect(playSolo(second, score('fullHouse'), six)).toBe(second)
    const forced = playSolo(second, score('sixes'), six)
    expect(forced.bonus).toEqual([100, 0])
    const third = playSolo(playSolo(forced, roll(), six), score('fullHouse'), six)
    expect(third.sheets).toEqual([{ yacht: 50, sixes: 30, fullHouse: 25 }, {}])
    expect(third.bonus).toEqual([200, 0])
    expect(total(third.sheets[0], third.bonus[0])).toBe(305)
  })

  test('ends after 13 slots including a final zero, with upper bonus and no opponent turns', () => {
    let state = freshSolo()
    for (const [i, category] of CATEGORIES.entries()) {
      expect(soloComplete(state)).toBe(false)
      // 상단은 각 숫자 5개씩, 하단은 1·2·3·4·5.
      let die = 0
      const rng = () => (i < 6 ? i : die++) / 6
      state = playSolo(state, roll(), rng)
      state = playSolo(state, score(category), rng)
      expect(state.seat).toBe(0)
      expect(state.last).toEqual({ seat: 0, category })
      expect(state.sheets[1]).toEqual({})
      expect(state.bonus).toEqual([0, 0])
    }
    expect(soloComplete(state)).toBe(true)
    expect(state.sheets[0].yacht).toBe(0)
    expect(total(state.sheets[0], state.bonus[0])).toBe(105 + 35 + 15 + 30 + 40)
    const rng = vi.fn(six)
    expect(playSolo(state, roll(), rng)).toBe(state)
    expect(playSolo(state, score('choice'), rng)).toBe(state)
    expect(rng).not.toHaveBeenCalled()
    expect(soloComplete(freshSolo())).toBe(false)
  })
})
