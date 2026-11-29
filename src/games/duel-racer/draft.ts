// 슬립스트림(드래프트, 2026-11-30 사용자 요청: 뒤에 있는 차가 더 빠르게). 순수 함수.
// 앞차 바로 뒤(진행 방향으로 DRAFT_MIN~DRAFT_RANGE m, 옆으로 DRAFT_SIDE m 안)를 같은 방향으로 어느 속도 이상 달리면 바람을 덜 받는다.
type V = { x: number; y: number; z: number }

/** 이 거리(m)까지 뒤따르면 드래프트 */
export const DRAFT_RANGE = 28
/** 너무 붙으면(범퍼 사이) 드래프트로 치지 않는다(부딪히는 중) */
export const DRAFT_MIN = 4
/** 옆으로 이만큼(m) 안 */
export const DRAFT_SIDE = 3
/** 이 속도(m/s) 아래에서는 없다 */
export const DRAFT_MIN_SPEED = 20

export function inDraft(me: { pos: V; fwd: V; speed: number }, others: { pos: V; fwd: V }[]): boolean {
  if (me.speed < DRAFT_MIN_SPEED) return false
  const fl = Math.hypot(me.fwd.x, me.fwd.z) || 1
  const fx = me.fwd.x / fl
  const fz = me.fwd.z / fl
  for (const o of others) {
    const dx = o.pos.x - me.pos.x
    const dz = o.pos.z - me.pos.z
    const along = dx * fx + dz * fz
    const side = Math.abs(dx * fz - dz * fx)
    const ol = Math.hypot(o.fwd.x, o.fwd.z) || 1
    const same = (o.fwd.x * fx + o.fwd.z * fz) / ol
    if (along >= DRAFT_MIN && along <= DRAFT_RANGE && side <= DRAFT_SIDE && same > 0.8) return true
  }
  return false
}
