/** 2D·3D 모두 실제 뚫기 진행 시간으로 균열을 표시한다. 구멍은 게임이 완료를 판정한 뒤에만 열린다. */
export const DRILL_MS = 1200
export const DRILL_STEP_MS = DRILL_MS / 3
export function drillStage(ms: number): 0 | 1 | 2 {
  return ms < DRILL_STEP_MS ? 0 : ms < DRILL_STEP_MS * 2 ? 1 : 2
}
