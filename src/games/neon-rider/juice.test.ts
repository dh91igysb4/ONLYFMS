import { describe, expect, it } from 'vitest'
import { addDip, addTrauma, feelOffset, landingTier, newFeel, popScale } from './juice.ts'

describe('화면 반응(juice)', () => {
  it('trauma는 쌓이고 1에서 멈추며, 실제 시간으로 줄어 정확히 0으로 돌아온다', () => {
    const f = newFeel()
    addTrauma(f, 0.75)
    addTrauma(f, 0.75) // 30 ms 뒤 두 번째 사건: 덮지 않고 더한다
    expect(f.trauma).toBe(1)
    let off = { x: 1, y: 1 }
    for (let k = 0; k < 60; k++) off = feelOffset(f, 1 / 60, k * 16, 0.12) // 1 / 감쇠(1.8) ≈ 0.56 s 안
    expect(f.trauma).toBe(0)
    expect(off).toEqual({ x: 0, y: 0 })
  })

  it('착지 눌림은 아래로 눌렀다가 정확히 제자리로 온다', () => {
    const f = newFeel()
    addDip(f, 0.07, 1000)
    expect(feelOffset(f, 0, 1000, 0.12).y).toBeCloseTo(0.07)
    expect(feelOffset(f, 0, 1100, 0.12).y).toBeGreaterThan(0)
    addDip(f, 0.01, 1100) // 진행 중인 더 큰 눌림을 작은 눌림이 덮지 않는다
    expect(feelOffset(f, 0, 1100, 0.12).y).toBeGreaterThan(0.01)
    expect(feelOffset(f, 0, 1400, 0.12)).toEqual({ x: 0, y: 0 })
  })

  it('곡선 마루의 짧은 뜀에는 반응하지 않는다', () => {
    expect(landingTier(3)).toBe(0)
    expect(landingTier(30)).toBe(1)
    expect(landingTier(76)).toBe(2)
  })

  it('팝은 튀었다가 정확히 1로 끝난다', () => {
    expect(popScale(0, 0)).toBeGreaterThan(1)
    expect(popScale(0, 120)).toBeGreaterThan(1)
    expect(popScale(0, 240)).toBe(1)
    expect(popScale(-Infinity, 0)).toBe(1)
  })
})
