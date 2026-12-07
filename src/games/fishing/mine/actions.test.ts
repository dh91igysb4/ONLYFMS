import { describe, expect, it } from 'vitest'
import { newIsle } from '../logic.ts'
import { GEMS, gemWeights } from './data.ts'
import { dig, gemsQuote, sellGems } from './actions.ts'
import { floorRocks } from './floors.ts'
import { newMine } from './state.ts'

describe('mine/actions', () => {
  it('보석 가중치 합계는 3층부터 100', () => {
    for (let f = 3; f <= 15; f++) expect(Object.values(gemWeights(f)).reduce((a, b) => a + b, 0)).toBe(100)
  })
  it('gemsQuote는 종류별 값을 합산하고 읽기만 한다', () => {
    const mine = { ...newMine(), gems: { amethyst: 3, ruby: 2, diamond: 1 } }
    expect(gemsQuote(mine, { amethyst: 3, ruby: 2, diamond: 1 })).toEqual({ pay: 3 * GEMS.amethyst.price + 2 * GEMS.ruby.price + GEMS.diamond.price })
    expect(mine.gems).toEqual({ amethyst: 3, ruby: 2, diamond: 1 })
  })
  it('sellGems는 일부만 팔면 나머지를 남기고, 원본은 바꾸지 않는다', () => {
    const mine = { ...newMine(), gems: { amethyst: 3 } }
    const r = sellGems(mine, { amethyst: 1 }, 1500) as { mine: typeof mine; pay: number }
    expect(r.mine.gems).toEqual({ amethyst: 2 })
    expect(mine.gems).toEqual({ amethyst: 3 })
  })
  it('dig는 실패하면 입력을 바꾸지 않고, 범위 밖 층은 floorRocks에 닿기 전에 막는다', () => {
    const isle = newIsle('crescent')
    const mine = newMine()
    expect(dig(mine, isle, 1, floorRocks(1).find((r) => r.kind === 'rock')!.id, 0, () => 0.5)).toMatchObject({ got: { mat: 'stone', n: 1 } })
    expect(mine.gathered.ids).toEqual([])
    for (const f of [-1, 0, 16, 31, NaN, Infinity, 1e9, null, undefined]) expect(dig(mine, isle, f, 'f1r0', 0, () => 0.5)).toEqual({ error: 'bad_floor' })
  })
})
