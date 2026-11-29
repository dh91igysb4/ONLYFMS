// 빠진 경력 찾기 (gaps.ts)
import { describe, expect, test } from 'vitest'
import { findGaps, sameSpellAtOtherClub, singleYearDates, squadPlayerTitles, staleOpenSpells, statsSeasons, wikiUrl } from './gaps.ts'

const POOL = new Set(['Q18741', 'Q495299', 'Q81888'])
const base = {
  player: 'Q20737387', name: 'Davinson Sánchez', title: 'Davinson Sánchez', pool: POOL, from: 1987, now: 2026,
  stints: [
    { team: 'Q81888', from: 2016, to: 2017, loan: false },
    { team: 'Q18741', from: 2017, to: 2023, loan: false },
    { team: 'Q495299', from: 2023, to: null, loan: false },
    { team: 'Q999', from: 2013, to: 2016, loan: false },
  ],
}

describe('findGaps', () => {
  test('no_spells_gives_add_rows_for_pool_clubs_only', () => {
    const r = findGaps({ ...base, spells: [] })
    expect(r.map((x) => [x.team_id, x.start_date, x.end_date])).toEqual([['Q81888', '2016', '2017'], ['Q18741', '2017', '2023'], ['Q495299', '2023', '']])
    expect(r[0]).toEqual({
      action: 'add', player_id: 'Q20737387', team_id: 'Q81888', source_ref: '', start_date: '2016', end_date: '2017', loan: 'false',
      source_url: 'https://en.wikipedia.org/wiki/Davinson_S%C3%A1nchez', note: 'Davinson Sánchez · 위키백과 정보상자',
    })
  })
  test('overlapping_existing_spell_is_not_a_gap', () => {
    const r = findGaps({ ...base, spells: [{ team_id: 'Q18741', start_date: '2017-08-23', end_date: '' }, { team_id: 'Q81888', start_date: '2016', end_date: '2017' }] })
    expect(r.map((x) => x.team_id)).toEqual(['Q495299'])
  })
  test('second_stint_at_same_club_is_a_gap', () => {
    const r = findGaps({ ...base, stints: [{ team: 'Q18741', from: 2008, to: 2010, loan: false }, { team: 'Q18741', from: 2015, to: 2016, loan: true }], spells: [{ team_id: 'Q18741', start_date: '2008', end_date: '2010' }] })
    expect(r.map((x) => [x.start_date, x.loan])).toEqual([['2015', 'true']])
  })
  test('stint_before_from_year_is_ignored', () => {
    expect(findGaps({ ...base, stints: [{ team: 'Q18741', from: 1980, to: 1986, loan: false }], spells: [] })).toEqual([])
  })
  test('wiki_url', () => {
    expect(wikiUrl("N'Golo Kanté")).toBe('https://en.wikipedia.org/wiki/N%27Golo_Kant%C3%A9')
  })
})

describe('squadPlayerTitles', () => {
  test('reads_fs_player_links_with_and_without_label', () => {
    const t = `==Players==
{{Fs start}}
{{Fs player|no=1|nat=ITA|pos=GK|name=[[Gianluigi Donnarumma]]}}
{{Fs player|no=27|nat=USA|pos=MF|name=[[Brenden Aaronson|Aaronson]]|other=vice-captain}}
{{fs player | no = 5 | nat = NOR | pos = DF | name = [[Kristoffer Ajer]] }}
{{Fs player|no=30|nat=ENG|pos=GK|name=Youth Keeper}}
{{Fs end}}
{{Football squad player|no=9|nat=ESP|pos=FW|name=[[Carlos Espí (footballer)|Carlos Espí]]}}`
    expect(squadPlayerTitles(t)).toEqual(['Gianluigi Donnarumma', 'Brenden Aaronson', 'Kristoffer Ajer', 'Carlos Espí (footballer)'])
  })
  test('dedupes_and_ignores_other_templates', () => {
    expect(squadPlayerTitles('{{Fs player|name=[[A B]]}}{{Fs player|name=[[A B]]}}{{Infobox football club|name=[[X]]}}')).toEqual(['A B'])
  })
})

