import { describe, expect, it } from 'vitest'
import { ATTACKS, BALL_R, BOX_HALF_X, BOX_Z, MOUTH_X, MOUTH_Y, POST_X, TICK_HZ } from './constants.ts'
import { logic } from './logic.ts'
import type { Action } from './logic.ts'
import {
  F_BRACE, F_DIVE, ballStep, cloneState, crossing, curlSpin, diveHip, hasGloves, initState, keeperBody, planOf, scoreOf, solveKick, step, totalOf,
} from './sim.ts'
import type { Input, State } from './sim.ts'
import { botGame } from './bots.ts'

const ctx = { now: 0, startedAt: 0, deadline: null }
const IDLE: Input = { mx: 0, mz: 0, up: 0, f: 0 }
const puzzle = (seed: string) => ({ seed })

function run(s: State, inp: Input, n: number): State {
  for (let i = 0; i < n && !s.done; i++) step(s, inp)
  return s
}
/** 슛이 나갈 때까지 */
function toKick(s: State): State {
  while (s.phase !== 'flight' && !s.done) step(s, IDLE)
  return s
}

describe('공격 계획·슛', () => {
  it('계획은 씨앗·번호의 순수 함수', () => {
    expect(planOf('abc', 3)).toEqual(planOf('abc', 3))
    expect(planOf('abc', 3)).not.toEqual(planOf('abd', 3))
  })
  it('키퍼 없이 차면 노린 자리(골문 안)를 지난다', () => {
    let bad = 0
    for (let sd = 0; sd < 30; sd++) {
      for (let i = 0; i < ATTACKS; i++) {
        const p = planOf(`s${sd}`, i)
        for (const side of [-1, 1]) {
          const tx = side * (MOUTH_X - p.margin)
          const b = solveKick(p.kick[0], p.kick[1], tx, p.ty, p.speed, p.kind === 'curl' ? curlSpin(p.kick[0], p.spin) : 0, p.kind === 'chip')
          const c = crossing(b)
          if (!c || Math.abs(c.x) > MOUTH_X - BALL_R || c.y > MOUTH_Y - BALL_R || Math.hypot(c.x - tx, c.y - p.ty) > 0.25) bad++
        }
      }
    }
    expect(bad).toBe(0)
  })
  it('감아차기는 휜다(회전 없는 같은 슛과 지나는 자리가 다르다)', () => {
    const b = { x: -6, y: BALL_R, z: 15, vx: 6, vy: 3, vz: -18, spin: 0.3 }
    const c1 = crossing(b)!
    const c2 = crossing({ ...b, spin: 0 })!
    expect(Math.abs(c1.x - c2.x)).toBeGreaterThan(0.8)
  })
  it('기둥에 맞으면 튕긴다', () => {
    const b = { x: POST_X, y: 1, z: 1, vx: 0, vy: 0, vz: -20, spin: 0 }
    let hit = false
    for (let i = 0; i < 60 && !hit; i++) hit = ballStep(b, 1 / 240)
    expect(hit).toBe(true)
    expect(b.vz).toBeGreaterThan(0)
  })
  it('가만히 선 키퍼는 모두 실점, 점수 0', () => {
    const s = run(initState('idle'), IDLE, 1e6)
    expect(s.done).toBe(true)
    expect(s.results).toHaveLength(ATTACKS)
    expect(s.results.every((r) => r === 'goal')).toBe(true)
    expect(scoreOf(s)).toBe(0)
  })
})

