// Missing 11 라인업 검사·변환 (missing11.ts)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { assignTiers, buildMatches, COMPS, letters, SLOTS, teamScore, typeLines } from './missing11.ts'
import { parseCsv, type Row } from './wikidata.ts'

const fx = (f: string) => parseCsv(readFileSync(`scripts/football/fixtures/missing-11/${f}`, 'utf8'))
const nations: Row[] = [{ id: 'Q21', name_ko: '잉글랜드', name_en: 'England', iso2: 'gb-eng' }]
const base = () => {
  const lineups = fx('lineups.csv')
  const players: Row[] = lineups.map((l) => ({ id: l.player_qid, name_ko: `${l.shirt_name} 한글`, name_en: l.name_en, nation_id: 'Q21' }))
  // 팀마다 문서 수를 다르게: m001 home 400, m001 away 300, m002 home 200, m002 away 100
  const linkOf: Record<string, number> = { 'm001-home': 400, 'm001-away': 300, 'm002-home': 200, 'm002-away': 100 }
  const sitelinks: Row[] = lineups.map((l) => ({ player_qid: l.player_qid, sitelinks: String(linkOf[`${l.match_id}-${l.side}`]) }))
  return { matches: fx('matches.csv'), lineups, players, nations: nations.map((n) => ({ ...n })), namesKo: [] as Row[], nationsOverride: [] as Row[], sitelinks, tierOverride: [] as Row[] }
}
type In = ReturnType<typeof base>
const run = (edit: (i: In) => void, opts: { draft: boolean; expect?: number } = { draft: false }) => {
  const i = base()
  edit(i)
  return buildMatches(i, opts)
}
const rowsOf = (i: In, id: string, side: string) => i.lineups.filter((l) => l.match_id === id && l.side === side)
const hasError = (edit: (i: In) => void, text: string) => {
  const r = run(edit)
  expect(r.errors.join('\n')).toContain(text)
}

