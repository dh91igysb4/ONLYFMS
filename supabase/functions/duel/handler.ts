// 1대1 대전 핸들러 (대전 설계 §4, §7). 시각은 모두 deps.now()(서버 시계)에서 온다.
// 게임 상태(state)와 초대 코드는 DuelView에 넣지 않는다. 브라우저에는 logic.view 결과만 간다.
// 모든 변경은 대국 행을 `for update`로 잠근 트랜잭션 안에서 하고, 커밋 뒤에 "바뀜" 신호만 보낸다.
import type { Sql, Tx } from '../_shared/db.ts'
import { txOn } from '../_shared/db.ts'
import { getDuel, walletEnabled } from '../../../src/games/index.ts'
import { pinShopOptions } from '../../../src/games/options.ts'
import { STAKE_MAX } from '../../../src/games/economy.ts'
import type { DuelLogic, DuelModule, Manifest, Seat } from '../../../src/games/types.ts'
import { hmacSeed, rngFromSeed } from '../../../src/shared/rng.ts'

export type DuelDeps = {
  sql: Sql
  now: () => number
  getUserId(req: Request): Promise<string | null>
  secret: string
  broadcast(matchId: string, payload: { action_no: number; status: string }): Promise<void>
  registry?: Registry
}

export type DuelView = {
  match_id: string
  game_id: string
  options: Record<string, string>
  rated: boolean
  visibility: 'public' | 'invite'
  status: Status
  turn_seconds: number
  /** 판돈(한 사람이 맡기는 금액, 지갑 설계 §9). 0이면 없음 */
  stake: number
  players: { id: string; handle: string | null; rating: number }[]
  my_seat: Seat | null
  to_move: Seat | null
  action_no: number
  turn_deadline: string | null
  server_now: number
  view: unknown
  winner: Seat | null
  end_reason: string | null
  final_scores: [number, number] | null
  rating_change?: { before: number; after: number }
  /** 끝난 판돈 대국에서 내 장부 기준 실제 금액: 맡긴 양·받은 지급·받은 환불 (계정 삭제 같은 경우에도 맞게) */
  stake_settled?: { staked: number; payout: number; refund: number }
  /** 참가자가 아닌 관전자의 화면(조작 불가, viewer = null) */
  spectator?: true
}

type Status = 'waiting' | 'active' | 'finished' | 'void'
type EndReason = 'normal' | 'resign' | 'timeout' | 'void'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CODE_RE = /^[a-z0-9]{10}$/
const WAITING_LIMIT = 3
const WAITING_TTL_MS = 10 * 60 * 1000
/** 시간 초과 한 턴에서 timeoutAction을 적용하는 최대 횟수 (설계 §3.2) */
const MAX_AUTO_PER_TURN = 8
/** 행동 payload의 JSON 최대 길이 */
const MAX_PAYLOAD_CHARS = 2048
const DEFAULT_TURN = { choices: [60], default: 60 }

type Out = { status: number; body: Record<string, unknown> }
const out = (status: number, body: Record<string, unknown>): Out => ({ status, body })
const err = (status: number, error: string, extra: Record<string, unknown> = {}): Out =>
  out(status, { error, ...extra })
const bad = (message: string) => err(400, 'invalid_action', { message })

function json({ status, body }: Out): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

type Me = { id: string; admin: boolean }
/** walletEnabled가 false면(지갑 게임이 없음) 새 판돈은 0만 받는다. 생략하면 등록부 판단 */
type Registry = { getDuel(id: string): DuelModule | undefined; walletEnabled?(): boolean }
// deno-lint-ignore no-explicit-any
type Logic = DuelLogic<any, any, any>

type MatchRow = {
  id: string
  game_id: string
  options: Record<string, string>
  logic_version: number
  rated: boolean
  visibility: 'public' | 'invite'
  status: Status
  stake: number
  created_by: string | null
  players: string[] | null
  state: unknown
  action_no: number
  turn_no: number
  turn_seconds: number
  turn_deadline: Date | null
  timeouts: number[]
  moved: boolean[]
  winner: number | null
  end_reason: EndReason | null
  final_scores: number[] | null
  created_at: Date
  started_at: Date | null
  ended_at: Date | null
}

/** 트랜잭션 결과: 응답과, 커밋 뒤 보낼 신호(바뀐 경우) */
type TxResult = { out: Out; signal?: { matchId: string; action_no: number; status: string } }

// ---------------------------------------------------------------- entry
export async function handle(req: Request, deps: DuelDeps): Promise<Response> {
  try {
    return json(await route(req, deps))
  } catch (e) {
    console.error('duel: unexpected error', e)
    return json(err(500, 'internal'))
  }
}

