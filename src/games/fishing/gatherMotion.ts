import type { MapDef, MapNode } from './map.ts'
import type { HitResult, BombResult } from './mine/actions.ts'
import type { GemId } from './mine/data.ts'
import type { Mats } from './isleEcon.ts'
import { SWING_BEAT_MS } from './tools.ts'

export const IMPACT_MS = SWING_BEAT_MS + 28
export const GATHER_MS = 880
export type GatherEvent = {
  kind: 'hit' | 'blast' | 'wood'
  tx: number
  ty: number
  broken: boolean
  nodes: readonly MapNode[]
  goods: (keyof Mats | GemId)[]
}
export type GatherFrame = GatherEvent & { ms: number }
export type GatherPlayback = { map: MapDef; before?: MapDef; event: GatherEvent; start?: number }

export function hitCue(node: MapNode, result: HitResult): GatherEvent {
  return {
    kind: 'hit', tx: node.tx, ty: node.ty, broken: result.broke, nodes: [node],
    goods: result.got.flatMap(d => 'gem' in d ? [d.gem] : d.n > 0 ? [d.mat] : []),
  }
}

export function blastCue(old: MapDef, next: MapDef, tx: number, ty: number, result: BombResult): GatherEvent {
  const remaining = new Set(next.nodes.map(n => n.id))
  const nodes = old.nodes.filter(n => !remaining.has(n.id))
  const got = { ...result.got.mats, ...result.got.gems }
  return {
    kind: 'blast', tx, ty, broken: nodes.length > 0, nodes,
    goods: (Object.keys(got) as GatherEvent['goods']).filter(id => (got[id] ?? 0) > 0),
  }
}

// Bind a response to its exact map so a late effect can't appear on another
// floor or on tomorrow's tree. The panel obscures the final cut until closed.
export function gatherFrame(play: GatherPlayback, now: number, panel: boolean): GatherFrame | undefined {
  if (play.event.kind === 'wood' && panel) return
  play.start ??= now
  const ms = now - play.start
  if (ms >= GATHER_MS) return
  return { ...play.event, ms }
}
