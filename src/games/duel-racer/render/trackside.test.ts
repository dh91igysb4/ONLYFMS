import { expect, test } from 'vitest'
import { getCourse } from '../course/index.ts'
import { sideAt } from '../course/road.ts'
import { bridgeDeck, turnMarkers } from './trackside.ts'

test('turn markers point into the first right and left turns and sit beyond the outside edge', () => {
  const course = getCourse('touge')
  const signs = turnMarkers(course)
  expect(signs[0].turn).toBe(-1)
  expect(signs.some(s => s.turn === 1)).toBe(true)
  for (const sign of signs) {
    const p = course.centerline[sign.i]
    const side = sideAt(course, sign.i)
    const d = (sign.x - p.x) * side.x + (sign.z - p.z) * side.z
    expect(-d * sign.turn).toBeGreaterThan(course.width[sign.i] / 2)
  }
  expect(turnMarkers(getCourse('flat'))).toHaveLength(0)
  expect(turnMarkers({ ...course, openWalls: [[0, course.centerline.length]] })).toHaveLength(0)
})

test.each(['neon-1', 'coast'])('%s bridge starts at both edges and leaves the driving surface clear', (id) => {
  const c = getCourse(id)
  const deck = bridgeDeck(c)
  const pos = deck.getAttribute('position')
  expect(pos.count).toBe(6 * c.centerline.length)
  expect(deck.index?.count).toBe(30 * (c.centerline.length - 1))
  for (let i = 0; i < c.centerline.length; i += 29) {
    const k = i * 6
    expect(pos.getY(k)).toBeCloseTo(c.centerline[i].y, 4)
    expect(pos.getY(k + 2)).toBeLessThan(pos.getY(k) - 0.6)
    expect(Math.hypot(pos.getX(k) - pos.getX(k + 3), pos.getZ(k) - pos.getZ(k + 3))).toBeCloseTo(c.width[i], 3)
  }
  deck.dispose()
})
