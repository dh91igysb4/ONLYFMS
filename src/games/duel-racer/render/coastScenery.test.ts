import { expect, test, vi } from 'vitest'
import { InstancedMesh, Matrix4, Mesh, Sprite, type Material } from 'three'
import { coast } from '../course/coast.ts'
import { createCoastScenery } from './coastScenery.ts'
import { THEMES } from './themes.ts'

function scenery() {
  const noop = () => {}
  const context = {
    beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop,
    fillRect: noop, createRadialGradient: () => ({ addColorStop: noop }),
  }
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
  canvas.mockReturnValue(context as unknown as CanvasRenderingContext2D)
  try { return createCoastScenery(coast) } finally { canvas.mockRestore() }
}

test('islets, sailboats and pine crowns stay outside the entire winding bridge', () => {
  const scene = scenery()
  expect(scene.root.position.y).toBe(Math.min(...coast.centerline.map(p => p.y)) - THEMES.coast.floor.drop)
  const matrix = new Matrix4()
  let nearest = Infinity
  for (const mesh of scene.root.children) {
    if (!(mesh instanceof InstancedMesh)) continue
    const pos = mesh.geometry.getAttribute('position')
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const e = matrix.elements
      let span = 0
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j), z = pos.getZ(j)
        span = Math.max(span, (x * e[0] + z * e[8]) ** 2 + (x * e[2] + z * e[10]) ** 2)
      }
      const radius = Math.sqrt(span)
      for (let j = 0; j < coast.centerline.length; j++) {
        const p = coast.centerline[j]
        if (Math.abs(p.x - e[12]) > radius + 32 || Math.abs(p.z - e[14]) > radius + 32) continue
        nearest = Math.min(nearest, Math.hypot(p.x - e[12], p.z - e[14]) - radius - coast.width[j] / 2)
      }
    }
  }
  expect(nearest).toBeGreaterThan(4)
  expect(nearest).toBeLessThan(20)
  scene.dispose()
})

test('coast shares models between sectors and releases models, materials and both canvas textures', () => {
  const scene = scenery()
  const meshes = scene.root.children.filter(m => m instanceof Mesh || m instanceof Sprite)
  const geometry = new Set(meshes.filter(m => m instanceof Mesh).map(m => m.geometry))
  const materials = new Set(meshes.map(m => m.material as Material))
  const textures = new Set(meshes.map(m => m.material.map).filter(Boolean))
  const release = vi.fn()
  const batches = meshes.filter(m => m instanceof InstancedMesh)
  expect(batches.length).toBeLessThan(100)
  expect(geometry.size).toBe(7)
  expect(textures.size).toBe(2)
  expect(meshes.filter(m => m instanceof Sprite)).toHaveLength(2)
  const resources = [...batches, ...materials, ...geometry, ...textures]
  for (const resource of resources) resource.addEventListener('dispose', release)
  scene.dispose()
  expect(release).toHaveBeenCalledTimes(resources.length)
  expect(scene.root.children).toHaveLength(0)
})
