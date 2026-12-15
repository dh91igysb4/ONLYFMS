import { supabase, supabaseUrl, supabaseKey } from './supabase.ts'
import { getWallet, notifyGoldCapped, notifyWorldGold, setBalance } from './walletStore.ts'

export type PlayView = {
  item_id: string
  contest_id: string
  game_id: string
  options: Record<string, string>
  public_state: unknown
  finished: boolean
  score: number | null
  action_count: number
  ends_at: string
  server_now: number
  reveal?: unknown
}

/** duel Edge Function의 화면 상태 (supabase/functions/duel/handler.ts의 DuelView와 같다) */
export type DuelView = {
  match_id: string
  game_id: string
  options: Record<string, string>
  rated: boolean
  visibility: 'public' | 'invite'
  status: 'waiting' | 'active' | 'finished' | 'void'
  turn_seconds: number
  /** 판돈(한 사람이 맡긴 금액, 지갑 설계 §9). 옛 함수면 없음 = 0 */
  stake?: number
  players: { id: string; handle: string | null; rating: number }[]
  my_seat: 0 | 1 | null
  to_move: 0 | 1 | null
  action_no: number
  turn_deadline: string | null
  server_now: number
  view: unknown
  winner: 0 | 1 | null
  end_reason: string | null
  final_scores: [number, number] | null
  rating_change?: { before: number; after: number }
  /** 끝난 판돈 대국의 내 장부 기준 금액(맡김·지급·환불). 옛 함수면 없음 */
  stake_settled?: { staked: number; payout: number; refund: number }
  /** 참가자가 아닌 관전자의 화면(조작 불가, viewer = null). 옛 함수면 없음 */
  spectator?: true
}

/** duel({action:'create'})의 응답 */
export type DuelCreated = { match_id: string; invite_code: string; stake?: number }

