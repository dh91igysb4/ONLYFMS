// FotMob 현재 스쿼드(data/fotmob_squads.json)로 지금 시즌 소속이 빈 선수의 경력을 fotmob_spells.csv(생성 파일)에 쓴다. 네트워크를 쓰지 않는다.
//
//   npm run football:fotmob -- [--dir data/football] [--squads data/fotmob_squads.json]
//
// 클럽 이름 → 팀 ID는 manual/fotmob_teams.csv(club,team_id,name_en). 같은 사람 판정은 생일 + 이름 낱말 둘(fotmob.ts).
// 소속이 이미 있는 선수는 건드리지 않는다. football:seasons를 먼저 돌려 season_memberships.csv가 지금 상태일 때 돌리고, 다시 seasons를 돌린다.
// 이미 있는 fotmob_spells.csv 줄은 남기고 새 줄만 더한다(같은 선수·팀·시작은 한 줄).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fotmobRows, nameTokens, type FotmobPlayer } from './fotmob.ts'
import { MANUAL_SPELL_COLUMNS } from './manualSpells.ts'
import { log } from './wdqs.ts'
import { currentSeason, parseCsv, toCsv } from './wikidata.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const dir = get('dir') ?? 'data/football'
const read = (f: string) => parseCsv(readFileSync(join(dir, f), 'utf8'))
const fm = JSON.parse(readFileSync(get('squads') ?? 'data/fotmob_squads.json', 'utf8')) as { fetched_at: string; leagues: Record<string, { squads: Record<string, { players: FotmobPlayer[] }> }> }
const fetched = fm.fetched_at.slice(0, 10)
const season = currentSeason(new Date(`${fetched}T00:00:00Z`))
const teamOf = new Map(read('manual/fotmob_teams.csv').map((r) => [r.club, r.team_id]))
const squads = Object.values(fm.leagues).flatMap((l) => Object.entries(l.squads).map(([club, s]) => {
  const team_id = teamOf.get(club)
  if (!team_id) throw new Error(`manual/fotmob_teams.csv에 없는 FotMob 클럽: ${club}`)
  return { team_id, club, players: s.players }
}))
const names = new Map<string, Set<string>>()
const add = (id: string, n: string) => { const s = names.get(id) ?? new Set<string>(); for (const t of nameTokens(n)) s.add(t); names.set(id, s) }
const players = read('players.csv')
for (const p of players) add(p.id, p.name_en)
for (const r of read('aliases.csv')) if (names.has(r.entity_id)) add(r.entity_id, r.alias)
const hasSeason = new Set(read('season_memberships.csv').filter((m) => m.season === String(season)).map((m) => m.player_id))
const fresh = fotmobRows({ squads, players: players.map((p) => ({ id: p.id, birth_date: p.birth_date, names: names.get(p.id)! })), hasSeason, season, fetched })
// 이미 반영한 줄은 남긴다(반영 뒤에는 소속이 생겨 다시 뽑히지 않으므로, 덮어쓰면 처음부터 다시 만들 때 빠진다)
const outFile = join(dir, 'fotmob_spells.csv')
const old = existsSync(outFile) ? parseCsv(readFileSync(outFile, 'utf8')) : []
const key = (r: Record<string, string>) => `${r.player_id}|${r.team_id}|${r.start_date}`
const have = new Set(old.map(key))
const rows = [...old, ...fresh.filter((r) => !have.has(key(r)))].sort((x, y) => x.player_id.localeCompare(y.player_id) || x.start_date.localeCompare(y.start_date))
writeFileSync(outFile, toCsv([...MANUAL_SPELL_COLUMNS], rows))
log(`FotMob ${fetched} 스쿼드: ${season} 시즌 소속이 빈 선수 ${fresh.length}명 (새로 ${rows.length - old.length}줄, 합계 ${rows.length}줄) → fotmob_spells.csv. 다음: npm run football:seasons`)
