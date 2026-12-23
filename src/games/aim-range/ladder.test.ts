import { describe, expect, it } from 'vitest'
import type { Ctx } from '../types.ts'
import { playBot } from './bots.ts'
import { AIM_UNIT, EYE_Y, LADDER, WEAPONS } from './constants.ts'
import type { Weapon } from './constants.ts'
import { EV, KEY, advance, botX, botZ, eyeAt, initLadder, levelMs, moveVel, needOf, runEvents, turnRange } from './ladder.ts'
import type { Bot, Ladder } from './ladder.ts'
import { logic } from './logic.ts'
import type { State } from './logic.ts'

const SEED = '0123456789abcdef0123456789abcdef'
const ctx: Ctx = { now: 0, startedAt: 0, deadline: null }
const HEAD = LADDER.h - LADDER.headR
const CHEST = 1200
/** 눈 자리에서 (x, 발 위 y, z)를 겨눈 값 */
const aim = (s: Ladder, t: number, x: number, y: number, z: number): [number, number] => {
  const [ex, ez] = eyeAt(s, t)
  const a = (x - ex) / (z - ez)
  return [Math.round(a * AIM_UNIT), Math.round(((y - EYE_Y) / (z - ez) / Math.sqrt(1 + a * a)) * AIM_UNIT)]
}
const still = (o: Partial<Bot> = {}): Bot => ({ id: 0, alive: true, hp: LADDER.hp, t0: 0, x: 0, z: 15_000, vx: 0, vz: 0, until: 1e9, k: 0, ...o })
const one = (w: Weapon, b: Partial<Bot> = {}): Ladder => ({ ...initLadder(SEED, w), bots: [still(b)] })
const run = (s: Ladder, w: Weapon, d: number[]): Ladder => {
  const r = runEvents(s, SEED, w, d)
  if (!r) throw new Error('거절')
  return r
}

describe('레벨 도전 규칙', () => {
  it('제한 시간: 10레벨까지 30초, 그 뒤 0.5초씩 줄어 30레벨 20초', () => {
    expect([1, 10, 11, 30].map(levelMs)).toEqual([30_000, 30_000, 29_500, 20_000])
  })
  it('잡을 수는 4마리부터 무기 상한까지, 방향 전환은 13레벨까지 잦아진다', () => {
    expect(needOf(1, 'revolver')).toBe(4)
    expect(needOf(30, 'revolver')).toBe(7)
    expect(needOf(30, 'rifle')).toBe(5)
    expect(turnRange(13, 'revolver')).toEqual(turnRange(30, 'revolver'))
    expect(turnRange(13, 'revolver')[1]).toBeLessThan(turnRange(1, 'revolver')[1])
    expect(turnRange(5, 'knife')[0]).toBeGreaterThan(turnRange(5, 'revolver')[0])
  })
  it('모든 레벨은 다 맞히면 시간 안에 깰 수 있다(머리만 맞힐 때)', () => {
    for (const w of Object.keys(WEAPONS) as Weapon[]) {
      const W = WEAPONS[w]
      const shots = Math.ceil(LADDER.hp / (W.dmg * W.head)) * needOf(30, w)
      expect(shots * W.gapMs + Math.floor(shots / W.ammo) * W.reloadMs, w).toBeLessThan(levelMs(30))
    }
  })
  it('봇은 범위 안에서 기본 속도로 움직인다', () => {
    let s = initLadder(SEED, 'revolver')
    for (let t = 0; t < 29_000; t += 40) {
      s = advance(s, SEED, 'revolver', t)
      for (const b of s.bots) {
        expect(Math.abs(botX(b, t))).toBeLessThanOrEqual(LADDER.x)
        expect(botZ(b, t)).toBeGreaterThanOrEqual(LADDER.zMin)
        expect(botZ(b, t)).toBeLessThanOrEqual(LADDER.zMax)
        expect(Math.hypot(b.vx, b.vz)).toBeCloseTo(LADDER.botSpeed, -1)
      }
    }
  })
  it('좌우 이동이 절반쯤 + 나머지 여덟 방향 가운데 좌우 몫', () => {
    let s = initLadder(SEED, 'revolver')
    const seen = new Map<string, boolean>()
    for (let t = 0; t < 29_000; t += 8) {
      s = advance(s, SEED, 'revolver', t)
      for (const b of s.bots) seen.set(`${b.id}:${b.k}`, b.vz === 0)
    }
    const side = [...seen.values()].filter(Boolean).length / seen.size
    expect(side).toBeGreaterThan(0.5)
    expect(side).toBeLessThan(0.75)
  })
})