describe('슈팅 거리 옵션', () => {
  it('옵션이 판에 담기고, 옵션 없는 옛 판(v1)은 섞어서와 같다', () => {
    expect(logic.pickPuzzle(() => 0.5, { dist: 'far' }).dist).toBe('far')
    expect(logic.pickPuzzle(() => 0.5, { dist: 'x' }).dist).toBe('mix')
    const old = logic.initState({ seed: 'abc' }, ctx)
    expect(old.dist).toBe('mix')
    for (let i = 0; i < ATTACKS; i++) expect(planOf('abc', i, 'mix')).toEqual(planOf('abc', i))
    expect(logic.puzzleKey({ seed: 'abc' })).toBe('abc')
  })
  it('가까이는 모두 일대일, 멀리는 모두 18 m 넘게, 박스 앞은 그 사이에서 찬다', () => {
    for (let i = 0; i < ATTACKS; i++) {
      const n = planOf('s1', i, 'near'), m = planOf('s1', i, 'mid'), f = planOf('s1', i, 'far')
      expect(n.one).toBe(true)
      expect(Math.hypot(...n.kick)).toBeLessThan(9)
      expect(m.one).toBe(false)
      expect(Math.hypot(...m.kick)).toBeGreaterThan(10)
      expect(Math.hypot(...m.kick)).toBeLessThan(17)
      expect(f.one).toBe(false)
      expect(Math.hypot(...f.kick)).toBeGreaterThanOrEqual(18)
    }
    const s = logic.initState({ seed: 's1', dist: 'far' }, ctx)
    expect(s.plan).toEqual(planOf('s1', 0, 'far'))
  })
})

describe('키퍼', () => {
  it('이동 입력 +x는 +x(동쪽)로, +z는 운동장 쪽으로 간다', () => {
    const s = initState('mv')
    run(s, { mx: 100, mz: 0, up: 0, f: 0 }, 30)
    expect(s.keeper.x).toBeGreaterThan(1)
    const t = initState('mv')
    run(t, { mx: 0, mz: 100, up: 0, f: 0 }, 30)
    expect(t.keeper.z).toBeGreaterThan(2)
    expect(Math.abs(t.keeper.x)).toBeLessThan(1e-9)
  })
  it('골대 안으로 들어가지 않는다', () => {
    const s = run(initState('mv'), { mx: 0, mz: -100, up: 0, f: 0 }, 60)
    expect(s.keeper.z).toBeGreaterThan(0.1)
  })
  it('다이브는 누른 방향으로 몸을 날리고, 높이 값이 클수록 손이 높다', () => {
    const lo = initState('dv')
    step(lo, { mx: -100, mz: 0, up: 0, f: F_DIVE })
    run(lo, IDLE, 15)
    const hi = initState('dv')
    step(hi, { mx: -100, mz: 0, up: 100, f: F_DIVE })
    run(hi, IDLE, 15)
    expect(lo.keeper.dive).not.toBeNull()
    expect(lo.keeper.x).toBeLessThan(-1)
    expect(keeperBody(hi.keeper).by).toBeGreaterThan(keeperBody(lo.keeper).by + 0.8)
    expect(keeperBody(lo.keeper).bx).toBeLessThan(keeperBody(lo.keeper).ax)
  })
  it('방향 없이 다이브하면 제자리에서 뛴다', () => {
    const s = initState('jp')
    step(s, { mx: 0, mz: 0, up: 50, f: F_DIVE })
    run(s, IDLE, 14)
    expect(s.keeper.dive?.jump).toBe(true)
    const [hx, hy] = diveHip(s.keeper.dive!)
    expect(hx).toBe(0)
    expect(keeperBody(s.keeper).by).toBeGreaterThan(2.5)
    expect(hy).toBeGreaterThan(1.2)
  })
  it('다이브 뒤에는 잠시 넘어져 움직이지 못한다', () => {
    const s = initState('dn')
    step(s, { mx: 100, mz: 0, up: 0, f: F_DIVE })
    run(s, IDLE, Math.ceil(0.5 * TICK_HZ) + 1)
    expect(s.keeper.down).toBeGreaterThan(0)
    const x = s.keeper.x
    run(s, { mx: -100, mz: 0, up: 0, f: 0 }, 10)
    expect(s.keeper.x).toBe(x)
  })
  it('페널티 박스 밖으로 걸어 나가지 못한다', () => {
    // 공격이 끝나면 키퍼가 처음 자리로 돌아가므로 가장 멀리 간 값을 본다
    const far = (inp: Input, of: (s: State) => number) => {
      const s = initState('bx')
      let m = -1e9
      for (let i = 0; i < 6 * TICK_HZ; i++) {
        step(s, inp)
        expect(hasGloves(s.keeper)).toBe(true)
        m = Math.max(m, of(s))
      }
      return m
    }
    expect(far({ mx: 0, mz: 100, up: 0, f: 0 }, (s) => s.keeper.z)).toBe(BOX_Z)
    expect(far({ mx: 100, mz: 0, up: 0, f: F_BRACE }, (s) => s.keeper.x)).toBe(BOX_HALF_X)
  })
  it('박스 선 앞에서 바깥쪽으로 다이브해도 엉덩이는 선을 넘지 않는다', () => {
    const s = initState('bd')
    s.keeper.x = BOX_HALF_X - 0.5
    step(s, { mx: 100, mz: 0, up: 0, f: F_DIVE })
    for (let i = 0; i < TICK_HZ; i++) {
      step(s, IDLE)
      if (s.keeper.dive) expect(diveHip(s.keeper.dive)[0]).toBeLessThanOrEqual(BOX_HALF_X + 1e-9)
      expect(s.keeper.x).toBeLessThanOrEqual(BOX_HALF_X)
    }
    const t = initState('bd')
    t.keeper.z = BOX_Z - 0.3
    step(t, { mx: 0, mz: 100, up: 0, f: F_DIVE })
    run(t, IDLE, TICK_HZ)
    expect(t.keeper.z).toBeLessThanOrEqual(BOX_Z)
  })
  it('장갑은 페널티 박스 안에서만', () => {
    const s = initState('gl')
    expect(hasGloves(s.keeper)).toBe(true)
    s.keeper.z = BOX_Z + 1
    expect(hasGloves(s.keeper)).toBe(false)
  })
})

