// 지속형(world) 게임 핸들러. 사용자·게임마다 저장 행(world_saves) 하나를 읽고, 게임의 순수 WorldLogic을 적용한다.
// 매 요청은 저장 행을 `for update`로 잠근 한 트랜잭션이다. 게임 id로 분기하지 않는다(등록부·logic이 차이를 푼다).
// 지갑(설계 docs/superpowers/specs/2026-11-23-wallet-design.md §6): logic.wallet이 true인 게임만
//   세이브 행 → 지갑 행 순서로 잠그고(act), 옛 세이브의 골드를 legacyGold로 한 번 옮기고(reason migrate),
//   apply가 돌려준 gold 증감을 _gold_move(reason world)로 장부에 반영한다. world 수입은 지갑 활동 한도를 쓰고(넘은 몫 50%),
//   핸들러는 실제 들어간 양(잔액 차이)만 보고 줄었으면 gold_capped를 알린다. apply의 baseGold(농사 기본 수입)는 reason farm,
//   rewardGold(업적 같은 한 번뿐인 보상)는 reason reward로 활동 한도 밖에서 들어간다. wallet이 없는 게임은 지갑을 건드리지 않는다.
// 행동 중복 방지(낚시 경제 설계 2026-11-27 §4.1): act에 action_id(UUID)가 있으면 세이브 행을 잠근 뒤 world_actions에서 찾는다.
//   같은 id·같은 payload는 저장한 응답을 그대로, 다른 payload는 409 action_id_reused. 처음이면 처리하고 200 응답을 같은 트랜잭션에 쓴다.
//   골드 장부 ref도 action_id다. action_id가 없으면(옛 화면) 지금처럼 매번 처리한다.
import { createHash } from 'node:crypto'
import type { Sql, Tx } from '../_shared/db.ts'
import { txOn } from '../_shared/db.ts'
import { getWorld } from '../../../src/games/index.ts'
import { AVATAR_RECORD_KEY, ECON_INVEST_RECORD_KEY, type WorldLogic, type WorldModule } from '../../../src/games/types.ts'

