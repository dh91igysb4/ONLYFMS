// 숲 벌목(자원 역할 나누기 설계 docs/superpowers/specs/2026-12-07-resource-roles-design.md §4.1). 순수 모듈(서버·화면 공용).
// v51: 숲 맵의 기존 나무 칸 가운데 정한 31그루가 KST 날짜마다 하나씩 돌아가며 켜지고(treeOfDay), 그 나무에서 하루 한 번
// 벌목 미니게임(chopGame.ts)을 해 벤 횟수만큼 나무를 받는다. 나무는 섬 재료(isle.mats.wood)라 섬을 고르기 전에는 벨 수 없다.
// 벤 나무 id는 세이브 isle.gathered(날짜·id 목록, 폐광 gathered와 같은 모양)에 둔다.
// 맵 모양(걷기)은 바꾸지 않는다: 벤 나무는 그루터기로 그리기만 하고 칸은 그대로 막혀 있다.
import type { IsleState } from './logic.ts'
import { MAT_CAP } from './isleEcon.ts'
import type { MapDef } from './map.ts'
import { FOREST } from './maps/forest.ts'
import { kstDayOf } from './stats.ts'
import { dayNumber, replayChop, woodFor } from './chopGame.ts'

export type ChopTree = { id: string; tx: number; ty: number }

/**
 * 벌목 나무(고정 목록, id t0…). 숲 맵 나무 칸 가운데 걸어서 닿는 칸 옆에 있고 옆 나무 칸이 하나 이하인(오솔길·빈터에 홀로 선)
 * 나무를 위→아래, 왼쪽→오른쪽으로 골랐다(맵 가장자리 칸은 뺐다). chop.test.ts가 나무 칸·닿는 옆 칸을 지킨다.
 */
const SPOTS: readonly (readonly [number, number])[] = [
  [16, 5], [32, 5], [30, 6], [37, 6], [16, 7], [29, 7], [32, 7], [36, 7], [31, 9], [11, 11], [14, 11],
  [15, 12], [18, 12], [5, 13], [15, 14], [21, 14], [7, 15], [26, 15], [28, 15], [10, 16], [14, 17],
  [12, 20], [15, 21], [18, 21], [6, 24], [6, 26], [39, 26], [41, 26], [20, 28], [9, 31], [41, 32],
]
export const CHOP_TREES: readonly ChopTree[] = SPOTS.map(([tx, ty], i) => ({ id: `t${i}`, tx, ty }))
const IDS = new Set(CHOP_TREES.map((t) => t.id))
export const isChopTree = (id: unknown): id is string => typeof id === 'string' && IDS.has(id)

/** 그날(KST 'YYYY-MM-DD')의 나무: 31그루가 날짜 번호 순서로 돌아간다(모두에게 같은 나무) */
export const treeOfDay = (day: string): ChopTree => CHOP_TREES[((dayNumber(day) % CHOP_TREES.length) + CHOP_TREES.length) % CHOP_TREES.length]
/** 벌목 미니게임 가지 씨앗(그날 날짜 번호) */
export const chopSeed = (day: string): number => dayNumber(day)
/** 자정 직전에 시작한 판을 자정 뒤에 보내도 받아 주는 여유(ms) */
export const CHOP_GRACE_MS = 2 * 60_000

/** 오늘(KST) 벤 나무 id. 섬이 없거나 날짜가 지났으면 빈 목록(서버 chop과 같은 하루) */
export function choppedToday(isle: Pick<IsleState, 'gathered'> | null | undefined, now: number): readonly string[] {
  return isle && isle.gathered.day === kstDayOf(now) ? isle.gathered.ids : []
}

type Err = { error: string }
export type ChopOk = { isle: IsleState; n: number; base: number; cuts: number; misses: number }
/**
 * 오늘의 나무 베기(v51): 입력 기록을 다시 돌려 벤 횟수 → 기본 나무(woodFor) × 도끼 단계. 그 나무 날짜에 한 번만.
 * 나무 칸이 가득 차 넘친 몫은 버린다(판을 다 하고 오류를 내지 않는다). 자정 직전 시작한 판은 CHOP_GRACE_MS 안에 어제 나무로 받는다.
 */
export function chopTree(isle: IsleState | null, id: unknown, log: unknown, now: number): ChopOk | Err {
  if (!isle) return { error: 'no_isle' }
  if (!isChopTree(id)) return { error: 'bad_tree' }
  const today = kstDayOf(now)
  const before = kstDayOf(now - CHOP_GRACE_MS)
  const day = treeOfDay(today).id === id ? today : treeOfDay(before).id === id ? before : null
  if (!day) return { error: 'not_today' }
  if (isle.gathered.day === day && isle.gathered.ids.length > 0) return { error: 'chopped' }
  const sim = replayChop(chopSeed(day), log)
  if (!sim) return { error: 'bad_log' }
  const base = woodFor(sim.cuts)
  const n = Math.max(0, Math.min(base * isle.tools.axe, MAT_CAP - isle.mats.wood))
  return {
    isle: { ...isle, mats: { ...isle.mats, wood: isle.mats.wood + n }, gathered: { day, ids: [id] } },
    n, base, cuts: sim.cuts, misses: sim.misses,
  }
}

/** 숲 맵: 그날의 나무만 nodes(안 벴으면)나 stumps(벴으면)로 붙인다. 나머지 30그루는 보통 나무 칸. 같은 값이면 같은 객체 */
const MAPS = new Map<string, MapDef>()
export function forestMap(day: string, chopped: readonly string[] = []): MapDef {
  const tree = treeOfDay(day)
  const done = chopped.includes(tree.id)
  const k = `${tree.id}:${done ? 1 : 0}`
  const hit = MAPS.get(k)
  if (hit) return hit
  const map: MapDef = {
    ...FOREST,
    nodes: done ? [] : [{ ...tree, kind: 'tree' as const }],
    stumps: done ? [{ tx: tree.tx, ty: tree.ty }] : [],
  }
  if (MAPS.size > 64) MAPS.clear()
  MAPS.set(k, map)
  return map
}
