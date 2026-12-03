// 위키데이터 공식 질의 서비스(query.wikidata.org) 호출과 응답 캐시. fetch-wikidata.ts와 resolve-legends.ts가 함께 쓴다.
// 한 번에 한 요청, 요청 사이 1초 간격. 응답은 캐시 폴더(기본 .cache/wikidata/)에 질의 문장의 SHA-1 이름으로 보관한다.
// refresh(--no-cache)면 캐시를 읽지 않고 새로 받되, 받은 응답으로 캐시를 갱신한다(다음 실행이 옛 응답을 쓰지 않게).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { flat, type Binding, type Row } from './wikidata.ts'

const ENDPOINT = 'https://query.wikidata.org/sparql'
const UA = process.env.WIKIDATA_UA ?? 'ONLYFMS-data/0.1 (https://github.com/dh91igysb4/ONLYFMS; football quiz for friends)'

export class QueryTimeout extends Error {}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 네트워크가 끊겨 fetch가 던지면(응답 없음) 1분마다 다시 시도한다. 45번(약 45분)까지. HTTP 오류 응답은 호출한 쪽이 다룬다 */
export async function fetchRetry(f: typeof fetch, url: string, init?: RequestInit): Promise<Response> {
  for (let i = 1; ; i++) {
    try { return await f(url, init) } catch (e) {
      if (i >= 45) throw e
      console.error(`  네트워크 오류(${(e as Error).message}), 1분 뒤 다시 (${i}/45)`)
      await new Promise((r) => setTimeout(r, 60000))
    }
  }
}
export const log = (...m: unknown[]) => console.error(...m)

/** 캐시 폴더와, 읽지 않고 새로 받아 덮어쓸지(refresh). null이면 캐시를 쓰지 않는다 */
export type Cache = { dir: string; refresh: boolean } | null

export async function query(sparql: string, cache: Cache): Promise<Row[]> {
  const file = cache && join(cache.dir, `${createHash('sha1').update(sparql).digest('hex')}.json`)
  if (file && !cache.refresh && existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as Binding[]).map(flat)
  for (let attempt = 0; ; attempt++) {
    await sleep(1000)
    const res = await fetchRetry(fetch, ENDPOINT, {
      method: 'POST',
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ query: sparql }),
    })
    if (res.ok) {
      const bindings = (await res.json() as { results: { bindings: Binding[] } }).results.bindings
      if (file) writeFileSync(file, JSON.stringify(bindings))
      return bindings.map(flat)
    }
    const body = await res.text()
    // 질의 시간 초과(60초)는 다시 보내도 같으므로 묶음을 나눠 보내게 한다
    if (/TimeoutException|upstream request timeout/i.test(body)) throw new QueryTimeout()
    if (attempt >= 5 || ![429, 500, 502, 503, 504].includes(res.status)) throw new Error(`위키데이터 ${res.status}: ${body.slice(0, 300)}`)
    const wait = Number(res.headers.get('retry-after')) * 1000 || 5000 * 2 ** attempt
    log(`  ${res.status}, ${wait / 1000}초 뒤 다시 시도`)
    await sleep(wait)
  }
}

/** 목록을 size개씩 나눠 질의한다. 시간 초과면 그 묶음을 반으로 나눠 다시 보낸다 */
/** onChunk가 있으면 묶음마다 결과를 넘기고(자세한 진행 표시), 없으면 "label n/전체"만 찍는다 */
export async function batched(label: string, items: readonly string[], size: number, build: (chunk: string[]) => string, cache: Cache,
  onChunk?: (rows: Row[], done: number, total: number) => void): Promise<Row[]> {
  const out: Row[] = []
  const run = async (chunk: string[]): Promise<void> => {
    try {
      out.push(...await query(build(chunk), cache))
    } catch (e) {
      if (!(e instanceof QueryTimeout)) throw e
      if (chunk.length === 1) { log(`  ${label}: ${chunk[0]} 시간 초과, 건너뜀`); return }
      const mid = chunk.length >> 1
      await run(chunk.slice(0, mid))
      await run(chunk.slice(mid))
    }
  }
  const sorted = [...items].sort()
  for (let i = 0; i < sorted.length; i += size) {
    const before = out.length
    if (!onChunk) log(`${label} ${Math.min(i + size, sorted.length)}/${sorted.length}`)
    await run(sorted.slice(i, i + size))
    onChunk?.(out.slice(before), Math.min(i + size, sorted.length), sorted.length)
  }
  return out
}
