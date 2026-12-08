// 멀티 방(2~6명) 핸들러 (멀티 설계 docs/superpowers/specs/2026-11-29-racer-multiplayer-design.md §2.2).
// 시각은 모두 deps.now()(서버 시계). 모든 변경은 방 행을 `for update`로 잠근 트랜잭션 안에서 하고(잠금 순서: 방 → 판 → 지갑),
// 커밋 뒤에 "바뀜" 신호만 보낸다. 판 상태(state)는 응답에 넣지 않고 logic.view 결과만 보낸다.
// 흐름(차 고르기 설계 2026-12-08): 대기실 → 방장 start → 고르기(select: 각자 pick·ready) → 모두 준비하면 판(racing) → 대기실.
// 판돈: 판을 열 때 출발하는 사람마다 _gold_move(−stake, 'multi_stake'), 지급·환불은 DB 트리거 _multi_settle_stakes.
import type { Sql, Tx } from '../_shared/db.ts'
import { txOn } from '../_shared/db.ts'
import { getMulti, walletEnabled } from '../../../src/games/index.ts'
import { pinShopOptions } from '../../../src/games/options.ts'
import { STAKE_MAX } from '../../../src/games/economy.ts'
import type { Manifest, MultiLogic, MultiModule } from '../../../src/games/types.ts'
import { hmacSeed, rngFromSeed } from '../../../src/shared/rng.ts'

export type MultiDeps = {
  sql: Sql
  now: () => number
  getUserId(req: Request): Promise<string | null>
  secret: string
  broadcast(roomId: string, payload: { round_no: number; status: string }): Promise<void>
  registry?: Registry
}

type Registry = { getMulti(id: string): MultiModule | undefined; walletEnabled?(): boolean }
// deno-lint-ignore no-explicit-any
type Logic = MultiLogic<any, any>
type Me = { id: string; admin: boolean }
type RoomStatus = 'lobby' | 'select' | 'racing' | 'closed'

type RoomRow = {
  id: string
  game_id: string
  code: string
  host: string | null
  visibility: 'public' | 'invite'
  options: Record<string, string>
  stake: number
  status: RoomStatus
  round_no: number
  pick_deadline: Date | null
}
/** selecting: 이번 고르기 단계에 든 사람(시작할 때 방에 있던 사람). ready: 고르기 단계에서 준비함. pick: 고른 값 */
type MemberRow = { user_id: string; handle: string | null; seat_order: number; ready: boolean; selecting: boolean; pick: string | null }
/** state: { logic: 로직 상태, reported: 보고한 좌석 } */
type RoundRow = {
  id: string
  round_no: number
  game_id: string
  logic_version: number
  options: Record<string, string>
  stake: number
  players: string[]
  start_at: Date
  deadline: Date
  status: 'active' | 'finished' | 'void'
  state: { logic: unknown; reported: number[] }
  ticks: (number | null)[] | null
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CODE_RE = /^[A-Z0-9]{10}$/
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const MAX_PAYLOAD_CHARS = 2048

type Out = { status: number; body: Record<string, unknown> }
const out = (status: number, body: Record<string, unknown>): Out => ({ status, body })
const err = (status: number, error: string, extra: Record<string, unknown> = {}): Out => out(status, { error, ...extra })
const bad = (message: string) => err(400, 'invalid_action', { message })
type TxResult = { out: Out; signal?: { roomId: string; round_no: number; status: string } }

function json({ status, body }: Out): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })
}
const isPlainObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)

// ---------------------------------------------------------------- entry
export async function handle(req: Request, deps: MultiDeps): Promise<Response> {
  try {
    return json(await route(req, deps))
  } catch (e) {
    console.error('multi: unexpected error', e)
    return json(err(500, 'internal'))
  }
}

