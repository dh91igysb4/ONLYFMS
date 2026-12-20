import { describe, expect, it } from 'vitest'
import { AREAS, DEFAULT_AREAS, type AreaId } from '../data.ts'
import {
  ALL_AREAS_OPEN,
  TILE,
  TILE_CHARS,
  exitAt,
  interactionAt,
  interactionNear,
  isWalkable,
  pierEnd,
  doorSpot,
  spotFor,
  tileAt,
  type Exit,
  type Facing,
  type MapDef,
  type MapDynamic,
  nearestDryTile,
  reachableTiles,
  type Opened,
  type TileFacing,
  type Vec,
} from '../map.ts'
import { feetBlocked } from '../walk.ts'
import { neighboursOf } from '../neighbours.ts'
import { MAPS, mapFor } from './index.ts'
import { CAVE } from './cave.ts'
import { STATUE_TILE, VAULT_FRONT, VAULT_TILES } from './village.ts'
import { mineMapOf } from '../mine/floors.ts'
import { genFloor } from '../mine/gen.ts'
import { MINE_DOOR_FRONT } from '../mine/nav.ts'
import { teleportFee } from '../teleport.ts'
import { ISLE_FARM_DOCK, isleMap } from '../isle.ts'
import { FARM_ARRIVAL, FARM_BEDS, FARM_MAP, FARM_SITES, ISLE_FROM_FARM, bedOfFixture, cropStage, farmBeds, farmCropCells, readyPlots, siteOfFixture } from './farm.ts'
import { newFarm } from '../farm/state.ts'
import { ISLE_LAYOUTS } from '../data.ts'

type Tile = { tx: number; ty: number }

const DIRS: Record<Facing, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
}
const FACINGS: Facing[] = ['up', 'down', 'left', 'right']
// 세계 지도의 바깥 맵들(실내 마을회관은 map.test.ts에서 따로 본다)
const ALL = (Object.values(MAPS) as MapDef[]).filter((m) => m.onWorldMap)

const center = (tx: number, ty: number): Vec => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 })
const key = (t: Tile): string => `${t.tx},${t.ty}`

function allTiles(map: MapDef): Tile[] {
  const out: Tile[] = []
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) out.push({ tx, ty })
  return out
}

/** 출구 칸: 가장자리 출구는 그 가장자리 줄의 from..to 범위, 안쪽 출구는 at 사각형 안의 걸을 수 있는 칸 */
function exitTiles(map: MapDef, exit: Exit): Tile[] {
  const out: Tile[] = []
  if ('at' in exit) {
    for (let ty = exit.at.ty; ty < exit.at.ty + exit.at.h; ty++)
      for (let tx = exit.at.tx; tx < exit.at.tx + exit.at.w; tx++) if (isWalkable(map, tx, ty, ALL_AREAS_OPEN)) out.push({ tx, ty })
    return out
  }
  for (let i = exit.from; i <= exit.to; i++) {
    const t =
      exit.edge === 'n' ? { tx: i, ty: 0 }
      : exit.edge === 's' ? { tx: i, ty: map.h - 1 }
      : exit.edge === 'w' ? { tx: 0, ty: i }
      : { tx: map.w - 1, ty: i }
    if (isWalkable(map, t.tx, t.ty, ALL_AREAS_OPEN)) out.push(t)
  }
  return out
}

/** 출구 종류: 가장자리 방향(n/s/e/w) 또는 안쪽 출구 'at' */
const exitSide = (e: Exit): string => ('edge' in e ? e.edge : 'at')

function onBorder(map: MapDef, t: Tile): boolean {
  return t.tx === 0 || t.ty === 0 || t.tx === map.w - 1 || t.ty === map.h - 1
}

/** 기본 지역(마을·강·숲)만 열린 상태 */
const BASE_OPEN: Opened = new Set<AreaId>(DEFAULT_AREAS)

// 4방향 BFS. 시작 타일에서 각 걷기 타일까지의 걸음 수. opened를 주지 않으면 모든 지역이 열린 것으로 본다.
const LOW: MapDynamic = { tide: 'low', holes: new Set() }

function bfs(map: MapDef, from: Tile, opened: Opened = ALL_AREAS_OPEN, dyn?: MapDynamic): Map<string, number> {
  const dist = new Map<string, number>([[key(from), 0]])
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const { tx, ty } = queue[i]
    const d = dist.get(`${tx},${ty}`)!
    for (const { dx, dy } of Object.values(DIRS)) {
      const n = { tx: tx + dx, ty: ty + dy }
      if (!isWalkable(map, n.tx, n.ty, opened, dyn) || dist.has(key(n))) continue
      dist.set(key(n), d + 1)
      queue.push(n)
    }
  }
  return dist
}

/** 다른 맵에서 이 맵으로 들어오는 출구·선착장들의 도착점 */
function arrivalsInto(map: MapDef): TileFacing[] {
  return ALL.flatMap((m) => [...m.exits, ...m.docks].filter((e) => e.target === map.id).map((e) => e.entry))
}

const manhattan = (a: Tile, b: Tile): number => Math.abs(a.tx - b.tx) + Math.abs(a.ty - b.ty)

/** 기본 지역에서만 들어올 수 있는 도착점(잠긴 상태에서 실제로 설 수 있는 곳). 마을은 SPAWN도 */
function baseStarts(map: MapDef): Tile[] {
  const starts = ALL.filter((m) => DEFAULT_AREAS.includes(m.id))
    .flatMap((m) => [...m.exits, ...m.docks].filter((e) => e.target === map.id).map(({ entry: { tx, ty } }) => ({ tx, ty })))
  if (map.id === 'village') starts.push(doorSpot(map)!)
  return starts
}

describe('맵 등록부', () => {
  it('모든 지역에 맵이 있고 mapFor가 같은 값을 준다', () => {
    expect(Object.keys(MAPS).sort()).toEqual(['cape', 'cave', 'farm', 'floe', 'forest', 'gorge', 'hall', 'hall2', 'island', 'lake', 'river', 'summit', 'swamp', 'tideflat', 'village', 'wreck'])
    // 내 섬(isle)은 섬 모양마다, 광산(mine)은 층마다 맵이 달라 등록부에 없다(isle.test.ts, mine/floors.test.ts)
    for (const { id } of AREAS) {
      if (id === 'isle' || id === 'home' || id === 'mine') continue
      expect(mapFor(id)).toBe(MAPS[id])
      expect(mapFor(id)!.id).toBe(id)
    }
  })

  it('동굴만 실내(indoor)다', () => {
    for (const map of ALL) expect(map.indoor, map.id).toBe(map.id === 'cave')
  })
})

