import { describe, expect, it } from 'vitest'
import { isPatronTitle, LAMP_NEED, PATRON_TITLES, patronTitleOk, VEST_NEED } from './patron.ts'

describe('후원 칭호 문턱', () => {
  it('문턱 경계', () => {
    expect(patronTitleOk('patron-1', 49_999)).toBe(false)
    expect(patronTitleOk('patron-1', 50_000)).toBe(true)
    expect(patronTitleOk('patron-3', 999_999)).toBe(false)
    expect(patronTitleOk('patron-3', 1_000_000)).toBe(true)
    expect(patronTitleOk('a-dex', 9e9)).toBe(false)
  })
  it('표와 상수', () => {
    expect(PATRON_TITLES.map((t) => [t.id, t.need, t.title])).toEqual([
      ['patron-1', 50_000, '마을 후원자'], ['patron-2', 300_000, '마을의 기둥'], ['patron-3', 1_000_000, '펨타듀의 은인'],
    ])
    expect([LAMP_NEED, VEST_NEED]).toEqual([100_000, 500_000])
    expect(isPatronTitle('patron-2')).toBe(true)
    expect(isPatronTitle('a-dex')).toBe(false)
  })
})
