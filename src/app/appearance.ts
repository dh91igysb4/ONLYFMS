import { useEffect } from 'react'
import { CSS_VAR, DEFAULT_PALETTE, PALETTES, isAppearance, isPaletteId, isSkinId, resolveTokens } from './palettes.ts'
import type { Appearance, Mode, TokenName, Tokens } from './palettes.ts'

export const CACHE_KEY = 'onlyfms.appearance.v1'

const QUERY = '(prefers-color-scheme: dark)'

export function resolveMode(appearance: Appearance): Mode {
  if (appearance !== 'system') return appearance
  const mq = typeof window !== 'undefined' ? window.matchMedia?.(QUERY) : undefined
  if (!mq) return 'dark'
  return mq.matches ? 'dark' : 'light'
}

/** 실제로 그릴 모드. FM 스킨은 다크 전용이라 저장된 모드(appearance)와 상관없이 다크다(설계 2026-11-29-fm-skins §3) */
export function effectiveMode(palette: string, appearance: Appearance): Mode {
  return isSkinId(palette) ? 'dark' : resolveMode(appearance)
}

function toVars(tokens: Tokens): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of Object.keys(CSS_VAR) as TokenName[]) out[CSS_VAR[name]] = tokens[name]
  return out
}

// system 모드의 change 리스너는 모듈에 하나만 둔다.
let systemListener: { mq: MediaQueryList; fn: () => void } | null = null

function clearSystemListener() {
  if (systemListener) {
    const { mq, fn } = systemListener
    systemListener = null
    try {
      if (typeof mq.removeEventListener === 'function') mq.removeEventListener('change', fn)
      else mq.removeListener?.(fn)
    } catch {
      // 구형 브라우저 API 실패가 앱을 멈추면 안 된다
    }
  }
}

function paint(palette: string, mode: Mode) {
  const tokens = resolveTokens(palette, mode)
  const style = document.documentElement.style
  for (const [k, v] of Object.entries(toVars(tokens))) style.setProperty(k, v)
  // 스킨 모양(theme.css :root[data-skin=…])은 이 속성 하나로 켠다
  if (isSkinId(palette)) document.documentElement.setAttribute('data-skin', palette)
  else document.documentElement.removeAttribute('data-skin')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tokens.bg)
}

export function applyAppearance(palette: string, appearance: string): void {
  const pal = isPaletteId(palette) ? palette : DEFAULT_PALETTE
  const app: Appearance = isAppearance(appearance) ? appearance : 'dark'

  const skin = isSkinId(pal)
  paint(pal, effectiveMode(pal, app))

  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        // 스킨은 첫 렌더 스크립트(index.html)가 모드를 고민하지 않게 다크로 적는다
        appearance: skin ? 'dark' : app,
        ...(skin ? { skin: pal } : {}),
        dark: toVars(PALETTES[pal].dark),
        light: toVars(PALETTES[pal].light),
      }),
    )
  } catch {
    // 저장소를 못 써도 화면 적용은 이미 끝났다
  }

  clearSystemListener()
  if (app === 'system' && !skin) {
    try {
      const mq = window.matchMedia?.(QUERY)
      if (mq) {
        const fn = () => paint(pal, resolveMode('system'))
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', fn)
        else mq.addListener?.(fn)
        systemListener = { mq, fn }
      }
    } catch {
      // 리스너를 못 달아도 현재 화면 적용은 끝났다
    }
  }
}

export function useAppearance(palette: string | undefined, appearance: string | undefined): void {
  useEffect(() => {
    if (palette === undefined && appearance === undefined) return
    applyAppearance(palette ?? DEFAULT_PALETTE, appearance ?? 'dark')
  }, [palette, appearance])
}