describe.each(ALL.map((m) => [m.id, m] as const))('맵 %s', (_id, map) => {
  it('크기 범위, 행 길이 같음, 모르는 글자 없음', () => {
    expect(map.w).toBeGreaterThanOrEqual(40)
    expect(map.w).toBeLessThanOrEqual(56)
    expect(map.h).toBeGreaterThanOrEqual(30)
    expect(map.h).toBeLessThanOrEqual(52)
    expect(map.rows.length).toBe(map.h)
    for (const row of map.rows) {
      expect(row.length).toBe(map.w)
      for (const ch of row) expect(TILE_CHARS[ch], `char ${JSON.stringify(ch)}`).toBeDefined()
    }
  })

  it('테두리: 출구 칸과 이웃 맵에 맞닿은 칸을 빼고 걸을 수 있는 칸이 없다', () => {
    const exits = new Set(map.exits.flatMap((e) => exitTiles(map, e)).map(key))
    // 한 장처럼 이어진 이웃 맵(neighboursOf)과 맞닿은 변의 칸: 바깥 칸이 이웃 맵 안이다
    const seamed = (t: Tile) => [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => {
      const x = (t.tx + dx) * TILE
      const y = (t.ty + dy) * TILE
      if (t.tx + dx >= 0 && t.ty + dy >= 0 && t.tx + dx < map.w && t.ty + dy < map.h) return false
      return neighboursOf(map).some((n) => x >= n.ox && y >= n.oy && x < n.ox + n.map.w * TILE && y < n.oy + n.map.h * TILE)
    })
    for (const t of allTiles(map)) {
      if (!onBorder(map, t) || !isWalkable(map, t.tx, t.ty, ALL_AREAS_OPEN)) continue
      expect(exits.has(key(t)) || seamed(t), `(${t.tx},${t.ty})`).toBe(true)
    }
  })

  it('출구 짝: 출구나 선착장이 하나는 있고, 모든 출구(가장자리·안쪽)의 target 맵이 있고, 그 맵에 되돌아오는 출구가 있다', () => {
    expect(map.exits.length + map.docks.length).toBeGreaterThan(0)
    for (const e of map.exits) {
      expect(exitTiles(map, e).length, `${map.id}→${e.target} 출구 칸`).toBeGreaterThan(0)
      const target = mapFor(e.target)
      expect(target, `${map.id}→${e.target}`).not.toBeNull()
      expect(target!.exits.some((back) => back.target === map.id), `${e.target}→${map.id}`).toBe(true)
    }
  })

  it('선착장 짝: target 맵에 되돌아오는 선착장이 있고, entry는 그 선착장 front에서 0~2칸 안의 걸을 수 있는 칸이며 도착하자마자 배를 타지 않는다', () => {
    for (const d of map.docks) {
      const target = mapFor(d.target)!
      const back = target.docks.find((x) => x.target === map.id)
      expect(back, `${d.target}→${map.id} 선착장`).toBeDefined()
      const { tx, ty, facing } = d.entry
      const label = `${map.id}→${d.target} (${tx},${ty})`
      expect(isWalkable(target, tx, ty, ALL_AREAS_OPEN), label).toBe(true)
      expect(feetBlocked(target, center(tx, ty).x, center(tx, ty).y, ALL_AREAS_OPEN), label).toBe(false)
      expect(exitAt(target, center(tx, ty)), label).toBeNull()
      expect(manhattan(d.entry, back!.front), label).toBeLessThanOrEqual(2)
      expect(interactionAt(target, center(tx, ty), facing, ALL_AREAS_OPEN)?.kind, label).not.toBe('dock')
    }
  })

  it('도착점: 걸을 수 있고, feetBlocked가 아니고, exitAt이 null이며, 출구 칸이 아니고 되돌아가는 출구 칸에서 1~2칸 안', () => {
    const arrivals = arrivalsInto(map)
    expect(arrivals.length).toBeGreaterThan(0)
    const allExitTiles = map.exits.flatMap((e) => exitTiles(map, e))
    for (const e of ALL.flatMap((m) => m.exits.filter((x) => x.target === map.id).map((x) => ({ from: m.id, entry: x.entry })))) {
      const { tx, ty } = e.entry
      const label = `${e.from}→${map.id} (${tx},${ty})`
      expect(isWalkable(map, tx, ty, ALL_AREAS_OPEN), label).toBe(true)
      const pos = center(tx, ty)
      expect(feetBlocked(map, pos.x, pos.y, ALL_AREAS_OPEN), label).toBe(false)
      expect(exitAt(map, pos), label).toBeNull()
      for (const t of allExitTiles) expect(Math.abs(t.tx - tx) + Math.abs(t.ty - ty), label).toBeGreaterThanOrEqual(1)
      const back = map.exits.find((x) => x.target === e.from)!
      const near = Math.min(...exitTiles(map, back).map((t) => Math.abs(t.tx - tx) + Math.abs(t.ty - ty)))
      expect(near, label).toBeGreaterThanOrEqual(1)
      expect(near, label).toBeLessThanOrEqual(2)
    }
  })

  it('연결(전부 열림): 도착점(마을은 SPAWN도)에서 모든 출구 칸·선착장 front와 그 지역 모든 낚시 자리에 닿는다', () => {
    const starts: Tile[] = arrivalsInto(map).map(({ tx, ty }) => ({ tx, ty }))
    if (map.id === 'village') starts.push(doorSpot(map)!)
    const spots = AREAS.find((a) => a.id === map.id)!.spots
    for (const start of starts) {
      const dist = bfs(map, start)
      for (const e of map.exits) for (const t of exitTiles(map, e)) expect(dist.has(key(t)), `출구 칸 (${t.tx},${t.ty})`).toBe(true)
      for (const d of map.docks) expect(dist.has(key(d.front)), `선착장 front (${d.front.tx},${d.front.ty})`).toBe(true)
      // 물때 맵의 자리는 썰물에 걸어 닿으면 된다(갯골은 썰물에만 열린다)
      const spotDist = map.tidal ? bfs(map, start, ALL_AREAS_OPEN, LOW) : dist
      // 얼음 구멍 자리는 뚫을 수 있는 얼음을 보면 된다(drill)
      for (const spot of spots) {
        const reach = allTiles(map).some(
          (t) =>
            spotDist.has(key(t)) &&
            FACINGS.some(
              (f) =>
                spotFor(map, tileAt(map, t.tx, t.ty), tileAt(map, t.tx + DIRS[f].dx, t.ty + DIRS[f].dy)) === spot ||
                (map.spots.hole === spot && interactionAt(map, center(t.tx, t.ty), f, ALL_AREAS_OPEN)?.kind === 'drill'),
            ),
        )
        expect(reach, `${map.id} 자리 ${spot}`).toBe(true)
      }
    }
  })

  it('exitAt: 출구 칸 중앙 → 그 출구, 출구 바로 안쪽 칸 → null', () => {
    for (const e of map.exits) {
      for (const t of exitTiles(map, e)) {
        expect(exitAt(map, center(t.tx, t.ty))).toBe(e)
        if (!('edge' in e)) continue
        const inward = e.edge === 'n' ? { tx: t.tx, ty: 1 } : e.edge === 's' ? { tx: t.tx, ty: map.h - 2 } : e.edge === 'w' ? { tx: 1, ty: t.ty } : { tx: map.w - 2, ty: t.ty }
        expect(exitAt(map, center(inward.tx, inward.ty)), `(${inward.tx},${inward.ty})`).toBeNull()
      }
    }
  })
})

describe('상점', () => {
  it('바깥 맵에서는 마을만 건물이 있고, 어느 걸을 수 있는 칸·방향에서도 interactionAt이 shop을 주지 않는다(상점은 회관 자판기)', () => {
    expect(MAPS.village!.building).not.toBeNull()
    for (const t of allTiles(MAPS.village!)) {
      if (!isWalkable(MAPS.village!, t.tx, t.ty, ALL_AREAS_OPEN)) continue
      for (const f of FACINGS) expect(interactionAt(MAPS.village!, center(t.tx, t.ty), f, ALL_AREAS_OPEN)?.kind).not.toBe('shop')
    }
    for (const map of ALL.filter((m) => m.id !== 'village')) {
      expect(map.building).toBeNull()
      for (const t of allTiles(map)) {
        if (!isWalkable(map, t.tx, t.ty, ALL_AREAS_OPEN)) continue
        for (const f of FACINGS) expect(interactionAt(map, center(t.tx, t.ty), f, ALL_AREAS_OPEN)?.kind, `${map.id} (${t.tx},${t.ty}) ${f}`).not.toBe('shop')
      }
    }
  })
})

