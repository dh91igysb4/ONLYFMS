// 돌려 보는 시점에서 맵 끝 너머로 보이는 이웃 맵(화면 전용, 순수 모듈).
// 가장자리 출구(edge)와 이웃 맵의 맞은편 출구를 맞대어 이웃 맵의 자리(월드 px 오프셋)를 정한다.
// 이웃의 이웃은 그리지 않는다(맵끼리 자리가 전체로는 맞지 않을 수 있다).
import { TILE, type MapDef } from './map.ts'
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
    if (!('edge' in e)) continue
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