describe('staleOpenSpells', () => {
  const who = { player: 'Q72603655', name: 'Amad Diallo', title: 'Amad Diallo', now: 2026 }
  test('closes_open_loan_that_infobox_ended', () => {
    // 위키데이터 선덜랜드 임대가 열린 채라 2026시즌에도 선덜랜드 소속으로 잡혔다
    const r = staleOpenSpells({
      ...who,
      stints: [{ team: 'Q18656', from: 2021, to: null, loan: false }, { team: 'Q1', from: 2022, to: 2023, loan: true }],
      spells: [{ team_id: 'Q18656', start_date: '2021-01-05', end_date: '', source_ref: 'Q72603655-a' }, { team_id: 'Q1', start_date: '2022-08-01', end_date: '', source_ref: 'Q72603655-b' }],
    })
    expect(r).toEqual([{
      action: 'fix', player_id: 'Q72603655', team_id: '', source_ref: 'Q72603655-b', start_date: '', end_date: '2023', loan: '',
      source_url: 'https://en.wikipedia.org/wiki/Amad_Diallo', note: 'Amad Diallo · 위키백과 정보상자 (열린 경력 닫기)',
    }])
  })
  test('open_spell_with_open_stint_or_unknown_team_is_left_alone', () => {
    expect(staleOpenSpells({ ...who, stints: [{ team: 'Q1', from: 2022, to: null, loan: false }], spells: [{ team_id: 'Q1', start_date: '2022', end_date: '', source_ref: 'x' }] })).toEqual([])
    expect(staleOpenSpells({ ...who, stints: [{ team: 'Q2', from: 2022, to: null, loan: false }], spells: [{ team_id: 'Q1', start_date: '2022', end_date: '', source_ref: 'x' }] })).toEqual([])
  })
  test('keeps_open_when_loan_then_permanent_at_same_club', () => {
    // 엠레 잔: 도르트문트 2020 임대(끝남) → 2020– 완전 이적. 열린 완전 이적 경력을 닫으면 안 된다
    const stints = [{ team: 'Q41420', from: 2020, to: 2020, loan: true }, { team: 'Q41420', from: 2020, to: null, loan: false }]
    expect(staleOpenSpells({ ...who, stints, spells: [{ team_id: 'Q41420', start_date: '2020', end_date: '', source_ref: 'x' }] })).toEqual([])
  })
  test('picks_the_stint_matching_the_spell_start_when_club_appears_twice', () => {
    const stints = [{ team: 'Q1', from: 2010, to: 2012, loan: false }, { team: 'Q1', from: 2019, to: null, loan: false }]
    expect(staleOpenSpells({ ...who, stints, spells: [{ team_id: 'Q1', start_date: '2019-07-01', end_date: '', source_ref: 'x' }] })).toEqual([])
    expect(staleOpenSpells({ ...who, stints, spells: [{ team_id: 'Q1', start_date: '2010', end_date: '', source_ref: 'x' }] }).map((x) => x.end_date)).toEqual(['2012'])
  })
})

describe('sameSpellAtOtherClub', () => {
  const nation = new Map([['QA', 'BE'], ['QB', 'BE'], ['QC', 'NL']])
  const db = [{ player_id: 'P', team_id: 'QA', start_date: '2017', end_date: '2018' }]
  test('renamed_club_with_identical_years_is_the_same_spell', () => {
    expect(sameSpellAtOtherClub({ player_id: 'P', team_id: 'QB', start_date: '2017', end_date: '2018' }, db, nation, 2026)).toBe(true)
  })
  test('other_years_or_other_country_or_other_player_are_new', () => {
    expect(sameSpellAtOtherClub({ player_id: 'P', team_id: 'QB', start_date: '2018', end_date: '2019' }, db, nation, 2026)).toBe(false)
    expect(sameSpellAtOtherClub({ player_id: 'P', team_id: 'QC', start_date: '2017', end_date: '2018' }, db, nation, 2026)).toBe(false)
    expect(sameSpellAtOtherClub({ player_id: 'X', team_id: 'QB', start_date: '2017', end_date: '2018' }, db, nation, 2026)).toBe(false)
  })
})

describe('statsSeasons', () => {
  const TABLE = `==Career statistics==
{| class="wikitable" style="text-align:center"
|-
!rowspan="2"|Club!!rowspan="2"|Season!!colspan="3"|League
|-
!Division!!Apps!!Goals
|-
|rowspan="3"|[[Bolton Wanderers F.C.|Bolton Wanderers]]
|[[2010–11 Bolton Wanderers F.C. season|2010–11]]
|[[Premier League]]||1||0
|-
|2011–12||Premier League||10||0
|-
!colspan="2"|Total||11||0
|-
|[[Fiorentina|ACF Fiorentina]]||2013–14||[[Serie A]]||2||0
|-
|[[Sunderland A.F.C.]] (loan)||2014||[[Premier League]]||3||0
|}
{| class="wikitable"
|-
|colspan="3"|[[Cameroon national football team|Cameroon]]
|-
!Year!!Apps!!Goals
|-
|2011||2||0
|}`
  test('reads_club_seasons_with_rowspan_and_links', () => {
    const m = statsSeasons(TABLE)
    expect([...m.get('Bolton Wanderers F.C.')!]).toEqual(['S:2010', 'S:2011'])
    expect([...m.get('Fiorentina')!]).toEqual(['S:2013'])
    expect([...m.get('Sunderland A.F.C.')!]).toEqual(['C:2014'])
    expect(m.has('Cameroon national football team')).toBe(false) // 연도 줄에 링크 칸이 없다
  })
})

describe('singleYearDates', () => {
  test('places_one_year_spell_in_the_right_half_season', () => {
    expect(singleYearDates(2004, new Set(['S:2003']))).toEqual({ start: '2004-01-01', end: '2004-06-30' })
    expect(singleYearDates(2004, new Set(['S:2004']))).toEqual({ start: '2004-07-01', end: '2004-12-31' })
    expect(singleYearDates(2004, new Set(['S:2003', 'S:2004']))).toEqual({ start: '2004-01-01', end: '2004-12-31' })
    expect(singleYearDates(2004, new Set(['C:2004']))).toBeNull()
    expect(singleYearDates(2004, undefined)).toBeNull()
  })
})
