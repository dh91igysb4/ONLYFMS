// 게임패드(2026-12-03): 표준 배치(Xbox·PS·스위치 프로 등 브라우저 "standard" 매핑)를 차 조작으로 바꾼다.
import { afterEach, expect, test, vi } from 'vitest'
import { NO_CONTROLS } from './physics/controls.ts'
import { PAD, PAD_DEAD, mergeControls, padControls as padControlsWith, padEdges as padEdgesWith, readPad, type PadInput } from './pad.ts'
import { DEFAULT_KEYMAP, bindPad } from './keymap.ts'

const padControls = (p: PadInput, air: boolean) => padControlsWith(p, air, DEFAULT_KEYMAP.pad)
const padEdges = (a: PadInput | null, b: PadInput | null) => padEdgesWith(a, b, DEFAULT_KEYMAP.pad)

const pad = (over: { b?: Record<number, number>; a?: number[] } = {}): PadInput => {
  const buttons = Array.from({ length: 17 }, (_, i) => over.b?.[i] ?? 0)
  return { buttons, axes: over.a ?? [0, 0, 0, 0] }
}

test('triggers are analog throttle and brake; A and B are full throttle and brake', () => {
  expect(padControls(pad({ b: { [PAD.RT]: 0.6, [PAD.LT]: 0.25 } }), false)).toMatchObject({ throttle: 0.6, brake: 0.25 })
  expect(padControls(pad({ b: { [PAD.A]: 1 } }), false).throttle).toBe(1)
  expect(padControls(pad({ b: { [PAD.B]: 1 } }), false).brake).toBe(1)
})

test('left stick steers with a dead zone, rescaled so the edge of the dead zone is 0 and full tilt is 1', () => {
  expect(padControls(pad({ a: [PAD_DEAD * 0.9, 0] }), false).steer).toBe(0)
  expect(padControls(pad({ a: [1, 0] }), false).steer).toBe(1)
  expect(padControls(pad({ a: [-1, 0] }), false).steer).toBe(-1)
  const half = padControls(pad({ a: [(1 + PAD_DEAD) / 2, 0] }), false).steer
  expect(half).toBeCloseTo(0.5, 5)
})

test('d-pad steers fully and wins over a resting stick', () => {
  expect(padControls(pad({ b: { [PAD.LEFT]: 1 }, a: [0.3, 0] }), false).steer).toBe(-1)
  expect(padControls(pad({ b: { [PAD.RIGHT]: 1 } }), false).steer).toBe(1)
})

test('buttons: RB/LB drift, X nitro (item slot 1 in item races), Y item slot 2', () => {
  expect(padControls(pad({ b: { [PAD.RB]: 1 } }), false).drift).toBe(true)
  expect(padControls(pad({ b: { [PAD.LB]: 1 } }), false).drift).toBe(true)
  const c = padControls(pad({ b: { [PAD.X]: 1, [PAD.Y]: 1 } }), false)
  expect(c.nitro).toBe(true)
  expect(c.item1).toBe(true)
  expect(c.item2).toBe(true)
  expect(padControls(pad(), false)).toEqual({ ...NO_CONTROLS, airX: 0, airZ: 0, item1: false, item2: false })
})

test('airborne: no steering; the stick pushes sideways and throttle-brake pushes forward/back (same as the keyboard)', () => {
  const c = padControls(pad({ a: [1, 0], b: { [PAD.RT]: 1, [PAD.LT]: 0.25 } }), true)
  expect(c.steer).toBe(0)
  expect(c.airX).toBe(1)
  expect(c.airZ).toBeCloseTo(0.75, 5)
})

test('merging keyboard and pad: the stronger of each, buttons either', () => {
  const kb = { ...NO_CONTROLS, throttle: 1, steer: -1, nitro: false, drift: true }
  const gp = { ...NO_CONTROLS, throttle: 0.4, brake: 0.3, steer: 0.5, nitro: true, airX: 0.2 }
  expect(mergeControls(kb, gp)).toMatchObject({ throttle: 1, brake: 0.3, steer: -1, nitro: true, drift: true, airX: 0.2 })
  expect(mergeControls(kb, null)).toBe(kb)
})

test('edges: Start and Back fire once per press', () => {
  const none = pad()
  const start = pad({ b: { [PAD.START]: 1 } })
  const back = pad({ b: { [PAD.BACK]: 1 } })
  expect(padEdges(none, start)).toEqual({ start: true, back: false })
  // 시작·복귀도 키 설정을 따른다
  const m = bindPad(DEFAULT_KEYMAP, 'reset', 0, PAD.Y)
  expect(padEdgesWith(none, pad({ b: { [PAD.Y]: 1 } }), m.pad)).toEqual({ start: false, back: true })
  expect(padEdges(start, start)).toEqual({ start: false, back: false })
  expect(padEdges(null, back)).toEqual({ start: false, back: true })
  expect(padEdges(back, null)).toEqual({ start: false, back: false })
})

afterEach(() => { vi.unstubAllGlobals() })

test('readPad takes the first connected pad, prefers a standard one, and is null without the API', () => {
  vi.stubGlobal('navigator', {})
  expect(readPad()).toBeNull()
  const odd = { connected: true, mapping: '', buttons: [{ value: 0, pressed: false }], axes: [0.5] }
  const std = { connected: true, mapping: 'standard', buttons: [{ value: 0.6, pressed: true }, { value: 0, pressed: true }], axes: [0, 0] }
  vi.stubGlobal('navigator', { getGamepads: () => [null, odd, std] })
  // 반쯤 당긴 트리거는 값 그대로(pressed여도), 눌림만 오고 값이 0인 버튼은 1(일부 패드의 디지털 트리거)
  expect(readPad()).toEqual({ buttons: [0.6, 1], axes: [0, 0] })
  vi.stubGlobal('navigator', { getGamepads: () => [null, odd] })
  expect(readPad()).toEqual({ buttons: [0], axes: [0.5] })
  vi.stubGlobal('navigator', { getGamepads: () => { throw new Error('denied') } })
  expect(readPad()).toBeNull()
})

test('key settings: a remapped pad button drives; analog value comes through when a trigger is bound', () => {
  const m = bindPad(bindPad(DEFAULT_KEYMAP, 'drift', 0, PAD.A), 'up', 0, PAD.LT)
  expect(padControlsWith(pad({ b: { [PAD.A]: 1 } }), false, m.pad)).toMatchObject({ drift: true, throttle: 0 })
  expect(padControlsWith(pad({ b: { [PAD.LT]: 0.4 } }), false, m.pad)).toMatchObject({ throttle: 0.4, brake: 0 })
  expect(padControlsWith(pad({ b: { [PAD.RB]: 1 } }), false, m.pad).drift).toBe(false)
  // 아이템 1번 칸에 버튼을 따로 주면 그 버튼, 니트로 버튼도 1번 칸
  const n = bindPad(DEFAULT_KEYMAP, 'item1', 0, PAD.LB)
  expect(padControlsWith(pad({ b: { [PAD.LB]: 1 } }), false, n.pad)).toMatchObject({ item1: true, nitro: false, drift: false })
})
