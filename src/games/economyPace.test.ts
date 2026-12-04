// 활동 한도 기준 진행 속도 검사 (밸리 경제 개편 설계 2026-12-03-valley-economy-design.md §8.2).
// 옛 사이트 하루 상한(softCap)은 없어지고 모든 수입이 활동 한도(allowance)를 받는다. 낚시 진행 날짜는 fishing/gold.test.ts가 econSim으로 잰다.
// 미니게임만 1시간 하면 기준 시간당 수입(econRate(0))의 ±20%를 번다: 대표 게임 ball-run의 실측 기준
// (운영 DB 2026-12-03, 간격 중앙값 20.7초, 평균 79.647점; ball-run/gold.test.ts와 같은 값).
import { describe, expect, it } from 'vitest'
import { applyAllowance, dailyAllowanceCharge, econRate, freeGold } from './economy.ts'
import { games } from './index.ts'
import { manifest as ballRun } from './ball-run/manifest.ts'

// ball-run/gold.test.ts의 AVG_SCORE·INTERVAL_SEC와 같은 값을 베낀 것이다(그 파일이 내보내지 않는다). 거기서 바뀌면 여기도 맞춘다.
const AVG_SCORE = 79.647
const INTERVAL_SEC = 20.7

describe('활동 한도 기준 미니게임 하루 1시간', () => {
  it('미니게임 1시간 수입은 기준 시간당 수입의 ±20%', () => {
    let allowance = dailyAllowanceCharge(0)
    let total = 0
    const plays = Math.floor(3600 / INTERVAL_SEC)
    for (let i = 0; i < plays; i++) {
      const r = freeGold(AVG_SCORE, ballRun.gold, 0, allowance, i === 0 ? null : INTERVAL_SEC)
      total += r.got
      allowance -= r.got
    }
    const ref = econRate(0)
    expect(Math.abs(total - ref) / ref, `${total} vs ${ref}`).toBeLessThanOrEqual(0.2)
  })
  it('미니게임은 한도를 넘은 몫을 받지 못한다(world는 절반)', () => {
    expect(applyAllowance(1000, 400, 'free')).toEqual({ got: 400, allowance: 0 })
    expect(applyAllowance(1000, 400, 'world')).toEqual({ got: 700, allowance: 0 })
  })
  it('지급하는 미니게임 판당 상한은 하루 충전량보다 훨씬 작다(한 판으로 한도를 다 채우지 못한다)', () => {
    for (const g of games) if (g.manifest.gold) expect(g.manifest.gold.playCap, g.manifest.id).toBeLessThan(econRate(0))
  })
})
