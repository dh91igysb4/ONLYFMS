// 한 해짜리 경력의 반 시즌 정하기. 위키백과 정보상자로 더한 경력 중 가을–봄 리그에서 시작·끝이 같은 해(Y–Y)인데
// 경력 통계 표가 없어 반 시즌을 못 정한 줄을 다음 순서로 정해 fix 줄로 쓴다.
//   1. 영어 위키백과 본문의 날짜 문장(halfFromBody, 1~6월 99%·7~12월 92%)
//   2. 영어 정보상자 앞뒤 경력(halfFromNeighbours, 1~6월 92%·7~12월 89%)
//   3. 이탈리아어·스페인어·포르투갈어·프랑스어·독일어 본문의 날짜 문장(1~6월만, 99%)
// 정확도는 경력 통계 표로 답을 아는 줄에 대 본 값(2026-11-29).
//
//   npm run football:halves -- [--min-pop 50]
//
// 출력: data/football/half_spells.csv (생성 파일, 직접 고치지 않는다). football:seasons가 wikipedia_spells.csv 다음에 반영한다.
// fix 줄은 원래 경력(source_ref manual:선수:팀:Y)의 날짜만 바꾸므로 여러 번 반영해도 같다. 사람이 manual/spells.csv에 고친 줄은 건너뛴다.
// 못 정한 줄은 그대로(시즌 계산이 1~6월로 추정). 위키백과·위키데이터 응답은 .cache/honours·.cache/wikidata에 캐시한다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { halfFromNeighbours, splitSameStart } from './gaps.ts'
import { bodySentences, clubWords, halfFromBody } from './halves.ts'
import { parsePlayerInfobox } from './honourParsers.ts'
import { MANUAL_SPELL_COLUMNS } from './manualSpells.ts'
import { calendarOf } from './seasons.ts'
import { fetchRetry, log } from './wdqs.ts'
import { parseCsv, toCsv } from './wikidata.ts'
import { titlesToQids, wikitexts } from './wikipedia.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const minPop = Number(get('min-pop') ?? 50)
const dir = 'data/football'
const read = (f: string) => parseCsv(readFileSync(join(dir, f), 'utf8'))
const OTHER = ['it', 'es', 'pt', 'fr', 'de']

const teams = new Map(read('teams.csv').map((t) => [t.id, t]))
const players = new Map(read('players.csv').map((p) => [p.id, p]))
const aliases = new Map<string, string[]>()
for (const r of read('aliases.csv')) if (teams.has(r.entity_id)) aliases.set(r.entity_id, [...(aliases.get(r.entity_id) ?? []), r.alias])
const byHand = new Set(read('manual/spells.csv').filter((r) => r.action === 'fix').map((r) => r.source_ref))
const refOf = (r: Record<string, string>) => `manual:${r.player_id}:${r.team_id}:${r.start_date}`
const todo = splitSameStart(read('wikipedia_spells.csv')).filter((r) => r.action === 'add' && /^\d{4}$/.test(r.start_date) && r.start_date === r.end_date
  && players.has(r.player_id) && Number(players.get(r.player_id)!.popularity || 0) >= minPop
  && calendarOf(teams.get(r.team_id)?.nation_id, Number(r.start_date)) === 'split' && !byHand.has(refOf(r)))
log(`반 시즌을 못 정한 한 해짜리 경력 ${todo.length}줄 (인지도 ${minPop} 이상, 가을–봄 리그, 직접 고친 줄 제외)`)

const titleOf = (u: string) => decodeURIComponent(u.replace('https://en.wikipedia.org/wiki/', '')).replace(/_/g, ' ')
const cache = { dir: '.cache/honours', refresh: false }
const opts = { minIntervalMs: 2000 }
const pages = await wikitexts([...new Set(todo.map((r) => titleOf(r.source_url)))], cache, fetch, opts)
const raw = new Map([...pages].map(([t, p]) => [t, parsePlayerInfobox(p.text)]))
const clubs = await titlesToQids([...new Set([...raw.values()].flat().map((s) => s.club))], cache, fetch, opts)

