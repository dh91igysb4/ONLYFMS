// 왕복 지연 재기(2026-11-30 충돌 공평성): 최근 표본의 중앙값
import { expect, test } from 'vitest'
import { addRtt, newRtt, rttOf } from './rtt.ts'

test('no samples: unknown; median of the last 5 samples ignores spikes', () => {
  const r = newRtt()
  expect(rttOf(r)).toBeNull()
  for (const x of [40, 42, 900, 41, 39]) addRtt(r, x)
  expect(rttOf(r)).toBe(41)
  // 최근 5개 [41, 39, 200, 210, 205]의 가운데
  for (const x of [200, 210, 205]) addRtt(r, x)
  expect(rttOf(r)).toBe(200)
  addRtt(r, -5)
  addRtt(r, Number.NaN)
  expect(rttOf(r)).toBe(200)
})
