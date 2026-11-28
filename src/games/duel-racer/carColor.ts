// 내 차 색 번호를 이 브라우저에 기억한다(화면 전용). 저장소를 못 쓰면 기본 색(0)
import { CAR_COLORS } from './constants.ts'

const KEY = 'racer.carColor'

export function loadCarColor(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isInteger(n) && n >= 0 && n < CAR_COLORS.length ? n : 0
  } catch {
    return 0
  }
}

export function saveCarColor(i: number): void {
  try {
    localStorage.setItem(KEY, String(i))
  } catch {
    /* 저장 못 하면 이번만 쓴다 */
  }
}

export const colorHex = (i: number | null | undefined, fallback: string): string =>
  i !== null && i !== undefined && i >= 0 && i < CAR_COLORS.length ? CAR_COLORS[i].hex : fallback
