// 슬립스트림(드래프트, 2026-11-30): 앞차 바로 뒤를 같은 방향으로 따라가면 더 빨라진다
import { expect, test } from 'vitest'
import { DRAFT_RANGE, inDraft } from './draft.ts'

const me = { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: 1 }, speed: 40 }
const car = (x: number, z: number, fz = 1) => ({ pos: { x, y: 0, z }, fwd: { x: 0, y: 0, z: fz } })

test('right behind a car going the same way → in the draft', () => {
  expect(inDraft(me, [car(0, 12)])).toBe(true)
  expect(inDraft(me, [car(1.5, DRAFT_RANGE - 1)])).toBe(true)
})

test('too far, beside, ahead of me, oncoming, or too slow → no draft', () => {
  expect(inDraft(me, [car(0, DRAFT_RANGE + 2)])).toBe(false)
  expect(inDraft(me, [car(5, 12)])).toBe(false)
  expect(inDraft(me, [car(0, -10)])).toBe(false)
  expect(inDraft(me, [car(0, 2)])).toBe(false)
  expect(inDraft(me, [car(0, 12, -1)])).toBe(false)
  expect(inDraft({ ...me, speed: 10 }, [car(0, 12)])).toBe(false)
  expect(inDraft(me, [])).toBe(false)
})
