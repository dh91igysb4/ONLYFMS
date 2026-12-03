import { expect, test } from 'vitest'
import { GAME_KEYS, controlsFrom } from './input.ts'

const keys = (...k: string[]) => new Set(k)

test('up arrow / W is throttle, down / S is brake', () => {
  expect(controlsFrom(keys('ArrowUp')).throttle).toBe(1)
  expect(controlsFrom(keys('KeyW')).throttle).toBe(1)
  expect(controlsFrom(keys('ArrowDown')).brake).toBe(1)
  expect(controlsFrom(keys('KeyS')).brake).toBe(1)
})

test('right arrow / D steers right, A and D cancel', () => {
  expect(controlsFrom(keys('ArrowRight')).steer).toBe(1)
  expect(controlsFrom(keys('KeyD')).steer).toBe(1)
  expect(controlsFrom(keys('ArrowLeft')).steer).toBe(-1)
  expect(controlsFrom(keys('KeyA', 'KeyD')).steer).toBe(0)
})

test('shift is nitro', () => {
  expect(controlsFrom(keys('ShiftLeft')).nitro).toBe(true)
  expect(controlsFrom(keys('ShiftRight')).nitro).toBe(true)
})

test('game keys are driving keys only (no drift or air spin keys)', () => {
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']) {
    expect(GAME_KEYS.has(k)).toBe(true)
  }
  // R(복귀)도 키 설정의 한 동작이라 게임 키다(2026-12-03)
  for (const k of ['KeyQ', 'KeyE', 'Escape', 'Enter']) expect(GAME_KEYS.has(k)).toBe(false)
})

test('air (2026-11-30): the car levels itself — no tilt or spin from keys; A/D slide sideways, W/S speed up or slow down', () => {
  const c = controlsFrom(keys('KeyW', 'KeyD'), true, keys('KeyW', 'KeyD'))
  expect(c).toMatchObject({ pitch: 0, yaw: 0, steer: 0, airX: 1, airZ: 1 })
  expect(controlsFrom(keys('ArrowDown', 'ArrowLeft'), true)).toMatchObject({ pitch: 0, yaw: 0, airX: -1, airZ: -1 })
  // 땅에서부터 누르고 있던 키도 똑같다
  expect(controlsFrom(keys('KeyW'), true, keys())).toMatchObject({ airZ: 1, throttle: 1 })
})

test('ground: no air controls', () => {
  const c = controlsFrom(keys('KeyW', 'KeyD'), false)
  expect(c).toMatchObject({ pitch: 0, yaw: 0, airX: 0, airZ: 0, steer: 1 })
})

test('Space drifts', () => {
  expect(controlsFrom(new Set(['Space', 'KeyD'])).drift).toBe(true)
  expect(controlsFrom(new Set(['KeyD'])).drift).toBe(false)
})

test('auto gas (touch, 카트라이더 러쉬플러스처럼): full throttle unless braking, no pitch from it in the air', () => {
  expect(controlsFrom(new Set(), false, new Set(), true)).toMatchObject({ throttle: 1, brake: 0 })
  expect(controlsFrom(new Set(['ArrowDown']), false, new Set(), true)).toMatchObject({ throttle: 0, brake: 1 })
  expect(controlsFrom(new Set(), true, new Set(), true)).toMatchObject({ throttle: 1, pitch: 0 })
  // 키보드(자동 가속 아님)는 그대로
  expect(controlsFrom(new Set(), false, new Set(), false).throttle).toBe(0)
})

test('touch in the air: auto gas speeds up, brake slows down', () => {
  expect(controlsFrom(new Set(), true, new Set(), true)).toMatchObject({ airZ: 1, airX: 0 })
  expect(controlsFrom(new Set(['ArrowDown', 'ArrowLeft']), true, new Set(), true)).toMatchObject({ airZ: -1, airX: -1 })
})

test('item keys (2026-12-03): Z is slot 1, X is slot 2, both are game keys', () => {
  expect(controlsFrom(new Set(['KeyZ']))).toMatchObject({ item1: true, item2: false })
  expect(controlsFrom(new Set(['KeyX']))).toMatchObject({ item1: false, item2: true })
  expect(GAME_KEYS.has('KeyZ') && GAME_KEYS.has('KeyX')).toBe(true)
})

test('key settings (2026-12-03): a remapped key drives, the old one no longer does', async () => {
  const { DEFAULT_KEYMAP, bindKey } = await import('./keymap.ts')
  const m = bindKey(DEFAULT_KEYMAP, 'drift', 0, 'KeyC')
  expect(controlsFrom(new Set(['KeyC']), false, undefined, false, m.kb).drift).toBe(true)
  expect(controlsFrom(new Set(['Space']), false, undefined, false, m.kb).drift).toBe(false)
})

test('touch buttons press action codes (@drift…), which work whatever the key settings are', async () => {
  const { DEFAULT_KEYMAP, clearSlot } = await import('./keymap.ts')
  const m = clearSlot(DEFAULT_KEYMAP, 'kb', 'drift', 0)
  expect(controlsFrom(new Set(['@drift', '@left']), false, undefined, false, m.kb)).toMatchObject({ drift: true, steer: -1 })
  expect(controlsFrom(new Set(['@nitro', '@item1', '@item2', '@down']))).toMatchObject({ nitro: true, item1: true, item2: true, brake: 1 })
})
