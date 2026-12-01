// Missing 11 라인업 CSV 검사·변환 (설계 docs/superpowers/specs/2026-12-01-missing-11-design.md §4). 순수 함수만.
// build-missing-11.ts가 data/missing-11/을 읽어 이 함수로 src/games/missing-11/data.ts를 만든다.
import { nationCodes } from './careerQuiz.ts'
import type { Row } from './wikidata.ts'

export const COMPS = ['월드컵', '유로', '챔스', 'UEFA컵/유로파', 'EPL', '라리가', '세리에A', '분데스리가', '리그1'] as const
export type Comp = (typeof COMPS)[number]
export const SLOTS = ['GK', 'RB', 'RWB', 'RCB', 'CB', 'LCB', 'LB', 'LWB', 'RDM', 'CDM', 'LDM', 'RM', 'RCM', 'CM', 'LCM', 'LM', 'RAM', 'CAM', 'LAM', 'RW', 'LW', 'RF', 'CF', 'LF', 'ST'] as const
export type SlotCode = (typeof SLOTS)[number]
export type Hint = { kind: 'nation'; iso: string; name: string } | { kind: 'club'; name: string }
export type Player = { slot: SlotCode; shirt: number; shirtName: string; nameKo: string; captain: boolean; goals: number; hint: Hint }
export const TIERS = ['easy', 'normal', 'hard'] as const
export type Tier = (typeof TIERS)[number]
export type Team = { name: string; formation: string; kit: [shirt: string, number: string]; players: Player[]; playable: boolean; tier: Tier }
export type Match = { id: string; date: string; comp: Comp; stage: string; homeGoals: number; awayGoals: number; note: string; home: Team; away: Team }

/** 팀 인지도 점수: 선발 선수 ln(1 + 위키 문서 수)의 평균 (난이도 설계 2026-12-01-missing-11-difficulty-design.md) */
export function teamScore(sitelinks: number[]): number {
  return sitelinks.reduce((a, n) => a + Math.log1p(n), 0) / sitelinks.length
}

/** 팀 키(`<match_id>-<side>`)를 점수 내림차순으로 3등분. 동점은 match_id, home 먼저 */
export function assignTiers(teams: { key: string; score: number }[]): Map<string, Tier> {
  const order = (k: string) => { const [id, side] = k.split('-'); return [id, side === 'home' ? 0 : 1] as const }
  const sorted = [...teams].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    const [ia, sa] = order(a.key), [ib, sb] = order(b.key)
    return ia < ib ? -1 : ia > ib ? 1 : sa - sb
  })
  const easy = Math.ceil(sorted.length / 3)
  const normal = Math.ceil((sorted.length - easy) / 2)
  return new Map(sorted.map((t, i) => [t.key, i < easy ? 'easy' : i < easy + normal ? 'normal' : 'hard']))
}

/** data.ts 머리에 쓰는 타입 선언(Comp·SlotCode). COMPS·SLOTS에서 만들어 어긋나지 않게 한다 */
export function typeLines(): string[] {
  const union = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(' | ')
  return [`export type Comp = ${union(COMPS)}`, `export type SlotCode = ${union(SLOTS)}`]
}

/** 월드컵·유로는 선수 힌트가 당시 소속 클럽, 클럽 경기는 국적 */
const NATIONAL: readonly string[] = ['월드컵', '유로']

export function letters(shirtName: string): string {
  return shirtName.replace(/[^A-Z]/g, '')
}

const SHIRT_NAME = /^[A-Z](?:[A-Z'-]| (?=[A-Z'-]))*$/
const KIT = /^#[0-9a-fA-F]{6}\/#[0-9a-fA-F]{6}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const INT = /^\d+$/

