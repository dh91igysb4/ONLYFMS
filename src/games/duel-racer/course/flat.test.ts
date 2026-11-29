import { expect, test } from 'vitest'
import { COURSE_IDS, COURSE_NAMES, PRACTICE_COURSE_IDS } from '../constants.ts'
import { manifest } from '../manifest.ts'
import { arcLength, getCourse } from './index.ts'

test('평지 is an empty flat open area: one wide straight, nothing on it, no walls', () => {
  const c = getCourse('flat')
  expect(c.boxes).toEqual([])
  expect(c.walls).toBe(false)
  for (const w of c.width) expect(w).toBeGreaterThanOrEqual(300)
  for (const p of c.centerline) expect(p.y).toBe(0)
  expect(arcLength(c).at(-1)).toBeGreaterThanOrEqual(2500)
  expect(COURSE_NAMES.flat).toMatch(/평지/)
})

test('평지 is practice only: not a match map (no logic change)', () => {
  expect(PRACTICE_COURSE_IDS).toContain('flat')
  expect(COURSE_IDS as readonly string[]).not.toContain('flat')
  const opt = manifest.options.find((o) => o.key === 'course')!
  expect(opt.choices.map((x) => x.value)).not.toContain('flat')
})