describe('마을', () => {
  const village = MAPS.village!

  it('회관 건물·SPAWN 불변, 부두 끝→회관 문 앞 최단 경로 34칸', () => {
    expect(village.building).toEqual({ tx: 4, ty: 1, w: 14, h: 7, doorTx: 13 })
    expect(village.spawn).toEqual({ pos: center(13, 8), facing: 'down' })
    const end = pierEnd(village)!
    expect(bfs(village, doorSpot(village)!).get(key(end))).toBe(34)
  })

  it('북쪽 출구는 강, 서쪽 출구는 갯벌, 동쪽 출구는 등대 갯바위로 간다', () => {
    expect(village.exits.map((e) => [exitSide(e), e.target])).toEqual([['n', 'river'], ['w', 'tideflat'], ['at', 'hall'], ['at', 'hall'], ['e', 'cape']])
  })

  it('선착장 하나(→ 섬): 잠긴 상태에서 걸어서 front에 닿고 그 자리·방향이 dock, front는 부두 끝이 아니다', () => {
    expect(village.docks.map((d) => d.target)).toEqual(['island'])
    const dock = village.docks[0]
    const end = pierEnd(village)!
    expect(key(dock.front)).not.toBe(key(end))
    expect(tileAt(village, dock.front.tx, dock.front.ty)).toBe('dock')
    expect(bfs(village, doorSpot(village)!, BASE_OPEN).has(key(dock.front))).toBe(true)
    expect(interactionAt(village, center(dock.front.tx, dock.front.ty), dock.front.facing, BASE_OPEN)).toEqual({ kind: 'dock', target: 'island' })
  })

  it('부두 끝에서 물을 보면 선착장이 생겨도 여전히 fish/pier', () => {
    const end = pierEnd(village)!
    for (const f of ['left', 'right', 'down'] as Facing[]) {
      expect(interactionAt(village, center(end.tx, end.ty), f, BASE_OPEN), f).toEqual({ kind: 'fish', spot: 'pier' })
    }
  })
})

describe('강·숲 출구', () => {
  it('강: 남쪽 → 마을, 서쪽 → 숲, 북쪽 → 산 호수, 동쪽 → 안개 계곡', () => {
    const river = MAPS.river!
    expect(river.exits.map((e) => [exitSide(e), e.target]).sort()).toEqual([['e', 'gorge'], ['n', 'lake'], ['s', 'village'], ['w', 'forest']])
  })

  it('강: 다리가 있고 다리 위에서 강을 보면 river', () => {
    const river = MAPS.river!
    const bridge = allTiles(river).find((t) => tileAt(river, t.tx, t.ty) === 'bridge')
    expect(bridge).toBeDefined()
    const f = FACINGS.find((d) => tileAt(river, bridge!.tx + DIRS[d].dx, bridge!.ty + DIRS[d].dy) === 'river')!
    expect(interactionAt(river, center(bridge!.tx, bridge!.ty), f, ALL_AREAS_OPEN)).toEqual({ kind: 'fish', spot: 'river' })
  })

  it('숲: 동쪽 → 강, 안쪽(동굴 입구) → 동굴, 연못·폭포·웅덩이·절벽이 있다', () => {
    const forest = MAPS.forest!
    expect(forest.exits.map((e) => [exitSide(e), e.target])).toEqual([['e', 'river'], ['at', 'cave'], ['w', 'swamp'], ['s', 'tideflat']])
    const cave = forest.exits.find((e) => e.target === 'cave')!
    for (const t of exitTiles(forest, cave)) expect(tileAt(forest, t.tx, t.ty)).toBe('cave-mouth')
    const kinds = new Set(allTiles(forest).map((t) => tileAt(forest, t.tx, t.ty)))
    for (const k of ['pond', 'falls', 'basin', 'cliff', 'tree'] as const) expect(kinds.has(k), k).toBe(true)
  })
})

describe('잠긴 문', () => {
  // [맵, 문 지역, 모양, 문 너머 출구 target]
  const CASES = [
    ['river', 'lake', 'broken-bridge'],
    ['river', 'gorge', 'rubble'],
    ['village', 'cape', 'rubble'],
    ['forest', 'cave', 'rubble'],
    ['village', 'tideflat', 'driftwood'],
    ['forest', 'swamp', 'vines'],
    ['lake', 'summit', 'snowdrift'],
  ] as const

  it.each(CASES)('%s: %s 문(%s)이 하나 있다', (id, area, look) => {
    const map = MAPS[id]!
    expect(map.gates.filter((g) => g.area === area).map((g) => g.look)).toEqual([look])
  })

  it('문이 있는 맵은 강(산 호수·계곡)·숲(동굴·늪지)·마을(갯벌·갯바위)·산 호수(산정)뿐', () => {
    const gated = ALL.filter((m) => m.gates.length > 0).map((m) => [m.id, m.gates.map((g) => g.area)])
    expect(gated).toEqual([['village', ['tideflat', 'cape']], ['river', ['lake', 'gorge']], ['forest', ['cave', 'swamp']], ['lake', ['summit']]])
  })

  it('강의 무너진 다리 칸은 rows에서 다리(H)다(열리면 그대로 건넌다)', () => {
    const { tiles } = MAPS.river!.gates.find((g) => g.area === 'lake')!
    for (let ty = tiles.ty; ty < tiles.ty + tiles.h; ty++) for (let tx = tiles.tx; tx < tiles.tx + tiles.w; tx++) {
      expect(tileAt(MAPS.river!, tx, ty), `(${tx},${ty})`).toBe('bridge')
    }
  })

  it.each(CASES)('잠김: 기본 지역만 열렸을 때 %s에서 %s 출구 칸에 걸어서 닿지 못하고, 열면 닿는다', (id, area) => {
    const map = MAPS[id]!
    const exit = map.exits.find((e) => e.target === area)!
    const tiles = exitTiles(map, exit)
    expect(tiles.length).toBeGreaterThan(0)
    const starts = baseStarts(map)
    expect(starts.length).toBeGreaterThan(0)
    for (const start of starts) {
      const locked = bfs(map, start, BASE_OPEN)
      for (const t of tiles) expect(locked.has(key(t)), `잠김 ${id} (${t.tx},${t.ty})`).toBe(false)
      const open = bfs(map, start, new Set<AreaId>([...DEFAULT_AREAS, area]))
      for (const t of tiles) expect(open.has(key(t)), `열림 ${id} (${t.tx},${t.ty})`).toBe(true)
    }
  })

  it.each(CASES)('문 front: 잠긴 %s에서 걸어서 닿고, 그 자리·방향의 interactionAt이 gate(%s), 열면 gate가 아니다', (id, area) => {
    const map = MAPS[id]!
    const { front } = map.gates.find((g) => g.area === area)!
    for (const start of baseStarts(map)) expect(bfs(map, start, BASE_OPEN).has(key(front))).toBe(true)
    const pos = center(front.tx, front.ty)
    expect(interactionAt(map, pos, front.facing, BASE_OPEN)).toEqual({ kind: 'gate', area })
    expect(interactionAt(map, pos, front.facing, ALL_AREAS_OPEN)?.kind).not.toBe('gate')
  })

  it('섬으로는 걸어서 가는 길이 없다: 마을 선착장은 출구가 아니고, 섬에는 출구가 없다', () => {
    expect(MAPS.village!.exits.some((e) => e.target === 'island')).toBe(false)
    expect(MAPS.island!.exits).toEqual([])
  })
})

