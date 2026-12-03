import { expect, test } from 'vitest'
import { ECON_CALIBRATION, ECON_CURVE } from '../economy.ts'
import { TACKLES } from './data.ts'
import { BUY_ORDER, bestSpot, purchasePrice, simulate } from './econSim.ts'
import type { AreaId } from './data.ts'

const round10 = (n: number) => Math.round(n / 10) * 10

test('ECON_CURVE는 simulate(BUY_ORDER)에서 만든 곡선과 같다 (설계 §5.1)', () => {
  const pts: [number, number][] = [[0, round10(bestSpot(['village', 'river', 'forest'], 1, 1, []).income * ECON_CALIBRATION)]]
  let invest = 0
  const ms = simulate(BUY_ORDER)
  BUY_ORDER.forEach((p, i) => {
    invest += purchasePrice(p)
    const point: [number, number] = [invest, round10(ms[i].incomeAfter * ECON_CALIBRATION)]
    // 같은 투자액 점은 마지막 값을 남긴다
    if (pts[pts.length - 1][0] === point[0]) pts[pts.length - 1] = point
    else pts.push(point)
  })
  expect(ECON_CURVE).toEqual(pts)
})

// 설계 §9.1 실측(운영 DB, 2026-12-03): 계정 장비·지역과 판매 수입/시간
const ALL_TACKLES = TACKLES.map((t) => t.id)
const BASE = ['village', 'river', 'forest', 'hall', 'isle', 'home', 'lake'] as const
const OBSERVED = [
  { who: '백골·산정', rod: 5, bag: 3, areas: [...BASE, 'cave', 'island', 'tideflat', 'swamp', 'summit'], observed: 71_000 },
  { who: '명장·늪지', rod: 4, bag: 3, areas: [...BASE, 'island', 'cave', 'tideflat', 'swamp'], observed: 72_000 },
  { who: '명장·산정', rod: 4, bag: 3, areas: [...BASE, 'cave', 'island', 'tideflat', 'swamp', 'summit'], observed: 100_000 },
] as const

// 0.65는 계정 평균에 맞춘 값이지 계정별 한계가 아니다: (a) 평균 보정 비율, (b) 계정별 ±30%
const simIncome = (o: (typeof OBSERVED)[number]) => bestSpot(o.areas as readonly AreaId[], o.rod, o.bag, ALL_TACKLES).income

test('실측 보정 (a): 실측/시뮬레이션 비율의 평균이 ECON_CALIBRATION ± 0.05', () => {
  const ratios = OBSERVED.map((o) => o.observed / simIncome(o))
  const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length
  expect(mean, `ratios=${ratios.join(',')}`).toBeGreaterThanOrEqual(ECON_CALIBRATION - 0.05)
  expect(mean).toBeLessThanOrEqual(ECON_CALIBRATION + 0.05)
})

test.each(OBSERVED)('실측 보정 (b): $who 시뮬레이션 × ECON_CALIBRATION이 실측의 ±30%', (o) => {
  const sim = simIncome(o) * ECON_CALIBRATION
  expect(sim, `sim=${sim} observed=${o.observed}`).toBeGreaterThanOrEqual(o.observed * 0.7)
  expect(sim).toBeLessThanOrEqual(o.observed * 1.3)
})
