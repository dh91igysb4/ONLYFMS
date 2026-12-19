import { ANIMALS, BED_SIZE, RECIPES } from './farm/data.ts'
import type { FarmState, QueueJob } from './farm/state.ts'
import type { Action } from './logic.ts'
import { FARM_BEDS, FARM_SITES } from './maps/farm.ts'

export type FarmGesture = {
  kind: 'sow' | 'harvest' | 'feed' | 'load' | 'collect'
  targets: { x: number; z: number; item: string }[]
}
export type FarmActionFrame = FarmGesture & { t: number }
export type FarmPlayback = { queue: FarmGesture[]; started?: number }

// Use the acknowledged changes only. A full store, partial harvest or an
// unfed animal must never generate a visual reward.
export function farmGestures(before: FarmState, after: FarmState, action: Action): FarmGesture[] {
  const queue: FarmGesture[] = []
  const add = (kind: FarmGesture['kind'], targets: FarmGesture['targets']) => {
    if (targets.length) queue.push({ kind, targets })
  }
  if (action.type === 'farmPlant' || action.type === 'farmHarvest') {
    const bed = FARM_BEDS[action.bed]
    if (!bed) return []
    const sow = action.type === 'farmPlant'
    const start = action.bed * BED_SIZE
    add(sow ? 'sow' : 'harvest', before.plots.slice(start, start + BED_SIZE).flatMap((prev, i) => {
      const next = after.plots[start + i]
      const changed = sow ? !prev && next : next === null && prev
      return changed ? [{ x: bed.tx + i + 0.5, z: bed.ty + 0.5, item: changed.crop }] : []
    }))
  } else if (action.type === 'farmTend') {
    const site = FARM_SITES[action.facility]
    const pets = before.animals.filter(a => ANIMALS[a.kind].facility === action.facility)
    const goods = pets[0] && ANIMALS[pets[0].kind].goods
    if (goods && (after.stock[goods] ?? 0) > (before.stock[goods] ?? 0)) {
      add('collect', [{ x: site.tx + 2.5, z: site.ty + 3.6, item: goods }])
    }
    add('feed', pets.flatMap((pet, i) => {
      const next = after.animals.find(a => a.id === pet.id)
      if (next?.fedAt == null || pet.fedAt === next.fedAt) return []
      return [{ x: site.tx + (pet.kind === 'chicken' ? [1.52, 3.83, 5.02][i] : i ? 4.2 : 1.8), z: site.ty + 3.36, item: pet.kind }]
    }))
  } else if (action.type === 'farmMachine') {
    const site = FARM_SITES[action.facility]
    const old = before.queues[action.facility] ?? []
    const next = after.queues[action.facility] ?? []
    const added = (a: QueueJob[], b: QueueJob[]) => a.filter(j => !b.some(k => j.startAt === k.startAt && j.recipe === k.recipe && j.doneAt === k.doneAt))
    const target = (item: string) => ({ item, x: site.tx + 1.5, z: site.ty + 1.82 })
    add('collect', added(old, next).map(j => target(j.recipe)))
    add('load', added(next, old).flatMap(j => Object.keys(RECIPES[j.recipe].inputs).map(target)))
  }
  return queue
}

// The open panel covers the player. Start on the first visible frame and
// never delay movement, change facing, or send another game action.
export function playFarmGesture(play: FarmPlayback, now: number, blocked: boolean, panel: boolean): FarmActionFrame | undefined {
  if (blocked || (panel && play.started != null)) {
    play.queue.length = 0
    play.started = undefined
  }
  if (panel || !play.queue.length) return
  play.started ??= now
  const t = (now - play.started) / 960
  if (t >= 1) {
    play.queue.shift()
    play.started = undefined
    return
  }
  return { ...play.queue[0], t }
}
