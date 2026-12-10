import { describe, expect, it } from 'vitest'
import { rngFromSeed } from '../../shared/rng.ts'
import type { Ctx } from '../types.ts'
import { addKick, raySphere } from './aim.ts'
import { AIM_UNIT, DURATION_MS, HEAD, SPRAY, TICKS } from './constants.ts'
import { logic, type Action, type Puzzle, type State } from './logic.ts'
import { manifest } from './manifest.ts'
import { RECOIL_UP, kickDelta } from './recoil.ts'
import { bodyAt, flickSpot, motionOf, randAt } from './targets.ts'

const ctx: Ctx = { now: 0, startedAt: 0, deadline: null }
const SEED = '0123456789abcdef0123456789abcdef'
const pz = (mode: Puzzle['mode'], recoil: Puzzle['recoil'] = 'mid'): Puzzle => ({ seed: SEED, mode, recoil })
const fresh = (p: Puzzle): State => logic.initState(p, ctx)
const ok = (r: { state: State } | { error: string }): State => {
  if ('error' in r) throw new Error(r.error)
  return r.state
}
const err = (r: { state: State } | { error: string }): string => ('error' in r ? r.error : 'ok')
const at = (c: readonly number[]): [number, number] => {
  const a = c[0] / c[2]
  return [Math.round(a * AIM_UNIT), Math.round((c[1] / c[2] / Math.sqrt(1 + a * a)) * AIM_UNIT)]
}

describe('aim-range 기하·과녁', () => {
  it('구 중심을 겨누면 맞고 반지름 밖이면 빗나간다', () => {
    const c: [number, number, number] = [3000, 1000, 20000]
    expect(raySphere(...at(c), c, 450)).toBe(true)
    expect(raySphere(...at([3000 + 600, 1000, 20000]), c, 450)).toBe(false)
    expect(raySphere(...at([-3000, -1000, 20000]), [3000, 1000, -20000], 450)).toBe(false)
  })
  it('addKick은 tan 덧셈 공식과 같다', () => {
    const [, b] = addKick(0, Math.round(Math.tan(-0.3) * AIM_UNIT), 0, Math.round(Math.tan(0.2) * AIM_UNIT))
    expect(b / AIM_UNIT).toBeCloseTo(Math.tan(-0.1), 3)
  })
  it('randAt은 결정적이고 고르게 퍼진다', () => {
    expect(randAt(SEED, 1, 5)).toBe(randAt(SEED, 1, 5))
    let sum = 0
    for (let i = 0; i < 2000; i++) sum += randAt(SEED, 1, i)
    expect(sum / 2000).toBeGreaterThan(0.45)
    expect(sum / 2000).toBeLessThan(0.55)
    expect(flickSpot(SEED, 3)).toEqual(flickSpot(SEED, 3))
  })
  it('사람 폭 과녁은 60초 내내 범위 안에 있다', () => {
    for (const depth of [false, true]) {
      const segs = motionOf(SEED, depth)
      for (let t = 0; t <= DURATION_MS; t += 37) {
        const p = bodyAt(segs, t)
        expect(Math.abs(p[0])).toBeLessThanOrEqual(7000 + 1)
        expect(p[2]).toBeGreaterThanOrEqual(11000 - 1)
        expect(p[2]).toBeLessThanOrEqual(19000 + 1)
      }
    }
  })
  it('반동 표: 중 단계 19발 누적이 화면 높이의 0.845, 그 뒤는 0', () => {
    let up = 0
    for (let n = 0; n < 30; n++) up += kickDelta(SEED, n, n, 'mid', null)[1]
    expect(up / AIM_UNIT).toBeCloseTo((RECOIL_UP[19] * 2 * 0.3105) / 1000, 2)
    expect(kickDelta(SEED, 20, 20, 'mid', null)).toEqual([0, 0])
    expect(kickDelta(SEED, 3, 3, 'high', null)[1]).toBeGreaterThan(kickDelta(SEED, 3, 3, 'low', null)[1])
  })
})

