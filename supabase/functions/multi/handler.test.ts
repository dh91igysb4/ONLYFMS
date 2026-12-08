// multi handler 통합 테스트 (Deno + 로컬 Postgres). `npm run fn:test`로 돌린다. TEST_DB_URL은 소유자 연결(RLS 우회).
import assert from 'node:assert/strict'
import postgres from 'postgres'
import { handle, type MultiDeps } from './handler.ts'
import type { Manifest, MultiLogic, MultiModule } from '../../../src/games/types.ts'

const url = Deno.env.get('TEST_DB_URL')
if (!url) throw new Error('TEST_DB_URL is required (npm run fn:test)')
const sql = postgres(url, { max: 20, onnotice: () => {} })

// ---------------------------------------------------------------- fake game
// mrace: 좌석마다 { my: 틱|null, bad?: true } 보고. bad가 하나라도 있으면 무효.
type S = { r: ({ my: number | null; bad?: boolean } | null)[]; opt: string; picks?: string[] }
const mlogic = (version: number): MultiLogic<S, { opt: string; seats: number; picks?: string[] }> => ({
  version,
  init: (_rng, options, seats, picks) => ({ r: Array.from({ length: seats }, () => null), opt: options.mode, ...(picks ? { picks } : {}) }),
  report(s, seat, p) {
    if (s.r[seat] !== null) return { error: 'already_reported' }
    const q = p as { my?: unknown; bad?: unknown }
    if (q.my !== null && typeof q.my !== 'number') return { error: 'bad_report' }
    const r = [...s.r]
    r[seat] = { my: q.my as number | null, bad: q.bad === true }
    return { state: { ...s, r } }
  },
  reportTimeout: () => ({ my: null }),
  result(s) {
    if (s.r.some((x) => x === null)) return { over: false }
    if (s.r.some((x) => x!.bad) || s.r.every((x) => x!.my === null)) return { over: true, void: true }
    return { over: true, ticks: s.r.map((x) => x!.my) }
  },
  view: (s) => ({ opt: s.opt, seats: s.r.length, ...(s.picks ? { picks: s.picks } : {}) }),
})
const manifest = (id: string, hidden = false, maxPlayers = 6): Manifest => ({
  id,
  name: '멀티 시험',
  description: '테스트용',
  hidden,
  category: 'multi',
  modes: { daily: false, contest: false, free: false },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [{ key: 'mode', label: '모드', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' }],
  multi: { maxPlayers, startDelaySec: 8, raceSeconds: 60, matchSeconds: 120 },
})
/** mpick: 각자 차(car)를 고르는 게임(고르기 30초) */
const pickManifest = (): Manifest => {
  const m = manifest('mpick')
  m.options = [...m.options, { key: 'car', label: '차', choices: [{ value: 'free', label: '자유' }, { value: 'x', label: 'X' }, { value: 'y', label: 'Y' }], default: 'free' }]
  m.multi = { ...m.multi!, pick: { option: 'car', free: 'free', seconds: 30 } }
  return m
}
const mods = new Map<string, MultiModule>([
  ['mrace', { manifest: manifest('mrace'), logic: mlogic(1) }],
  ['mrace3', { manifest: manifest('mrace3', false, 3), logic: mlogic(1) }],
  ['mrace-hidden', { manifest: manifest('mrace-hidden', true), logic: mlogic(1) }],
  ['mpick', { manifest: pickManifest(), logic: mlogic(1) }],
])
let version = 1
const registry = {
  getMulti: (id: string) => {
    const m = mods.get(id)
    return m && version !== 1 ? { ...m, logic: mlogic(version) } : m
  },
  walletEnabled: () => true,
}

const SEC = 1000
const T0 = Date.parse('2026-11-30T03:00:00Z')
let bcasts: { roomId: string; payload: unknown }[] = []

function deps(now: number): MultiDeps {
  return {
    sql,
    now: () => now,
    getUserId: (req) => {
      const h = req.headers.get('authorization') ?? ''
      return Promise.resolve(h.startsWith('Bearer ') ? h.slice(7) : null)
    },
    secret: 'test-secret',
    broadcast: (roomId, payload) => {
      bcasts.push({ roomId, payload })
      return Promise.resolve()
    },
    registry,
  }
}

type Res = { status: number; body: Record<string, any> }
async function call(uid: string | null, body: unknown, now = T0): Promise<Res> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (uid) headers.authorization = `Bearer ${uid}`
  const res = await handle(new Request('http://localhost/functions/v1/multi', { method: 'POST', headers, body: JSON.stringify(body) }), deps(now))
  return { status: res.status, body: await res.json() }
}

let seq = 0
async function user(gold = 100000, admin = false): Promise<string> {
  const [u] = await sql`insert into auth.users (email) values (${`multi${++seq}@multi.test`}) returning id`
  await sql`update public.profiles set status = 'approved', is_admin = ${admin} where id = ${u.id}`
  if (gold > 0) await sql`select public._gold_move(${u.id}, ${gold}, 'admin', ${'seed-' + u.id})`
  return u.id as string
}
const balance = async (uid: string) => Number((await sql`select balance from public.wallets where user_id = ${uid}`)[0]?.balance ?? 0)

function t(name: string, fn: () => Promise<void>) {
  Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false })
}

