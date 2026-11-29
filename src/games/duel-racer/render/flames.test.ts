import { expect, test } from 'vitest'
import { FLAME_LIFE, createFlames, emitFlames, flameColor, stepFlames } from './flames.ts'

const rnd = () => 0.5

test('flames start blue-white at the pipe, turn orange, then fade out red', () => {
  const a = flameColor(0)
  const b = flameColor(0.5)
  const c = flameColor(1)
  expect(a[2]).toBeGreaterThan(a[0] * 0.9) // 파랑이 빨강만큼 강하다(희푸른 불)
  expect(b[0]).toBeGreaterThan(b[2] * 2) // 주황: 빨강 ≫ 파랑
  expect(c[0]).toBeGreaterThan(c[1] * 2) // 끝은 빨강
  expect(a[3]).toBeGreaterThan(0.8)
  expect(c[3]).toBeLessThan(0.05) // 사라진다
})

test('particles are laid along the pipe path between frames, fly backward, and die after their life', () => {
  const f = createFlames(100)
  emitFlames(f, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 50 }, 5, rnd)
  expect(f.alive).toBe(5)
  const zs = Array.from({ length: 5 }, (_, i) => f.pos[i * 3 + 2])
  expect(Math.min(...zs)).toBeLessThan(0.5)
  expect(Math.max(...zs)).toBeGreaterThan(1.5)
  // 차보다 느리게(뒤로 뿜어져) 움직인다
  for (let i = 0; i < 5; i++) expect(f.vel[i * 3 + 2]).toBeLessThan(50)
  stepFlames(f, FLAME_LIFE[1] + 0.01)
  expect(f.alive).toBe(0)
})

test('the pool never grows past its size (oldest are replaced)', () => {
  const f = createFlames(10)
  for (let k = 0; k < 5; k++) emitFlames(f, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: 0 }, 4, rnd)
  expect(f.alive).toBe(10)
})
