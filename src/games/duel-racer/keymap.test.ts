// 키 설정(2026-12-03): 키보드 키 2칸·패드 버튼 2칸씩, 이 브라우저에 저장
import { beforeEach, expect, test } from 'vitest'
import { DEFAULT_KEYMAP, bindKey, bindPad, clearSlot, gameKeys, getKeyMap, keyLabel, loadKeyMap, padLabel, setKeyMap } from './keymap.ts'
import { PAD } from './pad.ts'

beforeEach(() => {
  localStorage.clear()
  setKeyMap(null)
})

test('defaults match the old fixed layout', () => {
  expect(DEFAULT_KEYMAP.kb.up).toEqual(['ArrowUp', 'KeyW'])
  expect(DEFAULT_KEYMAP.kb.drift).toEqual(['Space'])
  expect(DEFAULT_KEYMAP.kb.reset).toEqual(['KeyR'])
  expect(DEFAULT_KEYMAP.pad.up).toEqual([PAD.RT, PAD.A])
  expect(DEFAULT_KEYMAP.pad.start).toEqual([PAD.START])
  expect(getKeyMap()).toEqual(DEFAULT_KEYMAP)
})

test('binding a key puts it in the slot and takes it away from any other action', () => {
  const m = bindKey(DEFAULT_KEYMAP, 'drift', 1, 'ArrowLeft')
  expect(m.kb.drift).toEqual(['Space', 'ArrowLeft'])
  expect(m.kb.left).toEqual(['KeyA'])
  // 같은 동작의 다른 칸에 있던 키를 다시 고르면 옮겨질 뿐 두 번 들어가지 않는다
  const n = bindKey(m, 'drift', 0, 'ArrowLeft')
  expect(n.kb.drift).toEqual(['ArrowLeft'])
  expect(DEFAULT_KEYMAP.kb.drift).toEqual(['Space']) // 원본은 그대로
})

test('pad buttons bind the same way; clearing a slot empties it', () => {
  const m = bindPad(DEFAULT_KEYMAP, 'drift', 0, PAD.A)
  expect(m.pad.drift).toEqual([PAD.A, PAD.LB])
  expect(m.pad.up).toEqual([PAD.RT])
  expect(clearSlot(m, 'pad', 'drift', 1).pad.drift).toEqual([PAD.A])
  expect(clearSlot(m, 'kb', 'up', 0).kb.up).toEqual(['KeyW'])
})

test('saved map survives a reload; junk and missing actions fall back to defaults', () => {
  setKeyMap(bindKey(DEFAULT_KEYMAP, 'drift', 0, 'KeyC'))
  setKeyMap(null, false) // 캐시만 비우고 저장은 둔다
  expect(loadKeyMap().kb.drift).toEqual(['KeyC'])
  localStorage.setItem('racer.keys', JSON.stringify({ kb: { drift: ['KeyC', 5, 'Escape', 'Enter'], up: 'x' }, pad: { drift: [99, 2, -1] } }))
  const m = loadKeyMap()
  expect(m.kb.drift).toEqual(['KeyC'])
  expect(m.kb.up).toEqual(DEFAULT_KEYMAP.kb.up)
  expect(m.pad.drift).toEqual([2])
  expect(m.pad.up).toEqual(DEFAULT_KEYMAP.pad.up)
  localStorage.setItem('racer.keys', '{oops')
  expect(loadKeyMap()).toEqual(DEFAULT_KEYMAP)
})

test('reset to defaults clears the saved map', () => {
  setKeyMap(bindKey(DEFAULT_KEYMAP, 'drift', 0, 'KeyC'))
  setKeyMap(null)
  expect(localStorage.getItem('racer.keys')).toBeNull()
  expect(getKeyMap()).toEqual(DEFAULT_KEYMAP)
})

test('game keys are every bound keyboard key', () => {
  const keys = gameKeys(bindKey(DEFAULT_KEYMAP, 'drift', 0, 'KeyC'))
  expect(keys.has('KeyC')).toBe(true)
  expect(keys.has('Space')).toBe(false)
  expect(keys.has('ArrowUp')).toBe(true)
})

test('labels read like the keys and buttons', () => {
  expect(keyLabel('ArrowUp')).toBe('↑')
  expect(keyLabel('KeyW')).toBe('W')
  expect(keyLabel('Digit3')).toBe('3')
  expect(keyLabel('ShiftLeft')).toBe('왼쪽 Shift')
  expect(keyLabel('Space')).toBe('Space')
  expect(keyLabel('Numpad5')).toBe('숫자패드 5')
  expect(padLabel(PAD.A)).toBe('A')
  expect(padLabel(PAD.RT)).toBe('RT')
  expect(padLabel(PAD.LEFT)).toBe('십자 ←')
  expect(padLabel(20)).toBe('버튼 20')
})
