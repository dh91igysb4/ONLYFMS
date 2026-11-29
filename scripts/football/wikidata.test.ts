import { expect, test } from 'vitest'
import { LEAGUES } from './leagues.ts'
import {
  applyLeagueNations, applyNamesEn, applyNamesKo, buildAliases, buildCaps, buildNations, buildPlayers, buildSeasons, buildSpells, buildTeams, coverage, currentSeason, dateOf,
  flat, footOf, isYouthOrReserve, mergeLegends, qLeagueClubs, mergeTeamComps, parseCsv, pickNation, popularity, positionLabels, positionOf, qOccupation, qPlayersAtTeams, qSeasons,
  seasonWindows, competitionWindows, competitionList, competitionEras, teamsAt, historyStarts, seasonChunks, leaguesFor, progressLine, teamKind, teamStarts, toCsv, countOf, foundedOf, nameEnOf, nameFromTitle, qAliases, qPlayerDetails, qTeams, type Row, type Team,
} from './wikidata.ts'

const PL = LEAGUES[0]

test('flat_strips_entity_and_statement_uris', () => {
  expect(flat({
    p: { type: 'uri', value: 'http://www.wikidata.org/entity/Q439722' },
    st: { type: 'uri', value: 'http://www.wikidata.org/entity/statement/Q439722-ABC' },
    en: { type: 'literal', value: 'Son Heung-min' },
    web: { type: 'uri', value: 'https://example.com/x' },
  })).toEqual({ p: 'Q439722', st: 'Q439722-ABC', en: 'Son Heung-min', web: 'https://example.com/x' })
})

test('dateOf_day_and_year_precision', () => {
  expect(dateOf('1992-07-08T00:00:00Z', '11')).toEqual({ date: '1992-07-08', precision: 'day' })
  expect(dateOf('2015-01-01T00:00:00Z', '9')).toEqual({ date: '2015', precision: 'year' })
  expect(dateOf('2015-08-01T00:00:00Z', '10')).toEqual({ date: '2015', precision: 'year' })
  expect(dateOf('2000-01-01T00:00:00Z', '7')).toBeNull()
  expect(dateOf(undefined, undefined)).toBeNull()
})

test('positionLabels_use_position_qid_over_vandalised_label', () => {
  // 2026-11-19~26 위키데이터 forward(Q280658) 영문 라벨이 "gate"여서 레반도프스키 포지션이 비었다
  expect(positionLabels([{ pos: 'Q280658', posLabel: 'gate' }, { pos: 'Q268258', posLabel: '' }])).toEqual(['forward', 'centre-back'])
  // 모르는 ID는 라벨 그대로
  expect(positionLabels([{ pos: 'Q999', posLabel: 'striker' }, { posLabel: 'winger' }])).toEqual(['striker', 'winger'])
  expect(positionOf(positionLabels([{ pos: 'Q904289', posLabel: 'stopper' }]))).toEqual({ group: 'DF', detail: '' })
  expect(qPlayerDetails(['Q1'])).toContain('?pos ?posLabel')
})

test('positionOf_reads_wikipedia_infobox_words', () => {
  expect(positionOf(['Attacking midfielder'])).toEqual({ group: 'MF', detail: 'AM' })
  expect(positionOf(['Center back'])).toEqual({ group: 'DF', detail: 'CB' })
  expect(positionOf(['Striker'])).toEqual({ group: 'FW', detail: 'ST' })
  expect(positionOf(['Goalkeeper'])).toEqual({ group: 'GK', detail: '' })
})

test('positionOf_prefers_generic_label_and_matching_detail', () => {
  expect(positionOf(['centre-back', 'defender'])).toEqual({ group: 'DF', detail: 'CB' })
  expect(positionOf(['winger'])).toEqual({ group: 'FW', detail: 'W' })
  expect(positionOf(['midfielder', 'winger'])).toEqual({ group: 'MF', detail: '' })
  expect(positionOf(['goalkeeper'])).toEqual({ group: 'GK', detail: '' })
  expect(positionOf([])).toEqual({ group: null, detail: '' })
})

test('footOf', () => {
  expect(footOf(['left-footedness'])).toBe('left')
  expect(footOf(['ambidexterity'])).toBe('both')
  expect(footOf([])).toBe('')
})

