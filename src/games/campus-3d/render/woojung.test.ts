import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Mesh, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { expect, it, vi } from 'vitest'
import * as campusGLB from './campusGLB.ts'
import type { Scene } from './data.ts'
import { loadWoojung } from './woojung.ts'

it('우정1관 모델은 외부 파일 없이 열리며 마당부터 현관까지 부채꼴 계단 12단이 이어진다', async () => {
  const root = 'public/campus3d/'
  const { buildings, voxM: m } = JSON.parse(readFileSync(root + 'scene.json', 'utf8')) as Scene
  const b = buildings.find(o => o.id === 'dorm1')!
  const bytes = gunzipSync(readFileSync(root + 'dorm1.glb.gz'))
  expect(bytes.readUInt32LE(8)).toBe(bytes.length)
  const manifest = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  expect(manifest.images.length).toBeGreaterThanOrEqual(6)
  for (const img of manifest.images) {
    expect(img.uri).toBeUndefined()
    expect(manifest.bufferViews[img.bufferView].byteLength).toBeGreaterThan(1024)
  }
  // Exercise the real glTF geometry, skipping browser-only image decoding in Node.
  const parser = new GLTFLoader().register(() => ({
    name: 'test-textures', loadTexture: async () => new Texture(),
  }))
  const gltf = await parser.parseAsync(new Uint8Array(bytes).buffer, '')
  const fetch = vi.spyOn(campusGLB, 'loadCampusGLB').mockResolvedValue(gltf)
  try {
    const textures = new Set<Texture>()
    const model = await loadWoojung(root, b, m, textures)
    expect(fetch).toHaveBeenCalledWith(root + 'dorm1.glb')
    expect(textures.size).toBe(manifest.images.length)
    expect(model.position.toArray()).toEqual([b.x * m, b.z * m, b.y * m])
    model.updateMatrixWorld(true)
    const mesh = model.children.find(o => o instanceof Mesh && o.name.startsWith('Granite') && o.material.name === 'stone')!
    for (const angle of [105, 135, 162]) {
      for (let step = 0; step <= 12; ++step) {
        const r = 15 + (step - .5) * 19 / 12
        const x = (b.x + 38 + r * Math.cos(angle * Math.PI / 180)) * m
        const z = (b.y + 81 + r * Math.sin(angle * Math.PI / 180)) * m
        const ray = new Raycaster(new Vector3(x, 8, z), new Vector3(0, -1, 0))
        const top = ray.intersectObject(mesh)[0]?.point.y
        // The landing has a 17.5 mm stone finish above the level terrain.
        expect(top).toBeCloseTo((21 - step * 11 / 12 + (step ? .05 : .08)) * m, 3)
      }
    }
  } finally {
    vi.restoreAllMocks()
  }
})
