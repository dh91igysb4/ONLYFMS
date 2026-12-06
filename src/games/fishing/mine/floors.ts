// 광산 층 틀·바위 배치·층 맵(광산 설계 docs/superpowers/specs/2026-12-04-mine-design.md, 계획 2026-12-04-mine.md 작업 2). 순수 모듈.
// 층 틀 7개(일반 6 + 호수 1)를 동굴 칸 글자로 손으로 그렸다: W 벽, _ 바닥, o 장식 바위, u 호수 물(층에 맞게 q·L로 바뀐다).
// 틀 안 표시 글자(틀을 읽을 때 지운다): * 바위 후보 칸(바닥), 1 위 사다리, 2 아래 사다리, 3 엘리베이터.
// 사다리·엘리베이터 칸은 못 걷는 벽 칸이고 그 칸에 붙은 바닥 칸(아래 칸 우선)이 고정물 앞 칸이다(그림은 화면이 덧그린다).
// 바위 위치·종류는 층 번호로만 정해진다(누구에게나 같음). 캔 바위는 nodes에서 빠지고 그 칸은 바닥이 된다.
import { defineMap, type Facing, type Fixture, type MapDef, type TileFacing } from '../map.ts'
import { LAKE_FLOORS, MINE_FLOORS, isLiftFloor, rockCount, rockMix, type RockKind } from './data.ts'

export type MineRock = { id: string; tx: number; ty: number; kind: RockKind }
export type FloorTemplate = {
  rows: readonly string[]
  /** 위 사다리 앞 칸과 사다리를 보는 방향(내려오면 여기 선다) */
  up: TileFacing
  /** 아래 사다리 앞 칸(30층에는 고정물이 없다) */
  down: TileFacing
  /** 엘리베이터 앞 칸(엘리베이터 층에만 고정물) */
  lift: TileFacing
  rockSpots: readonly { tx: number; ty: number }[]
  lake: boolean
}

// 넓은 둥근 방 둘
const RAW_P0: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWW1WWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWW_____WWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWW________WWWWWWWW_____WWWWWWW',
  'WWWWW___*___*___WWWWW________WWWWW',
  'WWWW_____________WW___*___*___WWWW',
  'WWWW__*___o___*_______________WWWW',
  'WWWW____________________o__*___WWW',
  'WWWWW____*____*________________WWW',
  'WWWWWW________________*____*___WWW',
  'WWWWWWWW_______WWWW____________WWW',
  'WWWWWWWWW_____WWWWWW_____o____WWWW',
  'WWWWWWWWW__*__WWWWWWW________WWWWW',
  'WWWWWWWW_______WWWWWWW______WWWWWW',
  'WWWWWWW___o__*__WWWWWW___*__WWWWWW',
  'WWWWWW___________WWWW_______WWWWWW',
  'WWWWWW__*____*__________*____WWWWW',
  'WWWWWW________________________3WWW',
  'WWWWWWW____*___o___*____*____WWWWW',
  'WWWWWWWW____________________WWWWWW',
  'WWWWWWWWWW_____*_______o___WWWWWWW',
  'WWWWWWWWWWWW_____________WWWWWWWWW',
  'WWWWWWWWWWWWWWWW_____WWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWW2WWWWWWWWWWWWWWW',
]

// 긴 굴과 곁방
const RAW_P1: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WW1_______WWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WW_________WWWWWWWWWWWWWWW_______WWWWW',
  'WW___*__*___WWWWWWWWWWWW____*__*___WWW',
  'WWW__________WWWWWWWWWW_____________WW',
  'WWWW__*__o____WWWWWWWW___*__o___*___WW',
  'WWWWW__________WWWWWW_______________WW',
  'WWWWWW___*___________________*___*_3WW',
  'WWWWWWW_____________________________WW',
  'WWWWWWWW____*____o___*____WWW______WWW',
  'WWWWWWWWW________________WWWWW____WWWW',
  'WWWWWWWWWWW_____WWWWWWWWWWWWWW____WWWW',
  'WWWWWWWWWWW_____WWWWWWWWWWWWW_____WWWW',
  'WWWWWWWWWW___*___WWWWWWWWWW________WWW',
  'WWWWWWWWW_________WWWWWWW___*___*__WWW',
  'WWWWWWWW___o___*___WWWWW___________WWW',
  'WWWWWWWW_______________________o___WWW',
  'WWWWWWWWW___*____*_____*____*_____WWWW',
  'WWWWWWWWWW_______________________WWWWW',
  'WWWWWWWWWWWW_____*_____o__*____WWWWWWW',
  'WWWWWWWWWWWWWW_______________2WWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
]

