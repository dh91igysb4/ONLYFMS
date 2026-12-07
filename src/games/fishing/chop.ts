// 숲 벌목(자원 역할 나누기 설계 docs/superpowers/specs/2026-12-07-resource-roles-design.md §4.1). 순수 모듈(서버·화면 공용).
// 숲 맵의 기존 나무 칸 가운데 정한 31그루를 사람마다 KST 하루 한 번 벤다. 그루당 나무 = 도끼 단계. 나무는 섬 재료(isle.mats.wood)라
// 섬을 고르기 전에는 벨 수 없다. 오늘 벤 나무 id는 세이브 isle.gathered(날짜·id 목록, 폐광 gathered와 같은 모양)에 둔다.
// 맵 모양(걷기)은 바꾸지 않는다: 벤 나무는 그루터기로 그리기만 하고 칸은 그대로 막혀 있다.
import type { IsleState } from './logic.ts'
import { MAT_CAP } from './isleEcon.ts'
import type { MapDef } from './map.ts'
import { FOREST } from './maps/forest.ts'
import { kstDayOf } from './stats.ts'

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

/** 오늘(KST) 벤 나무 id. 섬이 없거나 날짜가 지났으면 빈 목록(서버 chop과 같은 하루) */
export function choppedToday(isle: Pick<IsleState, 'gathered'> | null | undefined, now: number): readonly string[] {
  return isle && isle.gathered.day === kstDayOf(now) ? isle.gathered.ids : []
}

type Err = { error: string }
/** 나무 하나 베기: 오늘 처음이면 나무 +도끼 단계 */
export function chopTree(isle: IsleState | null, id: unknown, now: number): { isle: IsleState; n: number } | Err {
  if (!isle) return { error: 'no_isle' }
  if (!isChopTree(id)) return { error: 'bad_tree' }
  const day = kstDayOf(now)
  const ids = isle.gathered.day === day ? isle.gathered.ids : []
  if (ids.includes(id)) return { error: 'chopped' }
  const n = isle.tools.axe
  if (isle.mats.wood + n > MAT_CAP) return { error: 'mats_full' }
  return { isle: { ...isle, mats: { ...isle.mats, wood: isle.mats.wood + n }, gathered: { day, ids: [...ids, id] } }, n }
}

/** 숲 맵: 오늘 안 벤 벌목 나무만 nodes(나무 종류)로 붙인다. 같은 값이면 같은 객체 */
const MAPS = new Map<string, MapDef>()
export function forestMap(chopped: readonly string[] = []): MapDef {
  const left = CHOP_TREES.filter((t) => !chopped.includes(t.id))
  const k = left.map((t) => t.id).join(',')
  const hit = MAPS.get(k)
  if (hit) return hit
  const map: MapDef = {
    ...FOREST,
    nodes: left.map((t) => ({ ...t, kind: 'tree' as const })),
    stumps: CHOP_TREES.filter((t) => chopped.includes(t.id)).map(({ tx, ty }) => ({ tx, ty })),
  }
  if (MAPS.size > 64) MAPS.clear()
  MAPS.set(k, map)
  return map
}

