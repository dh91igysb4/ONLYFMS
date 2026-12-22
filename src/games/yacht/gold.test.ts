import { describe, expect, it } from 'vitest'
import { econRate, FREE_AVG_PLAY_MAX, FREE_MIN_PLAY_SEC, FREE_PLAY_CAP_MAX, freeGold } from '../economy.ts'
import { SCORE_MAX } from './solo.ts'
import { soloManifest } from './soloManifest.ts'
import { intervalSec, simulateSolo, type Strategy } from './soloSim.ts'

// 출시 전 추정. 시드 1~10,000씩 4만 판, 2D와 3D 반반, 판 사이 10초. 간격 가정은 soloSim.ts.
// 기본 전략 203.92점(중앙 193, p95 334, p99 408), 96.06초, 217.95 JWD → 시간당 8,168.
// 운영 표본이 쌓이면 실제 판 간격·점수 분포로 다시 보정한다. 보상은 판마다 내린 뒤 합산한다.
const gold = soloManifest.gold!
const payout = (score: number) => freeGold(score, gold, 0, 100000, null).got
// VITE_YACHT_SIM=1 npm test -- src/games/yacht/gold.test.ts 로 전체 표본을 재현한다.
const n = import.meta.env.VITE_YACHT_SIM === '1' ? 10000 : 512

function sample(strategy: Strategy) {
  const games = Array.from({ length: n }, (_, i) => simulateSolo(i + 1, strategy))
  const amount = games.reduce((sum, g) => sum + payout(g.score), 0)
  const seconds = (motion: boolean, pause = 10) => games.reduce((sum, g) => sum + intervalSec(g, motion, pause), 0)
  const total = (seconds(false) + seconds(true)) / 2
  const stats = {
    mean: games.reduce((sum, g) => sum + g.score, 0) / n,
    perGame: amount / n,
    interval: total / n,
    hourly: amount * 3600 / total,
    hourly2D: amount * 3600 / seconds(false),
    hourly3D: amount * 3600 / seconds(true),
    immediate2D: amount * 3600 / seconds(false, 0),
  }
  if (n === 10000) {
    const sorted = games.map(g => g.score).sort((a, b) => a - b)
    console.table([{ strategy, n, ...stats, median: sorted[5000], p95: sorted[9500], p99: sorted[9900] }])
  }
  return stats
}

describe('요트 다이스 자유 플레이 JWD', () => {
  it('일반 전략은 그래픽 모드별로도 시간당 기준의 ±20% 이내다', () => {
    const ref = sample('regular')
    expect(Math.abs(ref.mean - 204)).toBeLessThan(10)
    expect(Math.abs(ref.interval - 96)).toBeLessThan(5)
    for (const rate of [ref.hourly, ref.hourly2D, ref.hourly3D, sample('upper').hourly]) {
      expect(Math.abs(rate / econRate(0) - 1)).toBeLessThanOrEqual(0.2)
    }
    expect(ref.perGame).toBeLessThan(FREE_AVG_PLAY_MAX)
    expect(gold.playCap).toBe(Math.min(Math.round(218 * 5 / 10) * 10, FREE_PLAY_CAP_MAX))
    expect(gold.minPlaySec).toBe(FREE_MIN_PLAY_SEC)
  }, 30000)
  it('한 번만 굴리고 바로 채점하는 2D 연속 플레이도 기준의 120%를 넘지 않는다', () => {
    for (const strategy of ['first', 'quick'] as const) {
      expect(sample(strategy).immediate2D).toBeLessThanOrEqual(1.2 * econRate(0))
    }
  }, 30000)
  it('추가 요트가 겹쳐도 지급액은 완만하게 증가하며 SQL과 일치한다', () => {
    expect([0, 100, 200, 300, 400, 600, SCORE_MAX].map(payout)).toEqual([0, 49, 224, 345, 398, 432, 447])
    const all = Array.from({ length: SCORE_MAX + 1 }, (_, i) => payout(i))
    expect(all.every((amount, i) => i === 0 || amount >= all[i - 1])).toBe(true)
    expect(payout(SCORE_MAX)).toBeLessThan(2 * payout(200))
    expect(freeGold(200, gold, 0, 100, 3)).toEqual({ asked: 224, got: 100 })
    expect(freeGold(200, gold, 0, 500, 2)).toEqual({ asked: 0, got: 0 })
  })
})
