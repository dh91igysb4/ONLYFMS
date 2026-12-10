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

// 점수(v13, 원작 비율): 골인 1 · 첫 골인 0.2 · 혼자 골인 0.6 · 함정 0.2(라운드당 0.6까지) · 사후 골인 0.6 · 역전 0.8 · 금화 0.6씩(3개까지)
export const PTS_GOAL = 10
export const PTS_FIRST = 2
export const PTS_SOLO = 6
export const PTS_TRAP = 2
export const TRAP_CAP = 6
/** 사후 골인(v13): 함정에 죽은 시체가 밀려 골에 들어가면 골인 대신 */
export const PTS_POST = 6
/** 역전(v13): 라운드 전 1등보다 COMEBACK_GAP점 이상 뒤진 사람이 골인하면 */
export const PTS_COMEBACK = 8
export const COMEBACK_GAP = 2 * PTS_GOAL
/** 금화(v13): 가진 채 골인하면 하나에 6점, 라운드당 COIN_CAP개까지 */
export const PTS_COIN = 6
export const COIN_CAP = 3
/** 핸디캡(v13): 받는 점수를 이 비율만큼 줄인다(0~90%, 10% 단위) */
export const CAP_STEPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90] as const
/** 한 라운드 최대 점수(서버 보고 형식 검사) */
export const ROUND_MAX = PTS_GOAL + PTS_FIRST + PTS_SOLO + TRAP_CAP + PTS_COMEBACK + PTS_COIN * COIN_CAP

export type Phase = 'pick' | 'place' | 'run' | 'score' | 'over'
export type RoundScore = {
  goal: number[]; first: number[]; solo: number[]; trap: number[]
  /** v13: 사후 골인·역전·금화, 그 라운드의 핸디캡(%) */
  post: number[]; comeback: number[]; coin: number[]; cap: number[]
  void: boolean; results: (RunResult | null)[]
}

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
  /** 2인 판에서 두 번째로 집은 사물(v13, 원작처럼 둘이면 두 개씩) */
  hand2: (ItemId | null)[]
  /** 이번 라운드에 놓은 수 */
  put: number[]
  /** 이번 라운드에 다 놓았다 */
  done: boolean[]
  placed: Placed[]
  nextId: number
  /** 이번 라운드 입력 기록(RLE) */
  runs: (number[] | null)[]
  results: (RunResult | null)[]
  score: number[]
  /** 핸디캡(%, v13) */
  cap: number[]
  history: RoundScore[]
}

export type MatchEvent =
  | { t: 'next'; seq: number; at: number }
  | { t: 'pick'; seq: number; seat: number; slot: number }
  | { t: 'place'; seq: number; seat: number; x: number; y: number; rot: number }
  | { t: 'run'; seq: number; seat: number; input: number[] }
  | { t: 'cap'; seq: number; seat: number; pct: number }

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
/** 한 사람이 라운드마다 집는 수: 2인 판은 두 개(v13), 그 밖에는 하나 */
export const picksPer = (st: { seats: number; practice: boolean }) => (st.seats === 2 && !st.practice ? 2 : 1)
/** 상자 칸 수: 집는 수 합 + 3(혼자 연습은 4, 2인 판은 7) */
export const BOX_EXTRA = 3
const boxSize = (st: { seats: number; practice: boolean }) => st.seats * picksPer(st) + BOX_EXTRA
/** 이 좌석이 지금 놓을 사물(다 놓았거나 없으면 null) */
export function toPlace(st: MatchState, seat: number): ItemId | null {
  if (st.done[seat]) return null
  return (st.put[seat] === 0 ? st.hand[seat] : st.hand2[seat]) ?? null
}
/** 이 좌석이 다 집었는가 */
const pickedAll = (st: MatchState, seat: number) => st.hand[seat] !== null && (picksPer(st) === 1 || st.hand2[seat] !== null)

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
    hand: fill<ItemId | null>(o.seats, null), hand2: fill<ItemId | null>(o.seats, null), put: fill(o.seats, 0), done: fill(o.seats, false),
    placed: pre, nextId: pre.length + 1, runs: fill<number[] | null>(o.seats, null), results: fill<RunResult | null>(o.seats, null),
    score: fill(o.seats, 0), cap: fill(o.seats, 0), history: [],
  }
  return { ...base, box: genBox(base.seed, 1, boxSize(base)).map((item) => ({ item, by: null })) }
}

