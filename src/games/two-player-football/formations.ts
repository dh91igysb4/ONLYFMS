// Two player football 진형 (설계 §4 진형 고르기). 좌표는 좌석 0(왼쪽 골문) 기준, 0번이 골키퍼.
import { FIELD, type Vec } from './physics.ts'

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
