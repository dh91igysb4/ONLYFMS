import { describe, expect, it } from 'vitest'
import { CHOP_GAME, advance, branchAt, energyOf, newChopSim, press, replayChop, woodFor, type Side } from './chopGame.ts'

const SEED = 20_000
/** 일정한 간격(ms)으로 맞는 쪽만 누르는 기록. wrongEvery번째마다 일부러 틀린다 */
function steady(gap: (t: number) => number, wrongEvery = 0): number[] {
  const log: number[] = []
  let s = newChopSim()
  let t = 0
  let i = 0
  while (t < CHOP_GAME.durationMs) {
    t += gap(t)
    const right = (1 - branchAt(SEED, s.cuts)) as Side
    const side = wrongEvery && ++i % wrongEvery === 0 ? ((1 - right) as Side) : right
    log.push(t, side)
    s = press(s, SEED, t, side)
    if (s.over) break
  }
  return log
}

describe('벌목 미니게임 규칙', () => {
  it('가지는 왼쪽·오른쪽 둘 다 고루 나오고 씨앗이 같으면 같다', () => {
    const n = Array.from({ length: 2000 }, (_, k) => branchAt(SEED, k)).filter((x) => x === 1).length
    expect(n).toBeGreaterThan(900)
    expect(n).toBeLessThan(1100)
    expect(branchAt(SEED, 7)).toBe(branchAt(SEED, 7))
    expect(Array.from({ length: 40 }, (_, k) => branchAt(SEED, k))).not.toEqual(Array.from({ length: 40 }, (_, k) => branchAt(SEED + 1, k)))
  })
  it('맞는 쪽은 횟수 +1·기력 참, 틀리면 0.5초 멈칫(입력 무시)하고 끝나지 않는다', () => {
    const right = (1 - branchAt(SEED, 0)) as Side
    let s = press(newChopSim(), SEED, 1000, right)
    expect(s.cuts).toBe(1)
    const wrong = branchAt(SEED, 1)
    s = press(s, SEED, 1200, wrong)
    expect(s).toMatchObject({ cuts: 1, misses: 1, over: false, stunUntil: 1700 })
    expect(press(s, SEED, 1650, (1 - wrong) as Side).cuts).toBe(1)
    expect(press(s, SEED, 1700, (1 - wrong) as Side).cuts).toBe(2)
  })
  it('70ms 안의 두 번째 입력은 무시', () => {
    const r0 = (1 - branchAt(SEED, 0)) as Side
    const s = press(newChopSim(), SEED, 500, r0)
    expect(press(s, SEED, 560, (1 - branchAt(SEED, 1)) as Side).cuts).toBe(1)
    expect(press(s, SEED, 570, (1 - branchAt(SEED, 1)) as Side).cuts).toBe(2)
  })
  it('아무것도 안 하면 기력이 바닥나 끝난다(처음 꽉 찬 막대는 약 8초)', () => {
    expect(advance(newChopSim(), 8000).over).toBe(false)
    expect(advance(newChopSim(), 8500).over).toBe(true)
    expect(energyOf(newChopSim())).toBe(1)
  })
  it('30초가 지나면 끝나고 그 뒤 입력은 무시', () => {
    const log = steady(() => 100)
    const s = replayChop(SEED, [...log, 31_000, 0, 32_000, 1])!
    expect(s.over).toBe(true)
    expect(s.t).toBe(CHOP_GAME.durationMs)
    expect(s.cuts).toBe(replayChop(SEED, log)!.cuts)
  })
  it('보상: 100번 = 35개(상한), 85번 = 29개, 0번 = 0개', () => {
    expect(woodFor(100)).toBe(35)
    expect(woodFor(250)).toBe(35)
    expect(woodFor(85)).toBe(29)
    expect(woodFor(0)).toBe(0)
  })
  it('속도별 결과: 초당 2.5번은 25초쯤 지쳐 약 21개, 초당 3번은 거의 끝까지 약 30개, 초당 3.5번 실수 없으면 만점', () => {
    const slow = replayChop(SEED, steady(() => 400))!
    expect(slow.t).toBeLessThan(26_000)
    expect(woodFor(slow.cuts)).toBeGreaterThanOrEqual(19)
    expect(woodFor(slow.cuts)).toBeLessThanOrEqual(23)
    const mid = replayChop(SEED, steady(() => 333))!
    expect(woodFor(mid.cuts)).toBeGreaterThanOrEqual(28)
    expect(woodFor(mid.cuts)).toBeLessThanOrEqual(32)
    const fast = replayChop(SEED, steady(() => 285))!
    expect(fast.e).toBeGreaterThan(0)
    expect(woodFor(fast.cuts)).toBe(35)
    // 실수가 섞이면 덜 받는다
    expect(replayChop(SEED, steady(() => 333, 8))!.cuts).toBeLessThan(mid.cuts)
  })
  it('기록 형식 검사: 홀수 길이·줄어드는 시각·정수 아님·모르는 쪽·너무 긴 기록은 null', () => {
    expect(replayChop(SEED, [100])).toBeNull()
    expect(replayChop(SEED, [200, 0, 100, 1])).toBeNull()
    expect(replayChop(SEED, [100.5, 0])).toBeNull()
    expect(replayChop(SEED, [100, 2])).toBeNull()
    expect(replayChop(SEED, ['100', 0])).toBeNull()
    expect(replayChop(SEED, 'x')).toBeNull()
    expect(replayChop(SEED, new Array((CHOP_GAME.maxInputs + 1) * 2).fill(0))).toBeNull()
    expect(replayChop(SEED, [])!.cuts).toBe(0)
  })
})
