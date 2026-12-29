import {
  type BufferGeometry, DataTexture, type Mesh, type MeshLambertMaterial, RepeatWrapping, ShaderLib,
  type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three'
import { expect, test, vi } from 'vitest'
import { canyon } from '../course/canyon.ts'
import { createCanyonScenery } from './canyonScenery.ts'

type Chunk = Mesh<BufferGeometry, MeshLambertMaterial>

test('the sandstone follows both collision faces at car height and scenery leaves every bend clear', () => {
  const scenery = createCanyonScenery(canyon)
  const chunks = scenery.root.children as Chunk[]
  const points = canyon.centerline
  const bins = new Map<number, number[]>()
  for (let i = 0; i < points.length - 1; i++) {
    const k = Math.floor(points[i].x / 32)
    for (const j of [k - 1, k, k + 1]) {
      if (!bins.has(j)) bins.set(j, [])
      bins.get(j)!.push(i)
    }
  }
  let narrowest = Infinity, highest = 0, faces = 0, error = 0
  const rocks = canyon.boxes.filter(b => b.kind === 'rock')
  for (const mesh of chunks) {
    const p = mesh.geometry.getAttribute('position')
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j), z = p.getZ(j), y = p.getY(j)
      highest = Math.max(highest, y)
      for (const k of bins.get(Math.floor(x / 32)) ?? []) {
        const a = points[k], b = points[k + 1]
        if (Math.abs(a.z - z) > 32) continue
        const dx = b.x - a.x, dz = b.z - a.z
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
        const d = Math.sqrt((x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2)
        narrowest = Math.min(narrowest, d - canyon.width[k] / 2)
      }
      if (mesh.name !== 'canyon' || y < 1 || y > 2) continue
      let distance = Infinity
      for (const b of rocks) {
        const dx = x - b.center.x, dz = z - b.center.z
        if (Math.abs(dx) > 15 || Math.abs(dz) > 15) continue
        const cos = Math.cos(b.rot.yaw), sin = Math.sin(b.rot.yaw)
        const u = Math.abs(dx * cos - dz * sin) - b.half.x
        const v = Math.abs(dx * sin + dz * cos) - b.half.z
        // 급한 굽이에서는 충돌 상자의 끝을 1m씩 줄인다. 해당 틈은 옆 상자의 면을 연장해 비교한다.
        if (v <= 1) distance = Math.min(distance, Math.abs(u))
      }
      error = Math.max(error, distance)
      faces++
    }
  }
  expect(narrowest).toBeGreaterThan(0)
  expect(highest).toBeGreaterThan(100)
  expect(faces).toBeGreaterThan(2 * points.length)
  expect(error).toBeLessThan(.35)
  scenery.dispose()
})

test('chunks share one mipmapped rock material, keep direct shadows and release all geometry', () => {
  const scenery = createCanyonScenery(canyon)
  const chunks = scenery.root.children as Chunk[]
  const walls = chunks.filter(c => c.name === 'canyon')
  expect(walls.length).toBeGreaterThan(1)
  expect(chunks.length).toBeLessThan(100)
  expect(new Set(chunks.map(c => c.material)).size).toBe(2)
  expect(walls.every(c => c.castShadow && c.receiveShadow)).toBe(true)
  const stone = walls[0].material
  const map = stone.map!
  expect(map).toBeInstanceOf(DataTexture)
  expect(map.wrapS).toBe(RepeatWrapping)
  expect(map.generateMipmaps).toBe(true)
  const shader = { ...ShaderLib.lambert } as WebGLProgramParametersWithUniforms
  stone.onBeforeCompile(shader, {} as WebGLRenderer)
  expect(shader.fragmentShader).toMatch(/texture2D\(map[\s\S]+dFdx\(relief\)[\s\S]+#include <lights_fragment_begin>/)
  const released = vi.fn()
  const resources = new Set([...chunks.map(c => c.geometry), ...chunks.map(c => c.material), map])
  for (const resource of resources) resource.addEventListener('dispose', released)
  scenery.dispose()
  expect(released).toHaveBeenCalledTimes(resources.size)
  expect(scenery.root.children).toHaveLength(0)
})
