// 빠진 경력 찾기 (순수 함수). 위키백과 정보상자의 성인 클럽 경력과 spells.csv를 비교해 manual/spells.csv에 넣을 add 줄 후보를 만든다.
// 위키데이터 경력이 날짜 없이 있거나(수집에서 빠짐) 아예 없는 경우를 잡는다. 대상 클럽(pool)만 본다. 자동으로 반영하지 않는다.
// 수집 도구: find-gaps.ts (npm run football:gaps)
import { MANUAL_SPELL_COLUMNS } from './manualSpells.ts'

export type Stint = { team: string; from: number; to: number | null; loan: boolean }
export type ManualRow = Record<typeof MANUAL_SPELL_COLUMNS[number], string>

export function wikiUrl(title: string): string {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_')).replace(/'/g, '%27')}`
}

/**
 * stints: 정보상자 경력(클럽 문서를 QID로 바꾼 것, 못 바꾼 칸은 뺀 상태). spells: 그 선수의 기존 경력.
 * 대상 클럽 경력 중 [from, now]와 겹치고 같은 팀 기존 경력과 한 해도 겹치지 않는 것을 add 줄로 돌려준다(연도 단위).
 */
export function findGaps(i: {
  player: string; name: string; title: string; stints: readonly Stint[]
  spells: readonly { team_id: string; start_date: string; end_date: string }[]
  pool: ReadonlySet<string>; from: number; now: number
}): ManualRow[] {
  const year = (d: string) => Number(d.slice(0, 4))
  const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 <= b1 && b0 <= a1
  const out: ManualRow[] = []
  for (const s of i.stints) {
    const end = s.to ?? i.now
    if (!i.pool.has(s.team) || !overlaps(s.from, end, i.from, i.now)) continue
    if (i.spells.some((x) => x.team_id === s.team && overlaps(s.from, end, year(x.start_date), x.end_date ? year(x.end_date) : i.now))) continue
    out.push({
      action: 'add', player_id: i.player, team_id: s.team, source_ref: '', start_date: String(s.from), end_date: s.to === null ? '' : String(s.to),
      loan: String(s.loan), source_url: wikiUrl(i.title), note: `${i.name} · 위키백과 정보상자`,
    })
  }
  return out
}

/**
 * 클럽 문서의 선수단 표({{Fs player}}·{{Football squad player}})에서 선수 문서 제목을 뽑는다(링크 없는 이름은 뺀다).
 * 위키데이터 소속(P54)이 최근 이적을 못 따라간 선수(예: 브렌던 에런슨 리즈, 크리스토페르 아예르 브렌트퍼드)를 찾는 후보로 쓴다.
 */
export function squadPlayerTitles(text: string): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/\{\{\s*(?:fs player|football squad player)\s*\|([^{}]*)\}\}/gi)) {
    const name = /\|\s*name\s*=\s*\[\[([^\]|]+)/i.exec(`|${m[1]}`)
    if (name) out.add(name[1].trim())
  }
  return [...out]
}

/**
 * 위키데이터에 열린 채(종료일 없음) 남은 경력 중 정보상자로는 끝난 것 → fix 줄(종료 연도).
 * 시작 연도가 1년 안으로 맞는 같은 팀 정보상자 경력을 고르고, 그 경력이 끝났으면 그 해로 닫는다.
 * 정보상자에 맞는 경력이 없으면(클럽 문서를 못 이었을 수 있다) 건드리지 않는다. 예: 아마드 디알로 선덜랜드 임대(2022–23)가 2026시즌까지 열려 있었다.
 */
export function staleOpenSpells(i: {
  player: string; name: string; title: string; now: number; stints: readonly Stint[]
  spells: readonly { team_id: string; start_date: string; end_date: string; source_ref: string }[]
}): ManualRow[] {
  const out: ManualRow[] = []
  for (const s of i.spells) {
    if (s.end_date || !s.source_ref) continue
    const y = Number(s.start_date.slice(0, 4))
    const near = i.stints.filter((x) => x.team === s.team_id && Math.abs(x.from - y) <= 1)
    // 같은 해 근처에 아직 열린 구간도 있으면(임대 뒤 완전 이적: 엠레 잔 도르트문트 2020 임대 → 2020– ) 닫지 않는다
    if (near.some((x) => x.to === null || x.to >= i.now)) continue
    const m = near.sort((a, b) => Math.abs(a.from - y) - Math.abs(b.from - y))[0]
    if (!m || m.to === null || m.to > i.now || m.to < y) continue
    out.push({
      action: 'fix', player_id: i.player, team_id: '', source_ref: s.source_ref, start_date: '', end_date: String(m.to), loan: '',
      source_url: wikiUrl(i.title), note: `${i.name} · 위키백과 정보상자 (열린 경력 닫기)`,
    })
  }
  return out
}

/**
 * 빠진 경력 후보가 이름이 바뀐 같은 클럽의 다른 ID로 이미 있는지(자크 주아: DB Beerschot A.C. 2017–2018, 위키백과 K Beerschot VA 2017–2018).
 * 같은 나라의 다른 팀에 시작·끝 연도가 똑같은 경력이 있으면 같은 경력으로 본다(끝이 비면 nowYear)
 */
export function sameSpellAtOtherClub(
  row: { player_id: string; team_id: string; start_date: string; end_date: string },
  spells: readonly { player_id: string; team_id: string; start_date: string; end_date: string }[],
  nationOf: ReadonlyMap<string, string>, nowYear: number,
): boolean {
  const y = (d: string, dflt: number) => (d ? Number(d.slice(0, 4)) : dflt)
  const a = y(row.start_date, 0), b = y(row.end_date, nowYear), n = nationOf.get(row.team_id)
  return spells.some((s) => s.player_id === row.player_id && s.team_id !== row.team_id && nationOf.get(s.team_id) === n
    && y(s.start_date, 0) === a && y(s.end_date, nowYear) === b)
}

/** 셀 텍스트: 셀 속성(rowspan="3" |)을 떼고 링크는 표시 이름으로 */
function cellText(raw: string): { text: string; link: string } {
  let c = raw
  // 속성 구분 '|'(링크·틀 안이 아닌 첫 '|') 앞을 뗀다
  let depth = 0
  for (let i = 0; i < c.length; i++) {
    const two = c.slice(i, i + 2)
    if (two === '[[' || two === '{{') { depth++; i++; continue }
    if (two === ']]' || two === '}}') { depth--; i++; continue }
    if (c[i] === '|' && depth === 0) { if (/=/.test(c.slice(0, i))) c = c.slice(i + 1); break }
  }
  const m = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(c)
  const text = c.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\{\{[^}]*\}\}/g, '').replace(/'''?|<[^>]+>/g, '').trim()
  return { text, link: m ? m[1].replace(/#.*/, '').trim() : '' }
}

/**
 * 경력 통계 표(wikitable)의 클럽별 시즌. 키는 'S:<시작 연도>'(가을–봄 시즌 2004–05) 또는 'C:<연도>'(봄–가을 시즌 2004).
 * 클럽 칸은 시즌 칸 앞에 링크로 있고(rowspan이면 다음 줄들은 비어 앞 클럽을 잇는다). 클럽 키는 링크 대상 문서 제목
 */
export function statsSeasons(text: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const table of text.match(/\{\|[\s\S]*?\n\|\}/g) ?? []) {
    let club = ''
    for (const row of table.split(/\n\|-[^\n]*/)) {
      const cells = row.split('\n').filter((l) => /^[|!]/.test(l) && !/^\{\||^\|\}/.test(l))
        .flatMap((l) => l.slice(1).split(/\|\||!!/)).map(cellText)
      const si = cells.findIndex((c) => /^\d{4}(\s*[–—\-/]\s*(\d{2}|\d{4}))?$/.test(c.text))
      if (si < 0) continue
      const before = cells.slice(0, si).filter((c) => c.link)
      if (before.length) club = before[before.length - 1].link
      if (!club) continue
      const m = /^(\d{4})(?:\s*[–—\-/]\s*(\d{2}|\d{4}))?$/.exec(cells[si].text)!
      const key = m[2] ? `S:${m[1]}` : `C:${m[1]}`
      if (!out.has(club)) out.set(club, new Set())
      out.get(club)!.add(key)
    }
  }
  return out
}

/** 한 해짜리 경력(Y–Y)의 날짜를 통계 표 시즌으로 정한다. 가을–봄 시즌 정보가 없으면 null(연도 그대로 둔다) */
export function singleYearDates(year: number, seasons: ReadonlySet<string> | undefined): { start: string; end: string } | null {
  if (!seasons) return null
  const late = seasons.has(`S:${year - 1}`), early = seasons.has(`S:${year}`)
  if (late && early) return { start: `${year}-01-01`, end: `${year}-12-31` }
  if (late) return { start: `${year}-01-01`, end: `${year}-06-30` }
  if (early) return { start: `${year}-07-01`, end: `${year}-12-31` }
  return null
}

/**
 * 한 해짜리 경력(stints[i], Y–Y)의 반 시즌을 정보상자 앞뒤 경력으로 추정한다(경력 통계 표가 없을 때).
 * - 뒤 경력 중 같은 해 Y에 시작한 다른 팀이 있으면 앞 반(1~6월)
 * - 앞 경력 중 다른 팀 한 해짜리 Y 경력이 있으면 뒤 반(7~12월)
 * - 완전 이적이고, 앞 경력 중 Y에 끝난 다른 팀 여러 해 경력이 있고, 뒤 경력이 Y+1에 시작하면 뒤 반
 * Y를 사이에 두고 걸친 경력과, 임대면 바로 앞 완전 이적 경력(원 소속)은 보지 않는다. 못 정하면 null.
 * 경력 통계 표로 답을 아는 3,712줄에 대 본 정확도(2026-11-29): 앞 반 92%, 뒤 반 둘째 규칙 95%·셋째 82%.
 * 임대에서 앞 팀이 그해 끝난 경우는 반반이라 정하지 않는다.
 */
export function halfFromNeighbours(stints: readonly Stint[], i: number): 'first' | 'second' | null {
  const t = stints[i], y = t.from
  let parent = -1
  if (t.loan) for (let j = i - 1; j >= 0; j--) if (!stints[j].loan) { parent = j; break }
  const others = stints.flatMap((s, j) => (j !== i && j !== parent && s.team !== t.team && !(s.from < y && (s.to ?? Infinity) > y) ? [{ s, j }] : []))
  if (others.some(({ s, j }) => j > i && s.from === y)) return 'first'
  if (others.some(({ s, j }) => j < i && s.from === y && s.to === y)) return 'second'
  if (!t.loan && others.some(({ s, j }) => j < i && s.from < y && s.to === y) && others.some(({ s, j }) => j > i && s.from === y + 1)) return 'second'
  return null
}

/**
 * 같은 선수·클럽·시작 연도의 add 줄이 여럿이면 source_ref(manual:선수:팀:시작일)가 겹쳐 앞 줄이 사라진다.
 * 정보상자의 "임대 Y–Y → 같은 클럽 완전 이적 Y–"(겨울 임대 뒤 여름 완전 이적)를 두 줄로 나눈다:
 * 임대는 Y-01-01~Y-06-30(날짜가 있으면 그대로), 나머지는 임대 끝 다음 날부터. 겹치던 옛 ref는 delete 줄로 지운다(spells.csv에 반영돼 있으므로).
 * 임대가 없는 겹침은 끝이 가장 늦은 줄 하나만 남긴다. 겹치지 않는 줄은 그대로.
 */
export function splitSameStart(rows: readonly Record<string, string>[]): Record<string, string>[] {
  const key = (r: Record<string, string>) => `${r.player_id}|${r.team_id}|${r.start_date}`
  const groups = new Map<string, Record<string, string>[]>()
  for (const r of rows) if (r.action === 'add') groups.set(key(r), [...(groups.get(key(r)) ?? []), r])
  const endKey = (r: Record<string, string>) => r.end_date || '9999'
  const nextDay = (d: string) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10) }
  const out: Record<string, string>[] = []
  const done = new Set<string>()
  for (const r of rows) {
    const g = r.action === 'add' ? groups.get(key(r))! : [r]
    if (g.length === 1) { out.push(r); continue }
    if (done.has(key(r))) continue
    done.add(key(r))
    const uniq = [...new Map(g.map((x) => [`${x.end_date}|${x.loan}`, x])).values()]
    if (uniq.length === 1) { out.push(uniq[0]); continue }
    const y = r.start_date.slice(0, 4)
    const loans = uniq.filter((x) => x.loan === 'true' && (x.end_date === y || x.end_date.startsWith(`${y}-`)))
    const rest = uniq.filter((x) => !loans.includes(x))
    if (loans.length !== 1 || !rest.length) { out.push(uniq.reduce((a, b) => (endKey(b) > endKey(a) ? b : a))); continue }
    const loan = { ...loans[0] }
    if (/^\d{4}$/.test(loan.start_date)) { loan.start_date = `${y}-01-01`; if (loan.end_date === y) loan.end_date = `${y}-06-30` }
    if (!/^\d{4}-/.test(loan.end_date)) { out.push(rest.reduce((a, b) => (endKey(b) > endKey(a) ? b : a))); continue }
    const after: Record<string, string> = { ...rest.reduce((a, b) => (endKey(b) > endKey(a) ? b : a)), start_date: nextDay(loan.end_date) }
    if (after.end_date && endKey(after).slice(0, 4) < after.start_date.slice(0, 4)) { out.push(rest.reduce((a, b) => (endKey(b) > endKey(a) ? b : a))); continue }
    out.push({ ...r, action: 'delete', team_id: '', source_ref: `manual:${r.player_id}:${r.team_id}:${r.start_date}`, start_date: '', end_date: '', loan: '', note: `${r.note} (같은 해 임대·완전 이적을 두 줄로 나눔)` })
    out.push(loan, after)
  }
  return out
}
