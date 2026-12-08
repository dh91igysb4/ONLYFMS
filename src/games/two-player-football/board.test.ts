import { describe, expect, test } from 'vitest'
import { aimGuide, boardSize, fieldToScreen, orientFor, pickDisc, pullToShot, replayFrames, scaleFor, screenToField, type Orient } from './board.ts'
import { placeFormation } from './formations.ts'
import { DISC_R, FIELD, PULL_MAX, round2, simulate, type Vec, type World } from './physics.ts'

const world = (): World => ({ discs: [...placeFormation('2-1-1', 0), ...placeFormation('2-1-1', 1)], ball: [500, 320] })
const ALL: Orient[] = [
  { rotate: false, flip: false },
  { rotate: false, flip: true },
  { rotate: true, flip: false },
  { rotate: true, flip: true },
]

describe('orientation', () => {
  test('rotate_on_portrait', () => {
    expect(orientFor(390, 700, 0, false).rotate).toBe(true)
    expect(orientFor(1200, 700, 0, false).rotate).toBe(false)
  })

  test('local_never_flips', () => {
    expect(orientFor(400, 800, 1, true).flip).toBe(false)
    expect(orientFor(400, 800, 0, true).flip).toBe(false)
  })

  test('seat1_flips_online', () => {
    expect(orientFor(400, 800, 1, false).flip).toBe(true)
    expect(orientFor(400, 800, 0, false).flip).toBe(false)
    expect(orientFor(400, 800, null, false).flip).toBe(false)
  })

  test('my_goal_at_bottom_on_portrait', () => {
    const scale = 0.5
    const [, h] = boardSize({ rotate: true, flip: false })
    const left = fieldToScreen([0, FIELD.h / 2], { rotate: true, flip: false }, scale)
    expect(left[1]).toBeGreaterThan((h * scale) / 2)
    const right = fieldToScreen([FIELD.w, FIELD.h / 2], { rotate: true, flip: true }, scale)
    expect(right[1]).toBeGreaterThan((h * scale) / 2)
  })

  test('screen_field_roundtrip', () => {
    for (const o of ALL) {
      for (const p of [[0, 0], [FIELD.w, FIELD.h], [-40, 320], [123.4, 567.8]] as Vec[]) {
        const q = screenToField(fieldToScreen(p, o, 0.73), o, 0.73)
        expect(Math.abs(q[0] - p[0])).toBeLessThan(1e-9)
        expect(Math.abs(q[1] - p[1])).toBeLessThan(1e-9)
      }
    }
  })

  test('board_fits_in_scale', () => {
    for (const o of ALL) {
      const s = scaleFor(390, 600, o)
      const [w, h] = boardSize(o)
      expect(w * s).toBeLessThanOrEqual(390 + 1e-9)
      expect(h * s).toBeLessThanOrEqual(600 + 1e-9)
    }
  })
})

describe('input', () => {
  test('pick_disc_own_only_and_radius', () => {
    const w = world()
    const [gx, gy] = w.discs[0]
    expect(pickDisc([gx + DISC_R * 1.5, gy], w.discs, 0)).toBe(0)
    expect(pickDisc([gx + DISC_R * 1.7, gy], w.discs, 0)).toBeNull()
    expect(pickDisc(w.discs[7], w.discs, 0)).toBeNull()
    expect(pickDisc(w.discs[7], w.discs, 1)).toBe(2)
  })

  test('pull_clamps_rounds_and_cancels', () => {
    const s = pullToShot([100, 100], [100 + 240, 100 + 180])
    expect(s).not.toBeNull()
    const { dx, dy } = s as { dx: number; dy: number }
    expect(Number.isInteger(dx) && Number.isInteger(dy)).toBe(true)
    expect(dx * dx + dy * dy).toBeLessThanOrEqual(PULL_MAX * PULL_MAX)
    expect(dx).toBeGreaterThan(120)
    expect(Math.abs(dy / dx - 0.75)).toBeLessThan(0.02)
    expect(pullToShot([100, 100], [109, 100])).toBeNull()
    for (let a = 0; a < 360; a += 7) {
      const t = pullToShot([0, 0], [Math.cos(a) * 500, Math.sin(a) * 500]) as { dx: number; dy: number }
      expect(t.dx * t.dx + t.dy * t.dy).toBeLessThanOrEqual(PULL_MAX * PULL_MAX)
    }
  })

  test('pull_gain_scales_and_still_clamps', () => {
    expect(pullToShot([100, 100], [130, 110], 2)).toEqual({ dx: 60, dy: 20 })
    const t = pullToShot([100, 100], [100, 400], 2) as { dx: number; dy: number }
    expect(t).toEqual({ dx: 0, dy: PULL_MAX })
    expect(pullToShot([100, 100], [104, 100], 2)).toBeNull()
  })

  test('pull_max_by_team', () => {
    expect(pullToShot([0, 0], [500, 0], 1, 145)).toEqual({ dx: 145, dy: 0 })
    expect(pullToShot([0, 0], [500, 0], 1, 175)).toEqual({ dx: 175, dy: 0 })
  })

  test('aim_guide_stops_at_first_contact', () => {
    const w: World = { discs: world().discs.map(() => [900, 600] as Vec), ball: [500, 320] }
    w.discs[0] = [200, 320]
    w.discs[1] = [800, 50]
    // 공 쪽으로: 원끼리 닿는 거리(26+17.16)에서 멈춘다
    const g = aimGuide(w, 0, [1, 0], 400)
    expect(g.hit).toBe('ball')
    expect(g.end[0]).toBeCloseTo(500 - DISC_R - DISC_R * 0.66, 6)
    // 짧으면 끝까지
    expect(aimGuide(w, 0, [1, 0], 100)).toEqual({ end: [300, 320], hit: null })
    // 벽
    const up = aimGuide(w, 0, [0, -1], 400)
    expect(up.hit).toBe('wall')
    expect(up.end[1]).toBeCloseTo(DISC_R, 6)
  })

  test('replay_ends_at_simulate_end', () => {
    const from = world()
    const frames = replayFrames({ seat: 1, kind: 'shot', piece: 3, dx: 120, dy: -30, from, conceded: null })
    const end = simulate(from, { index: 8, dx: 120, dy: -30 }).end
    const last = frames[frames.length - 1]
    expect({ discs: last.discs.map(([x, y]) => [round2(x), round2(y)]), ball: [round2(last.ball[0]), round2(last.ball[1])] }).toEqual(end)
  })
})