async function route(req: Request, deps: MultiDeps): Promise<Out> {
  if (req.method !== 'POST') return err(405, 'method_not_allowed')
  const uid = await deps.getUserId(req)
  if (!uid || !UUID_RE.test(uid)) return err(401, 'unauthorized')
  let b: unknown
  try {
    b = await req.json()
  } catch {
    return bad('요청 형식이 잘못됐습니다')
  }
  if (!isPlainObject(b)) return bad('요청 형식이 잘못됐습니다')
  const [p] = await deps.sql<{ status: string; is_admin: boolean }[]>`
    select status, is_admin from public.profiles where id = ${uid}`
  if (!p || p.status !== 'approved') return err(403, 'not_approved')
  const me: Me = { id: uid, admin: p.is_admin }
  const reg: Registry = deps.registry ?? { getMulti, walletEnabled }
  const roomId = typeof b.room_id === 'string' && UUID_RE.test(b.room_id) ? b.room_id : null

  if (b.action === 'list' || b.action === 'join' || b.action === 'view') await sweepIdle(deps)
  switch (b.action) {
    case 'list':
      return await list(deps, reg, me)
    case 'create':
      return await create(deps, reg, me, b)
    case 'join': {
      const code = typeof b.code === 'string' ? b.code.trim().toUpperCase() : null
      if (!roomId && !(code && CODE_RE.test(code))) return bad('room_id 또는 code가 필요합니다')
      return await run(deps, (tx) => join(tx, deps, reg, me, roomId ? { id: roomId } : { code: code! }))
    }
    case 'view':
    case 'leave':
    case 'start': {
      if (!roomId) return bad('room_id가 잘못됐습니다')
      const fn = { view, leave, start }[b.action as 'view' | 'leave' | 'start']
      return await run(deps, (tx) => fn(tx, deps, reg, me, roomId))
    }
    case 'settings': {
      if (!roomId) return bad('room_id가 잘못됐습니다')
      return await run(deps, (tx) => settings(tx, deps, reg, me, roomId, b))
    }
    case 'pick': {
      if (!roomId) return bad('room_id가 잘못됐습니다')
      if (typeof b.pick !== 'string') return bad('pick이 잘못됐습니다')
      return await run(deps, (tx) => pick(tx, deps, reg, me, roomId, b.pick as string))
    }
    case 'ready': {
      if (!roomId) return bad('room_id가 잘못됐습니다')
      if (typeof b.ready !== 'boolean') return bad('ready가 잘못됐습니다')
      const seen = typeof b.stake === 'number' ? b.stake : NaN
      return await run(deps, (tx) => ready(tx, deps, reg, me, roomId, b.ready as boolean, seen))
    }
    case 'report': {
      if (!roomId) return bad('room_id가 잘못됐습니다')
      const roundId = typeof b.round_id === 'string' && UUID_RE.test(b.round_id) ? b.round_id : null
      if (!roundId) return bad('round_id가 잘못됐습니다')
      if (!isPlainObject(b.payload) || JSON.stringify(b.payload).length > MAX_PAYLOAD_CHARS) return bad('보고 형식이 잘못됐습니다')
      return await run(deps, (tx) => report(tx, deps, reg, me, roomId, roundId, b.payload))
    }
    default:
      return bad('알 수 없는 요청입니다')
  }
}

async function run(deps: MultiDeps, fn: (tx: Tx) => Promise<TxResult>): Promise<Out> {
  const r = await txOn(deps.sql)(fn)
  if (r.signal) {
    const { roomId, ...payload } = r.signal
    try {
      await deps.broadcast(roomId, payload)
    } catch (e) {
      console.error('multi: broadcast failed', roomId, e)
    }
  }
  return r.out
}

// ---------------------------------------------------------------- helpers
async function isHidden(tx: Tx | Sql, gameId: string): Promise<boolean> {
  const [h] = await tx<{ hidden: boolean }[]>`select exists (select 1 from public.hidden_games where game_id = ${gameId}) as hidden`
  return h.hidden
}

const ROOM_COLS = 'id, game_id, code, host, visibility, options, stake, status, round_no, pick_deadline'
async function lockRoom(tx: Tx, where: { id: string } | { code: string }): Promise<RoomRow | undefined> {
  const [r] = 'id' in where
    ? await tx.unsafe<RoomRow[]>(`select ${ROOM_COLS} from public.multi_rooms where id = $1 for update`, [where.id])
    : await tx.unsafe<RoomRow[]>(`select ${ROOM_COLS} from public.multi_rooms where code = $1 for update`, [where.code])
  return r
}

async function members(tx: Tx, roomId: string): Promise<MemberRow[]> {
  return await tx<MemberRow[]>`
    select m.user_id, p.handle::text as handle, m.seat_order, m.ready, m.selecting, m.pick
      from public.multi_members m left join public.profiles p on p.id = m.user_id
     where m.room_id = ${roomId} order by m.seat_order`
}

const ROUND_COLS = 'id, round_no, game_id, logic_version, options, stake, players, start_at, deadline, status, state, ticks'
async function lockLatestRound(tx: Tx, roomId: string): Promise<RoundRow | undefined> {
  const [r] = await tx.unsafe<RoundRow[]>(
    `select ${ROUND_COLS} from public.multi_rounds where room_id = $1 order by round_no desc limit 1 for update`, [roomId])
  return r
}

function parseOptions(manifest: Manifest, raw: unknown): Record<string, string> | null {
  const defaults = Object.fromEntries(manifest.options.map((o) => [o.key, o.default]))
  if (raw === undefined || raw === null) return defaults
  if (!isPlainObject(raw)) return null
  for (const [k, v] of Object.entries(raw)) {
    const opt = manifest.options.find((o) => o.key === k)
    if (!opt || typeof v !== 'string' || !opt.choices.some((c) => c.value === v)) return null
  }
  // 산 품목은 겨루는 판에 들어가지 않는다(상점 설계 §10)
  return pinShopOptions(manifest, { ...defaults, ...(raw as Record<string, string>) })
}

