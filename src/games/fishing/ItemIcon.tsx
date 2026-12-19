import { createContext, useContext } from 'react'
import { ITEM_COLUMNS, ITEM_KEYS, ITEM_ROWS } from './itemAtlas.ts'
import { spriteDataUrl } from './sprites.ts'

export const ItemArt = createContext(false)
const cells = new Map<string, string>(ITEM_KEYS.map((id, i) => [
  id, `${(i % ITEM_COLUMNS) * 100 / (ITEM_COLUMNS - 1)}% ${Math.floor(i / ITEM_COLUMNS) * 100 / (ITEM_ROWS - 1)}%`,
]))

// Labels and quantities always stay in the surrounding control. Missing or
// undiscovered items never borrow another item's graphic.
export function ItemIcon({ id, sprite, scale = 2, className, models }: {
  id: string; sprite?: string | null; scale?: number; className?: string; models?: boolean
}) {
  const enabled = useContext(ItemArt)
  if (!(models ?? enabled)) {
    return sprite ? <img className={className} src={spriteDataUrl(sprite, scale)} alt="" /> : null
  }
  const backgroundPosition = cells.get(id)
  if (!backgroundPosition) return null
  return <span aria-hidden="true" data-item={id} className="fv-item" style={{
    backgroundPosition, backgroundSize: `${ITEM_COLUMNS * 100}% ${ITEM_ROWS * 100}%`,
  }} />
}
