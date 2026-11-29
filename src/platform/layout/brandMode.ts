// 헤더 로고 표시 방식. 이 기기(브라우저)에만 기억한다(서버에 저장하지 않는다). React 없음.
// all(기본): 로고 그림 + 사이트 이름·전역일 문구를 번갈아
// jaewon: 그림 없이 전역일 문구만 고정(전역 뒤에는 사이트 이름)
// hidden: 그림 없이 HIDDEN_TEXT 글자만 고정
export type BrandMode = 'all' | 'jaewon' | 'hidden'
export const BRAND_MODES: BrandMode[] = ['all', 'jaewon', 'hidden']
export const BRAND_MODE_LABEL: Record<BrandMode, string> = { all: '기본', jaewon: '조재원', hidden: '숨김' }
export const HIDDEN_TEXT = '온펨'

const KEY = 'onlyfms.brandMode'
const listeners = new Set<() => void>()

export function isBrandMode(v: unknown): v is BrandMode {
  return typeof v === 'string' && (BRAND_MODES as string[]).includes(v)
}

export function getBrandMode(): BrandMode {
  try {
    const v = window.localStorage.getItem(KEY)
    return isBrandMode(v) ? v : 'all'
  } catch {
    return 'all'
  }
}

export function setBrandMode(mode: BrandMode): void {
  try { window.localStorage.setItem(KEY, mode) } catch { /* 저장 못 해도 이번 화면에는 반영 */ }
  current = mode
  for (const fn of listeners) {
    try { fn() } catch { /* 구독자 오류가 다른 구독자를 막지 않게 */ }
  }
}

let current: BrandMode | null = null

/** useSyncExternalStore용 */
export function brandModeSnapshot(): BrandMode {
  if (current === null) current = getBrandMode()
  return current
}

export function subscribeBrandMode(fn: () => void): () => void {
  listeners.add(fn)
  // 다른 탭에서 바꾼 값도 따라간다
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return
    current = getBrandMode()
    fn()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', onStorage)
  }
}

/** 모드별 헤더 문구 목록. all은 받은 목록 그대로, jaewon은 전역일 문구 하나(없으면 사이트 이름) */
export function messagesForMode(mode: Exclude<BrandMode, 'hidden'>, messages: string[], siteName: string): string[] {
  if (mode === 'all') return messages
  return [messages.find((m) => m !== siteName) ?? siteName]
}
