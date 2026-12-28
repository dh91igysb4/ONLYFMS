// 차 뒤 추격 카메라 (레이싱 설계 §5.5). 순수 함수.
// 차의 yaw(앞으로 달릴 때는 주로 진행 방향)만 따라가고(공중에서 돌아도 화면은 수평), 위치는 지수 평활로 부드럽게. 차가 화면에 크게 보이게 가깝고 낮게 두고,
// 속도에 따른 시야각 변화는 아주 작게(사용자 요청 2026-11-29: 차가 작아 보임).
import type { Vec3 } from '../course/types.ts'
import { driftTune } from '../physics/tune.ts'

export type CamPose = { pos: Vec3; look: Vec3; fov: number }
type Quat = { x: number; y: number; z: number; w: number }

export const CAM_BACK = 4.3
export const CAM_UP = 0.96
export const CAM_LOOK_AHEAD = 6
export const CAM_TAU = 0.12
export const FOV_SLOW = 50
export const FOV_FAST = 54
const FOV_SPEED = 50

/** 차 앞 방향(로컬 +z)의 수평 성분 단위 벡터. 차가 거의 수직이면 null */
function headingOf(q: Quat): { x: number; z: number } | null {
  const fx = 2 * (q.x * q.z + q.w * q.y)
  const fz = 1 - 2 * (q.x * q.x + q.y * q.y)
  const l = Math.hypot(fx, fz)
  return l < 0.2 ? null : { x: fx / l, z: fz / l }
}

/** 앞으로 달릴 때 진행 방향을 따르는 비율(driftTune.camFollow): 드리프트로 머리가 안쪽을 봐도 화면이 홱 돌지 않게(2026-11-29) */
const TRAVEL_MIN_SPEED = 8

export function chaseCamera(prev: CamPose | null, car: { pos: Vec3; quat: Quat; vel: Vec3 }, dt: number): CamPose {
  let h = headingOf(car.quat) ?? (prev ? normXZ(car.pos.x - prev.pos.x, car.pos.z - prev.pos.z) : { x: 0, z: 1 })
  const hv = Math.hypot(car.vel.x, car.vel.z)
  if (hv > TRAVEL_MIN_SPEED) {
    const vx = car.vel.x / hv
    const vz = car.vel.z / hv
    // 앞으로 가고 있을 때만(후진·옆으로 튕김에는 머리를 따른다)
    if (vx * h.x + vz * h.z > 0.5) {
      const f = driftTune.camFollow
      h = normXZ(h.x * (1 - f) + vx * f, h.z * (1 - f) + vz * f)
    }
  }
  const target = { x: car.pos.x - h.x * CAM_BACK, y: car.pos.y + CAM_UP, z: car.pos.z - h.z * CAM_BACK }
  const look = { x: car.pos.x + h.x * CAM_LOOK_AHEAD, y: car.pos.y, z: car.pos.z + h.z * CAM_LOOK_AHEAD }
  const sp = Math.hypot(car.vel.x, car.vel.z)
  const fov = FOV_SLOW + (FOV_FAST - FOV_SLOW) * Math.min(1, sp / FOV_SPEED)
  if (!prev) return { pos: target, look, fov }
  const a = 1 - Math.exp(-dt / CAM_TAU)
  return {
    pos: { x: prev.pos.x + (target.x - prev.pos.x) * a, y: prev.pos.y + (target.y - prev.pos.y) * a, z: prev.pos.z + (target.z - prev.pos.z) * a },
    look,
    fov: prev.fov + (fov - prev.fov) * a,
  }
}

function normXZ(x: number, z: number): { x: number; z: number } {
  const l = Math.hypot(x, z)
  return l < 1e-6 ? { x: 0, z: 1 } : { x: x / l, z: z / l }
}

