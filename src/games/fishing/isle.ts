// 내 섬(내 섬 설계 docs/superpowers/specs/2026-11-25-my-island-design.md §5). 순수 모듈.
// 섬 모양별 맵, 배에서 내리는 칸, 주인 있는 장소 키(접속 방·위치 표시용)와 그 이름.
import { AREAS, type AreaId, type IsleLayoutId } from './data.ts'
import { ALL_AREAS_OPEN, defineMap, isWalkable, tileAt, type Dock, type MapDef, type MapOpts, type TileFacing } from './map.ts'
import { ISLE_CRESCENT, ISLE_CRESCENT_OPTS, ISLE_CRESCENT_ROWS } from './maps/isle-crescent.ts'
import { ISLE_TWIN, ISLE_TWIN_OPTS, ISLE_TWIN_ROWS } from './maps/isle-twin.ts'
import { HOUSE_MAX, ISLE_ZONES } from './isleEcon.ts'
import { homeArrival, type Placed } from './home.ts'
import { DECO_SPAN, decoAt, decoSpan, decoSprite, decoWalkable, type DecoId, type DecoPlaced } from './deco.ts'
import { spanTiles, type Rot } from './span.ts'
import { FARM_ARRIVAL } from './maps/farm.ts'

const ISLE_BASE: Readonly<Record<IsleLayoutId, { map: MapDef; rows: readonly string[]; opts: MapOpts }>> = {
  crescent: { map: ISLE_CRESCENT, rows: ISLE_CRESCENT_ROWS, opts: ISLE_CRESCENT_OPTS },
  twin: { map: ISLE_TWIN, rows: ISLE_TWIN_ROWS, opts: ISLE_TWIN_OPTS },
}

/**
 * 옛 자원 칸 위치(내 섬 B 설계 §5.2, v40까지). 섬 자원 칸은 v41에 없앴다(자원 역할 나누기 2026-12-07 §4.3): 이 칸은 걸을 수 있는
 * 풀밭이 된다. 구역 나누기(cleared가 가리키는 칸)를 옛 세이브와 같게 두려고 위치는 그대로 남겨 구역 계산에서 빼고,
 * 옛 자원 칸이 드러나던 구역(zone)을 치우면 풀밭으로 바뀐다(그 전에는 원래 나무·바위 그림 그대로 막혀 있다). 종류는 기록용.
 */
const NODE_SPOTS: Readonly<Record<IsleLayoutId, readonly (readonly [number, number, 'tree' | 'rock' | 'iron'])[]>> = {
  crescent: [
    [16, 8, 'tree'], [14, 8, 'tree'], [34, 22, 'tree'], [18, 8, 'tree'], [17, 8, 'rock'], [9, 15, 'rock'], [18, 7, 'rock'],
    [30, 24, 'tree'], [29, 25, 'iron'], [31, 25, 'tree'], [28, 26, 'rock'], [19, 11, 'tree'], [18, 12, 'rock'],
    [20, 14, 'tree'], [14, 17, 'iron'], [16, 18, 'tree'], [19, 13, 'iron'], [18, 14, 'tree'],
  ],
  twin: [
    [23, 5, 'tree'], [25, 6, 'tree'], [13, 23, 'tree'], [35, 23, 'tree'], [26, 6, 'rock'], [15, 22, 'rock'], [36, 24, 'rock'],
    [30, 25, 'tree'], [31, 26, 'iron'], [17, 24, 'tree'], [18, 25, 'rock'], [23, 9, 'tree'], [21, 8, 'iron'],
    [27, 11, 'tree'], [20, 10, 'rock'], [22, 11, 'tree'], [25, 11, 'iron'],
  ],
}

/** 이 칸 수 이하의 나무·바위 덩어리는 개간하지 않는다(장식·처음 자원 칸) */
const SMALL_CLUSTER = 6
const ARRIVAL = { tx: 24, ty: 30 }
/**
 * 구역 나누기에서 걸을 수 있는 땅으로 치는 글자. 건물(B·D)·작업대(j)도 땅으로 친다: v46에 집 칸을 3×2에서 5×3으로 넓혔는데
 * 구역(세이브의 cleared가 가리키는 칸)은 그 전과 같아야 하기 때문이다(넓어진 칸은 옛 풀밭이었다)
 */
