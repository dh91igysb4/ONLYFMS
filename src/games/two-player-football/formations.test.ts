import { describe, expect, test } from 'vitest'
import { DEFAULT_FORMATION, FORMATIONS, isFormationId, placeFormation } from './formations.ts'
import { DISC_R, FIELD } from './physics.ts'

describe('formations', () => {
  test('four_formations_in_order', () => {
    expect(FORMATIONS.map((f) => [f.id, f.label])).toEqual([
      ['2-1-1', '균형'],
      ['1-2-1', '다이아'],
      ['2-2', '수비'],
      ['1-1-2', '공격'],
    ])
    expect(DEFAULT_FORMATION).toBe('2-1-1')
  })

  test('five_spots_each', () => {
    for (const f of FORMATIONS) expect(f.spots).toHaveLength(5)
  })

  test('no_overlap', () => {
    for (const f of FORMATIONS) {
      for (let i = 0; i < 5; i++) {
        for (let j = i + 1; j < 5; j++) {
          const dx = f.spots[i][0] - f.spots[j][0]
          const dy = f.spots[i][1] - f.spots[j][1]
          expect(Math.sqrt(dx * dx + dy * dy), `${f.id} ${i}-${j}`).toBeGreaterThanOrEqual(2 * DISC_R + 4)
        }
      }
    }
  })

  test('inside_own_half', () => {
    for (const f of FORMATIONS) {
      for (const [x, y] of f.spots) {
        expect(x).toBeLessThanOrEqual(FIELD.w / 2 - DISC_R)
        expect(x).toBeGreaterThanOrEqual(DISC_R)
        expect(y).toBeGreaterThanOrEqual(DISC_R)
        expect(y).toBeLessThanOrEqual(FIELD.h - DISC_R)
      }
    }
  })

  test('outside_center_circle', () => {
    for (const f of FORMATIONS) {
      for (const [x, y] of f.spots) {
        const dx = x - FIELD.w / 2
        const dy = y - FIELD.h / 2
        expect(Math.sqrt(dx * dx + dy * dy), f.id).toBeGreaterThanOrEqual(FIELD.centerR + DISC_R)
      }
    }
  })

  test('goalkeeper_first_and_nearest_goal', () => {
    for (const f of FORMATIONS) expect(f.spots[0][0]).toBe(Math.min(...f.spots.map((p) => p[0])))
  })

  test('seat1_mirrors', () => {
    for (const f of FORMATIONS) {
      expect(placeFormation(f.id, 0)).toEqual(f.spots)
      expect(placeFormation(f.id, 1)).toEqual(f.spots.map(([x, y]) => [FIELD.w - x, y]))
    }
  })

  test('isFormationId_rejects_unknown', () => {
    expect(isFormationId('2-2')).toBe(true)
    expect(isFormationId('4-4-2')).toBe(false)
    expect(isFormationId(3)).toBe(false)
    expect(isFormationId(null)).toBe(false)
  })
})
