/**
 * 게시판 본문의 문단 제목·목차·사진 줄 (나무위키식, 설계 2026-11-30 board §4.1).
 * 저장은 글자 그대로이고 글 보기 화면만 이 결과로 그린다.
 *
 * - 한 줄 전체가 `= 제목 =` ~ `====== 제목 ======`(양쪽 `=` 수가 같고 제목 앞뒤에 빈칸)이면 문단 제목이다.
 *   `=`가 적을수록 큰 제목이고, 번호는 실제로 쓴 제목끼리의 포함 관계로 매긴다(`==`만 썼으면 그게 1, 2, 3).
 * - 한 줄 전체가 `[목차]`(또는 `[toc]`, `[tableofcontents]`)면 그 자리에 목차를 둔다.
 *   없으면 첫 문단 제목 바로 앞에 목차가 저절로 들어간다. 문단 제목이 없으면 목차는 없다.
 * - `||`로 시작하고 `||`로 끝나는 줄은 표의 한 줄이다. 칸은 `||`로 나누고, 이어진 줄이 한 표가 된다
 *   (빈 줄이나 다른 줄이 오면 표가 끝난다). 두 줄 이상인 표는 첫 줄이 머리줄이다.
 *   나무위키처럼 칸 앞의 빈 `||`(`||||칸||`)는 그 칸을 옆으로 한 칸씩 늘린다. 빈 칸은 `|| ||`로 쓴다.
 * - 한 줄 전체가 `[[사진:3]]`이고 글에 3번 사진이 있으면 그 자리에 사진이 온다(`imageNums`로 글에 있는 번호를 받는다).
 *   없는 번호면 글자 그대로 둔다.
 */

export type BoardCell = {
  text: string
  /** 옆으로 차지하는 칸 수(1부터) */
  span: number
}

export type BoardTable = {
  rows: BoardCell[][]
  /** 첫 줄이 머리줄인지(두 줄 이상일 때) */
  head: boolean
}

export type BoardHeading = {
  /** 목차·문단 제목 번호, 예: `1`, `2.1` */
  num: string
  /** 포함 관계 깊이(1부터) */
  depth: number
  title: string
}

export type BoardBlock =
  | { kind: 'text'; text: string }
  | { kind: 'heading'; heading: BoardHeading }
  | { kind: 'toc' }
  | { kind: 'table'; table: BoardTable }
  | { kind: 'image'; num: number }

export type ParsedBody = { blocks: BoardBlock[]; headings: BoardHeading[] }

const HEADING_RE = /^(={1,6})[ \t]+(.+?)[ \t]+\1[ \t]*$/
const TOC_RE = /^[ \t]*\[(?:목차|toc|tableofcontents)\][ \t]*$/i
const ROW_RE = /^\|\|(.*)\|\|[ \t]*$/

/** 표 한 줄의 칸들. 표 줄이 아니거나 칸이 하나도 없으면 null */
function parseRow(line: string): BoardCell[] | null {
  const m = ROW_RE.exec(line)
  if (!m) return null
  const cells: BoardCell[] = []
  let span = 1
  for (const seg of m[1].split('||')) {
    if (seg === '') {
      span += 1
      continue
    }
    cells.push({ text: seg.trim(), span })
    span = 1
  }
  return cells.length > 0 ? cells : null
}

/** 사진 줄 `[[사진:번호]]`(번호 1~999, 앞뒤 빈칸 허용) */
const PHOTO_LINE_RE = /^[ \t]*\[\[사진[ \t]*:[ \t]*([1-9][0-9]{0,2})[ \t]*\]\][ \t]*$/

/** 본문에 넣는 사진 줄 */
export const photoLine = (num: number) => `[[사진:${num}]]`

/** 한 줄이 사진 줄이면 그 번호, 아니면 null */
function photoNumOf(line: string): number | null {
  const m = PHOTO_LINE_RE.exec(line.replace(/\r$/, ''))
  return m ? Number(m[1]) : null
}