describe('새 지역 맵', () => {
  const kinds = (map: MapDef) => new Set(allTiles(map).map((t) => tileAt(map, t.tx, t.ty)))

  it('산 호수: 남쪽 → 강, 호수 물이 있고 lake 자리', () => {
    const lake = MAPS.lake!
    expect(lake.exits.map((e) => [exitSide(e), e.target])).toEqual([['s', 'river'], ['n', 'summit']])
    expect(lake.spots).toEqual({ lake: 'lake' })
    for (const k of ['lake', 'tree', 'rock', 'grass'] as const) expect(kinds(lake).has(k), k).toBe(true)
  })

  it('동굴: 남쪽 → 숲, 웅덩이·수정·용암이 있고 입구에서 멀수록 cave1 → cave2 → cave3', () => {
    const cave = MAPS.cave!
    expect(cave.exits.map((e) => [exitSide(e), e.target])).toEqual([['s', 'forest']])
    expect(cave.spots).toEqual({ 'cave-pool': 'cave1', crystal: 'cave2', lava: 'cave3' })
    const entry = MAPS.forest!.exits.find((e) => e.target === 'cave')!.entry
    const dist = bfs(cave, entry)
    // 각 자리를 처음 낚을 수 있는 칸까지의 걸음 수
    const nearest = (spot: string): number =>
      Math.min(
        ...allTiles(cave)
          .filter((t) => dist.has(key(t)) && FACINGS.some((f) => spotFor(cave, tileAt(cave, t.tx, t.ty), tileAt(cave, t.tx + DIRS[f].dx, t.ty + DIRS[f].dy)) === spot))
          .map((t) => dist.get(key(t))!),
      )
    expect(nearest('cave1')).toBeLessThan(nearest('cave2'))
    expect(nearest('cave2')).toBeLessThan(nearest('cave3'))
  })

  it('동굴: 용암은 모래 옆에 없다(물가 거품이 생기지 않게)', () => {
    const cave = MAPS.cave!
    for (const t of allTiles(cave)) {
      if (tileAt(cave, t.tx, t.ty) !== 'lava') continue
      for (const { dx, dy } of Object.values(DIRS)) expect(tileAt(cave, t.tx + dx, t.ty + dy), `(${t.tx},${t.ty})`).not.toBe('sand')
    }
  })

  it('섬: 출구 없음, 선착장 하나(→ 마을), 모래·야자수·석호·바다가 있고 sea·lagoon 자리', () => {
    const island = MAPS.island!
    expect(island.docks.map((d) => d.target)).toEqual(['village', 'wreck'])
    expect(island.spots).toEqual({ water: 'sea', lagoon: 'lagoon' })
    for (const k of ['sand', 'palm', 'lagoon', 'water', 'dock'] as const) expect(kinds(island).has(k), k).toBe(true)
    const { front } = island.docks[0]
    expect(interactionAt(island, center(front.tx, front.ty), front.facing, ALL_AREAS_OPEN)).toEqual({ kind: 'dock', target: 'village' })
  })

  it('배는 물 위에 그린다(배 두 칸이 모두 물)', () => {
    for (const map of ALL) {
      for (const d of map.docks) {
        for (const dx of [0, 1]) expect(tileAt(map, d.boat.tx + dx, d.boat.ty), `${map.id} 배 (${d.boat.tx + dx},${d.boat.ty})`).toBe('water')
      }
    }
  })
})

describe('순간이동기', () => {
  const tp = (map: MapDef) => map.teleporter!
  /** 구조물을 바라보는 방향 하나(front에서) */
  const facingInto = (map: MapDef): Facing =>
    FACINGS.find((f) => {
      const { tiles } = tp(map)
      const t = { tx: tp(map).front.tx + DIRS[f].dx, ty: tp(map).front.ty + DIRS[f].dy }
      return t.tx >= tiles.tx && t.tx < tiles.tx + tiles.w && t.ty >= tiles.ty && t.ty < tiles.ty + tiles.h
    })!

  it.each(ALL.map((m) => [m.id, m] as const))('%s: 2×2 이동기, 칸은 rows에서 땅이고 어떤 열림에서도 못 걷는다', (_id, map) => {
    expect(map.teleporter).not.toBeNull()
    const { tiles } = tp(map)
    expect([tiles.w, tiles.h]).toEqual([2, 2])
    for (let ty = tiles.ty; ty < tiles.ty + 2; ty++) for (let tx = tiles.tx; tx < tiles.tx + 2; tx++) {
      expect(['grass', 'sand', 'path', 'cave-floor', 'snow', 'deck'], `(${tx},${ty})`).toContain(tileAt(map, tx, ty))
      expect(isWalkable(map, tx, ty, ALL_AREAS_OPEN), `(${tx},${ty})`).toBe(false)
      expect(isWalkable(map, tx, ty, BASE_OPEN), `(${tx},${ty})`).toBe(false)
    }
  })

  it.each(ALL.map((m) => [m.id, m] as const))('%s: front는 걸을 수 있고 출구·문·선착장 자리가 아니며, 도착 방향으로는 안 열리고 구조물을 보면 열린다', (_id, map) => {
    const { front } = tp(map)
    const pos = center(front.tx, front.ty)
    expect(isWalkable(map, front.tx, front.ty, ALL_AREAS_OPEN)).toBe(true)
    expect(feetBlocked(map, pos.x, pos.y, ALL_AREAS_OPEN)).toBe(false)
    expect(exitAt(map, pos)).toBeNull()
    for (const g of map.gates) for (let ty = g.tiles.ty; ty < g.tiles.ty + g.tiles.h; ty++) for (let tx = g.tiles.tx; tx < g.tiles.tx + g.tiles.w; tx++) {
      expect(key({ tx, ty })).not.toBe(key(front))
    }
    for (const d of map.docks) expect(key(d.front)).not.toBe(key(front))
    expect(interactionAt(map, pos, front.facing, ALL_AREAS_OPEN)).toBeNull()
    expect(interactionAt(map, pos, facingInto(map), ALL_AREAS_OPEN)).toEqual({ kind: 'teleporter' })
  })

  it.each(ALL.map((m) => [m.id, m] as const))('%s: front는 실제 도착점에서 걸어 닿는다(기본 맵은 기본 지역만, 해금 맵은 그 지역을 연 상태)', (id, map) => {
    const base = DEFAULT_AREAS.includes(id)
    // 해금 맵: 그 지역과, 그 지역으로 가는 길이 있는 지역(산정 ← 산 호수, 난파선 ← 섬)을 연 상태
    const via = ALL.filter((m) => [...m.exits, ...m.docks].some((e) => e.target === id)).map((m) => m.id)
    const opened: Opened = base ? BASE_OPEN : new Set<AreaId>([...DEFAULT_AREAS, ...via, id])
    const starts = base
      ? baseStarts(map)
      : ALL.filter((m) => opened.has(m.id)).flatMap((m) => [...m.exits, ...m.docks].filter((e) => e.target === id).map(({ entry: { tx, ty } }) => ({ tx, ty })))
    expect(starts.length).toBeGreaterThan(0)
    for (const s of starts) expect(bfs(map, s, opened).has(key(tp(map).front)), `${id} from (${s.tx},${s.ty})`).toBe(true)
  })

  it.each(ALL.map((m) => [m.id, m] as const))('%s: 도착 자리 바로 아래 칸에 나무·야자수가 없다(윗부분이 도착한 캐릭터를 가리지 않게)', (_id, map) => {
    const { front } = tp(map)
    expect(['tree', 'palm', 'snowpine', 'mast']).not.toContain(tileAt(map, front.tx, front.ty + 1))
  })

  it('세계 원점은 맵마다 다르고, 섬은 멀리 있다', () => {
    const origins = ALL.map((m) => key(m.world))
    expect(new Set(origins).size).toBe(ALL.length)
    expect(MAPS.village!.world).toEqual({ tx: 0, ty: 0 })
    const island = MAPS.island!.world
    expect(Math.hypot(island.tx, island.ty)).toBeGreaterThan(500)
  })
})

