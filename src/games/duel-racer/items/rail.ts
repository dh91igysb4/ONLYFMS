// 로봇고양이 레일(2026-12-03): 고양이 중에는 물리로 운전하지 않고, 코스 중심선을 따라 굽이 제한 없이 최고 속도로 간다.
// 코스를 따라 간 거리로 자리와 머리 방향을 돌려주는 순수 함수.
import { arcLength } from '../course/index.ts'
import type { Course, Vec3 } from '../course/types.ts'

export function railPose(c: Course, d: number): { pos: Vec3; yaw: number } {
  const arc = arcLength(c)
  const n = c.centerline.length
  if (d >= arc[n - 1]) {
    const p = c.centerline[n - 1]
    const q = c.centerline[n - 2]
    return { pos: p, yaw: Math.atan2(p.x - q.x, p.z - q.z) }
  }
  let lo = 1
  let hi = n - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (arc[mid] < d) lo = mid + 1
    else hi = mid
  }
  const a = c.centerline[lo - 1]
  const b = c.centerline[lo]
  const span = arc[lo] - arc[lo - 1]
  const f = span > 0 ? Math.max(0, Math.min(1, (d - arc[lo - 1]) / span)) : 0
  return {
    pos: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f },
    yaw: Math.atan2(b.x - a.x, b.z - a.z),
  }
}
