// 차 색 바꾸기(2026-11-30 사용자 요청). 차 모델은 텍스처 한 장(PS1풍)이라 재질 색을 바꾸면 바퀴·유리까지 물든다.
// 텍스처에서 차체 색(채도 높은 픽셀 가운데 가장 많은 색상)을 찾아 그 근처 색상만 고른 색으로 돌린다. 밝기(음영)는 그대로.
// 순수 함수(픽셀 배열만 바꾼다). 캔버스에 그리고 읽는 일은 장면(scene.ts)이 한다.

export type PaintId = 'stock' | 'red' | 'blue' | 'yellow' | 'green' | 'purple' | 'black' | 'white'

/** 고를 수 있는 색. hue: 색상(도). black·white는 무채색 */
export const PAINTS: { id: PaintId; label: string; hue?: number; swatch: string }[] = [
  { id: 'stock', label: '기본', swatch: 'transparent' },
  { id: 'red', label: '빨강', hue: 2, swatch: '#d8312d' },
  { id: 'blue', label: '파랑', hue: 218, swatch: '#2f62d8' },
  { id: 'yellow', label: '노랑', hue: 50, swatch: '#e8c521' },
  { id: 'green', label: '초록', hue: 130, swatch: '#2fa84a' },
  { id: 'purple', label: '보라', hue: 280, swatch: '#8a3fd6' },
  { id: 'black', label: '검정', swatch: '#1b1b1f' },
  { id: 'white', label: '흰색', swatch: '#ececec' },
]

export const PAINT_IDS = PAINTS.map((p) => p.id)
export const paintOf = (i: number): PaintId => PAINTS[i]?.id ?? 'stock'
export const paintIndex = (id: PaintId): number => Math.max(0, PAINT_IDS.indexOf(id))

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  return [h, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  const [r1, g1, b1] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x]
  const m = l - c / 2
  return [Math.round((r1 + m) * 255), Math.round((g1 + m) * 255), Math.round((b1 + m) * 255)]
}

const hueDist = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

/** 차체 색상(도): 채도 높은 픽셀의 색상 막대(10도 칸)에서 가장 많은 칸. 없으면 null */
export function bodyHue(d: Uint8ClampedArray): number | null {
  const bins = new Array(36).fill(0)
  let total = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue
    const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2])
    if (s < 0.35 || l < 0.12 || l > 0.88) continue
    bins[Math.floor(h / 10) % 36]++
    total++
  }
  if (total === 0) return null
  let best = 0
  for (let k = 1; k < 36; k++) if (bins[k] > bins[best]) best = k
  return best * 10 + 5
}

/** 픽셀 배열(RGBA)을 그 자리에서 칠한다 */
export function repaint(d: Uint8ClampedArray, paint: PaintId, hue: number | null = bodyHue(d)): void {
  if (paint === 'stock' || hue === null) return
  const p = PAINTS.find((x) => x.id === paint)
  if (!p) return
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue
    const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2])
    if (s < 0.25 || hueDist(h, hue) > 22) continue
    let rgb: [number, number, number]
    if (p.id === 'black') rgb = hslToRgb(h, s * 0.12, l * 0.32)
    else if (p.id === 'white') rgb = hslToRgb(h, s * 0.08, 0.62 + 0.38 * l)
    else rgb = hslToRgb(p.hue!, Math.max(s, 0.55), l)
    d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]
  }
}