await sql`insert into public.game_modes (game_id, daily, contest, free) values ('mrace', false, false, false), ('mrace3', false, false, false), ('mrace-hidden', false, false, false), ('mpick', false, false, false) on conflict do nothing`
await sql`insert into public.hidden_games (game_id) values ('mrace-hidden') on conflict do nothing`

/** 방장 + n-1명이 들어온 방 */
async function room(n: number, o: { stake?: number; game?: string; gold?: number; options?: Record<string, string> } = {}) {
  const ids = [await user(o.gold)]
  const c = await call(ids[0], { action: 'create', game_id: o.game ?? 'mrace', options: o.options ?? { mode: 'b' }, stake: o.stake ?? 0, visibility: 'invite' })
  assert.equal(c.status, 200, JSON.stringify(c.body))
  const roomId = c.body.room.id as string
  const code = c.body.room.code as string
  for (let i = 1; i < n; i++) {
    const u = await user(o.gold)
    const j = await call(u, { action: 'join', code })
    assert.equal(j.status, 200, JSON.stringify(j.body))
    ids.push(u)
  }
  return { ids, roomId, code }
}
async function readyAll(ids: string[], roomId: string, stake = 0, now = T0): Promise<Res> {
  let last: Res | null = null
  for (const u of ids) {
    last = await call(u, { action: 'ready', room_id: roomId, ready: true, stake }, now)
    assert.equal(last.status, 200, JSON.stringify(last.body))
  }
  return last!
}
/** 방장이 시작하고(고르기 단계) 모두 준비해 판을 연다. 마지막 준비 응답(판이 열린 화면)을 돌려준다 */
async function begin(ids: string[], roomId: string, stake = 0, now = T0): Promise<Res> {
  const s = await call(ids[0], { action: 'start', room_id: roomId }, now)
  assert.equal(s.status, 200, JSON.stringify(s.body))
  assert.equal(s.body.room.status, 'select')
  const last = await readyAll(ids, roomId, stake, now)
  assert.equal(last.body.room.status, 'racing', JSON.stringify(last.body))
  return last
}

// ---------------------------------------------------------------- tests
t('create: room with host as the only member, invite code only for members', async () => {
  const a = await user()
  const c = await call(a, { action: 'create', game_id: 'mrace', options: { mode: 'b' }, stake: 500, visibility: 'public' })
  assert.equal(c.status, 200)
  assert.equal(c.body.room.host, a)
  assert.equal(c.body.room.stake, 500)
  assert.deepEqual(c.body.room.options, { mode: 'b' })
  assert.match(c.body.room.code, /^[A-Z0-9]{10}$/)
  assert.equal(c.body.members.length, 1)
  const x = await user()
  const v = await call(x, { action: 'view', room_id: c.body.room.id })
  assert.equal(v.status, 200)
  assert.equal(v.body.room.code, null)
  assert.equal((await call(a, { action: 'create', game_id: 'mrace', stake: 41001 })).body.error, 'invalid_stake')
  assert.equal((await call(a, { action: 'create', game_id: 'nope' })).status, 404)
  assert.equal((await call(a, { action: 'create', game_id: 'mrace', options: { mode: 'z' } })).status, 400)
})

