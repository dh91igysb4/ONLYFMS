/** 금액 표기 `1,234 JWD` */
export function formatGold(n: number): string {
  return `${n.toLocaleString('ko-KR')} JWD`
}

/** 부호 있는 금액 `+500` / `−200` (빼기 기호 U+2212) */
export function signedGold(n: number): string {
  return n < 0 ? `−${Math.abs(n).toLocaleString('ko-KR')}` : `+${n.toLocaleString('ko-KR')}`
}

/** 진행 배율 표기: 2.4 → "×2.4", 1 → "×1.0" (소수 첫째 자리) */
export function formatRate(rate: number): string {
  return `×${rate.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
}

/** 만 단위 표기: 32000 → "3.2만", 90000 → "9만", 9500 → "9,500" (소수 첫째 자리까지, 내림) */
export function formatMan(n: number): string {
  const v = Math.max(0, Math.floor(n))
  if (v < 10000) return v.toLocaleString('ko-KR')
  const t = Math.floor(v / 1000) / 10
  return `${t.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만`
}

/** 기록 값 + 단위. 'cm'처럼 소문자 단위는 붙이고, 'JWD'처럼 대문자 화폐 단위는 띄운다 */
export function withUnit(text: string, unit: string | undefined): string {
  if (!unit) return text
  return /^[A-Z]/.test(unit) ? `${text} ${unit}` : `${text}${unit}`
}
