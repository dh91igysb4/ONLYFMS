// 펨트랩 사물(설계 §6). 이름·그림 모두 새로. 순수 함수, 외부 의존 없음(Deno 번들).
import { COLS, ROWS, T_EMPTY, type MapDef } from './maps.ts'

export type ItemId =
  | 'crate' | 'plank' | 'beam' | 'spikes' | 'sawrail' | 'spring'
  | 'ice' | 'belt' | 'crumble' | 'cannon' | 'glue' | 'bomb'
  | 'spikeball' | 'flipper' | 'flame' | 'spinsaw' | 'hole' | 'fan'
  | 'portal' | 'door' | 'launcher' | 'trigger' | 'tnt' | 'megabomb'
  | 'gate' | 'stairs' | 'scaffold' | 'hay' | 'wrecking'
  /** 움직이는 발판(3칸, 4칸 거리를 오간다)·회전 발판(가운데 굴대 둘레를 발판 넷이 돈다), v10 */
  | 'mover' | 'wheel'
  /** 맵에 처음부터 놓인 1칸 무너지는 블록(무너지는 다리, v9). 상자에서는 나오지 않는다 */
  | 'brick'
  /** v13: 쇠뇌·돌팔매·나뭇잎 날리개·프로펠러 발판·도는 판자·톱니 발판·깜짝 꽃·펀치 상자·벌집·물 펌프·구름 발판·나무통·금화·로켓 배낭·모래시계 */
  | 'arrow' | 'sling' | 'glider' | 'copter' | 'tire' | 'gear' | 'plant' | 'boxer' | 'hive' | 'pump'
  | 'cloud' | 'barrel' | 'coin' | 'jetpack' | 'watch'
  /** v15: 꿀(접착제). 칸을 차지하지 않고 블록·움직이는 발판 칸의 한 테두리에 칠한다(돌림 0 오른쪽·1 아래·2 왼쪽·3 위). 그 테두리를 사이에 둔 두 칸의 것을 붙인다 */
  | 'honey'

export const ITEM_IDS: readonly ItemId[] = [
  'crate', 'plank', 'beam', 'spikes', 'sawrail', 'spring', 'ice', 'belt', 'crumble', 'cannon', 'glue', 'bomb',
  'spikeball', 'flipper', 'flame', 'spinsaw', 'hole', 'fan', 'portal', 'door', 'launcher', 'trigger', 'tnt', 'megabomb',
  'gate', 'stairs', 'scaffold', 'hay', 'wrecking', 'mover', 'wheel',
  'arrow', 'sling', 'glider', 'copter', 'tire', 'gear', 'plant', 'boxer', 'hive', 'pump', 'cloud', 'barrel', 'coin', 'jetpack', 'watch',
  'honey',
]
/** 줍는 것(v13): 몸이 지나가면 줍는다 */
export const PICK_ITEMS: readonly ItemId[] = ['coin', 'jetpack', 'watch']

/** 상자에서 나오는 사물(ITEM_IDS)에 없는, 맵이 처음부터 까는 사물 */
export const MAP_ONLY: readonly ItemId[] = ['brick']

/** 꿀(v15)로 붙는 블록: 움직이는 발판에 붙으면 함께 움직인다 */
export const HONEY_STICK: ReadonlySet<ItemId> = new Set<ItemId>(['crate', 'plank', 'beam', 'ice', 'belt', 'glue', 'barrel', 'hay', 'scaffold'])
/** 꿀을 칠할 수 있는 칸의 사물: 붙는 블록과 움직이는·프로펠러 발판(함정에는 칠하지 못한다) */
export const HONEY_BASE: ReadonlySet<ItemId> = new Set<ItemId>([...HONEY_STICK, 'mover', 'copter'])
/**
 * 꿀 테두리 건너편에서 붙어 발판과 함께 움직이는 함정·장치. 대포류(탄 길을 미리 계산)·소용돌이(탄 길을 휜다)·
 * 칸 자체가 장치인 것(문·숨은 가시·캐논·스프링·무너지는 발판·톱니·도는 판자·한쪽 문·계단·구름·순간이동 문)·줍는 것은 붙지 않는다
 */
