import { describe, expect, test } from 'vitest'
import { aimLength, powerColor } from './draw.ts'
import { PULL_MAX } from './physics.ts'

describe('draw helpers', () => {
  test('aim_arrow_has_bounded_length', () => {
    expect(aimLength({ dx: 0, dy: PULL_MAX })).toBeCloseTo(PULL_MAX * 1.25)
    // 서버가 받는 슛은 PULL_MAX 이하지만, 그리기는 어떤 값이 와도 끝이 있다
    expect(aimLength({ dx: 1e6, dy: 1e6 })).toBeCloseTo(PULL_MAX * 1.25)
    expect(aimLength({ dx: 30, dy: 40 })).toBeCloseTo(62.5)
  })

  test('power_color_ramps', () => {
    expect(powerColor(0)).toBe('rgb(80,220,70)')
    expect(powerColor(1)).toBe('rgb(255,70,70)')
    expect(powerColor(5)).toBe(powerColor(1))
  })
})
