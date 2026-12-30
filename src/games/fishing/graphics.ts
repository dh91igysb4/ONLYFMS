export type GraphicsQuality = 'high' | 'low'

const graphicsKey = 'fishing.graphicsQuality'

// Preserve the explicit comparison links used by the scene previews.
export function graphicsQuality(search: string | undefined, coarse: boolean, saved?: string | null): GraphicsQuality {
  const profile = new URLSearchParams(search).get('quality')
  if (profile === 'mobile') return 'low'
  if (profile === 'desktop') return 'high'
  return saved === 'low' || saved === 'high' ? saved : coarse ? 'low' : 'high'
}

export function loadGraphicsQuality(): GraphicsQuality {
  let saved: string | null = null
  try { saved = localStorage.getItem(graphicsKey) } catch { /* Storage can be disabled. */ }
  return graphicsQuality(globalThis.location?.search, globalThis.matchMedia?.('(pointer: coarse)').matches ?? false, saved)
}

export function saveGraphicsQuality(value: GraphicsQuality) {
  try { localStorage.setItem(graphicsKey, value) } catch { /* Keep the in-game selection for this session. */ }
}