// ---------------------------------------------------------------- 낚시 5부 M2: 갯벌·늪지
describe('갯벌·늪지 맵', () => {
  const flat = MAPS.tideflat!
  const swamp = MAPS.swamp!
  const HIGH: MapDynamic = { tide: 'high', holes: new Set() }
  const kindsOf = (map: MapDef) => new Set(allTiles(map).map((t) => tileAt(map, t.tx, t.ty)))
  const fromVillage = MAPS.village!.exits.find((e) => e.target === 'tideflat')!.entry
  const fromForest = MAPS.forest!.exits.find((e) => e.target === 'swamp')!.entry

  it('마을 서쪽 끝 문: (1,19)~(1,21) 통나무 더미, 앞 (2,20) 왼쪽', () => {
    const g = MAPS.village!.gates.find((x) => x.area === 'tideflat')!
    expect(g).toEqual({ area: 'tideflat', tiles: { tx: 1, ty: 19, w: 1, h: 3 }, look: 'driftwood', front: { tx: 2, ty: 20, facing: 'left' } })
  })

  it('숲 서쪽 문: 덩굴, 기존 동쪽·동굴 출구와 동굴 문은 그대로', () => {
    const forest = MAPS.forest!
    expect(forest.gates.find((g) => g.area === 'swamp')!.look).toBe('vines')
    expect(forest.gates.find((g) => g.area === 'cave')).toEqual({ area: 'cave', tiles: { tx: 35, ty: 5, w: 1, h: 1 }, look: 'rubble', front: { tx: 35, ty: 6, facing: 'up' } })
    expect(forest.exits[0]).toEqual({ edge: 'e', from: 6, to: 7, target: 'river', entry: { tx: 2, ty: 6, facing: 'right' } })
  })

  it('갯벌: 물때 맵, 동쪽 → 마을, 진흙·갯골·갈대·강·바다가 있고 자리는 estuary·creek', () => {
    expect([flat.tidal, flat.fog, flat.indoor]).toEqual([true, false, false])
    expect(flat.exits.map((e) => [exitSide(e), e.target])).toEqual([['e', 'village'], ['n', 'forest']])
    expect(flat.spots).toEqual({ river: 'estuary', water: 'estuary', mud: 'estuary', creek: 'creek' })
    for (const k of ['mud', 'creek', 'reed', 'river', 'water', 'sand'] as const) expect(kindsOf(flat).has(k), k).toBe(true)
  })

  it('갯벌: 갯골 칸에 상하좌우로 붙은 늘 걷는 칸이 없다', () => {
    for (const t of allTiles(flat)) {
      if (tileAt(flat, t.tx, t.ty) !== 'creek') continue
      for (const { dx, dy } of Object.values(DIRS)) expect(isWalkable(flat, t.tx + dx, t.ty + dy, ALL_AREAS_OPEN, HIGH), `(${t.tx},${t.ty})+(${dx},${dy})`).toBe(false)
    }
  })

  it('갯벌: 밀물이면 도착점에서 닿는 어느 칸·방향에서도 갯골 낚시가 없고, 썰물이면 닿는다', () => {
    const high = reachableTiles(flat, [fromVillage], ALL_AREAS_OPEN, HIGH)
    const low = reachableTiles(flat, [fromVillage], ALL_AREAS_OPEN, LOW)
    const creekAt = (keys: ReadonlySet<string>, dyn: MapDynamic) =>
      [...keys].some((k) => {
        const [tx, ty] = k.split(',').map(Number)
        return FACINGS.some((f) => {
          const it = interactionAt(flat, center(tx, ty), f, ALL_AREAS_OPEN, dyn)
          return it?.kind === 'fish' && it.spot === 'creek'
        })
      })
    expect(creekAt(high, HIGH)).toBe(false)
    expect(creekAt(low, LOW)).toBe(true)
    // 밀물에도 하구 낚시는 된다
    expect([...high].some((k) => {
      const [tx, ty] = k.split(',').map(Number)
      return FACINGS.some((f) => interactionAt(flat, center(tx, ty), f, ALL_AREAS_OPEN, HIGH)?.kind === 'fish')
    })).toBe(true)
  })

  it('갯벌: 모든 진흙 칸에서 nearestDryTile이 있고 그 칸은 도착점에서 밀물에도 걸어 닿는다', () => {
    const high = reachableTiles(flat, [fromVillage], ALL_AREAS_OPEN, HIGH)
    for (const t of allTiles(flat)) {
      if (tileAt(flat, t.tx, t.ty) !== 'mud') continue
      const dry = nearestDryTile(flat, t, ALL_AREAS_OPEN)
      expect(dry, `(${t.tx},${t.ty})`).not.toBeNull()
      expect(high.has(key(dry!)), `(${t.tx},${t.ty}) → (${dry!.tx},${dry!.ty})`).toBe(true)
    }
  })

  it('늪지: 안개 맵, 동쪽 → 숲, 늪·수렁·데크·고사목·갈대가 있고 자리는 marsh·bog', () => {
    expect([swamp.fog, swamp.tidal, swamp.indoor, swamp.snowy]).toEqual([true, false, false, false])
    expect(swamp.exits.map((e) => [exitSide(e), e.target])).toEqual([['e', 'forest']])
    expect(swamp.spots).toEqual({ marsh: 'marsh', bog: 'bog' })
    for (const k of ['marsh', 'bog', 'boardwalk', 'deadtree', 'reed', 'grass'] as const) expect(kindsOf(swamp).has(k), k).toBe(true)
  })

  it('늪지: 수렁 옆 걷는 칸은 모두 나무 데크다(데크 끝에서만 보인다), 수렁 웅덩이는 둘', () => {
    const bogTiles = allTiles(swamp).filter((t) => tileAt(swamp, t.tx, t.ty) === 'bog')
    for (const t of bogTiles) {
      for (const { dx, dy } of Object.values(DIRS)) {
        const n = { tx: t.tx + dx, ty: t.ty + dy }
        if (isWalkable(swamp, n.tx, n.ty, ALL_AREAS_OPEN)) expect(tileAt(swamp, n.tx, n.ty), `(${n.tx},${n.ty})`).toBe('boardwalk')
      }
    }
    // 4방향으로 이어진 수렁 덩어리 수
    const seen = new Set<string>()
    let pools = 0
    for (const t of bogTiles) {
      if (seen.has(key(t))) continue
      pools++
      const q = [t]
      seen.add(key(t))
      while (q.length) {
        const c = q.pop()!
        for (const { dx, dy } of Object.values(DIRS)) {
          const n = { tx: c.tx + dx, ty: c.ty + dy }
          if (tileAt(swamp, n.tx, n.ty) === 'bog' && !seen.has(key(n))) {
            seen.add(key(n))
            q.push(n)
          }
        }
      }
    }
    expect(pools).toBe(2)
    expect(bfs(swamp, fromForest).size).toBeGreaterThan(100)
  })

  it('세계 원점: 갯벌 (−48, 4), 늪지 (−96, −34); 요금 마을↔갯벌·숲↔늪지 36 안팎(±3)', () => {
    expect(flat.world).toEqual({ tx: -48, ty: 4 })
    expect(swamp.world).toEqual({ tx: -96, ty: -34 })
    expect(Math.abs(teleportFee('village', 'tideflat') - 36)).toBeLessThanOrEqual(3)
    expect(Math.abs(teleportFee('forest', 'swamp') - 36)).toBeLessThanOrEqual(3)
    expect(teleportFee('tideflat', 'village')).toBe(teleportFee('village', 'tideflat'))
  })
})