export class ApiError extends Error {
  code: string
  status: number
  body?: unknown
  constructor(code: string, status: number, body?: unknown) {
    super(code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.body = body
  }
}

const MESSAGES: Record<string, string> = {
  handle_taken: '이미 쓰는 아이디입니다',
  appearance_invalid: '화면 설정 값이 올바르지 않습니다',
  home_layout_invalid: '홈 설정을 저장하지 못했습니다',
  handle_invalid: '아이디는 한글, 영문 소문자, 숫자, _ 로 2~16자입니다',
  handle_already_set: '아이디는 이미 정해졌습니다',
  forbidden: '권한이 없습니다',
  not_started: '아직 시작 전입니다',
  ended: '이미 끝났습니다',
  finished: '이미 끝낸 문제입니다',
  stale: '다른 화면에서 진행된 내용으로 갱신했습니다',
  version_changed: '규칙이 바뀌어 이 문제는 종료됐습니다',
  // world: 저장이 이 서버 코드보다 새 버전(배포 중이거나 옛 코드로 되돌림). 저장을 낮추지 않고 거절한다
  version_newer: '새 버전이 나왔습니다. 새로고침해 주세요',
  timeout: '제한 시간이 끝났습니다',
  not_joined: '참가한 대회가 아닙니다',
  unknown_game: '없는 게임입니다',
  visit_name_invalid: '이름을 1~20자로 적어 주세요',
  rate_limited: '잠시 뒤에 다시 해 주세요',
  not_opened: '문제를 다시 열어 주세요',
  bank_empty: '출제할 문제가 없습니다',
  unauthorized: '로그인이 필요합니다',
  not_approved: '승인된 사용자만 할 수 있습니다',
  network: '연결이 불안정합니다. 다시 시도해 주세요',
  title_invalid: '제목은 1~40자로 적어 주세요',
  start_too_soon: '시작은 지금부터 5분 뒤 이후로 정해 주세요',
  start_too_far: '시작은 30일 안으로 정해 주세요',
  duration_invalid: '제한 시간은 5~180분입니다',
  items_invalid: '문제는 모두 합쳐 1~10개로 구성해 주세요',
  game_not_allowed: '대회에 쓸 수 없는 게임이 들어 있습니다',
  official_forbidden: '공식 대회는 관리자만 만들 수 있습니다',
  not_editable: '지금은 고치거나 취소할 수 없습니다',
  invite_required: '초대 링크로만 참가할 수 있습니다',
  user_not_found: '없는 사용자입니다',
  invalid_status: '잘못된 상태입니다',
  cannot_change_self: '자기 자신은 바꿀 수 없습니다',
  contest_closed: '이미 끝났거나 취소된 대회입니다',
  invalid_action: '할 수 없는 행동입니다',
  not_your_turn: '상대 차례입니다',
  full: '이미 시작된 대국입니다',
  own_match: '내가 만든 대국입니다',
  too_many_waiting: '기다리는 대국은 3개까지 만들 수 있습니다',
  not_waiting: '이미 끝났거나 취소된 대국입니다',
  not_player: '참가한 대국이 아닙니다',
  not_found: '없는 대국입니다',
  not_enough_gold: 'JWD가 부족합니다',
  fee_invalid: '참가비를 0~41,000 JWD로 적어 주세요',
  fee_not_allowed: '숨김 게임이 든 대회는 참가비를 받을 수 없습니다',
  fee_mismatch: '참가비를 확인하고 대회 페이지에서 다시 참가해 주세요',
  fee_immutable: '참가비는 만든 뒤 바꿀 수 없습니다',
}

export function errorMessage(code: string): string {
  return MESSAGES[code] ?? `문제가 생겼습니다 (${code})`
}

// 대전에서만 다른 문구 (같은 코드를 대회 문제 풀이도 쓴다). not_due는 화면에 띄우지 않는다.
const DUEL_MESSAGES: Record<string, string> = {
  stale: '화면을 새로 맞췄습니다',
  version_changed: '규칙이 바뀌어 이 대국은 무효가 됐습니다',
  finished: '이미 끝난 대국입니다',
  not_due: '',
  stake_mismatch: '판돈이 바뀌었습니다. 다시 확인해 주세요',
  invalid_stake: '판돈을 다시 적어 주세요',
  prepare_failed: '판을 준비하지 못했습니다. 잠시 뒤 다시 해 주세요',
}

export function duelErrorMessage(code: string): string {
  return DUEL_MESSAGES[code] ?? errorMessage(code)
}

/**
 * 거절된 대전 행동(invalid_action의 message, 같은 화면은 logic.apply의 error)의 화면 문구.
 * 로직이 한국어 문장으로 돌려준 이유는 그대로, 영문 코드(`^[a-z0-9_]+$`)나 그 밖의 값은 일반 문구로 바꾼다(DuelLogic.apply 계약).
 */
export function duelActionMessage(message: unknown): string {
  if (typeof message === 'string' && message !== '' && message.length <= 200 && !/^[a-z0-9_]+$/.test(message)) return message
  return duelErrorMessage('invalid_action')
}

// ------------------------------------------------------------------ 승인 취소 알림 (설계 §11)
// 승인이 취소된 사용자의 요청은 거부된다. 그때 AuthProvider가 프로필을 다시 읽어 가드가 /welcome으로 보내게 한다.
// play는 403 not_approved를, SQL 함수는 승인 사용자가 아니면 forbidden을 돌려준다.
type DeniedListener = (code: string) => void
const deniedListeners = new Set<DeniedListener>()

export function onAccessDenied(fn: DeniedListener): () => void {
  deniedListeners.add(fn)
  return () => { deniedListeners.delete(fn) }
}

function notifyDenied(e: ApiError): ApiError {
  if (e.code === 'not_approved' || e.code === 'forbidden') {
    for (const fn of deniedListeners) {
      try { fn(e.code) } catch { /* 알림 실패는 원래 오류를 가리지 않는다 */ }
    }
  }
  return e
}

const NETWORK_RE = /Failed to fetch|NetworkError|Load failed|fetch failed/i

function rpcError(e: { message: string; code?: string; status?: number; details?: string | null }): ApiError {
  // supabase.rpc는 fetch 실패를 throw하지 않고 code 없는 error로 돌려준다.
  if (!e.code || e.status === 0 || NETWORK_RE.test(e.message)) return new ApiError('network', 0)
  // DETAIL은 body.details로 넘긴다 (fee_mismatch가 지금 참가비를 싣는다)
  if (e.code === 'P0001') return new ApiError(e.message, 400, e.details ? { details: e.details } : undefined)
  if (e.code === '42501') return new ApiError('forbidden', 403)
  return new ApiError('unknown', 400)
}

export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  let res: { data: unknown; error: { message: string; code?: string; details?: string | null } | null }
  try {
    res = (await supabase.rpc(name, args)) as typeof res
  } catch {
    throw new ApiError('network', 0)
  }
  if (res.error) throw notifyDenied(rpcError(res.error))
  return res.data as T
}

