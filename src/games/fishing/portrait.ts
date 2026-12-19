// Version, eight B–F choices, two RGB values, three flag bits and eleven
// base-11 sliders. The code contains no wardrobe permissions or prices.
export function isFaceCode(value: unknown): value is string {
  return typeof value === 'string' && /^1[B-F]{8}[0-9a-f]{12}[0-7][0-9a]{11}$/.test(value)
}

/** Accept a code or a copied editor URL as data. Never navigate to it. */
export function readFaceLink(text: string): string | null {
  const value = text.trim()
  if (isFaceCode(value)) return value
  try {
    const url = new URL(value)
    const code = (url.hash.startsWith('#?') ? new URLSearchParams(url.hash.slice(1)) : url.searchParams).get('face')
    return isFaceCode(code) ? code : null
  } catch {
    return null
  }
}
