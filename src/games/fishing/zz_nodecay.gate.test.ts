import { it } from 'vitest'
import { ECON_CALIBRATION } from '/home/claude/onlyfms/src/games/economy.ts'
import { BUY_ORDER, simulate } from '/home/claude/onlyfms/src/games/fishing/econSim.ts'
it('x', () => {
  const none = [[Infinity, 100]] as const
  for (const h of [1, 2, 3, 5, 10]) {
    const r = (decay: any, allowance: boolean) => simulate(BUY_ORDER, { hoursPerDay: h, incomeScale: ECON_CALIBRATION, ...(decay ? { decay } : {}), ...(allowance ? { allowance: true as const } : {}) }).at(-1)!.atDay.toFixed(1)
    console.log(`${h}h  감쇠+한도 ${r(null, true)}  감쇠없음+한도 ${r(none, true)}  감쇠없음+한도없음 ${r(none, false)}`)
  }
}, 900000)
