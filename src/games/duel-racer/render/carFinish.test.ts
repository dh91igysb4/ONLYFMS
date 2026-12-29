import { readFileSync } from 'node:fs'
import { MeshLambertMaterial, ShaderLib, Texture, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { expect, test } from 'vitest'
import { CAR_IDS, type CarId } from '../constants.ts'
import type { CourseTheme } from '../course/types.ts'
import { dressCar, fadeOpponent, restoreLenses } from './carFinish.ts'
import { THEMES } from './themes.ts'

test('ghost opacity preserves the textured body cutout and restores it when the signal recovers', () => {
  const body = new MeshLambertMaterial({ alphaTest: 0.5 })
  for (const fresh of [false, false, true, false, true]) {
    fadeOpponent(body, fresh)
    expect(body.transparent).toBe(!fresh)
    expect(body.opacity).toBe(fresh ? 1 : 0.35)
    expect(body.alphaTest).toBeCloseTo(0.5 * body.opacity)
  }
  body.dispose()
})

function compile(car: CarId, id: CourseTheme, sky?: Texture) {
  const map = new Texture()
  const mat = new MeshLambertMaterial({ map, transparent: true, opacity: 0.4 })
  dressCar(mat, THEMES[id], id, car, sky)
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

test('taillights use the right atlas on every model, even when two GLBs use the same material name', () => {
  for (const id of CAR_IDS) {
    const glb = readFileSync(`public/racer/cars/${id}.glb`)
    const size = glb.readUInt32LE(12)
    const json = JSON.parse(glb.toString('utf8', 20, 20 + size))
    const png = 28 + size + (json.bufferViews[json.images[0].bufferView].byteOffset ?? 0)
    const width = glb.readUInt32BE(png + 16)
    const height = glb.readUInt32BE(png + 20)
    expect(width).toBe(256)
    const { uniforms } = compile(id, 'neon-sky')
    const { x, y, z, w } = uniforms.lampMain.value
    expect(x >= 0 && x < z && z <= 1 && y >= 0 && y < w && w <= 1, id).toBe(true)
    const source = new Uint8ClampedArray(width * height * 4).fill(90)
    const painted = new Uint8ClampedArray(source.length)
    restoreLenses(id, painted, source)
    expect(painted[(y * height * width + x * width) * 4], id).toBe(90)
    expect(painted[0]).toBe(0)
  }
  expect(compile('rmx', 'coast').uniforms.lampMain.value).not.toEqual(compile('bx300', 'coast').uniforms.lampMain.value)
})

test('the 911 centre reflector and amber indicators keep their colour but do not emit red light', () => {
  const original = new Uint8ClampedArray(256 * 256 * 4).fill(244)
  const painted = new Uint8ClampedArray(original.length)
  restoreLenses('p993', painted, original)
  const { lampMain, lampExtra } = compile('p993', 'neon-sky').uniforms
  for (const [x, y] of [[240, 66], [229, 128]]) {
    expect(painted[4 * (256 * y + x)]).toBe(244)
    for (const { value: r } of [lampMain, lampExtra]) {
      expect(x >= r.x * 256 && x <= r.z * 256 && y >= r.y * 256 && y <= r.w * 256).toBe(false)
    }
  }
})

test('night and sunset change reflected colors without recompiling the shader or replacing opacity and fog', () => {
  const night = compile('bx300', 'neon-sky')
  const sunset = compile('bx300', 'coast')
  expect(night.key).toBe(sunset.key)
  expect(night.fragmentShader).toBe(sunset.fragmentShader)
  expect(night.uniforms.carLeft.value).not.toEqual(sunset.uniforms.carLeft.value)
  expect(night.vertexShader).toContain('vCarYZ = position.yz')
  expect(night.fragmentShader).toMatch(/outgoingLight \+=[\s\S]+#include <opaque_fragment>[\s\S]+#include <fog_fragment>/)
})

test('the winter car samples the shared sky and masks the lights out of its snow cover', () => {
  const sky = new Texture()
  const winter = compile('p993', 'alpine', sky)
  const dry = compile('p993', 'canyon')
  expect(winter.key).not.toBe(dry.key)
  expect(winter.uniforms.carEnvironment.value).toBe(sky)
  expect(winter.uniforms.environmentUV.value).toBe(sky.matrix)
  expect(winter.fragmentShader).toContain('lens + front + band < 0.5')
  expect(dry.fragmentShader).not.toContain('carEnvironment')
  sky.dispose()
})