describe('막기', () => {
  /** 공이 키퍼 정면으로 오게 공격 하나를 맞춘다 */
  function straightAt(seed: string, speed: number): State {
    const s = toKick(initState(seed))
    s.ball = { x: 0, y: 1.0, z: 10, vx: 0, vy: 0.2, vz: -speed, spin: 0 }
    s.keeper.x = 0
    s.keeper.z = 0.8
    return s
  }
  it('버티기 자세로 정면의 빠른 공을 잡는다', () => {
    const s = straightAt('c1', 24)
    run(s, { mx: 0, mz: 0, up: 0, f: F_BRACE }, 60)
    expect(s.results[0]).toBe('catch')
  })
  it('그냥 서 있으면 빠른 공은 쳐낸다(막은 것)', () => {
    const s = straightAt('c2', 24)
    run(s, IDLE, 200)
    expect(s.results[0]).toBe('save')
  })
  it('구석 슛을 다이브로 막는다', () => {
    const s = toKick(initState('c4'))
    s.keeper.x = 0
    s.keeper.z = 0.8
    s.ball = solveKick(0, 14, 2.9, 0.6, 22, 0, false)
    // 공이 오는 쪽(+x)으로 다이브
    while (s.ball.z > 0.8 + 22 * 0.4 && s.results.length === 0) step(s, IDLE)
    step(s, { mx: 100, mz: 0, up: 20, f: F_DIVE })
    run(s, IDLE, 120)
    expect(s.results[0]).not.toBe('goal')
    // 반대쪽으로 날면 실점
    const t = toKick(initState('c4'))
    t.keeper.x = 0
    t.keeper.z = 0.8
    t.ball = solveKick(0, 14, 2.9, 0.6, 22, 0, false)
    while (t.ball.z > 0.8 + 22 * 0.4 && t.results.length === 0) step(t, IDLE)
    step(t, { mx: -100, mz: 0, up: 20, f: F_DIVE })
    run(t, IDLE, 120)
    expect(t.results[0]).toBe('goal')
  })
  it('드리블 중인 공을 덮치면 잡는다', () => {
    const s = initState('c5')
    while (s.phase !== 'dribble') step(s, IDLE)
    s.kicker.x = 0
    s.kicker.z = 3
    step(s, IDLE)
    s.keeper.x = s.ball.x
    s.keeper.z = s.ball.z
    step(s, { mx: 0, mz: 0, up: 0, f: F_BRACE })
    expect(s.results[0]).toBe('catch')
  })
})

