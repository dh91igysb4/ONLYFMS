// 폐광 층 만들기와 사다리·구멍 뽑기(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4.1·§4.7). 순수 모듈.
// 서버가 ctx.rng로 부르고 결과는 세이브(MineFloor)에 들어간다. (조정)이 붙은 값은 수급 시뮬레이션(작업 5)으로 맞춘다.
import type { TileFacing } from '../map.ts'
import { MINE_FLOORS, OBJ_HP, isLiftFloor, objKindsAt, type ObjKind } from './data.ts'
import { LAKE_TEMPLATE, PLAIN_TEMPLATES, TEMPLATES, lakeChar } from './floors.ts'
import type { MineExit, MineFloor, MineObj } from './state.ts'

/** 방 크기: 도착 칸에서 넓혀 가며 남기는 걷는 바닥 칸 수(조정, 설계 120~200). 물 칸은 따로(호수는 자르지 않는다) */
export const MAX_ROOM = 180
/** 호수 층에서 물에 붙은 바닥 칸이 하나도 안 남았을 때 더 넓혀도 되는 상한(설계 200) */
const ROOM_HARD_MAX = 200
/** 바닥 칸 가운데 물체를 두는 비율의 범위(조정). 층마다 이 안에서 rng로 고른다(설계 45~60%) */
export const OBJ_DENSITY_MIN = 0.48
export const OBJ_DENSITY_MAX = 0.57
/** 숨은 칸이 아닌 물체를 깰 때 사다리가 나올 확률 = EXIT_BASE + EXIT_LEFT_K / max(1, 남은 물체 수)(조정, 스타듀식: 적게 남을수록 높다) */
export const EXIT_BASE = 0.2
export const EXIT_LEFT_K = 0.5
/** 확률로 나온 출구 가운데 구멍인 몫(조정). 숨은 칸은 늘 사다리 */
export const HOLE_SHARE = 0.2
/** 구멍 깊이 2~4층 */
export const HOLE_MIN = 2
export const HOLE_MAX = 4

type T = { tx: number; ty: number }
const N4: readonly (readonly [number, number])[] = [[0, -1], [0, 1], [-1, 0], [1, 0]]
const k = (tx: number, ty: number) => `${tx},${ty}`
const FACE: readonly (readonly [number, number, TileFacing['facing']])[] = [[0, -1, 'up'], [0, 1, 'down'], [-1, 0, 'left'], [1, 0, 'right']]
const STEP_OF: Readonly<Record<TileFacing['facing'], readonly [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/**
 * 틀을 작은 방으로 자른다: 도착 칸(up)에서 4방향 너비 우선으로 바닥 칸을 MAX_ROOM개까지 남기고 나머지 바닥·장식 바위는 벽(W)으로.
 * 물 칸은 그대로 둔다. 물(water)이 있는데 물에 붙은 바닥 칸이 안 남았으면 하나 들 때까지(ROOM_HARD_MAX까지) 더 넓힌다.
 */
function cropRoom(rows: readonly string[], up: TileFacing, water: string | null): string[] {
  const isFloor = (tx: number, ty: number) => rows[ty]?.[tx] === '_'
  const touchesWater = (tx: number, ty: number) => water !== null && N4.some(([dx, dy]) => rows[ty + dy]?.[tx + dx] === water)
  const kept = new Set<string>([k(up.tx, up.ty)])
  const queue: T[] = [{ tx: up.tx, ty: up.ty }]
  let shore = touchesWater(up.tx, up.ty)
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]
    for (const [dx, dy] of N4) {
      const tx = c.tx + dx
      const ty = c.ty + dy
      if (!isFloor(tx, ty) || kept.has(k(tx, ty))) continue
      const budget = water !== null && !shore ? ROOM_HARD_MAX : MAX_ROOM
      if (kept.size >= budget) continue
      kept.add(k(tx, ty))
      queue.push({ tx, ty })
      if (touchesWater(tx, ty)) shore = true
    }
  }
  const nearKept = (tx: number, ty: number) => N4.some(([dx, dy]) => kept.has(k(tx + dx, ty + dy)))
  return rows.map((r, ty) => [...r].map((ch, tx) => {
    if (ch === '_') return kept.has(k(tx, ty)) ? '_' : 'W'
    if (ch === 'o') return nearKept(tx, ty) ? 'o' : 'W'
    return ch
  }).join(''))
}

