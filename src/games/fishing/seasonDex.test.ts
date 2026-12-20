// 계절 도감(v54): 제철 어종 목록·주마다 새로 시작·완성 횟수·칭호·꾸미기·세이브 읽기.
import { describe, expect, it } from 'vitest'
import { SEASON_ANCHOR_MS, seasonAt, seasonOfWeek, seasonWeek, seasonWeekEnd, type Season } from './clock.ts'
import { SPECIES } from './data.ts'
import { DECOS } from './deco.ts'
import {
  SEASON_DECOS, SEASON_DEX, SEASON_LIST, SEASON_TITLES, migrateSeasonDex, newSeasonDex, progressSeasonDex, seasonDecoOk, seasonDexNow,
  seasonOfDeco, seasonTitleOk, seasonTitleText,
} from './seasonDex.ts'
import type { GoalEvent } from './stats.ts'

const WEEK = 604_800_000
/** 계절 s인 주(0주 = 봄)의 가운데 시각 */
const at = (s: Season, cycle = 0) => SEASON_ANCHOR_MS + (cycle * 4 + SEASON_LIST.indexOf(s)) * WEEK + WEEK / 2
const fish = (species: string, season: Season): GoalEvent => ({
  k: 'catch', species, sizeCm: 10, perfect: false, area: 'village', spot: 'pier', cond: { gameMinute: 600, gameDay: 1, season, weather: 'sun' },
  research: false, potion: false, bagFull: false, bagCap: 20,
})

describe('제철 어종 목록', () => {
  it('계절마다 전설·신화가 아닌 한두 계절·세 계절 어종이고, 네 계절 모두 나오는 어종은 없다', () => {
    expect(SEASON_LIST.map((s) => SEASON_DEX[s].length)).toEqual([18, 22, 23, 16])
    for (const s of SEASON_LIST) {
      for (const id of SEASON_DEX[s]) {
        const sp = SPECIES.find((x) => x.id === id)!
        expect(sp.rarity, id).not.toMatch(/legend|mythic/)
        expect(sp.seasons, id).toContain(s)
        expect(sp.seasons!.length, id).toBeLessThan(4)
      }
    }
    expect(SEASON_DEX.winter).toContain('arowana')
  })
  it('주 번호·계절·끝 시각은 clock의 계절과 같다', () => {
    for (const s of SEASON_LIST) {
      const t = at(s, 3)
      expect(seasonOfWeek(seasonWeek(t))).toBe(s)
      expect(seasonAt(t)).toBe(s)
      expect(seasonWeekEnd(seasonWeek(t))).toBe(t + WEEK / 2)
    }
    expect(seasonOfWeek(-1)).toBe('winter')
  })
})