export const HONEY_TRAPS: ReadonlySet<ItemId> = new Set<ItemId>(['spikes', 'sawrail', 'spikeball', 'flipper', 'flame', 'spinsaw', 'wrecking', 'plant', 'boxer', 'hive', 'pump', 'fan'])
/** 꿀 테두리 방향(돌림 0 오른쪽·1 아래·2 왼쪽·3 위) */
export const HONEY_DIRS: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]]

/** 놓는 순간 범위의 놓인 사물을 지우는 폭탄류와 그 반지름(칸): 작은 1칸, 폭탄 3×3, 큰 5×5 */
export const BOMB_RADIUS: Partial<Record<ItemId, number>> = { tnt: 0, bomb: 1, megabomb: 2 }
export const isBomb = (item: ItemId) => BOMB_RADIUS[item] !== undefined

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
  crate: { name: '나무 상자', rots: 1, weight: 9, trap: false, cells: [[0, 0]] },
  plank: { name: '긴 판', rots: 4, weight: 9, trap: false, cells: [[0, 0], [1, 0], [2, 0]] },
  beam: { name: 'ㄱ자 철골', rots: 4, weight: 6, trap: false, cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  spikes: { name: '가시 줄', rots: 4, weight: 8, trap: true, cells: [[0, 0]] },
  sawrail: { name: '톱날 레일', rots: 4, weight: 6, trap: true, cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  spring: { name: '스프링', rots: 4, weight: 6, trap: false, cells: [[0, 0]] },
  ice: { name: '얼음판', rots: 4, weight: 5, trap: false, cells: [[0, 0], [1, 0], [2, 0]] },
  belt: { name: '컨베이어', rots: 4, weight: 5, trap: false, cells: [[0, 0], [1, 0], [2, 0]] },
  crumble: { name: '무너지는 발판', rots: 4, weight: 5, trap: false, cells: [[0, 0], [1, 0]] },
  cannon: { name: '대포', rots: 4, weight: 6, trap: true, cells: [[0, 0]] },
  glue: { name: '끈끈이', rots: 4, weight: 4, trap: false, cells: [[0, 0], [1, 0]] },
  bomb: { name: '폭탄', rots: 1, weight: 3, trap: false, cells: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] },
  spikeball: { name: '가시 공', rots: 1, weight: 6, trap: true, cells: [[0, 0]] },
  flipper: { name: '뒤집개 가시', rots: 4, weight: 5, trap: true, cells: [[0, 0]] },
  flame: { name: '화염 분사기', rots: 8, weight: 5, trap: true, cells: [[0, 0]] },
  spinsaw: { name: '회전 톱', rots: 4, weight: 5, trap: true, cells: [[0, 0]] },
  hole: { name: '소용돌이', rots: 1, weight: 4, trap: true, cells: [[0, 0]] },
  fan: { name: '선풍기', rots: 4, weight: 5, trap: false, cells: [[0, 0], [0, 1]] },
  portal: { name: '순간이동 문', rots: 4, weight: 4, trap: false, cells: [[0, 0], [0, 1]] },
  door: { name: '여닫이 문', rots: 4, weight: 4, trap: true, cells: [[0, 0], [0, 1]] },
  launcher: { name: '캐논', rots: 4, weight: 4, trap: false, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  trigger: { name: '숨은 가시', rots: 4, weight: 5, trap: true, cells: [[0, 0]] },
  tnt: { name: '작은 폭탄', rots: 1, weight: 3, trap: false, cells: [[0, 0]] },
  gate: { name: '한쪽 문', rots: 4, weight: 4, trap: false, cells: [[0, 0], [0, 1]] },
  stairs: { name: '계단', rots: 4, weight: 5, trap: false, cells: [[2, 0], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]] },
  scaffold: { name: '비계 발판', rots: 4, weight: 5, trap: false, cells: [[0, 0], [2, 0]] },
  hay: { name: '건초 더미', rots: 1, weight: 5, trap: false, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  wrecking: { name: '쇠공 추', rots: 4, weight: 4, trap: true, cells: [[0, 0]] },
  mover: { name: '움직이는 발판', rots: 4, weight: 6, trap: false, cells: [[0, 0], [1, 0], [2, 0]] },
  wheel: { name: '회전 발판', rots: 4, weight: 4, trap: false, cells: [[0, 0]] },
  brick: { name: '무너지는 블록', rots: 1, weight: 0, trap: false, cells: [[0, 0]] },
  arrow: { name: '쇠뇌', rots: 4, weight: 5, trap: true, cells: [[0, 0]] },
  sling: { name: '돌팔매', rots: 4, weight: 4, trap: true, cells: [[0, 0]] },
  glider: { name: '나뭇잎 날리개', rots: 2, weight: 4, trap: false, cells: [[0, 0]] },
  copter: { name: '프로펠러 발판', rots: 4, weight: 4, trap: true, cells: [[0, 0], [1, 0], [2, 0]] },
  tire: { name: '도는 판자', rots: 2, weight: 4, trap: false, cells: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] },
  gear: { name: '톱니 발판', rots: 2, weight: 4, trap: false, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  plant: { name: '깜짝 꽃', rots: 4, weight: 4, trap: true, cells: [[0, 0]] },
  boxer: { name: '펀치 상자', rots: 4, weight: 4, trap: true, cells: [[0, 0]] },
  hive: { name: '벌집', rots: 1, weight: 3, trap: true, cells: [[0, 0]] },
  pump: { name: '물 펌프', rots: 4, weight: 4, trap: false, cells: [[0, 0]] },
  cloud: { name: '구름 발판', rots: 4, weight: 4, trap: false, cells: [[0, 0], [1, 0]] },
  barrel: { name: '나무통', rots: 2, weight: 6, trap: false, cells: [[0, 0], [0, 1]] },
  coin: { name: '금화', rots: 1, weight: 3, trap: false, cells: [[0, 0]] },
  jetpack: { name: '로켓 배낭', rots: 1, weight: 2, trap: false, cells: [[0, 0]] },
  watch: { name: '모래시계', rots: 1, weight: 2, trap: false, cells: [[0, 0]] },
  honey: { name: '꿀', rots: 4, weight: 5, trap: false, cells: [[0, 0]] },
  megabomb: { name: '큰 폭탄', rots: 1, weight: 2, trap: false, cells: [[-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 2]] },
}

/** 놓인 사물. x·y: 기준 칸, rot: 돌림(0..rots-1), by: 놓은 좌석, dir: 가시가 향하는 쪽(0 위·1 오른쪽·2 아래·3 왼쪽) */
export type Placed = { id: number; item: ItemId; x: number; y: number; rot: number; by: number; dir?: number; /** 무너지는 발판·블록이 지난 라운드까지 밟힌 수(v12) */ hits?: number }

/** 돌림을 적용한 칸. 돌림 r = 시계 방향 90° × r (2칸 이상인 사물은 0..3 칸 안에서 다시 맞춘다).
 * v9: 계단도 그대로 돌린다(1 = 왼쪽으로 오르는 계단, 2·3 = 뒤집힌 계단) */
export function itemCells(item: ItemId, rot: number): [number, number][] {
  const def = ITEMS[item]
  const r = ((rot % 4) + 4) % 4
  // 움직이는 발판은 돌림이 가는 쪽이고 발판은 늘 가로다(v10)
  if (isBomb(item) || def.cells.length === 1 || item === 'mover' || item === 'copter') return def.cells
  let cs = def.cells.map(([x, y]) => [x, y] as [number, number])
  for (let k = 0; k < r; k++) cs = cs.map(([x, y]) => [-y, x] as [number, number])
  const mx = Math.min(...cs.map((c) => c[0]))
  const my = Math.min(...cs.map((c) => c[1]))
  return cs.map(([x, y]) => [x - mx, y - my] as [number, number])
}

export function placedCells(p: Placed): [number, number][] {
  return itemCells(p.item, p.rot).map(([dx, dy]) => [p.x + dx, p.y + dy] as [number, number])
}

/** 몸이 없는 사물(지나갈 수 있다): 가시 줄·톱 레일·가시 공·소용돌이·순간이동 문·폭탄류. 움직이는·회전 발판은 칸이 아니라 따로 판정한다 */
const HOLLOW: ReadonlySet<ItemId> = new Set<ItemId>(['spikes', 'sawrail', 'spikeball', 'hole', 'portal', 'bomb', 'tnt', 'megabomb', 'mover', 'wheel', 'copter', 'coin', 'jetpack', 'watch'])

/** 단단한 사물(밟을 수 있는 몸이 있는 것) */
export function isSolidItem(item: ItemId): boolean {
  return !HOLLOW.has(item)
}

/** 칸을 차지한 놓인 사물(꿀은 칸을 차지하지 않는다, v15) */
function occupancy(placed: readonly Placed[]): Map<number, Placed> {
  const occ = new Map<number, Placed>()
  for (const p of placed) if (p.item !== 'honey') for (const [x, y] of placedCells(p)) occ.set(y * COLS + x, p)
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

/** 가시가 dir 쪽을 향할 때 등 뒤(반대쪽 칸)가 단단한가 */
export function spikeBacked(map: MapDef, placed: readonly Placed[], x: number, y: number, dir: number): boolean {
  const occ = occupancy(placed)
  const [bx, by] = ([[0, 1], [-1, 0], [0, -1], [1, 0]] as [number, number][])[((dir % 4) + 4) % 4]
  const cx = x + bx
  const cy = y + by
  if (cx < 0 || cx >= COLS) return true
  if (cy < 0 || cy >= ROWS) return false
  if (map.tiles[cy * COLS + cx] !== T_EMPTY) return true
  const o = occ.get(cy * COLS + cx)
  return !!o && isSolidItem(o.item)
}

/** 직선 발판과 거기에 붙은 사물의 최대 이동 거리(칸). */
export const MOVER_LEN = 4
/** 나뭇잎이 발사기에서 닿는 최대 거리(너비 포함, 칸). */
export const GLIDER_MAX = 8

// 출발대에 단단한 발판이 들어오면 피해를 막아도 끼이거나 밀려난다.
// 직선 발판은 이동 방향, 회전 발판은 회전 반경 2.5칸과 발판 너비 2칸을 고려한다.
function sweepsStart(map: MapDef, item: ItemId, x: number, y: number, rot: number): boolean {
  const zone = map.startZone
  if (!zone || (item !== 'wheel' && item !== 'glider' && item !== 'mover' && item !== 'copter' && item !== 'honey')) return false
  // 중심이 경계를 넘기 전에 어깨가 닿는 옆 칸과 착지할 때 발이 닿는 바닥까지 비운다.
  const near = (cx: number, cy: number, margin = 0) =>
    cx <= zone.right + margin && cy >= zone.top - margin && cy <= zone.bottom + margin
  if (item === 'wheel') return near(x, y, 3)
  if (item === 'glider') return rot === 1 && near(x - GLIDER_MAX, y)
  const [dx, dy] = HONEY_DIRS[rot]
  if (item === 'mover' || item === 'copter') {
    for (let i = 1; i <= MOVER_LEN; i++) if (near(x + dx * i, y + dy * i)) return true
    return false
  }
  // 꿀은 나중에 다른 쪽에 블록이 붙어도 안전해야 한다. 단단한 블록은 접착 칸에서 최대 두 칸 더 뻗는다.
  return near(x, y, MOVER_LEN + 2) || near(x + dx, y + dy, MOVER_LEN + 2)
}

export type PlaceCheck = { ok: true; dir?: number } | { ok: false; reason: 'out' | 'terrain' | 'noplace' | 'overlap' | 'float' }

/** 놓을 수 있는가(설계 §5.3). 폭탄류는 가운데 칸이 맵 안이면 늘 된다 */
export function checkPlace(map: MapDef, placed: readonly Placed[], item: ItemId, x: number, y: number, rot: number): PlaceCheck {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(rot) || rot < 0 || rot >= ITEMS[item].rots) return { ok: false, reason: 'out' }
  if (isBomb(item)) return x >= 0 && x < COLS && y >= 0 && y < ROWS ? { ok: true } : { ok: false, reason: 'out' }
  if (item === 'honey') {
    // 꿀(v15): 붙는 블록이나 움직이는·프로펠러 발판 칸의 한 테두리에만 칠한다. 한 테두리에 꿀은 하나(옆 칸에서 같은 테두리를 칠해도 같다)
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return { ok: false, reason: 'out' }
    if (map.noPlace[y * COLS + x] || sweepsStart(map, item, x, y, rot)) return { ok: false, reason: 'noplace' }
    const here = placed.filter((p) => p.item !== 'honey' && placedCells(p).some(([cx, cy]) => cx === x && cy === y))
    if (!here.some((p) => HONEY_BASE.has(p.item))) return { ok: false, reason: 'float' }
    const r = ((rot % 4) + 4) % 4
    const [dx, dy] = HONEY_DIRS[r]
    const same = (p: Placed) => p.item === 'honey' && ((p.x === x && p.y === y && p.rot % 4 === r) || (p.x === x + dx && p.y === y + dy && p.rot % 4 === (r + 2) % 4))
    return placed.some(same) ? { ok: false, reason: 'overlap' } : { ok: true }
  }
  const occ = occupancy(placed)
  for (const [cx, cy] of itemCells(item, rot).map(([dx, dy]) => [x + dx, y + dy])) {
    if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return { ok: false, reason: 'out' }
    const i = cy * COLS + cx
    if (map.tiles[i] !== T_EMPTY) return { ok: false, reason: 'terrain' }
    if (map.noPlace[i] || sweepsStart(map, item, cx, cy, rot)) return { ok: false, reason: 'noplace' }
    if (occ.has(i)) return { ok: false, reason: 'overlap' }
  }
  if (item === 'spikes') {
    // v9: 돌림이 가시가 향하는 쪽(0 위·1 오른쪽·2 아래·3 왼쪽)이고, 그 반대쪽이 붙을 곳이어야 한다
    return spikeBacked(map, placed, x, y, rot) ? { ok: true, dir: rot } : { ok: false, reason: 'float' }
  }
  return { ok: true }
}

/** 폭탄류: (2r+1)×(2r+1) 범위에 한 칸이라도 걸친 놓인 사물을 지운다 */
export function bombClear(placed: readonly Placed[], x: number, y: number, r = 1): Placed[] {
  return placed.filter((p) => !placedCells(p).some(([cx, cy]) => Math.abs(cx - x) <= r && Math.abs(cy - y) <= r))
}

/** 순간이동 문 짝: 놓인 순서(id)대로 두 개씩 이어진다. 짝이 없으면 쓰지 않는다 */
export function portalPairs(placed: readonly Placed[]): Map<number, Placed> {
  const ps = placed.filter((p) => p.item === 'portal').sort((a, b) => a.id - b.id)
  const out = new Map<number, Placed>()
  for (let i = 0; i + 1 < ps.length; i += 2) { out.set(ps[i].id, ps[i + 1]); out.set(ps[i + 1].id, ps[i]) }
  return out
}
