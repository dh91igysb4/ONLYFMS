import { describe, expect, it } from 'vitest'
import { branchAt } from '../fishing/chopGame.ts'
import { RUN_MAX_MS, SCORE_MAX, logic, simOf, type Puzzle, type State } from './logic.ts'
import { manifest } from './manifest.ts'

const ctx = { now: 0, startedAt: 0, deadline: null }
const P: Puzzle = { seed: 12345 }
const good = (st: State) => (branchAt(P.seed, st.cuts) === 0 ? 1 : 0)

function run(st: State, actions: unknown[]): State {
  for (const a of actions) {
    const r = logic.apply(P, st, a as never, ctx)
    if ('error' in r) throw new Error(r.error)
    st = r.state
  }
  return st
}

/** 간격 gap ms로 늘 맞게 누른다 */
function steady(gap: number): State {
  let st = logic.initState(P, ctx)
  for (let t = 200; !st.over && t <= RUN_MAX_MS; t += gap) st = run(st, [{ type: 'p', t, s: good(st) }])
  return st
}

describe('tree-chop 로직', () => {
  it('manifest 점수 상한 = SCORE_MAX', () => {
    expect(manifest.scoreMax).toBe(SCORE_MAX)
  })

  it('같은 씨앗은 같은 판, 씨앗은 0 이상 정수', () => {
    const p = logic.pickPuzzle(() => 0.5, {})
    expect(Number.isInteger(p.seed) && p.seed >= 0).toBe(true)
    expect(logic.puzzleKey(p)).toBe(String(p.seed))
  })

  it('맞게 누르면 벤 횟수가 점수, 가지 쪽이면 실수(0.5초 멈칫, 그 사이 입력 무시)', () => {
    let st = logic.initState(P, ctx)
    st = run(st, [{ type: 'p', t: 100, s: good(st) }])
    expect(logic.score(st, ctx)).toBe(1)
    st = run(st, [{ type: 'p', t: 300, s: 1 - good(st) }])
    expect(st.misses).toBe(1)
    st = run(st, [{ type: 'p', t: 700, s: good(st) }])
    expect(st.cuts).toBe(1)
    st = run(st, [{ type: 'p', t: 900, s: good(st) }])
    expect(st.cuts).toBe(2)
    expect(logic.actionCount(st)).toBe(1)
  })

  it('가만히 있으면 약 8초에 기력이 바닥나 끝난다(t 행동)', () => {
    let st = logic.initState(P, ctx)
    st = run(st, [{ type: 't', t: 7_900 }])
    expect(logic.isFinished(st, ctx)).toBe(false)
    st = run(st, [{ type: 't', t: 8_600 }])
    expect(logic.isFinished(st, ctx)).toBe(true)
    expect(logic.apply(P, st, { type: 't', t: 9_000 }, ctx)).toEqual({ error: '이미 끝났습니다' })
  })

  it('30초 제한이 없다: 초당 5번이면 30초를 넘겨 버티다 끝난다', () => {
    const st = steady(200)
    expect(st.over).toBe(true)
    expect(st.t).toBeGreaterThan(30_000)
    expect(st.t).toBeLessThan(60_000)
  })

  it('빠를수록 오래 버티고 점수가 높다(초당 5·8·12번)', () => {
    const a = steady(200), b = steady(125), c = steady(83)
    expect(a.cuts).toBeLessThan(b.cuts)
    expect(b.cuts).toBeLessThan(c.cuts)
    expect(c.cuts).toBeLessThan(SCORE_MAX)
  })

  it('입력 최소 간격(초당 14번)으로도 RUN_MAX_MS 전에 끝나고 SCORE_MAX를 넘지 않는다', () => {
    const st = steady(70)
    expect(st.over).toBe(true)
    expect(st.t).toBeLessThan(RUN_MAX_MS)
    expect(st.cuts).toBeLessThan(SCORE_MAX)
  })

  it('잘못된 행동은 거절', () => {
    const st = logic.initState(P, ctx)
    for (const a of [{ type: 'p', t: -1, s: 0 }, { type: 'p', t: 1.5, s: 0 }, { type: 'p', t: 10, s: 2 }, { type: 't', t: RUN_MAX_MS + 1 }, { type: 'x' }, null]) {
      expect('error' in logic.apply(P, st, a as never, ctx)).toBe(true)
    }
  })

  it('포기하면 끝나고 그때까지 벤 횟수가 점수', () => {
    let st = logic.initState(P, ctx)
    st = run(st, [{ type: 'p', t: 100, s: good(st) }, { type: 'give_up' }])
    expect(logic.isFinished(st, ctx)).toBe(true)
    expect(logic.score(st, ctx)).toBe(1)
  })

  it('공개 상태로 화면이 같은 sim을 다시 만든다(JSON을 거쳐도 같다)', () => {
    let st = logic.initState(P, ctx)
    st = run(st, [{ type: 'p', t: 100, s: good(st) }])
    const pub = JSON.parse(JSON.stringify(logic.publicState(st)))
    expect(pub.seed).toBe(P.seed)
    const sim = simOf(pub)
    expect({ t: sim.t, e: sim.e, cuts: sim.cuts, last: sim.last }).toEqual({ t: st.t, e: st.e, cuts: st.cuts, last: st.last })
  })
})