describe('계절 도감 진행', () => {
  const list = SEASON_DEX.summer
  const now = at('summer')
  it('지금 계절 어종만, 같은 어종은 한 번만 센다(다른 계절 포획·다른 계절 조건·놓침은 무시)', () => {
    const r = progressSeasonDex(newSeasonDex(), [fish(list[0], 'summer'), fish(list[0], 'summer'), fish(SEASON_DEX.winter[0], 'summer'), fish(list[1], 'spring'), { k: 'miss' }], now)
    expect(r.added).toEqual([list[0]])
    expect(r.cleared).toBeNull()
    expect(r.dex).toEqual({ week: seasonWeek(now), caught: [list[0]], clears: {} })
    const again = progressSeasonDex(r.dex, [fish(list[0], 'summer')], now)
    expect(again.added).toEqual([])
    expect(again.dex).toBe(r.dex)
  })
  it('모두 낚는 순간 그 계절 완성 횟수 +1, 그 주에 더 낚아도 다시 오르지 않는다', () => {
    const r = progressSeasonDex(newSeasonDex(), list.map((id) => fish(id, 'summer')), now)
    expect(r.cleared).toBe('summer')
    expect(r.dex.clears).toEqual({ summer: 1 })
    expect(seasonDexNow(r.dex, now)).toMatchObject({ season: 'summer', done: true })
    expect(progressSeasonDex(r.dex, list.map((id) => fish(id, 'summer')), now).cleared).toBeNull()
  })
  it('주가 바뀌면 빈 진행으로 다시 시작하고 완성 횟수는 남는다. 같은 계절이 4주 뒤 돌아오면 또 완성할 수 있다', () => {
    const first = progressSeasonDex(newSeasonDex(), list.map((id) => fish(id, 'summer')), now).dex
    const autumn = at('autumn')
    expect(seasonDexNow(first, autumn)).toEqual({ week: seasonWeek(autumn), season: 'autumn', caught: [], done: false })
    const a = progressSeasonDex(first, [fish(SEASON_DEX.autumn[0], 'autumn')], autumn).dex
    expect(a).toEqual({ week: seasonWeek(autumn), caught: [SEASON_DEX.autumn[0]], clears: { summer: 1 } })
    const next = at('summer', 1)
    const r = progressSeasonDex(a, list.map((id) => fish(id, 'summer')), next)
    expect(r.cleared).toBe('summer')
    expect(r.dex.clears).toEqual({ summer: 2 })
  })
  it('월요일 0시를 넘겨 끝난 낚시(던질 때 계절이 지난 주 계절)는 새 주에 세지 않는다', () => {
    const autumn = at('autumn')
    expect(progressSeasonDex(newSeasonDex(), [fish(list[0], 'summer')], autumn).added).toEqual([])
  })
})

describe('보상: 칭호·꾸미기', () => {
  it('계절 칭호 넷, 그 계절을 한 번 완성해야 고를 수 있다', () => {
    expect(SEASON_TITLES.map((t) => t.title)).toEqual(['봄의 낚시꾼', '여름의 낚시꾼', '가을의 낚시꾼', '겨울의 낚시꾼'])
    expect(seasonTitleOk(newSeasonDex(), 'season-winter')).toBe(false)
    expect(seasonTitleOk({ ...newSeasonDex(), clears: { winter: 1 } }, 'season-winter')).toBe(true)
    expect(seasonTitleOk({ ...newSeasonDex(), clears: { winter: 1 } }, 'season-spring')).toBe(false)
    expect(seasonTitleOk(undefined, 'a-dex')).toBe(false)
    expect(seasonTitleText('season-autumn')).toBe('가을의 낚시꾼')
    expect(seasonTitleText('a-dex')).toBeNull()
  })
  it('계절 꾸미기 넷은 꾸미기 목록에 있고 그 계절을 완성해야 만든다. 다른 꾸미기는 늘 된다', () => {
    for (const s of SEASON_LIST) {
      const id = SEASON_DECOS[s]
      expect(DECOS.some((d) => d.id === id), id).toBe(true)
      expect(seasonOfDeco(id)).toBe(s)
      expect(seasonDecoOk(newSeasonDex(), id)).toBe(false)
      expect(seasonDecoOk({ ...newSeasonDex(), clears: { [s]: 1 } }, id)).toBe(true)
    }
    expect(seasonOfDeco('lamp')).toBeNull()
    expect(seasonDecoOk(undefined, 'lamp')).toBe(true)
  })
})

describe('세이브 읽기', () => {
  it('모양이 틀리면 새 도감, 그 주 계절 어종이 아닌 것·중복·이상한 횟수는 버린다', () => {
    expect(migrateSeasonDex(undefined)).toEqual(newSeasonDex())
    expect(migrateSeasonDex({ week: 'x' })).toEqual(newSeasonDex())
    expect(migrateSeasonDex({ week: 1.5, caught: [] })).toEqual(newSeasonDex())
    const week = seasonWeek(at('summer'))
    const ok = SEASON_DEX.summer[0]
    expect(migrateSeasonDex({ week, caught: [ok, ok, SEASON_DEX.winter[0], 3], clears: { summer: 2, autumn: -1, winter: 1.5, spring: 'a' } }))
      .toEqual({ week, caught: [ok], clears: { summer: 2 } })
    expect(migrateSeasonDex({ week, caught: 'x', clears: [] })).toEqual({ week, caught: [], clears: {} })
  })
})
