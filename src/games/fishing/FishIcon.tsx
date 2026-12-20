import { REGION_SPECIES_IDS, SPECIES } from './data.ts'
import { spriteDataUrl } from './sprites.ts'

// The review atlas contains 13 × 14 renders in SPECIES order. The stylesheet
// fetches it once when a discovered catch is shown. No per-cell WebGL scene.
// The second sheet has fixed slots even if only one region is enabled.
const frontier = new Map([...REGION_SPECIES_IDS].map((id, i) => [id, i]))
let ordinary = 0
const indices = new Map(SPECIES.map(({ id }) => [id, frontier.get(id) ?? ordinary++]))

export function FishIcon({ id, models, alt = '', silhouette = false }: {
  id: string; models?: boolean; alt?: string; silhouette?: boolean
}) {
  const index = indices.get(id)
  if (!models || silhouette || index == null) {
    return <img src={spriteDataUrl(`fish-${id}`, 2, { silhouette })} alt={alt} />
  }
  const extra = frontier.has(id)
  const columns = extra ? 8 : 13
  const rows = extra ? 5 : 14
  const x = (index % columns) * 100 / (columns - 1)
  const y = Math.floor(index / columns) * 100 / (rows - 1)
  return <span className="fv-catch" data-frontier={extra || undefined} style={{ backgroundPosition: `${x}% ${y}%` }}
    role={alt ? 'img' : undefined} aria-hidden={alt ? undefined : true} aria-label={alt || undefined} />
}