// 가운데 기둥이 있는 고리 방
const RAW_P2: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWW1WWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWW___________WWWWWWWWWWWWW',
  'WWWWWWWWW_________________WWWWWWWWWW',
  'WWWWWWW____*____*____*______WWWWWWWW',
  'WWWWW________*__________*______WWWWW',
  'WWWW____*___o_____________*_____WWWW',
  'WWW_____________WWWW_____________WWW',
  'WWW___*_______WWWWWWWW_______*___WWW',
  'WW___________WWWWWWWWWW___________WW',
  'WW____*_____WWWWWWWWWWWW_____o____WW',
  'WW3_________WWWWWWWWWWWW___________W',
  'WW____o_____WWWWWWWWWWWW_____*____WW',
  'WW___________WWWWWWWWWW___________WW',
  'WWW___*_______WWWWWWWW_______*___WWW',
  'WWW_____________WWWW_____________WWW',
  'WWWW_____*_______________o______WWWW',
  'WWWWW___________*______*_______WWWWW',
  'WWWWWWW____o____________*____WWWWWWW',
  'WWWWWWWWW______*_____________WWWWWWW',
  'WWWWWWWWWWWW_______________2WWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
]

// 지그재그 굴
const RAW_P3: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWW1WWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWW_________WWWW',
  'WWWWWWWWWWWWWWWWWWW_____*___*__WWW',
  'WWWWWWWWWWWWWWWW_______o____*___WW',
  'WWWWWWWWWWWW_______*_______*____WW',
  'WWWWWWWW_________________WWWWWWWWW',
  'WWWWWW____*___*______WWWWWWWWWWWWW',
  'WWWWW_______o_____WWWWWWWWWWWWWWWW',
  'WWWW___*_______WWWWWWWWWWWWWWWWWWW',
  'WWWW_________WWWWWWWWWWWWWWWWWWWWW',
  'WWWW___*_______WWWWWWWWWWWWWWWWWWW',
  'WWWWW_______________WWWWWWWWWWWWWW',
  'WWWWWWW____*___*________WWWWWWWWWW',
  'WWWWWWWWW___________o_____WWWWWWWW',
  'WWWWWWWWWWWWW______*____*___WWWWWW',
  'WWWWWWWWWWWWWWWW____________3WWWWW',
  'WWWWWWWWWWWWWWW___*____*____WWWWWW',
  'WWWWWWWWWWWW_____________WWWWWWWWW',
  'WWWWWWWW____*____o____WWWWWWWWWWWW',
  'WWWWWW________*____WWWWWWWWWWWWWWW',
  'WWWW2____*_______WWWWWWWWWWWWWWWWW',
  'WWWWWW_____*___WWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
]

// 세 방이 이어진 굴
const RAW_P4: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWW1WWWWWWWWWWWWWWWWWWWWWWWWWWWWW3WWWWWW',
  'WW_______WWWWWWWWWWWWWWWWWWWWWW_______WW',
  'WW___*____WWWWWWWWWWWWWWWWWWWW______*_WW',
  'WW_____o___WWWWWWWWWWWWWWWWWW______*__WW',
  'WW__*___*___WWWWWW______WWWWW__o___*__WW',
  'WWW__________WWW___*__*___WWW_________WW',
  'WWWW___*_______________________*_____WWW',
  'WWWWW________________o_____________WWWWW',
  'WWWWWWW____*___WW_________WW____*_WWWWWW',
  'WWWWWWWWW______WWWW__*__WWWW_____WWWWWWW',
  'WWWWWWWWWW____WWWWWW___WWWWWW____WWWWWWW',
  'WWWWWWWWWW____WWWWWW___WWWWWW____WWWWWWW',
  'WWWWWWWWW___*__WWWW_____WWWW__*___WWWWWW',
  'WWWWWWWW________WW___*___WW________WWWWW',
  'WWWWWWW___o___*___________________WWWWWW',
  'WWWWWWW_______________o____*_____WWWWWWW',
  'WWWWWWWW___*___*_______________WWWWWWWWW',
  'WWWWWWWWWW___________*____*__WWWWWWWWWWW',
  'WWWWWWWWWWWW_________________WWWWWWWWWWW',
  'WWWWWWWWWWWWWWW_____o____WWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWW_______WWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWW2WWWWWWWWWWWWWWWWWWW',
]

