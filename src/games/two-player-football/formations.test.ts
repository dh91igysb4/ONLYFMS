import { describe, expect, test } from 'vitest'
import { DEFAULT_FORMATION, FORMATIONS, isFormationId, placeFormation, placeLineup, validLineup } from './formations.ts'
import { DISC_R, FIELD, type Vec } from './physics.ts'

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

describe('custom lineup', () => {
  test('presets_are_valid_lineups', () => {
    for (const f of FORMATIONS) expect(validLineup(f.spots), f.id).toBe(true)
  })

  test('invalid_lineups', () => {
    const ok = FORMATIONS[0].spots.map((p) => [...p] as Vec)
    const bad: unknown[] = [
      null,
      'x',
      ok.slice(0, 4),
      [...ok, [100, 100]],
      ok.map((p, i) => (i === 1 ? [100.5, 200] : p)),
      ok.map((p, i) => (i === 1 ? [Number.NaN, 200] : p)),
      ok.map((p, i) => (i === 1 ? [190, 'a'] : p)),
      ok.map((p, i) => (i === 1 ? [ok[2][0] + 30, ok[2][1]] : p)), // 겹침
      ok.map((p, i) => (i === 1 ? [480, 320] : p)), // 가운데 원·상대 진영 경계
      ok.map((p, i) => (i === 1 ? [600, 100] : p)), // 상대 진영
      ok.map((p, i) => (i === 1 ? [20, 300] : p)), // 벽 밖
      ok.map((p, i) => (i === 1 ? [27, 27] : p)), // 둥근 모서리 밖
      ok.map((p, i) => (i === 1 ? [26, FIELD.h / 2 - FIELD.goalW / 2 + 5] : p)), // 골대와 겹침
    ]
    for (const b of bad) expect(validLineup(b), JSON.stringify(b)).toBe(false)
    expect(validLineup(ok)).toBe(true)
  })

  test('placeLineup_mirrors_seat1', () => {
    const s = FORMATIONS[3].spots
    expect(placeLineup(s, 0)).toEqual(s)
    expect(placeLineup(s, 1)).toEqual(s.map(([x, y]) => [FIELD.w - x, y]))
  })
})
