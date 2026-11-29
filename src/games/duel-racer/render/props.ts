// 도로 소품 배치(가로등·간판)와 타이어 자국 판정. 순수 함수(그리기는 scene.ts).
import { sideAt, tangentAt } from '../course/road.ts'
import type { Course, Vec3 } from '../course/types.ts'

export type Lamp = { pos: Vec3; arm: Vec3; yaw: number }

/** 도로 가장자리 바로 밖(offset m)에 every m마다 번갈아 선 가로등. arm은 등이 기우는 방향(도로 안쪽, 단위) */
export function lampSpots(c: Course, every: number, offset: number): Lamp[] {
  const out: Lamp[] = []
  let acc = every / 2
  let side = 1
  for (let i = 1; i < c.centerline.length; i++) {
    const a = c.centerline[i - 1]
    const b = c.centerline[i]
    acc += Math.hypot(b.x - a.x, b.z - a.z)
    if (acc < every) continue
    acc = 0
    const s = sideAt(c, i)
    const t = tangentAt(c, i)
    const d = c.width[i] / 2 + offset
    out.push({
      pos: { x: b.x + s.x * d * side, y: b.y, z: b.z + s.z * d * side },
      arm: { x: -s.x * side, y: 0, z: -s.z * side },
      yaw: Math.atan2(t.x, t.z),
    })
    side = -side
  }
  return out
}

export type Sign = { pos: Vec3; yaw: number; size: { w: number; h: number }; color: number }

/** 시가지 건물 앞면(도로 쪽)에 붙는 네온 간판: every번째 건물마다 하나 */
export function signSpots(c: Course, every: number): Sign[] {
  const out: Sign[] = []
  let k = 0
  for (const b of c.boxes) {
    if (b.kind !== 'building') continue
    if (k++ % every !== 0) continue
    // 건물 로컬 x(옆)의 어느 쪽이 도로인지: 가장 가까운 중심선 점 쪽
    let best = c.centerline[0]
    let bd = Infinity
    for (let i = 0; i < c.centerline.length; i += 3) {
      const p = c.centerline[i]
      const d = (p.x - b.center.x) ** 2 + (p.z - b.center.z) ** 2
      if (d < bd) { bd = d; best = p }
    }
    const cy = Math.cos(b.rot.yaw)
    const sy = Math.sin(b.rot.yaw)
    // 로컬 +x 축(월드): (cos yaw, 0, -sin yaw)
    const ax = cy
    const az = -sy
    const toward = Math.sign((best.x - b.center.x) * ax + (best.z - b.center.z) * az) || 1
    const face = b.half.x + 0.15
    const h = Math.min(6, b.half.y * 0.3 + 2)
    out.push({
      pos: { x: b.center.x + ax * face * toward, y: b.center.y - b.half.y + 6 + h / 2, z: b.center.z + az * face * toward },
      yaw: b.rot.yaw + (toward > 0 ? Math.PI / 2 : -Math.PI / 2),
      size: { w: Math.min(b.half.z * 1.4, 9), h },
      color: k,
    })
  }
  return out
}

/** 타이어 자국: 땅에 붙어 미끄러지거나(옆 미끄럼) 세게 감속할 때. 느릴 때는 남기지 않는다 */
export function shouldSkid(s: { grounded: boolean; slipDeg: number; speed: number; decel: number }): boolean {
  if (!s.grounded || Math.abs(s.speed) < 8) return false
  return s.slipDeg > 12 || s.decel > 15
}