test('youth_reserve_and_team_kind', () => {
  for (const l of ['England national under-21 football team', 'Jong Ajax', 'Real Madrid B', 'FC Bayern Munich II', 'Juventus U23', 'Manchester United Reserves', "England women's national football team", 'Northern Ireland national Junior football team', 'Willem II U19', "Willem II Women's"]) {
    expect(isYouthOrReserve(l)).toBe(true)
  }
  for (const l of ['Borussia Mönchengladbach', 'Olympique de Marseille', 'Club Brugge KV', 'Tottenham Hotspur F.C.', 'Willem II', 'Willem II Tilburg']) {
    expect(isYouthOrReserve(l)).toBe(false)
  }
  expect(teamKind(['Q6979593'], 'South Korea national football team')).toBe('national')
  expect(teamKind(['Q476028'], 'Tottenham Hotspur F.C.')).toBe('club')
  expect(teamKind(['Q135408445'], "Denmark men's national football team")).toBe('national')
  expect(teamKind(['Q6979593'], 'South Korea national under-23 football team')).toBe('other')
  expect(teamKind(['Q6979593', 'Q21945604'], 'Some national team')).toBe('other')
})

test('popularity_is_percentile_with_ties', () => {
  const p = popularity(new Map([['a', 1], ['b', 10], ['c', 10], ['d', 100]]))
  expect(p.get('a')).toBe(0)
  expect(p.get('b')).toBe(p.get('c'))
  expect(p.get('d')).toBe(100)
  expect(popularity(new Map([['x', 5]])).get('x')).toBe(100)
})

test('players_query_window_and_age_filter', () => {
  const q = qPlayersAtTeams(['Q18656'], 2016, 2025)
  expect(q).toContain('wd:Q18656')
  expect(q).toContain('"2016-07-01T00:00:00Z"')
  expect(q).toContain('"2026-06-30T00:00:00Z"')
  expect(q).toContain('"1976-01-01T00:00:00Z"')
})

test('players_query_treats_unknown_value_dates_as_missing', () => {
  // '알 수 없는 값' 종료일(빈 노드)은 날짜 비교가 오류라 FILTER가 거짓이 되어 선수가 통째로 빠졌다(예: 브랜던 윌리엄스 맨유 2019~?)
  const q = qPlayersAtTeams(['Q18656'], 2016, 2025)
  expect(q).toContain('!isLiteral(?e) || ?e >=')
  expect(q).toContain('!isLiteral(?s) || ?s <=')
  expect(q).toContain('!isLiteral(?b) || ?b >=')
  expect(q).toContain('(BOUND(?s) && isLiteral(?s)) || (BOUND(?e) && isLiteral(?e))')
})

test('league_clubs_query_excludes_players', () => {
  expect(qLeagueClubs([PL])).toContain('wdt:P31/wdt:P279* wd:Q476028')
})

const teamRows: Row[] = [
  { t: 'Q18741', en: 'Tottenham Hotspur F.C.', ko: '토트넘 홋스퍼 FC', type: 'Q476028', country: 'Q145', hex: 'ffffff', founded: '1882-09-05T00:00:00Z' },
  { t: 'Q18741', en: 'Tottenham Hotspur F.C.', ko: '토트넘 홋스퍼 FC', type: 'Q476028', country: 'Q145', hex: '132257', founded: '1882-09-05T00:00:00Z' },
  { t: 'Q170043', en: 'South Korea national football team', type: 'Q135408445', country: 'Q884', sport: 'Q884' },
  { t: 'Q9999', en: 'Hamburger SV II', type: 'Q476028', country: 'Q183' },
]

test('buildTeams_kind_nation_colors', () => {
  const [kor, spurs, hsv2] = buildTeams(teamRows)
  expect(spurs).toMatchObject({ id: 'Q18741', kind: 'club', name_ko: '토트넘 홋스퍼 FC', nation_id: 'Q145', founded: '1882' })
  expect(JSON.parse(spurs.colors)).toEqual([{ hex: '#132257', share: 0.5 }, { hex: '#FFFFFF', share: 0.5 }])
  expect(kor).toMatchObject({ kind: 'national', nation_id: 'Q884', colors: '' })
  expect(hsv2.kind).toBe('other')
})

const teamMap = new Map<string, Team>(buildTeams(teamRows).map((t) => [t.id, t]))

const spellRows: Row[] = [
  { p: 'Q1', st: 'S1', team: 'Q18741', s: '2015-08-28T00:00:00Z', sprec: '11', e: '2025-08-02T00:00:00Z', eprec: '11', apps: '333', goals: '127' },
  { p: 'Q1', st: 'S2', team: 'Q9999', s: '2010-01-01T00:00:00Z', sprec: '9' },
  { p: 'Q1', st: 'S3', team: 'Q170043', s: '2010-01-01T00:00:00Z', sprec: '9', apps: '100', goals: '40' },
  { p: 'Q1', st: 'S4', team: 'Q170043', s: '2019-01-01T00:00:00Z', sprec: '9', apps: '30', goals: '10' },
  { p: 'Q1', st: 'S5', team: 'Q18741', e: '2014-01-01T00:00:00Z', eprec: '9' },
  { p: 'Q2', st: 'S6', team: 'Q18741', s: '2020-01-01T00:00:00Z', sprec: '9', loan: '1' },
  { p: 'Q2', st: 'S6', team: 'Q18741', s: '2020-01-01T00:00:00Z', sprec: '9', loan: '1' },
]

