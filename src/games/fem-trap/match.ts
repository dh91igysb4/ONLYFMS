// 펨트랩 매치 상태(설계 §4.2·§4.3·§5.2·§7). 순수 함수. 모든 화면이 같은 사건 열을 같은 순서로 적용하면 같은 상태가 된다.
// 사건 순서(seq)는 방장이 정한다. 무작위(상자·대신 집어 주기)는 서버가 init에서 정한 씨앗과 라운드 번호에서만 나온다.
import { BOMB_RADIUS, ITEMS, ITEM_IDS, bombClear, checkPlace, isBomb, type ItemId, type Placed } from './items.ts'
import { getMap } from './maps.ts'
import { RUN_TICKS, buildWorld, crumbleWear, replayAll, validRle, type RunResult } from './physics.ts'

export const PICK_MS = 15_000
export const PLACE_MS = 25_000
export const RUN_DELAY_MS = 3_000
/** 달리기 시간제한은 없다(모두 골인·탈락·기권하면 끝). RUN_MS는 입력 기록 길이의 안전 상한(5분)일 뿐이다 */
export const RUN_MS = (RUN_TICKS / 60) * 1000
export const RUN_GRACE_MS = 8_000
export const SCORE_MS = 6_000
export const MAX_ROUNDS = 20

export const PTS_GOAL = 10
export const PTS_FIRST = 3
export const PTS_SOLO = 5
export const PTS_TRAP = 3
export const TRAP_CAP = 6
/** 한 라운드 최대 점수(서버 보고 형식 검사) */
export const ROUND_MAX = PTS_GOAL + PTS_FIRST + PTS_SOLO + TRAP_CAP

export type Phase = 'pick' | 'place' | 'run' | 'score' | 'over'
export type RoundScore = { goal: number[]; first: number[]; solo: number[]; trap: number[]; void: boolean; results: (RunResult | null)[] }

export type MatchState = {
  seq: number
  seats: number
  map: string
  goal: number
  seed: number
  /** 혼자 연습: 끝없이 */
  practice: boolean
  round: number
  phase: Phase
  /** 단계 시작·마감(서버 시각 ms) */
  start: number
  end: number
  box: { item: ItemId; by: number | null }[]
  /** 좌석이 집은 사물 */
  hand: (ItemId | null)[]
  /** 이번 라운드에 놓았다 */
  done: boolean[]
  placed: Placed[]
  nextId: number
  /** 이번 라운드 입력 기록(RLE) */
  runs: (number[] | null)[]
  results: (RunResult | null)[]
  score: number[]
  history: RoundScore[]
}

export type MatchEvent =
  | { t: 'next'; seq: number; at: number }
  | { t: 'pick'; seq: number; seat: number; slot: number }
  | { t: 'place'; seq: number; seat: number; x: number; y: number; rot: number }
  | { t: 'run'; seq: number; seat: number; input: number[] }

/** 번호(seq)를 붙이기 전의 사건 */
export type NewEvent = { [K in MatchEvent['t']]: Omit<Extract<MatchEvent, { t: K }>, 'seq'> }[MatchEvent['t']]

// ---- 씨앗 난수

function mix(a: number, b: number): number {
  let h = (a ^ Math.imul(b, 0x9e3779b1)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}
export function rngOf(seed: number, ...keys: number[]): () => number {
  let s = seed >>> 0
  for (const k of keys) s = mix(s, k)
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 이 라운드 수만큼 연달아 아무도 골인하지 못하면 다음 상자에 폭탄류가 반드시 하나 들어간다(v8) */
export const DRY_ROUNDS = 3

/** 끝난 라운드 기록 끝에서부터 아무도 골인하지 못한 라운드가 몇 번 이어졌나 */
export function dryStreak(history: readonly RoundScore[]): number {
  let n = 0
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].results.some((r) => r?.end === 'goal')) break
    n++
  }
  return n
}

/** 라운드 상자: n개, 가중치로 뽑고 폭탄류(작은·보통·큰)는 합쳐 1개까지. bomb이면 폭탄류 하나를 반드시 넣는다 */
export function genBox(seed: number, round: number, n: number, bomb = false): ItemId[] {
  const rnd = rngOf(seed, round, 1)
  const out: ItemId[] = []
  while (out.length < n) {
    const pool = ITEM_IDS.filter((id) => (bomb && out.length === 0 ? isBomb(id) : !isBomb(id) || !out.some(isBomb)))
    const total = pool.reduce((s, id) => s + ITEMS[id].weight, 0)
    let r = rnd() * total
    let pick = pool[pool.length - 1]
    for (const id of pool) {
      r -= ITEMS[id].weight
      if (r < 0) { pick = id; break }
    }
    out.push(pick)
  }
  if (bomb) {
    // 폭탄 칸 자리도 씨앗으로 섞는다
    const k = Math.min(n - 1, Math.floor(rnd() * n))
    ;[out[0], out[k]] = [out[k], out[0]]
  }
  return out
}

