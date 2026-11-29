// 추격 부스트(2026-11-30 사용자 요청: 카트라이더처럼 1등과의 거리에 비례해 조금 빨라진다)
import { expect, test } from 'vitest'
import { CATCHUP_FULL_GAP, catchUp } from './catchup.ts'

test('no boost for the leader or anyone level with them; grows with the gap; full at CATCHUP_FULL_GAP', () => {
  expect(catchUp(-50)).toBe(0)
  expect(catchUp(0)).toBe(0)
  expect(catchUp(CATCHUP_FULL_GAP / 2)).toBeCloseTo(0.5)
  expect(catchUp(CATCHUP_FULL_GAP)).toBe(1)
  expect(catchUp(CATCHUP_FULL_GAP * 3)).toBe(1)
})
