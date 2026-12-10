// 조준 기하. 사칙연산과 Math.sqrt만 쓴다(삼각함수 금지: 엔진이 달라도 같은 결과).
// 조준 [a, b] = [tan(yaw), tan(pitch)] × AIM_UNIT. 방향 ∝ (a, b·sqrt(1+a²), 1).
import { AIM_LIMIT, AIM_UNIT } from './constants.ts'

export type Vec = [number, number, number]

export function validAim(a: unknown, b: unknown): boolean {
  return Number.isInteger(a) && Number.isInteger(b) && Math.abs(a as number) <= AIM_LIMIT && Math.abs(b as number) <= AIM_LIMIT
}

const clampAim = (v: number): number => Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, Math.round(v)))

/** 정규화하지 않은 방향 벡터 (z = 1) */
export function dirOf(a: number, b: number): Vec {
  const x = a / AIM_UNIT
  return [x, (b / AIM_UNIT) * Math.sqrt(1 + x * x), 1]
}

/** 원점에서 나간 광선이 구(중심 c, 반지름 r)에 닿는가 */
export function raySphere(a: number, b: number, c: Vec, r: number): boolean {
  const d = dirOf(a, b)
  const dc = d[0] * c[0] + d[1] * c[1] + d[2] * c[2]
  if (dc <= 0) return false
  const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
  const cc = c[0] * c[0] + c[1] * c[1] + c[2] * c[2]
  return cc - (dc * dc) / dd <= r * r
}

/** 광선이 깊이 z인 평면과 만나는 점 (x, y) */
export function planeHit(a: number, b: number, z: number): [number, number] {
  const d = dirOf(a, b)
  return [d[0] * z, d[1] * z]
}

/**
 * 선 캡슐(발 중심 foot, 높이 h, 반지름 r)에 맞는가. 과녁 깊이의 평면에서 2차원 캡슐로 본다(두께 무시).
 * px, py: 그 평면에서의 탄 위치
 */
export function inCapsule(px: number, py: number, foot: Vec, h: number, r: number): boolean {
  const lo = foot[1] + r
  const hi = foot[1] + h - r
  const cy = Math.max(lo, Math.min(hi, py))
  const dx = px - foot[0]
  const dy = py - cy
  return dx * dx + dy * dy <= r * r
}

/** 반동을 더한 조준. kr·ku는 반동 각의 tan × AIM_UNIT (오른쪽·위가 양수). tan(θ+k) = (t + tk) / (1 − t·tk) */
export function addKick(a: number, b: number, kr: number, ku: number): [number, number] {
  const add = (t: number, k: number): number => {
    const x = t / AIM_UNIT
    const y = k / AIM_UNIT
    const den = 1 - x * y
    if (den <= 0.01) return t >= 0 ? AIM_LIMIT : -AIM_LIMIT
    return clampAim(((x + y) / den) * AIM_UNIT)
  }
  return [add(a, kr), add(b, ku)]
}
