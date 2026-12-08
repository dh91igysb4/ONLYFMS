// 펨트랩 사물(설계 §6). 이름·그림 모두 새로. 순수 함수, 외부 의존 없음(Deno 번들).
import { COLS, ROWS, T_EMPTY, type MapDef } from './maps.ts'

export type ItemId =
  | 'crate' | 'plank' | 'beam' | 'spikes' | 'sawrail' | 'spring'
  | 'ice' | 'belt' | 'crumble' | 'cannon' | 'glue' | 'bomb'

export const ITEM_IDS: readonly ItemId[] = [
  'crate', 'plank', 'beam', 'spikes', 'sawrail', 'spring', 'ice', 'belt', 'crumble', 'cannon', 'glue', 'bomb',
]

export type ItemDef = {
  name: string
  /** 서로 다른 돌림 수(1이면 돌리기 없음) */
  rots: number
  /** 상자 가중치 */
  weight: number
  /** 함정류(가시·톱·대포): 닿아 죽으면 놓은 사람이 점수 */
  trap: boolean
  /** 돌림 0의 칸(왼쪽 위 기준) */
  cells: [number, number][]
}

export const ITEMS: Record<ItemId, ItemDef> = {
  crate: { name: '나무 상자', rots: 1, weight: 10, trap: false, cells: [[0, 0]] },
  plank: { name: '긴 판', rots: 2, weight: 10, trap: false, cells: [[0, 0], [1, 0], [2, 0]] },
  beam: { name: 'ㄱ자 철골', rots: 4, weight: 7, trap: false, cells: [[0, 0], [1, 0], [1, 1]] },
  spikes: { name: '가시 줄', rots: 1, weight: 10, trap: true, cells: [[0, 0]] },
  sawrail: { name: '톱날 레일', rots: 2, weight: 8, trap: true, cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  spring: { name: '스프링', rots: 4, weight: 7, trap: false, cells: [[0, 0]] },
  ice: { name: '얼음판', rots: 1, weight: 6, trap: false, cells: [[0, 0], [1, 0], [2, 0]] },
  belt: { name: '컨베이어', rots: 2, weight: 6, trap: false, cells: [[0, 0], [1, 0], [2, 0]] },
  crumble: { name: '무너지는 발판', rots: 1, weight: 6, trap: false, cells: [[0, 0], [1, 0]] },
  cannon: { name: '대포', rots: 4, weight: 7, trap: true, cells: [[0, 0]] },
  glue: { name: '끈끈이', rots: 1, weight: 5, trap: false, cells: [[0, 0], [1, 0]] },
  bomb: { name: '폭탄', rots: 1, weight: 4, trap: false, cells: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] },
}

/** 놓인 사물. x·y: 기준 칸, rot: 돌림(0..rots-1), by: 놓은 좌석, dir: 가시가 향하는 쪽(0 위·1 오른쪽·2 아래·3 왼쪽) */
export type Placed = { id: number; item: ItemId; x: number; y: number; rot: number; by: number; dir?: number }

/** 돌림을 적용한 칸. 돌림 r = 시계 방향 90° × r (2칸 이상인 사물은 0..3 칸 안에서 다시 맞춘다) */
export function itemCells(item: ItemId, rot: number): [number, number][] {
  const def = ITEMS[item]
  const r = ((rot % 4) + 4) % 4
  if (item === 'bomb' || item === 'spring' || item === 'cannon' || item === 'belt') return def.cells
  let cs = def.cells.map(([x, y]) => [x, y] as [number, number])
  for (let k = 0; k < r; k++) cs = cs.map(([x, y]) => [-y, x] as [number, number])
  const mx = Math.min(...cs.map((c) => c[0]))
  const my = Math.min(...cs.map((c) => c[1]))
  return cs.map(([x, y]) => [x - mx, y - my] as [number, number])
}

export function placedCells(p: Placed): [number, number][] {
  return itemCells(p.item, p.rot).map(([dx, dy]) => [p.x + dx, p.y + dy] as [number, number])
}

/** 단단한 사물(밟을 수 있는 몸이 있는 것). 가시·톱 레일은 몸이 없다 */
export function isSolidItem(item: ItemId): boolean {
  return item !== 'spikes' && item !== 'sawrail' && item !== 'bomb'
}

function occupancy(placed: readonly Placed[]): Map<number, Placed> {
  const occ = new Map<number, Placed>()
  for (const p of placed) for (const [x, y] of placedCells(p)) occ.set(y * COLS + x, p)
  return occ
}

/** 가시가 향할 쪽: 붙은 면 반대쪽. 아래 → 위 → 왼쪽 → 오른쪽 순서로 붙을 곳을 찾는다. 없으면 null */
export function spikeDir(map: MapDef, placed: readonly Placed[], x: number, y: number): number | null {
  const occ = occupancy(placed)
  const solidAt = (cx: number, cy: number) => {
    if (cx < 0 || cx >= COLS || cy >= ROWS) return cy >= ROWS ? false : true
    if (cy < 0) return false
    if (map.tiles[cy * COLS + cx] !== T_EMPTY) return true
    const o = occ.get(cy * COLS + cx)
    return !!o && isSolidItem(o.item)
  }
  if (solidAt(x, y + 1)) return 0
  if (solidAt(x, y - 1)) return 2
  if (solidAt(x - 1, y)) return 1
  if (solidAt(x + 1, y)) return 3
  return null
}

export type PlaceCheck = { ok: true; dir?: number } | { ok: false; reason: 'out' | 'terrain' | 'noplace' | 'overlap' | 'float' }

/** 놓을 수 있는가(설계 §5.3). 폭탄은 가운데 칸이 맵 안이면 늘 된다 */
export function checkPlace(map: MapDef, placed: readonly Placed[], item: ItemId, x: number, y: number, rot: number): PlaceCheck {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(rot) || rot < 0 || rot >= ITEMS[item].rots) return { ok: false, reason: 'out' }
  if (item === 'bomb') return x >= 0 && x < COLS && y >= 0 && y < ROWS ? { ok: true } : { ok: false, reason: 'out' }
  const occ = occupancy(placed)
  for (const [cx, cy] of itemCells(item, rot).map(([dx, dy]) => [x + dx, y + dy])) {
    if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return { ok: false, reason: 'out' }
    const i = cy * COLS + cx
    if (map.tiles[i] !== T_EMPTY) return { ok: false, reason: 'terrain' }
    if (map.noPlace[i]) return { ok: false, reason: 'noplace' }
    if (occ.has(i)) return { ok: false, reason: 'overlap' }
  }
  if (item === 'spikes') {
    const dir = spikeDir(map, placed, x, y)
    return dir === null ? { ok: false, reason: 'float' } : { ok: true, dir }
  }
  return { ok: true }
}

/** 폭탄: 3×3 범위에 한 칸이라도 걸친 놓인 사물을 지운다 */
export function bombClear(placed: readonly Placed[], x: number, y: number): Placed[] {
  return placed.filter((p) => !placedCells(p).some(([cx, cy]) => Math.abs(cx - x) <= 1 && Math.abs(cy - y) <= 1))
}
