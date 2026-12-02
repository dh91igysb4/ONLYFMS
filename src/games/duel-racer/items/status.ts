// 내 차 상태 이상(아이템전 설계 §4.1). 순수 상태 기계: 매 틱 tickStatus, 맞으면 applyHit.
import { CAT_SEC, CAT_TOP, FREEZE_SEC, GEAR_LOSS, GEAR_MAX, GEAR_TOP, GULL_SEC, IMMUNE_SEC, REMOTE_SEC, SHIELD_SEC, SHIELD_TOP, STUN_SEC } from './constants.ts'

export type Effect = 'stun' | 'freeze'
/** 남은 시간(s)과 기어 수. blind: 갈매기 시야 가림, invert: 리모콘 좌우 반전, cat: 로봇고양이(무적·자동 돌진) */
export type Status = { stun: number; freeze: number; immune: number; shield: number; gears: number; blind: number; invert: number; cat: number }

export const newStatus = (): Status => ({ stun: 0, freeze: 0, immune: 0, shield: 0, gears: 0, blind: 0, invert: 0, cat: 0 })

export function lockOf(s: Status): Effect | null {
  return s.stun > 0 ? 'stun' : s.freeze > 0 ? 'freeze' : null
}

/** 맞음: 실드·면역이면 막는다. 걸리면 기어를 잃고, 남은 잠금은 새 길이로 바꾼다. 걸렸으면 true */
export function applyHit(s: Status, e: Effect): boolean {
  if (s.shield > 0 || s.immune > 0 || s.cat > 0) return false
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
  s.blind = Math.max(0, s.blind - dt)
  s.invert = Math.max(0, s.invert - dt)
  s.cat = Math.max(0, s.cat - dt)
  if (locked && lockOf(s) === null) s.immune = IMMUNE_SEC
  else if (!locked) s.immune = Math.max(0, s.immune - dt)
}

/** 갈매기·리모콘: 실드로 막지 못한다(설계 §4.1) */
export function applyCast(s: Status, item: 'gull' | 'remote'): void {
  if (item === 'gull') s.blind = GULL_SEC
  else s.invert = REMOTE_SEC
}

export function startCat(s: Status): void {
  s.cat = CAT_SEC
  s.stun = 0
  s.freeze = 0
}

/** 실드: 켜는 순간 기절·빙결·시야 가림·좌우 반전을 푼다(2026-12-03) */
export function startShield(s: Status): void {
  s.shield = SHIELD_SEC
  s.stun = 0
  s.freeze = 0
  s.blind = 0
  s.invert = 0
}

export function addGears(s: Status, n: number): void {
  s.gears = Math.min(GEAR_MAX, s.gears + n)
}

export function loseGears(s: Status): void {
  s.gears = Math.max(0, s.gears - GEAR_LOSS)
}

/** 최고속도 배율: 기어, 실드 */
export function topMulOf(s: Status): number {
  return (1 + s.gears * GEAR_TOP) * (s.shield > 0 ? SHIELD_TOP : 1) * (s.cat > 0 ? CAT_TOP : 1)
}