const WALK_CHARS = new Set(['.', ',', '=', 'f', 'K', 'D', 'B', 'j'])
const BLOCK_CHARS = new Set(['T', 'o'])
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const key = (x: number, y: number) => `${x},${y}`

/** 옛 자원 칸 자리와 풀밭이 되는 구역(그 옆 칸이 처음 걸을 수 있게 되는 구역) */
export type FreedSpot = { tx: number; ty: number; zone: number }
type Plan = { zones: ReadonlyMap<string, number>; freed: readonly FreedSpot[] }
const PLANS = new Map<IsleLayoutId, Plan>()

/**
 * 구역 나누기(설계 §5.2): SMALL_CLUSTER보다 큰 나무·바위 덩어리를 작은 덩어리부터, 덩어리 안은 처음 걸을 수 있는 땅에서
 * 가까운 칸부터(같으면 위·왼쪽) 줄 세워 ISLE_ZONES등분한다. 옛 자원 칸은 구역에 넣지 않는다(v40과 같은 구역).
 * 이 순서라 구역 k의 칸은 늘 구역 k−1까지 치운 땅 옆이다. 옛 자원 칸의 zone은 그 옆 칸이 처음 걸을 수 있게 되는 구역.
 */
function plan(layout: IsleLayoutId): Plan {
  const hit = PLANS.get(layout)
  if (hit) return hit
  const rows = ISLE_BASE[layout].rows
  const H = rows.length
  const W = rows[0].length
  const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H
  const nodeSet = new Set(NODE_SPOTS[layout].map(([x, y]) => key(x, y)))
  const flood = (start: { tx: number; ty: number }, ok: (x: number, y: number) => boolean): Set<string> => {
    const seen = new Set([key(start.tx, start.ty)])
    const q: [number, number][] = [[start.tx, start.ty]]
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i]
      for (const [dx, dy] of D4) {
        const nx = x + dx
        const ny = y + dy
        if (inMap(nx, ny) && !seen.has(key(nx, ny)) && ok(nx, ny)) {
          seen.add(key(nx, ny))
          q.push([nx, ny])
        }
      }
    }
    return seen
  }
  const ground = flood(ARRIVAL, (x, y) => WALK_CHARS.has(rows[y][x]))
  // 나무·바위 덩어리
  const seen = new Set<string>()
  const clusters: [number, number][][] = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!BLOCK_CHARS.has(rows[y][x]) || seen.has(key(x, y))) continue
    const comp: [number, number][] = [[x, y]]
    seen.add(key(x, y))
    for (let i = 0; i < comp.length; i++) {
      const [cx, cy] = comp[i]
      for (const [dx, dy] of D4) {
        const nx = cx + dx
        const ny = cy + dy
        if (inMap(nx, ny) && BLOCK_CHARS.has(rows[ny][nx]) && !seen.has(key(nx, ny))) {
          seen.add(key(nx, ny))
          comp.push([nx, ny])
        }
      }
    }
    clusters.push(comp)
  }
  const minXY = (c: [number, number][]) => c.reduce((m, p) => (p[0] < m[0] || (p[0] === m[0] && p[1] < m[1]) ? p : m))
  const big = clusters.filter((c) => c.length > SMALL_CLUSTER)
    .sort((a, b) => a.length - b.length || minXY(a)[1] - minXY(b)[1] || minXY(a)[0] - minXY(b)[0])
  const order: [number, number][] = []
  for (const c of big) {
    const cells = new Set(c.filter(([x, y]) => !nodeSet.has(key(x, y))).map(([x, y]) => key(x, y)))
    const depth = new Map<string, number>()
    const q: [number, number][] = []
    for (const k of cells) {
      const [x, y] = k.split(',').map(Number)
      if (D4.some(([dx, dy]) => ground.has(key(x + dx, y + dy)))) {
        depth.set(k, 0)
        q.push([x, y])
      }
    }
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i]
      for (const [dx, dy] of D4) {
        const k = key(x + dx, y + dy)
        if (cells.has(k) && !depth.has(k)) {
          depth.set(k, depth.get(key(x, y))! + 1)
          q.push([x + dx, y + dy])
        }
      }
    }
    order.push(...[...depth.keys()].map((k) => k.split(',').map(Number) as [number, number])
      .sort((a, b) => depth.get(key(...a))! - depth.get(key(...b))! || a[1] - b[1] || a[0] - b[0]))
  }
  const zones = new Map<string, number>()
  order.forEach(([x, y], i) => zones.set(key(x, y), 1 + Math.floor((i * ISLE_ZONES) / order.length)))
  const walkAfter = (k: number) => flood(ARRIVAL, (x, y) => WALK_CHARS.has(rows[y][x]) || (zones.get(key(x, y)) ?? Infinity) <= k)
  const reach = Array.from({ length: ISLE_ZONES + 1 }, (_, k) => walkAfter(k))
  const freed = NODE_SPOTS[layout].map(([tx, ty]): FreedSpot => {
    const zone = reach.findIndex((r) => D4.some(([dx, dy]) => r.has(key(tx + dx, ty + dy))))
    return { tx, ty, zone: zone < 0 ? Infinity : zone }
  })
  const p = { zones, freed }
  PLANS.set(layout, p)
  return p
}

