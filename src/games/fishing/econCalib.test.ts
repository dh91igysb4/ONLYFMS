import { afterAll, beforeAll, expect, test } from 'vitest'
import { ECON_CALIBRATION } from '../economy.ts'
import { SPECIES, TACKLES, type AreaId, type Species } from './data.ts'
import { bestSpot } from './econSim.ts'

/**
 * 실측(2026-12-03)은 제철 개편(logic v53) 전 어종 표에서 잰 값이다. 바뀐 어종을 그때 값으로 되돌리고 새 희귀 6종을 빼서
 * 시뮬레이션해야 같은 것을 비교한다. econSim은 어종 값을 모듈 안에 캐시하므로 이 파일은 시뮬레이션 전에 되돌린다.
 */
const BEFORE_V53: Record<string, { set?: Partial<Species>; drop?: (keyof Species)[] }> = {
  arowana: { set: { behavior: 'smooth' }, drop: ['seasons', 'boost'] },
  taimen: { set: { basePrice: 1500 }, drop: ['seasons', 'boost'] },
  arapaima: { set: { basePrice: 1250 }, drop: ['seasons', 'boost'] },
  lamprey: { set: { basePrice: 1300, hours: [20, 5] } },
  'horseshoe-crab': { set: { basePrice: 1030 }, drop: ['seasons', 'boost'] },
  'river-puffer': { set: { basePrice: 1080 }, drop: ['boost'] },
  hammerhead: { set: { basePrice: 910 }, drop: ['seasons', 'boost'] },
  mahi: { set: { basePrice: 980, hours: [6, 19] }, drop: ['weather', 'boost'] },
  sawshark: { set: { basePrice: 1350 }, drop: ['weather', 'boost'] },
  bluefin: { set: { basePrice: 1400 }, drop: ['seasons', 'boost'] },
  'giant-squid': { set: { basePrice: 1500, hours: [20, 5] } },
}
const NEW_V53 = ['discus', 'coho', 'bowfin', 'croaker', 'sailfish', 'striped-flounder']
const saved = SPECIES.map((s) => ({ ...s }))
beforeAll(() => {
  for (const [id, f] of Object.entries(BEFORE_V53)) {
    const s = SPECIES.find((x) => x.id === id)! as Record<string, unknown>
    for (const k of f.drop ?? []) delete s[k]
    Object.assign(s, f.set)
  }
  for (const id of NEW_V53) SPECIES.splice(SPECIES.findIndex((x) => x.id === id), 1)
})
afterAll(() => {
  SPECIES.length = 0
  SPECIES.push(...saved)
})

test('되돌린 어종 표에는 새 희귀가 없고 아로와나는 사계절 부드러움이다', () => {
  expect(SPECIES.some((s) => NEW_V53.includes(s.id))).toBe(false)
  const a = SPECIES.find((s) => s.id === 'arowana')!
  expect([a.behavior, a.seasons, a.boost]).toEqual(['smooth', undefined, undefined])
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
