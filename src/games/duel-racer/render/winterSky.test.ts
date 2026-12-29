import { DataTexture, Mesh, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace, SphereGeometry } from 'three'
import { expect, test, vi } from 'vitest'
import { createWinterSky } from './winterSky.ts'

test('winter panorama wraps around the camera, meets the ground fog and releases its resources', () => {
  const sky = createWinterSky(470)
  const mesh = sky.root.children[0] as Mesh<SphereGeometry, MeshBasicMaterial>
  const map = mesh.material.map as DataTexture
  expect(mesh.geometry.parameters.radius).toBeLessThan(470)
  expect(mesh.material.depthWrite).toBe(false)
  expect(map.colorSpace).toBe(SRGBColorSpace)
  expect(map.wrapS).toBe(RepeatWrapping)
  const { data, width, height } = map.image
  if (!data) throw new Error('missing sky texture')
  const horizon = Math.round((map.offset.y + 0.5 * map.repeat.y) * height)
  let seam = 0
  for (let y = 0; y < height; y++) {
    const left = y * width * 4
    for (let k = 0; k < 3; k++) seam += Math.abs(data[left + k] - data[left + (width - 1) * 4 + k])
  }
  expect(seam / (3 * height)).toBeLessThan(10)
  expect(Array.from(data.slice(horizon * width * 4, horizon * width * 4 + 3))).toEqual([192, 199, 214])
  const release = vi.fn()
  for (const resource of [mesh.geometry, mesh.material, map]) resource.addEventListener('dispose', release)
  sky.dispose()
  expect(release).toHaveBeenCalledTimes(3)
})
