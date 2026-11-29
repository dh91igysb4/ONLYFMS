// 추격 부스트(2026-11-30 사용자 요청: "1등이랑 거리 차이에 비례해서 조금의 속도 버프, 카트라이더 드래프트처럼"). 순수 함수.
// 1등보다 코스를 따라 뒤처진 거리(m)에 비례해 0..1. 1이면 최고 속도 +DRAFT_SPEED(physics/car.ts).

/** 이만큼(m) 뒤처지면 부스트가 가득 */
export const CATCHUP_FULL_GAP = 250

export function catchUp(gap: number): number {
  if (!(gap > 0)) return 0
  return Math.min(1, gap / CATCHUP_FULL_GAP)
}