/** 섬 모양의 옛 자원 칸 자리(풀밭이 되는 구역 포함) */
export function isleFreedSpots(layout: IsleLayoutId): readonly FreedSpot[] {
  return plan(layout).freed
}

/** 개간 칸 → 구역(1..ISLE_ZONES) */
export function isleZoneTiles(layout: IsleLayoutId): ReadonlyMap<string, number> {
  return plan(layout).zones
}

/**
 * 섬·집 맵을 정하는 값(주인의 섬 상태 중 그림에 쓰는 것).
 * farmDock: 농장행 배를 둔다(화면이 내 섬이고 기능 플래그 farm이 켜졌을 때만 켠다. 서버 규칙은 이 값을 쓰지 않는다)
 */
export type IsleShape = {
  layout: IsleLayoutId; cleared?: number; house?: number; placed?: readonly Placed[]; deco?: readonly DecoPlaced[]; farmDock?: boolean
  /** 옮긴 집 자리(집 5×3칸의 왼쪽 위 칸, v47). 없으면 섬 모양의 처음 자리 */
  housePos?: TilePos | null
  /** 옮긴 작업대 칸(v47). 없으면 처음 자리 */
  benchPos?: TilePos | null
}
export type TilePos = { tx: number; ty: number }
/** 집이 차지하는 칸 [가로, 세로]. 문은 아래 줄 가운데 */
export const HOUSE_SPAN: [number, number] = [5, 3]
/** 집 옮기기 값(JWD). 작업대 옮기기는 공짜 */
export const HOUSE_MOVE_COST = 5000

/** 섬 모양의 처음 집 자리(왼쪽 위 칸)·작업대 칸 */
export function isleDefaults(layout: IsleLayoutId): { house: TilePos; bench: TilePos } {
  const m = ISLE_BASE[layout].map
  const b = m.building!
  const bench = (ISLE_BASE[layout].opts.fixtures ?? []).find((f) => f.act.kind === 'workbench')!.front
  return { house: { tx: b.tx, ty: b.ty }, bench: { tx: bench.tx, ty: bench.ty - 1 } }
}
/** 지금 집 자리·작업대 칸(옮겼으면 그 자리) */
export function islePlaces(shape: IsleShape): { house: TilePos; bench: TilePos } {
  const d = isleDefaults(shape.layout)
  return { house: shape.housePos ?? d.house, bench: shape.benchPos ?? d.bench }
}
/** 집 문 앞 칸(집에서 나오면 서는 칸, 아래를 본다) */
export function isleDoorFront(shape: IsleShape): TileFacing {
  const { house } = islePlaces(shape)
  return { tx: house.tx + 2, ty: house.ty + HOUSE_SPAN[1], facing: 'down' }
}

