// 자유 플레이 골드 균형. 기준 플레이로 쉬지 않고 하면 시간당 econRate(0) ±20%.
// 기준 출처: 운영 실측이 아직 없다(공개 전). 한 판 60초 + 판 사이 10초 = 70초, 기준 점수 = 기준 봇(bots.ts REF) 평균 약 500점.
// 공개 1주 뒤 운영 DB의 실제 판 간격·평균 점수로 바꾸고, ±30% 넘게 벗어나면 수치 조정 PR(manifest·마이그레이션 함께).
import { describe, expect, it } from 'vitest'
import { FREE_AVG_PLAY_MAX, FREE_MIN_PLAY_SEC, FREE_PLAY_CAP_MAX, econRate, hourlyGold } from '../economy.ts'
import { botAverage } from './bots.ts'
import { MODES } from './constants.ts'
import { manifest } from './manifest.ts'

const AVG_SCORE = 500
const INTERVAL_SEC = 70
const round10 = (x: number) => Math.round(x / 10) * 10

describe('aim-range 자유 플레이 골드', () => {
  const g = manifest.gold!
  it('기준 플레이 시간당 골드가 econRate(0) ±20%', () => {
    const h = hourlyGold(AVG_SCORE, INTERVAL_SEC, g.perPoint)
    const ref = econRate(0)
    expect(Math.abs(h - ref) / ref, `${h}`).toBeLessThanOrEqual(0.2)
  })
  it('기준 한 판 < FREE_AVG_PLAY_MAX, playCap = 기준 한 판의 5배(10 단위), minPlaySec 공통값', () => {
    const one = Math.floor(AVG_SCORE * g.perPoint)
    expect(one).toBeLessThan(FREE_AVG_PLAY_MAX)
    expect(g.playCap).toBe(Math.min(round10(5 * one), FREE_PLAY_CAP_MAX))
    expect(g.minPlaySec).toBe(FREE_MIN_PLAY_SEC)
  })
  it('기준 봇의 모드별 평균 점수가 기준 점수 ±15%', () => {
    for (const m of MODES) {
      const avg = botAverage(m, 12)
      expect(Math.abs(avg - AVG_SCORE) / AVG_SCORE, `${m} ${avg}`).toBeLessThanOrEqual(0.15)
    }
  })
})
