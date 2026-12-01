// 직접 연결(WebRTC)용 ICE 서버(2026-11-30). turn 함수가 준 Cloudflare TURN 임시 자격을 만료 전까지 쓴다.
// TURN이 있으면 휴대폰 통신사 망처럼 직접 연결이 안 되는 곳에서도 Supabase 대체 경로 대신 TURN을 거쳐 이어진다.
// 받기 전이거나 실패하면 STUN만 쓴다(지금까지와 같다). 순수 저장소: 받아 오는 함수는 부르는 쪽이 넘긴다.

export type IceServer = { urls: string[]; username?: string; credential?: string }

export const FALLBACK_ICE: IceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]
/** 만료 이만큼 전부터는 옛 자격을 쓰지 않고 다시 받는다(ms) */
const REFRESH_BEFORE_MS = 10 * 60 * 1000
/** 실패하면 이만큼 뒤에 다시(ms) */
const RETRY_MS = 60 * 1000

let cache: { servers: IceServer[]; expiresAt: number } | null = null
let inflight: Promise<void> | null = null
let failedAt = -Infinity

const fresh = (now: number) => cache !== null && cache.expiresAt - REFRESH_BEFORE_MS > now

export function currentIce(now = Date.now()): IceServer[] {
  return fresh(now) ? cache!.servers : FALLBACK_ICE
}

function valid(v: unknown): { servers: IceServer[]; expiresAt: number } | null {
  const x = v as { ice_servers?: unknown; expires_at?: unknown } | null
  if (!x || !Array.isArray(x.ice_servers) || typeof x.expires_at !== 'number') return null
  const servers = x.ice_servers.filter((s): s is IceServer =>
    typeof s === 'object' && s !== null && Array.isArray((s as IceServer).urls) && (s as IceServer).urls.every((u) => typeof u === 'string'))
  return servers.length > 0 ? { servers, expiresAt: x.expires_at } : null
}

/** 자격이 없거나 곧 만료되면 받아 둔다. 실패는 삼키고 STUN만 쓴다 */
export function prefetchIce(fetcher: () => Promise<unknown>, now = Date.now()): Promise<void> {
  if (fresh(now)) return Promise.resolve()
  if (inflight) return inflight
  if (now - failedAt < RETRY_MS) return Promise.resolve()
  inflight = fetcher()
    .then((v) => {
      const c = valid(v)
      if (c) cache = c
      else failedAt = now
    })
    .catch(() => { failedAt = now })
    .finally(() => { inflight = null })
  return inflight
}

/** 시험용 */
export function resetIce(): void {
  cache = null
  inflight = null
  failedAt = -Infinity
}