describe('레벨 도전 쏘기', () => {
  it('리볼버: 머리 140, 몸 70, 옆은 빗나감', () => {
    const s = one('revolver')
    const hp = (y: number, x = 0) => run(s, 'revolver', [100, EV.shot, ...aim(s, 100, x, y, 15_000)]).bots[0].hp
    expect(hp(HEAD)).toBe(110)
    expect(hp(CHEST)).toBe(180)
    expect(hp(CHEST, 320)).toBe(250)
    expect(hp(LADDER.h + 60)).toBe(250)
  })
  it('발 사이 0.5초, 6발 뒤 1.5초 재장전, R로 미리 재장전', () => {
    let s = one('revolver', { x: 8000 })
    expect(runEvents(run(s, 'revolver', [0, EV.shot, 0, 0]), SEED, 'revolver', [499, EV.shot, 0, 0])).toBeNull()
    for (let i = 0; i < 6; i++) s = run(s, 'revolver', [i * 500, EV.shot, 0, 0])
    expect(s.ammo).toBe(0)
    expect(runEvents(s, SEED, 'revolver', [3900, EV.shot, 0, 0])).toBeNull()
    s = run(s, 'revolver', [4000, EV.shot, 0, 0])
    expect(s.ammo).toBe(5)
    s = run(s, 'revolver', [4500, EV.reload, 0, 0, 6000, EV.tick, 0, 0])
    expect(s.ammo).toBe(6)
  })
  it('투사체: 움직이는 봇은 지금 자리를 쏘면 빗나가고 닿을 자리를 쏘면 맞는다', () => {
    for (const w of ['rifle', 'knife'] as const) {
      const s = one(w, { x: -3000, vx: 5500 })
      const t = 104
      const fly = (15_000 / WEAPONS[w].speed) * 1000
      const shot = (x: number) => run(s, w, [t, EV.shot, ...aim(s, t, x, CHEST, 15_000), 600, EV.tick, 0, 0]).hits
      const now = -3000 + 5.5 * t
      expect(shot(now + 5.5 * fly), w).toBe(1)
      expect(shot(now), w).toBe(0)
      expect(run(s, w, [t, EV.shot, ...aim(s, t, now + 5.5 * fly, CHEST, 15_000)]).hits, `${w} 닿기 전`).toBe(0)
    }
  })
  it('수를 채우면 다음 레벨, 10초 넘게 남기면 한 레벨 건너뛴다. 시간 초과는 한 레벨 아래, 두 번째에 끝', () => {
    const last = (left: number): Ladder => ({ ...one('revolver', { hp: 10 }), level: 5, kills: needOf(5, 'revolver') - 1, levelEnd: 100 + left })
    const kill = (s: Ladder) => run(s, 'revolver', [100, EV.shot, ...aim(s, 100, 0, CHEST, 15_000)])
    expect(kill(last(9000))).toMatchObject({ level: 6, cleared: 5, kills: 0, levelEnd: 30_100 })
    expect(kill(last(11_000))).toMatchObject({ level: 7, cleared: 5 })
    let s: Ladder = { ...one('revolver', { hp: 10 }), level: 5, levelEnd: 1000 }
    s = run(s, 'revolver', [1000, EV.tick, 0, 0])
    expect(s).toMatchObject({ level: 4, fails: 1, over: false })
    expect(s.bots[0].hp).toBe(LADDER.hp)
    expect(run(s, 'revolver', [31_100, EV.tick, 0, 0]).over).toBe(true)
  })
})

