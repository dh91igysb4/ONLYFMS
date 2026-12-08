// 헤더 로고 표시 방식. 원본은 계정(profiles.brand_mode, RPC set_brand_mode)이고, 앱이 프로필을 받으면
// AppearanceSync가 여기에 넣는다. localStorage는 다음 로드 때 프로필이 오기 전 첫 화면용 사본이다
// (숨김을 고른 사람에게 로고가 잠깐 보이지 않게). React 없음. 값 목록은 마이그레이션 check 제약과 같게.
// all(기본): 로고 그림 + 사이트 이름·전역일 문구를 번갈아
// jaewon: 그림 없이 전역일 문구만 고정(전역 뒤에는 사이트 이름)
// hidden: 그림 없이 HIDDEN_TEXT 글자만 고정
export type BrandMode = 'all' | 'jaewon' | 'hidden'
export const BRAND_MODES: BrandMode[] = ['all', 'jaewon', 'hidden']
export const BRAND_MODE_LABEL: Record<BrandMode, string> = { all: '기본', jaewon: '조재원', hidden: '숨김' }
export const HIDDEN_TEXT = 'fmgames'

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