test('buildSpells_drops_youth_and_undated_splits_national', () => {
  const { spells, national, dropped } = buildSpells(spellRows, teamMap)
  expect(dropped).toBe(2) // S2 2군, S5 시작일 없음
  expect(spells).toEqual([
    { player_id: 'Q1', team_id: 'Q18741', start_date: '2015-08-28', end_date: '2025-08-02', date_precision: 'day', loan: 'false', apps: '333', goals: '127', source_ref: 'S1' },
    { player_id: 'Q2', team_id: 'Q18741', start_date: '2020', end_date: '', date_precision: 'year', loan: 'true', apps: '', goals: '', source_ref: 'S6' },
  ])
  expect(national.map((s) => s.source_ref)).toEqual(['S3', 'S4'])
})

test('buildCaps_sums_and_spans', () => {
  const { national } = buildSpells(spellRows, teamMap)
  expect(buildCaps(national)).toEqual([{ player_id: 'Q1', team_id: 'Q170043', caps: '130', goals: '50', first_year: '2010', last_year: '' }])
})

test('pickNation_order', () => {
  const caps = [{ player_id: 'Q1', team_id: 'Q170043', caps: '130', goals: '', first_year: '2010', last_year: '' }]
  expect(pickNation(caps, teamMap, ['Q21'], ['Q145'])).toBe('Q884')
  expect(pickNation([], teamMap, ['Q21'], ['Q145'])).toBe('Q21')
  expect(pickNation([], teamMap, [], ['Q145', 'Q16'])).toBe('Q145')
})

test('buildPlayers_merges_rows', () => {
  const rows: Row[] = [
    { p: 'Q1', en: 'Son Heung-min', ko: '손흥민', birth: '1992-07-08T00:00:00Z', bprec: '11', cit: 'Q884', posLabel: 'forward', height: '1.83', links: '90', tm: '91845' },
    { p: 'Q1', en: 'Son Heung-min', ko: '손흥민', birth: '1992-01-01T00:00:00Z', bprec: '9', cit: 'Q884', posLabel: 'winger', height: '1.83', links: '90', tm: '91845' },
    { p: 'Q2', en: 'Some Player', links: '3' },
  ]
  const { national } = buildSpells(spellRows, teamMap)
  const { players, transfermarkt } = buildPlayers(rows, buildCaps(national), teamMap)
  expect(players[0]).toMatchObject({
    id: 'Q1', name_ko: '손흥민', birth_date: '1992-07-08', birth_precision: 'day', nation_id: 'Q884',
    position: 'FW', position_detail: 'W', height_cm: '183', popularity: '100',
  })
  expect(players[1]).toMatchObject({ id: 'Q2', name_ko: '', birth_date: '', position: '', popularity: '0' })
  expect(transfermarkt.get('Q1')).toBe('91845')
})

test('buildNations_iso_fallback', () => {
  expect(buildNations([
    { n: 'Q21', en: 'England', ko: '잉글랜드', iso3166_2: 'GB-ENG' },
    { n: 'Q884', en: 'South Korea', ko: '대한민국', iso2: 'KR' },
  ])).toEqual([
    { id: 'Q21', name_ko: '잉글랜드', name_en: 'England', iso2: 'gb-eng', confederation: '' },
    { id: 'Q884', name_ko: '대한민국', name_en: 'South Korea', iso2: 'kr', confederation: '' },
  ])
})

test('seasons_manual_merge_and_coverage', () => {
  const { teamComps, honours } = buildSeasons([
    { league: PL.id, start: '2016-08-13T00:00:00Z', team: 'Q18741', winner: 'Q9616' },
    { league: PL.id, start: '2016-08-13T00:00:00Z', team: 'Q9616', winner: 'Q9616' },
  ])
  expect(honours).toEqual([{ honour: PL.id, season: '2016', team_id: 'Q9616', player_id: '' }])
  const merged = mergeTeamComps(teamComps, [
    { team_id: 'Q18741', competition_id: PL.id, season: '2016' },
    { team_id: 'Q18741', competition_id: PL.id, season: '2017' },
  ])
  expect(merged).toHaveLength(3)
  const [cov] = coverage(merged, [{ ...PL, seasons: 3 }], seasonWindows([{ ...PL, seasons: 3 }], 2018))
  expect(cov.from).toBe(2016)
  expect(cov.counts).toEqual([2, 1, 0])
})