export function parseBoardBody(body: string, imageNums?: ReadonlySet<number>): ParsedBody {
  const lines = body.split('\n')
  type Raw =
    | { kind: 'line'; line: string }
    | { kind: 'heading'; level: number; title: string }
    | { kind: 'toc' }
    | { kind: 'row'; cells: BoardCell[] }
    | { kind: 'image'; num: number }
  const raw: Raw[] = lines.map((line) => {
    const clean = line.replace(/\r$/, '')
    const h = HEADING_RE.exec(clean)
    if (h && h[2].trim()) return { kind: 'heading', level: h[1].length, title: h[2].trim() }
    if (TOC_RE.test(clean)) return { kind: 'toc' }
    const cells = parseRow(clean)
    if (cells) return { kind: 'row', cells }
    const num = photoNumOf(clean)
    if (num !== null && imageNums?.has(num)) return { kind: 'image', num }
    return { kind: 'line', line }
  })

  // 번호: 지금 열린 제목들의 `=` 수를 쌓아 두고, 같거나 더 큰 제목이 오면 닫는다
  const headings: BoardHeading[] = []
  const levels: number[] = []
  const counters: number[] = []
  const hasHeading = raw.some((r) => r.kind === 'heading')
  const hasTocMark = raw.some((r) => r.kind === 'toc')

  const blocks: BoardBlock[] = []
  let buf: string[] | null = null
  const flush = () => {
    if (buf === null) return
    const text = buf.join('\n')
    if (text.trim()) blocks.push({ kind: 'text', text: text.replace(/^\n+|\n+$/g, '') })
    buf = null
  }
  let rows: BoardCell[][] | null = null
  const flushTable = () => {
    if (rows === null) return
    blocks.push({ kind: 'table', table: { rows, head: rows.length >= 2 } })
    rows = null
  }

  for (const r of raw) {
    if (r.kind === 'row') {
      flush()
      ;(rows ??= []).push(r.cells)
      continue
    }
    flushTable()
    if (r.kind === 'line') {
      ;(buf ??= []).push(r.line)
      continue
    }
    flush()
    if (r.kind === 'toc') {
      if (hasHeading) blocks.push({ kind: 'toc' })
      continue
    }
    if (r.kind === 'image') {
      blocks.push({ kind: 'image', num: r.num })
      continue
    }
    while (levels.length > 0 && levels[levels.length - 1] >= r.level) levels.pop()
    levels.push(r.level)
    const depth = levels.length
    counters.length = depth
    counters[depth - 1] = (counters[depth - 1] ?? 0) + 1
    const heading = { num: counters.join('.'), depth, title: r.title }
    if (!hasTocMark && headings.length === 0) blocks.push({ kind: 'toc' })
    headings.push(heading)
    blocks.push({ kind: 'heading', heading })
  }
  flush()
  flushTable()
  return { blocks, headings }
}

/** 글쓰기: 위치 at이 있는 줄 다음에 한 줄을 넣는다. 넣은 줄의 시작 위치도 돌려준다 */
export function insertLineAfter(body: string, at: number, line: string): { body: string; start: number } {
  const lineEnd = body.indexOf('\n', at)
  const cut = lineEnd === -1 ? body.length : lineEnd
  const before = body.slice(0, cut)
  const lead = before.length === 0 || before.endsWith('\n') ? '' : '\n'
  return { body: `${before}${lead}${line}\n${body.slice(cut).replace(/^\n/, '')}`, start: before.length + lead.length }
}

/** 본문에서 그 번호의 사진 줄을 모두 뺀다(그 줄의 줄바꿈도 함께) */
export function removePhotoLines(body: string, num: number): string {
  const lines = body.split('\n')
  const kept = lines.filter((line) => photoNumOf(line) !== num)
  return kept.length === lines.length ? body : kept.join('\n')
}
