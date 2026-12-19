// Only the public pose travels with the existing outfit. Keep the room's
// send cadence: never put a local clock, gauge or pending catch on the wire.
import { normalizeOutfit } from './outfit.ts'
import { isFaceCode } from './portrait.ts'
import { withHeld, heldOf, type HeldTool } from './tools.ts'
import type { Outfit } from './wardrobe.ts'
import type { Phase } from './scene.ts'
import type { Vec } from './map.ts'

export type PeerCast = Extract<Phase, 'charging' | 'waiting' | 'bite' | 'fighting'>
function castPhase(value: unknown): PeerCast | undefined {
  if (value === 'charging' || value === 'waiting' || value === 'bite' || value === 'fighting') return value
}

export function publicLook(outfit: Outfit, held: HeldTool, faceCode: string | undefined, heading: number | undefined, phase: Phase, bobber: Vec | null) {
  const cast = castPhase(phase)
  return JSON.stringify({
    ...withHeld(outfit, held), faceCode,
    heading: !cast && heading != null && heading % 2 ? heading : undefined,
    cast, bobber: cast && cast !== 'charging' && bobber ? { x: bobber.x, y: bobber.y } : undefined,
  })
}

// Older clients send clothing alone. Invalid optional fields must not
// suppress an otherwise valid character or start an action.
export function peerAppearance(raw: string) {
  let value: unknown
  try { value = JSON.parse(raw) } catch { value = null }
  const r = (value ?? {}) as { faceCode?: unknown; heading?: number; cast?: unknown; bobber?: Vec }
  const cast = castPhase(r.cast)
  const b = r.bobber
  const heading = typeof r.heading === 'number' && Number.isInteger(r.heading) && r.heading >= 0 && r.heading < 8 ? r.heading : undefined
  return {
    outfit: normalizeOutfit(value), held: heldOf(value),
    faceCode: isFaceCode(r.faceCode) ? r.faceCode : undefined, heading, cast,
    bobber: cast && cast !== 'charging' && b && Number.isFinite(b.x) && Number.isFinite(b.y) ? { x: b.x, y: b.y } : undefined,
  }
}