function parseStake(reg: Registry, raw: unknown): number | null {
  const stake = raw === undefined ? 0 : raw
  if (typeof stake !== 'number' || !Number.isInteger(stake) || stake < 0 || stake > STAKE_MAX) return null
  if (stake > 0 && !(reg.walletEnabled?.() ?? walletEnabled())) return null
  return stake
}

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (x) => CODE_CHARS[x % CODE_CHARS.length]).join('')
}

/** 다른 방에 있으면 뺀다(한 사람 한 방). 그 방 행을 잠그는 순서: 지금 방 다음 옛 방이 될 수 있어 skip locked 없이 id만 본다 */
async function leaveOtherRooms(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, keep: string | null): Promise<string[]> {
  const rows = await tx<{ room_id: string }[]>`select room_id from public.multi_members where user_id = ${me.id}`
  const left: string[] = []
  for (const { room_id } of rows) {
    if (room_id === keep) continue
    const room = await lockRoom(tx, { id: room_id })
    if (room) {
      await removeMember(tx, room, me.id)
      await afterSelectChange(tx, deps, reg, room, deps.now())
    }
    left.push(room_id)
  }
  return left
}

async function removeMember(tx: Tx, room: RoomRow, uid: string): Promise<void> {
  await tx`delete from public.multi_members where room_id = ${room.id} and user_id = ${uid}`
  const rest = await tx<{ user_id: string }[]>`
    select user_id from public.multi_members where room_id = ${room.id} order by seat_order limit 1`
  if (rest.length === 0) {
    await tx`update public.multi_rooms set status = 'closed', host = null, updated_at = now() where id = ${room.id}`
    room.status = 'closed'
  } else if (room.host === uid) {
    await tx`update public.multi_rooms set host = ${rest[0].user_id}, updated_at = now() where id = ${room.id}`
    room.host = rest[0].user_id
  }
}

/** 마감이 지난 진행 판: 보고 안 한 좌석은 reportTimeout(미완주)으로 채우고 끝낸다. 로직이 고장 나면 무효 */
async function runDeadline(tx: Tx, room: RoomRow, round: RoundRow | undefined, game: MultiModule | undefined, now: number) {
  if (!round || round.status !== 'active' || round.deadline.getTime() > now) return
  if (!game || game.logic.version !== round.logic_version) {
    await endRound(tx, room, round, { void: true }, now)
    return
  }
  try {
    let st = round.state.logic
    for (let seat = 0; seat < round.players.length; seat++) {
      if (round.state.reported.includes(seat)) continue
      const r = game.logic.report(st, seat, game.logic.reportTimeout(st, seat))
      if ('error' in r) throw new Error(`timeout report rejected: ${r.error}`)
      st = r.state
    }
    round.state = { logic: st, reported: round.players.map((_, i) => i) }
    const res = game.logic.result(st)
    if (!res.over) throw new Error('result not over after all reports')
    await endRound(tx, room, round, res.void ? { void: true } : { ticks: res.ticks }, now)
  } catch (e) {
    console.error('multi: deadline broken, voiding round', round.id, e)
    await endRound(tx, room, round, { void: true }, now)
  }
}

async function endRound(tx: Tx, room: RoomRow, round: RoundRow, res: { void: true } | { ticks: (number | null)[] }, now: number) {
  const status = 'void' in res ? 'void' : 'finished'
  const ticks = 'ticks' in res ? res.ticks : null
  await tx`update public.multi_rounds
              set state = ${tx.json(round.state as never)}, status = ${status}, ticks = ${ticks as never},
                  finished_at = ${new Date(now)}
            where id = ${round.id}`
  round.status = status
  round.ticks = ticks
  if (room.status === 'racing') {
    await tx`update public.multi_rooms set status = 'lobby', updated_at = now() where id = ${room.id}`
    room.status = 'lobby'
  }
}

