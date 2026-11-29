// 한 해짜리 경력의 반 시즌 정하기. 위키백과 정보상자로 더한 경력 중 가을–봄 리그에서 시작·끝이 같은 해(Y–Y)인데
// 경력 통계 표가 없어 반 시즌을 못 정한 줄을, 정보상자 앞뒤 경력(halfFromNeighbours)으로 정해 fix 줄로 쓴다.
//
//   npm run football:halves -- [--min-pop 50]
//
// 출력: data/football/half_spells.csv (생성 파일, 직접 고치지 않는다). football:seasons가 wikipedia_spells.csv 다음에 반영한다.
// fix 줄은 원래 경력(source_ref manual:선수:팀:Y)의 날짜만 바꾸므로 여러 번 반영해도 같다. 못 정한 줄은 그대로(시즌 계산이 1~6월로 추정).
// 위키백과 응답은 .cache/honours에 캐시한다(football:gaps와 같은 곳).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { halfFromNeighbours } from './gaps.ts'
import { parsePlayerInfobox } from './honourParsers.ts'
import { MANUAL_SPELL_COLUMNS } from './manualSpells.ts'
import { calendarOf } from './seasons.ts'
import { log } from './wdqs.ts'
import { parseCsv, toCsv } from './wikidata.ts'
import { titlesToQids, wikitexts } from './wikipedia.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const minPop = Number(get('min-pop') ?? 50)
const dir = 'data/football'
const read = (f: string) => parseCsv(readFileSync(join(dir, f), 'utf8'))

const teams = new Map(read('teams.csv').map((t) => [t.id, t]))
const players = new Map(read('players.csv').map((p) => [p.id, p]))
const todo = read('wikipedia_spells.csv').filter((r) => r.action === 'add' && /^\d{4}$/.test(r.start_date) && r.start_date === r.end_date
  && players.has(r.player_id) && Number(players.get(r.player_id)!.popularity || 0) >= minPop
  && calendarOf(teams.get(r.team_id)?.nation_id, Number(r.start_date)) === 'split')
log(`반 시즌을 못 정한 한 해짜리 경력 ${todo.length}줄 (인지도 ${minPop} 이상, 가을–봄 리그)`)

const titleOf = (u: string) => decodeURIComponent(u.replace('https://en.wikipedia.org/wiki/', '')).replace(/_/g, ' ')
const cache = { dir: '.cache/honours', refresh: false }
const opts = { minIntervalMs: 2000 }
const pages = await wikitexts([...new Set(todo.map((r) => titleOf(r.source_url)))], cache, fetch, opts)
const raw = new Map([...pages].map(([t, p]) => [t, parsePlayerInfobox(p.text)]))
const clubs = await titlesToQids([...new Set([...raw.values()].flat().map((s) => s.club))], cache, fetch, opts)

const rows: Record<string, string>[] = []
for (const r of todo) {
  const y = Number(r.start_date)
  const stints = (raw.get(titleOf(r.source_url)) ?? []).flatMap((s) => (clubs.has(s.club) ? [{ team: clubs.get(s.club)!, from: s.from, to: s.to, loan: s.loan }] : []))
  const i = stints.findIndex((s) => s.team === r.team_id && s.from === y && s.to === y)
  const half = i < 0 ? null : halfFromNeighbours(stints, i)
  if (!half) continue
  rows.push({
    action: 'fix', player_id: r.player_id, team_id: '', source_ref: `manual:${r.player_id}:${r.team_id}:${y}`,
    start_date: half === 'first' ? `${y}-01-01` : `${y}-07-01`, end_date: half === 'first' ? `${y}-06-30` : `${y}-12-31`, loan: '',
    source_url: r.source_url, note: `${r.note.replace(/ · .*/, '')} · 반 시즌 ${half === 'first' ? '1~6월' : '7~12월'}: 정보상자 앞뒤 경력`,
  })
}
rows.sort((x, y) => x.player_id.localeCompare(y.player_id) || x.source_ref.localeCompare(y.source_ref))
writeFileSync(join(dir, 'half_spells.csv'), toCsv([...MANUAL_SPELL_COLUMNS], rows))
const first = rows.filter((r) => r.start_date.endsWith('-01-01')).length
log(`정함 ${rows.length}줄 (1~6월 ${first}, 7~12월 ${rows.length - first}), 못 정함 ${todo.length - rows.length}줄 → ${join(dir, 'half_spells.csv')}. 다음: npm run football:seasons`)
