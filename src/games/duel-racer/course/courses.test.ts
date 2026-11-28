// 모든 운영 코스가 지켜야 할 형식(neon-1 전용 시험은 course.test.ts)
import { expect, test } from 'vitest'
import { COURSE_IDS, COURSE_NAMES, ROAD_MIN_WIDTH, TOP_SPEED } from '../constants.ts'
import { arcLength, getCourse } from './index.ts'
import { buildRoad } from './road.ts'

test('there are four courses with Korean names and distinct themes', () => {
  expect(COURSE_IDS).toEqual(['neon-1', 'neon-street', 'coast', 'canyon'])
  for (const id of COURSE_IDS) expect(COURSE_NAMES[id]).toMatch(/[가-힣]/)
  expect(new Set(COURSE_IDS.map((id) => getCourse(id).theme)).size).toBe(4)
})

for (const id of COURSE_IDS) {
  const c = getCourse(id)

  test(`${id}: id, widths, spacing`, () => {
    expect(c.id).toBe(id)
    expect(c.width.length).toBe(c.centerline.length)
    for (const w of c.width) expect(w).toBeGreaterThanOrEqual(ROAD_MIN_WIDTH)
    const s = arcLength(c)
    for (let i = 1; i < s.length; i++) {
      expect(s[i] - s[i - 1]).toBeGreaterThanOrEqual(2)
      expect(s[i] - s[i - 1]).toBeLessThanOrEqual(6)
    }
  })

  test(`${id}: race length is 55–95 s at 85% of top speed`, () => {
    const t = arcLength(c).at(-1)! / (TOP_SPEED * 0.85)
    expect(t).toBeGreaterThanOrEqual(55)
    expect(t).toBeLessThanOrEqual(95)
  })

  test(`${id}: checkpoints every ≤400 m and before the finish`, () => {
    const s = arcLength(c)
    expect(c.checkpoints[0]).toBe(0)
    for (let i = 1; i < c.checkpoints.length; i++) expect(s[c.checkpoints[i]] - s[c.checkpoints[i - 1]]).toBeLessThanOrEqual(400)
    expect(s[c.finish] - s[c.checkpoints.at(-1)!]).toBeLessThanOrEqual(400)
  })

  test(`${id}: road is finite and faces up`, () => {
    const r = buildRoad(c)
    for (const v of r.positions) expect(Number.isFinite(v)).toBe(true)
    const p = (k: number) => [r.positions[k * 3], r.positions[k * 3 + 1], r.positions[k * 3 + 2]]
    for (let t = 0; t < r.indices.length; t += 6 * 25) {
      const [a, b, d] = [p(r.indices[t]), p(r.indices[t + 1]), p(r.indices[t + 2])]
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
      expect(u[2] * v[0] - u[0] * v[2]).toBeGreaterThan(0)
    }
  })

  test(`${id}: side buildings/rocks never cut into the road`, () => {
    for (const b of c.boxes) {
      if (b.kind !== 'building' && b.kind !== 'rock') continue
      const cy = Math.cos(b.rot.yaw)
      const sy = Math.sin(b.rot.yaw)
      for (let i = 0; i < c.centerline.length; i++) {
        const p = c.centerline[i]
        if (Math.abs(p.x - b.center.x) > 80 || Math.abs(p.z - b.center.z) > 80) continue
        // 상자 로컬(yaw만): x' = 옆, z' = 앞
        const dx = p.x - b.center.x
        const dz = p.z - b.center.z
        const lx = dx * cy - dz * sy
        const lz = dx * sy + dz * cy
        const ox = Math.max(0, Math.abs(lx) - b.half.x)
        const oz = Math.max(0, Math.abs(lz) - b.half.z)
        expect(Math.hypot(ox, oz), `${id} box near point ${i}`).toBeGreaterThanOrEqual(c.width[i] / 2 + 0.3)
      }
    }
  })
}

test('street and canyon have side boxes as walls and a ground; neon-1 and coast keep low walls', () => {
  for (const id of ['neon-street', 'canyon'] as const) {
    const c = getCourse(id)
    expect(c.walls).toBe(false)
    expect(c.boxes.filter((b) => b.kind === 'building' || b.kind === 'rock').length).toBeGreaterThan(100)
    expect(c.boxes.some((b) => b.kind === 'ground')).toBe(true)
  }
  expect(getCourse('neon-1').walls).not.toBe(false)
  expect(getCourse('coast').walls).not.toBe(false)
  expect(getCourse('canyon').boxes.filter((b) => b.kind === 'ramp').length).toBeGreaterThanOrEqual(4)
})