t('list shows public rooms only', async () => {
  const a = await user()
  const pub = await call(a, { action: 'create', game_id: 'mrace', visibility: 'public' })
  const b = await user()
  const inv = await call(b, { action: 'create', game_id: 'mrace', visibility: 'invite' })
  const l = await call(await user(), { action: 'list' })
  const ids = l.body.rooms.map((r: { id: string }) => r.id)
  assert.ok(ids.includes(pub.body.room.id))
  assert.ok(!ids.includes(inv.body.room.id))
})

t('join: by code, full room refused, joining another room leaves the old one', async () => {
  const { ids, roomId, code } = await room(3, { game: 'mrace3' })
  const d = await user()
  assert.equal((await call(d, { action: 'join', code })).body.error, 'room_full')
  // 초대 방은 id로 못 들어간다
  assert.equal((await call(d, { action: 'join', room_id: roomId })).status, 404)
  const other = await call(d, { action: 'create', game_id: 'mrace' })
  const j = await call(ids[1], { action: 'join', code: other.body.room.code })
  assert.equal(j.status, 200)
  const v = await call(ids[0], { action: 'view', room_id: roomId })
  assert.equal(v.body.members.length, 2)
})

t('settings: host only, lobby only', async () => {
  const { ids, roomId } = await room(2)
  assert.equal((await call(ids[1], { action: 'settings', room_id: roomId, stake: 100 })).body.error, 'not_host')
  const s = await call(ids[0], { action: 'settings', room_id: roomId, stake: 100, options: { mode: 'a' } })
  assert.equal(s.status, 200)
  assert.equal(s.body.room.stake, 100)
  await call(ids[0], { action: 'start', room_id: roomId })
  assert.equal((await call(ids[0], { action: 'settings', room_id: roomId, stake: 0 })).body.error, 'bad_state')
})

t('ready: only in the select phase, stake must match what the screen saw', async () => {
  const { ids, roomId } = await room(2, { stake: 300 })
  assert.equal((await call(ids[1], { action: 'ready', room_id: roomId, ready: true, stake: 300 })).body.error, 'bad_state')
  await call(ids[0], { action: 'start', room_id: roomId })
  const r = await call(ids[1], { action: 'ready', room_id: roomId, ready: true, stake: 200 })
  assert.equal(r.status, 409)
  assert.equal(r.body.error, 'stake_mismatch')
  assert.equal(r.body.stake, 300)
  assert.equal((await call(ids[1], { action: 'ready', room_id: roomId, ready: true, stake: 300 })).status, 200)
})

t('start: host only, 2+ members, everybody in the room enters the select phase', async () => {
  const solo = await room(1)
  assert.equal((await call(solo.ids[0], { action: 'start', room_id: solo.roomId })).body.error, 'not_enough_players')
  const { ids, roomId } = await room(3, { stake: 1000 })
  assert.equal((await call(ids[2], { action: 'start', room_id: roomId })).body.error, 'not_host')
  const s = await call(ids[0], { action: 'start', room_id: roomId }, T0 + SEC)
  assert.equal(s.status, 200, JSON.stringify(s.body))
  assert.equal(s.body.room.status, 'select')
  assert.equal(s.body.room.pick_deadline, T0 + SEC + 45 * SEC)
  assert.ok(s.body.members.every((m: { selecting: boolean; ready: boolean }) => m.selecting && !m.ready))
  assert.equal(await balance(ids[0]), 100000)
  assert.equal((await call(ids[0], { action: 'start', room_id: roomId })).body.error, 'bad_state')
  // 늦게 온 사람은 이번 고르기에 들지 않는다
  const late = await user()
  const j = await call(late, { action: 'join', code: (await call(ids[0], { action: 'view', room_id: roomId })).body.room.code })
  assert.equal(j.body.members.find((m: { id: string }) => m.id === late).selecting, false)
  assert.equal((await call(late, { action: 'ready', room_id: roomId, ready: true, stake: 1000 })).body.error, 'not_selecting')
})

