import { expect, test } from 'vitest'
import { createRaceLens, shutter } from './raceLens.ts'

test('peripheral blur stays off at low speed, builds gradually and caps at boost speed', () => {
  expect(shutter(0)).toBe(0)
  expect(shutter(14)).toBe(0)
  for (let v = 15; v <= 62; v++) {
    expect(shutter(v)).toBeGreaterThan(shutter(v - 1))
    expect(shutter(-v)).toBe(shutter(v))
  }
  expect(shutter(120)).toBe(shutter(62))
  expect(shutter(120)).toBeLessThan(0.06)
})

test('particles use the height of the scaled offscreen image on high DPI screens', () => {
  const lens = createRaceLens('alpine')
  lens.resize(390, 844)
  expect(lens.height).toBe(844)
  lens.resize(3840, 2160)
  expect(lens.height).toBe(Math.round(Math.sqrt(2400000 * 9 / 16)))
  lens.resize(0, 0)
  expect(lens.height).toBe(1)
  lens.dispose()
})
