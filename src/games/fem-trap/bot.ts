// 시험·혼자 연습 참고용 자동 입력: 오른쪽으로 달리다가 발 앞이 비거나 벽이 있으면 점프한다.
// 순수 함수(physics만 쓴다). 맵 시험(설계 §9 "기본 맵을 자동 입력으로 골인")이 쓴다.
import { COLS, ROWS } from './maps.ts'
import { C, HW, InputRecorder, KEY_J, KEY_L, KEY_R, RUN_TICKS, spawn, step, type Body, type World } from './physics.ts'

function solidish(w: World, cx: number, cy: number): boolean {
  if (cx < 0 || cx >= COLS) return true
  if (cy < 0 || cy >= ROWS) return false
  const k = w.kind[cy * COLS + cx]
  return k === 1 || k >= 10
}

/** 이번 걸음 입력 */
export function botBits(w: World, b: Body, hold: { left: number }): number {
  // 골 깃발 가운데를 향해 달린다(넘어가면 되돌아온다)
  const goalX = (w.map.goal.x + 1) * C
  const dir = b.x < goalX ? 1 : -1
  let bits = dir > 0 ? KEY_R : KEY_L
  if (hold.left > 0) { hold.left--; return bits | KEY_J }
  if (b.ground) {
    const row = Math.floor(b.y / C)
    const ahead = Math.floor((b.x + dir * (HW + 6 * 256)) / C)
    const edge = !solidish(w, ahead, row)
    const wall = solidish(w, ahead, row - 1)
    if (edge || wall) { hold.left = 18; bits |= KEY_J }
  }
  return bits
}

/** 자동 입력으로 끝까지 달린 기록과 마지막 몸 */
export function botRun(w: World): { rle: number[]; body: Body } {
  const b = spawn(w.map)
  const rec = new InputRecorder()
  const hold = { left: 0 }
  while (!b.end && b.t < RUN_TICKS) {
    const bits = botBits(w, b, hold)
    rec.push(bits)
    step(w, b, bits)
  }
  return { rle: rec.rle, body: b }
}
