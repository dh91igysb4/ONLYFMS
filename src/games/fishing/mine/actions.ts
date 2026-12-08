// 폐광 탐험 행동의 순수 규칙(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4.1~4.4·§4.7, v42). 오류는 { error } 코드.
// 입력은 서버로 오는 JSON이라 모두 unknown으로 받아 검사한다. 무작위는 서버 rng(층 만들기·내용물·출구)이고 결과는 세이브에 남는다.
// 자리 검증(§4.7): 화면이 서 있는 칸 at을 보내고, 서버는 그 칸이 그 층의 빈 바닥 칸인지와 대상이 옆 칸인지만 본다.
import type { AreaId } from '../data.ts'
import type { IsleState } from '../logic.ts'
import { MAT_CAP, hasMats, minusMats, type Mats } from '../isleEcon.ts'
import {
  BOMB_CAP, BOMB_COST, BOMB_DAILY, BOMB_R2, ENERGY_DAY, ENTER_ENERGY, GEMS, GEM_CAP, GEM_IDS, REPAIR_WOOD,
  energyMax, energyNow, liftFloors, pickNeeded, rollYield, type GemId, type Yield,
} from './data.ts'
import type { FloorView } from './floors.ts'
import { genFloor, rollExit } from './gen.ts'
import { kstDayOf } from '../stats.ts'
import { newMine, type MineExit, type MineFloor, type MineState } from './state.ts'

type Err = { error: string }
type T = { tx: number; ty: number }

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isRec = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const N4: readonly (readonly [number, number])[] = [[0, -1], [0, 1], [-1, 0], [1, 0]]

/**
 * 체력 값이 없는 표시(energy.at). migrate는 시계가 없어(WorldLogic.migrate(state, fromVersion)) 옛 세이브의 체력을
 * { v: ENERGY_DAY, at: ENERGY_UNSET_AT }로 둔다. 이 표시는 "지금 하루치"로 읽고(energyAt·mineView),
 * logic.apply가 행동 하나(무엇이든)마다 settleEnergy로 { ENERGY_DAY, 그 시각 }으로 바꿔 저장한다.
 */
export const ENERGY_UNSET_AT = -1

/** 시각 now의 체력(표시면 하루치) */
export function energyAt(e: { v: number; at: number }, now: number): number {
  return e.at < 0 ? ENERGY_DAY : energyNow(e, now)
}

/** 체력 표시를 now 기준 하루치로 바꾼다. 표시가 아니면 같은 객체 */
export function settleEnergy(m: MineState, now: number): MineState {
  return m.energy.at < 0 ? { ...m, energy: { v: ENERGY_DAY, at: now } } : m
}

/** 화면이 받는 폐광(view). 숨은 사다리 칸·틀 번호는 넣지 않는다. 체력은 내림 정수 */
export type MineView = {
  deepest: number
  gems: Partial<Record<GemId, number>>
  bombs: number
  /** 오늘(KST) 더 터뜨릴 수 있는 폭탄 수(BOMB_DAILY − 오늘 쓴 수, 0 이상) */
  bombsLeftToday: number
  energy: number
  energyMax: number
  energyDay: number
  here: FloorView | null
}

/** 오늘(KST) 터뜨린 폭탄 수 */
const bombsToday = (m: MineState, now: number): number => (m.bombsUsed.day === kstDayOf(now) ? m.bombsUsed.n : 0)

export function mineView(m: MineState, now: number): MineView {
  const h = m.here
  return {
    deepest: m.deepest,
    gems: m.gems,
    bombs: m.bombs,
    bombsLeftToday: Math.max(0, BOMB_DAILY - bombsToday(m, now)),
    energy: Math.floor(energyAt(m.energy, now)),
    energyMax: energyMax(),
    energyDay: ENERGY_DAY,
    here: h && { floor: h.floor, rows: h.rows, up: h.up, lift: h.lift, objs: h.objs, exit: h.exit },
  }
}

/** 갱도 보수: 동굴이 열려 있고 나무가 있으면 한 번만. 체력 하루치로 연다 */
export function repair(isle: IsleState, mine: MineState | null, areas: readonly AreaId[], now: number): { isle: IsleState; mine: MineState } | Err {
  if (mine !== null) return { error: 'already_repaired' }
  if (!areas.includes('cave')) return { error: 'need_cave' }
  const cost = { wood: REPAIR_WOOD, stone: 0, iron: 0 }
  if (!hasMats(isle.mats, cost)) return { error: 'not_enough_wood' }
  return { isle: { ...isle, mats: minusMats(isle.mats, cost) }, mine: newMine(now) }
}

