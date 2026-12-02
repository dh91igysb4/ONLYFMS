// 슬립스트림(2026-12-03, 아이템전): 앞차 바로 뒤(SLIP_NEAR..SLIP_FAR m, 옆으로 SLIP_SIDE m 안)를 따라가면
// SLIP_FILL_SEC에 걸쳐 게이지가 차고, 가득 차면 부스트(SLIP_BOOST_SEC)와 앞으로 SLIP_KICK. 벗어나면 두 배 빠르게 빠진다.
// 스피드전은 추격 부스트(catchup.ts)를 쓰고 이건 쓰지 않는다.
import type { Vec3 } from '../course/types.ts'

export const SLIP_NEAR = 4
export const SLIP_FAR = 30
export const SLIP_SIDE = 2.5
export const SLIP_MIN_SPEED = 15
export const SLIP_FILL_SEC = 1.2
export const SLIP_BOOST_SEC = 1.5
export const SLIP_KICK = 4

export function inWake(me: { pos: Vec3; yaw: number; speed: number }, others: Vec3[]): boolean {
  if (me.speed < SLIP_MIN_SPEED) return false
  const fx = Math.sin(me.yaw)
  const fz = Math.cos(me.yaw)
  return others.some((p) => {
    const dx = p.x - me.pos.x
    const dz = p.z - me.pos.z
    const ahead = dx * fx + dz * fz
    const side = Math.abs(dx * fz - dz * fx)
    return ahead >= SLIP_NEAR && ahead <= SLIP_FAR && side <= SLIP_SIDE && Math.abs(p.y - me.pos.y) < 3
  })
}

export function stepSlip(charge: number, wake: boolean, dt: number): { charge: number; fire: boolean } {
  const next = wake ? charge + dt / SLIP_FILL_SEC : Math.max(0, charge - (2 * dt) / SLIP_FILL_SEC)
  return next >= 1 ? { charge: 0, fire: true } : { charge: next, fire: false }
}