async function buildView(tx: Tx, room: RoomRow, me: Me, game: MultiModule | undefined, round: RoundRow | undefined, now: number) {
  const ms = await members(tx, room.id)
  const mine = ms.some((m) => m.user_id === me.id)
  let roundView: Record<string, unknown> | null = null
  if (round) {
    const hs = await tx<{ id: string; handle: string | null }[]>`
      select u.id, p.handle::text as handle from unnest(${round.players}::uuid[]) with ordinality as u(id, ord)
        left join public.profiles p on p.id = u.id order by u.ord`
    const money = await tx<{ user_id: string; reason: string; amount: number }[]>`
      select user_id, reason, sum(delta)::int as amount from public.gold_ledger
       where ref = ${round.id} and reason in ('multi_stake', 'multi_payout', 'multi_refund')
       group by user_id, reason`
    const gold = (uid: string, reason: string) => money.find((m) => m.user_id === uid && m.reason === reason)?.amount ?? 0
    let lv: unknown = null
    if (game) {
      try {
        lv = game.logic.view(round.state.logic)
      } catch (e) {
        console.error('multi: view failed', round.id, e)
      }
    }
    roundView = {
      id: round.id,
      round_no: round.round_no,
      status: round.status,
      stake: round.stake,
      options: round.options,
      logic_version: round.logic_version,
      start_at: round.start_at.getTime(),
      deadline: round.deadline.getTime(),
      my_seat: round.players.indexOf(me.id) >= 0 ? round.players.indexOf(me.id) : null,
      reported: round.state.reported,
      view: lv,
      players: hs.map((h, seat) => ({
        id: h.id,
        handle: h.handle,
        ticks: round.ticks?.[seat] ?? null,
        // 끝난 판의 장부 기준 받은 금액(지급 + 환불)
        gold: gold(h.id, 'multi_payout') + gold(h.id, 'multi_refund'),
      })),
    }
  }
  return {
    room: {
      id: room.id,
      game_id: room.game_id,
      code: mine ? room.code : null,
      host: room.host,
      visibility: room.visibility,
      options: room.options,
      stake: room.stake,
      status: room.status,
      round_no: room.round_no,
      max_players: game?.manifest.multi?.maxPlayers ?? 6,
      pick_deadline: room.status === 'select' && room.pick_deadline ? room.pick_deadline.getTime() : null,
    },
    members: ms.map((m) => ({
      id: m.user_id, handle: m.handle, ready: m.ready, host: m.user_id === room.host, selecting: m.selecting, pick: m.pick,
    })),
    member: mine,
    round: roundView,
    server_now: now,
  }
}

/** 방을 잠그고 마감 정리까지 한 뒤의 공통 준비 */
async function loadRoom(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, where: { id: string } | { code: string }, now: number) {
  const room = await lockRoom(tx, where)
  if (!room) return { error: err(404, 'room_not_found') }
  const game = reg.getMulti(room.game_id)
  if ((await isHidden(tx, room.game_id)) && !me.admin) return { error: err(404, 'room_not_found') }
  const round = await lockLatestRound(tx, room.id)
  const before = round?.status
  await runDeadline(tx, room, round, game, now)
  const picked = await runPickDeadline(tx, deps, room, game, now)
  const latest = picked ? await lockLatestRound(tx, room.id) : round
  return { room, game, round: latest, ended: (before === 'active' && round?.status !== 'active') || picked }
}

const signalOf = (room: RoomRow) => ({ roomId: room.id, round_no: room.round_no, status: room.status })

// ---------------------------------------------------------------- actions
/** 한 번에 정리할 마감 지난 판 수(목록을 열 때마다) */
const SWEEP_LIMIT = 5
/** 대기실에서 이만큼 레이스가 없으면(마지막 판이 끝나거나 방을 만든 뒤) 방을 닫는다(2026-12-03) */
export const ROOM_IDLE_MS = 10 * 60 * 1000
/** 고르기 설정이 없는 게임의 준비 제한 시간(초) */
const DEFAULT_PICK_SECONDS = 45

/**
 * 마감이 지났는데 아무도 방을 보지 않은 판(모두 나간 방 등)을 정리한다. 판돈이 묶이지 않게 목록을 열 때마다 몇 개씩.
 * 방 행을 skip locked로 잡아(다른 요청이 처리 중이면 건너뜀) 방 → 판 순서로 잠근다
 */
async function sweep(deps: MultiDeps, reg: Registry): Promise<void> {
  const now = deps.now()
  const due = await deps.sql<{ room_id: string }[]>`
    (select room_id from public.multi_rounds where status = 'active' and deadline <= ${new Date(now)} order by deadline limit ${SWEEP_LIMIT})
    union
    (select id as room_id from public.multi_rooms where status = 'select' and pick_deadline <= ${new Date(now)}
      order by pick_deadline limit ${SWEEP_LIMIT})`
  for (const { room_id } of due) {
    try {
      await run(deps, async (tx) => {
        const [room] = await tx.unsafe<RoomRow[]>(`select ${ROOM_COLS} from public.multi_rooms where id = $1 for update skip locked`, [room_id])
        if (!room) return { out: out(200, {}) }
        const round = await lockLatestRound(tx, room.id)
        await runDeadline(tx, room, round, reg.getMulti(room.game_id), now)
        await runPickDeadline(tx, deps, room, reg.getMulti(room.game_id), now)
        return { out: out(200, {}), signal: room.status !== 'closed' ? signalOf(room) : undefined }
      })
    } catch (e) {
      console.error('multi: sweep failed', room_id, e)
    }
  }
}