describe('로직', () => {
  it('입력 묶음을 어떻게 나눠 보내도 결과가 같다', () => {
    const p = puzzle('split')
    const inputs: number[][] = []
    for (let i = 0; i < 900; i++) inputs.push([(i * 37) % 201 - 100, (i * 11) % 61 - 30, (i * 7) % 101, i % 97 === 0 ? 2 : i % 5 === 0 ? 1 : 0])
    const send = (chunk: number) => {
      let s = logic.initState(p, ctx)
      for (let i = 0; i < inputs.length; i += chunk) {
        const d: number[] = []
        for (const v of inputs.slice(i, i + chunk)) d.push(...v, 1)
        const r = logic.apply(p, s, { type: 'a', d } as Action, ctx)
        if ('error' in r) throw new Error(r.error)
        s = r.state
      }
      return s
    }
    const a = send(60), b = send(7)
    expect(b.tick).toBe(a.tick)
    expect(b.keeper).toEqual(a.keeper)
    expect(b.ball).toEqual(a.ball)
    expect(b.results).toEqual(a.results)
  })
  it('앞 상태를 바꾸지 않는다', () => {
    const p = puzzle('pure')
    const s = logic.initState(p, ctx)
    const copy = JSON.stringify(s)
    logic.apply(p, s, { type: 'a', d: [100, 0, 0, 0, 120] }, ctx)
    expect(JSON.stringify(s)).toBe(copy)
  })
  it('잘못된 입력은 거절', () => {
    const p = puzzle('bad')
    const s = logic.initState(p, ctx)
    for (const d of [[], [0, 0, 0, 0], [101, 0, 0, 0, 1], [0, 0, -1, 0, 1], [0, 0, 0, 4, 1], [0, 0, 0, 0, 0], [0, 0, 0, 0, 1.5], [0, 0, 0, 0, 5000]]) {
      expect('error' in logic.apply(p, s, { type: 'a', d }, ctx), JSON.stringify(d)).toBe(true)
    }
    expect('error' in logic.apply(p, s, { type: 'x' } as never, ctx)).toBe(true)
  })
  it('포기하면 끝나고, 끝난 판은 더 받지 않는다', () => {
    const p = puzzle('gu')
    const r = logic.apply(p, logic.initState(p, ctx), { type: 'give_up' }, ctx)
    expect('state' in r && r.state.done).toBe(true)
    if ('state' in r) expect('error' in logic.apply(p, r.state, { type: 'a', d: [0, 0, 0, 0, 1] }, ctx)).toBe(true)
  })
  it('점수는 0~1000, 공격 20개가 끝나면 판이 끝난다', () => {
    for (let i = 0; i < 4; i++) {
      const s = botGame(`lg${i}`)
      expect(s.done).toBe(true)
      expect(s.results).toHaveLength(ATTACKS)
      const sc = logic.score(s, ctx)
      expect(sc).toBeGreaterThan(0)
      expect(sc).toBeLessThanOrEqual(1000)
    }
  })
  it('모두 잡으면 1000점', () => {
    const s = initState('full')
    s.earned = totalOf('full')
    expect(scoreOf(s)).toBe(1000)
  })
  it('상태 복사는 깊은 복사', () => {
    const s = initState('cl')
    const t = cloneState(s)
    t.keeper.x = 5
    t.ball.x = 5
    t.results.push('goal')
    expect(s.keeper.x).toBe(0)
    expect(s.results).toHaveLength(0)
  })
})
