// 포지션이 빈 선수를 채운다. 네트워크(위키데이터·영어 위키백과)를 쓴다.
//
//   npm run football:positions -- [--dir data/football]
//
// 1) 위키데이터 P413을 항목 ID로 다시 판별(라벨이 훼손돼 비었던 선수, 예: 레반도프스키). 다음 수집도 같은 결과라 manual에 남기지 않는다.
// 2) 그래도 비면 영어 위키백과 정보상자 position 칸(예: 더브라위너, P413이 숫자 "10") → manual/positions.csv에 남긴다.
// players.csv의 빈 포지션만 바꾼다. 다음: npm test
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { wikiUrl } from './gaps.ts'
import { applyManualPositions, infoboxPosition, type ManualPosition } from './positions.ts'
import { FILES } from './schema.ts'
import { batched, log, type Cache } from './wdqs.ts'
import { parseCsv, positionLabels, positionOf, toCsv } from './wikidata.ts'
import { wikitexts } from './wikipedia.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const dir = get('dir') ?? 'data/football'
const wd: Cache = { dir: '.cache/wikidata', refresh: false }
const wp: Cache = { dir: '.cache/honours', refresh: false }
const COLS = ['player_id', 'position', 'position_detail', 'source_url', 'note'] as const

const playersFile = join(dir, 'players.csv'), manualFile = join(dir, 'manual/positions.csv')
const players = parseCsv(readFileSync(playersFile, 'utf8')) as unknown as { id: string; name_en: string; position: string; position_detail: string }[]
const manual = existsSync(manualFile) ? parseCsv(readFileSync(manualFile, 'utf8')) as unknown as (ManualPosition & { source_url: string; note: string })[] : []
const blank = () => players.filter((p) => !p.position)
const ids = (qs: readonly string[]) => qs.map((q) => `wd:${q}`).join(' ')
log(`포지션 빈 선수 ${blank().length}명`)

// 1) 위키데이터 P413을 항목 ID로
const pos = await batched('위키데이터 포지션', blank().map((p) => p.id), 300, (c) => `SELECT ?p ?pos ?posLabel WHERE {
  VALUES ?p { ${ids(c)} } ?p wdt:P413 ?pos . OPTIONAL { ?pos rdfs:label ?posLabel FILTER(LANG(?posLabel) = "en") } }`, wd)
const byP = new Map<string, { pos?: string; posLabel?: string }[]>()
for (const r of pos) byP.set(r.p, [...(byP.get(r.p) ?? []), r])
let fromWd = 0
for (const p of blank()) {
  const g = positionOf(positionLabels(byP.get(p.id) ?? []))
  if (g.group) { p.position = g.group; p.position_detail = g.detail; fromWd++ }
}
log(`위키데이터 항목 ID로 채움 ${fromWd}명`)

// 2) 영어 위키백과 정보상자
const known = new Set(manual.map((r) => r.player_id))
const rest = blank().filter((p) => !known.has(p.id))
const titled = await batched('위키백과 제목', rest.map((p) => p.id), 300, (c) => `SELECT ?p ?t WHERE {
  VALUES ?p { ${ids(c)} } ?a schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t . }`, wd)
const pages = await wikitexts(titled.map((r) => r.t), wp, fetch, { minIntervalMs: 2000 })
const name = new Map(players.map((p) => [p.id, p.name_en]))
const added: typeof manual = []
for (const r of titled) {
  const page = pages.get(r.t)
  const label = page ? infoboxPosition(page.text) : ''
  const g = positionOf(label ? [label] : [])
  if (g.group) added.push({ player_id: r.p, position: g.group, position_detail: g.detail, source_url: wikiUrl(page!.title), note: `${name.get(r.p)} · 위키백과 정보상자 "${label}"` })
}
const all = [...manual, ...added].sort((x, y) => (x.player_id < y.player_id ? -1 : 1))
writeFileSync(manualFile, toCsv([...COLS], all as unknown as Record<string, unknown>[]))
const fromWp = applyManualPositions(players, all)
writeFileSync(playersFile, toCsv(FILES.players.columns, players as unknown as Record<string, unknown>[]))
log(`위키백과 정보상자로 채움 ${fromWp}명 (manual/positions.csv ${all.length}줄). 남은 빈 포지션 ${blank().length}명`)
