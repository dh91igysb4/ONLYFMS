import { expect, test } from 'vitest'
import { COURSE_IDS } from '../constants.ts'
import { getCourse } from '../course/index.ts'
import { minimapOf } from './minimap.ts'

test('the whole course fits in the box with a margin, north (+z) up, shape not stretched', () => {
  for (const id of COURSE_IDS) {
    const c = getCourse(id)
    const m = minimapOf(c, 120, 8)
    for (const p of c.centerline) {
      const [x, y] = m.at(p)
      expect(x).toBeGreaterThanOrEqual(8 - 1e-6)
      expect(x).toBeLessThanOrEqual(112 + 1e-6)
      expect(y).toBeGreaterThanOrEqual(8 - 1e-6)
      expect(y).toBeLessThanOrEqual(112 + 1e-6)
    }
    // 같은 배율(가로·세로). 위에서 본 모습: 앞(+z)이 위면 +x(차의 왼쪽)는 화면 왼쪽
    const a = m.at({ x: 0, y: 0, z: 0 })
    const b = m.at({ x: 10, y: 0, z: 10 })
    expect(a[1] - b[1]).toBeGreaterThan(0)
    expect(a[0] - b[0]).toBeCloseTo(a[1] - b[1], 6)
    expect(m.d.startsWith('M')).toBe(true)
  }
})

test('the path is thinned to a few hundred points at most', () => {
  const m = minimapOf(getCourse('neon-1'), 120, 8)
  expect(m.d.split(/[ML]/).length).toBeLessThan(400)
})