/**
 * 오래 레이스가 없는 대기실을 닫는다: 멤버를 빼고 closed로 둔다(대기실에는 판돈이 묶여 있지 않다).
 * 마지막 레이스 = 가장 최근 판의 끝난 시각(없으면 출발 시각), 판이 없으면 방을 만든 시각.
 * 목록·입장·보기 요청 때마다 몇 개씩. 방 행을 skip locked로 잡아 다시 확인한 뒤 닫는다
 */
async function sweepIdle(deps: MultiDeps): Promise<void> {
  const cutoff = new Date(deps.now() - ROOM_IDLE_MS)
  const idleSql = `r.status = 'lobby' and coalesce(
      (select max(coalesce(x.finished_at, x.start_at)) from public.multi_rounds x where x.room_id = r.id), r.created_at) < $1`
  const due = await deps.sql.unsafe<{ id: string }[]>(
    `select r.id from public.multi_rooms r where ${idleSql} order by r.updated_at limit ${SWEEP_LIMIT}`, [cutoff])
  for (const { id } of due) {
    try {
      await run(deps, async (tx) => {
        const [room] = await tx.unsafe<RoomRow[]>(
          `select ${ROOM_COLS} from public.multi_rooms r where r.id = $2 and ${idleSql} for update skip locked`, [cutoff, id])
        if (!room) return { out: out(200, {}) }
        await tx`delete from public.multi_members where room_id = ${room.id}`
        await tx`update public.multi_rooms set status = 'closed', host = null, updated_at = now() where id = ${room.id}`
        room.status = 'closed'
        return { out: out(200, {}), signal: signalOf(room) }
      })
    } catch (e) {
      console.error('multi: idle sweep failed', id, e)
    }
  }
}

async function list(deps: MultiDeps, reg: Registry, me: Me): Promise<Out> {
  await sweep(deps, reg)
  const rows = await deps.sql<{ id: string; game_id: string; stake: number; status: string; options: Record<string, string>; host: string | null; count: number }[]>`
    select r.id, r.game_id, r.stake, r.status, r.options, p.handle::text as host,
           (select count(*)::int from public.multi_members m where m.room_id = r.id) as count
      from public.multi_rooms r left join public.profiles p on p.id = r.host
     where r.status <> 'closed' and r.visibility = 'public'
       and (${me.admin} or not exists (select 1 from public.hidden_games h where h.game_id = r.game_id))
     order by r.updated_at desc limit 30`
  const [mine] = await deps.sql<{ room_id: string }[]>`select room_id from public.multi_members where user_id = ${me.id}`
  return out(200, {
    rooms: rows.filter((r) => reg.getMulti(r.game_id)).map((r) => ({ ...r, max_players: reg.getMulti(r.game_id)!.manifest.multi?.maxPlayers ?? 6 })),
    my_room: mine?.room_id ?? null,
  })
}

async function create(deps: MultiDeps, reg: Registry, me: Me, b: Record<string, unknown>): Promise<Out> {
  if (typeof b.game_id !== 'string') return bad('game_id가 필요합니다')
  const game = reg.getMulti(b.game_id)
  if (!game) return err(404, 'unknown_game')
  const options = parseOptions(game.manifest, b.options)
  if (!options) return bad('설정이 잘못됐습니다')
  const stake = parseStake(reg, b.stake)
  if (stake === null) return err(400, 'invalid_stake')
  const visibility = b.visibility ?? 'invite'
  if (visibility !== 'public' && visibility !== 'invite') return bad('visibility가 잘못됐습니다')
  const now = deps.now()
  return await run(deps, async (tx) => {
    const hidden = await isHidden(tx, game.manifest.id)
    if (hidden && !me.admin) return { out: err(404, 'unknown_game') }
    if (hidden && stake > 0) return { out: err(400, 'invalid_stake') }
    for (const id of await leaveOtherRooms(tx, deps, reg, me, null)) void id
    const [room] = await tx.unsafe<RoomRow[]>(
      `insert into public.multi_rooms (game_id, code, host, visibility, options, stake)
       values ($1, $2, $3, $4, $5::jsonb, $6) returning ${ROOM_COLS}`,
      [game.manifest.id, randomCode(), me.id, visibility, tx.json(options) as never, stake])
    await tx`insert into public.multi_members (room_id, user_id, seat_order) values (${room.id}, ${me.id}, 1)`
    return { out: out(200, await buildView(tx, room, me, game, undefined, now)) }
  })
}

