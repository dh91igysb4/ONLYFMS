// 화면 조작 → 키퍼 입력(화면 전용, 로직에는 정수 입력만 간다).
// 카메라 방향 yaw: 0 = 운동장 쪽(+z, 남쪽)을 본다. 위에서 볼 때 시계 방향(오른쪽으로 돌기)이 yaw 감소다:
//   바라보는 쪽 f = (sin yaw, cos yaw)(골대 기준 x·z), 오른쪽 r = (−f.z, f.x). 남쪽을 보면 오른쪽은 서쪽(−x).
// 마우스·손가락을 오른쪽으로 움직이면 오른쪽으로 돈다(campus-3d fpsLook과 같은 약속).

export type Look = { yaw: number; pitch: number }

export const PITCH_MIN = -0.55
export const PITCH_MAX = 0.6
/** 다이브 높이 0(낮게)~100(높게)으로 바꾸는 시선 높이 범위(라디안): 약 7° 아래 이하 = 가장 낮게, 위 15° 이상 = 가장 높게(사용자 지정 2026-12-16) */
export const UP_LO = -0.12
export const UP_HI = (15 * Math.PI) / 180

export function facing(yaw: number): [number, number] {
  return [Math.sin(yaw), Math.cos(yaw)]
}
export function rightOf(yaw: number): [number, number] {
  const [fx, fz] = facing(yaw)
  return [-fz, fx]
}

/** 마우스(잠금) 움직임: 오른쪽(+dx) → 오른쪽으로 돈다, 위(−dy) → 위를 본다 */
export function turn(l: Look, dx: number, dy: number, radPerCount: number): Look {
  return {
    yaw: l.yaw - dx * radPerCount,
    pitch: Math.max(PITCH_MIN, Math.min(PITCH_MAX, l.pitch - dy * radPerCount)),
  }
}

/** 화면 기준 이동(앞 fwd·오른쪽 side, −1~1) → 골대 기준 정수 이동(−100~100) */
export function moveInput(yaw: number, fwd: number, side: number): [number, number] {
  const l = Math.hypot(fwd, side)
  if (l < 1e-6) return [0, 0]
  const k = Math.min(1, l) / l
  const [fx, fz] = facing(yaw)
  const [rx, rz] = rightOf(yaw)
  const x = (fx * fwd + rx * side) * k
  const z = (fz * fwd + rz * side) * k
  return [Math.max(-100, Math.min(100, Math.round(x * 100))), Math.max(-100, Math.min(100, Math.round(z * 100)))]
}

/** 카메라가 위를 보는 정도 → 다이브 높이(0~100) */
export function upOf(pitch: number): number {
  return Math.max(0, Math.min(100, Math.round(((pitch - UP_LO) / (UP_HI - UP_LO)) * 100)))
}
