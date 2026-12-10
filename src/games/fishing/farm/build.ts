// 농장 시설 짓기 규칙(개인 농장 설계 2026-12-04 §4.4). 순수 함수만 — logic.ts를 import하지 않는다.
// 실패하면 { error }를 돌려주고 받은 값은 건드리지 않는다. JWD(지갑)는 부르는 쪽이 확인·차감한다.
import { BED_SIZE, BEDS_PER_STEP, FACILITIES, type FacilityId } from './data.ts'
import { MAT_VALUE } from '../invest.ts'
import type { Mats } from '../isleEcon.ts'
import type { FarmState } from './state.ts'

export type BuildError = 'built' | 'needs' | 'harvest_days' | 'price_mismatch' | 'not_enough_mats'

export const facilityOf = (id: FacilityId) => FACILITIES.find((f) => f.id === id)

/**
 * 지을 수 있는지. 거절 순서: built → needs → harvest_days → (seen이 있으면) price_mismatch → not_enough_mats.
 * seen은 화면이 본 시설 JWD. 지갑 부족은 여기서 보지 않는다.
 */
export function canBuild(farm: FarmState, isle: { mats: Mats }, id: FacilityId, seen?: number): { ok: true } | { error: BuildError } {
  const f = facilityOf(id)
  if (!f) return { error: 'needs' }
  if (farm.built.includes(id)) return { error: 'built' }
  if (!f.needs.every((n) => farm.built.includes(n))) return { error: 'needs' }
  if (farm.harvestDays < f.harvestDays) return { error: 'harvest_days' }
  if (seen !== undefined && seen !== f.gold) return { error: 'price_mismatch' }
  if (isle.mats.wood < f.wood || isle.mats.stone < f.stone || isle.mats.iron < f.iron) return { error: 'not_enough_mats' }
  return { ok: true }
}

/** 재료를 차감하고 시설을 더한다. 밭 확장(field12·field18)은 이랑 BEDS_PER_STEP줄의 빈 칸을 덧붙인다. canBuild가 ok일 때만 부른다 */
export function build<I extends { mats: Mats }>(farm: FarmState, isle: I, id: FacilityId): { farm: FarmState; isle: I } {
  const f = facilityOf(id)!
  const grow = id === 'field12' || id === 'field18'
  return {
    farm: {
      ...farm,
      built: [...farm.built, id],
      plots: grow ? [...farm.plots, ...Array.from({ length: BED_SIZE * BEDS_PER_STEP }, () => null)] : farm.plots,
    },
    isle: { ...isle, mats: { ...isle.mats, wood: isle.mats.wood - f.wood, stone: isle.mats.stone - f.stone, iron: isle.mats.iron - f.iron } },
  }
}

/** 지은 시설의 투자액: 시설마다 JWD + 재료 × MAT_VALUE. 지은 시설은 없어지지 않아 줄지 않는다 */
export function farmInvest(farm: FarmState): number {
  let sum = 0
  for (const id of farm.built) {
    const f = facilityOf(id)
    if (f) sum += f.gold + f.wood * MAT_VALUE.wood + f.stone * MAT_VALUE.stone + f.iron * MAT_VALUE.iron
  }
  return sum
}
