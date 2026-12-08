import { PULL_BY_LEVEL } from './teams.ts'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import {
  BALL_R,
  DT,
  FIELD,
  MAX_STEPS,
  REST,
  VMAX,
  PULL_MAX_ALL,
  round2,
  simulate,
  type Frame,
  type Shot,
  type Vec,
  type World,
} from './physics.ts'

/** 결정적 난수 (LCG) */
function lcg(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

const MOUTH_TOP = FIELD.h / 2 - FIELD.goalW / 2
const MOUTH_BOTTOM = FIELD.h / 2 + FIELD.goalW / 2
const EPS = 1e-6

/** 중심이 경기장 또는 골문 상자 안인가 */
function inBounds([x, y]: Vec): boolean {
  if (y < -EPS || y > FIELD.h + EPS) return false
  if (x >= -EPS && x <= FIELD.w + EPS) return true
  if (x < -FIELD.goalD - EPS || x > FIELD.w + FIELD.goalD + EPS) return false
  return y >= MOUTH_TOP - EPS && y <= MOUTH_BOTTOM + EPS
}

/** 시험용 기본 배치(좌석 0 왼쪽, 좌석 1 거울) */
function baseWorld(): World {
  const left: Vec[] = [
    [60, 320],
    [200, 200],
    [200, 440],
    [330, 320],
    [420, 160],
  ]
  return { discs: [...left, ...left.map(([x, y]) => [FIELD.w - x, y] as Vec)], ball: [500, 320] }
}

/** 두 프레임 사이 각 물체의 최대 이동 */
function maxMove(a: Frame, b: Frame): number {
  let m = 0
  const pa = [...a.discs, a.ball]
  const pb = [...b.discs, b.ball]
  for (let i = 0; i < pa.length; i++) {
    const dx = pb[i][0] - pa[i][0]
    const dy = pb[i][1] - pa[i][1]
    m = Math.max(m, Math.sqrt(dx * dx + dy * dy))
  }
  return m
}

function framesOf(start: World, shot: Shot): { frames: Frame[]; out: ReturnType<typeof simulate> } {
  const frames: Frame[] = [start]
  const out = simulate(start, shot, (f) => frames.push(f))
  return { frames, out }
}

function randomShots(n: number, seed: number): Shot[] {
  const r = lcg(seed)
  const shots: Shot[] = []
  for (let i = 0; i < n; i++) {
    const index = Math.floor(r() * 10)
    let dx = Math.round(r() * 320 - 160)
    let dy = Math.round(r() * 320 - 160)
    const len = Math.sqrt(dx * dx + dy * dy)
    if (len > 160) {
      dx = Math.trunc((dx * 160) / len)
      dy = Math.trunc((dy * 160) / len)
    }
    if (dx === 0 && dy === 0) dx = 1
    shots.push({ index, dx, dy })
  }
  return shots
}

describe('simulate', () => {
  test('deterministic_snapshot', () => {
    const shots: Shot[] = [
      { index: 3, dx: -120, dy: 0 },
      { index: 6, dx: 100, dy: -40 },
      { index: 4, dx: -90, dy: -70 },
    ]
    const run = () => {
      let w = baseWorld()
      const goals: (0 | 1 | null)[] = []
      for (const s of shots) {
        const o = simulate(w, s)
        w = o.end
        goals.push(o.conceded)
      }
      return { w, goals }
    }
    const a = run()
    expect(run()).toEqual(a)
    expect(a).toMatchInlineSnapshot(`
      {
        "goals": [
          null,
          null,
          null,
        ],
        "w": {
          "ball": [
            897.16,
            333.54,
          ],
          "discs": [
            [
              60,
              320,
            ],
            [
              200,
              200,
            ],
            [
              200,
              440,
            ],
            [
              450.81,
              393.23,
            ],
            [
              533.23,
              244,
            ],
            [
              943.29,
              318.86,
            ],
            [
              630.03,
              360.34,
            ],
            [
              806.85,
              466.14,
            ],
            [
              808.59,
              320,
            ],
            [
              580,
              160,
            ],
          ],
        },
      }
    `)
  })

  test('no_tunnel_at_vmax', () => {
    // 공을 벽 20u 앞에 두고 원판을 최고 속도로 맞혀 여러 방향으로 보낸다
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180
      const c = Math.cos(a)
      const s = Math.sin(a)
      const ball: Vec = [500 + c * 260, 320 + s * 260]
      const disc: Vec = [ball[0] - c * 60, ball[1] - s * 60]
      const discs: Vec[] = baseWorld().discs.map(() => [-1000, -1000] as Vec)
      // 쓰지 않는 원판은 서로 겹치지 않게 한 줄로 둔다(바깥이 아닌 경기장 위쪽 가장자리)
      for (let i = 0; i < 10; i++) discs[i] = [40 + i * 60, 30]
      discs[3] = disc
      const world: World = { discs, ball }
      const { frames } = framesOf(world, { index: 3, dx: Math.round(-c * PULL_MAX_ALL), dy: Math.round(-s * PULL_MAX_ALL) })
      for (const f of frames) expect(inBounds(f.ball), `deg ${deg} ball ${f.ball}`).toBe(true)
    }
  })

  test('strongest_step_smaller_than_ball', () => {
    expect(VMAX * DT).toBeLessThan(BALL_R)
    expect(PULL_MAX_ALL).toBe(PULL_BY_LEVEL[PULL_BY_LEVEL.length - 1])
  })

  test('always_terminates', () => {
    let w = baseWorld()
    for (const shot of randomShots(300, 7)) {
      const { frames, out } = framesOf(w, shot)
      expect(out.steps).toBeLessThanOrEqual(MAX_STEPS)
      if (out.conceded === null && out.steps < MAX_STEPS && frames.length > 2) {
        // 멈춘 마지막 걸음은 직전 속력(REST/(1−감쇠) + 한 걸음 마찰 5u/s 미만)으로만 움직인다
        expect(maxMove(frames[frames.length - 2], frames[frames.length - 1])).toBeLessThan((REST / (1 - DT) + 5) * DT + EPS)
      }
      w = out.conceded === null ? out.end : baseWorld()
    }
  })

  test('bodies_stay_in_bounds', () => {
    let w = baseWorld()
    for (const shot of randomShots(300, 11)) {
      const { frames, out } = framesOf(w, shot)
      for (const f of frames) {
        for (const p of [...f.discs, f.ball]) expect(inBounds(p), `${p}`).toBe(true)
      }
      w = out.conceded === null ? out.end : baseWorld()
    }
  })

  test('overlap_start_is_stable', () => {
    const w = baseWorld()
    w.discs[1] = [300, 560]
    w.discs[2] = [340, 560] // 중심 거리 40: 겹침
    const { frames, out } = framesOf(w, { index: 4, dx: -10, dy: 0 })
    // 첫 걸음은 겹침을 자리로만 푼다. 그 뒤 이동은 속력 상한 안이어야 한다(속도로 튀지 않음)
    const d = frames[1].discs[2][0] - frames[1].discs[1][0]
    expect(d).toBeGreaterThanOrEqual(2 * 26 - EPS)
    for (let i = 2; i < frames.length; i++) expect(maxMove(frames[i - 1], frames[i])).toBeLessThanOrEqual(VMAX * DT + 1e-9)
    expect(out.steps).toBeLessThan(MAX_STEPS)
  })

  test('coincident_bodies_separate_locally', () => {
    const w = baseWorld()
    w.discs[1] = [300, 560]
    w.discs[2] = [300, 560] // 같은 자리
    w.ball = [700, 560]
    w.discs[8] = [700, 560] // 공과 원판도 같은 자리
    const { frames, out } = framesOf(w, { index: 4, dx: -10, dy: 0 })
    expect(out.conceded).toBeNull()
    const f1 = frames[1]
    expect(Math.abs(f1.discs[1][0] - 300)).toBeLessThan(60)
    expect(Math.abs(f1.discs[2][0] - 300)).toBeLessThan(60)
    expect(Math.abs(f1.ball[0] - 700)).toBeLessThan(60)
  })

  test('goal_left_and_right', () => {
    const w = baseWorld()
    w.ball = [30, 320]
    w.discs[0] = [60, 120] // 골키퍼를 비켜 둔다
    w.discs[5] = [90, 320]
    expect(simulate(w, { index: 5, dx: 100, dy: 0 }).conceded).toBe(0)

    const m = baseWorld()
    m.ball = [FIELD.w - 30, 320]
    m.discs[5] = [FIELD.w - 60, 120]
    m.discs[0] = [FIELD.w - 90, 320]
    expect(simulate(m, { index: 0, dx: -100, dy: 0 }).conceded).toBe(1)
  })

  test('own_goal_counts', () => {
    const w = baseWorld()
    w.ball = [30, 320]
    w.discs[0] = [60, 120]
    w.discs[1] = [90, 320]
    expect(simulate(w, { index: 1, dx: 100, dy: 0 }).conceded).toBe(0)
  })

  test('post_bounces', () => {
    const w = baseWorld()
    w.discs[0] = [150, 560]
    const post = MOUTH_TOP
    w.ball = [60, post]
    w.discs[1] = [110, post]
    const { frames, out } = framesOf(w, { index: 1, dx: 60, dy: 0 })
    expect(out.conceded).toBeNull()
    const minX = Math.min(...frames.map((f) => f.ball[0]))
    expect(minX).toBeGreaterThan(0)
    expect(out.end.ball[0]).toBeGreaterThan(minX)
  })

  test('ball_speed_capped', () => {
    const w = baseWorld()
    w.ball = [500, 600]
    w.discs[3] = [440, 600]
    const { frames } = framesOf(w, { index: 3, dx: -160, dy: 0 })
    for (let i = 1; i < frames.length; i++) {
      const dx = frames[i].ball[0] - frames[i - 1].ball[0]
      const dy = frames[i].ball[1] - frames[i - 1].ball[1]
      expect(Math.sqrt(dx * dx + dy * dy)).toBeLessThanOrEqual(VMAX * DT + 1e-9)
    }
  })

  test('end_is_rounded_last_frame', () => {
    const { frames, out } = framesOf(baseWorld(), { index: 3, dx: -150, dy: 20 })
    const last = frames[frames.length - 1]
    expect(out.end).toEqual({ discs: last.discs.map(([x, y]) => [round2(x), round2(y)]), ball: [round2(last.ball[0]), round2(last.ball[1])] })
  })

  test('does_not_mutate_start', () => {
    const w = baseWorld()
    const copy = JSON.parse(JSON.stringify(w))
    simulate(w, { index: 3, dx: -150, dy: 0 })
    expect(w).toEqual(copy)
  })

  test('safe_math_only', () => {
    const src = readFileSync(join(__dirname, 'physics.ts'), 'utf8')
    expect(src).not.toMatch(/Math\.(sin|cos|tan|atan2?|pow|exp|log|hypot)\b|[\w)\]]\s*\*\*\s*[\w(]/)
    expect(BALL_R).toBeCloseTo(26 * 0.66, 10)
  })
})
