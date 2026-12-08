// 마을 금고 데이터 계층(설계 2026-12-05-village-vault-design.md). RPC vault_view·vault_donate 결과를 화면용으로 해석한다.
// 모양이 틀리면 null(금고 값을 못 받은 화면은 "불러오지 못했습니다"), 숫자가 아닌 칸·음수·문자열이 아닌 이름은 그 줄만 버린다.
import { ApiError, rpc } from '../../lib/api.ts'

export type VaultRank = { handle: string; gift: number; auto: number; avatar: string | null }
export type VaultStageDone = { stage: number; doneAt: string; closer: string | null; names: { handle: string; gift: number; auto: number }[] }
export type VaultView = {
  total: number
  stage: number
  floor: number
  next: { stage: number; need: number; left: number } | null
  me: { gift: number; auto: number }
  ranks: VaultRank[]
  top: { handle: string; sum: number; avatar: string | null } | null
  stages: VaultStageDone[]
}

export const EMPTY_VAULT: VaultView = { total: 0, stage: 0, floor: 0, next: null, me: { gift: 0, auto: 0 }, ranks: [], top: null, stages: [] }

/** 프로필이 지워진 사람(handle null) 표시 */
const UNKNOWN = '알 수 없음'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null)
/** 음수가 아닌 수 */
const amt = (v: unknown): number | null => {
  const n = num(v)
  return n !== null && n >= 0 ? n : null
}
/** handle: 문자열이면 그대로, null이면 '알 수 없음', 그 밖은 undefined(그 줄을 버린다) */
const handleOf = (v: unknown): string | undefined => (typeof v === 'string' ? v : v === null ? UNKNOWN : undefined)

function parseRank(x: unknown): VaultRank | null {
  if (!isObj(x)) return null
  const handle = handleOf(x.handle)
  const gift = amt(x.gift)
  const auto = amt(x.auto)
  if (handle === undefined || gift === null || auto === null) return null
  return { handle, gift, auto, avatar: str(x.avatar) }
}

function parseName(x: unknown): { handle: string; gift: number; auto: number } | null {
  const r = parseRank(x)
  return r ? { handle: r.handle, gift: r.gift, auto: r.auto } : null
}

function parseStageDone(x: unknown): VaultStageDone | null {
  if (!isObj(x)) return null
  const stage = amt(x.stage)
  const doneAt = str(x.done_at)
  if (stage === null || doneAt === null || !Array.isArray(x.names)) return null
  const closer = x.closer === null || x.closer === undefined ? null : handleOf(x.closer)
  if (closer === undefined) return null
  return { stage, doneAt, closer, names: x.names.map(parseName).filter((n): n is NonNullable<typeof n> => n !== null) }
}

export function parseVault(raw: unknown): VaultView | null {
  if (!isObj(raw)) return null
  const total = amt(raw.total)
  const stage = amt(raw.stage)
  const floor = amt(raw.floor)
  if (total === null || stage === null || floor === null) return null
  if (!isObj(raw.me)) return null
  const gift = amt(raw.me.gift)
  const auto = amt(raw.me.auto)
  if (gift === null || auto === null) return null

  let next: VaultView['next'] = null
  if (isObj(raw.next)) {
    const ns = amt(raw.next.stage)
    const need = amt(raw.next.need)
    const left = amt(raw.next.left)
    if (ns === null || need === null || left === null) return null
    next = { stage: ns, need, left }
  }

  let top: VaultView['top'] = null
  if (isObj(raw.top)) {
    const handle = handleOf(raw.top.handle)
    const sum = amt(raw.top.sum)
    if (handle !== undefined && sum !== null) top = { handle, sum, avatar: str(raw.top.avatar) }
  }

  const ranks = (Array.isArray(raw.ranks) ? raw.ranks : []).map(parseRank).filter((r): r is VaultRank => r !== null)
  const stages = (Array.isArray(raw.stages) ? raw.stages : []).map(parseStageDone).filter((s): s is VaultStageDone => s !== null)
  return { total, stage, floor, next, me: { gift, auto }, ranks, top, stages }
}

/** 금고를 불러온다. avatarGame: 얼굴로 쓸 캐릭터 기록의 게임(없으면 null). 실패하면 null */
export async function loadVault(avatarGame: string | null): Promise<VaultView | null> {
  try {
    return parseVault(await rpc<unknown>('vault_view', { p_avatar_game: avatarGame }))
  } catch {
    return null
  }
}

export type DonateResult = { ok: true; view: VaultView; balance: number } | { ok: false; error: string }

/**
 * 기부한다. 호출마다 새 p_ref를 만들고, 네트워크 오류면 같은 ref로 한 번만 다시 보낸다(서버가 같은 ref를 한 번만 처리한다).
 * 서버 거절은 다시 보내지 않고 코드(bad_amount·bad_ref·not_enough_gold…)를 돌려준다.
 */
export async function donate(amount: number): Promise<DonateResult> {
  const ref = crypto.randomUUID()
  const call = () => rpc<unknown>('vault_donate', { p_amount: amount, p_ref: ref })
  let raw: unknown
  try {
    try {
      raw = await call()
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'network')) throw e
      raw = await call()
    }
  } catch (e) {
    return { ok: false, error: e instanceof ApiError ? e.code : 'unknown' }
  }
  const view = parseVault(raw)
  const balance = isObj(raw) ? amt(raw.balance) : null
  if (!view || balance === null) return { ok: false, error: 'bad_response' }
  return { ok: true, view, balance }
}
