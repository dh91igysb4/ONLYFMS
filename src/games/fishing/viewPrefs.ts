const ROT_STORE = 'fishing-rot-view'
export function loadRotView(): number {
  try {
    const v = Number(globalThis.localStorage?.getItem(ROT_STORE))
    return Number.isInteger(v) && v >= 0 && v < 8 ? v : 0
  } catch {
    return 0
  }
}
export function saveRotView(v: number): boolean {
  try {
    localStorage.setItem(ROT_STORE, String(v))
    return true
  } catch {
    return false
  }
}
