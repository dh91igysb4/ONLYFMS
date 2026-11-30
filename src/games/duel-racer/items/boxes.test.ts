// 아이템 상자 배치(아이템전 설계 §4.3): 코스만으로 정해지는 줄, 출발·도착·점프대·장애물 근처는 피한다
import { expect, test } from 'vitest'
import { COURSE_IDS } from '../constants.ts'
import { arcLength, getCourse } from '../course/index.ts'
import { BOX_AVOID, BOX_END_SKIP, BOX_PER_ROW, BOX_START_SKIP } from './constants.ts'
import { itemBoxes } from './boxes.ts'

test.each([...COURSE_IDS])('%s: rows spaced along the course, away from start, finish, ramps and barriers', (id) => {
  const c = getCourse(id)
  const arc = arcLength(c)
  const rows = itemBoxes(c)
  expect(rows.length).toBeGreaterThanOrEqual(3)
  expect(itemBoxes(c)).toBe(rows) // 같은 코스는 같은 배열
  for (const r of rows) {
    expect(r.boxes).toHaveLength(BOX_PER_ROW)
    expect(arc[r.index]).toBeGreaterThanOrEqual(BOX_START_SKIP)
    expect(arc[c.finish] - arc[r.index]).toBeGreaterThanOrEqual(BOX_END_SKIP)
    for (const b of r.boxes) {
      for (const o of c.boxes) {
        if (!['ramp', 'shortcut', 'barrier', 'platform'].includes(o.kind)) continue
        const d = Math.hypot(b.x - o.center.x, b.z - o.center.z) - Math.max(o.half.x, o.half.z)
        expect(d).toBeGreaterThanOrEqual(BOX_AVOID - 0.01)
      }
    }
  }
  for (let i = 1; i < rows.length; i++) expect(arc[rows[i].index] - arc[rows[i - 1].index]).toBeGreaterThan(200)
})
