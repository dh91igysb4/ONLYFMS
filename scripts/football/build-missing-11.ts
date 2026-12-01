// Missing 11 문제 데이터를 만든다. 설계 docs/superpowers/specs/2026-12-01-missing-11-design.md §4.
//
//   npm run football:missing-11 -- [--dir data/football] [--m11 data/missing-11] [--out src/games/missing-11/data.ts] [--draft]
//
// 읽는 파일: data/missing-11/{matches,lineups}.csv, data/football/{players,nations}.csv, manual/names_ko.csv
// 검사는 scripts/football/missing11.ts. 오류가 있으면 목록을 찍고 exit 1(생성 안 함).
// --draft: unverified 팀도 포함한다(작업 중 확인용). 없으면 경기 200개·unverified 0개여야 한다.
// 결과 data.ts는 직접 고치지 않는다. 바뀌면 missing-11 logic.version을 올리고 play 함수를 다시 배포한다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildMatches } from './missing11.ts'
import { parseCsv } from './wikidata.ts'

const a = process.argv.slice(2)
const get = (k: string) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined }
const dir = get('dir') ?? 'data/football'
const m11 = get('m11') ?? 'data/missing-11'
const out = get('out') ?? 'src/games/missing-11/data.ts'
const draft = a.includes('--draft')

const read = (d: string, f: string) => parseCsv(readFileSync(join(d, f), 'utf8'))
const readOpt = (d: string, f: string) => (existsSync(join(d, f)) ? read(d, f) : [])

const result = buildMatches(
  {
    matches: read(m11, 'matches.csv'),
    lineups: read(m11, 'lineups.csv'),
    players: read(dir, 'players.csv'),
    nations: read(dir, 'nations.csv'),
    namesKo: readOpt(dir, 'manual/names_ko.csv'),
  },
  draft ? { draft: true } : { draft: false, expect: 200 },
)

if (result.unverified.length) {
  console.error(`unverified ${result.unverified.length}팀: ${result.unverified.join(', ')}`)
}
if (result.errors.length) {
  console.error(`오류 ${result.errors.length}개. data/missing-11/ 를 고친 뒤 다시 돌린다:`)
  for (const m of result.errors) console.error(`  ${m}`)
  process.exit(1)
}

const body = [
  '// 자동 생성: npm run football:missing-11 (scripts/football/build-missing-11.ts). 직접 고치지 않는다.',
  '// 출처: data/missing-11/ (손으로 모은 라인업) + data/football/ (위키데이터, CC0). 바뀌면 logic.version을 올리고 play 함수를 다시 배포한다.',
  '',
  "export type Comp = '월드컵' | '유로' | '챔스' | 'UEFA컵/유로파' | 'EPL' | '라리가' | '세리에A' | '분데스리가' | '리그1'",
  "export type SlotCode = 'GK'|'RB'|'RWB'|'RCB'|'CB'|'LCB'|'LB'|'LWB'|'RDM'|'CDM'|'LDM'|'RM'|'RCM'|'CM'|'LCM'|'LM'|'RAM'|'CAM'|'LAM'|'RW'|'LW'|'RF'|'CF'|'LF'|'ST'",
  "export type Hint = { kind: 'nation'; iso: string; name: string } | { kind: 'club'; name: string }",
  'export type Player = { slot: SlotCode; shirt: number; shirtName: string; nameKo: string; captain: boolean; goals: number; hint: Hint }',
  '/** players 11명, GK 먼저 그 뒤 데이터 순서 */',
  'export type Team = { name: string; formation: string; kit: [shirt: string, number: string]; players: Player[] }',
  'export type Match = { id: string; date: string; comp: Comp; stage: string; homeGoals: number; awayGoals: number; note: string; home: Team; away: Team }',
  '',
  'export const MATCHES: Match[] = [',
  ...result.matches.map((m) => `  ${JSON.stringify(m)},`),
  ']',
  '',
].join('\n')
writeFileSync(out, body)
console.error(`${out}: ${result.matches.length}경기${draft ? ' (draft)' : ''}`)
