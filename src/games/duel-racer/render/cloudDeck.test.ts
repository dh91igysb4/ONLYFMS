import { expect, test } from 'vitest'
import { cloudPixels } from './cloudDeck.ts'
import { periodicNoise } from './skyNoise.ts'

test('sky and ridge noise wraps seamlessly across both sides of the horizon', () => {
  const noise = periodicNoise(43)
  for (const period of [8, 16, 32, 64, 128, 256]) {
    for (const x of [-1.01, -0.3, 0, 2.12]) {
      expect(noise(x, 10.2, period)).toBeCloseTo(noise(x + period, 10.2, period), 10)
    }
  }
})

test.each(['coast', 'plain', 'neon-street'] as const)('%s clouds fade at both edges of the sky band', theme => {
  const { data, width, rows } = cloudPixels(theme, 0.37)
  let peak = 0, edge = 0
  for (let i = 3; i < data.length; i += 4) {
    peak = Math.max(peak, data[i])
    if (i < 4 * width || i >= 4 * width * (rows - 1)) edge = Math.max(edge, data[i])
  }
  expect(peak).toBeGreaterThan(90)
  expect(edge).toBeLessThan(2)
})
