import { expect, test } from 'vitest'
import { Vector3 } from 'three'
import { CAR_IDS } from '../constants.ts'
import { wheelGeometry } from './carWheel.ts'

test.each(CAR_IDS)('%s wheel rolls about X with unit radius and half-width', (id) => {
  const wheel = wheelGeometry(id)
  wheel.computeBoundingBox()
  expect(wheel.boundingBox!.min.toArray()).toEqual([-1, -1, -1])
  expect(wheel.boundingBox!.max.toArray()).toEqual([1, 1, 1])
  const position = wheel.getAttribute('position')
  const normal = wheel.getAttribute('normal')
  const color = wheel.getAttribute('color')
  const index = wheel.getIndex()!
  expect(index.count % 3).toBe(0)
  expect(index.count / 3).toBeLessThan(900)
  expect(index.array.every(i => i < position.count)).toBe(true)
  expect(wheel.groups).toHaveLength(0)
  expect(normal.count).toBe(position.count)
  expect(color.count).toBe(position.count)
  expect(color.itemSize).toBe(3)
  expect(color.array.every(c => c >= 0 && c <= 1)).toBe(true)
  const tread = new Set<string>()
  const n = new Vector3()
  let normalError = 0, maxRadius = 0
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i), z = position.getZ(i)
    const radius = Math.hypot(y, z)
    maxRadius = Math.max(maxRadius, radius)
    if (radius > 0.9999) tread.add(`${y},${z}`)
    normalError = Math.max(normalError, Math.abs(n.fromBufferAttribute(normal, i).length() - 1))
  }
  expect(maxRadius).toBeCloseTo(1, 6)
  expect(tread.size).toBeGreaterThanOrEqual(24)
  expect(normalError).toBeLessThan(1e-6)
  wheel.dispose()
})
