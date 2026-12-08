// 낚시 투자액(밸리 경제 설계 docs/superpowers/specs/2026-12-03-valley-economy-design.md §5.2).
// 영구로 남는 것(장비·해금·섬 시설·농장 시설·도전과제)만 JWD로 더한다. 순수 모듈.
import { BAGS, CHALLENGES, FRIDGES, RODS, TACKLES, UNLOCKS } from './data.ts'
import { HOUSE_MAX, TOOL_IDS, clearCost, houseCost, toolCost, MAT_KEYS, type Cost, type MatCost, type Mats } from './isleEcon.ts'
import type { State } from './logic.ts'
import { farmInvest } from './farm/build.ts'
import { REPAIR_WOOD } from './mine/data.ts'

/**
 * 재료 하나의 JWD 환산(설계 §5.2는 "모으는 시간 × econRate(0)"). 숲 벌목·폐광 캐기(chop.ts·mine/actions.ts)는 칸마다 하루 한 번
 * 정해진 양을 얻는 방식이라 시간 모델(행동당 걸리는 시간)이 코드에 없다. 그래서 시간으로 도출하지 못하고 고정값을 쓴다:
 * 나무 100, 돌 150, 철 400, 수정 800, 금광석 1,200 (철은 곡괭이 2단계 이상이 닿는 드문 자원이라 가장 비싸게).
 */
export const MAT_VALUE: Readonly<Mats> = { wood: 100, stone: 150, iron: 400, crystal: 800, goldOre: 1200 }

/**
 * 도전과제 1%의 JWD 환산. 예전 열 개 합 최대 보너스는 400%(×5)였다. 그 몫이 진행 배율에서 같은 크기가 되도록,
 * I* = econRate(I*) >= 5 × econRate(0) = 40,900인 가장 작은 투자(곡선 [36,800 → 38,570]·[41,800 → 41,630] 구간 보간, I* ≈ 40,608)로 두고
 * round10(I* / Σ freeBonusPct(=400)) = round10(101.5) = 100. 열 개를 다 깨면 40,000 JWD어치(≈ I*)다. invest.test.ts가 곡선에서 다시 구해 지킨다.
 */
export const CHALLENGE_VALUE_PER_PCT = 100

const matsWorth = (m: MatCost) => MAT_KEYS.reduce((a, k) => a + (m[k] ?? 0) * MAT_VALUE[k], 0)
const costWorth = (c: Cost) => c.gold + matsWorth(c)

/** 이 세이브의 투자액(0 이상 정수 JWD). 모든 항목이 영구라 줄지 않는다 */
export function econInvest(state: State): number {
  let sum = 0
  for (const r of RODS) if (r.tier >= 2 && r.tier <= state.rodTier) sum += r.price
  for (const b of BAGS) if (b.tier >= 2 && b.tier <= state.bagTier) sum += b.price
  for (const f of FRIDGES) if (f.tier >= 2 && f.tier <= (state.fridgeTier ?? 1)) sum += f.price
  for (const t of TACKLES) if (state.tackles.includes(t.id)) sum += t.price
  for (const [area, u] of Object.entries(UNLOCKS)) if (u && (state.areas as string[]).includes(area)) sum += u.price
  const isle = state.isle
  if (isle) {
    for (let k = 1; k <= isle.cleared; k++) sum += costWorth(clearCost(k))
    for (const id of TOOL_IDS) {
      for (let tier = 2; tier <= isle.tools[id]; tier++) {
        const c = toolCost(tier)
        if (c) sum += costWorth(c)
      }
    }
    for (let n = 1; n <= Math.min(isle.house, HOUSE_MAX); n++) sum += costWorth(houseCost(n))
  }
  for (const c of CHALLENGES) if (state.challenges[c.id]?.done === true) sum += c.freeBonusPct * CHALLENGE_VALUE_PER_PCT
  if (state.farm) sum += farmInvest(state.farm)
  if (state.mine !== null) sum += REPAIR_WOOD * MAT_VALUE.wood
  return Math.max(0, Math.floor(sum))
}
