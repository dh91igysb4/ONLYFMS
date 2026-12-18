import { expect, test } from 'vitest'
import { ECON_CALIBRATION, ECON_CURVE } from '../economy.ts'
import { BUY_ORDER, bestSpot, purchasePrice, simulate } from './econSim.ts'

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

// 실측 보정(a)(b)는 econCalib.test.ts: 실측 당시 어종 표로 되돌려 재야 해서 파일(모듈 캐시)을 나눴다