async function join(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, where: { id: string } | { code: string }): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, where, now)
  if ('error' in l) return { out: l.error! }
  const { room, game, round } = l
  if (room.status === 'closed' || !game) return { out: err(404, 'room_not_found') }
  // 초대 방은 코드로만 들어온다
  if ('id' in where && room.visibility === 'invite') {
    const [m] = await tx`select 1 from public.multi_members where room_id = ${room.id} and user_id = ${me.id}`
    if (!m) return { out: err(404, 'room_not_found') }
  }
  const ms = await members(tx, room.id)
  if (!ms.some((m) => m.user_id === me.id)) {
    if (ms.length >= (game.manifest.multi?.maxPlayers ?? 6)) return { out: err(409, 'room_full') }
    await leaveOtherRooms(tx, deps, reg, me, room.id)
    const seat = Math.max(0, ...ms.map((m) => m.seat_order)) + 1
    await tx`insert into public.multi_members (room_id, user_id, seat_order) values (${room.id}, ${me.id}, ${seat})`
    await tx`update public.multi_rooms set updated_at = now() where id = ${room.id}`
    return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: signalOf(room) }
  }
  return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: l.ended ? signalOf(room) : undefined }
}

async function view(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, id: string): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, { id }, now)
  if ('error' in l) return { out: l.error! }
  const v = await buildView(tx, l.room, me, l.game, l.round, now)
  if (!v.member && l.room.visibility === 'invite') return { out: err(404, 'room_not_found') }
  return { out: out(200, v), signal: l.ended ? signalOf(l.room) : undefined }
}

async function leave(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, id: string): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, { id }, now)
  if ('error' in l) return { out: l.error! }
  // 진행 중 판에서 나가면 그 판은 마감 때 미완주로 처리된다(설계 §2.2). 고르는 중이면 남은 사람으로 다시 본다
  await removeMember(tx, l.room, me.id)
  await afterSelectChange(tx, deps, reg, l.room, now)
  return { out: out(200, { left: true }), signal: signalOf(l.room) }
}

async function settings(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, id: string, b: Record<string, unknown>): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, { id }, now)
  if ('error' in l) return { out: l.error! }
  const { room, game, round } = l
  if (!game) return { out: err(404, 'unknown_game') }
  if (room.host !== me.id) return { out: err(403, 'not_host') }
  if (room.status !== 'lobby') return { out: err(409, 'bad_state') }
  const options = b.options === undefined ? room.options : parseOptions(game.manifest, b.options)
  if (!options) return { out: bad('설정이 잘못됐습니다') }
  const stake = b.stake === undefined ? room.stake : parseStake(reg, b.stake)
  if (stake === null) return { out: err(400, 'invalid_stake') }
  if (stake > 0 && (await isHidden(tx, room.game_id))) return { out: err(400, 'invalid_stake') }
  const changed = stake !== room.stake || JSON.stringify(options) !== JSON.stringify(room.options)
  if (changed) {
    await tx`update public.multi_rooms set options = ${tx.json(options as never)}, stake = ${stake}, updated_at = now() where id = ${room.id}`
    // 바뀐 설정·판돈을 보고 다시 준비하게(설계 §2.2)
    await tx`update public.multi_members set ready = false where room_id = ${room.id}`
    room.options = options
    room.stake = stake
  }
  return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: changed || l.ended ? signalOf(room) : undefined }
}

// ---------------------------------------------------------------- 고르기 단계 (차 고르기 설계 2026-12-08)
type PickConf = { option: string; free: string; seconds: number }
const pickConf = (game: MultiModule | undefined): PickConf | null => game?.manifest.multi?.pick ?? null
/** 방 설정이 "각자 고름"이 아니면 모두 그 값(고정). 고르기 없는 게임·각자 고름이면 null */
function forcedPick(room: RoomRow, conf: PickConf | null): string | null {
  if (!conf) return null
  const v = room.options[conf.option]
  return v !== undefined && v !== conf.free ? v : null
}
/** 고를 수 있는 값: 그 옵션의 선택지에서 "각자 고름"을 뺀 것 */
function pickChoices(game: MultiModule, conf: PickConf): string[] {
  const opt = game.manifest.options.find((o) => o.key === conf.option)
  return (opt?.choices ?? []).map((c) => c.value).filter((v) => v !== conf.free)
}
/** 준비를 마친 사람: 준비했고 고를 값이 정해졌다 */
function confirmed(m: MemberRow, room: RoomRow, conf: PickConf | null): boolean {
  return m.selecting && m.ready && (!conf || forcedPick(room, conf) !== null || m.pick !== null)
}

async function backToLobby(tx: Tx, room: RoomRow) {
  await tx`update public.multi_members set selecting = false, ready = false, pick = null where room_id = ${room.id}`
  await tx`update public.multi_rooms set status = 'lobby', pick_deadline = null, updated_at = now() where id = ${room.id}`
  room.status = 'lobby'
  room.pick_deadline = null
}

/**
 * 고르기 단계를 다시 본다. 모두(고르는 사람 전부) 준비했으면 판을 연다. timeout(마감 지남)이면 준비한 사람만으로 연다.
 * 출발할 사람이 2명 미만이면 대기실로 돌아간다. 판을 열었거나 대기실로 갔으면 true
 */
