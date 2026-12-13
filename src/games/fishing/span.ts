// 여러 칸을 차지하는 가구·꾸미기의 칸 계산(집 디자인 개선 2026-12-08). 순수 모듈, 서버·화면 공용.
// 놓인 물건의 (tx, ty)는 왼쪽 위 칸이고, 칸 수 [가로, 세로]만큼 오른쪽·아래로 차지한다.
import type { Facing } from './map.ts'

/** 차지하는 칸 수 [가로, 세로] */
export type Span = readonly [number, number]
export const ONE: Span = [1, 1]
/** 돌림(v50): 0 그대로, 1 90° 돌려 가로·세로 칸 수를 바꾼다. 돌릴 수 있는 것은 칸 수가 다른 여러 칸 물건뿐 */
export type Rot = 0 | 1
/** 돌림을 넣은 칸 수 */
export const rotSpan = (span: Span, rot: Rot | undefined): Span => (rot === 1 ? [span[1], span[0]] : span)

/** (tx, ty)에서 시작해 span만큼 차지하는 칸들 */
export function spanTiles(tx: number, ty: number, span: Span): { tx: number; ty: number }[] {
  const out: { tx: number; ty: number }[] = []
  for (let y = 0; y < span[1]; y++) for (let x = 0; x < span[0]; x++) out.push({ tx: tx + x, ty: ty + y })
  return out
}

/** (tx, ty)에서 시작한 span이 칸 (x, y)를 덮는가 */
export const spanCovers = (tx: number, ty: number, span: Span, x: number, y: number): boolean =>
  x >= tx && x < tx + span[0] && y >= ty && y < ty + span[1]

/**
 * 바라보는 앞 칸 spot에 놓을 때의 왼쪽 위 칸: 물건이 spot을 덮고 캐릭터 반대쪽으로 뻗는다.
 * 옆으로 비켜 놓는 자리(가로 또는 세로로 한 칸씩 밀기)를 차례로 보고 ok가 처음 참인 자리. 없으면 null
 */
export function anchorFor(span: Span, spot: { tx: number; ty: number }, facing: Facing, ok: (tx: number, ty: number) => boolean): { tx: number; ty: number } | null {
  const [w, h] = span
  const vertical = facing === 'up' || facing === 'down'
  const ax = facing === 'left' ? spot.tx - (w - 1) : spot.tx
  const ay = facing === 'up' ? spot.ty - (h - 1) : spot.ty
  const slide = vertical ? w : h
  for (let i = 0; i < slide; i++) {
    const tx = vertical ? ax - i : ax
    const ty = vertical ? ay : ay - i
    if (ok(tx, ty)) return { tx, ty }
  }
  return null
}

/**
 * (tx, ty) 칸을 덮는 모든 왼쪽 위 칸(그 칸 자체가 먼저, 그다음 왼쪽·위로 민 자리).
 * v44까지 1칸이던 침대·탁자·벤치·분수를 v45 여러 칸으로 옮길 때, 옛 칸을 덮는 자리 중 놓을 수 있는 곳을 찾는 데 쓴다
 */
export function spanAnchors(tx: number, ty: number, span: Span): { tx: number; ty: number }[] {
  const out: { tx: number; ty: number }[] = []
  for (let dy = 0; dy < span[1]; dy++) for (let dx = 0; dx < span[0]; dx++) out.push({ tx: tx - dx, ty: ty - dy })
  return out
}