describe('missing-11 변환', () => {
  it('픽스처 2경기가 Match 2개로 변환된다', () => {
    const r = run(() => {})
    expect(r.errors).toEqual([])
    expect(r.matches.length).toBe(2)
    for (const m of r.matches) for (const t of [m.home, m.away]) {
      expect(t.players.length).toBe(11)
      expect(t.players[0].slot).toBe('GK')
    }
    const [club, wc] = r.matches
    expect(club.comp).toBe('EPL')
    expect(club.home.players[0].hint).toEqual({ kind: 'nation', iso: 'gb-eng', name: '잉글랜드' })
    expect(club.home.kit).toEqual(['#cc0000', '#ffffff'])
    expect(club.home.players.find((p) => p.captain)?.shirt).toBe(10)
    expect(club.home.players[10].goals).toBe(2)
    expect(wc.comp).toBe('월드컵')
    expect(wc.note).toBe('PK 4-2')
    expect(wc.home.players[0].hint).toEqual({ kind: 'club', name: 'Test FC' })
    expect(wc.home.players[0].nameKo).toBe('ADAMS 한글')
  })

  it('nameKo는 names_ko.csv가 players.csv보다 먼저, 둘 다 없으면 빈 문자열', () => {
    const r = run((i) => {
      i.namesKo.push({ entity_id: 'Q9001', name_ko: '직접' })
      i.players[1].name_ko = ''
    })
    expect(r.matches[0].home.players[0].nameKo).toBe('직접')
    expect(r.matches[0].home.players[1].nameKo).toBe('')
  })

  it('팀 안에서 GK가 먼저 오고 나머지는 데이터 순서', () => {
    const r = run((i) => {
      const rows = rowsOf(i, 'm001', 'home')
      const gk = rows[0]
      i.lineups.splice(i.lineups.indexOf(gk), 1)
      i.lineups.splice(i.lineups.indexOf(rows[10]) , 0, gk)
    })
    expect(r.errors).toEqual([])
    expect(r.matches[0].home.players.map((p) => p.shirt)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })

  it('11명이 아니면 오류', () => hasError((i) => { i.lineups.splice(i.lineups.indexOf(rowsOf(i, 'm001', 'home')[5]), 1) }, '11명'))
  it('GK 0명', () => hasError((i) => { rowsOf(i, 'm001', 'home')[0].slot = 'CB' }, 'GK'))
  it('GK 2명', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].slot = 'GK' }, 'GK'))
  it('모르는 slot', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].slot = 'XX' }, 'slot'))
  it('팀 안 QID 중복', () => hasError((i) => { const r = rowsOf(i, 'm001', 'home'); r[1].player_qid = r[2].player_qid }, 'QID 중복'))
  it('등번호 중복', () => hasError((i) => { const r = rowsOf(i, 'm001', 'home'); r[1].shirt = r[2].shirt }, '등번호 중복'))
  it('등번호 빈칸', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].shirt = '' }, '등번호'))
  it('주장 0명', () => hasError((i) => { rowsOf(i, 'm001', 'home').forEach((r) => { r.captain = '' }) }, '주장'))
  it('주장 2명', () => hasError((i) => { rowsOf(i, 'm001', 'home')[0].captain = '1' }, '주장'))
  it('shirt_name 소문자', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].shirt_name = 'Baker' }, 'shirt_name'))
  it('shirt_name 숫자', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].shirt_name = 'BAKER2' }, 'shirt_name'))
  it('shirt_name 악센트', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].shirt_name = 'BÄKER' }, 'shirt_name'))
  it('글자 2개 미만', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].shirt_name = "A-'" }, '2개'))
  it('팀 골 합이 득점보다 크면 오류', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].goals = '1' }, '골'))
  it('월드컵인데 club 빈칸', () => hasError((i) => { rowsOf(i, 'm002', 'home')[1].club = '' }, 'club'))
  it('클럽 경기인데 club 있음', () => hasError((i) => { rowsOf(i, 'm001', 'home')[1].club = 'X FC' }, 'club'))
  it('클럽 경기 선수 국적 없음', () => hasError((i) => { i.players.find((p) => p.id === 'Q9002')!.nation_id = '' }, '국적'))
  it('국기 없는 국적(iso2 빈칸)', () => hasError((i) => { i.nations[0].iso2 = '' }, '국기'))
  it('국적 덮어쓰기는 국기 없는 국적을 대신하고 힌트에 쓰인다', () => {
    const r = run((i) => {
      i.nations[0].iso2 = ''
      i.nations.push({ id: 'Q29', name_ko: '스페인', name_en: 'Spain', iso2: 'es' })
      for (const p of i.players) i.nationsOverride.push({ player_qid: p.id, nation_id: 'Q29', note: '' })
    })
    expect(r.errors).toEqual([])
    expect(r.matches[0].home.players[0].hint).toEqual({ kind: 'nation', iso: 'es', name: '스페인' })
  })
  it('라인업에 없는 QID의 덮어쓰기는 무해', () => {
    const r = run((i) => { i.nationsOverride.push({ player_qid: 'Q999999999', nation_id: 'Q404', note: '' }) })
    expect(r.errors).toEqual([])
  })
  it('shirt_name 앞뒤·연속 공백', () => {
    for (const bad of [' BAKER', 'BAKER ', 'VAN  DIJK']) hasError((i) => { rowsOf(i, 'm001', 'home')[1].shirt_name = bad }, 'shirt_name')
  })
  it('팀 이름·stage 빈칸', () => {
    hasError((i) => { i.matches[0].home_ko = '' }, 'home_ko')
    hasError((i) => { i.matches[0].stage = '' }, 'stage')
  })
  it('typeLines는 COMPS·SLOTS와 같은 값', () => {
    const [c, sl] = typeLines()
    for (const x of COMPS) expect(c).toContain(`'${x}'`)
    for (const x of SLOTS) expect(sl).toContain(`'${x}'`)
    expect(c.split(' | ').length).toBe(COMPS.length)
    expect(sl.split(' | ').length).toBe(SLOTS.length)
  })
  it('players.csv에 없는 QID', () => hasError((i) => { i.players.splice(i.players.findIndex((p) => p.id === 'Q9002'), 1) }, 'players.csv'))
  it('formation 합 ≠ 10', () => hasError((i) => { rowsOf(i, 'm001', 'home').forEach((r) => { r.formation = '4-4-3' }) }, 'formation'))
  it('kit 형식', () => hasError((i) => { i.matches[0].home_kit = '#12345/#fff' }, 'kit'))

  it('draft: false면 unverified가 오류, draft: true면 포함하고 목록만', () => {
    const mark = (i: In) => { rowsOf(i, 'm002', 'away')[3].status = 'unverified' }
    const strict = run(mark)
    expect(strict.errors.join('\n')).toContain('unverified')
    expect(strict.unverified).toEqual(['m002-away'])
    const draft = run(mark, { draft: true })
    expect(draft.errors).toEqual([])
    expect(draft.unverified).toEqual(['m002-away'])
    expect(draft.matches.length).toBe(2)
  })

  it('excluded: 한 팀 11줄 전체면 허용, unverified로 안 센다, playable false', () => {
    const r = run((i) => { rowsOf(i, 'm002', 'away').forEach((x) => { x.status = 'excluded' }) })
    expect(r.errors).toEqual([])
    expect(r.unverified).toEqual([])
    const m = r.matches.find((x) => x.id === 'm002')!
    expect(m.away.playable).toBe(false)
    expect(m.home.playable).toBe(true)
  })
  it('excluded가 일부 줄만이면 오류', () => hasError((i) => { rowsOf(i, 'm002', 'away')[2].status = 'excluded' }, 'excluded'))
  it('한 경기 양 팀 모두 excluded면 오류', () => hasError((i) => {
    for (const s of ['home', 'away']) rowsOf(i, 'm002', s).forEach((x) => { x.status = 'excluded' })
  }, '양 팀'))

  it('경기 수 검사는 opts.expect가 있을 때만', () => {
    expect(run(() => {}).errors).toEqual([])
    const r = run(() => {}, { draft: false, expect: 200 })
    expect(r.errors.join('\n')).toContain('200')
  })

  it('letters', () => {
    expect(letters("O'SHEA")).toBe('OSHEA')
    expect(letters('VAN DIJK')).toBe('VANDIJK')
    expect(letters('ALEXANDER-ARNOLD')).toBe('ALEXANDERARNOLD')
  })
})

