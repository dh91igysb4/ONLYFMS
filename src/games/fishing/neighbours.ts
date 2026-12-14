// 돌려 보는 시점에서 맵 끝 너머로 보이는 이웃 맵(화면 전용, 순수 모듈).
// 가장자리 출구(edge)와 이웃 맵의 맞은편 출구를 맞대어 이웃 맵의 자리(월드 px 오프셋)를 정한다.
// 이웃의 이웃은 그리지 않는다(맵끼리 자리가 전체로는 맞지 않을 수 있다).
import { STATIC_DYNAMIC, TILE, isWalkable, tileOf, type Exit, type MapDef, type MapDynamic, type Opened, type Vec } from './map.ts'
import { FEET, MAX_SUBSTEP_PX, feetBlocked } from './walk.ts'
import type { AreaId } from './data.ts'
import { MAPS } from './maps/index.ts'

export type Neighbour = { map: MapDef; ox: number; oy: number }
export type GroundBox = { x: number; y: number; w: number; h: number }

const OPP = { n: 's', s: 'n', e: 'w', w: 'e' } as const
const cache = new Map<string, readonly Neighbour[]>()

export function neighboursOf(map: MapDef): readonly Neighbour[] {
  const hit = cache.get(map.id)
  if (hit && MAPS[map.id as keyof typeof MAPS] === map) return hit
  const out: Neighbour[] = []
  for (const e of map.exits) {
    if (!('edge' in e) || e.far) continue
    const nb = MAPS[e.target]
    if (!nb || nb === map) continue
    const back = nb.exits.find((b) => 'edge' in b && b.edge === OPP[e.edge] && b.target === map.id)
    if (!back || !('edge' in back)) continue
    const along = (e.from - back.from) * TILE
    if (e.edge === 'n') out.push({ map: nb, ox: along, oy: -nb.h * TILE })
    else if (e.edge === 's') out.push({ map: nb, ox: along, oy: map.h * TILE })
    else if (e.edge === 'w') out.push({ map: nb, ox: -nb.w * TILE, oy: along })
    else out.push({ map: nb, ox: map.w * TILE, oy: along })
  }
  // 운영 맵(등록부의 맵)일 때만 기억한다(내 섬처럼 세이브로 만든 맵은 매번 같은 id라도 모양이 다르다)
  if (MAPS[map.id as keyof typeof MAPS] === map) cache.set(map.id, out)
  return out
}

/** 카메라가 보여도 되는 땅: 이 맵과 이웃 맵들의 사각형(월드 px) */
export function viewBounds(map: MapDef): GroundBox[] {
  return [{ x: 0, y: 0, w: map.w * TILE, h: map.h * TILE }, ...neighboursOf(map).map((n) => ({ x: n.ox, y: n.oy, w: n.map.w * TILE, h: n.map.h * TILE }))]
}

/** 이 출구가 이웃 맵과 한 장처럼 이어진 변인가(맞은편 출구가 있는 가장자리 출구) */
export function isSeam(map: MapDef, exit: Exit): boolean {
  return 'edge' in exit && neighboursOf(map).some((n) => n.map.id === exit.target)
}

/**
 * 한 장처럼 이어 걷기: 발이 이어진 변 끝에 닿은 채 그 바깥쪽으로 걸으면 이웃 맵의 같은 자리(맞닿은 칸)로 옮긴다.
 * 옮길 자리에 설 수 없으면 null(그 자리는 그냥 막힌다). 페이드 없이 화면이 이어지도록 월드 위치는 그대로다(맵 끝 발 반 폭만큼만 넘는다).
 */
export function seamAt(map: MapDef, pos: Vec, input: { x: number; y: number }, opened: Opened, dyn: MapDynamic = STATIC_DYNAMIC): { target: AreaId; pos: Vec } | null {
  const W = map.w * TILE
  const H = map.h * TILE
  // 걸음은 한 번에 최대 MAX_SUBSTEP_PX씩 나아가므로, 변 끝까지 그만큼 안 남았으면 닿은 것으로 본다(맵 밖으로 나가는 걸음은 막혀 변에 딱 붙지 못한다)
  const touch = MAX_SUBSTEP_PX
  const edge = pos.y - FEET.h / 2 <= touch && input.y < 0 ? 'n'
    : pos.y + FEET.h / 2 >= H - touch && input.y > 0 ? 's'
      : pos.x - FEET.w / 2 <= touch && input.x < 0 ? 'w'
        : pos.x + FEET.w / 2 >= W - touch && input.x > 0 ? 'e' : null
  if (!edge) return null
  // 변 끝까지 이 맵 안에서 막힘 없이 갈 수 있어야 한다(남은 틈이 나무·벽 때문이면 넘어가지 않는다)
  const eps0 = 0.01
  const ex = edge === 'w' ? FEET.w / 2 + eps0 : edge === 'e' ? W - FEET.w / 2 - eps0 : pos.x
  const ey = edge === 'n' ? FEET.h / 2 + eps0 : edge === 's' ? H - FEET.h / 2 - eps0 : pos.y
  if (feetBlocked(map, ex, ey, opened, dyn)) return null
  // 맞닿은 변 어디서든(출구 칸 범위와 상관없이) 그 변으로 이어진 이웃 맵, 안 연 지역이면 막힌다
  const nb = neighboursOf(map).find((n) => opened.has(n.map.id as AreaId) && (edge === 'n' ? n.oy + n.map.h * TILE <= 0 : edge === 's' ? n.oy >= H : edge === 'w' ? n.ox + n.map.w * TILE <= 0 : n.ox >= W))
  if (!nb) return null
  const nw = nb.map.w * TILE
  const nh = nb.map.h * TILE
  const eps = 0.01
  let x = pos.x - nb.ox
  let y = pos.y - nb.oy
  if (edge === 'n') y = nh - FEET.h / 2 - eps
  else if (edge === 's') y = FEET.h / 2 + eps
  else if (edge === 'w') x = nw - FEET.w / 2 - eps
  else x = FEET.w / 2 + eps
  const t = tileOf({ x, y })
  if (!isWalkable(nb.map, t.tx, t.ty, opened, dyn) || feetBlocked(nb.map, x, y, opened, dyn)) return null
  return { target: nb.map.id as AreaId, pos: { x, y } }
}