t('select: the round opens when the last one is ready; seats in join order; stakes taken then', async () => {
  const { ids, roomId } = await room(3, { stake: 1000 })
  await call(ids[0], { action: 'start', room_id: roomId })
  await readyAll([ids[0], ids[2]], roomId, 1000)
  // 준비를 풀었다가 다시
  assert.equal((await call(ids[2], { action: 'ready', room_id: roomId, ready: false, stake: 1000 })).status, 200)
  await readyAll([ids[2]], roomId, 1000)
  assert.equal(await balance(ids[0]), 100000)
  const s = await readyAll([ids[1]], roomId, 1000, T0 + 2 * SEC)
  assert.equal(s.body.room.status, 'racing')
  assert.deepEqual(s.body.round.players.map((p: { id: string }) => p.id), ids)
  assert.equal(s.body.round.my_seat, 1)
  assert.equal(s.body.round.start_at, T0 + 2 * SEC + 8 * SEC)
  assert.deepEqual(s.body.round.view, { opt: 'b', seats: 3 })
  assert.equal(await balance(ids[0]), 99000)
  assert.ok(s.body.members.every((m: { ready: boolean; selecting: boolean }) => !m.ready && !m.selecting))
  assert.equal(s.body.room.pick_deadline, null)
  assert.ok(!('state' in s.body.round))
})

t('select: ready needs enough gold; short players are told and nobody pays', async () => {
  const { ids, roomId } = await room(3, { stake: 1000 })
  await sql`select public._gold_move(${ids[2]}, ${-99500}, 'admin', ${'drain-' + ids[2]})`
  await call(ids[0], { action: 'start', room_id: roomId })
  const r = await call(ids[2], { action: 'ready', room_id: roomId, ready: true, stake: 1000 })
  assert.equal(r.status, 409)
  assert.equal(r.body.error, 'not_enough_gold')
  assert.equal(await balance(ids[0]), 100000)
})

t('select timeout: only the ready ones race; with fewer than 2 ready the room goes back to the lobby', async () => {
  const a = await room(3, { stake: 500 })
  await call(a.ids[0], { action: 'start', room_id: a.roomId })
  await readyAll([a.ids[0], a.ids[1]], a.roomId, 500)
  // 준비하지 않은 사람은 출발에서 빠지고 돈도 나가지 않는다
  const v = await call(a.ids[2], { action: 'view', room_id: a.roomId }, T0 + 46 * SEC)
  assert.equal(v.body.room.status, 'racing')
  assert.deepEqual(v.body.round.players.map((p: { id: string }) => p.id), [a.ids[0], a.ids[1]])
  assert.equal(v.body.round.my_seat, null)
  assert.equal(await balance(a.ids[2]), 100000)

  const b = await room(3)
  await call(b.ids[0], { action: 'start', room_id: b.roomId })
  await readyAll([b.ids[1]], b.roomId)
  const w = await call(b.ids[0], { action: 'view', room_id: b.roomId }, T0 + 46 * SEC)
  assert.equal(w.body.room.status, 'lobby')
  assert.equal(w.body.round, null)
  assert.ok(w.body.members.every((m: { ready: boolean; selecting: boolean }) => !m.ready && !m.selecting))

  // 아무도 방을 보지 않아도 목록이 정리한다
  const c = await room(2)
  await call(c.ids[0], { action: 'start', room_id: c.roomId })
  await readyAll([c.ids[0]], c.roomId)
  for (let i = 0; i < 6; i++) await call(await user(), { action: 'list' }, T0 + 46 * SEC)
  assert.equal((await sql`select status from public.multi_rooms where id = ${c.roomId}`)[0].status, 'lobby')
})

