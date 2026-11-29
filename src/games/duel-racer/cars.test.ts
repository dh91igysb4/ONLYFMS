import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { ACCEL_TIME, CAR_IDS, CARS, RANKED_CAR, TOP_SPEED, carScore } from './constants.ts'

test('seven cars with Korean names and a model file each', () => {
  expect(CAR_IDS).toHaveLength(7)
  for (const id of CAR_IDS) {
    const c = CARS[id]
    expect(c.id).toBe(id)
    expect(c.name.length).toBeGreaterThan(1)
    expect(c.blurb).toMatch(/[가-힣]/)
    expect(existsSync(`public/racer/cars/${id}.glb`)).toBe(true)
  }
})

test('the ranked car is the balanced reference car (base stats)', () => {
  const r = CARS[RANKED_CAR]
  expect(r.top).toBe(TOP_SPEED)
  expect(r.accel).toBe(ACCEL_TIME)
  expect(carScore(r)).toBeCloseTo(0, 6)
})

test('every car trades something off: no car is at least as good as another in every stat', () => {
  for (const a of CAR_IDS) for (const b of CAR_IDS) {
    if (a === b) continue
    const A = CARS[a]
    const B = CARS[b]
    const dominates = A.top >= B.top && A.accel <= B.accel && A.turn >= B.turn && A.nitro >= B.nitro
    expect(dominates, `${a} dominates ${b}`).toBe(false)
  }
})

test('stat budgets are close (score within ±0.5 of the ranked car)', () => {
  for (const id of CAR_IDS) expect(Math.abs(carScore(CARS[id])), id).toBeLessThanOrEqual(0.5)
})

test('cars are evened out (2026-11-29): small spreads in every stat', () => {
  const v = (f: (c: (typeof CARS)[keyof typeof CARS]) => number) => CAR_IDS.map((id) => f(CARS[id]))
  const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs)
  expect(Math.max(...v((c) => c.top)) / Math.min(...v((c) => c.top))).toBeLessThanOrEqual(1.05)
  expect(spread(v((c) => c.accel))).toBeLessThanOrEqual(0.5)
  expect(Math.max(...v((c) => c.turn)) / Math.min(...v((c) => c.turn))).toBeLessThanOrEqual(1.12)
  expect(spread(v((c) => c.nitro))).toBeLessThanOrEqual(8)
})

test('all models are credited as free to use', () => {
  for (const id of CAR_IDS) expect(CARS[id].credit).toMatch(/free to use|Free Standard/i)
})

test('the fastest car tops out at 190 km/h without nitro (2026-11-29)', () => {
  const fastest = Math.max(...CAR_IDS.map((id) => CARS[id].top))
  expect(fastest * 3.6).toBeCloseTo(190, 6)
  expect(TOP_SPEED * 3.6).toBeLessThan(190)
})
