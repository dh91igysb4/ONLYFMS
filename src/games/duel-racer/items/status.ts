// 내 차 상태 이상(아이템전 설계 §4.1). 순수 상태 기계: 매 틱 tickStatus, 맞으면 applyHit.
import { FREEZE_SEC, GEAR_LOSS, GEAR_MAX, GEAR_TOP, IMMUNE_SEC, SHIELD_SEC, SHIELD_TOP, STUN_SEC } from './constants.ts'

export type Effect = 'stun' | 'freeze'
/** 남은 시간(s)과 기어 수 */
export type Status = { stun: number; freeze: number; immune: number; shield: number; gears: number }

export const newStatus = (): Status => ({ stun: 0, freeze: 0, immune: 0, shield: 0, gears: 0 })

export function lockOf(s: Status): Effect | null {
  return s.stun > 0 ? 'stun' : s.freeze > 0 ? 'freeze' : null
}

/** 맞음: 실드·면역이면 막는다. 걸리면 기어를 잃고, 남은 잠금은 새 길이로 바꾼다. 걸렸으면 true */
export function applyHit(s: Status, e: Effect): boolean {
  if (s.shield > 0 || s.immune > 0) return false
  s.stun = e === 'stun' ? STUN_SEC : 0
  s.freeze = e === 'freeze' ? FREEZE_SEC : 0
  loseGears(s)
  return true
}

export function tickStatus(s: Status, dt: number): void {
  const locked = lockOf(s) !== null
  s.stun = Math.max(0, s.stun - dt)
  s.freeze = Math.max(0, s.freeze - dt)
  s.shield = Math.max(0, s.shield - dt)
  if (locked && lockOf(s) === null) s.immune = IMMUNE_SEC
  else if (!locked) s.immune = Math.max(0, s.immune - dt)
}

export function startShield(s: Status): void {
  s.shield = SHIELD_SEC
}

export function addGears(s: Status, n: number): void {
  s.gears = Math.min(GEAR_MAX, s.gears + n)
}

export function loseGears(s: Status): void {
  s.gears = Math.max(0, s.gears - GEAR_LOSS)
}

/** 최고속도 배율: 기어, 실드 */
export function topMulOf(s: Status): number {
  return (1 + s.gears * GEAR_TOP) * (s.shield > 0 ? SHIELD_TOP : 1)
}
