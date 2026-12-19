import { WEAR, type WearItem } from './wardrobe.ts'

// One sheet in catalogue order, baked by audit/wardrobe-tiles.mjs.
export function WearThumbnail({ item }: { item: WearItem }) {
  const i = WEAR.indexOf(item)
  return <span className="fish-wear-thumbnail" aria-hidden="true"
    style={{ backgroundPosition: (i % 9) * 12.5 + '% ' + Math.floor(i / 9) * 12.5 + '%' }} />
}
