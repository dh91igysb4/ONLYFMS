// 차 색 바꾸기(2026-11-30): 텍스처에서 차체 색(가장 많은 진한 색)만 골라 색상을 바꾼다. 바퀴·유리(무채색)는 그대로
import { expect, test } from 'vitest'
import { PAINTS, bodyHue, repaint } from './paint.ts'

/** 픽셀 RGBA 배열: 차체 빨강 60%, 회색 바퀴 30%, 노란 등 10% */
function texture(): Uint8ClampedArray {
  const px: number[] = []
  for (let i = 0; i < 60; i++) px.push(200, 30, 30, 255)
  for (let i = 0; i < 30; i++) px.push(60, 60, 60, 255)
  for (let i = 0; i < 10; i++) px.push(240, 220, 40, 255)
  return new Uint8ClampedArray(px)
}
const at = (d: Uint8ClampedArray, i: number) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]

test('presets: 기본 first, Korean labels, unique ids', () => {
  expect(PAINTS[0].id).toBe('stock')
  expect(new Set(PAINTS.map((p) => p.id)).size).toBe(PAINTS.length)
  for (const p of PAINTS) expect(p.label).toMatch(/[가-힣]/)
})

test('stock changes nothing', () => {
  const d = texture()
  const before = Array.from(d)
  repaint(d, 'stock')
  expect(Array.from(d)).toEqual(before)
})

test('blue repaints the body only: body turns blue, grey tyres and yellow lights stay', () => {
  const d = texture()
  repaint(d, 'blue')
  const [r, g, b] = at(d, 0)
  expect(b).toBeGreaterThan(r + 60)
  expect(b).toBeGreaterThan(g)
  expect(at(d, 70)).toEqual([60, 60, 60])
  expect(at(d, 95)).toEqual([240, 220, 40])
})

test('black and white keep the shading but drop the colour', () => {
  const k = texture()
  repaint(k, 'black')
  const [r, g, b] = at(k, 0)
  expect(Math.max(r, g, b)).toBeLessThan(90)
  const w = texture()
  repaint(w, 'white')
  expect(Math.min(...at(w, 0))).toBeGreaterThan(160)
})

test('P993 and BX300 keep the shading from the dark bumper to the body highlights', () => {
  // 실제 GLB의 전체 텍스처에서 감지한 색상 범위와 어두운 범퍼부터 차체 상단까지의 색이다.
  const shades = [
    { body: { lo: 130, hi: 170 }, colors: [0x0a1610, 0x0d1c16, 0x0f2218, 0x112a1d, 0x173a29, 0x1b452c, 0x214d31] },
    { body: { lo: 120, hi: 160 }, colors: [0x002108, 0x003918, 0x004221, 0x005229, 0x005a29, 0x006329, 0x006b29] },
  ]
  for (const { body, colors } of shades) {
    for (const paint of ['blue', 'black', 'white'] as const) {
      const d = new Uint8ClampedArray(colors.flatMap(c => [c >> 16, (c >> 8) & 255, c & 255, 255]))
      repaint(d, paint, body)
      const pixels = colors.map((_, i) => at(d, i))
      for (const [r, g, b] of pixels) {
        if (paint === 'blue') expect(b).toBeGreaterThan(g + 25)
        else expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(12)
      }
      const levels = pixels.map(([r, g, b]) => r + g + b)
      for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThan(levels[i - 1])
    }
  }
})

test('low saturation glass, black trim and transparent pixels stay intact even in a broad body hue range', () => {
  const d = new Uint8ClampedArray([
    0, 0, 0, 255, 7, 9, 5, 255, 10, 16, 18, 255, 14, 24, 25, 255,
    22, 32, 33, 255, 25, 28, 30, 255, 27, 69, 44, 0,
  ])
  const before = d.slice()
  repaint(d, 'white', { lo: 110, hi: 240 })
  expect(d).toEqual(before)
})

test('silver and greyish bodies (rmx·m5·aristocrat) are repainted too; dark glass and tyres stay', () => {
  const px: number[] = []
  for (let i = 0; i < 60; i++) px.push(190, 190, 195, 255) // 은색 차체
  for (let i = 0; i < 25; i++) px.push(25, 28, 30, 255) // 유리·타이어
  for (let i = 0; i < 15; i++) px.push(200, 30, 30, 255) // 미등(작다)
  const d = new Uint8ClampedArray(px)
  repaint(d, 'blue')
  const [r, , b] = at(d, 0)
  expect(b).toBeGreaterThan(r + 40)
  expect(at(d, 70)).toEqual([25, 28, 30])
  expect(at(d, 90)).toEqual([200, 30, 30])
  // 청회색 차체(채도 조금)도 차체로 본다
  const t: number[] = []
  for (let i = 0; i < 60; i++) t.push(110, 150, 150, 255)
  for (let i = 0; i < 10; i++) t.push(200, 30, 30, 255)
  const e = new Uint8ClampedArray(t)
  repaint(e, 'red')
  expect(at(e, 0)[0]).toBeGreaterThan(at(e, 0)[1] + 40)
})

test('aristocrat recolors purple door and bumper shadows along with teal paint, preserving grey windows', () => {
  const d = new Uint8ClampedArray([
    ...Array(20).fill([90, 120, 120, 255]).flat(),
    75, 60, 90, 255, 60, 45, 60, 255, 45, 30, 45, 255, 45, 45, 45, 255,
  ])
  repaint(d, 'yellow', bodyHue(d, 'aristocrat'))
  for (const i of [0, 20, 21, 22]) {
    const [r, g, b] = at(d, i)
    expect(Math.min(r, g)).toBeGreaterThan(b + 35)
  }
  expect(at(d, 23)).toEqual([45, 45, 45])
})
