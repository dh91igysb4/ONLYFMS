import type { MapDef } from './map.ts'
import type { TilePos } from './isle.ts'

// Include former gathering spots in the same pass as trees and rocks.
export function newlyCleared(before: MapDef, after: MapDef): TilePos[] {
  const cells: TilePos[] = []
  if (before.id !== 'isle' || after.id !== 'isle') return cells
  after.rows.forEach((row, ty) => {
    for (let tx = 0; tx < row.length; tx++) {
      if (row[tx] === ',' && 'To'.includes(before.rows[ty][tx])) cells.push({ tx, ty })
    }
  })
  return cells
}
export type Clearance = { map: MapDef; cells: TilePos[]; start?: number }
export const CLEAR_MS = 1600
export function clearanceFrame(cue: Clearance, map: MapDef, now: number) {
  if (cue.map !== map) return
  cue.start ??= now
  const t = (now - cue.start) / CLEAR_MS
  if (t >= 1) return
  return { cells: cue.cells, t }
}
