// 폐광 층 만들기와 사다리·구멍 뽑기(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4.1·§4.7). 순수 모듈.
// 서버가 ctx.rng로 부르고 결과는 세이브(MineFloor)에 들어간다. (조정)이 붙은 값은 수급 시뮬레이션(작업 5)으로 맞춘다.
import type { TileFacing } from '../map.ts'
import { MINE_FLOORS, OBJ_HP, isLiftFloor, objKindsAt, type ObjKind } from './data.ts'
import { LAKE_TEMPLATE, PLAIN_TEMPLATES, TEMPLATES, lakeChar } from './floors.ts'
import type { MineExit, MineFloor, MineObj } from './state.ts'

/** 바닥 칸 가운데 물체를 두는 비율의 범위(조정). 층마다 이 안에서 rng로 고른다(설계 45~60%) */
export const OBJ_DENSITY_MIN = 0.48
export const OBJ_DENSITY_MAX = 0.57
/** 숨은 칸이 아닌 물체를 깰 때 사다리가 나올 확률 = EXIT_BASE + EXIT_LEFT_K / max(1, 남은 물체 수)(조정, 스타듀식: 적게 남을수록 높다) */
export const EXIT_BASE = 0.02
export const EXIT_LEFT_K = 1
/** 확률로 나온 출구 가운데 구멍인 몫(조정). 숨은 칸은 늘 사다리 */
export const HOLE_SHARE = 0.2
/** 구멍 깊이 2~4층 */
export const HOLE_MIN = 2
export const HOLE_MAX = 4

type T = { tx: number; ty: number }
const N4: readonly (readonly [number, number])[] = [[0, -1], [0, 1], [-1, 0], [1, 0]]
const k = (tx: number, ty: number) => `${tx},${ty}`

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
 * 물체: 바닥 칸 수 × [OBJ_DENSITY_MIN, OBJ_DENSITY_MAX]개를, 도착 칸(up)과 4이웃·엘리베이터 층의 lift 칸과 4이웃·물에 붙은 칸을 뺀
 * 바닥 칸에 rng로 뿌린다. 종류는 objKindsAt 가중치, hp는 OBJ_HP. 숨은 사다리는 잡초가 아닌 물체 하나(40층은 null). exit은 null.
 */
export function genFloor(floor: number, rng: () => number): MineFloor {
  const water = lakeChar(floor)
  const tpl = water ? LAKE_TEMPLATE : Math.min(PLAIN_TEMPLATES - 1, Math.floor(rng() * PLAIN_TEMPLATES))
  const t = TEMPLATES[tpl]
  const rows = water ? t.rows.map((r) => r.replace(/u/g, water)) : [...t.rows]
  const up: TileFacing = { ...t.up }
  const lift: TileFacing | null = isLiftFloor(floor) ? { ...t.lift } : null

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