describe('레벨 도전 이동', () => {
  it('앞을 볼 때 W 앞, S 뒤, A 왼쪽, D 오른쪽이고 속도가 자료와 같다', () => {
    expect(moveVel(KEY.fwd, 0)).toEqual([0, 5500])
    expect(moveVel(KEY.back, 0)).toEqual([0, -4950])
    expect(moveVel(KEY.left, 0)[0]).toBe(-5500)
    expect(moveVel(KEY.right, 0)[0]).toBe(5500)
    expect(Math.hypot(...moveVel(KEY.fwd | KEY.right, 0))).toBeCloseTo(5500, -1)
    expect(moveVel(KEY.left | KEY.right, 0)).toEqual([0, 0])
  })
  it('오른쪽 45°를 보면 W는 오른쪽 앞, D는 오른쪽 뒤', () => {
    const [fx, fz] = moveVel(KEY.fwd, AIM_UNIT)
    expect(fx).toBeCloseTo(fz, -1)
    const [rx, rz] = moveVel(KEY.right, AIM_UNIT)
    expect(rx).toBeGreaterThan(0)
    expect(rz).toBeCloseTo(-rx, -1)
  })
  it('사건 시각부터 정확히 움직이고 범위에서 멈춘다', () => {
    let s = run(one('revolver'), 'revolver', [103, EV.move, 0, KEY.right])
    expect(eyeAt(s, 103)[0]).toBeCloseTo(0, 5)
    s = run(s, 'revolver', [303, EV.move, 0, 0])
    expect(eyeAt(s, 500)[0]).toBeCloseTo(1100, 0)
    s = run(s, 'revolver', [600, EV.move, 0, KEY.right, 3000, EV.tick, 0, 0])
    expect(s.px).toBe(LADDER.px)
  })
})

describe('레벨 도전 logic 연결', () => {
  const p = { seed: SEED, mode: 'ladder' as const, recoil: 'mid' as const, weapon: 'revolver' as const }
  const apply = (s: State, d: unknown) => logic.apply(p, s, { type: 'l', d: d as number[] }, ctx)
  it('잘못된 사건은 거절하고 다른 모드에서는 받지 않는다', () => {
    const s = logic.initState(p, ctx)
    for (const d of [[], [1, 2, 3], [-1, 3, 0, 0], [1.5, 3, 0, 0], [10, 3, 0, 0, 5, 3, 0, 0], [0, 9, 0, 0], [0, 0, 99_999, 0], [0, 1, 0, 16], 'x']) {
      expect(apply(s, d), JSON.stringify(d)).toEqual({ error: 'invalid_input' })
    }
    expect(logic.apply({ ...p, mode: 'flick' }, logic.initState({ ...p, mode: 'flick' }, ctx), { type: 'l', d: [0, 3, 0, 0] }, ctx)).toEqual({ error: 'invalid_input' })
    expect(logic.apply(p, s, { type: 'a', d: [0, 0, 1, 1] }, ctx)).toEqual({ error: 'invalid_input' })
  })
  it('시각을 잘게 나눠 진행해도 한꺼번에 진행한 것과 같다(화면과 플랫폼이 어긋나지 않는다)', () => {
    let a = initLadder(SEED, 'knife')
    for (let t = 0; t <= 20_000; t += 7) a = advance(a, SEED, 'knife', t)
    expect(a).toEqual(advance(initLadder(SEED, 'knife'), SEED, 'knife', 19_999))
  })
  it('가만히 있으면 두 번 시간 초과로 60초에 끝나고 0점. weapon이 없는 옛 문제도 읽는다', () => {
    const r = apply(logic.initState(p, ctx), [60_000, EV.tick, 0, 0])
    if ('error' in r) throw new Error(r.error)
    expect(r.state.done).toBe(true)
    expect(logic.score(r.state, ctx)).toBe(0)
    expect(logic.initState({ seed: SEED, mode: 'flick', recoil: 'mid' }, ctx).weapon).toBe('revolver')
  })
  it('같은 기록은 같은 점수', () => {
    expect(logic.score(playBot('ladder', SEED, 3), ctx)).toBe(logic.score(playBot('ladder', SEED, 3), ctx))
  })
})
