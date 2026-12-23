import { describe, expect, it } from 'vitest'
import { botAverage, REF } from './bots.ts'
import { WEAPON_IDS } from './constants.ts'

describe('aim-range 균형', () => {
  it('반동 단계마다 기준 봇 점수가 비슷하다(±15%)', () => {
    const mid = botAverage('spray', 10, 'mid')
    for (const lv of ['low', 'high'] as const) {
      const v = botAverage('spray', 10, lv)
      expect(Math.abs(v - mid) / mid, `${lv} ${v} vs ${mid}`).toBeLessThanOrEqual(0.15)
    }
  })
  it('레벨 도전은 무기마다 기준 봇 점수가 비슷하다(±15%)', () => {
    for (const w of WEAPON_IDS) {
      const v = botAverage('ladder', 40, 'mid', REF, w)
      expect(Math.abs(v - 500) / 500, `${w} ${v}`).toBeLessThanOrEqual(0.15)
    }
  })
  it('더 잘하는 봇이 모든 모드에서 점수가 높다', () => {
    const good = { ...REF, reactMs: 380, errDeg: 0.35, lagMs: 90, comp: 0.97 }
    for (const m of ['flick', 'strafe', 'lead', 'track', 'head', 'spray', 'ladder'] as const) {
      expect(botAverage(m, 6, 'mid', good), m).toBeGreaterThan(botAverage(m, 6) * 1.1)
    }
  })
})