/** 입구·엘리베이터에서 층 고르기: liftFloors(deepest) 안의 층만, 체력 ENTER_ENERGY(모자라면 no_energy). 머물던 층은 버리고 언제나 새 층 */
export function enter(mine: MineState, isle: IsleState, floor: unknown, rng: () => number, now: number): { mine: MineState } | Err {
  if (!isInt(floor) || !liftFloors(mine.deepest).includes(floor)) return { error: 'bad_floor' }
  if (isle.tools.pick < pickNeeded(floor)) return { error: 'need_pick' }
  const e = energyAt(mine.energy, now)
  if (e < ENTER_ENERGY) return { error: 'no_energy' }
  return { mine: { ...mine, energy: { v: e - ENTER_ENERGY, at: now }, here: genFloor(floor, rng) } }
}

/** 칸 (tx,ty)가 그 층의 빈 바닥 칸인가: 바닥 글자 '_'이고 물체·나온 출구가 없다 */
function emptyFloor(mf: MineFloor, tx: number, ty: number): boolean {
  if (mf.rows[ty]?.[tx] !== '_') return false
  if (mf.exit && mf.exit.tx === tx && mf.exit.ty === ty) return false
  return !mf.objs.some((o) => o[0] === tx && o[1] === ty)
}

/** 서 있는 칸 at(빈 바닥 칸이어야 한다). 모양이 틀리거나 빈 바닥이 아니면 null */
function standAt(mf: MineFloor, at: unknown): T | null {
  if (!isRec(at) || !isInt(at.tx) || !isInt(at.ty)) return null
  return emptyFloor(mf, at.tx, at.ty) ? { tx: at.tx, ty: at.ty } : null
}

const adjacent = (a: T, tx: unknown, ty: unknown): boolean =>
  isInt(tx) && isInt(ty) && N4.some(([dx, dy]) => a.tx + dx === tx && a.ty + dy === ty)

/**
 * 나온 것들을 가방에 넣는다(mats·gems는 고쳐도 되는 사본). 재료는 MAT_CAP, 보석은 종류마다 GEM_CAP까지만 넣고 넘친 몫은 버린다(lost).
 * got은 실제로 들어간 것(재료 개수는 들어간 만큼), changed는 무엇이든 들어갔는가
 */
function stow(mats: Mats, gems: Partial<Record<GemId, number>>, drops: Yield): { mats: Mats; gems: Partial<Record<GemId, number>>; got: Yield; lost: boolean; changed: boolean } {
  const got: Yield = []
  let lost = false
  for (const d of drops) {
    if ('mat' in d) {
      const add = Math.min(d.n, MAT_CAP - mats[d.mat])
      if (add < d.n) lost = true
      if (add > 0) {
        mats[d.mat] += add
        got.push({ mat: d.mat, n: add })
      }
    } else if ((gems[d.gem] ?? 0) < GEM_CAP) {
      gems[d.gem] = (gems[d.gem] ?? 0) + 1
      got.push(d)
    } else lost = true
  }
  return { mats, gems, got, lost, changed: got.length > 0 }
}

export type HitResult = {
  broke: boolean
  hp: number
  /** 실제로 가방에 들어간 것(넘쳐서 버린 몫은 빼고, 없으면 빈 배열) */
  got: Yield
  exit: MineExit | null
  /** 가방(재료 MAT_CAP·보석 GEM_CAP)이 가득 차서 나온 것의 일부나 전부를 버렸다 */
  lost: boolean
}

/**
 * 곡괭이질 한 번 { tx, ty, at }: 대상 물체의 내구도를 곡괭이 단계만큼 깎는다. 잡초가 아니면 체력 1(0 미만이면 no_energy).
 * 이번에 깨지면 내용물은 rollYield, 출구는 rollExit(잡초는 출구를 굴리지 않는다). 가방이 가득이어도 깨지고(바위가 길과 숨은 사다리를
 * 막지 않게, 설계 §8) 들어가는 만큼만 넣고 넘친 몫은 버린다(lost, 폭탄과 같다). 체력은 평소처럼 쓴다.
 */