/**
 * 라운드 점수(설계 §5.2, v13 원작 규칙). results[좌석]: null = 달리지 않음(끊김). before: 라운드 전 점수(역전), cap: 핸디캡(%)
 * 사후 골인도 골인한 사람으로 센다(모두 골인 무효·혼자 골인 판단). 첫 골인·혼자 골인 덤은 살아서 골인한 사람만,
 * 역전·금화는 사후 골인도 받는다. 죽인 함정 점수는 죽은 사람이 사후 골인해도 남는다
 */
export function scoreRound(results: readonly (RunResult | null)[], seats: number, before: readonly number[] = [], cap: readonly number[] = []): RoundScore {
  const zero = () => fill(seats, 0)
  const goal = zero()
  const first = zero()
  const solo = zero()
  const trap = zero()
  const post = zero()
  const comeback = zero()
  const coin = zero()
  const fin = results.map((r, i) => (r?.end === 'goal' ? i : -1)).filter((i) => i >= 0)
  const live = fin.filter((i) => !results[i]!.post)
  const isVoid = fin.length === 0 || fin.length === seats
  if (!isVoid) {
    for (const i of fin) {
      if (results[i]!.post) post[i] = PTS_POST
      else goal[i] = PTS_GOAL
    }
    if (seats >= 3 && live.length > 0) {
      const best = Math.min(...live.map((i) => results[i]!.t))
      for (const i of live) if (results[i]!.t === best) first[i] = PTS_FIRST
      if (fin.length === 1 && live.length === 1) solo[live[0]] = PTS_SOLO
    }
    const top = Math.max(0, ...before)
    for (const i of fin) {
      if (top - (before[i] ?? 0) >= COMEBACK_GAP) comeback[i] = PTS_COMEBACK
      coin[i] = Math.min(COIN_CAP, results[i]!.coins?.length ?? 0) * PTS_COIN
    }
    results.forEach((r, victim) => {
      if (!r || r.by === null || r.by === victim || r.by < 0 || r.by >= seats) return
      if (r.end === 'dead' || r.post) trap[r.by] = Math.min(TRAP_CAP, trap[r.by] + PTS_TRAP)
    })
  }
  return { goal, first, solo, trap, post, comeback, coin, cap: Array.from({ length: seats }, (_, i) => cap[i] ?? 0), void: isVoid, results: [...results] }
}

/** 핸디캡을 빼기 전 라운드 점수 */
export const roundRaw = (r: RoundScore, seat: number) =>
  r.goal[seat] + r.first[seat] + r.solo[seat] + r.trap[seat] + (r.post?.[seat] ?? 0) + (r.comeback?.[seat] ?? 0) + (r.coin?.[seat] ?? 0)
/** 받는 라운드 점수(핸디캡만큼 줄여 내림) */
export const roundTotal = (r: RoundScore, seat: number) => Math.floor((roundRaw(r, seat) * (100 - (r.cap?.[seat] ?? 0))) / 100)

/** 마감에 못 집은 좌석: 남은 칸 중 씨앗 난수로 */
function assignUnpicked(st: MatchState): MatchState {
  const rnd = rngOf(st.seed, st.round, 2)
  const box = st.box.map((b) => ({ ...b }))
  const hand = [...st.hand]
  const hand2 = [...st.hand2]
  const give = (s: number, into: (ItemId | null)[]) => {
    const free = box.map((b, i) => (b.by === null ? i : -1)).filter((i) => i >= 0)
    if (free.length === 0) return
    const slot = free[Math.min(free.length - 1, Math.floor(rnd() * free.length))]
    box[slot].by = s
    into[s] = box[slot].item
  }
  for (let s = 0; s < st.seats; s++) if (hand[s] === null) give(s, hand)
  if (picksPer(st) === 2) for (let s = 0; s < st.seats; s++) if (hand2[s] === null) give(s, hand2)
  return { ...st, box, hand, hand2 }
}

