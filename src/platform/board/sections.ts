/**
 * 게시판 문서 본문의 문단 제목·목차·표 (나무위키식, 설계 2026-11-30 board §4.1).
 * 문서는 저장소의 글자 그대로이고(`docs/`) 문서 보기 화면만 이 결과로 그린다.
 *
 * - 한 줄 전체가 `= 제목 =` ~ `====== 제목 ======`(양쪽 `=` 수가 같고 제목 앞뒤에 빈칸)이면 문단 제목이다.
 *   `=`가 적을수록 큰 제목이고, 번호는 실제로 쓴 제목끼리의 포함 관계로 매긴다(`==`만 썼으면 그게 1, 2, 3).
 * - 한 줄 전체가 `[목차]`(또는 `[toc]`, `[tableofcontents]`)면 그 자리에 목차를 둔다.
 *   없으면 첫 문단 제목 바로 앞에 목차가 저절로 들어간다. 문단 제목이 없으면 목차는 없다.
 * - `||`로 시작하고 `||`로 끝나는 줄은 표의 한 줄이다. 칸은 `||`로 나누고, 이어진 줄이 한 표가 된다
 *   (빈 줄이나 다른 줄이 오면 표가 끝난다). 두 줄 이상인 표는 첫 줄이 머리줄이다.
 *   나무위키처럼 칸 앞의 빈 `||`(`||||칸||`)는 그 칸을 옆으로 한 칸씩 늘린다. 빈 칸은 `|| ||`로 쓴다.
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

export function parseBoardBody(body: string): ParsedBody {
  const lines = body.split('\n')
  type Raw =
    | { kind: 'line'; line: string }
    | { kind: 'heading'; level: number; title: string }
    | { kind: 'toc' }
    | { kind: 'row'; cells: BoardCell[] }
  const raw: Raw[] = lines.map((line) => {
    const clean = line.replace(/\r$/, '')
    const h = HEADING_RE.exec(clean)
    if (h && h[2].trim()) return { kind: 'heading', level: h[1].length, title: h[2].trim() }
    if (TOC_RE.test(clean)) return { kind: 'toc' }
    const cells = parseRow(clean)
    if (cells) return { kind: 'row', cells }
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

