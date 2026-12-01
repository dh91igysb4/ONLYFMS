// Edge Function `turn`: 로그인한 사람에게 Cloudflare Realtime TURN 임시 자격을 넘긴다(직접 연결이 안 되는 망을 위해).
// TURN 키(TURN_KEY_ID·TURN_KEY_API_TOKEN)는 오래 쓰는 비밀이라 서버에만 둔다. 화면은 받은 iceServers로 RTCPeerConnection을 만든다.

/** 자격 유효 시간(s). 한 판보다 넉넉하게 */
export const TURN_TTL_SEC = 6 * 60 * 60

export type IceServer = { urls: string[]; username?: string; credential?: string }
export type TurnDeps = {
  keyId: string
  token: string
  now(): number
  fetch(url: string, init?: RequestInit): Promise<Response>
}
export type TurnOut = { status: number; body: unknown }

/** 브라우저는 53번 포트를 막아 그 주소는 시간만 끈다(Cloudflare 안내) */
const usable = (u: string) => !/:53(\?|$)/.test(u)

function parse(raw: unknown): IceServer[] | null {
  const list = (raw as { iceServers?: unknown } | null)?.iceServers
  if (!Array.isArray(list)) return null
  const out: IceServer[] = []
  for (const s of list) {
    if (typeof s !== 'object' || s === null) return null
    const x = s as { urls?: unknown; username?: unknown; credential?: unknown }
    const urls = (Array.isArray(x.urls) ? x.urls : [x.urls]).filter((u): u is string => typeof u === 'string').filter(usable)
    if (urls.length === 0) continue
    const e: IceServer = { urls }
    if (typeof x.username === 'string') e.username = x.username
    if (typeof x.credential === 'string') e.credential = x.credential
    out.push(e)
  }
  return out.length > 0 ? out : null
}

export async function handleTurn(d: TurnDeps, userId: string | null): Promise<TurnOut> {
  if (!userId) return { status: 401, body: { error: 'unauthorized' } }
  if (!d.keyId || !d.token) return { status: 503, body: { error: 'turn_unavailable' } }
  try {
    const res = await d.fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(d.keyId)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${d.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TURN_TTL_SEC }),
    })
    if (!res.ok) {
      console.error('turn: cloudflare', res.status)
      return { status: 503, body: { error: 'turn_unavailable' } }
    }
    const ice = parse(await res.json())
    if (!ice) return { status: 503, body: { error: 'turn_unavailable' } }
    return { status: 200, body: { ice_servers: ice, expires_at: d.now() + TURN_TTL_SEC * 1000 } }
  } catch (e) {
    console.error('turn: request failed', e)
    return { status: 503, body: { error: 'turn_unavailable' } }
  }
}