async function route(req: Request, deps: DuelDeps): Promise<Out> {
  if (req.method !== 'POST') return err(405, 'method_not_allowed')
  const uid = await deps.getUserId(req)
  if (!uid || !UUID_RE.test(uid)) return err(401, 'unauthorized')

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return bad('요청 형식이 잘못됐습니다')
  }
  if (!isPlainObject(body)) return bad('요청 형식이 잘못됐습니다')
  const b = body

  const [p] = await deps.sql<{ status: string; is_admin: boolean }[]>`
    select status, is_admin from public.profiles where id = ${uid}`
  if (!p || p.status !== 'approved') return err(403, 'not_approved')
  const me: Me = { id: uid, admin: p.is_admin }
  const reg = deps.registry ?? { getDuel, walletEnabled }

  const matchId = (): string | null =>
    typeof b.match_id === 'string' && UUID_RE.test(b.match_id) ? b.match_id : null

  switch (b.action) {
    case 'create':
      return await create(deps, reg, me, b)
    case 'join': {
      const id = matchId()
      const rawCode = typeof b.code === 'string' ? b.code.trim().toLowerCase() : null
      const code = rawCode !== null && CODE_RE.test(rawCode) ? rawCode : null
      if (!id && !code) return bad('match_id 또는 code가 필요합니다')
      // 화면이 본 판돈. 없으면 0(옛 화면). 숫자가 아니면 어떤 판돈과도 맞지 않는다
      const seen = b.stake === undefined ? 0 : typeof b.stake === 'number' ? b.stake : NaN
      return await run(deps, (tx) => join(tx, deps, reg, me, id ? { id } : { code: code! }, seen))
    }
    case 'cancel':
    case 'view':
    case 'tick':
    case 'resign': {
      const id = matchId()
      if (!id) return bad('match_id가 잘못됐습니다')
      const fn = { cancel, view: viewAction, tick, resign }[b.action as 'cancel' | 'view' | 'tick' | 'resign']
      return await run(deps, (tx) => fn(tx, deps, reg, me, id))
    }
    case 'move': {
      const id = matchId()
      if (!id) return bad('match_id가 잘못됐습니다')
      const ec = b.expected_action_no
      if (typeof ec !== 'number' || !Number.isInteger(ec) || ec < 0) return bad('expected_action_no가 잘못됐습니다')
      const payload = b.payload
      if (!isPlainObject(payload)) return bad('행동 형식이 잘못됐습니다')
      const size = JSON.stringify(payload).length
      if (size > MAX_PAYLOAD_CHARS) return bad('행동이 너무 큽니다')
      return await run(deps, (tx) => move(tx, deps, reg, me, id, ec, payload))
    }
    case 'report': {
      const id = matchId()
      if (!id) return bad('match_id가 잘못됐습니다')
      const payload = b.payload
      if (!isPlainObject(payload)) return bad('보고 형식이 잘못됐습니다')
      if (JSON.stringify(payload).length > MAX_PAYLOAD_CHARS) return bad('보고가 너무 큽니다')
      return await run(deps, (tx) => report(tx, deps, reg, me, id, payload))
    }
    default:
      return bad('알 수 없는 요청입니다')
  }
}

/** 트랜잭션을 돌리고, 커밋된 뒤에 신호를 보낸다. 신호 실패는 로그만 남긴다 */
async function run(deps: DuelDeps, fn: (tx: Tx) => Promise<TxResult>): Promise<Out> {
  let r: TxResult
  try {
    r = await txOn(deps.sql)(fn)
  } catch (e) {
    // _gold_move의 잔액 부족: 트랜잭션은 이미 롤백됐다(대국은 그대로)
    if (isNotEnoughGold(e)) return err(409, 'not_enough_gold')
    // 판 준비 RPC 실패: 같은 트랜잭션이라 판돈 이동도 롤백됐다(대국은 waiting 그대로)
    if (e instanceof PrepareFailed) return err(409, 'prepare_failed')
    throw e
  }
  if (r.signal) {
    const { matchId, ...payload } = r.signal
    try {
      await deps.broadcast(matchId, payload)
    } catch (e) {
      console.error('duel: broadcast failed', matchId, e)
    }
  }
  return r.out
}

class PrepareFailed extends Error {
  constructor() {
    super('prepare_failed')
  }
}

const PREPARE_RE = /^[a-z_]+$/

/**
 * 판 준비 RPC(manifest `duel.prepare`, 설계 tiki-taka-toe §5.3). 함수 이름은 manifest 값을 정규식으로 다시 확인한 뒤에만
 * SQL에 끼우고, 옵션은 파라미터로 넘긴다. 이름이 이상하거나, 오류거나, null이면 PrepareFailed(트랜잭션 롤백).
 */
async function prepareFor(tx: Tx, name: string, options: Record<string, string>): Promise<unknown> {
  if (!PREPARE_RE.test(name)) throw new PrepareFailed()
  let p: unknown
  try {
    const [r] = await tx.unsafe<{ p: unknown }[]>(`select public.${name}($1::jsonb) as p`, [tx.json(options) as never])
    p = r?.p
  } catch (e) {
    console.error('duel: prepare failed', name, e)
    throw new PrepareFailed()
  }
  if (p === null || p === undefined) throw new PrepareFailed()
  return p
}