const fill = <T>(n: number, v: T): T[] => Array.from({ length: n }, () => v)
/** 상자 칸 수: 인원 + 3(혼자 연습은 4) */
export const BOX_EXTRA = 3
const boxSize = (st: { seats: number }) => st.seats + BOX_EXTRA

/** 맵이 처음부터 까는 사물(무너지는 다리의 블록 등, v9). 놓은 좌석은 -1 */
export function mapPlaced(mapId: string): Placed[] {
  return getMap(mapId).bricks.map(([x, y], i) => ({ id: i + 1, item: 'brick' as const, x, y, rot: 0, by: -1 }))
}

export function initMatch(o: { seats: number; map: string; goal: number; seed: number; practice?: boolean; at: number }): MatchState {
  const practice = !!o.practice
  const pre = mapPlaced(o.map)
  const base = {
    seq: 0, seats: o.seats, map: o.map, goal: o.goal, seed: o.seed >>> 0, practice,
    round: 1, phase: 'pick' as Phase, start: o.at, end: o.at + PICK_MS,
    hand: fill<ItemId | null>(o.seats, null), done: fill(o.seats, false),
    placed: pre, nextId: pre.length + 1, runs: fill<number[] | null>(o.seats, null), results: fill<RunResult | null>(o.seats, null),
    score: fill(o.seats, 0), history: [],
  }
  return { ...base, box: genBox(base.seed, 1, boxSize(base)).map((item) => ({ item, by: null })) }
}

/** 라운드 점수(설계 §5.2). results[좌석]: null = 달리지 않음(끊김) */
export function scoreRound(results: readonly (RunResult | null)[], seats: number): RoundScore {
  const zero = () => fill(seats, 0)
  const goal = zero()
  const first = zero()
  const solo = zero()
  const trap = zero()
  const fin = results.map((r, i) => (r?.end === 'goal' ? i : -1)).filter((i) => i >= 0)
  const isVoid = fin.length === 0 || fin.length === seats
  if (!isVoid) {
    for (const i of fin) goal[i] = PTS_GOAL
    if (seats >= 3) {
      const best = Math.min(...fin.map((i) => results[i]!.t))
      for (const i of fin) if (results[i]!.t === best) first[i] = PTS_FIRST
      if (fin.length === 1) solo[fin[0]] = PTS_SOLO
    }
    results.forEach((r, victim) => {
      if (r?.end === 'dead' && r.by !== null && r.by !== victim && r.by >= 0 && r.by < seats) {
        trap[r.by] = Math.min(TRAP_CAP, trap[r.by] + PTS_TRAP)
      }
    })
  }
  return { goal, first, solo, trap, void: isVoid, results: [...results] }
}

export const roundTotal = (r: RoundScore, seat: number) => r.goal[seat] + r.first[seat] + r.solo[seat] + r.trap[seat]

/** 마감에 못 집은 좌석: 남은 칸 중 씨앗 난수로 */
function assignUnpicked(st: MatchState): MatchState {
  const rnd = rngOf(st.seed, st.round, 2)
  const box = st.box.map((b) => ({ ...b }))
  const hand = [...st.hand]
  for (let s = 0; s < st.seats; s++) {
    if (hand[s] !== null) continue
    const free = box.map((b, i) => (b.by === null ? i : -1)).filter((i) => i >= 0)
    if (free.length === 0) break
    const slot = free[Math.min(free.length - 1, Math.floor(rnd() * free.length))]
    box[slot].by = s
    hand[s] = box[slot].item
  }
  return { ...st, box, hand }
}

function nextPhase(st: MatchState, at: number): MatchState {
  switch (st.phase) {
    case 'pick': {
      const a = assignUnpicked(st)
      return { ...a, phase: 'place', start: at, end: at + PLACE_MS, done: fill(st.seats, false) }
    }
    case 'place':
      return {
        ...st, phase: 'run', start: at, end: at + RUN_DELAY_MS + RUN_MS + RUN_GRACE_MS,
        runs: fill<number[] | null>(st.seats, null), results: fill<RunResult | null>(st.seats, null),
      }
    case 'run': {
      const rs = scoreRound(st.results, st.seats)
      // 밟혀 부서진 무너지는 발판·블록은 다음 라운드에도 돌아오지 않는다(v9)
      // 덜 밟힌 것은 밟힌 수를 다음 라운드로 넘긴다(v12: 세 번 밟혀야 무너진다)
      const { broken, hits } = crumbleWear(buildWorld(getMap(st.map), st.placed), st.runs)
      const placed = broken.size + hits.size > 0
        ? st.placed.filter((p) => !broken.has(p.id)).map((p) => (hits.has(p.id) ? { ...p, hits: (p.hits ?? 0) + hits.get(p.id)! } : p))
        : st.placed
      return { ...st, placed, phase: 'score', start: at, end: at + SCORE_MS, score: st.score.map((v, i) => v + roundTotal(rs, i)), history: [...st.history, rs] }
    }
    case 'score': {
      if (!st.practice && (st.round >= MAX_ROUNDS || st.score.some((v) => v >= st.goal))) {
        return { ...st, phase: 'over', start: at, end: at }
      }
      const round = st.round + 1
      return {
        ...st, round, phase: 'pick', start: at, end: at + PICK_MS,
        box: genBox(st.seed, round, boxSize(st), dryStreak(st.history) >= DRY_ROUNDS).map((item) => ({ item, by: null })),
        hand: fill<ItemId | null>(st.seats, null), done: fill(st.seats, false),
      }
    }
    case 'over':
      return st
  }
}