async function callFunction(name: string, body: Record<string, unknown>): Promise<unknown> {
  let res: Response
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    res = await fetch(`${supabaseUrl}/functions/v1/${name}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: supabaseKey,
        authorization: `Bearer ${token ?? supabaseKey}`,
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new ApiError('network', 0)
  }
  let json: unknown = null
  try {
    json = await res.json()
  } catch {
    json = null
  }
  if (!res.ok) {
    const code = (json as { error?: string } | null)?.error ?? 'unknown'
    throw notifyDenied(new ApiError(code, res.status, json))
  }
  return json
}

export async function play(body: Record<string, unknown>): Promise<PlayView> {
  return (await callFunction('play', body)) as PlayView
}

/** 1대1 대전 요청. 409 본문(최신 `view` 포함)은 ApiError.body로 온다. create는 DuelCreated를 돌려준다. */
export async function duel<T = DuelView>(body: Record<string, unknown>): Promise<T> {
  return (await callFunction('duel', body)) as T
}

/** 멀티 방 응답 (supabase/functions/multi/handler.ts buildView). 판 상태는 로직 view만 온다 */
/** ready: 고르기 단계에서 준비함. selecting: 이번 고르기 단계에 든 사람. pick: 고른 값(레이싱은 차 id) */
export type MultiMember = { id: string; handle: string | null; ready: boolean; host: boolean; selecting?: boolean; pick?: string | null }
export type MultiRoundView = {
  id: string
  round_no: number
  status: 'active' | 'finished' | 'void'
  stake: number
  options: Record<string, string>
  logic_version: number
  /** 서버 시각(ms) */
  start_at: number
  deadline: number
  my_seat: number | null
  reported: number[]
  view: unknown
  /** 좌석 순서. ticks: 완주 틱(미완주·진행 중 null), gold: 끝난 판에서 받은 JWD(지급 + 환불) */
  players: { id: string; handle: string | null; ticks: number | null; gold: number }[]
}
export type MultiRoomView = {
  room: {
    id: string
    game_id: string
    /** 초대 코드(멤버에게만) */
    code: string | null
    host: string | null
    visibility: 'public' | 'invite'
    options: Record<string, string>
    stake: number
    status: 'lobby' | 'select' | 'racing' | 'closed'
    round_no: number
    max_players: number
    /** 고르기 마감(서버 시각 ms, 고르기 단계에서만) */
    pick_deadline?: number | null
  }
  members: MultiMember[]
  member: boolean
  round: MultiRoundView | null
  server_now: number
}
export type MultiRoomItem = {
  id: string; game_id: string; stake: number; status: string; options: Record<string, string>
  host: string | null; count: number; max_players: number
}
export type MultiList = { rooms: MultiRoomItem[]; my_room: string | null }

/** 직접 연결용 Cloudflare TURN 임시 자격(Edge Function turn). { ice_servers, expires_at } */
export async function turnCredentials(): Promise<unknown> {
  return callFunction('turn', {})
}

export async function multi<T = MultiRoomView>(body: Record<string, unknown>): Promise<T> {
  return (await callFunction('multi', body)) as T
}

const MULTI_MESSAGES: Record<string, string> = {
  room_not_found: '없거나 닫힌 방입니다. 10분 동안 레이스가 없으면 방이 닫힙니다',
  room_full: '방이 꽉 찼습니다',
  not_host: '방장만 할 수 있습니다',
  not_ready: '방장을 포함해 2명 이상 준비해야 시작할 수 있습니다',
  not_enough_players: '2명 이상 모여야 시작할 수 있습니다',
  not_selecting: '이번 판에는 참가하지 않습니다. 다음 판을 기다려 주세요',
  no_pick: '먼저 차를 골라 주세요',
  pick_fixed: '이 방은 차가 정해져 있습니다',
  already_ready: '준비를 풀어야 바꿀 수 있습니다',
  not_enough_gold: 'JWD가 부족합니다',
  bad_state: '지금은 할 수 없습니다',
  not_member: '방에 들어와 있지 않습니다',
  not_player: '이 판에 참가하지 않았습니다',
  init_failed: '판을 준비하지 못했습니다. 잠시 뒤 다시 해 주세요',
  version_changed: '규칙이 바뀌어 이 판은 무효가 됐습니다',
  invalid_report: '결과를 보내지 못했습니다',
  stake_mismatch: '판돈이 바뀌었습니다. 다시 확인해 주세요',
  invalid_stake: '판돈을 다시 적어 주세요',
}

export function multiErrorMessage(code: string): string {
  return MULTI_MESSAGES[code] ?? errorMessage(code)
}

/**
 * 지속형(world) 게임의 응답 (supabase/functions/world/handler.ts). result는 방금 행동의 결과, 불러오기에는 null.
 * gold(지갑 잔액)·gold_capped(활동 한도를 넘어 줄었을 때)는 플랫폼 필드로,
 * 지갑을 쓰는 게임(WorldLogic.wallet)만 보낸다(설계 §6).
 */
export type WorldView<V = unknown, R = unknown> = {
  view: V
  result: R | null
  server_now: number
  gold?: number
  gold_capped?: { asked: number; got: number }
}

export type WorldPlayer = { id: string; handle: string; avatar: string | null }
/** 그 게임에 기록 키 key가 있는 다른 승인 사용자(내 섬 설계 §5.4, RPC world_players). 숨김 게임은 관리자만 */
export async function worldPlayers(game: string, key: string): Promise<WorldPlayer[]> {
  return (await rpc<WorldPlayer[] | null>('world_players', { p_game: game, p_key: key })) ?? []
}

/** 다른 사용자의 지속형 게임 세이브 구경(내 섬 설계 §5.4): 게임이 정한 공개 값(publicView)만 받는다. 세이브는 바뀌지 않는다 */
export async function worldVisit<V = unknown>(game: string, owner: string): Promise<{ owner: { id: string; handle: string }; view: V }> {
  return (await callFunction('world', { game, action: 'visit', owner })) as { owner: { id: string; handle: string }; view: V }
}

/** world 행동 재시도 간격(ms). 응답을 못 받았거나(network) 5xx일 때만, 같은 action_id로 다시 보낸다 */
export const WORLD_RETRY_MS = [300, 1000]
const retryable = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * 지속형 게임 요청: 저장 불러오기(load) 또는 행동(act).
 * 행동마다 action_id(UUID)를 붙인다. 서버는 같은 id·같은 payload를 한 번만 처리하므로(낚시 경제 설계 2026-11-27 §4.1)
 * 응답을 잃었을 때 다시 보내도 두 번 반영되지 않는다.
 */
export async function world<V = unknown, R = unknown>(
  body: { game: string; action: 'load' } | { game: string; action: 'act'; payload: unknown },
): Promise<WorldView<V, R>> {
  const send: Record<string, unknown> = body.action === 'act' ? { ...body, action_id: crypto.randomUUID() } : body
  let res: WorldView<V, R>
  for (let i = 0; ; i++) {
    try {
      res = (await callFunction('world', send)) as WorldView<V, R>
      break
    } catch (e) {
      if (body.action !== 'act' || i >= WORLD_RETRY_MS.length || !retryable(e)) throw e
      await wait(WORLD_RETRY_MS[i])
    }
  }
  // 지갑을 쓰는 게임은 최상위 gold(잔액)를 보낸다. 헤더 배지가 추가 요청 없이 갱신된다
  const before = getWallet().balance
  const hasGold = typeof res?.gold === 'number' && Number.isFinite(res.gold)
  if (hasGold) setBalance(res.gold!)
  const c = res?.gold_capped
  const capped = !!c && typeof c.asked === 'number' && typeof c.got === 'number'
  if (capped) notifyGoldCapped({ asked: c!.asked, got: c!.got })
  // 잔액이 바뀌었으면(이미 알던 잔액에서) 활동 한도·투자액도 바뀌었을 수 있다. 다시 읽기는 WorldPage가 한다
  if (capped || (hasGold && before !== null && res.gold !== before)) notifyWorldGold()
  return res
}
