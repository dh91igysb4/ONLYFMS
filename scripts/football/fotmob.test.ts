// FotMob 스쿼드로 지금 시즌 소속 채우기 (fotmob.ts)
import { describe, expect, test } from 'vitest'
import { fotmobRows, nameTokens, samePerson } from './fotmob.ts'

const P = (id: string, birth: string, ...names: string[]) => ({ id, birth_date: birth, names: new Set(names.flatMap((n) => [...nameTokens(n)])) })

describe('samePerson', () => {
  test('needs_same_birthday_and_two_name_words', () => {
    expect(samePerson('Sven Ulreich', '1988-08-03', P('Q1', '1988-08-03', 'Sven Ulreich'))).toBe(true)
    expect(samePerson('Endrick', '2006-07-21', P('Q2', '2006-07-21', 'Endrick', 'Endrick Felipe Moreira de Sousa'))).toBe(true)
    // 맨시티 'Diego Fernández' ↔ 같은 생일 근처 스페인 하부 리그 'Diego Fernández Navarro'가 아닌 다른 사람: 생일이 다르면 아니다
    expect(samePerson('Diego Fernández', '2006-01-01', P('Q3', '2006-01-02', 'Diego Fernández Navarro'))).toBe(false)
    expect(samePerson('Lee Marshall', '2003-01-01', P('Q4', '2003-01-01', 'Lee Smith'))).toBe(false)
  })
})

describe('fotmobRows', () => {
  const players = [P('Q1', '1988-08-03', 'Sven Ulreich'), P('Q2', '2006-07-21', 'Endrick'), P('Q5', '2000-01-01', 'Ada Bee'), P('Q6', '2000-01-01', 'Ada Bee Cee')]
  const squads = [{ team_id: 'QBAY', club: 'Bayern München', players: [
    { id: 11, name: 'Sven Ulreich', dateOfBirth: '1988-08-03' },
    { id: 12, name: 'Endrick', dateOfBirth: '2006-07-21' },
    { id: 13, name: 'Ada Bee', dateOfBirth: '2000-01-01' }, // DB에 같은 사람 후보가 둘이면 건너뛴다
    { id: 14, name: 'Vincent Kompany', dateOfBirth: '1986-04-10', role: { fallback: 'Coach' } },
  ] }]
  test('adds_current_season_spell_only_when_no_membership', () => {
    const rows = fotmobRows({ squads, players, hasSeason: new Set(['Q2']), season: 2026, fetched: '2026-10-31' })
    expect(rows).toEqual([{
      action: 'add', player_id: 'Q1', team_id: 'QBAY', source_ref: '', start_date: '2026', end_date: '', loan: 'false',
      source_url: 'https://www.fotmob.com/players/11', note: 'Sven Ulreich · FotMob Bayern München 스쿼드 (2026-10-31)',
    }])
  })
})
