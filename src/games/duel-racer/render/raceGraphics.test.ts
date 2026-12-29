import {
  BufferGeometry, DirectionalLight, Mesh, MeshLambertMaterial, Object3D, PerspectiveCamera,
  Scene, ShaderLib, Vector3, WebGLRenderTarget, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three'
import { expect, test, vi } from 'vitest'
import type { CourseTheme } from '../course/types.ts'
import { createRaceGraphics } from './raceGraphics.ts'
import { THEMES } from './themes.ts'

const surface = () => new Mesh(new BufferGeometry(), new MeshLambertMaterial())

test.each(Object.keys(THEMES) as CourseTheme[])('%s can switch quality in place and release extra render passes', (theme) => {
  const canvas = { width: 0, height: 0 }
  const render = vi.fn(), setRenderTarget = vi.fn()
  const renderer = {
    domElement: canvas, shadowMap: {}, render, setRenderTarget,
    setDrawingBufferSize(w: number, h: number, ratio: number) {
      canvas.width = Math.floor(w * ratio)
      canvas.height = Math.floor(h * ratio)
    },
  } as unknown as WebGLRenderer
  const scene = new Scene(), camera = new PerspectiveCamera(), sun = new DirectionalLight()
  const floor = surface(), pavement = surface(), sky = new Object3D()
  const headlightMist = new MeshLambertMaterial()
  const graphics = createRaceGraphics(theme, 'low', { renderer, scene, camera, sun, floor, pavement, sky, headlightMist })
  const reflective = ['coast', 'neon-street', 'alpine'].includes(theme)
  const shader = { ...ShaderLib.lambert, uniforms: {} } as WebGLProgramParametersWithUniforms
  const material = theme === 'coast' ? floor.material : pavement.material
  material.onBeforeCompile(shader, renderer)
  const drive = () => graphics.render(new Vector3(0, 0, -10), 35)

  graphics.resize(1920, 1080, 2)
  expect(canvas).toEqual({ width: 1280, height: 720 })
  expect(graphics.spray).toBeUndefined()
  expect(headlightMist.visible).toBe(false)
  expect(renderer.shadowMap.enabled).toBe(false)
  drive()
  expect(render).toHaveBeenCalledOnce()
  expect(render).toHaveBeenCalledWith(scene, camera)
  expect(setRenderTarget).not.toHaveBeenCalled()

  graphics.setGraphicsQuality('high')
  expect(canvas).toEqual({ width: 3840, height: 2160 })
  expect(headlightMist.visible).toBe(true)
  expect(sun.castShadow).toBe(!THEMES[theme].stars)
  if (reflective) expect(shader.uniforms.reflectedScene.value).toBeTruthy()
  render.mockClear()
  drive()
  expect(render).toHaveBeenCalledTimes(reflective ? 3 : 2)
  expect(setRenderTarget).toHaveBeenLastCalledWith(null)
  const spray = graphics.spray!
  const release = vi.spyOn(spray, 'dispose')
  graphics.setGraphicsQuality('high')
  expect(graphics.spray).toBe(spray)
  expect(release).not.toHaveBeenCalled()
  sun.shadow.map = new WebGLRenderTarget()
  const freeShadow = vi.spyOn(sun.shadow.map, 'dispose')

  graphics.setGraphicsQuality('low')
  expect(release).toHaveBeenCalledOnce()
  expect(scene.children).not.toContain(spray.root)
  expect(freeShadow).toHaveBeenCalledOnce()
  expect(sun.shadow.map).toBeNull()
  if (reflective) {
    expect(shader.uniforms.mirrorEnabled.value).toBe(false)
    expect(shader.uniforms.reflectedScene.value).toBeNull()
  }
  render.mockClear()
  graphics.resize(390, 844, 3)
  drive()
  expect(render).toHaveBeenCalledOnce()
  expect(render).toHaveBeenCalledWith(scene, camera)
  expect(graphics.height).toBe(844)
  graphics.setGraphicsQuality('high')
  expect(canvas).toEqual({ width: 780, height: 1688 })
  expect(camera.aspect).toBeCloseTo(390 / 844)
  if (reflective) expect(shader.uniforms.mirrorEnabled.value).toBe(true)
  graphics.dispose()
  expect(scene.children).toHaveLength(0)
})