// 큰 굴과 바위 기둥들
const RAW_P5: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWW1WWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWW_______WWWWWWWWWWWWWWWWWWWWWWWW',
  'WWW___*_______WWWWWWWWWW_______WWWW',
  'WW_________________WWW______*___WWW',
  'WW__*__WW____*___________o_______WW',
  'WW_____WW_________*_______WW__*__WW',
  'WWW____________o__________WW_____WW',
  'WWWW___*____*_______WW___________WW',
  'WWWWW_______________WW___*____*__WW',
  'WWWWW____WWW___*_____________WWWWWW',
  'WWWW_____WWW__________o_____WWWWWWW',
  'WWW___*__________WWW_______*____WWW',
  'WWW______________WWW____________3WW',
  'WWW___o____*____________*_____WWWWW',
  'WWWW___________*_____WW_______WWWWW',
  'WWWWWW_____WW________WW___*___WWWWW',
  'WWWWWWW__*_WW___*____________WWWWWW',
  'WWWWWWWW______________o____WWWWWWWW',
  'WWWWWWWWWW______*_______WWWWWWWWWWW',
  'WWWWWWWWWWWW__________WWWWWWWWWWWWW',
  'WWWWWWWWWWWWWW___2WWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
]

// 호수 방
const RAW_LAKE: readonly string[] = [
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWW1WWWWWWWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWW__________WWWWWWWWWWWWWW',
  'WWWWWWWWWW____*______*_____WWWWWWWWWWW',
  'WWWWWWW_____*____________*___WWWWWWWWW',
  'WWWWW____*____uuuuuuuu____*____WWWWWWW',
  'WWWW_______uuuuuuuuuuuuuu________WWWWW',
  'WWW___o___uuuuuuuuuuuuuuuuu___*___WWWW',
  'WWW______uuuuuuuuuuuuuuuuuuu_______WWW',
  'WW___*___uuuuuuuuuuuuuuuuuuuu___o__WWW',
  'WW3______uuuuuuuuuuuuuuuuuuuu______WWW',
  'WW_______uuuuuuuuuuuuuuuuuuu___*___WWW',
  'WWW__*____uuuuuuuuuuuuuuuuu________WWW',
  'WWW________uuuuuuuuuuuuuu____*____WWWW',
  'WWWW___o_____uuuuuuuuuu__________WWWWW',
  'WWWWW____*____________*___o___WWWWWWWW',
  'WWWWWW______*_____*__________WWWWWWWWW',
  'WWWWWWWW____________*_____*___WWWWWWWW',
  'WWWWWWWWW___*___o____________WWWWWWWWW',
  'WWWWWWWWWWW___*____*_______WWWWWWWWWWW',
  'WWWWWWWWWWWWWW_________2WWWWWWWWWWWWWW',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
]