export function buildMatches(
  input: { matches: Row[]; lineups: Row[]; players: Row[]; nations: Row[]; namesKo: Row[]; nationsOverride: Row[]; sitelinks: Row[]; tierOverride: Row[] },
  opts: { draft: boolean; expect?: number },
): { matches: Match[]; errors: string[]; unverified: string[] } {
  const errors: string[] = []
  const unverified: string[] = []
  const players = new Map(input.players.map((p) => [p.id, p]))
  const namesKo = new Map(input.namesKo.map((r) => [r.entity_id, r.name_ko]))
  const nations = nationCodes(input.nations)
  // 국기 없는 국적(카탈루냐 등)을 경기 데이터에서만 덮어쓴다 (players.csv는 위키데이터 원본 그대로)
  const nationOverride = new Map(input.nationsOverride.map((r) => [r.player_qid, r.nation_id]))
  const links = new Map(input.sitelinks.map((r) => [r.player_qid, Number(r.sitelinks)]))
  const scores: { key: string; score: number }[] = []
  const knownIds = new Set(input.matches.map((m) => m.match_id))
  const byTeam = new Map<string, Row[]>()
  for (const l of input.lineups) {
    if (!knownIds.has(l.match_id)) errors.push(`lineups: matches.csv에 없는 경기 ${l.match_id}`)
    if (l.side !== 'home' && l.side !== 'away') { errors.push(`${l.match_id}: side는 home/away (${l.side})`); continue }
    const k = `${l.match_id}-${l.side}`
    const list = byTeam.get(k)
    if (list) list.push(l)
    else byTeam.set(k, [l])
  }

  const matches: Match[] = []
  const seenIds = new Set<string>()
  for (const m of input.matches) {
    const id = m.match_id
    if (seenIds.has(id)) errors.push(`${id}: match_id 중복`)
    seenIds.add(id)
    for (const k of ['home_ko', 'away_ko', 'stage'] as const) if (!m[k]?.trim()) errors.push(`${id}: ${k} 빈칸`)
    const national = NATIONAL.includes(m.competition)
    if (!(COMPS as readonly string[]).includes(m.competition)) errors.push(`${id}: competition 값 ${m.competition}`)
    if (!DATE.test(m.date)) errors.push(`${id}: date 형식 (${m.date})`)
    for (const k of ['home_goals', 'away_goals'] as const) if (!INT.test(m[k])) errors.push(`${id}: ${k}는 정수 (${m[k]})`)

    const team = (side: 'home' | 'away'): Team => {
      const at = `${id} ${side}`
      const rows = byTeam.get(`${id}-${side}`) ?? []
      const goals = Number(m[`${side}_goals`])
      const kit = m[`${side}_kit`] ?? ''
      if (!KIT.test(kit)) errors.push(`${at}: kit 형식은 #rrggbb/#rrggbb (${kit})`)
      const [kitShirt = '', kitNumber = ''] = kit.split('/')
      if (rows.length !== 11) errors.push(`${at}: 11명이어야 함 (${rows.length}명)`)
      const formation = rows[0]?.formation ?? ''
      if (rows.some((r) => r.formation !== formation)) errors.push(`${at}: formation이 줄마다 다름`)
      const sum = formation.split('-').reduce((s, x) => s + (INT.test(x) ? Number(x) : NaN), 0)
      if (!/^\d+(-\d+)+$/.test(formation) || sum !== 10) errors.push(`${at}: formation 숫자 합이 10이어야 함 (${formation})`)
      const gk = rows.filter((r) => r.slot === 'GK').length
      if (gk !== 1) errors.push(`${at}: GK는 정확히 1명이어야 함 (${gk}명)`)
      const captains = rows.filter((r) => r.captain === '1').length
      if (captains !== 1) errors.push(`${at}: 주장은 정확히 1명이어야 함 (${captains}명)`)
      const ids = new Set<string>()
      const shirts = new Set<number>()
      let goalSum = 0
      const built: Player[] = []
      for (const r of rows) {
        const who = `${at} ${r.player_qid} ${r.shirt_name}`
        if (!(SLOTS as readonly string[]).includes(r.slot)) errors.push(`${who}: 모르는 slot ${r.slot}`)
        if (ids.has(r.player_qid)) errors.push(`${who}: 팀 안 QID 중복`)
        ids.add(r.player_qid)
        const shirt = INT.test(r.shirt) ? Number(r.shirt) : NaN
        if (!(shirt >= 1 && shirt <= 99)) errors.push(`${who}: 등번호는 1~99 (${r.shirt || '빈칸'})`)
        else if (shirts.has(shirt)) errors.push(`${who}: 등번호 중복 ${shirt}`)
        shirts.add(shirt)
        if (!SHIRT_NAME.test(r.shirt_name)) errors.push(`${who}: shirt_name은 대문자 A–Z와 공백·-·'만`)
        else if (letters(r.shirt_name).length < 2) errors.push(`${who}: shirt_name 글자(A–Z)가 2개 이상이어야 함`)
        const g = r.goals === '' ? 0 : INT.test(r.goals) ? Number(r.goals) : NaN
        if (Number.isNaN(g)) errors.push(`${who}: goals는 정수 (${r.goals})`)
        else goalSum += g
        if (r.status === 'unverified') { /* 아래에서 팀 단위로 센다 */ }
        else if (r.status !== 'verified' && r.status !== 'excluded') errors.push(`${who}: status는 verified/unverified/excluded (${r.status})`)
        const p = players.get(r.player_qid)
        if (!p) errors.push(`${who}: players.csv에 없음`)
        let hint: Hint
        if (national) {
          if (!r.club) errors.push(`${who}: ${m.competition} 경기는 club 필수`)
          hint = { kind: 'club', name: r.club }
        } else {
          if (r.club) errors.push(`${who}: 클럽 경기는 club이 빈칸이어야 함 (${r.club})`)
          const nid = nationOverride.get(r.player_qid) || p?.nation_id
          const n = nid ? nations[nid] : undefined
          if (p && !n) errors.push(`${who}: 클럽 경기 선수 국적(nation_id) 없음`)
          else if (n && !n[0]) errors.push(`${who}: 클럽 경기 선수 국적 ${n[1]}에 국기(iso2)가 없음`)
          hint = { kind: 'nation', iso: n?.[0] ?? '', name: n?.[1] ?? '' }
        }
        built.push({
          slot: r.slot as SlotCode,
          shirt,
          shirtName: r.shirt_name,
          nameKo: namesKo.get(r.player_qid) || p?.name_ko || '',
          captain: r.captain === '1',
          goals: Number.isNaN(g) ? 0 : g,
          hint,
        })
      }
      if (goalSum > goals) errors.push(`${at}: 선수 골 합 ${goalSum}이 팀 득점 ${goals}보다 큼`)
      const excludedRows = rows.filter((r) => r.status === 'excluded').length
      if (excludedRows > 0 && excludedRows !== rows.length) errors.push(`${at}: excluded는 팀의 모든 줄에 있거나 하나도 없어야 함 (${excludedRows}/${rows.length}줄)`)
      const playable = excludedRows === 0
      if (playable && rows.some((r) => r.status === 'unverified')) {
        unverified.push(`${id}-${side}`)
        if (!opts.draft) errors.push(`${at}: unverified (공개 빌드는 0개여야 함)`)
      }
      if (playable) {
        const nums = rows.map((r) => links.get(r.player_qid))
        const lost = rows.filter((_, j) => !Number.isInteger(nums[j])).map((r) => r.player_qid)
        if (lost.length) errors.push(`${at}: sitelinks.csv에 문서 수 없음 (${lost.join(' ')}) → npm run football:missing-11-sitelinks`)
        else scores.push({ key: `${id}-${side}`, score: teamScore(nums as number[]) })
      }
      // GK 먼저, 나머지는 데이터 순서
      built.sort((a, b) => Number(b.slot === 'GK') - Number(a.slot === 'GK'))
      return { name: m[`${side}_ko`], formation, kit: [kitShirt, kitNumber], players: built, playable, tier: 'hard' }
    }

    const home = team('home')
    const away = team('away')
    if (!home.playable && !away.playable) errors.push(`${id}: 양 팀 모두 excluded (한 경기에 한 팀만 제외 가능)`)
    matches.push({
      id,
      date: m.date,
      comp: m.competition as Comp,
      stage: m.stage,
      homeGoals: Number(m.home_goals),
      awayGoals: Number(m.away_goals),
      note: m.note ?? '',
      home,
      away,
    })
  }
  // 난이도: 출제 팀만 3등분, 보정 CSV가 덮는다. excluded 팀은 'hard'로 남는다(출제 안 됨)
  const tiers = assignTiers(scores)
  const teamOf = new Map<string, Team>(matches.flatMap((m): [string, Team][] => [[`${m.id}-home`, m.home], [`${m.id}-away`, m.away]]))
  const overridden = new Set<string>()
  for (const r of input.tierOverride) {
    const k = `${r.match_id}-${r.side}`
    const t = teamOf.get(k)
    if (!t) errors.push(`tier_override: 없는 팀 ${k}`)
    else if (!t.playable) errors.push(`tier_override: excluded 팀 ${k}`)
    else if (!(TIERS as readonly string[]).includes(r.tier)) errors.push(`tier_override: ${k} tier는 easy/normal/hard (${r.tier})`)
    else if (overridden.has(k)) errors.push(`tier_override: ${k} 중복`)
    else { overridden.add(k); tiers.set(k, r.tier as Tier) }
  }
  for (const [k, t] of teamOf) if (t.playable) t.tier = tiers.get(k) ?? 'hard'
  if (opts.expect !== undefined && input.matches.length !== opts.expect) {
    errors.push(`경기 수는 ${opts.expect}개여야 함 (${input.matches.length}개)`)
  }
  return { matches, errors, unverified }
}