/**
 * 엘리베이터 자리: 방에 붙은 벽 칸(올라가는 사다리 칸 제외) 가운데 도착 칸에서 가장 가까운 칸. 앞 칸은 그 벽에 붙은 바닥 칸
 * (도착 칸 제외, 도착 칸에 가까운 쪽)이고 벽을 본다. 같은 거리면 벽이 위에 있는 칸, 그다음 ty·tx가 작은 칸.
 */
function placeLift(rows: readonly string[], up: TileFacing): TileFacing {
  const [udx, udy] = STEP_OF[up.facing]
  const ladder = k(up.tx + udx, up.ty + udy)
  const dist = (tx: number, ty: number) => Math.abs(tx - up.tx) + Math.abs(ty - up.ty)
  const cands: { front: TileFacing; key: number[] }[] = []
  rows.forEach((r, ty) => [...r].forEach((ch, tx) => {
    if (ch !== '_' || (tx === up.tx && ty === up.ty)) return
    for (const [dx, dy, facing] of FACE) {
      const wx = tx + dx
      const wy = ty + dy
      if (rows[wy]?.[wx] !== 'W' || k(wx, wy) === ladder) continue
      cands.push({ front: { tx, ty, facing }, key: [dist(wx, wy), dist(tx, ty), facing === 'up' ? 0 : 1, wy, wx] })
    }
  }))
  if (cands.length === 0) throw new Error('mine room has no wall for the lift')
  const cmp = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0 }
  return cands.reduce((m, c) => (cmp(c.key, m.key) < 0 ? c : m)).front
}

/** 곡괭이 구간 끝 층: 1~10 → 10, 11~25 → 25, 26~40 → 40 */
const bandEnd = (floor: number): number => (floor <= 10 ? 10 : floor <= 25 ? 25 : MINE_FLOORS)

function pickKind(w: Partial<Record<ObjKind, number>>, rng: () => number): ObjKind {
  const kinds = (Object.keys(w) as ObjKind[]).filter((x) => (w[x] ?? 0) > 0)
  const total = kinds.reduce((a, x) => a + w[x]!, 0)
  let r = rng() * total
  for (const x of kinds) {
    r -= w[x]!
    if (r < 0) return x
  }
  return kinds[kinds.length - 1]
}

/**
 * 층 하나를 만든다. 틀: 호수 층(10·25·40)은 호수 틀(물 글자는 층에 맞게), 그 밖은 일반 틀 6개 중 rng.
 * 방: 틀을 도착 칸에서 MAX_ROOM칸으로 자른다(cropRoom, 물은 그대로). 엘리베이터 층은 도착 칸 옆 벽에 엘리베이터(placeLift, 틀의 3 표시는 쓰지 않는다).
 * 물체: 자른 방의 바닥 칸 수 × [OBJ_DENSITY_MIN, OBJ_DENSITY_MAX]개를, 도착 칸(up)과 4이웃·엘리베이터 층의 lift 칸과 4이웃·물에 붙은 칸을 뺀
 * 바닥 칸에 rng로 뿌린다. 종류는 objKindsAt 가중치, hp는 OBJ_HP. 숨은 사다리는 잡초가 아닌 물체 하나(40층은 null). exit은 null.
 */
