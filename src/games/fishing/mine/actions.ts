// 광산 행동의 순수 규칙(광산 설계 2026-12-04-mine-design.md, 계획 작업 3). 오류는 { error } 코드.
// 입력은 서버로 오는 JSON이라 모두 unknown으로 받아 검사한다. floorRocks는 층마다 메모하므로 층 검사를 먼저 한다.
import type { AreaId } from '../data.ts'
import type { IsleState } from '../logic.ts'
import { MAT_CAP, hasMats, minusMats, type Mats } from '../isleEcon.ts'
import { GEMS, GEM_CAP, GEM_IDS, MINE_FLOORS, REPAIR_WOOD, ROCK_MAT, drawGem, gemWeights, pickNeeded, rockYield, type GemId } from './data.ts'
import { kstDayOf as kstDay } from '../stats.ts'
import { floorRocks } from './floors.ts'
import { newMine, type MineState } from './state.ts'

type Err = { error: string }

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** 갱도 보수: 동굴이 열려 있고 나무가 있으면 한 번만 */
export function repair(isle: IsleState, mine: MineState | null, areas: readonly AreaId[]): { isle: IsleState; mine: MineState } | Err {
  if (mine !== null) return { error: 'already_repaired' }
  if (!areas.includes('cave')) return { error: 'need_cave' }
  const cost = { wood: REPAIR_WOOD, stone: 0, iron: 0 }
  if (!hasMats(isle.mats, cost)) return { error: 'not_enough_wood' }
  return { isle: { ...isle, mats: minusMats(isle.mats, cost) }, mine: newMine() }
}

/** 층 floor의 아래 사다리로 내려가 floor + 1층을 연다 */
export function descend(mine: MineState, isle: IsleState, floor: unknown): { mine: MineState } | Err {
  if (!isInt(floor) || floor < 1 || floor > Math.min(mine.deepest, MINE_FLOORS - 1)) return { error: 'bad_floor' }
  if (isle.tools.pick < pickNeeded(floor + 1)) return { error: 'need_pick' }
  return { mine: { ...mine, deepest: Math.max(mine.deepest, floor + 1) } }
}

/** 바위 하나 캐기. 재료 양은 rockYield(돌·버팀목·철 1개, 수정·금광석은 곡괭이 단계만큼), 보석은 1개(종류는 서버 난수) */
export function dig(
  mine: MineState, isle: IsleState, floor: unknown, id: unknown, now: number, rng: () => number,
): { mine: MineState; isle: IsleState; got: { mat: keyof Mats; n: number } | { gem: GemId } } | Err {
  if (!isInt(floor) || floor < 1 || floor > Math.min(mine.deepest, MINE_FLOORS)) return { error: 'bad_floor' }
  if (isle.tools.pick < pickNeeded(floor)) return { error: 'need_pick' }
  const rock = typeof id === 'string' ? floorRocks(floor).find((r) => r.id === id) : undefined
  if (!rock) return { error: 'bad_rock' }
  const day = kstDay(now)
  const ids = mine.gathered.day === day ? mine.gathered.ids : []
  if (ids.includes(rock.id)) return { error: 'gathered' }
  const gathered = { day, ids: [...ids, rock.id] }
  if (rock.kind === 'gem') {
    // 그 층에서 나올 수 있는 보석 중 하나라도 가득이면 뽑기 전에 거절한다(다시 시도해 종류를 고르거나 종류를 엿보지 못하게)
    const w = gemWeights(floor)
    if (GEM_IDS.some((g) => (w[g] ?? 0) > 0 && (mine.gems[g] ?? 0) >= GEM_CAP)) return { error: 'gems_full' }
    const gem = drawGem(floor, rng)
    const have = mine.gems[gem] ?? 0
    return { mine: { ...mine, gathered, gems: { ...mine.gems, [gem]: have + 1 } }, isle, got: { gem } }
  }
  const mat = ROCK_MAT[rock.kind]
  const n = rockYield(rock.kind, isle.tools.pick)
  if (isle.mats[mat] + n > MAT_CAP) return { error: 'mats_full' }
  return { mine: { ...mine, gathered }, isle: { ...isle, mats: { ...isle.mats, [mat]: isle.mats[mat] + n } }, got: { mat, n } }
}

/** 보석 묶음 값. items는 GemId → 양의 정수 객체(비어 있으면 안 된다) */
export function gemsQuote(mine: MineState, items: unknown): { pay: number } | Err {
  if (items === null || typeof items !== 'object' || Array.isArray(items)) return { error: 'bad_action' }
  const entries = Object.entries(items as Record<string, unknown>)
  if (entries.length === 0) return { error: 'bad_action' }
  let pay = 0
  for (const [k, n] of entries) {
    if (!(GEM_IDS as readonly string[]).includes(k) || !isInt(n) || n <= 0) return { error: 'bad_action' }
    if (n > (mine.gems[k as GemId] ?? 0)) return { error: 'not_enough_gems' }
    pay += GEMS[k as GemId].price * n
  }
  return { pay }
}

/** 보석 팔기. seen은 화면이 본 합계(다르면 price_mismatch) */
export function sellGems(mine: MineState, items: unknown, seen: unknown): { mine: MineState; pay: number } | Err {
  const q = gemsQuote(mine, items)
  if ('error' in q) return q
  if (seen !== q.pay) return { error: 'price_mismatch' }
  const gems: Partial<Record<GemId, number>> = { ...mine.gems }
  for (const [k, n] of Object.entries(items as Record<string, number>)) {
    const left = (gems[k as GemId] ?? 0) - n
    if (left > 0) gems[k as GemId] = left
    else delete gems[k as GemId]
  }
  return { mine: { ...mine, gems }, pay: q.pay }
}