describe('aim-range logic', () => {
  it('pickPuzzle: 씨앗 32자리, 옵션 기본값·검증', () => {
    const p = logic.pickPuzzle(rngFromSeed(new Uint8Array(32).fill(7)), { mode: 'head', recoil: 'zzz' })
    expect(p.seed).toMatch(/^[0-9a-f]{32}$/)
    expect(p.mode).toBe('head')
    expect(p.recoil).toBe('mid')
    expect(logic.pickPuzzle(rngFromSeed(new Uint8Array(32).fill(7)), {}).mode).toBe('flick')
    expect(manifest.scoreMax).toBe(1000)
  })
  it('플릭: 맞히면 그 과녁만 새 자리로, 빗나가면 정확도만 깎인다', () => {
    let s = fresh(pz('flick'))
    const first = s.spots[0]
    s = ok(logic.apply(pz('flick'), s, { type: 's', d: [500, ...at(first)] }, ctx))
    expect(s.hits).toBe(1)
    expect(s.spots[0]).not.toEqual(first)
    s = ok(logic.apply(pz('flick'), s, { type: 's', d: [700, 0, 56000] }, ctx))
    expect([s.shots, s.hits]).toEqual([2, 1])
  })
  it('쏜 기록 검증: 시간 역행·간격·60초 뒤·형식', () => {
    const p = pz('strafe')
    const s = ok(logic.apply(p, fresh(p), { type: 's', d: [1000, 0, 0] }, ctx))
    expect(err(logic.apply(p, s, { type: 's', d: [900, 0, 0] }, ctx))).toBe('invalid_input')
    expect(err(logic.apply(p, s, { type: 's', d: [1400, 0, 0] }, ctx))).toBe('invalid_input') // 0.5초 간격
    expect(err(logic.apply(p, s, { type: 's', d: [DURATION_MS, 0, 0] }, ctx))).toBe('invalid_input')
    expect(err(logic.apply(p, s, { type: 's', d: [2000, 0] }, ctx))).toBe('invalid_input')
    expect(err(logic.apply(p, s, { type: 's', d: [2000, 99999, 0] }, ctx))).toBe('invalid_input')
    expect(err(logic.apply(p, s, { type: 'a', d: [0, 0, 1, 1] }, ctx))).toBe('invalid_input')
    expect(err(logic.apply(p, s, { type: 'x' } as unknown as Action, ctx))).toBe('invalid_input')
  })
  it('머리 높이: 뜨기 전·사라진 뒤에는 맞지 않는다', () => {
    const p = pz('head')
    let s = fresh(p)
    const c0 = s.spots[0]
    s = ok(logic.apply(p, s, { type: 's', d: [300, ...at(c0)] }, ctx))
    expect(s.hits).toBe(1)
    // 맞힌 직후 gap 안에는 다음 과녁이 아직 없다
    const c1 = s.spots[0]
    s = ok(logic.apply(p, s, { type: 's', d: [300 + HEAD.gap - 100, ...at(c1)] }, ctx))
    expect(s.hits).toBe(1)
    // 수명이 지나면 그 과녁은 사라지고 번호가 넘어간다
    const t = s.born + HEAD.life + 10
    s = ok(logic.apply(p, s, { type: 's', d: [t, ...at(c1)] }, ctx))
    expect(s.hits).toBe(1)
    expect(s.spots[0]).not.toEqual(c1)
  })
  it('투사체 리드: 지금 자리를 쏘면 빗나가고 도달 시각 자리를 쏘면 맞는다', () => {
    const p = pz('lead')
    const segs = motionOf(SEED, false)
    // 구간 한가운데(방향이 바뀌지 않는 때)를 고른다
    const k = segs.findIndex((g, i) => i > 2 && segs[i + 1].t0 - g.t0 > 600)
    const t = segs[k].t0 + 100
    const now = bodyAt(segs, t)
    const fly = (Math.sqrt(now[0] ** 2 + now[2] ** 2) / 80000) * 1000
    const then = bodyAt(segs, t + fly)
    const mid = (c: number[]) => at([c[0], c[1] + 900, c[2]])
    const s0 = fresh(p)
    expect(ok(logic.apply(p, s0, { type: 's', d: [t, ...mid(then)] }, ctx)).hits).toBe(1)
    expect(ok(logic.apply(p, s0, { type: 's', d: [t, ...mid(now)] }, ctx)).hits).toBe(0)
  })
  it('추적: 과녁 위에서 누른 걸음만 세고 3,600걸음에 끝난다', () => {
    const p = pz('track')
    const segs = motionOf(SEED, true)
    const d: number[] = []
    for (let i = 0; i < TICKS; i++) {
      const c = bodyAt(segs, Math.floor((i * 1000) / 60))
      d.push(...at([c[0], c[1] + 900, c[2]]), i % 2, 1)
    }
    const s = ok(logic.apply(p, fresh(p), { type: 'a', d }, ctx))
    expect(s.done).toBe(true)
    expect(s.on).toBe(TICKS / 2)
    expect(logic.score(s, ctx)).toBeGreaterThan(0)
    expect(err(logic.apply(p, fresh(p), { type: 'a', d: [0, 0, 1, TICKS + 1] }, ctx))).toBe('invalid_input')
    expect(err(logic.apply(p, fresh(p), { type: 'a', d: [0, 0, 2, 1] }, ctx))).toBe('invalid_input')
  })
  it('반동 제어: 가만히 누르면 위로 튀어 빗나가고, 30발 뒤 재장전한다', () => {
    const p = pz('spray')
    let s = fresh(p)
    const aim = at(s.spots[0])
    s = ok(logic.apply(p, s, { type: 'a', d: [...aim, 1, 150] }, ctx)) // 2.5초
    expect(s.shots).toBe(SPRAY.mag)
    expect(s.hits).toBeGreaterThanOrEqual(1)
    expect(s.hits).toBeLessThan(8)
    expect(s.reloadUntil).toBeGreaterThan(0)
    // 재장전이 끝나면 다시 쏜다
    s = ok(logic.apply(p, s, { type: 'a', d: [...aim, 1, 150] }, ctx))
    expect(s.shots).toBeGreaterThan(SPRAY.mag)
    // 연사 속도: 60초를 쏘면 탄창 30발 2.1초 + 재장전 2초 주기
    let all = fresh(p)
    all = ok(logic.apply(p, all, { type: 'a', d: [...aim, 1, TICKS] }, ctx))
    expect(all.shots).toBeGreaterThan(420)
    expect(all.shots).toBeLessThan(460)
  })
  it('반동 제어: 떼면 반동이 돌아온다', () => {
    const p = pz('spray')
    let s = ok(logic.apply(p, fresh(p), { type: 'a', d: [0, 0, 1, 40] }, ctx))
    expect(s.ku).toBeGreaterThan(1000)
    s = ok(logic.apply(p, s, { type: 'a', d: [0, 0, 0, 60] }, ctx))
    expect(s.ku).toBe(0)
    expect(s.burst).toBe(0)
  })
  it('직접 조절: 시작 전에만 정할 수 있고 점수는 0', () => {
    const p = pz('spray', 'custom')
    let s = ok(logic.apply(p, fresh(p), { type: 'c', v: { up: 0, side: 0, rpm: 600 } }, ctx))
    expect(err(logic.apply(p, s, { type: 'c', v: { up: 999, side: 0, rpm: 600 } }, ctx))).toBe('invalid_input')
    expect(err(logic.apply(pz('spray'), fresh(pz('spray')), { type: 'c', v: { up: 0, side: 0, rpm: 600 } }, ctx))).toBe('invalid_input')
    s = ok(logic.apply(p, s, { type: 'a', d: [...at(s.spots[0]), 1, 120] }, ctx))
    expect(s.ku).toBe(0)
    expect(s.hits).toBeGreaterThan(5)
    expect(err(logic.apply(p, s, { type: 'c', v: { up: 0, side: 0, rpm: 600 } }, ctx))).toBe('invalid_input')
    s = ok(logic.apply(p, s, { type: 'end' }, ctx))
    expect(logic.score(s, ctx)).toBe(0)
  })
  it('끝난 뒤에는 받지 않고, 같은 기록은 같은 점수', () => {
    const p = pz('flick')
    const run = (): State => {
      let s = fresh(p)
      for (let t = 400; t < DURATION_MS; t += 400) s = ok(logic.apply(p, s, { type: 's', d: [t, ...at(s.spots[t % 3])] }, ctx))
      return ok(logic.apply(p, s, { type: 'end' }, ctx))
    }
    const a = run()
    expect(logic.isFinished(a, ctx)).toBe(true)
    expect(logic.score(a, ctx)).toBe(logic.score(run(), ctx))
    expect(logic.score(a, ctx)).toBeGreaterThan(500)
    expect(logic.score(a, ctx)).toBeLessThanOrEqual(1000)
    expect(err(logic.apply(p, a, { type: 's', d: [59000, 0, 0] }, ctx))).toBe('finished')
    expect(logic.score(ok(logic.apply(p, fresh(p), { type: 'give_up' }, ctx)), ctx)).toBe(0)
  })
})
