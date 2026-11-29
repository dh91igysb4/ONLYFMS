// players.csv에서 축구 선수가 아닌 사람(기자·정치인·다른 종목·여자 선수 등)을 찾아 manual/not_players.csv에 더하고 모든 표에서 지운다.
//
//   npm run football:nonplayers -- [--dir data/football] [--dry-run] [--no-cache]
//
// 판정(nonplayers.ts): 여자(P21 여성)는 뺀다. 위키데이터 영어 설명이 선수를 가리키면 둔다. 아니면 영어 위키백과 문서에
// 성인 클럽·대표팀 칸이 있는 축구 선수 정보상자가 있어야 둔다(영어 문서가 없으면 설명이 분명한 다른 직업일 때만 뺀다).
// manual/legends.csv에 있는 사람은 판정이 걸려도 지우지 않고 보고만 한다(사람이 넣은 명단). --dry-run은 보고만.
// 다음: npm run football:seasons → football:honours → ttt:generate
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { applyNotPlayers, nonPlayerReason } from './nonplayers.ts'
import { FILE_NAMES, FILES, type FileName } from './schema.ts'
import { batched, log, type Cache } from './wdqs.ts'
import { wikitexts } from './wikipedia.ts'
import { parseCsv, toCsv } from './wikidata.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const dir = get('dir') ?? 'data/football'
const dry = a.includes('--dry-run')
const wd: Cache = { dir: '.cache/wikidata', refresh: a.includes('--no-cache') }
const wp: Cache = { dir: '.cache/honours', refresh: a.includes('--no-cache') }
for (const c of [wd, wp]) mkdirSync(c.dir, { recursive: true })
const read = (f: string) => parseCsv(readFileSync(join(dir, f), 'utf8'))

const players = read('players.csv')
const ids = players.map((p) => p.id)
const info = await batched('설명·성별·문서 제목', ids, 300, (c) => `SELECT ?p ?d ?female ?t WHERE {
  VALUES ?p { ${c.map((q) => `wd:${q}`).join(' ')} }
  OPTIONAL { ?p schema:description ?d FILTER(LANG(?d) = "en") }
  OPTIONAL { ?p wdt:P21 wd:Q6581072 . BIND(true AS ?female) }
  OPTIONAL { ?a schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t }
}`, wd)
const byId = new Map(info.map((r) => [r.p, r]))
// 설명이 선수를 가리키지 않는 사람만 위키백과 본문을 본다
const unsure = ids.filter((id) => { const r = byId.get(id); return !r?.female && nonPlayerReason({ desc: r?.d, wikitext: '' }) !== '' })
const titled = unsure.filter((id) => byId.get(id)?.t)
log(`설명이 선수를 가리키지 않는 ${unsure.length}명 중 영어 문서 ${titled.length}개 받는 중`)
const pages = await wikitexts(titled.map((id) => byId.get(id)!.t), wp, fetch, { minIntervalMs: 1000 })

const legends = new Set(read('manual/legends.csv').map((r) => r.player_id))
const found: { player_id: string; name: string; reason: string }[] = []
const kept: string[] = []
for (const p of players) {
  const r = byId.get(p.id)
  const reason = nonPlayerReason({ desc: r?.d, female: !!r?.female, wikitext: r?.t ? pages.get(r.t)?.text ?? '' : undefined })
  if (!reason) continue
  if (legends.has(p.id)) { kept.push(`${p.name_en}(${p.id}): ${reason}`); continue }
  found.push({ player_id: p.id, name: p.name_en, reason })
}
log(`축구 선수가 아닌 사람 ${found.length}명 (여자 ${found.filter((f) => f.reason.startsWith('여자')).length}명)`)
for (const f of [...found].sort((x, y) => Number(players.find((p) => p.id === y.player_id)!.popularity) - Number(players.find((p) => p.id === x.player_id)!.popularity)).slice(0, 40)) log(`  ${f.name} (${f.player_id}): ${f.reason}`)
if (kept.length) log(`legends.csv에 있어 남긴 사람 ${kept.length}명 (확인 필요):\n  ${kept.join('\n  ')}`)
if (dry) process.exit(0)

const manualFile = join(dir, 'manual/not_players.csv')
const old = existsSync(manualFile) ? read('manual/not_players.csv') : []
const have = new Set(old.map((r) => r.player_id))
const all = [...old, ...found.filter((f) => !have.has(f.player_id))].sort((x, y) => x.player_id.localeCompare(y.player_id))
writeFileSync(manualFile, toCsv(['player_id', 'name', 'reason'], all))
const drop = new Set(all.map((r) => r.player_id))
const files = Object.fromEntries(FILE_NAMES.map((f) => [f, read(`${f}.csv`)])) as Record<FileName, Record<string, string>[]>
const n = applyNotPlayers(files, drop)
for (const f of FILE_NAMES) writeFileSync(join(dir, `${f}.csv`), toCsv(FILES[f].columns, files[f]))
log(`manual/not_players.csv ${all.length}명, 지운 줄 ${n}개. 다음: npm run football:seasons → football:honours → ttt:generate`)
