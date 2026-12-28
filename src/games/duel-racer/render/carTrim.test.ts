import { expect, test } from 'vitest'
import { CAR_IDS, CARS } from '../constants.ts'
import { rearTrim } from './carTrim.ts'

test.each(CAR_IDS)('%s rear details sit behind the cabin and the tips surround both nitro emitters', (id) => {
  const geo = rearTrim(id)
  const pos = geo.getAttribute('position')
  expect(geo.getAttribute('color').count).toBe(pos.count)
  expect(geo.getAttribute('uv').count).toBe(pos.count)
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox!
  expect(min.y).toBeGreaterThan(0.15)
  expect(max.z).toBeLessThan(-1.4)
  expect(max.x).toBeCloseTo(-min.x)
  for (const [x, y, z] of CARS[id].exhaust) {
    const mouth = Array.from({ length: pos.count }, (_, i) => i)
      .filter(i => Math.abs(pos.getZ(i) - z) < 0.001 && Math.sign(pos.getX(i)) === Math.sign(x))
    expect(mouth.length).toBeGreaterThan(0)
    const dx = mouth.map(i => pos.getX(i) - x)
    const dy = mouth.map(i => pos.getY(i) - y)
    expect(Math.min(...dx)).toBeCloseTo(-Math.max(...dx))
    expect(Math.min(...dy)).toBeCloseTo(-Math.max(...dy))
  }
  geo.dispose()
})