function isNotEnoughGold(e: unknown): boolean {
  return e instanceof Error && e.message === 'not_enough_gold'
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

// ---------------------------------------------------------------- helpers
async function rngFor(secret: string, matchId: string, actionNo: number): Promise<() => number> {
  return rngFromSeed(await hmacSeed(secret, `duel:${matchId}:${actionNo}`))
}

async function isHidden(tx: Tx | Sql, gameId: string): Promise<boolean> {
  const [h] = await tx<{ hidden: boolean }[]>`
    select exists (select 1 from public.hidden_games where game_id = ${gameId}) as hidden`
  return h.hidden
}

const MATCH_COLS = `id, game_id, options, logic_version, rated, visibility, status, stake, created_by, players, state,
  action_no, turn_no, turn_seconds, turn_deadline, timeouts, moved, winner, end_reason, final_scores,
  created_at, started_at, ended_at`

async function lockById(tx: Tx, id: string): Promise<MatchRow | undefined> {
  const [m] = await tx.unsafe<MatchRow[]>(`select ${MATCH_COLS} from public.duel_matches where id = $1 for update`, [id])
  return m
}

async function lockByCode(tx: Tx, code: string): Promise<MatchRow | undefined> {
  const [m] = await tx.unsafe<MatchRow[]>(
    `select ${MATCH_COLS} from public.duel_matches where invite_code = $1 for update`,
    [code],
  )
  return m
}

async function save(tx: Tx, m: MatchRow): Promise<void> {
  await tx`
    update public.duel_matches
       set logic_version = ${m.logic_version},
           options       = ${tx.json(m.options)},
           status        = ${m.status}::public.duel_status,
           players       = ${m.players ? tx.array(m.players) : null}::uuid[],
           state         = ${m.state == null ? null : tx.json(m.state as never)},
           action_no     = ${m.action_no},
           turn_no       = ${m.turn_no},
           turn_deadline = ${m.turn_deadline},
           timeouts      = ${tx.array(m.timeouts)}::int[],
           moved         = ${tx.array(m.moved)}::boolean[],
           winner        = ${m.winner},
           end_reason    = ${m.end_reason}::public.duel_end_reason,
           final_scores  = ${m.final_scores ? tx.array(m.final_scores) : null}::int[],
           started_at    = ${m.started_at},
           ended_at      = ${m.ended_at}
     where id = ${m.id}`
  // Elo는 랭크 대국이 finished가 되는 이 트랜잭션 안에서 (한 번만 반영됨은 함수가 보장)
  if (m.status === 'finished' && m.rated) await tx`select public._duel_apply_elo(${m.id})`
}

async function recordMove(tx: Tx, m: MatchRow, seat: Seat, action: unknown, auto: boolean, now: number) {
  await tx`
    insert into public.duel_moves (match_id, action_no, seat, action, auto, created_at)
    values (${m.id}, ${m.action_no}, ${seat}, ${tx.json(action as never)}, ${auto}, ${new Date(now)})`
}

/** 종료. 어느 한쪽이라도 첫 행동 전이면 무효(설계 §4.7) */
function finish(m: MatchRow, winner: Seat | null, reason: EndReason, now: number, scores?: [number, number]) {
  m.status = 'finished'
  m.end_reason = reason
  m.winner = winner
  m.final_scores = scores ?? null
  m.turn_deadline = null
  m.ended_at = new Date(now)
  if (m.moved.includes(false)) voidMatch(m, now)
}

function voidMatch(m: MatchRow, now: number) {
  m.status = 'void'
  m.end_reason = 'void'
  m.winner = null
  m.turn_deadline = null
  m.ended_at = new Date(now)
}

const signalOf = (m: MatchRow) => ({ matchId: m.id, action_no: m.action_no, status: m.status })

function seatOf(m: MatchRow, uid: string): Seat | null {
  const i = m.players?.indexOf(uid) ?? -1
  return i === 0 || i === 1 ? i : null
}

function isMember(m: MatchRow, uid: string): boolean {
  return seatOf(m, uid) !== null || (m.created_by !== null && m.created_by === uid)
}

function expireIfStale(m: MatchRow, now: number): boolean {
  if (m.status === 'waiting' && now - m.created_at.getTime() >= WAITING_TTL_MS) {
    voidMatch(m, now)
    return true
  }
  return false
}

function safe<T>(label: string, fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch (e) {
    console.error(`duel: logic.${label} threw`, e)
    return fallback
  }
}

async function buildView(tx: Tx, m: MatchRow, me: Me, logic: Logic | undefined, now: number): Promise<DuelView> {
  const players = await tx<{ id: string; handle: string | null; rating: number }[]>`
    select u.uid as id, p.handle::text as handle, coalesce(r.rating, 1000)::int as rating
      from unnest(coalesce(${m.players ? tx.array(m.players) : null}::uuid[],
                           array_remove(array[${m.created_by}::uuid], null))) with ordinality as u(uid, ord)
      left join public.profiles p on p.id = u.uid
      left join public.duel_ratings r on r.user_id = u.uid and r.game_id = ${m.game_id}
     order by u.ord`
  const mySeat = seatOf(m, me.id)
  // 다른 버전의 상태는 지금 로직에 넘기지 않는다
  const usable = logic && m.state != null && m.logic_version === logic.version ? logic : null
  const live = m.status === 'active'
  const v: DuelView = {
    match_id: m.id,
    game_id: m.game_id,
    options: m.options,
    rated: m.rated,
    visibility: m.visibility,
    status: m.status,
    turn_seconds: m.turn_seconds,
    stake: Number(m.stake),
    players: players.map((p) => ({ id: p.id, handle: p.handle, rating: Number(p.rating) })),
    my_seat: mySeat,
    to_move: live && usable ? safe('toMove', () => usable.toMove(m.state), null) : null,
    action_no: m.action_no,
    turn_deadline: m.turn_deadline ? m.turn_deadline.toISOString() : null,
    server_now: now,
    // 진행 중에는 내 좌석의 화면, 종료 후·관전은 viewer = null (설계 §3.2).
    // 셋째 인자 ended: 대국이 끝났다(기권·시간 초과 패·무효도). 로직 결과가 진행 중이어도 끝난 화면을 그리게 한다
    view: usable ? safe('view', () => usable.view(m.state, live ? mySeat : null, !live), null) : null,
    winner: m.winner === 0 || m.winner === 1 ? m.winner : null,
    end_reason: m.end_reason,
    final_scores: m.final_scores && m.final_scores.length === 2 ? [m.final_scores[0], m.final_scores[1]] : null,
  }
  if (!isMember(m, me.id)) {
    v.spectator = true
    return v
  }
  const [rc] = await tx<{ before: number; after: number }[]>`
    select before, after from public.duel_rating_changes where match_id = ${m.id} and user_id = ${me.id}`
  if (rc) v.rating_change = { before: rc.before, after: rc.after }
  // 지급·환불은 트리거가 같은 트랜잭션에서 이미 했다. 화면은 계산하지 않고 내 장부 줄을 그대로 보여 준다
  if ((m.status === 'finished' || m.status === 'void') && Number(m.stake) > 0) {
    const [g] = await tx<{ staked: string; payout: string; refund: string }[]>`
      select coalesce(sum(-delta) filter (where reason = 'duel_stake'), 0)  as staked,
             coalesce(sum(delta)  filter (where reason = 'duel_payout'), 0) as payout,
             coalesce(sum(delta)  filter (where reason = 'duel_refund'), 0) as refund
        from public.gold_ledger
       where user_id = ${me.id} and ref = ${m.id}
         and reason in ('duel_stake', 'duel_payout', 'duel_refund')`
    v.stake_settled = { staked: Number(g.staked), payout: Number(g.payout), refund: Number(g.refund) }
  }
  return v
}

/** 대국 행을 잠그고 공통 검사(없음·참가자 아님·게임 없음)를 한다 */
async function loadMember(
  tx: Tx,
  reg: Registry,
  me: Me,
  id: string,
): Promise<{ m: MatchRow; game: DuelModule | undefined } | { fail: Out }> {
  const m = await lockById(tx, id)
  if (!m) return { fail: err(404, 'not_found') }
  if (!isMember(m, me.id)) return { fail: err(403, 'not_player') }
  return { m, game: reg.getDuel(m.game_id) }
}

/** 진행 중 대국의 로직 버전이 다르면 무효 처리하고 409 version_changed (설계 §4.7, §10) */
async function voidIfVersionChanged(tx: Tx, m: MatchRow, me: Me, logic: Logic, now: number): Promise<TxResult | null> {
  if (m.status !== 'active' || m.logic_version === logic.version) return null
  voidMatch(m, now)
  await save(tx, m)
  return { out: err(409, 'version_changed', { view: await buildView(tx, m, me, logic, now) }), signal: signalOf(m) }
}

/** 끝난/대기 대국에 진행 행동을 보낸 경우의 409 */
async function notActive(tx: Tx, m: MatchRow, me: Me, logic: Logic | undefined, now: number): Promise<TxResult> {
  const code = m.status === 'waiting' ? 'not_waiting' : 'finished'
  return { out: err(409, code, { view: await buildView(tx, m, me, logic, now) }) }
}

// ---------------------------------------------------------------- timeouts
type TurnOutcome =
  | { kind: 'ok'; seat: Seat; state: unknown; moves: unknown[]; over: false | { winner: Seat | null; scores?: [number, number] } }
  | { kind: 'broken'; reason: string }

/**
 * 마감이 지난 한 턴의 기본 수를 순수하게 계산한다(DB 쓰기 없음). 로직이 던지거나, 기본 수가 거절되거나,
 * 8번 안에 턴을 넘기지 못하면 broken.
 */
async function timeoutTurn(deps: DuelDeps, m: MatchRow, logic: Logic, now: number): Promise<TurnOutcome> {
  try {
    const seat = logic.toMove(m.state) as Seat
    if (seat !== 0 && seat !== 1) return { kind: 'broken', reason: `toMove returned ${String(seat)}` }
    const startTurn = logic.turnNo(m.state)
    let state = m.state
    const moves: unknown[] = []
    for (let i = 0; i < MAX_AUTO_PER_TURN; i++) {
      const action = logic.timeoutAction(state)
      const r = logic.apply(state, seat, action, await rngFor(deps.secret, m.id, m.action_no + i), now)
      if ('error' in r) return { kind: 'broken', reason: `timeout action rejected: ${r.error}` }
      moves.push(action)
      state = r.state
      const res = logic.result(state)
      if (res.over) return { kind: 'ok', seat, state, moves, over: { winner: res.winner, scores: res.scores } }
      if (logic.turnNo(state) !== startTurn) return { kind: 'ok', seat, state, moves, over: false }
    }
    return { kind: 'broken', reason: `turn did not advance within ${MAX_AUTO_PER_TURN} actions` }
  } catch (e) {
    return { kind: 'broken', reason: `logic threw: ${e instanceof Error ? e.stack ?? e.message : String(e)}` }
  }
}

/**
 * 마감이 지난 턴을 모두 처리한다(설계 §4.4). 턴마다 timeoutAction을 turnNo가 바뀌거나 게임이 끝날 때까지
 * 하나씩 적용(최대 8번, 행동마다 그 순번의 난수)하고, 그 좌석의 연속 초과를 1 올린다. 2회면 상대 승.
 * 새 마감 = 이전 마감 + turn_seconds. 기본 수 처리가 고장 나면(로직 오류) 선수 잘못이 아니므로 무효.
 */
async function runTimeouts(tx: Tx, deps: DuelDeps, m: MatchRow, logic: Logic, now: number): Promise<void> {
  while (m.status === 'active' && m.turn_deadline && m.turn_deadline.getTime() <= now) {
    const t = await timeoutTurn(deps, m, logic, now)
    if (t.kind === 'broken') {
      console.error('duel: timeout processing broken, voiding match', m.id, t.reason)
      voidMatch(m, now)
      return
    }
    let turnNo: number
    try {
      turnNo = logic.turnNo(t.state)
    } catch (e) {
      console.error('duel: timeout processing broken, voiding match', m.id, e)
      voidMatch(m, now)
      return
    }
    for (const action of t.moves) {
      await recordMove(tx, m, t.seat, action, true, now)
      m.action_no += 1
    }
    m.state = t.state
    m.turn_no = turnNo
    m.timeouts = [...m.timeouts]
    m.timeouts[t.seat] += 1
    // 연속 두 번째 시간 초과는 마지막 턴이어도 기권패로 끝낸다 (설계 §4.4 순서: 시간 초과 누적 판정이 정상 종료보다 먼저)
    if (m.timeouts[t.seat] >= 2) {
      finish(m, t.seat === 0 ? 1 : 0, 'timeout', now)
    } else if (t.over) {
      finish(m, t.over.winner, 'normal', now, t.over.scores)
    } else {
      m.turn_deadline = new Date(m.turn_deadline.getTime() + turnMs(m, logic, m.state))
    }
  }
}

/** 지금 차례의 시간(ms). 로직의 `turnSecondsFor`가 있으면 좌석별 시간(1초~base×3), 없으면 대국 차례 시간 */
function turnMs(m: MatchRow, logic: Logic, state: unknown): number {
  const base = m.turn_seconds
  if (!logic.turnSecondsFor) return base * 1000
  try {
    const seat = logic.toMove(state) as Seat
    const s = Math.round(logic.turnSecondsFor(state, seat, base))
    if (!Number.isFinite(s)) return base * 1000
    return Math.min(base * 3, Math.max(1, s)) * 1000
  } catch (e) {
    console.error('duel: turnSecondsFor threw', m.id, e)
    return base * 1000
  }
}

/** 실시간 대전인가(manifest `duel.realtime`, 레이싱 설계 §7) */
const isRealtime = (game: DuelModule) => !!game.manifest.duel?.realtime

/** 로직의 판정을 대국에 반영한다. void면 무효, 끝이면 종료 */
function applyResult(m: MatchRow, logic: Logic, reason: EndReason, now: number): boolean {
  const res = logic.result(m.state)
  if (!res.over) return false
  if (res.void) voidMatch(m, now)
  else finish(m, res.winner, reason, now, res.scores)
  return true
}

/**
 * 실시간 대전의 마감(대국 마감 = 출발 지연 + 경주 + 보고 유예). 아직 보고하지 않은 좌석(moved = false)마다
 * `reportTimeout`(미완주)을 대신 보고한다. 대신 보고한 좌석도 moved로 표시해 finish의 "첫 행동 전 무효"에
 * 걸리지 않게 한다 — 출발 뒤 끊김·이탈은 미완주 패다(사용자 결정, 설계 §7). 로직이 판정을 못 내면 무효.
 */
async function runRealtimeDeadline(tx: Tx, m: MatchRow, logic: Logic, now: number): Promise<void> {
  if (m.status !== 'active' || !m.turn_deadline || m.turn_deadline.getTime() > now) return
  try {
    for (const seat of [0, 1] as Seat[]) {
      if (m.moved[seat]) continue
      const payload = logic.reportTimeout!(m.state)
      const r = logic.report!(m.state, seat, payload)
      if ('error' in r) throw new Error(`timeout report rejected: ${r.error}`)
      await recordMove(tx, m, seat, payload, true, now)
      m.state = r.state
      m.action_no += 1
      m.moved = [...m.moved]
      m.moved[seat] = true
    }
    m.turn_no = logic.turnNo(m.state)
    if (!applyResult(m, logic, 'timeout', now)) throw new Error('result not over after both reports')
  } catch (e) {
    console.error('duel: realtime deadline broken, voiding match', m.id, e)
    voidMatch(m, now)
  }
}

/** 마감 처리: 실시간이면 보고 마감, 아니면 턴 시간 초과 */
async function runDeadline(tx: Tx, deps: DuelDeps, m: MatchRow, game: DuelModule, now: number): Promise<void> {
  if (isRealtime(game)) await runRealtimeDeadline(tx, m, game.logic, now)
  else await runTimeouts(tx, deps, m, game.logic, now)
}

// ---------------------------------------------------------------- create
function parseOptions(manifest: Manifest, raw: unknown): Record<string, string> | null {
  const defaults = Object.fromEntries(manifest.options.map((o) => [o.key, o.default]))
  if (raw === undefined || raw === null) return defaults
  if (!isPlainObject(raw)) return null
  for (const [k, v] of Object.entries(raw)) {
    const opt = manifest.options.find((o) => o.key === k)
    if (!opt || typeof v !== 'string' || !opt.choices.some((c) => c.value === v)) return null
  }
  return { ...defaults, ...(raw as Record<string, string>) }
}

async function create(deps: DuelDeps, reg: Registry, me: Me, b: Record<string, unknown>): Promise<Out> {
  if (typeof b.game_id !== 'string') return bad('game_id가 필요합니다')
  const game = reg.getDuel(b.game_id)
  if (!game) return err(404, 'unknown_game')
  const options = parseOptions(game.manifest, b.options)
  if (!options) return bad('설정이 잘못됐습니다')
  if (typeof b.rated !== 'boolean') return bad('rated가 잘못됐습니다')
  if (b.visibility !== 'public' && b.visibility !== 'invite') return bad('visibility가 잘못됐습니다')
  const turn = game.manifest.duel?.turnSeconds ?? DEFAULT_TURN
  const ts = b.turn_seconds === undefined ? turn.default : b.turn_seconds
  if (typeof ts !== 'number' || !turn.choices.includes(ts)) return bad('턴 시간이 잘못됐습니다')
  const stake = b.stake === undefined ? 0 : b.stake
  if (typeof stake !== 'number' || !Number.isInteger(stake) || stake < 0 || stake > STAKE_MAX) {
    return err(400, 'invalid_stake')
  }
  // 지갑 게임이 없으면(골드를 볼 곳이 없으면) 새 판돈은 0만 (Ruling)
  if (stake > 0 && !(reg.walletEnabled?.() ?? walletEnabled())) return err(400, 'invalid_stake')
  const rated = b.rated
  const visibility = b.visibility
  const now = deps.now()

  try {
    return await createTx(deps, game, me, { options, rated, visibility, ts, stake, now })
  } catch (e) {
    if (isNotEnoughGold(e)) return err(409, 'not_enough_gold')
    // 판 준비 RPC 실패: 같은 트랜잭션이라 판돈 이동도 롤백됐다(대국은 waiting 그대로)
    if (e instanceof PrepareFailed) return err(409, 'prepare_failed')
    throw e
  }
}

type CreateArgs = {
  options: Record<string, string>
  rated: boolean
  visibility: 'public' | 'invite'
  ts: number
  stake: number
  now: number
}

async function createTx(deps: DuelDeps, game: DuelModule, me: Me, a: CreateArgs): Promise<Out> {
  const { options, rated, visibility, ts, stake, now } = a
  return await txOn(deps.sql)(async (tx) => {
    const hidden = await isHidden(tx, game.manifest.id)
    if (hidden && !me.admin) return err(404, 'unknown_game')
    if (hidden && stake > 0) return err(400, 'invalid_stake')
    // 대기 대국 수 검사를 직렬화한다(같은 사람의 동시 생성).
    // for no key update: 서로는 막지만 장부 insert의 FK 검사(profiles KEY SHARE)는 막지 않는다. for update면
    // 내 지갑을 잡은 다른 트랜잭션(낚시 판매·정산·다른 대국 지급·만료 환불)이 내 장부를 쓰려다 이 잠금을 기다리고,
    // 이쪽은 그 지갑·대국 행을 기다려 교착이 난다(지갑 4단계 리뷰 I1).
    await tx`select 1 from public.profiles where id = ${me.id} for no key update`
    await tx`
      update public.duel_matches
         set status = 'void', end_reason = 'void', ended_at = ${new Date(now)}
       where created_by = ${me.id} and status = 'waiting' and created_at <= ${new Date(now - WAITING_TTL_MS)}`
    const [{ n }] = await tx<{ n: number }[]>`
      select count(*)::int as n from public.duel_matches where created_by = ${me.id} and status = 'waiting'`
    if (n >= WAITING_LIMIT) return err(409, 'too_many_waiting')
    // Ruling T4-a: 공개 대국에도 초대 코드를 만든다(링크 공유용)
    const [m] = await tx<{ id: string; invite_code: string }[]>`
      insert into public.duel_matches
        (game_id, options, logic_version, rated, visibility, invite_code, created_by, turn_seconds, created_at, stake)
      values (${game.manifest.id}, ${tx.json(options)}, ${game.logic.version}, ${rated},
              ${visibility}::public.duel_visibility, public._new_invite_code(), ${me.id}, ${ts}, ${new Date(now)},
              ${stake})
      returning id, invite_code`
    // 판돈 맡기기: 대국 행 다음에 지갑(잠금 순서). 모자라면 not_enough_gold로 대국 insert까지 되돌린다
    if (stake > 0) await tx`select public._gold_move(${me.id}, ${-stake}, 'duel_stake', ${m.id}, ${game.manifest.id})`
    return out(200, { match_id: m.id, invite_code: m.invite_code, stake })
  })
}

// ---------------------------------------------------------------- join
async function join(
  tx: Tx,
  deps: DuelDeps,
  reg: Registry,
  me: Me,
  key: { id: string } | { code: string },
  seenStake: number,
): Promise<TxResult> {
  const now = deps.now()
  const m = 'id' in key ? await lockById(tx, key.id) : await lockByCode(tx, key.code)
  if (!m) return { out: err(404, 'not_found') }
  if ((await isHidden(tx, m.game_id)) && !me.admin) return { out: err(404, 'unknown_game') }
  const game = reg.getDuel(m.game_id)
  // 이미 참가자면 그 대국 화면 (멱등)
  if (seatOf(m, me.id) !== null) return { out: out(200, await buildView(tx, m, me, game?.logic, now)) }
  if (m.status === 'active' || m.status === 'finished') return { out: err(409, 'full') }
  if (m.status === 'void') return { out: err(409, 'not_waiting') }
  // 만든 사람이 자기 링크를 연 경우: 그 대국으로 보내도록 id를 싣는다(본인이므로 새는 정보 없음)
  if (m.created_by === me.id) return { out: err(409, 'own_match', { match_id: m.id }) }
  if (!game) return { out: err(404, 'unknown_game') }
  // 10분 지난 대기 대국, 만든 사람이 지워진 대국, 지금 manifest에 맞지 않는 설정은 시작할 수 없다
  const expired = expireIfStale(m, now)
  const options = parseOptions(game.manifest, m.options)
  if (expired || m.created_by === null || !options) {
    if (!expired) voidMatch(m, now)
    await save(tx, m)
    return { out: err(409, 'not_waiting') }
  }
  m.options = options
  // 판돈은 만든 뒤 바뀌지 않지만, 옛 화면·잘못된 요청이 다른 금액으로 들어오지 못하게 화면이 본 값과 맞춘다
  const stake = Number(m.stake)
  if (seenStake !== stake) return { out: err(409, 'stake_mismatch', { stake }) }
  // 대국 행을 잡은 뒤 참가자 지갑(잠금 순서). 모자라면 not_enough_gold → run()이 409, 대국은 waiting 그대로
  if (stake > 0) await tx`select public._gold_move(${me.id}, ${-stake}, 'duel_stake', ${m.id}, ${m.game_id})`

  // 선공: action_no = -1 시드의 첫 값 < 0.5면 참가자. 같은 난수열의 나머지로 init
  const rng = await rngFor(deps.secret, m.id, -1)
  const joinerFirst = rng() < 0.5
  const logic = game.logic
  m.players = joinerFirst ? [me.id, m.created_by] : [m.created_by, me.id]
  // 판 준비 RPC가 있으면 같은 트랜잭션에서 불러 init에 넘긴다. 실패하면 PrepareFailed → run()이 409(판돈도 롤백)
  const prepare = game.manifest.duel?.prepare
  const prepared = prepare ? await prepareFor(tx, prepare, m.options) : undefined
  const initOptions = pinShopOptions(game.manifest, m.options)
  if (prepare) {
    // RPC 결과 모양이 틀려 init이 던지면 판 준비 실패와 같다(트랜잭션 롤백 → 409 prepare_failed)
    try {
      m.state = logic.init(rng, initOptions, prepared)
    } catch (e) {
      console.error('duel: init rejected prepared', m.game_id, e)
      throw new PrepareFailed()
    }
  } else {
    m.state = logic.init(rng, initOptions, prepared)
  }
  // 상태는 지금 로직으로 만든다
  m.logic_version = logic.version
  m.status = 'active'
  m.action_no = 0
  m.turn_no = logic.turnNo(m.state)
  m.turn_deadline = new Date(now + (isRealtime(game) ? m.turn_seconds * 1000 : turnMs(m, logic, m.state)))
  m.started_at = new Date(now)
  await save(tx, m)
  return { out: out(200, await buildView(tx, m, me, logic, now)), signal: signalOf(m) }
}

// ---------------------------------------------------------------- cancel / view
async function cancel(tx: Tx, deps: DuelDeps, reg: Registry, me: Me, id: string): Promise<TxResult> {
  const now = deps.now()
  const m = await lockById(tx, id)
  if (!m) return { out: err(404, 'not_found') }
  if (m.created_by !== me.id) return { out: err(403, 'not_player') }
  const logic = reg.getDuel(m.game_id)?.logic
  if (m.status !== 'waiting') return { out: err(409, 'not_waiting', { view: await buildView(tx, m, me, logic, now) }) }
  voidMatch(m, now)
  await save(tx, m)
  return { out: out(200, await buildView(tx, m, me, logic, now)), signal: signalOf(m) }
}

async function viewAction(tx: Tx, deps: DuelDeps, reg: Registry, me: Me, id: string): Promise<TxResult> {
  const now = deps.now()
  // 참가자가 아니면 관전: 잠그지 않고 읽기만 한다(관전자가 많아도 두는 사람의 행 잠금과 겨루지 않는다)
  const [peek] = await tx.unsafe<MatchRow[]>(`select ${MATCH_COLS} from public.duel_matches where id = $1`, [id])
  if (peek && !isMember(peek, me.id)) return { out: await spectate(tx, reg, me, peek, now) }
  const r = await loadMember(tx, reg, me, id)
  if ('fail' in r) return { out: r.fail }
  const { m, game } = r
  if (expireIfStale(m, now)) {
    await save(tx, m)
    return { out: out(200, await buildView(tx, m, me, game?.logic, now)), signal: signalOf(m) }
  }
  if (game) {
    const changed = await voidIfVersionChanged(tx, m, me, game.logic, now)
    if (changed) return changed
  }
  return { out: out(200, await buildView(tx, m, me, game?.logic, now)) }
}

/**
 * 관전(2026-12-13): 시작한 대국은 id를 아는 승인 사용자 누구나 본다(공개·초대 모두, 숨김 게임은 관리자만).
 * 대기 대국은 참가 화면(join)으로 들어가므로 not_player. 관전자는 viewer = null 화면만 받고 아무것도 바꾸지 않는다
 * (만료·버전 무효 정리는 참가자 요청이 한다). 조작 행동은 모두 loadMember·seatOf에서 403이다.
 */
async function spectate(tx: Tx, reg: Registry, me: Me, m: MatchRow, now: number): Promise<Out> {
  if (m.status === 'waiting') return err(403, 'not_player')
  if (!me.admin && (await isHidden(tx, m.game_id))) return err(404, 'not_found')
  return out(200, await buildView(tx, m, me, reg.getDuel(m.game_id)?.logic, now))
}

// ---------------------------------------------------------------- move
async function move(
  tx: Tx,
  deps: DuelDeps,
  reg: Registry,
  me: Me,
  id: string,
  expected: number,
  payload: Record<string, unknown>,
): Promise<TxResult> {
  const now = deps.now()
  const r = await loadMember(tx, reg, me, id)
  if ('fail' in r) return { out: r.fail }
  const { m, game } = r
  if (m.status !== 'active') return await notActive(tx, m, me, game?.logic, now)
  if (!game) return { out: err(404, 'unknown_game') }
  const logic = game.logic
  const vc = await voidIfVersionChanged(tx, m, me, logic, now)
  if (vc) return vc
  // 실시간 대전은 move 경로를 쓰지 않는다(결과는 report로)
  if (isRealtime(game)) return { out: err(409, 'realtime_only', { view: await buildView(tx, m, me, logic, now) }) }

  // 마감이 지났으면 시간 초과를 먼저 처리하고, 이 행동은 늦은 것으로 거절한다
  if (m.turn_deadline && m.turn_deadline.getTime() <= now) {
    await runTimeouts(tx, deps, m, logic, now)
    await save(tx, m)
    const code = m.status === 'active' ? 'stale' : 'finished'
    return { out: err(409, code, { view: await buildView(tx, m, me, logic, now) }), signal: signalOf(m) }
  }
  const seat = seatOf(m, me.id)
  if (seat === null || safe('toMove', () => logic.toMove(m.state), null) !== seat) {
    return { out: err(409, 'not_your_turn', { view: await buildView(tx, m, me, logic, now) }) }
  }
  if (expected !== m.action_no) {
    return { out: err(409, 'stale', { view: await buildView(tx, m, me, logic, now) }) }
  }

  let res: { state: unknown } | { error: string }
  try {
    res = logic.apply(m.state, seat, payload, await rngFor(deps.secret, m.id, m.action_no), now)
  } catch (e) {
    console.error('duel: logic.apply threw', m.id, e)
    return { out: bad('잘못된 행동입니다') }
  }
  if ('error' in res) return { out: err(400, 'invalid_action', { message: res.error }) }

  await recordMove(tx, m, seat, payload, false, now)
  const prevTurn = m.turn_no
  m.state = res.state
  m.action_no += 1
  m.moved = [...m.moved]
  m.moved[seat] = true
  m.turn_no = logic.turnNo(m.state)
  // 턴이 넘어갔을 때만 마감을 새로 잡고 연속 초과를 지운다 (한 턴 안의 여러 행동은 같은 마감)
  if (m.turn_no !== prevTurn) {
    m.timeouts = [...m.timeouts]
    m.timeouts[seat] = 0
    m.turn_deadline = new Date(now + turnMs(m, logic, m.state))
  }
  const result = logic.result(m.state)
  if (result.over) finish(m, result.winner, 'normal', now, result.scores)
  await save(tx, m)
  return { out: out(200, await buildView(tx, m, me, logic, now)), signal: signalOf(m) }
}

// ---------------------------------------------------------------- tick / resign
async function tick(tx: Tx, deps: DuelDeps, reg: Registry, me: Me, id: string): Promise<TxResult> {
  const now = deps.now()
  const r = await loadMember(tx, reg, me, id)
  if ('fail' in r) return { out: r.fail }
  const { m, game } = r
  if (m.status !== 'active') return await notActive(tx, m, me, game?.logic, now)
  if (!game) return { out: err(404, 'unknown_game') }
  const vc = await voidIfVersionChanged(tx, m, me, game.logic, now)
  if (vc) return vc
  if (!m.turn_deadline || now < m.turn_deadline.getTime()) {
    return { out: err(409, 'not_due', { view: await buildView(tx, m, me, game.logic, now) }) }
  }
  await runDeadline(tx, deps, m, game, now)
  await save(tx, m)
  return { out: out(200, await buildView(tx, m, me, game.logic, now)), signal: signalOf(m) }
}

// ---------------------------------------------------------------- report (실시간 대전)
async function report(
  tx: Tx,
  deps: DuelDeps,
  reg: Registry,
  me: Me,
  id: string,
  payload: Record<string, unknown>,
): Promise<TxResult> {
  const now = deps.now()
  const r = await loadMember(tx, reg, me, id)
  if ('fail' in r) return { out: r.fail }
  const { m, game } = r
  if (m.status !== 'active') return await notActive(tx, m, me, game?.logic, now)
  if (!game) return { out: err(404, 'unknown_game') }
  const logic = game.logic
  const vc = await voidIfVersionChanged(tx, m, me, logic, now)
  if (vc) return vc
  if (!isRealtime(game) || !logic.report || !logic.reportTimeout) {
    return { out: err(409, 'not_realtime', { view: await buildView(tx, m, me, logic, now) }) }
  }
  // 마감이 지났으면 마감을 먼저 처리하고 이 보고는 늦은 것으로 거절한다
  if (m.turn_deadline && m.turn_deadline.getTime() <= now) {
    await runRealtimeDeadline(tx, m, logic, now)
    await save(tx, m)
    const code = m.status === 'active' ? 'stale' : 'finished'
    return { out: err(409, code, { view: await buildView(tx, m, me, logic, now) }), signal: signalOf(m) }
  }
  const seat = seatOf(m, me.id)
  if (seat === null) return { out: err(403, 'not_player') }

  let res: { state: unknown } | { error: string }
  try {
    res = logic.report(m.state, seat, payload)
  } catch (e) {
    console.error('duel: logic.report threw', m.id, e)
    return { out: bad('잘못된 보고입니다') }
  }
  if ('error' in res) return { out: err(409, res.error, { view: await buildView(tx, m, me, logic, now) }) }

  await recordMove(tx, m, seat, payload, false, now)
  m.state = res.state
  m.action_no += 1
  m.moved = [...m.moved]
  m.moved[seat] = true
  m.turn_no = logic.turnNo(m.state)
  applyResult(m, logic, 'normal', now)
  await save(tx, m)
  return { out: out(200, await buildView(tx, m, me, logic, now)), signal: signalOf(m) }
}

async function resign(tx: Tx, deps: DuelDeps, reg: Registry, me: Me, id: string): Promise<TxResult> {
  const now = deps.now()
  const r = await loadMember(tx, reg, me, id)
  if ('fail' in r) return { out: r.fail }
  const { m, game } = r
  if (m.status !== 'active') return await notActive(tx, m, me, game?.logic, now)
  const seat = seatOf(m, me.id)
  if (seat === null) return { out: err(403, 'not_player') }
  if (game) {
    const vc = await voidIfVersionChanged(tx, m, me, game.logic, now)
    if (vc) return vc
  }
  // 실시간 대전은 출발 뒤 기권하면 패다(보고 전이라 moved가 비어 있어도 무효로 빠지지 않게, 설계 §7). 출발 전 기권은 무효
  const delay = game?.manifest.duel?.realtime?.startDelaySec
  if (delay !== undefined && m.started_at && now >= m.started_at.getTime() + delay * 1000) m.moved = [true, true]
  finish(m, seat === 0 ? 1 : 0, 'resign', now)
  await save(tx, m)
  return { out: out(200, await buildView(tx, m, me, game?.logic, now)), signal: signalOf(m) }
}