// ---- 부딪힘 흔들림(2026-12-08): 상대 차와 부딪히면 카메라만 잠깐 흔든다(차·물리는 그대로).
// 흔들림 = 트라우마², 트라우마는 초당 SHAKE_DECAY씩 준다. 매 프레임 난수가 아니라 서로 다른 빠르기의 사인 합이라 부드럽다.
export const SHAKE_DECAY = 2
/** 트라우마 1일 때 카메라 옆·위 흔들림(m)과 기울기(rad) */
export const SHAKE_MAX = { x: 0.16, y: 0.1, roll: 0.03 }
/** 이 속도 변화(m/s)면 트라우마 SHAKE_HARD_TRAUMA(중간 세기). 더 약하면 비례해 작다 */
export const SHAKE_HARD_DV = 8
export const SHAKE_HARD_TRAUMA = 0.5

/** 부딪힌 세기(m/s) → 더할 트라우마(0..SHAKE_HARD_TRAUMA) */
export function bumpTrauma(dv: number): number {
  return Math.max(0, Math.min(1, dv / SHAKE_HARD_DV)) * SHAKE_HARD_TRAUMA
}

/** 트라우마를 dt초만큼 줄인다 */
export function decayTrauma(trauma: number, dt: number): number {
  return Math.max(0, trauma - SHAKE_DECAY * dt)
}

/** 지금 트라우마와 시각(초)의 카메라 흔들림(카메라 기준 옆·위, 기울기). 트라우마 0이면 모두 0 */
export function shakeOffset(trauma: number, time: number): { x: number; y: number; roll: number } {
  if (trauma <= 0) return { x: 0, y: 0, roll: 0 }
  const k = trauma * trauma
  const u = time * 30
  return { x: SHAKE_MAX.x * k * Math.sin(u * 1.7), y: SHAKE_MAX.y * k * Math.sin(u * 2.3 + 1), roll: SHAKE_MAX.roll * k * Math.sin(u * 1.1 + 2) }
}

/**
 * 추격 위치를 기준으로 실제 차의 뒤 범퍼부터 거리를 잰다.
 * 정지·복귀 때도 차가 잘리지 않고, 가속 중 평활 때문에 차가 너무 멀어지지 않게 한다.
 * 세로 화면에서는 좁아진 가로 시야를 보상한다. 다음 프레임의 평활에는 원래 위치를 쓴다.
 */
export function frameCar(
  cam: CamPose, car: { position: Vec3; quaternion: Quat }, rear: number, aspect: number, spinning: boolean,
): CamPose {
  const p = car.position
  const ahead = normXZ(cam.look.x - p.x, cam.look.z - p.z)
  const dx = p.x - cam.pos.x, dz = p.z - cam.pos.z
  // 후진이나 급회전 중 평활 위치가 차를 앞지르면 시선을 뒤집지 않는다.
  const dir = dx * ahead.x + dz * ahead.z < 1 ? ahead : normXZ(dx, dz)
  const forward = headingOf(car.quaternion) ?? ahead
  const sin = Math.abs(dir.x * forward.z - dir.z * forward.x)
  const cos = Math.abs(dir.x * forward.x + dir.z * forward.z)
  const half = 1.06
  const view = 0.91 * Math.tan(cam.fov * Math.PI / 360) * Math.max(aspect, 0.35)
  // 좁은 화면에서도 차체를 감싼 사각형이 보인다. 기절 회전 중에는 최대치로 고정한다.
  const fit = spinning
    ? Math.hypot(rear, half) * Math.hypot(1, 1 / view)
    : (rear * cos + half * sin) + (half * cos + rear * sin) / view
  const lag = Math.min(1, Math.max(0, (Math.hypot(dx, dz) - CAM_BACK) * 0.2))
  // 차 폭은 그대로 보이게 하면서 넓은 화각 탓에 지붕만 길게 보이던 원근 왜곡을 줄인다.
  const d = Math.max(rear + 4.95 + lag * 0.55, fit)
  const center = Math.max(0, Math.min(1, (1.25 - aspect) / 0.45))
  return {
    pos: { x: p.x - dir.x * d, y: cam.pos.y, z: p.z - dir.z * d },
    look: {
      x: cam.look.x + (dir.x - ahead.x) * CAM_LOOK_AHEAD * center,
      y: cam.look.y + 0.62,
      z: cam.look.z + (dir.z - ahead.z) * CAM_LOOK_AHEAD * center,
    },
    fov: cam.fov,
  }
}