/**
 * 농장행 배(개인 농장 설계 §4.1·§8): 두 섬 모양 모두 선착장 판자(24,32)에서 오른쪽 배를 본다.
 * 판자 칸이라 꾸미기를 놓을 수 없어 배가 있든 없든 꾸미기 규칙(canDecorate)은 같다.
 */
export const ISLE_FARM_DOCK: Dock = { front: { tx: 24, ty: 32, facing: 'right' }, target: 'farm', entry: FARM_ARRIVAL, boat: { tx: 25, ty: 32 } }

/** 집 단계별 섬 건물 그림 */
export const HOUSE_SPRITES = ['tent', 'hut', 'cottage', 'house', 'manor'] as const

const MAPS = new Map<string, MapDef>()
/**
 * 섬 모양·치운 구역 수·집 단계의 맵(치운 칸과 드러난 옛 자원 칸은 풀밭, 자원 칸 nodes는 없다). 같은 값이면 같은 객체.
 * 집 1단계부터 건물 그림이 바뀌고 문이 집 안(home)으로 가는 출구가 된다(텐트 안내는 빠진다).
 */
export function isleMap(layout: IsleLayoutId, cleared = 0, house = 0, deco: readonly DecoPlaced[] = [], farmDock = false, pos: { house?: TilePos | null; bench?: TilePos | null } = {}): MapDef {
  const c = Math.max(0, Math.min(ISLE_ZONES, Math.floor(cleared)))
  const h = Math.max(0, Math.min(HOUSE_MAX, Math.floor(house)))
  const def = isleDefaults(layout)
  const hp = pos.house ?? def.house
  const bp = pos.bench ?? def.bench
  const k = `${layout}:${c}:${h}:${farmDock ? 1 : 0}:${hp.tx},${hp.ty}:${bp.tx},${bp.ty}:${deco.map((d) => `${d.id}${d.rot ? 'r' : ''}@${d.tx},${d.ty}`).join(';')}`
  const hit = MAPS.get(k)
  if (hit) return hit
  const base = ISLE_BASE[layout]
  const { zones, freed } = plan(layout)
  const open = new Set(freed.filter((f) => f.zone <= c).map((f) => key(f.tx, f.ty)))
  // 바깥 꾸미기(D): 길 '=', 꽃밭 'f', 막는 것 'x'(그림은 props)
  const decoCells = new Map(deco.flatMap((d) => spanTiles(d.tx, d.ty, decoSpan(d.id, d.rot)).map((t) => [key(t.tx, t.ty), d.id] as const)))
  const decoChar = (id: DecoId) => DECO_GROUND_CHAR[id] ?? 'x'
  // 집·작업대(v47 옮기기): 처음 자리의 칸을 풀밭으로 지우고 지금 자리에 찍는다. 꾸미기보다 먼저다(겹치면 집이 이긴다)
  const inHouse = (x: number, y: number) => x >= hp.tx && x < hp.tx + HOUSE_SPAN[0] && y >= hp.ty && y < hp.ty + HOUSE_SPAN[1]
  const doorTx = hp.tx + 2
  const doorTy = hp.ty + HOUSE_SPAN[1] - 1
  const rows = base.rows.map((row, y) =>
    [...row].map((ch, x) => {
      if (inHouse(x, y)) return x === doorTx && y === doorTy ? 'D' : 'B'
      if (x === bp.tx && y === bp.ty) return 'j'
      const d = decoCells.get(key(x, y))
      if (d) return decoChar(d)
      if (STRUCT_CHARS.has(ch)) return ','
      return (zones.get(key(x, y)) ?? Infinity) <= c || open.has(key(x, y)) ? ',' : ch
    }).join(''))
  // 막는 꾸미기와, 걸어 다니지만 그림을 덧그리는 꾸미기(돌길)는 props로
  const props = deco.filter((d) => !decoWalkable(d.id) || DECO_OVERLAY.has(d.id)).map((d) => ({ tx: d.tx, ty: d.ty, sprite: decoSprite(d), ...(DECO_SPAN[d.id] ? { span: decoSpan(d.id, d.rot) } : {}) }))
  const docks = farmDock ? [...(base.opts.docks ?? []), ISLE_FARM_DOCK] : base.opts.docks
  // 고정물 앞 칸은 지금 자리 기준: 텐트 안내는 문 앞, 작업대는 그 아래 칸
  const fixtures = (base.opts.fixtures ?? []).map((f) => (f.act.kind === 'notice' ? { ...f, front: { tx: doorTx, ty: doorTy + 1, facing: 'up' as const } }
    : f.act.kind === 'workbench' ? { ...f, front: { tx: bp.tx, ty: bp.ty + 1, facing: 'up' as const } } : f))
  const opts: MapOpts = h === 0 ? { ...base.opts, props, docks, fixtures } : {
    ...base.opts,
    props,
    docks,
    buildingSprite: HOUSE_SPRITES[h],
    fixtures: fixtures.filter((f) => f.act.kind !== 'notice'),
    exits: [...(base.opts.exits ?? []), { at: { tx: doorTx, ty: doorTy, w: 1, h: 1 }, target: 'home', entry: homeArrival(h) }],
  }
  const map = defineMap('isle', rows, opts)
  if (MAPS.size > 256) MAPS.clear()
  MAPS.set(k, map)
  return map
}

