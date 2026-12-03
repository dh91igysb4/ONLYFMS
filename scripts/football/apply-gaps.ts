// football:gaps 보고서(.cache/football-gaps.csv)를 데이터에 반영할 파일로 바꾼다. 네트워크를 쓰지 않는다.
//
//   npm run football:apply-gaps -- [--report .cache/football-gaps.csv] [--dir data/football]
//
// - wikipedia_spells.csv(생성 파일, 직접 고치지 않는다): 빠진 경력(add. 한 해짜리는 find-gaps가 경력 통계 표로 반 시즌 날짜를 정하고, 못 정하면 연도 그대로)과
//   닫을 열린 경력(fix). football:seasons가 manual/spells.csv보다 먼저 반영한다. 틀린 줄은 manual/spells.csv에서 delete·fix로 바로잡는다.
// - .cache/gaps-new-players.txt: DB에 없는 선수(빠진 경력이 있는 사람). 다음 단계 add-players --ids로 받는다.
// 다음: npm run football:add-players -- --ids .cache/gaps-new-players.txt → football:seasons
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sameSpellAtOtherClub } from './gaps.ts'
import { MANUAL_SPELL_COLUMNS } from './manualSpells.ts'
import { log } from './wdqs.ts'
import { parseCsv, toCsv } from './wikidata.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const dir = get('dir') ?? 'data/football'
const report = parseCsv(readFileSync(get('report') ?? '.cache/football-gaps.csv', 'utf8'))
const notPlayers = new Set(parseCsv(readFileSync(join(dir, 'manual/not_players.csv'), 'utf8')).map((r) => r.player_id))
const nationOf = new Map(parseCsv(readFileSync(join(dir, 'teams.csv'), 'utf8')).map((t) => [t.id, t.nation_id]))
const spells = parseCsv(readFileSync(join(dir, 'spells.csv'), 'utf8'))
const byPlayer = new Map<string, typeof spells>()
for (const s of spells) byPlayer.set(s.player_id, [...(byPlayer.get(s.player_id) ?? []), s])
type SpellLike = { player_id: string; team_id: string; start_date: string; end_date: string }
const nowYear = new Date().getFullYear()
let renamed = 0
const keep = report.filter((r) => {
  if (notPlayers.has(r.player_id)) return false
  if (r.action === 'fix') return true
  if (r.action !== 'add') return false
  // 한 해짜리 경력: 통계 표로 반 시즌을 정한 줄은 날짜, 못 정한 줄은 연도 그대로(시즌 계산이 1~6월 추정으로 본다)
  // 이름이 바뀐 같은 클럽의 다른 ID로 이미 있는 경력(안코나·비첸차·페네르바흐체 등)은 더하지 않는다
  if (sameSpellAtOtherClub(r as unknown as SpellLike, (byPlayer.get(r.player_id) ?? []) as unknown as SpellLike[], nationOf, nowYear)) { renamed++; return false }
  return true
})
const rows = keep.map((r) => Object.fromEntries(MANUAL_SPELL_COLUMNS.map((c) => [c, r[c] ?? ''])))
  .sort((x, y) => x.player_id.localeCompare(y.player_id) || x.action.localeCompare(y.action) || x.start_date.localeCompare(y.start_date) || x.team_id.localeCompare(y.team_id) || x.source_ref.localeCompare(y.source_ref))
writeFileSync(join(dir, 'wikipedia_spells.csv'), toCsv([...MANUAL_SPELL_COLUMNS], rows))
const fresh = [...new Set(keep.filter((r) => r.in_db === '0' && r.action === 'add').map((r) => r.player_id))].sort()
writeFileSync('.cache/gaps-new-players.txt', fresh.join('\n') + '\n')
log(`이름이 바뀐 클럽의 같은 경력이라 뺀 줄 ${renamed}개`)
log(`wikipedia_spells.csv ${rows.length}줄 (추가 ${rows.filter((r) => r.action === 'add').length}, 닫기 ${rows.filter((r) => r.action === 'fix').length}), DB에 없는 선수 ${fresh.length}명 → .cache/gaps-new-players.txt`)
