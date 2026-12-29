import {
  Mesh, MeshLambertMaterial, Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import { expect, test, vi } from 'vitest'
import { createRoadMirror } from './roadMirror.ts'

const surfaces = ['sea', 'ice', 'wet'] as const

function setup(surface: typeof surfaces[number]) {
  const scene = new Scene()
  const sky = new Object3D()
  const floor = new Mesh(undefined, new MeshLambertMaterial())
  const road = new Mesh(undefined, new MeshLambertMaterial())
  floor.position.y = -6.5
  scene.add(sky, floor, road)
  const camera = new PerspectiveCamera(68, 16 / 9, 0.12, 840)
  camera.position.set(19, 4, -12)
  camera.rotation.set(-0.17, 0.36, 0.09, 'YXZ')
  camera.updateMatrixWorld()
  sky.position.copy(camera.position)
  const material = surface === 'sea' ? floor.material : road.material
  const mirror = createRoadMirror(material, surface)
  const setRenderTarget = vi.fn<(target: WebGLRenderTarget | null) => void>()
  const render = vi.fn<(scene: Scene, camera: PerspectiveCamera) => void>()
  const renderer = { setRenderTarget, render } as unknown as WebGLRenderer
  function draw() { mirror.render(renderer, scene, camera, sky, floor, road) }
  function dispose() {
    mirror.dispose()
    for (const mesh of [floor, road]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return { camera, scene, sky, floor, road, mirror, setRenderTarget, render, draw, dispose }
}

test.each(surfaces)('%s reflects the pitched, banked camera across its own surface and hides only the reflecting geometry', surface => {
  const { camera, scene, sky, floor, road, render, setRenderTarget, draw, dispose } = setup(surface)
  const original = camera.clone()
  const planeY = surface === 'sea' ? floor.position.y : 0
  render.mockImplementation((world, reflected) => {
    expect(world).toBe(scene)
    expect(setRenderTarget).toHaveBeenLastCalledWith(expect.any(WebGLRenderTarget))
    expect(reflected).not.toBe(camera)
    expect(reflected.position.toArray()).toEqual([19, 2 * planeY - 4, -12])
    expect(sky.position).toEqual(reflected.position)
    expect(floor.visible).toBe(false)
    expect(road.visible).toBe(surface === 'sea')
    // 반사면 위의 점은 화면의 가로 위치를 유지하고 세로 위치만 뒤집힌다.
    const point = new Vector3(25, planeY, -49)
    const a = point.clone().project(original), b = point.project(reflected)
    expect(b.x).toBeCloseTo(a.x, 7)
    expect(b.y).toBeCloseTo(-a.y, 7)
    expect(b.z).toBeCloseTo(a.z, 7)
  })
  draw()
  expect(render).toHaveBeenCalledOnce()
  expect(setRenderTarget).toHaveBeenLastCalledWith(null)
  expect(camera.position).toEqual(original.position)
  expect(camera.quaternion.toArray()).toEqual(original.quaternion.toArray())
  expect(sky.position).toEqual(original.position)
  expect(floor.visible && road.visible).toBe(true)
  dispose()
})

test.each(surfaces)('%s restores the sky, target and prior visibility when the reflection pass throws', surface => {
  const { camera, sky, floor, road, render, setRenderTarget, draw, dispose } = setup(surface)
  const error = new Error('reflection failed')
  floor.visible = surface === 'sea'
  road.visible = surface === 'ice'
  const prior = [floor.visible, road.visible]
  render.mockImplementationOnce(() => { throw error })
  expect(draw).toThrow(error)
  expect(setRenderTarget).toHaveBeenLastCalledWith(null)
  expect(sky.position).toEqual(camera.position)
  expect([floor.visible, road.visible]).toEqual(prior)
  dispose()
})

test('a stationary reflection can skip one frame but a camera jump, zoom or resize refreshes the texture', () => {
  const { camera, mirror, render, setRenderTarget, draw, dispose } = setup('sea')
  draw()
  draw()
  expect(render).toHaveBeenCalledTimes(1)
  draw()
  camera.position.x += 4
  draw()
  expect(render).toHaveBeenCalledTimes(3)
  draw()
  camera.fov += 5
  camera.updateProjectionMatrix()
  draw()
  expect(render).toHaveBeenCalledTimes(5)
  draw()
  mirror.resize(0.5)
  draw()
  expect(render).toHaveBeenCalledTimes(7)
  const target = setRenderTarget.mock.calls[0][0]!
  expect([target.width, target.height]).toEqual([192, 384])
  const released = vi.fn()
  target.addEventListener('dispose', released)
  dispose()
  expect(released).toHaveBeenCalledOnce()
})