const DECO_GROUND = new Set(['sand', 'grass', 'path', 'flower'])
/** 바닥을 바꾸는 꾸미기가 만드는 칸 글자(흙길·돌길 '=', 꽃밭 'f', 잔디밭 ',') */
const DECO_GROUND_CHAR: Readonly<Partial<Record<DecoId, string>>> = { path: '=', stonePath: '=', flowers: 'f', lawn: ',' }
/** 바닥 위에 그림을 덧그리는 걷는 꾸미기 */
const DECO_OVERLAY: ReadonlySet<DecoId> = new Set<DecoId>(['stonePath'])
/** 섬 행의 집·문·작업대 글자(지금 자리에 다시 찍는다) */
const STRUCT_CHARS = new Set(['B', 'D', 'j'])
/** 바닥 꾸미기를 놓아도 달라지지 않는 칸 종류(같은 바닥) */
const SAME_GROUND: Readonly<Partial<Record<DecoId, string>>> = { path: 'path', flowers: 'flower', lawn: 'grass' }
/**
 * 바깥 꾸미기를 놓을 수 있는가(설계 D §4.3, 서버·화면 같은 규칙): 꾸미기가 덮는 칸(DECO_SPAN, v45)이 모두 걸을 수 있는 땅(모래·풀·길·꽃, 돌길은 길 아닌 칸·꽃밭은 꽃 아닌 칸), 비어 있음,
 * 배에서 내리는 칸·고정물 앞·선착장 앞·집 문 앞 아님. 막는 것이면 놓은 뒤에도 지금 닿는 땅이 모두 닿고,
 * 맵에 자원 칸(nodes)이 있으면 그 칸마다 옆에 닿는 칸이 남아야 한다(v41부터 섬에는 없다).
 */
export function canDecorate(shape: IsleShape, tx: number, ty: number, id: DecoId, rot?: Rot): boolean {
  return canDecorateOn(mapOfShape(shape), shape, tx, ty, id, rot)
}

/** 섬 상태의 맵(농장 배 없이: 규칙 판정용) */
const mapOfShape = (shape: IsleShape): MapDef =>
  isleMap(shape.layout, shape.cleared ?? 0, shape.house ?? 0, shape.deco ?? [], false, { house: shape.housePos, bench: shape.benchPos })

