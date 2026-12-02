// 로봇고양이 레일(2026-12-03): 코스 중심선을 따라 굽이 제한 없이 최고 속도로
import { expect, test } from 'vitest'
import { arcLength, getCourse } from '../course/index.ts'
import { tangentAt } from '../course/road.ts'
import { railPose } from './rail.ts'

const c = getCourse('touge')
const arc = arcLength(c)

test('the pose at an arc distance lies on the centerline and faces along it', () => {
  for (const i of [10, 120, 300]) {
    const p = railPose(c, arc[i])
    const q = c.centerline[i]
    expect(Math.hypot(p.pos.x - q.x, p.pos.z - q.z)).toBeLessThan(0.01)
    const t = tangentAt(c, i)
    expect(Math.sin(p.yaw) * t.x + Math.cos(p.yaw) * t.z).toBeGreaterThan(0.95)
  }
})

test('between points it interpolates; past the end it clamps to the last point', () => {
  const mid = railPose(c, (arc[50] + arc[51]) / 2)
  const a = c.centerline[50]
  const b = c.centerline[51]
  expect(mid.pos.x).toBeCloseTo((a.x + b.x) / 2, 3)
  const end = railPose(c, 1e9)
  expect(end.pos).toEqual(c.centerline[c.centerline.length - 1])
})