export function genFloor(floor: number, rng: () => number): MineFloor {
  const water = lakeChar(floor)
  const tpl = water ? LAKE_TEMPLATE : Math.min(PLAIN_TEMPLATES - 1, Math.floor(rng() * PLAIN_TEMPLATES))
  const t = TEMPLATES[tpl]
  const up: TileFacing = { ...t.up }
  const rows = cropRoom(water ? t.rows.map((r) => r.replace(/u/g, water)) : t.rows, up, water)
  const lift: TileFacing | null = isLiftFloor(floor) ? placeLift(rows, up) : null

  const floorCells: T[] = []
  rows.forEach((r, ty) => [...r].forEach((ch, tx) => { if (ch === '_') floorCells.push({ tx, ty }) }))
  const banned = new Set<string>()
  const ban = (c: T) => { banned.add(k(c.tx, c.ty)); for (const [dx, dy] of N4) banned.add(k(c.tx + dx, c.ty + dy)) }
  ban(up)
  if (lift) ban(lift)
  if (water) for (const c of floorCells) if (N4.some(([dx, dy]) => rows[c.ty + dy]?.[c.tx + dx] === water)) banned.add(k(c.tx, c.ty))
  const free = floorCells.filter((c) => !banned.has(k(c.tx, c.ty)))

  const density = OBJ_DENSITY_MIN + rng() * (OBJ_DENSITY_MAX - OBJ_DENSITY_MIN)
  const n = Math.min(free.length, Math.round(floorCells.length * density))
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[free[i], free[j]] = [free[j], free[i]]
  }
  const w = objKindsAt(floor)
  const objs: MineObj[] = free.slice(0, n)
    .sort((a, b) => a.ty - b.ty || a.tx - b.tx)
    .map(({ tx, ty }) => {
      const kind = pickKind(w, rng)
      return [tx, ty, kind, OBJ_HP[kind]]
    })

  let hidden: [number, number] | null = null
  if (floor < MINE_FLOORS && objs.length > 0) {
    const pool = objs.filter((o) => o[2] !== 'weed')
    const from = pool.length > 0 ? pool : objs
    const o = from[Math.min(from.length - 1, Math.floor(rng() * from.length))]
    hidden = [o[0], o[1]]
  }
  return { floor, tpl, rows, up, lift, objs, hidden, exit: null }
}

/**
 * 물체를 깼을 때 나오는 출구(그 칸에). 40층이거나 이미 exit이 있으면 null.
 * 숨은 칸이면 사다리(to = floor+1). 아니면 EXIT_BASE + EXIT_LEFT_K / max(1, 남은 물체 수)의 확률로 출구가 나오고
 * 그중 HOLE_SHARE는 구멍(2~4층, 곡괭이 구간 끝 10·25·40을 넘지 않게 자르고 1층만 남으면 사다리).
 * 남은 물체 수는 mf.objs에서 깬 칸을 뺀 수(깬 물체를 지우기 전·후 어느 쪽 mf를 넘겨도 같다).
 */
export function rollExit(mf: MineFloor, broken: { tx: number; ty: number }, rng: () => number): MineExit | null {
  if (mf.floor >= MINE_FLOORS || mf.exit) return null
  const { tx, ty } = broken
  const ladder: MineExit = { tx, ty, kind: 'ladder', to: mf.floor + 1 }
  if (mf.hidden && mf.hidden[0] === tx && mf.hidden[1] === ty) return ladder
  const left = mf.objs.filter((o) => o[0] !== tx || o[1] !== ty).length
  if (rng() >= EXIT_BASE + EXIT_LEFT_K / Math.max(1, left)) return null
  if (rng() >= HOLE_SHARE) return ladder
  const depth = HOLE_MIN + Math.min(HOLE_MAX - HOLE_MIN, Math.floor(rng() * (HOLE_MAX - HOLE_MIN + 1)))
  const to = Math.min(mf.floor + depth, bandEnd(mf.floor))
  return to - mf.floor >= HOLE_MIN ? { tx, ty, kind: 'hole', to } : ladder
}
