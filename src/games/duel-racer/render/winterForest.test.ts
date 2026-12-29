import { expect, test, vi } from 'vitest'
import { InstancedMesh } from 'three'
import { touge } from '../course/touge.ts'
import { createWinterForest, forestSpots } from './winterForest.ts'

test('snowy trees and rocks leave both road and snowbanks clear, including on the inside of hairpins', () => {
  const spots = forestSpots(touge)
  expect(spots.length).toBeGreaterThan(1500)
  expect(spots.length).toBeLessThan(5000)
  expect(spots.filter(p => p.rock).length).toBeGreaterThan(120)
  expect(forestSpots(touge).slice(0, 20)).toEqual(spots.slice(0, 20))
  let nearest = Infinity
  for (const { x, z, radius } of spots) {
    for (let i = 1; i < touge.centerline.length; i++) {
      const a = touge.centerline[i - 1], b = touge.centerline[i]
      if (Math.abs(x - a.x) > 30 || Math.abs(z - a.z) > 30) continue
      const dx = b.x - a.x, dz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
      nearest = Math.min(nearest, Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - touge.width[i] / 2 - radius)
    }
  }
  expect(nearest).toBeGreaterThan(3)
})

test('forest shares textures and geometry across bounded batches and releases them on scene change', () => {
  const noop = () => {}
  const context = {
    beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, save: noop, translate: noop,
    restore: noop, fillRect: noop, createRadialGradient: () => ({ addColorStop: noop }),
  }
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
  canvas.mockReturnValue(context as unknown as CanvasRenderingContext2D)
  try {
    const forest = createWinterForest(touge)
    const batches = forest.root.children as InstancedMesh[]
    expect(batches.length).toBeGreaterThan(0)
    expect(batches.length).toBeLessThan(170)
    const geometries = new Set(batches.map(b => b.geometry))
    expect(geometries.size).toBe(3)
    for (const b of batches) {
      expect(b.boundingSphere!.radius).toBeLessThan(250)
      expect(b.castShadow).toBe(b.receiveShadow)
    }
    const release = vi.fn()
    geometries.forEach(g => g.addEventListener('dispose', release))
    forest.dispose()
    expect(release).toHaveBeenCalledTimes(3)
    expect(forest.root.children).toHaveLength(0)
  } finally {
    canvas.mockRestore()
  }
})
