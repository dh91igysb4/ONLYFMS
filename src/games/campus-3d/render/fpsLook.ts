// 1인칭 시점(걷기·드론 비행) 돌리기. yaw: 0 = 북쪽(−Z)을 보고 오른쪽(동쪽, +X)으로 돌면 +, pitch: 위를 보면 +.
import type { Camera } from 'three'

export const PITCH_MAX = 1.5

export type Look = { yaw: number; pitch: number }

/** 잠긴 마우스 이동(movementX·Y, 카운트) → 시점 변화. 마우스를 오른쪽으로 밀면 오른쪽, 앞으로(위로) 밀면 위를 본다(에임 훈련장과 같은 부호) */
export function mouseTurn(movementX: number, movementY: number, radPerCount: number): { dyaw: number; dpitch: number } {
  return { dyaw: movementX * radPerCount, dpitch: -movementY * radPerCount }
}

/** 손가락·마우스 끌기 → 시점 변화(모바일 FPS처럼 마우스와 같은 쪽: 오른쪽으로 끌면 오른쪽, 위로 끌면 위를 본다) */
export function dragTurn(dx: number, dy: number, radPerPx: number): { dyaw: number; dpitch: number } {
  return mouseTurn(dx, dy, radPerPx)
}

export function turnLook(look: Look, dyaw: number, dpitch: number): void {
  look.yaw += dyaw
  look.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, look.pitch + dpitch))
}

/** 카메라를 시점 방향으로 돌린다 */
export function orient(camera: Camera, look: Look): void {
  camera.rotation.set(look.pitch, -look.yaw, 0, 'YXZ')
}