/** canDecorate의 규칙을 주어진 섬 맵 m에서 본다(시험이 옛 자원 칸이 있던 맵과 견줄 때도 쓴다) */
export function canDecorateOn(m: MapDef, shape: IsleShape, tx: number, ty: number, id: DecoId, rot?: Rot): boolean {
  const deco = shape.deco ?? []
  const tiles = spanTiles(tx, ty, decoSpan(id, rot))
  const a = isleArrival(shape.layout)
  const b = m.building
  const fronts = [a, ...m.fixtures.map((f) => f.front), ...m.docks.map((d) => d.front), ...(b ? [{ tx: b.doorTx, ty: b.ty + b.h }] : [])]
  for (const t of tiles) {
    const kind = tileAt(m, t.tx, t.ty)
    if (!kind || !DECO_GROUND.has(kind) || !isWalkable(m, t.tx, t.ty, ALL_AREAS_OPEN)) return false
    if (decoAt(deco, t.tx, t.ty)) return false
    // 바닥을 바꾸는 꾸미기는 이미 같은 바닥인 칸에 놓지 않는다(돌길 → 길, 꽃밭 → 꽃: 놓아도 달라지는 게 없다, 2026-12-07)
    if (SAME_GROUND[id] === kind) return false
    if (fronts.some((f) => f.tx === t.tx && f.ty === t.ty)) return false
  }
  if (decoWalkable(id)) return true
  const blocked = new Set(tiles.map((t) => key(t.tx, t.ty)))
  const flood = (block: ReadonlySet<string>) => reach(m, a, block)
  const before = flood(new Set())
  const after = flood(blocked)
  if (after.size !== before.size - [...blocked].filter((k2) => before.has(k2)).length) return false
  return m.nodes.every((n) => !D4.some(([dx, dy]) => before.has(key(n.tx + dx, n.ty + dy))) || D4.some(([dx, dy]) => after.has(key(n.tx + dx, n.ty + dy))))
}

/** 도착 칸 a에서 걸어서 닿는 칸(block은 막힌 것으로 친다) */
function reach(m: MapDef, a: TilePos, block: ReadonlySet<string> = new Set()): Set<string> {
  const seen = new Set([key(a.tx, a.ty)])
  const q: [number, number][] = [[a.tx, a.ty]]
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i]
    for (const [dx, dy] of D4) {
      const k2 = key(x + dx, y + dy)
      if (!seen.has(k2) && !block.has(k2) && isWalkable(m, x + dx, y + dy, ALL_AREAS_OPEN)) {
        seen.add(k2)
        q.push([x + dx, y + dy])
      }
    }
  }
  return seen
}

/**
 * 집·작업대를 옮길 수 있는가(v47, 서버·화면 같은 규칙). next는 옮긴 뒤의 자리(집 왼쪽 위 칸·작업대 칸).
 * 새로 덮는 칸(집 5×3·작업대 1칸)은 모두 걸을 수 있는 땅(모래·풀·길·꽃)이고 꾸미기·다른 구조물·도착 칸·선착장 앞이 아니어야 한다
 * (지금 자기가 덮고 있는 칸은 괜찮다: 한 칸 옆으로도 옮긴다). 문 앞·작업대 앞 칸에 설 수 있고,
 * 옮긴 뒤에도 지금 닿는 땅이 모두 닿아야 한다.
 */