const seatOk = (st: MatchState, s: unknown): s is number => Number.isInteger(s) && (s as number) >= 0 && (s as number) < st.seats

/**
 * 사건 하나를 적용한다. seq가 다음 번호가 아니면 그대로(ok: false, used: false).
 * 번호는 맞는데 내용이 틀리면 번호만 쓰고 상태는 그대로(ok: false, used: true): 방장이 틀린 사건을 보내도 모두 같은 상태로 남는다.
 */
export function apply(st: MatchState, e: MatchEvent): { state: MatchState; ok: boolean; used: boolean } {
  if (!e || e.seq !== st.seq + 1) return { state: st, ok: false, used: false }
  const bad = { state: { ...st, seq: e.seq }, ok: false, used: true }
  const good = (s: MatchState) => ({ state: { ...s, seq: e.seq }, ok: true, used: true })
  switch (e.t) {
    case 'next':
      if (st.phase === 'over' || typeof e.at !== 'number' || !Number.isFinite(e.at)) return bad
      return good(nextPhase(st, Math.round(e.at)))
    case 'pick': {
      if (st.phase !== 'pick' || !seatOk(st, e.seat) || st.hand[e.seat] !== null) return bad
      const slot = st.box[e.slot]
      if (!Number.isInteger(e.slot) || !slot || slot.by !== null) return bad
      const box = st.box.map((b, i) => (i === e.slot ? { ...b, by: e.seat } : b))
      const hand = st.hand.map((h, i) => (i === e.seat ? slot.item : h))
      return good({ ...st, box, hand })
    }
    case 'place': {
      if (st.phase !== 'place' || !seatOk(st, e.seat) || st.done[e.seat]) return bad
      const item = st.hand[e.seat]
      if (!item) return bad
      const chk = checkPlace(getMap(st.map), st.placed, item, e.x, e.y, e.rot)
      if (!chk.ok) return bad
      const done = st.done.map((d, i) => (i === e.seat ? true : d))
      if (isBomb(item)) return good({ ...st, placed: bombClear(st.placed, e.x, e.y, BOMB_RADIUS[item]), done })
      const p: Placed = { id: st.nextId, item, x: e.x, y: e.y, rot: e.rot, by: e.seat, ...(chk.dir !== undefined ? { dir: chk.dir } : {}) }
      return good({ ...st, placed: [...st.placed, p], nextId: st.nextId + 1, done })
    }
    case 'run': {
      if (st.phase !== 'run' || !seatOk(st, e.seat) || st.runs[e.seat] !== null || !validRle(e.input)) return bad
      // 무너지는 발판을 함께 쓰므로(v6) 들어온 기록 전부를 함께 다시 돌린다. 마지막 기록이 들어오면 최종 결과
      const runs = st.runs.map((r, i) => (i === e.seat ? [...e.input] : r))
      return good({ ...st, runs, results: replayAll(buildWorld(getMap(st.map), st.placed), runs) })
    }
    default:
      return bad
  }
}

/** 이 좌석들(살아 있는 좌석)이 이번 단계에 할 일을 다 했는가: 방장이 마감 전에 다음 단계로 넘길지 정한다 */
export function phaseDone(st: MatchState, seats: readonly number[]): boolean {
  switch (st.phase) {
    case 'pick': return seats.every((s) => st.hand[s] !== null)
    case 'place': return seats.every((s) => st.done[s] || st.hand[s] === null)
    case 'run': return seats.every((s) => st.runs[s] !== null)
    default: return false
  }
}

/** 판이 끝났으면 서버에 보낼 점수표 */
export function finalReport(st: MatchState): { scores: number[]; rounds: number } | null {
  return st.phase === 'over' ? { scores: [...st.score], rounds: st.round } : null
}

/** 순위(같은 점수는 같은 등수, 1부터) */
export function ranks(score: readonly number[]): number[] {
  return score.map((v) => 1 + score.filter((w) => w > v).length)
}
