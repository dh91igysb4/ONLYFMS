import { BufferAttribute, BufferGeometry, DataTexture, MeshLambertMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { expect, test, vi } from 'vitest'
import { buildRoad } from '../course/road.ts'
import { flatCourse } from '../course/testCourses.ts'
import { dressRoad } from './asphalt.ts'
import { lampSpots } from './props.ts'
import { createRoadMirror } from './roadMirror.ts'
import { THEMES } from './themes.ts'

test('road coordinates follow the banked left and right vertices, changing width and 3D distance', () => {
  const c = flatCourse(8)
  c.centerline[1].y = 3
  c.bank[1] = 0.15
  c.width = [20, 16, 18]
  const mesh = buildRoad(c)
  const geo = new BufferGeometry()
  const pos = new BufferAttribute(mesh.positions, 3)
  geo.setAttribute('position', pos)
  const mat = new MeshLambertMaterial()
  dressRoad(geo, mat, c, THEMES[c.theme])
  expect(geo.getAttribute('position')).toBe(pos)
  const uv = geo.getAttribute('roadCoord')
  expect(uv.count).toBe(pos.count)
  expect([uv.getX(2), uv.getX(3), uv.getZ(2)]).toEqual([8, -8, 8])
  expect([uv.getY(0), uv.getY(2), uv.getY(3), uv.getY(5)]).toEqual([0, 5, 5, 10])
  expect(geo.getAttribute('roadSide').getY(2)).toBeCloseTo(Math.sin(0.15))
  mat.dispose()
})

test('alternating lamp reflections follow the placed lamps even when spacing rounds to course samples', () => {
  const c = flatCourse(320)
  const geo = new BufferGeometry()
  const mat = new MeshLambertMaterial()
  const lamps = { every: 29, color: '#ffd9a0' }
  dressRoad(geo, mat, c, { ...THEMES[c.theme], lamps })
  const uv = geo.getAttribute('roadCoord')
  lampSpots(c, lamps.every, 1.2).forEach(({ i }, k) => {
    expect(uv.getW(2 * i)).toBe(k)
    expect(uv.getW(2 * i + 1)).toBe(k)
  })
  mat.dispose()
})

test('day and night use different Lambert programs and release mipmapped road grain with the material', () => {
  const keys = new Set<string>()
  for (const theme of [THEMES.coast, THEMES['neon-sky']]) {
    const mat = new MeshLambertMaterial()
    dressRoad(new BufferGeometry(), mat, flatCourse(160), theme)
    keys.add(mat.customProgramCacheKey())
    const shader = { ...ShaderLib.lambert, uniforms: {} } as WebGLProgramParametersWithUniforms
    mat.onBeforeCompile(shader, {} as WebGLRenderer)
    expect(shader.vertexShader).toContain('vRoad = roadCoord')
    expect(shader.fragmentShader).toContain('texture2D(roadGrain')
    expect(shader.fragmentShader.includes('uniform vec3 lampTint')).toBe(theme.stars)
    const tex = shader.uniforms.roadGrain.value as DataTexture
    expect(tex.generateMipmaps).toBe(true)
    const dispose = vi.spyOn(tex, 'dispose')
    mat.dispose()
    expect(dispose).toHaveBeenCalledOnce()
  }
  expect(keys.size).toBe(2)
})

test('snow ruts use road distance, keep the Lambert shadow stage and expose glaze before compositing', () => {
  const course = { ...flatCourse(160), theme: 'alpine' as const }
  const geo = new BufferGeometry()
  const mat = new MeshLambertMaterial()
  dressRoad(geo, mat, course, THEMES.alpine)
  const shader = { ...ShaderLib.lambert, uniforms: {} } as WebGLProgramParametersWithUniforms
  mat.onBeforeCompile(shader, {} as WebGLRenderer)
  const road = geo.getAttribute('roadCoord')
  expect([road.getY(20), road.getY(21)]).toEqual([40, 40])
  expect(mat.customProgramCacheKey()).toBe('packed-snow')
  expect(shader.fragmentShader).toMatch(/normal = roadNormal[\s\S]+#include <lights_fragment_begin>[\s\S]+float glaze[\s\S]+#include <opaque_fragment>/)
  expect(shader.fragmentShader).not.toContain('float dash')
  expect(shader.uniforms.lampPitch).toBeUndefined()
  mat.dispose()
  geo.dispose()
})

test('mirror composes with the Lambert road shader after its surface and lighting terms', () => {
  for (const theme of ['alpine', 'neon-street'] as const) {
    const geo = new BufferGeometry()
    const mat = new MeshLambertMaterial()
    const ice = theme === 'alpine'
    dressRoad(geo, mat, { ...flatCourse(160), theme }, THEMES[theme])
    const mirror = createRoadMirror(mat, ice ? 'ice' : 'wet')
    mirror.resize(16 / 9)
    const shader = { ...ShaderLib.lambert, uniforms: {} } as WebGLProgramParametersWithUniforms
    mat.onBeforeCompile(shader, {} as WebGLRenderer)
    const source = shader.fragmentShader
    expect(source).toMatch(/#include <lights_lambert_pars_fragment>[\s\S]+vec3 roadNormal/)
    expect(source.indexOf(ice ? 'float glaze' : 'float ink')).toBeGreaterThan(0)
    expect(source.indexOf(ice ? 'float glaze' : 'float ink')).toBeLessThan(source.indexOf('texture2D(reflectedScene'))
    expect(source).toMatch(/texture2D\(reflectedScene[\s\S]+#include <opaque_fragment>/)
    expect(shader.vertexShader).toContain('vMirror = mirrorView')
    expect(shader.uniforms.reflectedScene.value.image.width).toBe(584)
    mirror.dispose()
    mat.dispose()
    geo.dispose()
  }
})
