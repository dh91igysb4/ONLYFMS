import { SPECIES } from './data.ts'
import { spriteDataUrl } from './sprites.ts'

// The review atlas contains 13 × 14 renders in SPECIES order. The stylesheet
// fetches it once when a discovered catch is shown. No per-cell WebGL scene.
const indices = new Map(SPECIES.map((s, i) => [s.id, i]))

export function FishIcon({ id, models, alt = '', silhouette = false }: {
  id: string; models?: boolean; alt?: string; silhouette?: boolean
}) {
  const index = indices.get(id)
  if (!models || silhouette || index == null) {
    return <img src={spriteDataUrl(`fish-${id}`, 2, { silhouette })} alt={alt} />
  }
  const x = (index % 13) * 100 / 12
  const y = Math.floor(index / 13) * 100 / 13
  return <span className="fv-catch" style={{ backgroundPosition: `${x}% ${y}%` }}
    role={alt ? 'img' : undefined} aria-hidden={alt ? undefined : true} aria-label={alt || undefined} />
}