t('select: someone leaving — the rest start if all ready, or back to the lobby if one is left', async () => {
  const a = await room(3)
  await call(a.ids[0], { action: 'start', room_id: a.roomId })
  await readyAll([a.ids[0], a.ids[1]], a.roomId)
  assert.equal((await call(a.ids[2], { action: 'leave', room_id: a.roomId })).status, 200)
  const v = await call(a.ids[0], { action: 'view', room_id: a.roomId })
  assert.equal(v.body.room.status, 'racing')
  assert.equal(v.body.round.players.length, 2)

  const b = await room(2)
  await call(b.ids[0], { action: 'start', room_id: b.roomId })
  await readyAll([b.ids[1]], b.roomId)
  // 방장이 나가면 남은 사람이 방장이 되고, 혼자라 대기실로
  await call(b.ids[0], { action: 'leave', room_id: b.roomId })
  const w = await call(b.ids[1], { action: 'view', room_id: b.roomId })
  assert.equal(w.body.room.status, 'lobby')
  assert.equal(w.body.room.host, b.ids[1])

  // 다른 방에 들어가며 빠져도 같다
  const c = await room(3)
  await call(c.ids[0], { action: 'start', room_id: c.roomId })
  await readyAll([c.ids[0], c.ids[1]], c.roomId)
  const other = await call(await user(), { action: 'create', game_id: 'mrace' })
  await call(c.ids[2], { action: 'join', code: other.body.room.code })
  assert.equal((await call(c.ids[0], { action: 'view', room_id: c.roomId })).body.room.status, 'racing')
})

t('pick: each picks a car (shown to everybody), ready needs a pick, picks reach logic.init in seat order', async () => {
  const { ids, roomId } = await room(2, { game: 'mpick', options: { mode: 'a', car: 'free' } })
  assert.equal((await call(ids[0], { action: 'pick', room_id: roomId, pick: 'x' })).body.error, 'bad_state')
  await call(ids[0], { action: 'start', room_id: roomId })
  assert.equal((await call(ids[0], { action: 'ready', room_id: roomId, ready: true, stake: 0 })).body.error, 'no_pick')
  assert.equal((await call(ids[0], { action: 'pick', room_id: roomId, pick: 'free' })).status, 400)
  assert.equal((await call(ids[0], { action: 'pick', room_id: roomId, pick: 'zz' })).status, 400)
  const p = await call(ids[0], { action: 'pick', room_id: roomId, pick: 'y' })
  assert.equal(p.status, 200)
  assert.equal(p.body.members[0].pick, 'y')
  await call(ids[0], { action: 'pick', room_id: roomId, pick: 'x' })
  await readyAll([ids[0]], roomId)
  // 준비한 뒤에는 바꿀 수 없다
  assert.equal((await call(ids[0], { action: 'pick', room_id: roomId, pick: 'y' })).body.error, 'already_ready')
  await call(ids[1], { action: 'pick', room_id: roomId, pick: 'y' })
  const s = await readyAll([ids[1]], roomId)
  assert.equal(s.body.room.status, 'racing')
  assert.deepEqual(s.body.round.view, { opt: 'a', seats: 2, picks: ['x', 'y'] })
})

t('pick: a fixed-car room needs no pick; everybody gets that car', async () => {
  const { ids, roomId } = await room(2, { game: 'mpick', options: { mode: 'a', car: 'y' } })
  const st = await call(ids[0], { action: 'start', room_id: roomId })
  assert.deepEqual(st.body.members.map((m: { pick: string }) => m.pick), ['y', 'y'])
  assert.equal((await call(ids[1], { action: 'pick', room_id: roomId, pick: 'x' })).body.error, 'pick_fixed')
  const s = await readyAll(ids, roomId)
  assert.deepEqual(s.body.round.view, { opt: 'a', seats: 2, picks: ['y', 'y'] })
})

