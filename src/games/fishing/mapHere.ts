// 큰 지도(MapPanel)에 보일 내 자리. 화면 전용 순수 함수
import type { AreaId } from './data.ts'
import { standTile, type Facing, type MapDef, type Vec } from './map.ts'

export type MapHere = { area: AreaId; tx: number; ty: number; facing: Facing }

/**
 * 세계 지도 맵이면 지금 칸. 세계 지도 밖 맵(실내·섬)이면 나가는 길(선착장 먼저, 다음 출구)을 따라
 * 세계 지도 맵에 닿은 첫 자리(마을회관 → 마을 문 앞, 집 안 → 섬 → 마을 선착장 앞).
 * 세계 지도 맵으로 바로 가는 길을 먼저 고르고, 이미 지나온 지역으로 가는 길은 건너뛴다(회관 1·2층 계단).
 * 끝까지 못 닿으면 null.
 */
export function mapHere(map: MapDef, p: { pos: Vec; facing: Facing }, resolve: (area: AreaId) => MapDef | null): MapHere | null {
  if (map.onWorldMap) return { area: map.id, ...standTile(map, p.pos), facing: p.facing }
  const seen = new Set<AreaId>([map.id])
  let m = map
  for (let i = 0; i < 8; i++) {
    const outs = [...m.docks, ...m.exits].filter((o) => !seen.has(o.target))
    const out = outs.find((o) => resolve(o.target)?.onWorldMap) ?? outs[0]
    if (!out) return null
    const next = resolve(out.target)
    if (!next) return null
    if (next.onWorldMap) return { area: out.target, tx: out.entry.tx, ty: out.entry.ty, facing: out.entry.facing }
    seen.add(out.target)
    m = next
  }
  return null
}