/** 라운드가 끝난 뒤 놓인 사물(v9·v12·v13): 부서진 블록은 빼고, 덜 밟힌 것은 밟힌 수를 넘기고, 주운 로켓 배낭·모래시계와 골인한 금화는 빼고, 죽은 사람이 가진 금화는 죽은 자리로 */
function afterRound(st: MatchState): Placed[] {
  const map = getMap(st.map)
  const { broken, hits, taken } = crumbleWear(buildWorld(map, st.placed), st.runs)
  const gone = new Set<number>(broken)
  const moved = new Map<number, [number, number]>()
  for (const p of st.placed) if (taken.has(p.id) && p.item !== 'coin') gone.add(p.id)
  for (const r of st.results) {
    for (const id of r?.coins ?? []) {
      if (r!.end === 'goal') gone.add(id)
      else if (r!.drop) moved.set(id, r!.drop)
    }
  }
  if (gone.size + hits.size + moved.size === 0) return st.placed
  let out = st.placed.filter((p) => !gone.has(p.id)).map((p) => (hits.has(p.id) ? { ...p, hits: (p.hits ?? 0) + hits.get(p.id)! } : p))
  for (const [id, [x, y]] of moved) {
    const rest = out.filter((p) => p.id !== id)
    // 놓을 수 없는 자리(땅·금지 칸·겹침)면 원래 자리에 남는다
    if (checkPlace(map, rest, 'coin', x, y, 0).ok) out = out.map((p) => (p.id === id ? { ...p, x, y } : p))
  }
  return out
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
      const rs = scoreRound(st.results, st.seats, st.score, st.cap)
      return { ...st, placed: afterRound(st), phase: 'score', start: at, end: at + SCORE_MS, score: st.score.map((v, i) => v + roundTotal(rs, i)), history: [...st.history, rs] }
    }
    case 'score': {
      if (!st.practice && (st.round >= MAX_ROUNDS || st.score.some((v) => v >= st.goal))) {
        return { ...st, phase: 'over', start: at, end: at }
      }
      const round = st.round + 1
      return {
        ...st, round, phase: 'pick', start: at, end: at + PICK_MS,
        box: genBox(st.seed, round, boxSize(st), dryStreak(st.history) >= DRY_ROUNDS).map((item) => ({ item, by: null })),
        hand: fill<ItemId | null>(st.seats, null), hand2: fill<ItemId | null>(st.seats, null), put: fill(st.seats, 0), done: fill(st.seats, false),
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
      if (st.phase !== 'pick' || !seatOk(st, e.seat) || pickedAll(st, e.seat)) return bad
      const slot = st.box[e.slot]
      if (!Number.isInteger(e.slot) || !slot || slot.by !== null) return bad
      const box = st.box.map((b, i) => (i === e.slot ? { ...b, by: e.seat } : b))
      // 첫 번째는 hand, 2인 판의 두 번째는 hand2
      if (st.hand[e.seat] === null) return good({ ...st, box, hand: st.hand.map((h, i) => (i === e.seat ? slot.item : h)) })
      return good({ ...st, box, hand2: st.hand2.map((h, i) => (i === e.seat ? slot.item : h)) })
    }
    case 'place': {
      if (st.phase !== 'place' || !seatOk(st, e.seat)) return bad
      const item = toPlace(st, e.seat)
      if (!item) return bad
      const chk = checkPlace(getMap(st.map), st.placed, item, e.x, e.y, e.rot)
      if (!chk.ok) return bad
      const put = st.put.map((n, i) => (i === e.seat ? n + 1 : n))
      const left = put[e.seat] === 1 ? st.hand2[e.seat] : null
      const done = st.done.map((d, i) => (i === e.seat ? !left : d))
      if (isBomb(item)) return good({ ...st, placed: bombClear(st.placed, e.x, e.y, BOMB_RADIUS[item]), put, done })
      const p: Placed = { id: st.nextId, item, x: e.x, y: e.y, rot: e.rot, by: e.seat, ...(chk.dir !== undefined ? { dir: chk.dir } : {}) }
      return good({ ...st, placed: [...st.placed, p], nextId: st.nextId + 1, put, done })
    }
    case 'cap': {
      // 핸디캡(v13): 자기 좌석만, 판이 끝나기 전 언제든(다음에 매기는 라운드부터)
      if (st.phase === 'over' || !seatOk(st, e.seat) || !(CAP_STEPS as readonly number[]).includes(e.pct)) return bad
      return good({ ...st, cap: st.cap.map((v, i) => (i === e.seat ? e.pct : v)) })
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
    case 'pick': return seats.every((s) => pickedAll(st, s)) || st.box.every((b) => b.by !== null)
    case 'place': return seats.every((s) => toPlace(st, s) === null)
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
