import { BoxGeometry, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { expect, it } from 'vitest'
import { terrainGeometry } from './campusScene.ts'
import { fitCampusDepth } from './look.ts'

it('항공 시점에서 8 mm 차이를 구별하고 땅으로 내려오면 근평면을 복원한다', () => {
  const scene = new Scene()
  scene.add(new Mesh(new BoxGeometry(300, 40, 250)))
  const grass = new Mesh(new BoxGeometry(4000, 1, 4000))
  grass.position.y = -20
  scene.add(grass)
  const sky = new Sky()
  sky.scale.setScalar(2500)
  scene.add(sky)
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 3000)
  const fit = fitCampusDepth(scene, camera)
  const depth24 = (distance: number) => {
    const { z } = new Vector3(0, 0, -distance).applyMatrix4(camera.projectionMatrix)
    return Math.round((1 + z) * 0.5 * 0xffffff)
  }
  const walkingDepth = depth24(1)
  for (const altitude of [170, 600]) {
    camera.position.y = altitude
    fit()
    const distance = altitude + 150
    expect(depth24(distance) - depth24(distance - 0.008)).toBeGreaterThan(2)
  }
  camera.position.set(400, 10, 0)
  fit()
  expect(depth24(400) - depth24(399.992)).toBeGreaterThan(2)
  camera.aspect = 6
  camera.position.set(0, 22, 0)
  camera.updateProjectionMatrix()
  fit()
  expect(new Vector3(1, 1, -1).applyMatrix4(camera.projectionMatrixInverse).length()).toBeLessThan(2)
  camera.position.y = 1.6
  fit()
  expect(camera.near).toBe(0.1)
  expect(depth24(1)).toBe(walkingDepth)
})

it('운동장 상세 모델이 있어야 내부 격자를 숨기고 둘레와 높이는 유지한다', () => {
  const w = 501, h = 251, step = 2
  const t = { w, h, step, heights: new Float32Array(w * h) }
  const size: [number, number] = [(w - 1) * step, (h - 1) * step]
  const base = terrainGeometry(t, size, 1, false).getIndex()!
  const site = terrainGeometry(t, size, 1, true).getIndex()!
  expect(base.count).toBe((w - 1) * (h - 1) * 6)
  expect(base.count - site.count).toBe((996 - 804) * (496 - 182) / (step * step) * 6)
  const vertex = (x: number, y: number) => (y * w + x) / step
  expect(site.array.includes(vertex(900, 300))).toBe(false)
  for (const [x, y] of [[804, 300], [996, 300], [900, 182], [900, 496]]) {
    expect(site.array.includes(vertex(x, y))).toBe(true)
  }
  expect(t.heights.every(height => height === 0)).toBe(true)
})
