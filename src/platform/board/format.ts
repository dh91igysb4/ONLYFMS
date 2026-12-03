/** 게시판 문서 본문 표시 도우미 (설계 2026-11-30 board §4) */

/** 문서 수정일 `YYYY-MM-DD` → `YYYY. M. D.` */
export function docDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return `${y}. ${m}. ${d}.`
}

export type BodyPart = { text: string; href?: string }

// 공백·꺾쇠·따옴표 앞에서 끊는다
const URL_RE = /https?:\/\/[^\s<>"'`]+/g
const TRAIL = '.,!?;:)]}>…~'
const count = (s: string, c: string) => s.split(c).length - 1

/** 끝에 붙은 문장부호는 주소에서 뺀다. 닫는 괄호는 주소 안에 여는 괄호가 남아 있으면 둔다(위키백과 `Foo_(bar)`) */
function trimUrl(raw: string): string {
  let s = raw
  while (s.length > 0) {
    const c = s[s.length - 1]
    if (!TRAIL.includes(c)) break
    if (c === ')' && count(s, '(') >= count(s, ')')) break
    s = s.slice(0, -1)
  }
  return s
}

/** 본문을 글자와 주소(http·https만)로 나눈다. 화면은 글자를 그대로, 주소는 새 창 링크로 그린다 */
export function splitLinks(text: string): BodyPart[] {
  const out: BodyPart[] = []
  let last = 0
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0
    const url = trimUrl(m[0])
    if (!/^https?:\/\/[^/?#]/.test(url)) continue
    if (start > last) out.push({ text: text.slice(last, start) })
    out.push({ text: url, href: url })
    last = start + url.length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

export type BoldPart = { text: string; bold: boolean }

// 나무위키식 굵게: 한 줄 안의 `'''글자'''`
const BOLD_RE = /'''([^\n]+?)'''/g

/** 글자를 보통·굵게 조각으로 나눈다. 짝이 맞지 않는 `'''`는 글자 그대로 둔다 */
export function splitBold(text: string): BoldPart[] {
  const out: BoldPart[] = []
  let last = 0
  for (const m of text.matchAll(BOLD_RE)) {
    const start = m.index ?? 0
    if (start > last) out.push({ text: text.slice(last, start), bold: false })
    out.push({ text: m[1], bold: true })
    last = start + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false })
  return out
}

export type AnchorPart = { text: string; anchor?: string }

// 나무위키식 문서 안 링크: `[[#문단 제목]]` 또는 `[[#문단 제목|보이는 글자]]`
const ANCHOR_RE = /\[\[#([^\]|\n]+?)(?:\|([^\]\n]+?))?\]\]/g

/** 글자를 보통·문서 안 링크 조각으로 나눈다. anchor는 가리키는 문단 제목(앞뒤 빈칸 없음) */
export function splitAnchors(text: string): AnchorPart[] {
  const out: AnchorPart[] = []
  let last = 0
  for (const m of text.matchAll(ANCHOR_RE)) {
    const start = m.index ?? 0
    const anchor = m[1].trim()
    if (!anchor) continue
    if (start > last) out.push({ text: text.slice(last, start) })
    out.push({ text: (m[2] ?? anchor).trim() || anchor, anchor })
    last = start + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}
