import { Group } from 'three'
import { expect, test } from 'vitest'
import { createTireSpray } from './tireSpray.ts'

const dt = 1 / 60

test('a moving snapshot has powder and ice behind both rear wheels, aligned with a turned car', () => {
  const car = new Group()
  car.position.set(45, 0.995, 30)
  car.rotation.y = Math.PI / 2
  const spray = createTireSpray('alpine')
  spray.emit(car, 34, 0, dt, 0)
  spray.update(dt, 600)
  const geometry = spray.root.geometry
  const pos = geometry.getAttribute('position')
  const flakes = geometry.getAttribute('flake')
  let left = 0, right = 0, mist = 0
  const n = geometry.drawRange.count
  for (let i = 0; i < n; i++) {
    if (pos.getX(i) < car.position.x - 1.5) {
      if (pos.getZ(i) > car.position.z) left++
      else right++
    }
    if (flakes.getZ(i) === 1) mist++
    expect(pos.getY(i)).toBeGreaterThanOrEqual(0)
  }
  expect(Math.min(left, right, mist, n - mist)).toBeGreaterThan(0)
  spray.update(1, 600)
  expect(geometry.drawRange.count).toBe(0)
  spray.dispose()
})

test('idle cars emit nothing, six cars share the same buffers, and resets leave no connecting trail', () => {
  const car = new Group()
  const spray = createTireSpray('alpine')
  const geometry = spray.root.geometry
  const pos = geometry.getAttribute('position')
  spray.emit(car, 0, 0, dt, 0)
  spray.update(dt, 600)
  expect(geometry.drawRange.count).toBe(0)
  for (let i = 0; i < 50; i++) {
    car.position.set(0, 0.995, i * 0.85)
    for (let slot = 0; slot < 6; slot++) spray.emit(car, 51, 30, dt, slot)
    spray.update(dt, 600)
  }
  car.position.z = 200
  spray.emit(car, 51, 30, dt, 0)
  spray.update(dt, 600)
  expect(geometry.getAttribute('position')).toBe(pos)
  expect(geometry.drawRange.count).toBeLessThanOrEqual(pos.count)
  let moved = 0
  for (let i = 0; i < geometry.drawRange.count; i++) {
    const z = pos.getZ(i)
    if (z > 190) moved++
    else if (!(z < 60)) throw new Error('discontinuous trail')
  }
  expect(moved).toBeGreaterThan(0)
  spray.dispose()
})

test.each(['coast', 'plain', 'canyon', 'neon-sky', 'neon-street'] as const)(
  '%s keeps dry air clear until the tires slide and throws spray on wet or loose roads',
  theme => {
    const spray = createTireSpray(theme)
    const car = new Group()
    car.position.y = 0.995
    const geo = spray.root.geometry
    spray.emit(car, 34, 0, dt, 0)
    spray.update(dt, 540)
    const dry = theme === 'coast' || theme === 'plain'
    expect(geo.drawRange.count === 0).toBe(dry)
    spray.emit(car, 34, -26, dt, 0)
    spray.update(dt, 540)
    expect(geo.drawRange.count).toBeGreaterThan(0)
    if (dry) {
      for (let i = 0; i < geo.drawRange.count; i++) expect(geo.getAttribute('flake').getZ(i)).toBe(1)
    }
    spray.update(1, 540)
    expect(geo.drawRange.count).toBe(0)
    spray.dispose()
  },
)
