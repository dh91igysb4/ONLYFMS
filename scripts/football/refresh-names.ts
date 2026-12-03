// 기존 선수 영문 이름을 지금 규칙(영어 위키백과 문서 제목 → 위키데이터 라벨, 그 위에 manual/names_en.csv)으로 다시 정한다.
// 전체 수집(football:fetch) 없이 이름만 고친다. 네트워크(위키데이터)를 쓴다.
//
//   npm run football:names -- [--dir data/football]
//
// 바뀐 선수의 옛 이름은 검색이 계속 되도록 aliases.csv에 영어 별칭으로 남긴다. 다음: npm run football:seasons(검사) → ttt:generate
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { mergeRows } from './addPlayers.ts'
import { applyManualPositions, type ManualPosition } from './positions.ts'
import { FILES } from './schema.ts'
import { batched, log, type Cache } from './wdqs.ts'
import { applyNamesEn, nameFromTitle, parseCsv, toCsv } from './wikidata.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const dir = get('dir') ?? 'data/football'
const wd: Cache = { dir: '.cache/wikidata', refresh: a.includes('--no-cache') }
const read = (f: string) => parseCsv(readFileSync(join(dir, f), 'utf8'))

const players = read('players.csv') as unknown as { id: string; name_en: string }[]
const titles = await batched('위키백과 제목', players.map((p) => p.id), 400, (c) => `SELECT ?p ?t WHERE {
  VALUES ?p { ${c.map((q) => `wd:${q}`).join(' ')} } ?a schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t . }`, wd)
const title = new Map(titles.map((r) => [r.p, nameFromTitle(r.t)]))
const old = new Map(players.map((p) => [p.id, p.name_en]))
for (const p of players) { const t = title.get(p.id); if (t) p.name_en = t }
const namesEn = existsSync(join(dir, 'manual/names_en.csv')) ? read('manual/names_en.csv') : []
applyNamesEn(players, namesEn)
// 쓰는 김에 manual/positions.csv도 다시 적용(빈 포지션만)
applyManualPositions(players as unknown as { id: string; position: string; position_detail: string }[], existsSync(join(dir, 'manual/positions.csv')) ? read('manual/positions.csv') as unknown as ManualPosition[] : [])
const changed = players.filter((p) => p.name_en !== old.get(p.id))
const aliases = read('aliases.csv')
const have = new Set(aliases.map((x) => `${x.entity_id}\u0001${x.alias}`))
const added = changed.flatMap((p) => { const o = old.get(p.id)!; return o && !have.has(`${p.id}\u0001${o}`) ? [{ entity_id: p.id, alias: o, lang: 'en' }] : [] })
writeFileSync(join(dir, 'players.csv'), toCsv(FILES.players.columns, players as unknown as Record<string, unknown>[]))
writeFileSync(join(dir, 'aliases.csv'), toCsv(FILES.aliases.columns, mergeRows('aliases', aliases, added) as unknown as Record<string, unknown>[]))
log(`영문 이름 바뀐 선수 ${changed.length}명 (옛 이름 별칭 ${added.length}개 추가). 예: ${changed.slice(0, 8).map((p) => `${old.get(p.id)} → ${p.name_en}`).join(', ')}`)
