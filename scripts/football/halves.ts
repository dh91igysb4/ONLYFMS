// 한 해짜리 경력의 반 시즌을 위키백과 본문의 날짜 문장으로 정한다 (순수 함수). 도구: apply-halves.ts (npm run football:halves)
// "On 31 January 2020, he joined Sheffield Wednesday on loan" → 1~6월. 클럽 이름 낱말과 "달 + 그 해"가 같은 문장에 있어야 한다.
// 1~4월은 앞 반, 6~12월은 뒤 반(6월 계약은 대개 다음 시즌 입단), 5월은 정하지 않는다. 문장들이 서로 다른 반을 가리키면 정하지 않는다.
// 통계 표로 답을 아는 줄에 대 본 정확도(2026-11-29): 영어 1~6월 99%·7~12월 92%, 다른 언어 1~6월 99%·7~12월 70%(그래서 다른 언어는 1~6월만 쓴다).

export const MONTHS: Record<string, readonly string[]> = {
  en: 'january february march april may june july august september october november december'.split(' '),
  it: 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' '),
  es: 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' '),
  pt: 'janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' '),
  fr: 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' '),
  de: 'januar februar märz april mai juni juli august september oktober november dezember'.split(' '),
}
/** 영어 문장은 이적 낱말도 있어야 한다(경기 날짜 문장을 거른다) */
const MOVE_EN = /\b(join|joined|joining|sign|signed|signing|moved|move|loan|loaned|returned|return|transferred|transfer|rejoined|re-joined|completed)\b/i
const STOP = new Set('fc f.c. cf c.f. sc ac club de del la le football futbol fútbol calcio sporting sv fk sk afc cd ud real united city the and cp sad as us ss rc ca sd atlético atletico deportivo deportiva sports sport fussball town athletic association asociación s.a.d. k.v. kv bk if ik'.split(' '))
const esc = (w: string) => w.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')

/** 클럽 이름들 → 문장에서 찾을 낱말(흔한 낱말·숫자·짧은 낱말 제외) */
export function clubWords(names: readonly string[]): string[] {
  return [...new Set(names.flatMap((n) => n.toLowerCase().split(/[\s-]+/)).filter((w) => w.length > 3 && !STOP.has(w) && !/^\d+$/.test(w)))]
}

/** 위키텍스트 → 본문 문장(각주·틀·표·목록 줄을 뺀다) */
export function bodySentences(wikitext: string): string[] {
  const t = wikitext.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?/g, '')
  return t.split(/(?<=[.!?])\s+|\n/).filter((s) => s.trim() && !/^\s*[|{!*#=]/.test(s))
}

/** 본문 문장으로 Y년 경력의 반 시즌. 근거 문장도 돌려준다 */
export function halfFromBody(sentences: readonly string[], lang: string, words: readonly string[], y: number): { half: 'first' | 'second'; why: string } | null {
  const months = MONTHS[lang]
  if (!months || !words.length) return null
  const club = words.map((w) => new RegExp(`(^|[^\\p{L}])${esc(w)}($|[^\\p{L}])`, 'iu'))
  const when = new RegExp(`(?:^|[^\\p{L}])(${months.join('|')})\\s+(?:de\\s+|del\\s+|des\\s+)?${y}(?![0-9])`, 'iu')
  const found = new Map<'first' | 'second', string>()
  for (const s of sentences) {
    const l = s.toLowerCase()
    if (!club.some((r) => r.test(l))) continue
    if (lang === 'en' && !MOVE_EN.test(s)) continue
    const m = when.exec(l)
    if (!m) continue
    const mi = months.indexOf(m[1])
    if (mi === 4) continue
    const h = mi < 4 ? 'first' : 'second'
    if (!found.has(h)) found.set(h, s.trim().slice(0, 200))
  }
  if (found.size !== 1) return null
  const [[half, why]] = [...found]
  return { half, why }
}
