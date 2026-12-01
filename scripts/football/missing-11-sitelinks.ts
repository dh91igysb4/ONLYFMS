// Missing 11 선발 선수마다 위키데이터 문서 수(sitelinks)를 받아 data/missing-11/sitelinks.csv에 쓴다.
// 난이도 분류의 재료. 설계 docs/superpowers/specs/2026-12-01-missing-11-difficulty-design.md.
//
//   npm run football:missing-11-sitelinks -- [--m11 data/missing-11] [--no-cache]
//
// 값이 바뀌면 팀 난이도가 바뀔 수 있다 → npm run football:missing-11 → logic.version을 올리고 play 함수를 다시 배포한다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseCsv } from './wikidata.ts'
import { batched, log, type Cache } from './wdqs.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const m11 = get('m11') ?? 'data/missing-11'
const cache: Cache = { dir: get('cache') ?? '.cache/wikidata', refresh: a.includes('--no-cache') }
mkdirSync(cache.dir, { recursive: true })

const qids = [...new Set(parseCsv(readFileSync(join(m11, 'lineups.csv'), 'utf8')).map((r) => r.player_qid))].sort()
const rows = await batched('Missing 11 선수 위키 문서 수', qids, 300,
  (c) => `SELECT ?p ?links WHERE { VALUES ?p { ${c.map((q) => `wd:${q}`).join(' ')} } ?p wikibase:sitelinks ?links }`, cache)
const links = new Map(rows.map((r) => [r.p, r.links]))
const missing = qids.filter((q) => !links.has(q))
if (missing.length) { log(`문서 수를 못 받은 선수 ${missing.length}명: ${missing.join(' ')}`); process.exit(1) }
writeFileSync(join(m11, 'sitelinks.csv'), ['player_qid,sitelinks', ...qids.map((q) => `${q},${links.get(q)}`)].join('\n') + '\n')
log(`${join(m11, 'sitelinks.csv')}: ${qids.length}명`)