// ---------------------------------------------------------------- 낚시 5부 M3: 산정 호수·난파선
describe('산정 호수·난파선 맵', () => {
  const summit = MAPS.summit!
  const wreck = MAPS.wreck!
  const lake = MAPS.lake!
  const island = MAPS.island!
  const kindsOf = (map: MapDef) => new Set(allTiles(map).map((t) => tileAt(map, t.tx, t.ty)))
  const fromLake = lake.exits.find((e) => e.target === 'summit')!.entry
  const fromIsland = island.docks.find((d) => d.target === 'wreck')!.entry

  it('산 호수 북동쪽 산길: 눈더미 (45,1) 2×2, 앞 (45,3) 위; 남쪽 출구·호수 자리는 그대로', () => {
    expect(lake.gates).toEqual([{ area: 'summit', tiles: { tx: 45, ty: 1, w: 2, h: 2 }, look: 'snowdrift', front: { tx: 45, ty: 3, facing: 'up' } }])
    expect(lake.exits[0]).toEqual({ edge: 's', from: 24, to: 25, target: 'river', entry: { tx: 24, ty: 1, facing: 'down' }, far: true })
    expect(interactionAt(lake, center(45, 3), 'up', BASE_OPEN)).toEqual({ kind: 'gate', area: 'summit' })
    expect(isWalkable(lake, 45, 2, BASE_OPEN)).toBe(false)
    expect(isWalkable(lake, 45, 2, new Set<AreaId>([...DEFAULT_AREAS, 'lake', 'summit']))).toBe(true)
  })

  it('섬: 선착장 둘(마을·난파선), 기존 마을 선착장 위치·도착점은 그대로, 난파선 선착장은 남쪽 물가', () => {
    expect(island.docks[0]).toEqual({ front: { tx: 24, ty: 4, facing: 'right' }, target: 'village', entry: { tx: 42, ty: 28, facing: 'up' }, boat: { tx: 25, ty: 4 } })
    const d = island.docks[1]
    expect(d.target).toBe('wreck')
    expect(d.front.ty).toBeGreaterThan(island.h / 2)
    expect(interactionAt(island, center(d.front.tx, d.front.ty), d.front.facing, BASE_OPEN)).toEqual({ kind: 'dock', target: 'wreck' })
    expect(bfs(island, island.docks[0].front, new Set<AreaId>([...DEFAULT_AREAS, 'island'])).has(key(d.front))).toBe(true)
  })

  it('산정 호수: 늘 눈, 남쪽 → 산 호수, 눈·얼음·온천·눈 소나무가 있고 자리는 ice(구멍)·hotspring', () => {
    expect([summit.snowy, summit.tidal, summit.fog, summit.indoor]).toEqual([true, false, false, false])
    expect(summit.exits.map((e) => [exitSide(e), e.target])).toEqual([['s', 'lake']])
    expect(summit.spots).toEqual({ hole: 'ice', hotspring: 'hotspring' })
    for (const k of ['snow', 'ice', 'hotspring', 'snowpine', 'cliff'] as const) expect(kindsOf(summit).has(k), k).toBe(true)
  })

  it('산정 호수: 얼음판 위·둘레에서 drill, 뚫은 구멍을 보면 ice 자리, 온천을 보면 hotspring', () => {
    const reach = bfs(summit, fromLake)
    const at = (dyn?: MapDynamic) => (want: (it: ReturnType<typeof interactionAt>) => boolean) =>
      [...reach.keys()].some((k) => {
        const [tx, ty] = k.split(',').map(Number)
        return FACINGS.some((f) => want(interactionAt(summit, center(tx, ty), f, ALL_AREAS_OPEN, dyn)))
      })
    expect(at()((it) => it?.kind === 'drill')).toBe(true)
    expect(at()((it) => it?.kind === 'fish' && it.spot === 'hotspring')).toBe(true)
    // 얼음 위에 서서 옆 얼음에 구멍을 뚫으면 ice 자리
    const ice = allTiles(summit).find((t) => tileAt(summit, t.tx, t.ty) === 'ice' && tileAt(summit, t.tx + 1, t.ty) === 'ice')!
    expect(reach.has(key(ice))).toBe(true)
    const holes: MapDynamic = { tide: 'high', holes: new Set([`${ice.tx + 1},${ice.ty}`]) }
    expect(interactionAt(summit, center(ice.tx, ice.ty), 'right', ALL_AREAS_OPEN, holes)).toEqual({ kind: 'fish', spot: 'ice' })
    expect(isWalkable(summit, ice.tx + 1, ice.ty, ALL_AREAS_OPEN, holes)).toBe(false)
  })

  it('난파선: 걸어서 나가는 출구 없음, 선착장 하나(→ 섬), 바다·심해·갑판·선체·돛대, 자리는 wreck·abyss', () => {
    expect(wreck.exits).toEqual([])
    expect(wreck.docks.map((d) => d.target)).toEqual(['island'])
    expect(wreck.spots).toEqual({ water: 'wreck', deep: 'abyss' })
    for (const k of ['water', 'deep', 'deck', 'hull', 'mast', 'dock'] as const) expect(kindsOf(wreck).has(k), k).toBe(true)
    // 갑판 폭 7칸(PR 329, 정면에서 찌그러지지 않게 좁힘)
    expect(bfs(wreck, fromIsland).size).toBeGreaterThan(100)
  })

  it('난파선: 심해 옆 걷는 칸은 모두 선미(갑판 맨 아래 줄)다 — 갑판 끝에서만 심해가 보인다', () => {
    const deckRows = allTiles(wreck).filter((t) => tileAt(wreck, t.tx, t.ty) === 'deck').map((t) => t.ty)
    const stern = Math.max(...deckRows)
    let seen = 0
    for (const t of allTiles(wreck)) {
      if (tileAt(wreck, t.tx, t.ty) !== 'deep') continue
      for (const { dx, dy } of Object.values(DIRS)) {
        const n = { tx: t.tx + dx, ty: t.ty + dy }
        if (!isWalkable(wreck, n.tx, n.ty, ALL_AREAS_OPEN)) continue
        seen++
        expect(n.ty, `(${n.tx},${n.ty})`).toBe(stern)
        expect(tileAt(wreck, n.tx, n.ty)).toBe('deck')
      }
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('세계 원점: 산정 (0, −104), 난파선 (380, 1100); 요금 산 호수↔산정 35·섬↔난파선 43·마을↔난파선 146 안팎(±5)', () => {
    expect(summit.world).toEqual({ tx: 0, ty: -104 })
    expect(wreck.world).toEqual({ tx: 380, ty: 1100 })
    expect(Math.abs(teleportFee('lake', 'summit') - 35)).toBeLessThanOrEqual(5)
    expect(Math.abs(teleportFee('island', 'wreck') - 43)).toBeLessThanOrEqual(5)
    expect(Math.abs(teleportFee('village', 'wreck') - 146)).toBeLessThanOrEqual(5)
  })
})

describe('농장 맵 (개인 농장 §8)', () => {
  const map = FARM_MAP
  const fixtureIds = map.fixtures.map((f) => (f.act.kind === 'farm' ? f.act.id : f.act.kind))

  it('행 길이 같음·모르는 글자 없음, 세계 지도 밖, 등록부에 있다', () => {
    expect(mapFor('farm')).toBe(map)
    expect(map.id).toBe('farm')
    expect(map.onWorldMap).toBe(false)
    expect(map.indoor).toBe(false)
    for (const row of map.rows) {
      expect(row.length).toBe(map.w)
      for (const ch of row) expect(TILE_CHARS[ch], `char ${JSON.stringify(ch)}`).toBeDefined()
    }
  })

  it('테두리에 걸을 수 있는 칸이 없다(출구 없음, 배로만)', () => {
    expect(map.exits).toEqual([])
    for (const t of allTiles(map)) if (onBorder(map, t)) expect(isWalkable(map, t.tx, t.ty, ALL_AREAS_OPEN), `(${t.tx},${t.ty})`).toBe(false)
  })

  it('고정물: 이랑 6개·시설 자리 8개·창고', () => {
    expect([...new Set(fixtureIds)].sort()).toEqual(
      ['bed-0', 'bed-1', 'bed-2', 'bed-3', 'bed-4', 'bed-5', 'site-barn', 'site-coop', 'site-dairy', 'site-mill', 'site-oven', 'site-pen', 'site-smoker', 'site-stove', 'storage'].sort(),
    )
    expect(fixtureIds.filter((id) => id === 'bed-0')).toHaveLength(6)
    expect(FARM_SITES.field12).toBe(FARM_BEDS[2])
    expect(FARM_SITES.field18).toBe(FARM_BEDS[4])
  })

  it('고정물 앞 칸은 걷는 칸이고 보는 칸은 못 걷는 자리(x)이며, interactionAt이 그 고정물을 준다', () => {
    for (const f of map.fixtures) {
      const { tx, ty, facing } = f.front
      expect(isWalkable(map, tx, ty, ALL_AREAS_OPEN), `${JSON.stringify(f.act)}`).toBe(true)
      expect(feetBlocked(map, center(tx, ty).x, center(tx, ty).y, ALL_AREAS_OPEN)).toBe(false)
      expect(tileAt(map, tx + DIRS[facing].dx, ty + DIRS[facing].dy)).toBe('deco')
      expect(interactionAt(map, center(tx, ty), facing, ALL_AREAS_OPEN)).toEqual(f.act)
    }
  })

  it('도착 칸에서 모든 고정물 앞과 선착장 앞에 걸어 닿는다', () => {
    expect(isWalkable(map, FARM_ARRIVAL.tx, FARM_ARRIVAL.ty, ALL_AREAS_OPEN)).toBe(true)
    expect(interactionAt(map, center(FARM_ARRIVAL.tx, FARM_ARRIVAL.ty), FARM_ARRIVAL.facing, ALL_AREAS_OPEN)).toBeNull()
    const dist = bfs(map, FARM_ARRIVAL)
    for (const f of map.fixtures) expect(dist.has(key(f.front)), JSON.stringify(f.act)).toBe(true)
    for (const d of map.docks) expect(dist.has(key(d.front))).toBe(true)
  })

  it('선착장 짝: 농장 → 내 섬(배 있는 맵), 내 섬 → 농장. 도착 칸은 상대 front에서 2칸 안이고 도착하자마자 배를 타지 않는다', () => {
    expect(map.docks).toHaveLength(1)
    const back = map.docks[0]
    expect(back.target).toBe('isle')
    expect(back.entry).toEqual(ISLE_FROM_FARM)
    expect(ISLE_FARM_DOCK.entry).toEqual(FARM_ARRIVAL)
    expect(manhattan(FARM_ARRIVAL, back.front)).toBeLessThanOrEqual(3)
    for (const { id } of ISLE_LAYOUTS) {
      const isle = isleMap(id, 0, 0, [], true)
      const d = isle.docks.find((x) => x.target === 'farm')!
      expect(d, id).toEqual(ISLE_FARM_DOCK)
      const { tx, ty, facing } = ISLE_FROM_FARM
      expect(isWalkable(isle, tx, ty, ALL_AREAS_OPEN), id).toBe(true)
      expect(feetBlocked(isle, center(tx, ty).x, center(tx, ty).y, ALL_AREAS_OPEN), id).toBe(false)
      expect(manhattan(ISLE_FROM_FARM, d.front)).toBeLessThanOrEqual(2)
      expect(interactionAt(isle, center(tx, ty), facing, ALL_AREAS_OPEN)?.kind).not.toBe('dock')
      expect(interactionAt(isle, center(d.front.tx, d.front.ty), d.front.facing, ALL_AREAS_OPEN)).toEqual({ kind: 'dock', target: 'farm' })
      // 배 그림 칸은 물
      expect(tileAt(isle, d.boat.tx, d.boat.ty)).toBe('water')
      expect(tileAt(isle, d.boat.tx + 1, d.boat.ty)).toBe('water')
      // 농장 배가 없는 섬은 선착장이 마을행 하나
      expect(isleMap(id).docks.map((x) => x.target)).toEqual(['village'])
    }
  })

  it('farmBeds·bedOfFixture·siteOfFixture', () => {
    const f = newFarm()
    expect(farmBeds(f)).toBe(2)
    expect(farmBeds({ plots: Array(24).fill(null) })).toBe(4)
    expect(farmBeds({ plots: Array(36).fill(null) })).toBe(6)
    expect(bedOfFixture('bed-2')).toBe(2)
    expect(bedOfFixture('bed-5')).toBe(5)
    expect(bedOfFixture('bed-6')).toBeNull()
    expect(bedOfFixture('storage')).toBeNull()
    expect(siteOfFixture('site-coop')).toBe('coop')
    expect(siteOfFixture('site-field12')).toBeNull()
    expect(siteOfFixture('bed-1')).toBeNull()
  })

  it('cropStage: 남은 시간 비율 ⅔·⅓·0 경계(무 20분)', () => {
    const plot = { crop: 'radish' as const, readyAt: 20 * 60_000 }
    expect(cropStage(plot, 0)).toBe(0)
    expect(cropStage(plot, 6 * 60_000)).toBe(0) // 남은 14/20 > ⅔
    expect(cropStage(plot, 7 * 60_000)).toBe(1) // 13/20
    expect(cropStage(plot, 13 * 60_000)).toBe(1) // 7/20 > ⅓
    expect(cropStage(plot, 14 * 60_000)).toBe(2)
    expect(cropStage(plot, 20 * 60_000 - 1)).toBe(2)
    expect(cropStage(plot, 20 * 60_000)).toBe(3)
  })

  it('farmCropCells·readyPlots: 이랑 i의 칸 j는 (이랑 x + j, 이랑 y)', () => {
    const plots = Array(12).fill(null) as ({ crop: 'radish' | 'wheat'; readyAt: number } | null)[]
    plots[0] = { crop: 'radish', readyAt: 100 }
    plots[7] = { crop: 'wheat', readyAt: 10_000_000 }
    expect(farmCropCells({ plots }, 100)).toEqual([
      { tx: FARM_BEDS[0].tx, ty: FARM_BEDS[0].ty, crop: 'radish', stage: 3 },
      { tx: FARM_BEDS[1].tx + 1, ty: FARM_BEDS[1].ty, crop: 'wheat', stage: 0 },
    ])
    expect(readyPlots({ plots }, 100)).toBe(1)
  })
})

describe('동굴 갱도 입구', () => {
  it('2×2 못 걷는 칸과 바닥 앞 칸', () => {
    const door = CAVE.fixtures.find((f) => f.act.kind === 'mineDoor')!
    expect(door.front).toEqual(MINE_DOOR_FRONT)
    expect(isWalkable(CAVE, door.front.tx, door.front.ty, ALL_AREAS_OPEN)).toBe(true)
    expect(interactionAt(CAVE, center(door.front.tx, door.front.ty), door.front.facing, ALL_AREAS_OPEN)).toMatchObject({ kind: 'mineDoor' })
    for (const [dx, dy] of [[0, -1], [1, -1], [0, -2], [1, -2]]) expect(isWalkable(CAVE, door.front.tx + dx, door.front.ty + dy, ALL_AREAS_OPEN)).toBe(false)

  })
  it('입구 앞 칸에서 다른 쪽을 보고 있어도 문 쪽으로 돌아선다(interactionNear, 앞 칸이 물이면 낚시가 먼저)', () => {
    const door = CAVE.fixtures.find((f) => f.act.kind === 'mineDoor')!
    const here = center(door.front.tx, door.front.ty)
    let turned = 0
    for (const f of ['up', 'right', 'down', 'left'] as const) {
      const ahead = interactionAt(CAVE, here, f, ALL_AREAS_OPEN)
      if (ahead) { expect(interactionNear(CAVE, here, f, ALL_AREAS_OPEN)).toEqual({ at: ahead, facing: f }); continue }
      turned++
      expect(interactionNear(CAVE, center(door.front.tx, door.front.ty), f, ALL_AREAS_OPEN)).toEqual({ at: { kind: 'mineDoor' }, facing: door.front.facing })
    }
    expect(turned).toBeGreaterThan(0)
  })
  it('mapFor mine: 서버가 만든 층이 있을 때만 그 층 맵', () => {
    let s = 7
    const fv = genFloor(7, () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296))
    expect(mapFor('mine', null, fv)).toBe(mineMapOf(fv))
    expect(mapFor('mine')).toBeNull()
  })
})

describe('마을 등대(금고)와 동상', () => {
  const village = MAPS.village!

  it('등대 앞에서 금고 상호작용이 열린다', () => {
    const f = village.fixtures.find((x) => x.act.kind === 'vault')!
    expect(f.front).toEqual(VAULT_FRONT)
    expect(isWalkable(village, VAULT_FRONT.tx, VAULT_FRONT.ty, ALL_AREAS_OPEN)).toBe(true)
    expect(isWalkable(village, STATUE_TILE.tx, STATUE_TILE.ty, ALL_AREAS_OPEN)).toBe(false)
    expect(reachableTiles(village, [doorSpot(village)!], BASE_OPEN).has(key(VAULT_FRONT))).toBe(true)
    expect(interactionAt(village, center(VAULT_FRONT.tx, VAULT_FRONT.ty), VAULT_FRONT.facing, BASE_OPEN)).toEqual({ kind: 'vault' })
    expect(feetBlocked(village, center(VAULT_FRONT.tx, VAULT_FRONT.ty).x, center(VAULT_FRONT.tx, VAULT_FRONT.ty).y, ALL_AREAS_OPEN)).toBe(false)
  })

  it('등대 터 3×3칸과 받침대 1칸은 못 걷는 기념물 칸이고, 앞 칸은 등대 아래 가운데에서 등대를 본다', () => {
    expect([VAULT_TILES.w, VAULT_TILES.h]).toEqual([3, 3])
    for (let ty = VAULT_TILES.ty; ty < VAULT_TILES.ty + 3; ty++) for (let tx = VAULT_TILES.tx; tx < VAULT_TILES.tx + 3; tx++) {
      expect(tileAt(village, tx, ty), `(${tx},${ty})`).toBe('monument')
      expect(isWalkable(village, tx, ty, ALL_AREAS_OPEN), `(${tx},${ty})`).toBe(false)
    }
    expect(tileAt(village, STATUE_TILE.tx, STATUE_TILE.ty)).toBe('monument')
    expect(VAULT_FRONT).toEqual({ tx: VAULT_TILES.tx + 1, ty: VAULT_TILES.ty + VAULT_TILES.h, facing: 'up' })
    // 받침대는 등대 옆(맞닿은 칸)
    const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const tx = STATUE_TILE.tx + dx
      const ty = STATUE_TILE.ty + dy
      return tx >= VAULT_TILES.tx && tx < VAULT_TILES.tx + 3 && ty >= VAULT_TILES.ty && ty < VAULT_TILES.ty + 3
    })
    expect(touches).toBe(true)
  })

  it('물가 가까이(앞 칸 바로 아래가 바다)이고 출구·문·선착장·순간이동기·부두와 겹치지 않는다', () => {
    expect(tileAt(village, VAULT_FRONT.tx, VAULT_FRONT.ty + 1)).toBe('water')
    const taken = new Set<string>()
    for (const e of village.exits) for (const t of exitTiles(village, e)) taken.add(key(t))
    for (const d of village.docks) taken.add(key(d.front))
    for (const g of village.gates) taken.add(key(g.front))
    const tp = village.teleporter!
    taken.add(key(tp.front))
    const mine = [key(VAULT_FRONT), key(STATUE_TILE)]
    for (let ty = VAULT_TILES.ty; ty < VAULT_TILES.ty + 3; ty++) for (let tx = VAULT_TILES.tx; tx < VAULT_TILES.tx + 3; tx++) mine.push(key({ tx, ty }))
    for (const k of mine) expect(taken.has(k), k).toBe(false)
    // 등대 칸·받침대 둘레 한 칸 안에 길·부두·선착장·건물 칸이 없다
    for (let ty = VAULT_TILES.ty - 1; ty <= VAULT_TILES.ty + 3; ty++) for (let tx = VAULT_TILES.tx - 1; tx <= STATUE_TILE.tx + 1; tx++) {
      expect(['path', 'pier', 'dock', 'building', 'door'], `(${tx},${ty})`).not.toContain(tileAt(village, tx, ty))
    }
  })
})