describe('missing-11 난이도', () => {
  it('teamScore는 ln(1+문서 수) 평균', () => {
    expect(teamScore([0, Math.E - 1])).toBeCloseTo(0.5)
  })
  it('assignTiers: 점수 내림차순 위 ⌈n/3⌉ easy, 나머지의 ⌈절반⌉ normal, 나머지 hard, 동점은 key 순', () => {
    const t = assignTiers([
      { key: 'm003-away', score: 5 }, { key: 'm001-home', score: 5 }, { key: 'm002-home', score: 4 },
      { key: 'm004-home', score: 3 }, { key: 'm005-home', score: 2 }, { key: 'm006-home', score: 1 }, { key: 'm007-home', score: 0 },
    ])
    expect([...t].filter(([, v]) => v === 'easy').map(([k]) => k).sort()).toEqual(['m001-home', 'm002-home', 'm003-away'])
    expect(t.get('m004-home')).toBe('normal')
    expect(t.get('m005-home')).toBe('normal')
    expect(t.get('m006-home')).toBe('hard')
    expect(t.get('m007-home')).toBe('hard')
    const tie = assignTiers([{ key: 'm002-home', score: 1 }, { key: 'm001-away', score: 1 }, { key: 'm001-home', score: 1 }, { key: 'm003-home', score: 1 }])
    expect(tie.get('m001-home')).toBe('easy')
    expect(tie.get('m001-away')).toBe('easy')
    expect(tie.get('m002-home')).toBe('normal')
    expect(tie.get('m003-home')).toBe('hard')
  })
  it('빌드: 팀마다 tier (4팀 → easy 2, normal 1, hard 1)', () => {
    const r = run(() => {})
    expect(r.errors).toEqual([])
    const [a, b] = r.matches
    expect([a.home.tier, a.away.tier, b.home.tier, b.away.tier]).toEqual(['easy', 'easy', 'normal', 'hard'])
  })
  it('excluded 팀은 등분에서 빠지고 hard로 채운다', () => {
    const r = run((i) => { rowsOf(i, 'm001', 'home').forEach((x) => { x.status = 'excluded' }) })
    expect(r.errors).toEqual([])
    const [a, b] = r.matches
    expect([a.home.tier, a.away.tier, b.home.tier, b.away.tier]).toEqual(['hard', 'easy', 'normal', 'hard'])
  })
  it('보정 CSV가 자동 결과를 덮는다', () => {
    const r = run((i) => { i.tierOverride.push({ match_id: 'm001', side: 'home', tier: 'hard', note: '테스트' }) })
    expect(r.errors).toEqual([])
    expect(r.matches[0].home.tier).toBe('hard')
  })
  it('보정 오류: 없는 팀', () => hasError((i) => { i.tierOverride.push({ match_id: 'm999', side: 'home', tier: 'hard', note: '' }) }, 'tier_override'))
  it('보정 오류: 잘못된 tier', () => hasError((i) => { i.tierOverride.push({ match_id: 'm001', side: 'home', tier: 'x', note: '' }) }, 'tier_override'))
  it('보정 오류: 중복', () => hasError((i) => {
    i.tierOverride.push({ match_id: 'm001', side: 'home', tier: 'hard', note: '' }, { match_id: 'm001', side: 'home', tier: 'easy', note: '' })
  }, 'tier_override'))
  it('보정 오류: excluded 팀', () => hasError((i) => {
    rowsOf(i, 'm001', 'home').forEach((x) => { x.status = 'excluded' })
    i.tierOverride.push({ match_id: 'm001', side: 'home', tier: 'hard', note: '' })
  }, 'tier_override'))
  it('출제 팀 선수의 문서 수가 없으면 오류', () => hasError((i) => { i.sitelinks.shift() }, 'sitelinks'))
})