export function hit(
  mine: MineState, isle: IsleState, a: Record<string, unknown>, now: number, rng: () => number,
): { mine: MineState; isle: IsleState; result: HitResult } | Err {
  const mf = mine.here
  if (!mf) return { error: 'no_floor' }
  const at = standAt(mf, a.at)
  if (!at || !adjacent(at, a.tx, a.ty)) return { error: 'bad_spot' }
  const idx = mf.objs.findIndex((o) => o[0] === a.tx && o[1] === a.ty)
  if (idx < 0) return { error: 'bad_rock' }
  const [tx, ty, kind, hp] = mf.objs[idx]
  const weed = kind === 'weed'
  const e = energyAt(mine.energy, now)
  if (!weed && e < 1) return { error: 'no_energy' }
  const left = hp - isle.tools.pick
  const energy = weed ? mine.energy : { v: e - 1, at: now }
  if (left > 0) {
    const objs = mf.objs.map((o, i) => (i === idx ? ([tx, ty, kind, left] as typeof o) : o))
    return { mine: { ...mine, energy, here: { ...mf, objs } }, isle, result: { broke: false, hp: left, got: [], exit: null, lost: false } }
  }
  const drops = rollYield(kind, mf.floor, rng, isle.tools.pick)
  const objs = mf.objs.filter((_, i) => i !== idx)
  const exit = weed ? null : rollExit(mf, { tx, ty }, rng)
  const bag = stow({ ...isle.mats }, { ...mine.gems }, drops)
  const mats = bag.changed ? bag.mats : isle.mats
  const gems = bag.changed ? bag.gems : mine.gems
  const { got, lost } = bag
  return {
    mine: { ...mine, energy, gems, here: { ...mf, objs, exit: mf.exit ?? exit } },
    isle: mats === isle.mats ? isle : { ...isle, mats },
    result: { broke: true, hp: 0, got, exit, lost },
  }
}

export type BombResult = { broke: number; got: { mats: Partial<Mats>; gems: Partial<Record<GemId, number>> }; lost: boolean; exit: MineExit | null }

/**
 * 폭탄 { tx, ty, at }: 대상은 서 있는 칸 at이나 그 4이웃의 빈 바닥 칸(물체·출구 칸에는 못 놓는다). dx²+dy² ≤ BOMB_R2 안의 물체를 내구도와 상관없이 모두 깬다.
 * 체력은 쓰지 않고 폭탄 1개. 내용물은 물체마다 rollYield(상한을 넘는 몫은 버리고 lost), 출구는 잡초가 아닌 물체마다 rollExit
 * (층 순서대로, 이미 나왔으면 더 굴리지 않는다). got은 실제로 들어간 양. 하루(KST) BOMB_DAILY개까지(넘으면 bombs_daily).
 */
export function bomb(
  mine: MineState, isle: IsleState, a: Record<string, unknown>, now: number, rng: () => number,
): { mine: MineState; isle: IsleState; result: BombResult } | Err {
  const mf = mine.here
  if (!mf) return { error: 'no_floor' }
  if (mine.bombs <= 0) return { error: 'no_bombs' }
  const used = bombsToday(mine, now)
  if (used >= BOMB_DAILY) return { error: 'bombs_daily' }
  const at = standAt(mf, a.at)
  if (!at || !isInt(a.tx) || !isInt(a.ty)) return { error: 'bad_spot' }
  const tx = a.tx
  const ty = a.ty
  if (!(tx === at.tx && ty === at.ty) && !adjacent(at, tx, ty)) return { error: 'bad_spot' }
  // 대상도 빈 바닥 칸(물체·나온 출구가 없는 바닥)이어야 한다: 서 있는 칸 또는 그 옆 빈 칸에만 놓는다
  if (!emptyFloor(mf, tx, ty)) return { error: 'bad_spot' }

  const hitSet = mf.objs.filter((o) => (o[0] - tx) ** 2 + (o[1] - ty) ** 2 <= BOMB_R2)
  let cur: MineFloor = mf
  let exit: MineExit | null = null
  const mats: Mats = { ...isle.mats }
  const gems: Partial<Record<GemId, number>> = { ...mine.gems }
  const gotMats: Partial<Mats> = {}
  const gotGems: Partial<Record<GemId, number>> = {}
  let lost = false
  for (const o of hitSet) {
    const drops = rollYield(o[2], mf.floor, rng)
    cur = { ...cur, objs: cur.objs.filter((x) => x !== o) }
    if (o[2] !== 'weed') {
      const e = rollExit(cur, { tx: o[0], ty: o[1] }, rng)
      if (e) {
        exit = e
        cur = { ...cur, exit: e }
      }
    }
    const b = stow(mats, gems, drops)
    if (b.lost) lost = true
    for (const d of b.got) {
      if ('mat' in d) gotMats[d.mat] = (gotMats[d.mat] ?? 0) + d.n
      else gotGems[d.gem] = (gotGems[d.gem] ?? 0) + 1
    }
  }
  return {
    mine: { ...mine, bombs: mine.bombs - 1, bombsUsed: { day: kstDayOf(now), n: used + 1 }, gems, here: cur },
    isle: { ...isle, mats },
    result: { broke: hitSet.length, got: { mats: gotMats, gems: gotGems }, lost, exit },
  }
}

