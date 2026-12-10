import { describe, expect, it } from 'vitest'
import { DEFAULTS, cm360, hipDegPerCount, hipFov, sanitize, scopedDegPerCount, scopedFov } from './sens.ts'

describe('aim-range 감도 환산', () => {
  it('시즈 6 / 800DPI = 약 33.2cm, 오버워치 × 1.152 = 시즈', () => {
    expect(cm360({ ...DEFAULTS, game: 'r6', sens: 6, dpi: 800 })).toBeCloseTo(33.2, 0)
    const ow = { ...DEFAULTS, game: 'ow' as const, sens: 5, dpi: 800 }
    const r6 = { ...DEFAULTS, game: 'r6' as const, sens: 5 * 1.152, dpi: 800 }
    expect(cm360(ow)).toBeCloseTo(cm360(r6), 1)
  })
  it('직접 넣은 cm/360은 그대로 돌아온다', () => {
    expect(cm360({ ...DEFAULTS, game: 'cm', cm360: 27.5, dpi: 1600 })).toBeCloseTo(27.5, 6)
  })
  it('시야각: 오버워치 가로 103° → 세로 약 70.5°, 시즈 84 조준 시 약 34.5°', () => {
    expect(hipFov({ ...DEFAULTS, game: 'ow' })).toBeCloseTo(70.53, 1)
    expect(scopedFov({ ...DEFAULTS, game: 'r6', fov: 84 })).toBeCloseTo(34.5, 0)
  })
  it('조준 감도 50은 비조준 ÷ 배율, 100은 그 두 배', () => {
    const s = { ...DEFAULTS, game: 'r6' as const }
    expect(scopedDegPerCount(s)).toBeCloseTo(hipDegPerCount(s) / 2.9, 9)
    expect(scopedDegPerCount({ ...s, ads: 100 })).toBeCloseTo((hipDegPerCount(s) / 2.9) * 2, 9)
  })
  it('깨진 저장 값은 기본값으로 고친다', () => {
    expect(sanitize(null)).toEqual(DEFAULTS)
    expect(sanitize({ dpi: 'x', fov: 500, color: 'red', game: 'zz' })).toEqual({ ...DEFAULTS, fov: 90 })
  })
})
