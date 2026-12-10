// 반동 표와 발당 킥 (설계 §4.2: 시즈 사격장 2.5배율 연사 영상을 프레임 단위로 잰 값).
// 단위: 조준 화면 세로 높이의 1/1000, n발째를 쏜 뒤의 누적. 20발째부터는 더 오르지 않는다(상한).
import { AIM_UNIT, CUSTOM, RECOIL_SCALE, SCOPE_TAN } from './constants.ts'
import type { Recoil } from './constants.ts'
import { randAt } from './targets.ts'

export const RECOIL_UP = [62, 97, 131, 170, 212, 257, 288, 323, 367, 422, 468, 504, 543, 589, 641, 692, 753, 795, 843, 845] as const
export const RECOIL_RIGHT = [10, 15, 17, 22, 48, 79, 85, 87, 90, 115, 154, 155, 166, 166, 189, 207, 200, 186, 150, 158] as const

export type Custom = { up: number; side: number; rpm: number }

export function validCustom(c: unknown): c is Custom {
  if (typeof c !== 'object' || c === null) return false
  const { up, side, rpm } = c as Record<string, unknown>
  const pct = (v: unknown) => Number.isInteger(v) && (v as number) >= CUSTOM.pctMin && (v as number) <= CUSTOM.pctMax
  return pct(up) && pct(side) && Number.isInteger(rpm) && (rpm as number) >= CUSTOM.rpmMin && (rpm as number) <= CUSTOM.rpmMax
}

/** 화면 높이 1/1000 → 반동 각 tan × AIM_UNIT (작은 각): v/1000 × 2 × SCOPE_TAN */
const toTan = (v: number): number => (v * 2 * SCOPE_TAN) / 1000

/**
 * 연사 n번째 발(0부터)을 쏜 뒤 더해지는 킥 [오른쪽, 위] (tan × AIM_UNIT, 정수).
 * shot: 판 전체에서 몇 번째 발인가(좌우 흔들림 씨앗). 좌우는 표 값의 ±30%를 흔든다.
 */
export function kickDelta(seed: string, n: number, shot: number, level: Recoil, custom: Custom | null): [number, number] {
  if (n >= RECOIL_UP.length) return [0, 0]
  const up = RECOIL_UP[n] - (n > 0 ? RECOIL_UP[n - 1] : 0)
  const right = RECOIL_RIGHT[n] - (n > 0 ? RECOIL_RIGHT[n - 1] : 0)
  const upPct = level === 'custom' ? (custom?.up ?? 100) : RECOIL_SCALE[level]
  const sidePct = level === 'custom' ? (custom?.side ?? 100) : RECOIL_SCALE[level]
  const wobble = 0.7 + 0.6 * randAt(seed, 10, shot)
  const one = Math.abs(right) + 4 // 표 값이 0인 발도 조금은 흔들리게
  const side = (right >= 0 ? 1 : -1) * one * wobble + (randAt(seed, 11, shot) - 0.5) * 8
  return [Math.round((toTan(side) * sidePct) / 100), Math.round((toTan(up) * upPct) / 100)]
}

/** 발 사이 간격(마이크로초) */
export function shotIntervalUs(level: Recoil, custom: Custom | null, base: number): number {
  return level === 'custom' && custom ? Math.round(60_000_000 / custom.rpm) : base
}