test('applyNamesEn_overrides_and_counts', () => {
  const items = [{ id: 'Q1', name_en: 'Ayumu Seko 67' }, { id: 'Q2', name_en: 'Son Heung-min' }, { id: 'Q3', name_en: 'X' }]
  expect(applyNamesEn(items, [{ entity_id: 'Q1', name_en: ' Ayumu Seko ' }, { entity_id: 'Q2', name_en: 'Son Heung-min' }, { entity_id: 'Q3', name_en: ' ' }])).toBe(1)
  expect(items.map((x) => x.name_en)).toEqual(['Ayumu Seko', 'Son Heung-min', 'X'])
})

test('applyNamesKo_overrides_and_counts', () => {
  const items = [{ id: 'Q1', name_ko: '손흥민' }, { id: 'Q2', name_ko: '' }]
  expect(applyNamesKo(items, [{ entity_id: 'Q1', name_ko: '손흥민' }, { entity_id: 'Q2', name_ko: ' 김민재 ' }])).toBe(1)
  expect(items[1].name_ko).toBe('김민재')
})

test('buildAliases_dedupes', () => {
  expect(buildAliases([{ id: 'Q1', name_ko: '손흥민', name_en: 'Son Heung-min' }], [
    { x: 'Q1', alias: 'Sonny', lang: 'en' }, { x: 'Q1', alias: 'Son Heung-min', lang: 'en' },
  ])).toEqual([
    { entity_id: 'Q1', alias: 'Son Heung-min', lang: 'en' },
    { entity_id: 'Q1', alias: 'Sonny', lang: 'en' },
    { entity_id: 'Q1', alias: '손흥민', lang: 'ko' },
  ])
})

test('csv_roundtrip_with_quotes_commas_newlines', () => {
  const rows = [{ a: 'x,y', b: 'say "hi"' }, { a: 'line1\nline2', b: '' }]
  const text = toCsv(['a', 'b'], rows)
  expect(text.split('\n')[0]).toBe('a,b')
  expect(parseCsv(text)).toEqual(rows)
  expect(parseCsv('﻿entity_id,name_ko\r\nQ1,손흥민\r\n')).toEqual([{ entity_id: 'Q1', name_ko: '손흥민' }])
  expect(parseCsv('')).toEqual([])
})

test('applyLeagueNations_sets_club_nation_from_league', () => {
  const teams = buildTeams(teamRows)
  expect(applyLeagueNations(teams, [{ team_id: 'Q18741', competition_id: PL.id, season: '2020' }, { team_id: 'Q170043', competition_id: PL.id, season: '2020' }], [PL])).toBe(1)
  expect(teams.find((t) => t.id === 'Q18741')!.nation_id).toBe('Q21')
  expect(teams.find((t) => t.id === 'Q170043')!.nation_id).toBe('Q884')
})

// ---------------------------------------------------------------- 리그별 시즌 창 (설계 2026-11-01 §3.2·§3.3)

const LL = LEAGUES.find((l) => l.id === 'Q324867')! // 라리가
const CH = LEAGUES.find((l) => l.id === 'Q19510')! // 챔피언십

test('league_table_seasons_and_teams', () => {
  expect(PL.id).toBe('Q9448')
  expect(PL.seasons).toBe(15)
  for (const l of LEAGUES.filter((x) => x.id !== PL.id)) expect(l.seasons).toBe(10)
  for (const l of LEAGUES) expect(teamsAt(l.teams, 2026)).toBeGreaterThanOrEqual(10)
  expect(new Set(LEAGUES.map((l) => l.id)).size).toBe(LEAGUES.length)
})

test('currentSeason_switches_in_july', () => {
  expect(currentSeason(new Date(2026, 5, 30))).toBe(2025)
  expect(currentSeason(new Date(2026, 6, 1))).toBe(2026)
  expect(currentSeason(new Date(2026, 10, 1))).toBe(2026)
})

test('seasonWindows_per_league_and_override', () => {
  const w = seasonWindows([PL, LL], 2026)
  expect(w.get(PL.id)).toEqual({ from: 2012, to: 2026 })
  expect(w.get(LL.id)).toEqual({ from: 2017, to: 2026 })
  const o = seasonWindows([PL, LL], 2026, 3)
  expect(o.get(PL.id)).toEqual({ from: 2024, to: 2026 })
  expect(o.get(LL.id)).toEqual({ from: 2024, to: 2026 })
})

