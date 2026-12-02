// 차 조작 입력 한 틱 분량. 키보드 배치는 input.ts가 만든다.
export type Controls = {
  /** 0..1 */
  throttle: number
  /** 0..1 */
  brake: number
  /** -1(왼쪽)..1(오른쪽) */
  steer: number
  nitro: boolean
  /** 공중 기울기 -1..1. +1 = 앞이 아래로(W) */
  pitch: number
  /** 공중 방향 -1..1. +1 = 오른쪽으로(D) */
  yaw: number
  /** 드리프트 버튼(Space)을 누르고 있다 */
  drift: boolean
  /** 공중 이동(2026-11-30, 기울기와 함께): 옆 -1(왼쪽)..1(오른쪽), 앞뒤 -1(뒤)..1(앞). 누르고 있는 방향키 그대로 */
  airX?: number
  airZ?: number
  /** 아이템전 칸 버튼(2026-12-03): 1번(Z, Shift도 1번), 2번(X) */
  item1?: boolean
  item2?: boolean
}

export const NO_CONTROLS: Controls = { throttle: 0, brake: 0, steer: 0, nitro: false, pitch: 0, yaw: 0, drift: false }
