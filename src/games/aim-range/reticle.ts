// 조준선 모양 계산(화면 전용). 항목 이름과 종류는 오버워치 조준선 고급 설정을 따른다(설계 2026-12-23 §1).
// 공개 자료에는 항목 이름만 있고 그리는 식이 없다. 이용자 보고에서 맞춰 본 식이며 추정이다:
//  - 외곽선 이동 0이면 외곽선이 선 위에 겹쳐 1픽셀 선이 흐려지고, 1이면 선 바로 바깥에 붙는다
//    → 외곽선 띠 = 선 가장자리에서 [이동 − 두께, 이동]
//  - 외곽선과 점이 크면 중앙 간격이 벌어진다 → 팔은 max(간격, 점 반지름 + 외곽선) + 외곽선에서 시작한다
import type { Settings } from './sens.ts'

export const RETICLE_TYPES = ['dot', 'crosshairs', 'circle', 'both'] as const
export type ReticleType = (typeof RETICLE_TYPES)[number]
export const DOT_TYPES = ['circle', 'ring', 'square', 'triangle', 'cross', 'heart'] as const
export type DotType = (typeof DOT_TYPES)[number]
/** 입력 범위. 오버워치 슬라이더의 최댓값은 확인하지 못해 게임 값을 그대로 옮길 수 있게 넉넉히 둔다 */
export const X_RANGE = {
  xThick: [0, 100], xLen: [0, 100], xGap: [0, 100], xRot: [0, 360], xOp: [0, 100],
  xOutOp: [0, 100], xOutThick: [0, 20], xOutShift: [0, 20], xDotSize: [0, 100], xDotOp: [0, 100],
} as const

export type Reticle = Pick<Settings, 'crosshair' | 'color' | 'xOutColor' | 'xDotType' | 'xScale' | keyof typeof X_RANGE>
/** 화면 픽셀 좌표(가운데 0, 0)의 도형. fill은 선·점, line은 외곽선(짝홀 채우기) */
export type ReticleArt = {
  half: number
  lines: string
  linesOutline: string
  dot: string
  dotOutline: string
}

const rect = (x0: number, y0: number, x1: number, y1: number): string => `M${x0} ${y0}H${x1}V${y1}H${x0}Z`
const disc = (r: number): string => (r > 0 ? `M${-r} 0A${r} ${r} 0 1 0 ${r} 0A${r} ${r} 0 1 0 ${-r} 0Z` : '')
/** 두 원 사이의 띠(짝홀) */
const band = (r0: number, r1: number): string => disc(Math.max(r0, r1)) + disc(Math.max(0, Math.min(r0, r1)))
/** 네모 가장자리에서 [a, b] 바깥의 띠(짝홀) */
function rectBand(x0: number, y0: number, x1: number, y1: number, a: number, b: number): string {
  const out = rect(x0 - b, y0 - b, x1 + b, y1 + b)
  return x1 + a > x0 - a && y1 + a > y0 - a ? out + rect(x0 - a, y0 - a, x1 + a, y1 + a) : out
}

function dotPath(type: DotType, r: number): string {
  switch (type) {
    case 'ring':
      return band(r, r * 0.6)
    case 'square':
      return rect(-r, -r, r, r)
    case 'triangle':
      return `M0 ${-r}L${r} ${r}H${-r}Z`
    case 'cross': {
      const t = Math.max(0.5, r / 3)
      return `M${-t} ${-r}H${t}V${-t}H${r}V${t}H${t}V${r}H${-t}V${t}H${-r}V${-t}H${-t}Z`
    }
    case 'heart':
      return `M0 ${r}L${-r} ${-r * 0.1}A${r * 0.55} ${r * 0.55} 0 0 1 0 ${-r * 0.6}A${r * 0.55} ${r * 0.55} 0 0 1 ${r} ${-r * 0.1}Z`
    default:
      return disc(r)
  }
}

/** screenH: 화면 세로 픽셀. 「해상도에 맞게 크기 조정」이면 1080을 기준으로 키운다 */
export function reticleArt(s: Reticle, screenH: number): ReticleArt {
  const u = s.xScale ? screenH / 1080 : 1
  const px = (v: number): number => (v > 0 ? Math.max(1, Math.round(v * u)) : 0)
  const outlined = s.xOutOp > 0 && s.xOutThick > 0
  const oT = outlined ? px(s.xOutThick) : 0
  const oB = outlined ? px(s.xOutShift) : 0 // 띠의 바깥 끝
  const oA = oB - oT // 띠의 안쪽 끝
  const r = (s.xDotSize * u) / 2
  const t = s.crosshair === 'dot' ? 0 : px(s.xThick)
  let lines = ''
  let linesOutline = ''
  let half = Math.max(r, 0) + oB
  if (t > 0) {
    const clear = r > 0 && s.xDotOp > 0 ? Math.ceil(r) + oB : 0
    const g = Math.max(px(s.xGap), clear) + oB
    if (s.crosshair !== 'crosshairs') {
      // 원: 반지름은 중앙 간격이 정한다
      lines += band(g + t, g)
      if (outlined) linesOutline += band(g + t + oA, g + t + oB) + band(g - oA, g - oB)
      half = Math.max(half, g + t + oB)
    }
    const len = px(s.xLen)
    if (s.crosshair !== 'circle' && len > 0) {
      const g0 = g === 0 ? 0 : g + (t % 2) / 2 // 두께가 홀수면 가운데가 픽셀 한가운데다
      const h = t / 2
      const a = s.crosshair === 'both' ? g0 + t : g0
      const b = a + len + (g === 0 ? (t % 2) / 2 : 0)
      if (a === 0) {
        // 틈이 없으면 팔이 겹치므로 한 도형으로 그린다
        lines += `M${-h} ${-b}H${h}V${-h}H${b}V${h}H${h}V${b}H${-h}V${h}H${-b}V${-h}H${-h}Z`
        const plus = (e: number): string =>
          h + e > 0 ? `M${-h - e} ${-b - e}H${h + e}V${-h - e}H${b + e}V${h + e}H${h + e}V${b + e}H${-h - e}V${h + e}H${-b - e}V${-h - e}H${-h - e}Z` : ''
        if (outlined) linesOutline += plus(oB) + plus(oA)
      } else {
        for (const [x0, y0, x1, y1] of [[a, -h, b, h], [-b, -h, -a, h], [-h, a, h, b], [-h, -b, h, -a]]) {
          lines += rect(x0, y0, x1, y1)
          if (outlined) linesOutline += rectBand(x0, y0, x1, y1, oA, oB)
        }
      }
      half = Math.max(half, b + oB)
    }
  }
  let dot = ''
  let dotOutline = ''
  if (r > 0) {
    dot = dotPath(s.xDotType, r)
    if (outlined) {
      if (s.xDotType === 'square') dotOutline = rectBand(-r, -r, r, r, oA, oB)
      else dotOutline = s.xDotType === 'circle' || s.xDotType === 'ring' ? band(r + oB, r + oA) : dotPath(s.xDotType, r + oB) + dotPath(s.xDotType, Math.max(0.01, r + oA))
    }
  }
  return { half: Math.ceil(half) + 2, lines, linesOutline, dot, dotOutline }
}