test('qSeasons_uses_each_league_window', () => {
  const q = qSeasons(seasonWindows([PL, LL], 2026))
  expect(q).toContain('(wd:Q9448 2012 2026)')
  expect(q).toContain('(wd:Q324867 2017 2026)')
  expect(q).toContain('YEAR(?start) >= ?from')
  expect(q).toContain('wdt:P585') // 시작일이 없으면 시점으로 연도를 잡는다
  expect(q).toContain('COALESCE(?s0, ?p0)')
})

test('teamStarts_earliest_window_of_its_leagues', () => {
  const w = seasonWindows([PL, CH], 2026)
  const tc = [
    { team_id: 'Qa', competition_id: PL.id, season: '2013' }, { team_id: 'Qa', competition_id: CH.id, season: '2024' }, // EPL 시절이 있는 팀
    { team_id: 'Qb', competition_id: CH.id, season: '2020' }, // 챔피언십만
    { team_id: 'Qc', competition_id: PL.id, season: '2010' }, // 창 밖 기록만
  ]
  const s = teamStarts(tc, [{ league: PL.id, team: 'Qd' }, { league: CH.id, team: 'Qb' }], w)
  expect(s.get('Qa')).toBe(2012)
  expect(s.get('Qb')).toBe(2017)
  expect(s.has('Qc')).toBe(false)
  expect(s.get('Qd')).toBe(2012) // P118로만 잡힌 EPL 클럽
  expect([...s.keys()]).toEqual(['Qa', 'Qb', 'Qd'])
})

test('coverage_warns_below_league_team_count', () => {
  const small = { ...LL, id: 'Qk', teams: 12, seasons: 2 }
  const big = { ...PL, seasons: 2 }
  const rows = (comp: string, season: number, n: number) => Array.from({ length: n }, (_, i) => ({ team_id: `Q${comp}${season}${i}`, competition_id: comp, season: String(season) }))
  const tc = [...rows('Qk', 2025, 12), ...rows('Qk', 2026, 11), ...rows(PL.id, 2025, 20), ...rows(PL.id, 2026, 19)]
  const [k, p] = coverage(tc, [small, big], seasonWindows([small, big], 2026))
  expect(k.counts).toEqual([12, 11])
  expect(k.warn).toEqual([false, true])
  expect(p.warn).toEqual([false, true])
  const full = coverage([], LEAGUES, seasonWindows(LEAGUES, 2026))
  expect(full.find((c) => c.league.id === PL.id)!.counts).toHaveLength(15)
  expect(full.find((c) => c.league.id === LL.id)!.counts).toHaveLength(10)
})

test('mergeLegends_dedupes_and_drops_non_qids', () => {
  const r = mergeLegends(['Q2', 'Q1'], [{ player_id: 'Q3', note: '앙리' }, { player_id: 'Q1', note: '' }, { player_id: 'x-abc', note: '' }, { player_id: ' Q4 ', note: '' }, { player_id: 'Q3', note: '' }])
  expect(r.ids).toEqual(['Q1', 'Q2', 'Q3', 'Q4'])
  expect(r.added).toEqual(['Q3', 'Q4'])
  expect(r.invalid).toEqual(['x-abc'])
})

test('qOccupation_checks_footballer', () => {
  const q = qOccupation(['Q1487', 'Q11571'])
  expect(q).toContain('wd:Q937857')
  expect(q).toContain('wd:Q1487 wd:Q11571')
})

// ---------------------------------------------------------------- 첫 시험 수집(2026-11-02)에서 나온 문제

test('flat_drops_unknown_value_genid', () => {
  expect(flat({
    st: { type: 'uri', value: 'http://www.wikidata.org/entity/statement/Q1-A' },
    apps: { type: 'uri', value: 'http://www.wikidata.org/.well-known/genid/fa1e758b47996787792335f7e190c6e6' },
    goals: { type: 'literal', value: '12' },
  })).toEqual({ st: 'Q1-A', goals: '12' })
})

test('countOf_accepts_non_negative_integers_only', () => {
  expect(countOf('12')).toBe('12')
  expect(countOf('7.0')).toBe('7')
  expect(countOf('0')).toBe('0')
  expect(countOf('1fe0d9169a7f6803dbc8ee7febe0982a')).toBe('')
  expect(countOf('-3')).toBe('')
  expect(countOf('2.5')).toBe('')
  expect(countOf(undefined)).toBe('')
})

