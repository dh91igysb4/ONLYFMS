// 폐광 세이브(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4·§5). 순수 모듈.
// 보수하기(mineRepair) 전에는 null. 보수하면 newMine().
import type { TileFacing } from '../map.ts'
import { BOMB_CAP, ENERGY_DAY, GEMS, GEM_CAP, MINE_FLOORS, OBJ_HP, type GemId, type ObjKind } from './data.ts'

/** 층 위 물체 [칸 x, 칸 y, 종류, 남은 내구도] */
export type MineObj = [tx: number, ty: number, kind: ObjKind, hp: number]
export type MineExit = { tx: number; ty: number; kind: 'ladder' | 'hole'; to: number }
/** 머무는 층(서버가 만들어 세이브에 둔다. 떠나면 null) */
export type MineFloor = {
  floor: number
  tpl: number
  rows: string[]
  up: TileFacing
  lift: TileFacing | null
  objs: MineObj[]
  /** 사다리가 숨은 물체 칸 */
  hidden: [number, number] | null
  exit: MineExit | null
}

export type MineState = {
  /** 내려가 본 가장 깊은 층 1..MINE_FLOORS */
  deepest: number
  /** 가진 보석(0개인 종류는 키를 지운다) */
  gems: Partial<Record<GemId, number>>
  bombs: number
  /** 그날(KST, kstDayOf) 터뜨린 폭탄 수. 날짜가 다르면 0으로 본다 */
  bombsUsed: { day: string; n: number }
  /** 체력: 값 v와 그 값이던 시각 at(ms). 지금 값은 energyNow */
  energy: { v: number; at: number }
  here: MineFloor | null
}

export const newMine = (now: number): MineState => ({ deepest: 1, gems: {}, bombs: 0, bombsUsed: { day: '', n: 0 }, energy: { v: ENERGY_DAY, at: now }, here: null })

const isRec = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 폐광이 40층·체력·폭탄이 된 로직 버전(탐험 개편 2026-12-08). 그 전 세이브는 15층 기준(v41) 또는 30층 기준(v40 이하) */
export const MINE42_VERSION = 42
/** 폐광이 15층이 된 로직 버전(자원 역할 나누기 2026-12-07) */
export const MINE15_VERSION = 41

/** 15층 기준 deepest → 40층 기준. 곡괭이 구간이 대응한다: 5→10, 10→25, 15→40, 그 사이는 비례 */
const from15 = (d: number): number => (d <= 5 ? 2 * d : d <= 10 ? 10 + 3 * (d - 5) : 25 + 3 * (d - 10))

const FACINGS = ['up', 'down', 'left', 'right']
const isTileFacing = (v: unknown): v is TileFacing =>
  isRec(v) && isInt(v.tx) && isInt(v.ty) && typeof v.facing === 'string' && FACINGS.includes(v.facing)

function readFloor(v: unknown): MineFloor | null {
  if (!isRec(v)) return null
  if (!isInt(v.floor) || v.floor < 1 || v.floor > MINE_FLOORS || !isInt(v.tpl)) return null
  if (!Array.isArray(v.rows) || !v.rows.every((r) => typeof r === 'string')) return null
  if (!isTileFacing(v.up)) return null
  if (v.lift !== null && !isTileFacing(v.lift)) return null
  if (!Array.isArray(v.objs)) return null
  for (const o of v.objs) {
    if (!Array.isArray(o) || o.length !== 4 || !isInt(o[0]) || !isInt(o[1]) || typeof o[2] !== 'string' || !(o[2] in OBJ_HP) || !isInt(o[3])) return null
  }
  if (v.hidden !== null && !(Array.isArray(v.hidden) && v.hidden.length === 2 && isInt(v.hidden[0]) && isInt(v.hidden[1]))) return null
  const e = v.exit
  if (e !== null && !(isRec(e) && isInt(e.tx) && isInt(e.ty) && (e.kind === 'ladder' || e.kind === 'hole') && isInt(e.to))) return null
  return v as unknown as MineFloor
}

/**
 * 저장된 값을 읽는다. 객체가 아니면 null, 모르는 값은 버리고 던지지 않는다.
 * v42 미만: deepest를 40층 기준으로 옮기고(v41은 15층 기준 사상, 그 아래는 먼저 ceil(d/2)로 15층 기준을 만든다)
 * 체력은 하루치(at = now)·폭탄 0·머무는 층 없음으로 시작한다. 그날 캔 기록은 버린다.
 * v42는 here(모양이 틀리면 null)·bombs(0~BOMB_CAP)·bombsUsed(모양이 틀리면 기본값)·energy를 읽는다.
 */
export function migrateMine(raw: unknown, fromVersion: number, now: number): MineState | null {
  if (!isRec(raw)) return null
  const m = newMine(now)
  const cur = fromVersion >= MINE42_VERSION
  if (isNum(raw.deepest)) {
    const d = Math.max(1, Math.floor(raw.deepest))
    if (cur) m.deepest = Math.min(MINE_FLOORS, d)
    else {
      const d15 = fromVersion < MINE15_VERSION ? Math.min(15, Math.ceil(d / 2)) : Math.min(15, d)
      m.deepest = Math.min(MINE_FLOORS, from15(d15))
    }
  }
  if (isRec(raw.gems)) {
    for (const id of Object.keys(GEMS) as GemId[]) {
      const n = raw.gems[id]
      if (isNum(n) && Math.floor(n) > 0) m.gems[id] = Math.min(GEM_CAP, Math.floor(n))
    }
  }
  if (cur) {
    if (isNum(raw.bombs)) m.bombs = Math.min(BOMB_CAP, Math.max(0, Math.floor(raw.bombs)))
    const u = raw.bombsUsed
    if (isRec(u) && typeof u.day === 'string' && isInt(u.n) && u.n >= 0) m.bombsUsed = { day: u.day, n: u.n }
    if (isRec(raw.energy) && isNum(raw.energy.v) && isNum(raw.energy.at)) m.energy = { v: Math.max(0, raw.energy.v), at: raw.energy.at }
    m.here = readFloor(raw.here)
  }
  return m
}
