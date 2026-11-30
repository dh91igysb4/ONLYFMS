/** 게시판 시각·본문 표시 도우미 (설계 2026-11-30 board §4). 시각은 KST */

const PARTS = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function kst(ms: number) {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return { y: p.year, m: p.month, d: p.day, hm: `${p.hour}:${p.minute}` }
}

/** 목록 칸: 오늘(KST) 쓴 글은 `HH:MM`, 올해는 `M/D`, 그 전은 `YY/M/D` */
export function boardListTime(iso: string, nowMs: number = Date.now()): string {
  const t = kst(Date.parse(iso))
  const n = kst(nowMs)
  if (t.y === n.y && t.m === n.m && t.d === n.d) return t.hm
  if (t.y === n.y) return `${t.m}/${t.d}`
  return `${t.y.slice(-2)}/${t.m}/${t.d}`
}

/** 글 보기: `YYYY. M. D. HH:MM` */
export function boardFullTime(iso: string): string {
  const t = kst(Date.parse(iso))
  return `${t.y}. ${t.m}. ${t.d}. ${t.hm}`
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