const D4: readonly (readonly [number, number, Facing])[] = [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']]

/** 표시 글자 칸(벽)에 붙은 바닥 칸(아래·위·오른쪽·왼쪽 순으로 첫 칸) → 그 칸에서 표시 칸을 보는 방향 */
function frontOf(raw: readonly string[], mark: string): TileFacing {
  const ty = raw.findIndex((r) => r.includes(mark))
  if (ty < 0) throw new Error(`mine template needs ${mark}`)
  const tx = raw[ty].indexOf(mark)
  const fronts = D4.flatMap(([dx, dy, facing]) => (raw[ty + dy]?.[tx + dx] === '_' ? [{ tx: tx + dx, ty: ty + dy, facing }] : []))
  if (fronts.length === 0) throw new Error(`mine template ${mark} needs a floor neighbor`)
  return fronts[0]
}

function parse(raw: readonly string[], lake: boolean): FloorTemplate {
  const rockSpots: { tx: number; ty: number }[] = []
  raw.forEach((r, ty) => [...r].forEach((ch, tx) => { if (ch === '*') rockSpots.push({ tx, ty }) }))
  const rows = raw.map((r) => r.replace(/\*/g, '_').replace(/[123]/g, 'W'))
  // '*' 자리가 바닥으로 바뀐 뒤 고정물 앞 칸을 찾는다(앞 칸이 후보 칸이면 안 된다: 시험이 막는다)
  const clean = raw.map((r) => r.replace(/\*/g, '_'))
  return { rows, up: frontOf(clean, '1'), down: frontOf(clean, '2'), lift: frontOf(clean, '3'), rockSpots, lake }
}

const PLAIN: readonly FloorTemplate[] = [RAW_P0, RAW_P1, RAW_P2, RAW_P3, RAW_P4, RAW_P5].map((r) => parse(r, false))
const LAKE: FloorTemplate = parse(RAW_LAKE, true)
/** 틀 7개(시험용): 일반 6개 + 호수 */
export const TEMPLATES: readonly FloorTemplate[] = [...PLAIN, LAKE]

const lakeChar = (floor: number): 'u' | 'q' | 'L' | null => (LAKE_FLOORS as Partial<Record<number, 'u' | 'q' | 'L'>>)[floor] ?? null

/** 층의 틀: 호수 층(10·20·30)은 호수 틀, 나머지는 PLAIN[(f × 5) % 6] */
export function templateOf(floor: number): FloorTemplate {
  return lakeChar(floor) ? LAKE : PLAIN[(floor * 5) % PLAIN.length]
}

/** 시드 난수(mulberry32), [0,1) */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ROCKS = new Map<number, readonly MineRock[]>()
/**
 * 층의 바위(같은 층은 늘 같은 배열). 틀의 후보 칸을 시드 f × 7919로 섞어 앞 rockCount(f)개를 고르고,
 * 그 순서대로 철·보석·수정·금광석을 rockMix 개수만큼 매기고, 나머지는 셋씩 묶어 앞 둘은 버팀목 더미·셋째는 돌바위
 * (폐광 개편 2026-12-07: 돌과 나무를 모으는 날짜를 비슷하게). 자리·id(f<층>r<번호>)는 개편 전과 같다.
 */
export function floorRocks(floor: number): readonly MineRock[] {
  const hit = ROCKS.get(floor)
  if (hit) return hit
  const spots = [...templateOf(floor).rockSpots]
  const rng = mulberry32(floor * 7919)
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[spots[i], spots[j]] = [spots[j], spots[i]]
  }
  const mix = rockMix(floor)
  const kinds: RockKind[] = [
    ...Array<RockKind>(mix.iron).fill('iron'), ...Array<RockKind>(mix.gem).fill('gem'),
    ...Array<RockKind>(mix.crystal).fill('crystal'), ...Array<RockKind>(mix.goldOre).fill('goldOre'),
  ]
  const rest = (i: number): RockKind => ((i - kinds.length) % 3 === 2 ? 'rock' : 'timber')
  const rocks = spots.slice(0, rockCount(floor)).map(({ tx, ty }, i): MineRock => ({ id: `f${floor}r${i}`, tx, ty, kind: kinds[i] ?? rest(i) }))
  ROCKS.set(floor, rocks)
  return rocks
}

const MAPS = new Map<string, MapDef>()
/**
 * 층 맵(id 'mine', 실내, 세계 지도 밖). 캐지 않은 바위는 'o' 칸 + nodes, 캔 바위(dug의 id)는 바닥.
 * 고정물: 위 사다리(1층도 — 화면이 동굴로 보낸다), 30층이 아니면 아래 사다리, 엘리베이터 층이면 엘리베이터.
 * 호수 층은 물 글자를 층에 맞게 바꾸고 그 물만 기존 동굴 낚시 자리로 잇는다. 같은 값이면 같은 객체.
 */
export function mineMap(floor: number, dug: readonly string[] = []): MapDef {
  const rocks = floorRocks(floor)
  const gone = new Set(dug)
  const left = rocks.filter((r) => !gone.has(r.id))
  const k = `${floor}:${left.map((r) => r.id).join(',')}`
  const hit = MAPS.get(k)
  if (hit) return hit
  const t = templateOf(floor)
  const water = lakeChar(floor)
  const at = new Set(left.map((r) => `${r.tx},${r.ty}`))
  const rows = t.rows.map((row, ty) => [...row].map((ch, tx) => (at.has(`${tx},${ty}`) ? 'o' : ch === 'u' && water ? water : ch)).join(''))
  const fixtures: Fixture[] = [{ front: t.up, act: { kind: 'ladder', dir: 'up' } }]
  if (floor < MINE_FLOORS) fixtures.push({ front: t.down, act: { kind: 'ladder', dir: 'down' } })
  if (isLiftFloor(floor)) fixtures.push({ front: t.lift, act: { kind: 'mineLift' } })
  const spots: MapDef['spots'] = water === 'u' ? { 'cave-pool': 'cave1' } : water === 'q' ? { crystal: 'cave2' } : water === 'L' ? { lava: 'cave3' } : {}
  const map = defineMap('mine', rows, {
    indoor: true,
    onWorldMap: false,
    spots,
    fixtures,
    nodes: left.map(({ id, tx, ty, kind }) => ({ id, tx, ty, kind })),
  })
  if (MAPS.size > 256) MAPS.clear()
  MAPS.set(k, map)
  return map
}
