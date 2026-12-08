// Two player football 진형 (설계 §4 진형 고르기). 좌표는 좌석 0(왼쪽 골문) 기준, 0번이 골키퍼.
// 진형은 자유 배치(2026-12-08 사용자 결정): 미리 정한 4가지는 시작점이고, 원판 5개를 자기 진영 안 아무 데나 둘 수 있다.
import { DISC_R, FIELD, type Vec } from './physics.ts'

export type FormationId = '2-1-1' | '1-2-1' | '2-2' | '1-1-2'

export const FORMATIONS: { id: FormationId; label: string; spots: Vec[] }[] = [
  { id: '2-1-1', label: '균형', spots: [[60, 320], [190, 200], [190, 440], [300, 320], [390, 320]] },
  { id: '1-2-1', label: '다이아', spots: [[60, 320], [180, 320], [290, 190], [290, 450], [390, 320]] },
  { id: '2-2', label: '수비', spots: [[60, 320], [180, 220], [180, 420], [300, 180], [300, 460]] },
  { id: '1-1-2', label: '공격', spots: [[60, 320], [190, 320], [300, 320], [390, 200], [390, 440]] },
]

export const DEFAULT_FORMATION: FormationId = '2-1-1'

export function isFormationId(x: unknown): x is FormationId {
  return FORMATIONS.some((f) => f.id === x)
}

/** 좌석 1은 좌우를 뒤집는다 */
export function placeFormation(id: FormationId, seat: 0 | 1): Vec[] {
  const f = FORMATIONS.find((g) => g.id === id) ?? FORMATIONS[0]
  return f.spots.map(([x, y]) => [seat === 0 ? x : FIELD.w - x, y] as Vec)
}

/** 좌석 1은 좌우를 뒤집는다(자유 배치) */
export function placeLineup(spots: Vec[], seat: 0 | 1): Vec[] {
  return spots.map(([x, y]) => [seat === 0 ? x : FIELD.w - x, y] as Vec)
}

const MOUTH_TOP = FIELD.h / 2 - FIELD.goalW / 2
const MOUTH_BOTTOM = FIELD.h / 2 + FIELD.goalW / 2

/** 원판 하나가 좌석 0 기준 자기 진영의 놓을 수 있는 자리인가(벽·둥근 모서리·골대·가운데 원) */
export function legalSpot([x, y]: Vec): boolean {
  const { w, h, cornerR: c, centerR, postR } = FIELD
  if (x < DISC_R || x > w / 2 - DISC_R || y < DISC_R || y > h - DISC_R) return false
  const lim = c - DISC_R
  for (const cy of [c, h - c]) {
    if (x < c && (cy === c ? y < c : y > h - c)) {
      const dx = x - c
      const dy = y - cy
      if (dx * dx + dy * dy > lim * lim) return false
    }
  }
  for (const py of [MOUTH_TOP, MOUTH_BOTTOM]) {
    const dy = y - py
    if (x * x + dy * dy < (DISC_R + postR) * (DISC_R + postR)) return false
  }
  const cx = x - w / 2
  const cy = y - h / 2
  return cx * cx + cy * cy >= (centerR + DISC_R) * (centerR + DISC_R)
}

/** 서버가 받는 자유 배치 검사: 정수 좌표 5개, 모두 legalSpot, 서로 겹치지 않음 */
export function validLineup(x: unknown): x is Vec[] {
  if (!Array.isArray(x) || x.length !== 5) return false
  for (const p of x) {
    if (!Array.isArray(p) || p.length !== 2 || !Number.isInteger(p[0]) || !Number.isInteger(p[1])) return false
    if (!legalSpot(p as Vec)) return false
  }
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      const dx = x[i][0] - x[j][0]
      const dy = x[i][1] - x[j][1]
      if (dx * dx + dy * dy < 4 * DISC_R * DISC_R) return false
    }
  }
  return true
}