async function settleSelect(tx: Tx, deps: MultiDeps, room: RoomRow, game: MultiModule | undefined, now: number, timeout: boolean): Promise<boolean> {
  if (room.status !== 'select') return false
  const conf = pickConf(game)
  const sel = (await members(tx, room.id)).filter((m) => m.selecting)
  let go = sel.filter((m) => confirmed(m, room, conf))
  if (!timeout && go.length < sel.length) {
    if (sel.length >= 2) return false
    await backToLobby(tx, room) // 고르는 사람이 1명 이하로 줄었다
    return true
  }
  if (!game || !game.manifest.multi) {
    await backToLobby(tx, room)
    return true
  }
  // 잔액 검사: 지갑을 user_id 순서로 잠그고, 모자란 사람은 이번 판에서 뺀다(아무 돈도 빼지 않는다)
  if (room.stake > 0 && go.length >= 2) {
    const ids = go.map((m) => m.user_id).sort()
    const bal = await tx<{ user_id: string; balance: number }[]>`
      select user_id, balance::bigint as balance from public.wallets where user_id = any (${ids}::uuid[]) order by user_id for update`
    const short = ids.filter((uid) => Number(bal.find((x) => x.user_id === uid)?.balance ?? 0) < room.stake)
    go = go.filter((m) => !short.includes(m.user_id))
  }
  if (go.length < 2) {
    await backToLobby(tx, room)
    return true
  }
  const ok = await launch(tx, deps, room, game, go, now)
  if (!ok) await backToLobby(tx, room)
  return true
}

/** 판을 연다: 좌석 = 들어온 순서, picks = 좌석별 고른 값(고정이면 그 값). init이 실패하면 false */
async function launch(tx: Tx, deps: MultiDeps, room: RoomRow, game: MultiModule, go: MemberRow[], now: number): Promise<boolean> {
  const conf = pickConf(game)
  const forced = forcedPick(room, conf)
  const players = go.map((m) => m.user_id)
  const picks = conf ? go.map((m) => forced ?? m.pick ?? '') : undefined
  const [{ id: roundId }] = await tx<{ id: string }[]>`select gen_random_uuid() as id`
  const rng = rngFromSeed(await hmacSeed(deps.secret, `multi:${roundId}`))
  let st: unknown
  try {
    st = game.logic.init(rng, room.options, players.length, picks)
  } catch (e) {
    console.error('multi: init failed', room.id, e)
    return false
  }
  const m = game.manifest.multi!
  const roundNo = room.round_no + 1
  await tx`insert into public.multi_rounds
             (id, room_id, round_no, game_id, logic_version, options, stake, players, start_at, deadline, state)
           values (${roundId}, ${room.id}, ${roundNo}, ${room.game_id}, ${game.logic.version}, ${tx.json(room.options as never)},
                   ${room.stake}, ${players}::uuid[], ${new Date(now + m.startDelaySec * 1000)},
                   ${new Date(now + m.matchSeconds * 1000)}, ${tx.json({ logic: st, reported: [] } as never)})`
  for (const uid of [...players].sort()) {
    if (room.stake > 0) await tx`select public._gold_move(${uid}, ${-room.stake}, 'multi_stake', ${roundId}, ${room.game_id})`
  }
  await tx`update public.multi_rooms set status = 'racing', round_no = ${roundNo}, pick_deadline = null, updated_at = now() where id = ${room.id}`
  await tx`update public.multi_members set selecting = false, ready = false, pick = null where room_id = ${room.id}`
  room.status = 'racing'
  room.round_no = roundNo
  room.pick_deadline = null
  return true
}

/** 고르기 마감이 지났으면 준비한 사람만으로 정리한다. 바뀌었으면 true */
async function runPickDeadline(tx: Tx, deps: MultiDeps, room: RoomRow, game: MultiModule | undefined, now: number): Promise<boolean> {
  if (room.status !== 'select' || !room.pick_deadline || room.pick_deadline.getTime() > now) return false
  return await settleSelect(tx, deps, room, game, now, true)
}

/** 멤버가 빠진 뒤(나가기·다른 방 입장): 고르는 중이면 남은 사람으로 다시 본다 */
async function afterSelectChange(tx: Tx, deps: MultiDeps, reg: Registry, room: RoomRow, now: number) {
  if (room.status === 'select') await settleSelect(tx, deps, room, reg.getMulti(room.game_id), now, false)
}

