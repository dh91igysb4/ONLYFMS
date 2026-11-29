// 경력(spells.csv)에서 시즌 소속(season_memberships.csv)을 계산한다. 설계 docs/superpowers/specs/2026-11-01-football-data-layer-design.md §3.6.
//
//   npm run football:seasons -- [--as-of 2026-11-05] [--from 1987] [--to 2026] [--dir data/football]
//
// 수집(football:fetch)이나 openfootball 반영 뒤, 또는 manual/spells.csv를 고친 뒤에 돌린다. 네트워크를 쓰지 않는다.
// 먼저 직접 입력 경력(manual/spells.csv, 설계 §5.3)을 spells.csv에 반영해 다시 쓰고(다시 수집하지 않아도 되게), 그다음 계산한다.
// --as-of: 열린 경력을 어디까지로 볼지(기본 오늘). --from/--to: 시즌 범위(기본 HISTORY_FROM(1987) ~ 현재 시즌).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HISTORY_FROM } from './leagues.ts'
import { splitSameStart } from './gaps.ts'
import { applyManualSpells, mergeTeams } from './manualSpells.ts'
import { FILES, sortRows } from './schema.ts'
import { deriveMemberships, MEMBERSHIP_COLUMNS } from './seasons.ts'
import { currentSeason, parseCsv, toCsv, type Spell } from './wikidata.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const today = get('as-of') ?? new Date().toISOString().slice(0, 10)
if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`--as-of는 YYYY-MM-DD: ${today}`)
const to = Number(get('to') ?? currentSeason(new Date(`${today}T00:00:00Z`)))
const from = Number(get('from') ?? HISTORY_FROM)
const dir = get('dir') ?? 'data/football'

const read = (f: string) => parseCsv(readFileSync(join(dir, f), 'utf8'))
const teams = read('teams.csv')
const nations = new Map(teams.map((t) => [t.id, t.nation_id]))

// 1. 직접 입력 경력 반영 (여러 번 반영해도 결과가 같다)
const spellsFile = join(dir, 'spells.csv')
const before = readFileSync(spellsFile, 'utf8')
const known = {
  players: new Set(read('players.csv').map((p) => p.id)),
  teams: new Set(teams.filter((t) => t.kind === 'club').map((t) => t.id)),
}
// 1-1. 위키백과 정보상자로 찾은 경력(wikipedia_spells.csv, 생성 파일: npm run football:gaps → football:apply-gaps). 사람 입력보다 먼저 반영한다.
// 생성 파일이라 오류(그 뒤 지운 선수 등)는 멈추지 않고 건너뛴 줄 수만 알린다
const wikiFile = join(dir, 'wikipedia_spells.csv')
const wiki = applyManualSpells(parseCsv(before) as unknown as Spell[], existsSync(wikiFile) ? splitSameStart(parseCsv(readFileSync(wikiFile, 'utf8'))) : [], known)
if (existsSync(wikiFile)) console.error(`위키백과 경력: 추가 ${wiki.added}, 수정 ${wiki.fixed}${wiki.problems.length ? `, 건너뜀 ${wiki.problems.length} (예: ${wiki.problems[0]})` : ''}`)
// 1-1a. 한 해짜리 경력의 반 시즌(half_spells.csv, 생성 파일: npm run football:halves). 위키백과 경력의 날짜만 고치는 fix 줄
const halfFile = join(dir, 'half_spells.csv')
const half = applyManualSpells(wiki.spells, existsSync(halfFile) ? parseCsv(readFileSync(halfFile, 'utf8')) : [], known)
if (existsSync(halfFile)) console.error(`반 시즌: 수정 ${half.fixed}${half.problems.length ? `, 건너뜀 ${half.problems.length} (예: ${half.problems[0]})` : ''}`)
// 1-1b. FotMob 현재 스쿼드로 채운 지금 시즌 소속(fotmob_spells.csv, 생성 파일: npm run football:fotmob)
const fotmobFile = join(dir, 'fotmob_spells.csv')
const fotmob = applyManualSpells(half.spells, existsSync(fotmobFile) ? parseCsv(readFileSync(fotmobFile, 'utf8')) : [], known)
if (existsSync(fotmobFile)) console.error(`FotMob 경력: 추가 ${fotmob.added}${fotmob.problems.length ? `, 건너뜀 ${fotmob.problems.length} (예: ${fotmob.problems[0]})` : ''}`)
// 1-2. 사람이 쓴 manual/spells.csv (같은 경력이면 이쪽이 이긴다)
const manualFile = join(dir, 'manual', 'spells.csv')
const manual = applyManualSpells(fotmob.spells, existsSync(manualFile) ? parseCsv(readFileSync(manualFile, 'utf8')) : [], known)
if (manual.problems.length) {
  console.error(`manual/spells.csv 오류 ${manual.problems.length}개. 고친 뒤 다시 돌린다:`)
  for (const m of manual.problems) console.error(`  ${m}`)
  process.exit(1)
}
// 1-3. 같은 클럽의 중복 팀 항목 합치기(manual/team_merge.csv, 위키백과·직접 입력 경력까지 반영한 뒤)
const mergeFile = join(dir, 'manual', 'team_merge.csv')
const merged = mergeTeams(manual.spells, existsSync(mergeFile) ? parseCsv(readFileSync(mergeFile, 'utf8')) : [])
if (merged) console.error(`중복 팀 항목 합치기: 경력 ${merged}개 (manual/team_merge.csv)`)
const after = toCsv(FILES.spells.columns, sortRows('spells', manual.spells) as unknown as Record<string, unknown>[])
if (after !== before) writeFileSync(spellsFile, after)
console.error(`직접 입력 경력: 추가 ${manual.added}, 수정 ${manual.fixed}, 삭제 ${manual.deleted}${after !== before ? ' → spells.csv 갱신' : ' (spells.csv 변화 없음)'}`)

// 2. 시즌 소속
// 생일: 40세가 넘은 선수의 열린 경력을 닫는 데 쓴다(설계 2026-11-25 §3.4)
const birth = new Map(read('players.csv').filter((p) => p.birth_date).map((p) => [p.id, p.birth_date]))
// 40세가 넘었어도 현역인 선수(manual/active_players.csv: player_id,note)는 열린 경력을 닫지 않는다
const activeFile = join(dir, 'manual', 'active_players.csv')
const active = new Set(existsSync(activeFile) ? parseCsv(readFileSync(activeFile, 'utf8')).map((r) => r.player_id) : [])
const rows = deriveMemberships(manual.spells, nations, { from, to, today, birth, active })
writeFileSync(join(dir, 'season_memberships.csv'), toCsv(MEMBERSHIP_COLUMNS, rows))

const est = rows.filter((r) => r.estimated === 'true').length
console.error(`시즌 ${from}~${to}, 기준일 ${today}: ${rows.length}행 (추정 ${est}행, ${Math.round((est / rows.length) * 100)}%), 선수 ${new Set(rows.map((r) => r.player_id)).size}명`)
console.error(`→ ${join(dir, 'season_memberships.csv')}`)
