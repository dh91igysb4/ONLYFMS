import { afterEach, expect, test } from 'vitest'
import { DRIFT_DEFAULTS, TUNE_SPECS, driftTune, resetDriftTune, setDriftTune } from './tune.ts'

afterEach(() => resetDriftTune())

test('every tunable has a Korean label and a range that holds its default', () => {
  expect(TUNE_SPECS.length).toBeGreaterThanOrEqual(8)
  for (const t of TUNE_SPECS) {
    expect(t.label).toMatch(/[가-힣]/)
    expect(t.min).toBeLessThan(t.max)
    expect(DRIFT_DEFAULTS[t.key]).toBeGreaterThanOrEqual(t.min)
    expect(DRIFT_DEFAULTS[t.key]).toBeLessThanOrEqual(t.max)
  }
})

test('set clamps to the slider range, reset restores the defaults', () => {
  setDriftTune({ turn: 99, follow: 4 })
  const turnSpec = TUNE_SPECS.find((t) => t.key === 'turn')!
  expect(driftTune.turn).toBe(turnSpec.max)
  expect(driftTune.follow).toBe(4)
  resetDriftTune()
  expect({ ...driftTune }).toEqual(DRIFT_DEFAULTS)
})

test('unknown or broken values are ignored (from an old saved setting)', () => {
  setDriftTune({ turn: Number.NaN, nope: 3 } as never)
  expect({ ...driftTune }).toEqual(DRIFT_DEFAULTS)
})

test('defaults are the settings the user picked on the flat map (2026-11-29)', () => {
  expect({ ...DRIFT_DEFAULTS }).toEqual({
    turn: 1.05, steer: 0.55, follow: 2, grip: 0.56, ease: 0.19, minSpeed: 30, levelScale: 1, turboBonus: 20, turboAccel: 15.5, camFollow: 0.6,
  })
})
