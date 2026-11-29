// 미니맵(오른쪽 아래, 2026-11-29): 코스를 위에서 본 모양. 순수 계산(그리기는 RacerGame의 SVG).
// 앞(+z)이 위, +x(차의 왼쪽)가 화면 왼쪽. 가로·세로 같은 배율로 상자 안 가운데에 맞춘다.
import type { Course } from '../course/types.ts'

export type Minimap = {
  /** SVG path d(중심선) */
  d: string
  /** 월드 위치 → 상자 좌표 [x, y] */
  at(p: { x: number; z: number; y?: number }): [number, number]
}

/** size: 정사각 상자 한 변, margin: 안쪽 여백 */
export function minimapOf(c: Course, size: number, margin: number): Minimap {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const p of c.centerline) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z)
  }
  const inner = size - margin * 2
  const k = inner / Math.max(1e-6, x1 - x0, z1 - z0)
  // 남는 쪽은 가운데로
  const ox = margin + (inner - (x1 - x0) * k) / 2
  const oy = margin + (inner - (z1 - z0) * k) / 2
  const at = (p: { x: number; z: number }): [number, number] => [ox + (x1 - p.x) * k, oy + (z1 - p.z) * k]
  const step = Math.max(1, Math.ceil(c.centerline.length / 250))
  const pts: string[] = []
  for (let i = 0; i < c.centerline.length; i += step) {
    const [x, y] = at(c.centerline[i])
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  const [lx, ly] = at(c.centerline[c.centerline.length - 1])
  pts.push(`${lx.toFixed(1)} ${ly.toFixed(1)}`)
  return { d: 'M' + pts.join(' L'), at }
}
