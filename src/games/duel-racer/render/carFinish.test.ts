import { readFileSync } from 'node:fs'
import { MeshLambertMaterial, ShaderLib, Texture, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { expect, test } from 'vitest'
import { CAR_IDS } from '../constants.ts'
import type { CourseTheme } from '../course/types.ts'
import { dressCar } from './carFinish.ts'
import { THEMES } from './themes.ts'

function compile(name: string, id: CourseTheme) {
  const map = new Texture()
  const mat = new MeshLambertMaterial({ map, name, transparent: true, opacity: 0.4 })
  dressCar(mat, THEMES[id], id)
  const shader = { ...ShaderLib.lambert, uniforms: { ...ShaderLib.lambert.uniforms } } as WebGLProgramParametersWithUniforms
  mat.onBeforeCompile(shader, {} as WebGLRenderer)
  expect(mat.map).toBe(map)
  expect(mat.opacity).toBe(0.4)
  expect(mat.transparent).toBe(true)
  const key = mat.customProgramCacheKey()
  mat.dispose()
  map.dispose()
  return { ...shader, key }
}

test('all seven GLB body materials have a taillight region, unknown textures have none', () => {
  for (const id of CAR_IDS) {
    const glb = readFileSync(`public/racer/cars/${id}.glb`)
    const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
    const { uniforms } = compile(json.materials[0].name, 'neon-sky')
    const { x, y, z, w } = uniforms.lampMain.value
    expect(x >= 0 && x < z && z <= 1 && y >= 0 && y < w && w <= 1, id).toBe(true)
  }
  expect(compile('unknown', 'coast').uniforms.lampMain.value.z).toBeLessThan(0)
})

test('night and sunset change reflected colors without recompiling the shader or replacing opacity and fog', () => {
  const night = compile('GT1', 'neon-sky')
  const sunset = compile('GT1', 'coast')
  expect(night.key).toBe(sunset.key)
  expect(night.fragmentShader).toBe(sunset.fragmentShader)
  expect(night.uniforms.carLeft.value).not.toEqual(sunset.uniforms.carLeft.value)
  expect(night.vertexShader).toContain('vCarYZ = position.yz')
  expect(night.fragmentShader).toMatch(/outgoingLight \+=[\s\S]+#include <opaque_fragment>[\s\S]+#include <fog_fragment>/)
})