/** 나온 사다리·구멍으로 내려가기 { at }: at은 출구 옆 빈 바닥 칸. 새 층을 만들고 깊이 기록은 도착한 층으로 */
export function down(mine: MineState, isle: IsleState, at: unknown, rng: () => number): { mine: MineState } | Err {
  const mf = mine.here
  if (!mf) return { error: 'no_floor' }
  const e = mf.exit
  if (!e) return { error: 'no_exit' }
  const s = standAt(mf, at)
  if (!s || !adjacent(s, e.tx, e.ty)) return { error: 'bad_spot' }
  if (isle.tools.pick < pickNeeded(e.to)) return { error: 'need_pick' }
  return { mine: { ...mine, deepest: Math.max(mine.deepest, e.to), here: genFloor(e.to, rng) } }
}

/** 입구로 나가기(올라가는 사다리): 층은 사라진다. 언제나 된다 */
export function leave(mine: MineState): { mine: MineState } {
  return { mine: { ...mine, here: null } }
}

/** 작업대에서 폭탄 n개(1~99 정수) 만들기: 개당 BOMB_COST, 보유 상한 BOMB_CAP */
export function craftBomb(mine: MineState, isle: IsleState, n: unknown): { mine: MineState; isle: IsleState } | Err {
  if (!isInt(n) || n < 1 || n > BOMB_CAP) return { error: 'bad_action' }
  const cost = { wood: 0, stone: BOMB_COST.stone * n, iron: BOMB_COST.iron * n }
  if (!hasMats(isle.mats, cost)) return { error: 'not_enough_mats' }
  if (mine.bombs + n > BOMB_CAP) return { error: 'bombs_full' }
  return { mine: { ...mine, bombs: mine.bombs + n }, isle: { ...isle, mats: minusMats(isle.mats, cost) } }
}

/** 보석 묶음 값. items는 GemId → 양의 정수 객체(비어 있으면 안 된다) */
export function gemsQuote(mine: MineState, items: unknown): { pay: number } | Err {
  if (items === null || typeof items !== 'object' || Array.isArray(items)) return { error: 'bad_action' }
  const entries = Object.entries(items as Record<string, unknown>)
  if (entries.length === 0) return { error: 'bad_action' }
  let pay = 0
  for (const [k, n] of entries) {
    if (!(GEM_IDS as readonly string[]).includes(k) || !isInt(n) || n <= 0) return { error: 'bad_action' }
    if (n > (mine.gems[k as GemId] ?? 0)) return { error: 'not_enough_gems' }
    pay += GEMS[k as GemId].price * n
  }
  return { pay }
}

/** 보석 팔기. seen은 화면이 본 합계(다르면 price_mismatch) */
export function sellGems(mine: MineState, items: unknown, seen: unknown): { mine: MineState; pay: number } | Err {
  const q = gemsQuote(mine, items)
  if ('error' in q) return q
  if (seen !== q.pay) return { error: 'price_mismatch' }
  const gems: Partial<Record<GemId, number>> = { ...mine.gems }
  for (const [k, n] of Object.entries(items as Record<string, number>)) {
    const left = (gems[k as GemId] ?? 0) - n
    if (left > 0) gems[k as GemId] = left
    else delete gems[k as GemId]
  }
  return { mine: { ...mine, gems }, pay: q.pay }
}
