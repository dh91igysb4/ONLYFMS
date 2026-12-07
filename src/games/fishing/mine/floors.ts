// 폐광 층 틀과 화면용 층 맵(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4.1·§4.4·§4.7). 순수 모듈.
// 층 틀 7개(일반 6 + 호수 1)를 동굴 칸 글자로 손으로 그렸다: W 벽, _ 바닥, o 장식 바위, u 호수 물(층에 맞게 q·L로 바뀐다).
// 틀 안 표시 글자(틀을 읽을 때 지운다): * 옛 바위 후보 칸(바닥), 1 올라가는 사다리, 2 옛 아래 사다리(이제 고정물 아님, 벽), 3 엘리베이터.
// 사다리·엘리베이터 칸은 못 걷는 벽 칸이고 그 칸에 붙은 바닥 칸(아래 칸 우선)이 고정물 앞 칸이다(그림은 화면이 덧그린다).
// 층은 서버가 틀 하나를 골라 바닥 칸에 물체를 뿌려 만든다(gen.ts genFloor). 화면은 view의 층(FloorView)으로 mineMapOf 맵을 만든다.
import { defineMap, type Facing, type Fixture, type MapDef, type TileFacing } from '../map.ts'
import { LAKE_FLOORS } from './data.ts'
import type { MineExit, MineObj } from './state.ts'

export type FloorTemplate = {
  rows: readonly string[]
  /** 올라가는 사다리 앞 칸과 사다리를 보는 방향(층에 도착하면 여기 선다) */
  up: TileFacing
  /** 옛 아래 사다리 앞 칸(고정물로 쓰지 않는다. nav.ts가 작업 6에서 바뀌기 전까지만 읽는다) */
  down: TileFacing
  /** 엘리베이터 앞 칸(엘리베이터 층에만 고정물) */
  lift: TileFacing
  /** 옛 바위 후보 칸(생성기는 쓰지 않는다: 물체는 모든 바닥 칸에 둘 수 있다) */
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
/** 틀 7개: 0~5 일반, 6 호수(MineFloor.tpl은 이 번호) */
export const TEMPLATES: readonly FloorTemplate[] = [...PLAIN, LAKE]
export const PLAIN_TEMPLATES = PLAIN.length
export const LAKE_TEMPLATE = TEMPLATES.length - 1

/** 층의 호수 물 글자(호수 층 10·25·40), 아니면 null */
export const lakeChar = (floor: number): 'u' | 'q' | 'L' | null => (LAKE_FLOORS as Partial<Record<number, 'u' | 'q' | 'L'>>)[floor] ?? null

/** 옛 고정 틀 고르기(호수 층은 호수 틀). 층 생성은 rng로 고르므로 쓰지 않는다 — nav.ts가 작업 6에서 바뀌면 지운다 */
export function templateOf(floor: number): FloorTemplate {
  return lakeChar(floor) ? LAKE : PLAIN[(floor * 5) % PLAIN.length]
}

/** 화면이 받는 층(서버 view): 숨은 사다리·틀 번호는 없다 */
export type FloorView = {
  floor: number
  rows: readonly string[]
  up: TileFacing
  lift: TileFacing | null
  objs: readonly MineObj[]
  exit: MineExit | null
}

const SPOTS: Readonly<Record<'u' | 'q' | 'L', MapDef['spots']>> = { u: { 'cave-pool': 'cave1' }, q: { crystal: 'cave2' }, L: { lava: 'cave3' } }

const MAPS = new Map<string, MapDef>()
/**
 * 층 맵(id 'mine', 실내, 세계 지도 밖). 물체 칸은 'o'(못 걷는 칸) + nodes(id "tx,ty", kind = 물체 종류).
 * 나온 사다리·구멍(exit) 칸도 'o'(못 걷는다)이고, 그 칸의 걷는 4이웃마다 그 칸을 보는 { ladder, down, hole? } 고정물.
 * 고정물: 올라가는 사다리(up, 입구로 나가기), 엘리베이터 층이면 엘리베이터(lift). 호수 층은 물을 동굴 낚시 자리로 잇는다.
 * 같은 값이면 같은 객체(크기 제한 메모).
 */
export function mineMapOf(fv: FloorView): MapDef {
  const k = JSON.stringify([fv.floor, fv.rows, fv.up, fv.lift, fv.objs, fv.exit])
  const hit = MAPS.get(k)
  if (hit) return hit
  const solid = new Set(fv.objs.map(([tx, ty]) => `${tx},${ty}`))
  const e = fv.exit
  if (e) solid.add(`${e.tx},${e.ty}`)
  const rows = fv.rows.map((row, ty) => [...row].map((ch, tx) => (solid.has(`${tx},${ty}`) ? 'o' : ch)).join(''))
  const fixtures: Fixture[] = [{ front: fv.up, act: { kind: 'ladder', dir: 'up' } }]
  if (fv.lift) fixtures.push({ front: fv.lift, act: { kind: 'mineLift' } })
  if (e) {
    for (const [dx, dy, facing] of D4) {
      const tx = e.tx + dx
      const ty = e.ty + dy
      if (rows[ty]?.[tx] !== '_') continue
      fixtures.push({ front: { tx, ty, facing }, act: e.kind === 'hole' ? { kind: 'ladder', dir: 'down', hole: true } : { kind: 'ladder', dir: 'down' } })
    }
  }
  const water = lakeChar(fv.floor)
  const map = defineMap('mine', rows, {
    indoor: true,
    onWorldMap: false,
    spots: water ? SPOTS[water] : {},
    fixtures,
    nodes: fv.objs.map(([tx, ty, kind]) => ({ id: `${tx},${ty}`, tx, ty, kind })),
  })
  if (MAPS.size > 256) MAPS.clear()
  MAPS.set(k, map)
  return map
}
