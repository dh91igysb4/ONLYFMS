// 차 색 바꾸기(2026-11-30 사용자 요청). 차 모델은 텍스처 한 장(PS1풍)이라 재질 색을 바꾸면 바퀴·유리까지 물든다.
// 텍스처에서 차체 색을 찾아 그 근처 색상만 고른 색으로 돌리고 원본의 명암 차이를 살린다.
// 순수 함수(픽셀 배열만 바꾼다). 캔버스에 그리고 읽는 일은 장면(scene.ts)이 한다.

import type { CarId } from '../constants.ts'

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


/** 차체 색: 색상 범위(도, lo~hi, 0~360을 넘어갈 수 있다) 또는 무채색(은색·흰색·회색 차체는 'grey') */
export type Body = { lo: number; hi: number } | 'grey'

/** 이보다 채도가 낮으면 무채색 */
const GREY_S = 0.06

/**
 * 차체 색: 픽셀을 색상 10도 칸 + 무채색 칸으로 센다(무채색은 중간~밝은 것만: 어두운 유리·타이어 제외).
 * 이웃 칸과 합친 수가 가장 많은 칸이 차체이고, 그 칸에서 양옆으로 봉우리의 6% 넘는 칸까지 넓힌다(색 폭이 넓은 차체, 최대 ±60도).
 * 미등처럼 작고 진한 색보다 넓은 차체가 이긴다. 픽셀이 없으면 null
 */
export function bodyHue(d: Uint8ClampedArray, car?: CarId): Body | null {
  const bins = new Array(36).fill(0)
  let grey = 0
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue
    const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2])
    if (s < GREY_S) { if (l >= 0.35 && l <= 0.92) grey++ }
    else if (l >= 0.12 && l <= 0.92) bins[Math.floor(h / 10) % 36]++
  }
  const near = (k: number) => bins[(k + 35) % 36] + bins[k] + bins[(k + 1) % 36]
  let best = 0
  for (let k = 1; k < 36; k++) if (near(k) > near(best)) best = k
  if (grey === 0 && near(best) === 0) return null
  if (grey > near(best)) return 'grey'
  const peak = bins[best]
  let lo = best
  let hi = best
  while (best - lo < 6 && bins[(lo + 35) % 36] >= peak * 0.06) lo--
  while (hi - best < 6 && bins[(hi + 1) % 36] >= peak * 0.06) hi++
  // 아리스토크랫의 청록색 도장에는 보라색(270~300도)으로 찍힌 그림자가 섞여 있다.
  // 유리의 무채색과 검은 몰딩은 아래 채도·명도 검사에서 제외한다.
  return { lo: lo * 10, hi: car === 'aristocrat' ? 300 : hi * 10 + 10 }
}

const inRange = (h: number, b: { lo: number; hi: number }) => {
  for (const x of [h, h + 360, h - 360]) if (x >= b.lo && x <= b.hi) return true
  return false
}

/** 픽셀 배열(RGBA)을 그 자리에서 칠한다 */
export function repaint(d: Uint8ClampedArray, paint: PaintId, body: Body | null = bodyHue(d)): void {
  if (paint === 'stock' || body === null) return
  const p = PAINTS.find((x) => x.id === paint)
  if (!p) return
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue
    const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2])
    // 차체 색상 범위가 좁을 때만 P993·BX300 범퍼 같은 짙은 음영까지 칠한다.
    // 범위가 넓은 청회색 차체에서는 유리와 차체의 어두운 색이 섞인다.
    const isBody = body === 'grey'
      ? s < GREY_S && l >= 0.3
      : inRange(h, body) && (
        (l >= 0.14 && s >= GREY_S) ||
        (l >= 0.06 && s >= 0.3 && body.hi - body.lo <= 60)
      )
    if (!isBody) continue
    // 하한을 두면 짙은 음영이 한 색으로 뭉친다. 어두운 쪽을 부드럽게 밝히고 밝은 반사는 유지한다.
    const tone = body === 'grey' ? l : l + 1.6 * l * (1 - l) ** 4
    let rgb: [number, number, number]
    if (p.id === 'black') rgb = hslToRgb(220, 0.06, tone * 0.34)
    else if (p.id === 'white') rgb = hslToRgb(220, 0.035, tone ** 0.3)
    else rgb = hslToRgb(p.hue!, 0.6 + 0.32 * s, body === 'grey' ? tone * 0.8 : tone)
    d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]
  }
}