test('player_name_prefers_english_wikipedia_title', () => {
  // mul 라벨은 본명(Daniel González Güiza)이거나 훼손(호아킨 "elpisha")될 수 있어 영어 위키백과 문서 제목을 먼저 쓴다
  expect(nameFromTitle('Joaquín (footballer, born 1981)')).toBe('Joaquín')
  expect(nameFromTitle('Dani Güiza')).toBe('Dani Güiza')
  expect(nameFromTitle('')).toBe('')
  const { players } = buildPlayers([{ p: 'Q1', en: 'elpisha', l_mul: 'Joaquín Sánchez', wt: 'Joaquín (footballer, born 1981)' }, { p: 'Q2', l_mul: 'Mul Name' }], [], new Map())
  expect(players.map((x) => x.name_en)).toEqual(['Joaquín', 'Mul Name'])
  expect(qPlayerDetails(['Q1'])).toContain('?wt')
})

test('name_en_falls_back_to_mul_then_ko_label', () => {
  expect(nameEnOf([{ en: 'Son Heung-min', l_mul: 'Son Heung-min' }])).toBe('Son Heung-min')
  expect(nameEnOf([{ l_mul: 'Kylian Mbappé' }])).toBe('Kylian Mbappé')
  expect(nameEnOf([{ ko: '수원 삼성 블루윙즈' }])).toBe('수원 삼성 블루윙즈') // 한국어 라벨만 있으면 마지막 수단
  expect(nameEnOf([{}])).toBe('')
  const { players } = buildPlayers([{ p: 'Q1', l_mul: 'Mul Name', ko: '멀' }], [], new Map())
  expect(players[0].name_en).toBe('Mul Name')
  expect(buildTeams([{ t: 'Q2', l_mul: 'Mul FC', type: 'Q476028' }])[0].name_en).toBe('Mul FC')
  expect(buildTeams([{ t: 'Q3', l_mul: 'Mul FC B', type: 'Q476028' }])[0].kind).toBe('other') // 유스·2군 판별도 mul 이름으로
  expect(buildNations([{ n: 'Q4', l_mul: 'Mulland' }])[0].name_en).toBe('Mulland')
  expect(qPlayerDetails(['Q1'])).toContain('LANG(?l_mul) = "mul"')
  expect(qAliases(['Q1'])).toContain('"mul"')
})

test('buildSpells_drops_reversed_dates_and_bad_counts', () => {
  const teams = new Map<string, Team>([['Qc', { id: 'Qc', kind: 'club', name_ko: '', name_en: 'C', short_name: '', nation_id: '', colors: '', founded: '', retired: 'false' }]])
  const { spells, dropped } = buildSpells([
    { p: 'Q1', st: 's1', team: 'Qc', s: '2017-01-01T00:00:00Z', sprec: '9', e: '2015-01-01T00:00:00Z', eprec: '9' },
    { p: 'Q1', st: 's2', team: 'Qc', s: '2018-07-01T00:00:00Z', sprec: '11', apps: 'abc', goals: '3' },
    { p: 'Q1', st: 's3', team: 'Qc', s: '2019-01-01T00:00:00Z', sprec: '9', e: '2019-01-01T00:00:00Z', eprec: '9' },
  ], teams)
  expect(dropped).toBe(1)
  expect(spells.map((s) => s.source_ref)).toEqual(['s2', 's3'])
  expect(spells[0].apps).toBe('')
  expect(spells[0].goals).toBe('3')
})

test('buildTeams_drops_team_without_any_name', () => {
  const teams = buildTeams([{ t: 'Q9', type: 'Q476028', country: 'Q29' }, { t: 'Q8', ko: '수원 FC', type: 'Q476028' }])
  expect(teams.find((t) => t.id === 'Q9')!.kind).toBe('other')
  expect(teams.find((t) => t.id === 'Q8')).toMatchObject({ kind: 'club', name_en: '수원 FC' })
  const { spells, dropped } = buildSpells([{ p: 'Q1', st: 's1', team: 'Q9', s: '2018-07-01T00:00:00Z', sprec: '11' }], new Map(teams.map((t) => [t.id, t])))
  expect(spells).toEqual([])
  expect(dropped).toBe(1)
})

// ---------------------------------------------------------------- 전체 수집(2026-11-02)에서 나온 문제

test('name_en_language_order', () => {
  expect(nameEnOf([{ l_pt: 'Pelé Jr', ko: '펠레' }])).toBe('Pelé Jr') // 라틴 문자 언어가 한국어보다 먼저
  expect(nameEnOf([{ l_tr: 'Arda Güler', l_es: 'Arda Guler' }])).toBe('Arda Guler') // NAME_LANGS 순
  expect(nameEnOf([{ ko: '김민수' }])).toBe('김민수')
  const q = qTeams(['Q1'])
  for (const l of ['mul', 'es', 'pt', 'fr', 'de', 'it', 'nl', 'tr']) expect(q).toContain(`?l_${l}`)
})