export type WorldDeps = {
  sql: Sql
  now: () => number
  getUserId(req: Request): Promise<string | null>
  rng: () => number
  registry?: { getWorld(id: string): WorldModule | undefined }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** 행동 payload의 JSON 최대 길이 */
const MAX_PAYLOAD_CHARS = 2048
/** world_actions를 남겨 두는 시간. 화면 재시도는 몇 초 안이다 */
const ACTION_KEEP = '1 day'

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

// deno-lint-ignore no-explicit-any
type Logic = WorldLogic<any, any, any>

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

export async function handle(req: Request, deps: WorldDeps): Promise<Response> {
  try {
    return json(await route(req, deps))
  } catch (e) {
    console.error('world: unexpected error', e)
    return json(err(500, 'internal'))
  }
}

/** _gold_move가 잔액 음수를 거절할 때의 postgres 오류 */
function isNotEnoughGold(e: unknown): boolean {
  return isPlainObject(e) && (e as { message?: unknown }).message === 'not_enough_gold'
}

async function route(req: Request, deps: WorldDeps): Promise<Out> {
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

  const [p] = await deps.sql<{ status: string; is_admin: boolean }[]>`
    select status, is_admin from public.profiles where id = ${uid}`
  if (!p || p.status !== 'approved') return err(403, 'not_approved')

  if (typeof body.game !== 'string') return bad('game이 필요합니다')
  const gameId = body.game
  const mod = (deps.registry ?? { getWorld }).getWorld(gameId)
  if (!mod) return err(404, 'unknown_game')
  if (!p.is_admin) {
    const [h] = await deps.sql<{ hidden: boolean }[]>`
      select exists (select 1 from public.hidden_games where game_id = ${gameId}) as hidden`
    if (h.hidden) return err(404, 'unknown_game')
  }

  if (body.action === 'visit') return await visit(deps, mod.logic, uid, gameId, body.owner)
  if (body.action !== 'load' && body.action !== 'act') return bad('action은 load, act 또는 visit이어야 합니다')
  const isAct = body.action === 'act'
  const payloadJson = JSON.stringify(body.payload) ?? 'null'
  if (isAct && payloadJson.length > MAX_PAYLOAD_CHARS) {
    return bad('행동이 너무 큽니다')
  }
  let action: ActionKey | null = null
  if (isAct && body.action_id !== undefined) {
    if (typeof body.action_id !== 'string' || !UUID_RE.test(body.action_id)) return err(400, 'bad_action_id')
    action = { id: body.action_id.toLowerCase(), hash: createHash('sha256').update(payloadJson).digest('hex') }
  }

  const logic: Logic = mod.logic
  try {
    return await txOn(deps.sql)((tx) => run(tx, deps, logic, uid, gameId, isAct, body.payload, action))
  } catch (e) {
    // 게임이 ctx.gold 검사를 빠뜨렸거나 다른 지출과 겹친 경우의 마지막 안전장치. 트랜잭션은 이미 롤백됐다
    if (isNotEnoughGold(e)) return err(400, 'not_enough_gold')
    throw e
  }
}

/**
 * 다른 사용자의 세이브를 구경한다(내 섬 설계 §5.4). 잠그지도 쓰지도 않고, migrate한 상태의 publicView만 돌려준다.
 * 주인도 승인 상태여야 한다. 숨김 게임 확인은 route가 이미 했다.
 */
async function visit(deps: WorldDeps, logic: Logic, uid: string, gameId: string, owner: unknown): Promise<Out> {
  if (typeof owner !== 'string' || !UUID_RE.test(owner)) return err(400, 'bad_owner')
  if (owner.toLowerCase() === uid.toLowerCase()) return err(400, 'self')
  if (!logic.publicView) return err(400, 'no_public_view')
  const [o] = await deps.sql<{ handle: string | null }[]>`
    select handle::text as handle from public.profiles where id = ${owner} and status = 'approved'`
  if (!o) return err(404, 'no_owner')
  const [row] = await deps.sql<{ state: unknown; logic_version: number }[]>`
    select state, logic_version from public.world_saves where user_id = ${owner} and game_id = ${gameId}`
  if (!row) return err(404, 'no_save')
  if (row.logic_version > logic.version) return err(409, 'version_newer')
  const state = row.logic_version === logic.version ? row.state : logic.migrate(row.state, row.logic_version)
  return out(200, { owner: { id: owner, handle: o.handle ?? '' }, view: logic.publicView(state) })
}

/** bigint를 text로 받아 숫자로 (잔액은 2^53보다 훨씬 작다) */
async function goldMove(
  tx: Tx, uid: string, delta: number, reason: string, ref: string | null, gameId: string,
): Promise<number> {
  const [r] = await tx<{ b: string }[]>`
    select public._gold_move(${uid}::uuid, ${delta}::bigint, ${reason}, coalesce(${ref}, gen_random_uuid()::text), ${gameId})::text as b`
  return Number(r.b)
}

/** act의 중복 방지 키: action_id(소문자)와 payload JSON의 sha256 */
type ActionKey = { id: string; hash: string }

async function run(
  tx: Tx,
  deps: WorldDeps,
  logic: Logic,
  uid: string,
  gameId: string,
  isAct: boolean,
  payload: unknown,
  action: ActionKey | null,
): Promise<Out> {
  const now = deps.now()
  // 없으면 만들고(동시 요청은 여기서 한 줄로 서게 된다), 잠근다
  const created = await tx`
    insert into public.world_saves (user_id, game_id, state, logic_version)
    values (${uid}, ${gameId}, ${tx.json(logic.init())}, ${logic.version})
    on conflict (user_id, game_id) do nothing
    returning user_id`
  const [row] = await tx<{ state: unknown; logic_version: number }[]>`
    select state, logic_version from public.world_saves
     where user_id = ${uid} and game_id = ${gameId} for update`

  // 세이브 행을 잠근 뒤라 같은 action_id의 동시 요청은 여기서 줄을 서고, 뒤 요청은 앞 요청이 커밋한 응답을 본다
  if (action) {
    const [done] = await tx<{ payload_hash: string; response: Record<string, unknown> }[]>`
      select payload_hash, response from public.world_actions
       where user_id = ${uid} and game_id = ${gameId} and action_id = ${action.id}`
    if (done) return done.payload_hash === action.hash ? out(200, done.response) : err(409, 'action_id_reused')
  }

  const wallet = logic.wallet === true
  let gold = 0
  if (wallet) {
    if (isAct) {
      const [w] = await tx<{ b: string }[]>`select public._wallet_lock(${uid}::uuid)::text as b`
      gold = Number(w.b)
    } else {
      const [w] = await tx<{ b: string }[]>`
        select coalesce((select balance from public.wallets where user_id = ${uid}), 0)::text as b`
      gold = Number(w.b)
    }
  }

  // 저장이 이 코드보다 새 버전이면(배포 중 옛 인스턴스, 옛 코드로 되돌림, 옛 브랜치에서 배포) 절대 낮춰 migrate하지 않는다.
  // 낮추면 새 필드를 지우고, 지갑 게임은 이전된 골드 뒤의 수입을 잃는다. 아무것도 쓰지 않고 거절한다
  if (row.logic_version > logic.version) return err(409, 'version_newer')
  let state: unknown = row.state
  let dirty = false
  if (row.logic_version !== logic.version) {
    if (wallet && logic.legacyGold) {
      const n = logic.legacyGold(state, row.logic_version)
      if (!Number.isSafeInteger(n) || n < 0) throw new Error(`world: legacyGold must be a non-negative integer, got ${n}`)
      // 중복 방지는 장부 unique (user, 'migrate', gameId)가 맡는다
      if (n > 0) gold = await goldMove(tx, uid, n, 'migrate', gameId, gameId)
    }
    state = logic.migrate(state, row.logic_version)
    dirty = true
  }
  // 프로필 캐릭터를 다시 쓸지 비교할 기준(행동 전, migrate 뒤)
  const avatarBefore = logic.avatar && !dirty && created.length === 0 ? logic.avatar(state) : null

  // 하루 충전량(econRate): 지갑 게임 행동에만, 세이브·지갑을 잠근 뒤 같은 트랜잭션에서 읽는다
  // 같은 자리에서 마을 금고 바닥(_econ_rate_of)과 내 직접 기부 누계(donated)도 읽는다
  let econRate: number | undefined
  let donated: number | undefined
  if (isAct && wallet) {
    const [e] = await tx<{ r: string; d: string }[]>`select public._econ_rate_of(${uid}::uuid)::text as r, public._vault_given(${uid}::uuid)::text as d`
    econRate = Number(e.r)
    donated = Number(e.d)
  }

  let result: unknown = null
  let capped: { asked: number; got: number } | null = null
  if (isAct) {
    const r = logic.apply(state, payload, wallet ? { now, rng: deps.rng, gold, econRate, donated } : { now, rng: deps.rng, gold: 0 })
    if ('error' in r) {
      // 지갑 게임: 이전(migrate·지갑 이전)이 있었으면 그것만은 저장한다. 지갑 이전이 커밋된 채 세이브가 옛 버전으로
      // 남지 않게(설계 §6). 지갑이 없는 게임은 지금처럼 아무것도 저장하지 않는다
      if (dirty && wallet) {
        await writeSave(tx, uid, gameId, state, logic.version)
        if (logic.avatar) await writeAvatar(tx, uid, gameId, logic.avatar(state))
      }
      return err(400, r.error)
    }
    const delta = r.gold ?? 0
    if (delta !== 0) {
      if (!wallet) throw new Error('world: gold returned by a game without wallet')
      if (!Number.isSafeInteger(delta)) throw new Error(`world: gold must be an integer, got ${delta}`)
      const before = gold
      gold = await goldMove(tx, uid, delta, 'world', action?.id ?? null, gameId)
      if (delta > 0 && gold - before < delta) capped = { asked: delta, got: gold - before }
    }
    // 농사 기본 수입(설계 §6): 활동 한도 밖, reason farm. 장부 ref는 action_id:farm(없으면 uuid)
    const base = r.baseGold ?? 0
    if (base !== 0) {
      if (!wallet) throw new Error('world: baseGold returned by a game without wallet')
      if (!Number.isSafeInteger(base) || base < 0) throw new Error(`world: baseGold must be a non-negative integer, got ${base}`)
      gold = await goldMove(tx, uid, base, 'farm', action ? `${action.id}:farm` : null, gameId)
    }
    // 한 번뿐인 보상(업적 골드 등): 활동 한도 밖, reason reward, gold_capped와 무관. 장부 ref는 action_id:reward(없으면 uuid)
    const reward = r.rewardGold ?? 0
    if (reward !== 0) {
      if (!wallet) throw new Error('world: rewardGold returned by a game without wallet')
      if (!Number.isSafeInteger(reward) || reward < 0) throw new Error(`world: rewardGold must be a non-negative integer, got ${reward}`)
      gold = await goldMove(tx, uid, reward, 'reward', action ? `${action.id}:reward` : null, gameId)
    }
    state = r.state
    result = r.result ?? null
    dirty = true
  }

  if (dirty) await writeSave(tx, uid, gameId, state, logic.version)
  if (isAct) {
    for (const r of logic.records(state)) {
      await tx`
        insert into public.game_records (user_id, game_id, key, value, detail)
        values (${uid}, ${gameId}, ${r.key}, ${r.value}, ${r.detail ?? null})
        on conflict (user_id, game_id, key)
        do update set value = excluded.value, detail = excluded.detail, updated_at = now()`
    }
  }
  // 프로필 캐릭터(manifest avatar가 있는 게임): 기록과 같은 표에 키 AVATAR_RECORD_KEY, 값 0, detail에 문자열.
  // 세이브를 새로 만들었거나 migrate했으면(배포 뒤 첫 load) 쓰고, 그 밖에는 행동으로 문자열이 바뀐 때만 쓴다.
  if (logic.avatar) {
    const avatar = logic.avatar(state)
    if (avatarBefore === null || (isAct && avatar !== avatarBefore)) {
      await writeAvatar(tx, uid, gameId, avatar)
    }
  }
  // 밸리 투자액(밸리 경제 설계 §5.3): 요청마다 계산해 저장값보다 클 때만 올린다(줄지 않는다). 게임 id를 모른다: econInvest가 있는 게임이면 같다.
  if (logic.econInvest) {
    const invest = logic.econInvest(state)
    if (!Number.isSafeInteger(invest) || invest < 0) throw new Error(`world: econInvest must be a non-negative integer, got ${invest}`)
    await tx`
      insert into public.game_records (user_id, game_id, key, value)
      values (${uid}, ${gameId}, ${ECON_INVEST_RECORD_KEY}, ${invest})
      on conflict (user_id, game_id, key)
      do update set value = greatest(public.game_records.value, excluded.value), updated_at = now()
       where excluded.value > public.game_records.value`
  }
  // 메인 미리보기 값(메인 미리보기 설계 §6): 요청마다 계산해 저장된 detail과 다른 키만 쓴다(배포 뒤 첫 load에서도 채워진다)
  if (logic.previewData) await syncPreviewData(tx, uid, gameId, logic.previewData(state))
  let body: Record<string, unknown>
  if (!wallet) body = { view: logic.view(state, { now, gold: 0 }), result, server_now: now }
  else {
    body = { view: logic.view(state, { now, gold }), result, server_now: now, gold }
    if (capped) body.gold_capped = capped
  }
  if (action) await rememberAction(tx, uid, gameId, action, body)
  return out(200, body)
}

async function rememberAction(tx: Tx, uid: string, gameId: string, action: ActionKey, body: Record<string, unknown>) {
  await tx`
    delete from public.world_actions
     where user_id = ${uid} and created_at < now() - ${ACTION_KEEP}::interval`
  await tx`
    insert into public.world_actions (user_id, game_id, action_id, payload_hash, response)
    values (${uid}, ${gameId}, ${action.id}, ${action.hash}, ${tx.json(body as never)})`
}

async function writeSave(tx: Tx, uid: string, gameId: string, state: unknown, version: number) {
  await tx`
    update public.world_saves
       set state = ${tx.json(state as never)}, logic_version = ${version}, updated_at = now()
     where user_id = ${uid} and game_id = ${gameId}`
}

async function syncPreviewData(tx: Tx, uid: string, gameId: string, data: Record<string, string>) {
  const keys = Object.keys(data)
  if (keys.length === 0) return
  const cur = await tx<{ key: string; detail: string | null }[]>`
    select key, detail from public.game_records
     where user_id = ${uid} and game_id = ${gameId} and key = any(${keys})`
  const have = new Map(cur.map((r) => [r.key, r.detail]))
  for (const key of keys) {
    if (have.get(key) === data[key]) continue
    await tx`
      insert into public.game_records (user_id, game_id, key, value, detail)
      values (${uid}, ${gameId}, ${key}, 0, ${data[key]})
      on conflict (user_id, game_id, key)
      do update set value = excluded.value, detail = excluded.detail, updated_at = now()`
  }
}

async function writeAvatar(tx: Tx, uid: string, gameId: string, avatar: string) {
  await tx`
    insert into public.game_records (user_id, game_id, key, value, detail)
    values (${uid}, ${gameId}, ${AVATAR_RECORD_KEY}, 0, ${avatar})
    on conflict (user_id, game_id, key)
    do update set value = excluded.value, detail = excluded.detail, updated_at = now()`
}
