import { describe, expect, test } from 'vitest'
import { AIM_BY_LEVEL, kitsFor, PULL_BY_LEVEL, teamById, TEAMS, TIME_BY_LEVEL, DEFAULT_TEAM } from './teams.ts'
import { PULL_MAX } from './physics.ts'

describe('teams', () => {
  test('table_shape_and_balance', () => {
    expect(TEAMS.length).toBe(13)
    expect(new Set(TEAMS.map((t) => t.id)).size).toBe(TEAMS.length)
    for (const t of TEAMS) {
      for (const v of [t.aim, t.power, t.time]) expect(v >= 1 && v <= 5).toBe(true)
      // 능력치 합이 같아 한 팀이 압도하지 않는다
      expect(t.aim + t.power + t.time, t.id).toBe(9)
      for (const k of [t.home, t.away]) for (const c of [k.main, k.trim, k.number]) expect(c).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(teamById(DEFAULT_TEAM)).toMatchObject({ aim: 3, power: 3, time: 3 })
  })

  test('levels_are_narrow_and_level3_is_v2', () => {
    // 사용자: 차이가 너무 심하지 않게, 다들 기본은 하도록
    expect(PULL_BY_LEVEL[2]).toBe(PULL_MAX)
    expect(PULL_BY_LEVEL[4] / PULL_BY_LEVEL[0]).toBeLessThan(1.25)
    expect(TIME_BY_LEVEL[0]).toBeGreaterThanOrEqual(0.8)
    expect(AIM_BY_LEVEL[0]).toBeGreaterThanOrEqual(AIM_BY_LEVEL[2] * 0.75)
  })

  test('kit_clash_uses_away', () => {
    const bra = teamById('bra')
    const esp = teamById('esp')
    const kor = teamById('kor')
    expect(kitsFor(bra, bra)).toEqual([bra!.home, bra!.away])
    // 빨강끼리는 좌석 1이 원정
    expect(kitsFor(esp, kor)).toEqual([esp!.home, kor!.away])
    expect(kitsFor(bra, kor)).toEqual([bra!.home, kor!.home])
    expect(kitsFor(null, kor)).toEqual([null, kor!.home])
  })
})