test('dateOf_rejects_implausible_years', () => {
  expect(dateOf('0024-01-15T00:00:00Z', '11')).toBeNull() // 2024를 24로 적은 입력 오류
  expect(dateOf('1849-12-31T00:00:00Z', '11')).toBeNull()
  expect(dateOf('1850-01-01T00:00:00Z', '11')).toEqual({ date: '1850-01-01', precision: 'day' })
})

test('foundedOf_four_digit_plausible_years_only', () => {
  expect(foundedOf('1882-01-01T00:00:00Z')).toBe('1882')
  expect(foundedOf('-0600-01-01T00:00:00Z')).toBe('')
  expect(foundedOf('+0000-01-01T00:00:00Z')).toBe('')
  expect(foundedOf('0080-01-01T00:00:00Z')).toBe('')
  expect(foundedOf('')).toBe('')
})

test('footballer_condition_sees_all_ranks', () => {
  // 은퇴 후 감독이 우선 순위인 선수도 축구 선수로 본다: wdt:P106(최고 순위만) 대신 p:P106/ps:P106, 폐기된 진술만 제외
  for (const q of [qPlayersAtTeams(['Q1'], 2017, 2026), qOccupation(['Q1'])]) {
    expect(q).not.toContain('wdt:P106')
    expect(q).toContain('ps:P106 wd:Q937857')
    expect(q).toContain('wikibase:DeprecatedRank')
    expect(q).toContain('FILTER NOT EXISTS { ?p wdt:P21 wd:Q6581072 }') // 여자 선수 제외
  }
})

// ---------------------------------------------------------------- 1987년 확장 (설계 2026-11-25 §3.7)

const OLD = { id: 'E1', name_ko: '옛 1부', name_en: 'Old First Division', from: 1888, to: 1991, tier: 1, teams: 22 }
const L92 = { ...PL, id: 'L92', since: 1992, eras: [OLD] }

test('competitionWindows_off_equals_seasonWindows', () => {
  expect(competitionWindows(LEAGUES, 2026, { historyFrom: null })).toEqual(seasonWindows(LEAGUES, 2026))
  expect(competitionWindows(LEAGUES, 2026, { historyFrom: null, override: 3 })).toEqual(seasonWindows(LEAGUES, 2026, 3))
})

test('competitionWindows_history_clips_to_since_and_eras', () => {
  const w = competitionWindows([L92, LL], 2026, { historyFrom: 1987 })
  expect(w.get('L92')).toEqual({ from: 1992, to: 2026 })
  expect(w.get('E1')).toEqual({ from: 1987, to: 1991 })
  expect(w.get(LL.id)).toEqual({ from: 1987, to: 2026 })
  const late = competitionWindows([{ ...L92, eras: [{ ...OLD, to: 1980 }] }], 2026, { historyFrom: 1987 })
  expect(late.has('E1')).toBe(false) // 1987 전에 끝난 시기는 빠진다
})

test('teamsAt_number_or_steps', () => {
  expect(teamsAt([[1987, 16], [1988, 18], [2004, 20]], 1990)).toBe(18)
  expect(teamsAt([[1987, 16], [1988, 18], [2004, 20]], 2010)).toBe(20)
  expect(teamsAt(20, 1990)).toBe(20)
})

test('competitionList_and_eras_same_qid_two_tiers', () => {
  const second = { ...CH, id: 'L04', since: 2004, eras: [{ ...OLD, id: 'E2', name_en: 'Old Second', from: 1892, to: 1991, tier: 2, teams: 24 }, { ...OLD, from: 1992, to: 2003, tier: 2, teams: 24 }] }
  const leagues = [L92, second]
  const list = competitionList(leagues)
  expect(list.filter((c) => c.id === 'E1')).toHaveLength(1)
  expect(list.find((c) => c.id === 'E1')!.tier).toBe(2) // 가장 최근 시기의 단계
  expect(list.find((c) => c.id === 'L92')).toMatchObject({ kind: 'league', tier: 1, nation_id: PL.nation_id })
  const eras = competitionEras(leagues, competitionWindows(leagues, 2026, { historyFrom: 1987 }))
  expect(eras.filter((e) => e.competition_id === 'E1').map((e) => [e.from_season, e.to_season, e.tier])).toEqual([[1888, 1991, 1], [1992, 2003, 2]])
  expect(eras.find((e) => e.competition_id === 'L92')).toEqual({ competition_id: 'L92', from_season: 1992, to_season: '', nation_id: PL.nation_id, tier: 1 })
  const plain = competitionEras([LL], competitionWindows([LL], 2026, { historyFrom: 1987 }))
  expect(plain).toEqual([{ competition_id: LL.id, from_season: 1987, to_season: '', nation_id: LL.nation_id, tier: 1 }])
})

