// 차 색 바꾸기(2026-11-30): 텍스처에서 차체 색(가장 많은 진한 색)만 골라 색상을 바꾼다. 바퀴·유리(무채색)는 그대로
import { expect, test } from 'vitest'
import { PAINTS, repaint } from './paint.ts'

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