export function canMoveTo(shape: IsleShape, next: { house?: TilePos; bench?: TilePos }): boolean {
  const cur = islePlaces(shape)
  const house = next.house ?? cur.house
  const bench = next.bench ?? cur.bench
  if (![house, bench].every((p) => Number.isInteger(p.tx) && Number.isInteger(p.ty))) return false
  if (house.tx === cur.house.tx && house.ty === cur.house.ty && bench.tx === cur.bench.tx && bench.ty === cur.bench.ty) return false
  const { rows } = ISLE_BASE[shape.layout]
  if (house.tx < 1 || house.ty < 1 || house.tx + HOUSE_SPAN[0] >= rows[0].length || house.ty + HOUSE_SPAN[1] + 1 >= rows.length) return false
  if (bench.tx < 1 || bench.ty < 1 || bench.tx + 1 >= rows[0].length || bench.ty + 2 >= rows.length) return false
  const inHouse = (p: TilePos) => p.tx >= house.tx && p.tx < house.tx + HOUSE_SPAN[0] && p.ty >= house.ty && p.ty < house.ty + HOUSE_SPAN[1]
  const doorFront = { tx: house.tx + 2, ty: house.ty + HOUSE_SPAN[1] }
  const benchFront = { tx: bench.tx, ty: bench.ty + 1 }
  if (inHouse(bench) || inHouse(benchFront) || (bench.tx === doorFront.tx && bench.ty === doorFront.ty)) return false
  // 구조물 없는 땅: 집·작업대를 맵 밖으로 치울 수 없으니 지금 맵에서 구조물 칸을 풀밭으로 본다
  const m0 = mapOfShape(shape)
  const deco = shape.deco ?? []
  const a = isleArrival(shape.layout)
  const keep = [a, ...m0.docks.map((d) => d.front)]
  const ground = (p: TilePos) => {
    const ch = m0.rows[p.ty]?.[p.tx]
    const kind = tileAt(m0, p.tx, p.ty)
    return ch !== undefined && (STRUCT_CHARS.has(ch) || (kind !== null && DECO_GROUND.has(kind) && isWalkable(m0, p.tx, p.ty, ALL_AREAS_OPEN)))
  }
  const covered = [...spanTiles(house.tx, house.ty, HOUSE_SPAN), bench]
  for (const t of covered) {
    if (!ground(t) || decoAt(deco, t.tx, t.ty) || keep.some((f) => f.tx === t.tx && f.ty === t.ty)) return false
  }
  for (const f of [doorFront, benchFront]) {
    const d = decoAt(deco, f.tx, f.ty)
    if (!ground(f) || (d && !decoWalkable(d.id))) return false
  }
  const m1 = isleMap(shape.layout, shape.cleared ?? 0, shape.house ?? 0, deco, false, { house, bench })
  const before = reach(m0, a)
  const after = reach(m1, a)
  if (!after.has(key(doorFront.tx, doorFront.ty)) || !after.has(key(benchFront.tx, benchFront.ty))) return false
  for (const k2 of before) {
    const [x, y] = k2.split(',').map(Number)
    if (isWalkable(m1, x, y, ALL_AREAS_OPEN) && !after.has(k2)) return false
  }
  return true
}

/** 마을에서 배로 섬에 닿았을 때 서는 칸: 선착장 뿌리의 모래, 섬 쪽을 본다(두 모양 모두 같은 칸) */
export function isleArrival(_layout: IsleLayoutId): TileFacing {
  return { tx: 24, ty: 30, facing: 'up' }
}

const OWNER_RE = /^(?:isle|home|farm)-([0-9a-f]{32})$/
/** 주인 있는 장소(지역 id) */
const OWNED: readonly AreaId[] = ['isle', 'home', 'farm']
const PLACE_WORD: Readonly<Record<string, string>> = { isle: '섬', home: '집', farm: '농장' }
const compactId = (id: string): string => id.toLowerCase().replace(/-/g, '')

/** 접속 방·위치의 장소 키: 주인 있는 장소(섬·집·농장)는 `isle-<주인 id 32자>`·`home-<…>`·`farm-<…>`, 그 외엔 지역 id */
export function placeKey(area: AreaId, owner: string | null, floor?: number): string {
  if (area === 'mine') return `mine-${floor ?? 1}`
  return owner && OWNED.includes(area) ? `${area}-${compactId(owner)}` : area
}

/** 장소 키의 주인(하이픈 없는 32자). 주인 있는 장소 키가 아니면 null */
export function ownerOfPlaceKey(key: string): string | null {
  return OWNER_RE.exec(key)?.[1] ?? null
}

/** 장소 키의 화면 이름: 지역 이름, 내 섬·내 집·내 농장, "{아이디}의 섬", 모르는 주인이면 "누군가의 섬". 모르는 키면 null */
export function placeName(key: string, opts: { selfId: string | null; players: readonly { id: string; handle: string }[] }): string | null {
  const owner = ownerOfPlaceKey(key)
  if (owner) {
    const what = PLACE_WORD[key.slice(0, key.indexOf('-'))] ?? '섬'
    if (opts.selfId && compactId(opts.selfId) === owner) return `내 ${what}`
    const p = opts.players.find((x) => compactId(x.id) === owner)
    return p ? `${p.handle}의 ${what}` : `누군가의 ${what}`
  }
  const mine = /^mine-(\d{1,2})$/.exec(key)
  if (mine) return `폐광 ${Number(mine[1])}층`
  return AREAS.find((a) => a.id === key)?.name ?? null
}