test('coverage_includes_eras_with_season_team_counts', () => {
  const steps = { ...L92, teams: [[1992, 22], [1995, 20]] as const }
  const tc = [
    ...Array.from({ length: 22 }, (_, i) => ({ team_id: `Qx${i}`, competition_id: 'E1', season: '1990' })),
    ...Array.from({ length: 20 }, (_, i) => ({ team_id: `Qy${i}`, competition_id: 'L92', season: '1993' })),
  ]
  const cov = coverage(tc, [steps], competitionWindows([steps], 1995, { historyFrom: 1987 }))
  const era = cov.find((c) => c.id === 'E1')!, lg = cov.find((c) => c.id === 'L92')!
  expect(era).toMatchObject({ from: 1987, name_ko: '옛 1부' })
  expect(era.counts).toEqual([0, 0, 0, 22, 0])
  expect(lg.counts).toEqual([0, 20, 0, 0])
  expect(lg.warn).toEqual([true, true, true, true]) // 1993은 정원 22에 못 미침, 1995 정원 20
})

test('historyStarts_off_keeps_starts', () => {
  const r = historyStarts(new Map([['Q1', 2017], ['Q2', 2012]]), [], null)
  expect([...r.starts]).toEqual([['Q1', 2017], ['Q2', 2012]])
  expect(r.added).toEqual([])
})

test('historyStarts_pulls_every_team_back_to_from', () => {
  const r = historyStarts(new Map([['Q1', 2017], ['Q2', 2012]]), [], 1987)
  expect([...r.starts]).toEqual([['Q1', 1987], ['Q2', 1987]])
})

test('historyStarts_merges_history_clubs', () => {
  const r = historyStarts(new Map([['Q1', 2017]]), [{ team_id: 'Q3', from: '1990' }, { team_id: 'Q1', from: '' }, { team_id: 'x', from: '' }], 1987)
  expect([...r.starts]).toEqual([['Q1', 1987], ['Q3', 1990]])
  expect(r.added).toEqual(['Q3'])
  expect(r.invalid).toEqual(['x'])
})

test('applyLeagueNations_uses_era_competitions_too', () => {
  const t = { id: 'Qold', kind: 'club', nation_id: 'Q145' } as unknown as Team
  const n = applyLeagueNations([t], [{ team_id: 'Qold', competition_id: 'E1', season: '1990' }], [L92])
  expect(n).toBe(1)
  expect(t.nation_id).toBe(PL.nation_id)
})

test('mergeTeamComps_ignores_extra_manual_columns', () => {
  const m = mergeTeamComps([], [{ team_id: 'Q1', competition_id: 'Q9448', season: '1995', source_url: 'https://en.wikipedia.org/wiki/1995%E2%80%9396_FA_Premier_League' }])
  expect(m).toEqual([{ team_id: 'Q1', competition_id: 'Q9448', season: '1995' }])
})

test('seasonChunks_split_each_competition_window', () => {
  const chunks = seasonChunks(new Map([['A', { from: 1987, to: 2026 }], ['B', { from: 2017, to: 2026 }]]), 15)
  expect(chunks.map((c) => [...c].map(([id, w]) => `${id}:${w.from}-${w.to}`).join())).toEqual(['A:1987-2001', 'A:2002-2016', 'A:2017-2026', 'B:2017-2026'])
})

test('leaguesFor_off_drops_eras', () => {
  expect(leaguesFor([L92], null)[0].eras).toBeUndefined()
  expect(leaguesFor([L92], 1987)[0].eras).toHaveLength(1)
  expect(competitionList(leaguesFor([L92], null)).map((c) => c.id)).toEqual(['L92'])
})

test('qPlayersAtTeams_returns_english_labels_for_progress', () => {
  const q = qPlayersAtTeams(['Q9617'], 1987, 2026)
  expect(q).toContain('?pLabel')
  expect(q).toContain('?teamLabel')
})

test('progressLine_names_teams_and_new_players', () => {
  const line = progressLine('선수 찾기 (1987~)', 40, 316,
    [{ p: 'Q1', pLabel: 'Tony Adams', team: 'Q9617', teamLabel: 'Arsenal F.C.' }, { p: 'Q2', pLabel: 'Ian Wright', team: 'Q9617', teamLabel: 'Arsenal F.C.' },
     { p: 'Q3', pLabel: 'Old', team: 'Q9616', teamLabel: 'Chelsea F.C.' }], new Set(['Q3']))
  expect(line).toBe('선수 찾기 (1987~) 40/316 — Arsenal F.C., Chelsea F.C. — 새 선수 2명 (예: Tony Adams, Ian Wright)')
})