/** 방장이 시작: 지금 방에 있는 사람 모두가 고르기 단계에 든다(대기실 준비는 없다) */
async function start(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, id: string): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, { id }, now)
  if ('error' in l) return { out: l.error! }
  const { room, game, round } = l
  if (!game || !game.manifest.multi) return { out: err(404, 'unknown_game') }
  if (room.host !== me.id) return { out: err(403, 'not_host') }
  if (room.status !== 'lobby') return { out: err(409, 'bad_state') }
  const ms = await members(tx, room.id)
  if (ms.length < 2) return { out: err(409, 'not_enough_players') }
  const conf = pickConf(game)
  const seconds = conf?.seconds ?? DEFAULT_PICK_SECONDS
  await tx`update public.multi_members set selecting = true, ready = false, pick = ${forcedPick(room, conf)} where room_id = ${room.id}`
  await tx`update public.multi_rooms set status = 'select', pick_deadline = ${new Date(now + seconds * 1000)}, updated_at = now()
            where id = ${room.id}`
  room.status = 'select'
  room.pick_deadline = new Date(now + seconds * 1000)
  return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: signalOf(room) }
}

async function pick(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, id: string, value: string): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, { id }, now)
  if ('error' in l) return { out: l.error! }
  const { room, game, round } = l
  const conf = pickConf(game)
  if (room.status !== 'select' || !game || !conf) return { out: err(409, 'bad_state'), signal: l.ended ? signalOf(room) : undefined }
  const mine = (await members(tx, room.id)).find((m) => m.user_id === me.id)
  if (!mine) return { out: err(403, 'not_member') }
  if (!mine.selecting) return { out: err(409, 'not_selecting') }
  if (forcedPick(room, conf) !== null) return { out: err(409, 'pick_fixed') }
  if (mine.ready) return { out: err(409, 'already_ready') }
  if (!pickChoices(game, conf).includes(value)) return { out: bad('고를 수 없는 값입니다') }
  if (mine.pick === value) return { out: out(200, await buildView(tx, room, me, game, round, now)) }
  await tx`update public.multi_members set pick = ${value} where room_id = ${room.id} and user_id = ${me.id}`
  return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: signalOf(room) }
}

/** 고르기 단계의 준비. 모두 준비하면 같은 트랜잭션에서 판을 연다 */
async function ready(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, id: string, value: boolean, seenStake: number): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, { id }, now)
  if ('error' in l) return { out: l.error! }
  const { room, game } = l
  if (room.status !== 'select') return { out: err(409, 'bad_state'), signal: l.ended ? signalOf(room) : undefined }
  const conf = pickConf(game)
  const mine = (await members(tx, room.id)).find((m) => m.user_id === me.id)
  if (!mine) return { out: err(403, 'not_member') }
  if (!mine.selecting) return { out: err(409, 'not_selecting') }
  if (value) {
    if (seenStake !== room.stake) return { out: err(409, 'stake_mismatch', { stake: room.stake }) }
    if (conf && forcedPick(room, conf) === null && mine.pick === null) return { out: err(409, 'no_pick') }
    if (room.stake > 0) {
      const [w] = await tx<{ balance: number }[]>`select balance::bigint as balance from public.wallets where user_id = ${me.id}`
      if (Number(w?.balance ?? 0) < room.stake) return { out: err(409, 'not_enough_gold', { short: [mine.handle] }) }
    }
  }
  await tx`update public.multi_members set ready = ${value} where room_id = ${room.id} and user_id = ${me.id}`
  if (value) await settleSelect(tx, deps, room, game, now, false)
  const round = await lockLatestRound(tx, room.id)
  return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: signalOf(room) }
}

async function report(tx: Tx, deps: MultiDeps, reg: Registry, me: Me, id: string, roundId: string, payload: unknown): Promise<TxResult> {
  const now = deps.now()
  const l = await loadRoom(tx, deps, reg, me, { id }, now)
  if ('error' in l) return { out: l.error! }
  const { room, game, round } = l
  if (!round || round.id !== roundId) return { out: err(409, 'bad_state') }
  const seat = round.players.indexOf(me.id)
  if (seat < 0) return { out: err(403, 'not_player') }
  // 같은 보고를 다시 보내면(응답을 잃음) 지금 상태를 돌려준다
  if (round.status !== 'active' || round.state.reported.includes(seat)) {
    return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: l.ended ? signalOf(room) : undefined }
  }
  if (!game || game.logic.version !== round.logic_version) {
    await endRound(tx, room, round, { void: true }, now)
    return { out: err(409, 'version_changed'), signal: signalOf(room) }
  }
  const r = game.logic.report(round.state.logic, seat, payload)
  if ('error' in r) return { out: err(400, 'invalid_report', { reason: r.error }) }
  round.state = { logic: r.state, reported: [...round.state.reported, seat].sort((a, b) => a - b) }
  const res = game.logic.result(r.state)
  if (res.over) {
    await endRound(tx, room, round, res.void ? { void: true } : { ticks: res.ticks }, now)
  } else {
    await tx`update public.multi_rounds set state = ${tx.json(round.state as never)} where id = ${round.id}`
  }
  return { out: out(200, await buildView(tx, room, me, game, round, now)), signal: signalOf(room) }
}