// 다른 언어 문서 제목(위키데이터 sitelink, 캐시)
const slFile = '.cache/wikidata/sitelinks-halves.json'
if (!existsSync('.cache/wikidata')) mkdirSync('.cache/wikidata', { recursive: true })
const sl: Record<string, Record<string, string>> = existsSync(slFile) ? JSON.parse(readFileSync(slFile, 'utf8')) : {}
const need = [...new Set(todo.map((r) => r.player_id))].filter((i) => !sl[i])
const UA = process.env.WIKIPEDIA_UA ?? 'ONLYFMS-data/0.1 (https://github.com/dh91igysb4/ONLYFMS; football quiz for friends)'
for (let i = 0; i < need.length; i += 50) {
  const ids = need.slice(i, i + 50)
  for (let tries = 1; ; tries++) {
    const res = await fetchRetry(fetch, `https://www.wikidata.org/w/api.php?action=wbgetentities&props=sitelinks&format=json&ids=${ids.join('|')}`, { headers: { 'User-Agent': UA } })
    if (res.ok) {
      const j = await res.json() as { entities: Record<string, { sitelinks?: Record<string, { title: string }> }> }
      for (const [q, e] of Object.entries(j.entities)) sl[q] = Object.fromEntries(OTHER.flatMap((l) => (e.sitelinks?.[`${l}wiki`] ? [[l, e.sitelinks[`${l}wiki`].title]] : [])))
      break
    }
    if (tries >= 6) throw new Error(`위키데이터 ${res.status}`)
    await new Promise((x) => setTimeout(x, 30000 * tries))
  }
  writeFileSync(slFile, JSON.stringify(sl))
  await new Promise((x) => setTimeout(x, 1500))
}
const other: Record<string, Map<string, { title: string; text: string }>> = {}
for (const lang of OTHER) other[lang] = await wikitexts([...new Set(todo.map((r) => sl[r.player_id]?.[lang]).filter(Boolean))], cache, fetch, { ...opts, lang })

const rows: Record<string, string>[] = []
const how: Record<string, number> = {}
for (const r of todo) {
  const y = Number(r.start_date)
  const words = clubWords([teams.get(r.team_id)?.name_en ?? '', ...(aliases.get(r.team_id) ?? [])])
  let half: 'first' | 'second' | null = null, why = ''
  const en = pages.get(titleOf(r.source_url))
  const body = en ? halfFromBody(bodySentences(en.text), 'en', words, y) : null
  if (body) { half = body.half; why = `위키백과 본문: "${body.why}"` }
  if (!half) {
    const stints = (raw.get(titleOf(r.source_url)) ?? []).flatMap((s) => (clubs.has(s.club) ? [{ team: clubs.get(s.club)!, from: s.from, to: s.to, loan: s.loan }] : []))
    const i = stints.findIndex((s) => s.team === r.team_id && s.from === y && s.to === y)
    half = i < 0 ? null : halfFromNeighbours(stints, i)
    if (half) why = '정보상자 앞뒤 경력'
  }
  let url = r.source_url
  if (!half) {
    for (const lang of OTHER) {
      const p = other[lang].get(sl[r.player_id]?.[lang] ?? '')
      const b = p ? halfFromBody(bodySentences(p.text), lang, words, y) : null
      if (b?.half === 'first') { half = 'first'; why = `${lang} 위키백과 본문: "${b.why}"`; url = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p!.title.replace(/ /g, '_'))}`; break }
    }
  }
  if (!half) continue
  how[why.replace(/:.*/, '')] = (how[why.replace(/:.*/, '')] ?? 0) + 1
  rows.push({
    action: 'fix', player_id: r.player_id, team_id: '', source_ref: refOf(r),
    start_date: half === 'first' ? `${y}-01-01` : `${y}-07-01`, end_date: half === 'first' ? `${y}-06-30` : `${y}-12-31`, loan: '',
    source_url: url, note: `${r.note.replace(/ · .*/, '')} · 반 시즌 ${half === 'first' ? '1~6월' : '7~12월'}: ${why.replace(/\s+/g, ' ')}`,
  })
}
rows.sort((x, y) => x.player_id.localeCompare(y.player_id) || x.source_ref.localeCompare(y.source_ref))
writeFileSync(join(dir, 'half_spells.csv'), toCsv([...MANUAL_SPELL_COLUMNS], rows))
const first = rows.filter((r) => r.start_date.endsWith('-01-01')).length
log(`정함 ${rows.length}줄 (1~6월 ${first}, 7~12월 ${rows.length - first}; ${Object.entries(how).map(([k, v]) => `${k} ${v}`).join(', ')}), 못 정함 ${todo.length - rows.length}줄 → ${join(dir, 'half_spells.csv')}. 다음: npm run football:seasons`)