t('full round: reports → 60/30/10 → lobby, then rematch with new settings', async () => {
  const { ids, roomId } = await room(3, { stake: 1000 })
  const s = await begin(ids, roomId, 1000)
  const rid = s.body.round.id
  assert.equal((await call(ids[0], { action: 'report', room_id: roomId, round_id: rid, payload: { my: 900 } })).status, 200)
  // 같은 보고를 다시 보내도 한 번만 (Review Focus 3)
  const again = await call(ids[0], { action: 'report', room_id: roomId, round_id: rid, payload: { my: 100 } })
  assert.equal(again.status, 200)
  assert.deepEqual(again.body.round.reported, [0])
  await call(ids[1], { action: 'report', room_id: roomId, round_id: rid, payload: { my: 700 } })
  const last = await call(ids[2], { action: 'report', room_id: roomId, round_id: rid, payload: { my: 800 } })
  assert.equal(last.body.round.status, 'finished')
  assert.equal(last.body.room.status, 'lobby')
  assert.deepEqual(last.body.round.players.map((p: { ticks: number; gold: number }) => [p.ticks, p.gold]), [[900, 300], [700, 1800], [800, 900]])
  assert.equal(await balance(ids[1]), 100800)
  // 재대결: 판돈을 바꾸고 다시 준비
  await call(ids[0], { action: 'settings', room_id: roomId, stake: 0, options: { mode: 'a' } })
  const s2 = await begin(ids, roomId, 0)
  assert.equal(s2.body.round.round_no, 2)
  assert.deepEqual(s2.body.round.view, { opt: 'a', seats: 3 })
})

t('deadline: unreported seats become DNF on the next view (Review Focus 4)', async () => {
  const { ids, roomId } = await room(3, { stake: 1000 })
  const s = await begin(ids, roomId, 1000)
  await call(ids[1], { action: 'report', room_id: roomId, round_id: s.body.round.id, payload: { my: 700 } })
  bcasts = []
  const v = await call(ids[2], { action: 'view', room_id: roomId }, T0 + 121 * SEC)
  assert.equal(v.body.round.status, 'finished')
  assert.deepEqual(v.body.round.players.map((p: { ticks: number | null }) => p.ticks), [null, 700, null])
  assert.equal(await balance(ids[1]), 102000)
  // 이 방 신호는 한 번(같은 시각에 다른 시험의 오래된 대기실이 닫히며 나는 신호는 세지 않는다)
  assert.equal(bcasts.filter((b) => b.roomId === roomId).length, 1)
})

t('void round refunds everybody', async () => {
  const { ids, roomId } = await room(2, { stake: 500 })
  const s = await begin(ids, roomId, 500)
  await call(ids[0], { action: 'report', room_id: roomId, round_id: s.body.round.id, payload: { my: 700, bad: true } })
  const r = await call(ids[1], { action: 'report', room_id: roomId, round_id: s.body.round.id, payload: { my: 600 } })
  assert.equal(r.body.round.status, 'void')
  assert.equal(await balance(ids[0]), 100000)
  assert.equal(await balance(ids[1]), 100000)
})

t('host leaves mid-race: next member becomes host, race goes on (Review Focus 1)', async () => {
  const { ids, roomId } = await room(3)
  const s = await begin(ids, roomId)
  assert.equal((await call(ids[0], { action: 'leave', room_id: roomId })).status, 200)
  const v = await call(ids[1], { action: 'view', room_id: roomId })
  assert.equal(v.body.room.host, ids[1])
  assert.equal(v.body.room.status, 'racing')
  await call(ids[1], { action: 'report', room_id: roomId, round_id: s.body.round.id, payload: { my: 700 } })
  await call(ids[2], { action: 'report', room_id: roomId, round_id: s.body.round.id, payload: { my: 800 } })
  const end = await call(ids[1], { action: 'view', room_id: roomId }, T0 + 121 * SEC)
  assert.equal(end.body.round.status, 'finished')
  assert.equal(end.body.room.status, 'lobby')
  // 모두 나가면 닫힌다
  await call(ids[1], { action: 'leave', room_id: roomId })
  await call(ids[2], { action: 'leave', room_id: roomId })
  const [r] = await sql`select status from public.multi_rooms where id = ${roomId}`
  assert.equal(r.status, 'closed')
})

t('logic version change voids the round on report', async () => {
  const { ids, roomId } = await room(2, { stake: 200 })
  const s = await begin(ids, roomId, 200)
  version = 2
  try {
    const r = await call(ids[0], { action: 'report', room_id: roomId, round_id: s.body.round.id, payload: { my: 700 } })
    assert.equal(r.body.error, 'version_changed')
    assert.equal(await balance(ids[0]), 100000)
  } finally {
    version = 1
  }
})

t('hidden game: admin only, no stake', async () => {
  const a = await user()
  assert.equal((await call(a, { action: 'create', game_id: 'mrace-hidden' })).status, 404)
  const ad = await user(100000, true)
  assert.equal((await call(ad, { action: 'create', game_id: 'mrace-hidden', stake: 10 })).body.error, 'invalid_stake')
  assert.equal((await call(ad, { action: 'create', game_id: 'mrace-hidden' })).status, 200)
})

t('everybody leaves mid-race: opening the room list settles the overdue round (no stuck stakes)', async () => {
  const { ids, roomId } = await room(2, { stake: 700 })
  const s = await begin(ids, roomId, 700)
  await call(ids[0], { action: 'report', room_id: roomId, round_id: s.body.round.id, payload: { my: 700 } })
  await call(ids[0], { action: 'leave', room_id: roomId })
  await call(ids[1], { action: 'leave', room_id: roomId })
  assert.equal(await balance(ids[0]), 99300)
  // 목록은 한 번에 몇 판씩 정리한다(앞선 시험이 남긴 마감 지난 판도 함께)
  const x = await user()
  for (let i = 0; i < 10; i++) await call(x, { action: 'list' }, T0 + 121 * SEC)
  const [r] = await sql`select status from public.multi_rounds where id = ${s.body.round.id}`
  assert.equal(r.status, 'finished')
  assert.equal(await balance(ids[0]), 100700)
})

t('idle rooms (2026-12-03): a lobby with no race for 10 minutes closes on the next list/join/view; recent races keep it', async () => {
  const idle = await room(2)
  const fresh = await room(1)
  const raced = await room(2)
  // raced: 판이 4분 전에 끝났다(만든 지는 오래)
  await sql`update public.multi_rooms set created_at = ${new Date(T0 - 30 * 60_000)} where id in (${idle.roomId}, ${raced.roomId})`
  await sql`update public.multi_rooms set created_at = ${new Date(T0 - 9 * 60_000)} where id = ${fresh.roomId}`
  await sql`insert into public.multi_rounds (room_id, round_no, game_id, logic_version, players, start_at, deadline, status, finished_at)
            values (${raced.roomId}, 1, 'mrace', 1, ${sql.array(raced.ids)}::uuid[], ${new Date(T0 - 8 * 60_000)}, ${new Date(T0 - 4 * 60_000)}, 'finished', ${new Date(T0 - 4 * 60_000)})`
  bcasts = []
  const l = await call(await user(), { action: 'list' })
  assert.equal(l.status, 200)
  const status = async (id: string) => (await sql`select status from public.multi_rooms where id = ${id}`)[0].status
  assert.equal(await status(idle.roomId), 'closed')
  assert.equal(await status(fresh.roomId), 'lobby')
  assert.equal(await status(raced.roomId), 'lobby')
  assert.equal(Number((await sql`select count(*) from public.multi_members where room_id = ${idle.roomId}`)[0].count), 0)
  assert.ok(bcasts.some((b) => b.roomId === idle.roomId))
  // 닫힌 방은 들어갈 수도 볼 수도 없다
  assert.equal((await call(idle.ids[0], { action: 'view', room_id: idle.roomId })).status, 404)
  assert.equal((await call(await user(), { action: 'join', code: idle.code })).status, 404)
})

t('idle rooms: a room in the middle of a race is never closed', async () => {
  const r = await room(2)
  await sql`update public.multi_rooms set created_at = ${new Date(T0 - 60 * 60_000)}, status = 'racing' where id = ${r.roomId}`
  await call(await user(), { action: 'list' })
  assert.equal((await sql`select status from public.multi_rooms where id = ${r.roomId}`)[0].status, 'racing')
})

t('teardown', async () => {
  await sql`delete from public.hidden_games where game_id = 'mrace-hidden'`
  await sql.end()
})
