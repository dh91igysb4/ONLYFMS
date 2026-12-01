// turn 함수: 로그인한 사람에게 Cloudflare TURN 임시 자격(ICE 서버)을 넘긴다. 키는 서버에만 있다.
import { deepStrictEqual as assertEquals } from 'node:assert'
import { handleTurn, TURN_TTL_SEC, type TurnDeps } from './handler.ts'

const iceOk = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    {
      urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'],
      username: 'u1', credential: 'c1',
    },
  ],
}

function deps(over: Partial<TurnDeps> = {}): TurnDeps & { calls: { url: string; init: RequestInit }[] } {
  const calls: { url: string; init: RequestInit }[] = []
  return {
    calls,
    keyId: 'kid', token: 'tok', now: () => 1_000_000,
    fetch: (url, init) => { calls.push({ url: String(url), init: init ?? {} }); return Promise.resolve(new Response(JSON.stringify(iceOk), { status: 201 })) },
    ...over,
  }
}

Deno.test('signed-out callers get 401 and Cloudflare is not called', async () => {
  const d = deps()
  const r = await handleTurn(d, null)
  assertEquals(r.status, 401)
  assertEquals(d.calls.length, 0)
})

Deno.test('asks Cloudflare with the key and ttl, drops port 53 urls, returns expiry', async () => {
  const d = deps()
  const r = await handleTurn(d, 'user-1')
  assertEquals(r.status, 200)
  assertEquals(d.calls[0].url, 'https://rtc.live.cloudflare.com/v1/turn/keys/kid/credentials/generate-ice-servers')
  assertEquals((d.calls[0].init.headers as Record<string, string>).Authorization, 'Bearer tok')
  assertEquals(JSON.parse(String(d.calls[0].init.body)), { ttl: TURN_TTL_SEC })
  assertEquals(r.body, {
    ice_servers: [
      { urls: ['stun:stun.cloudflare.com:3478'] },
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u1', credential: 'c1' },
    ],
    expires_at: 1_000_000 + TURN_TTL_SEC * 1000,
  })
})

Deno.test('missing key or a Cloudflare error gives 503', async () => {
  assertEquals((await handleTurn(deps({ keyId: '' }), 'u')).status, 503)
  const bad = deps({ fetch: () => Promise.resolve(new Response('nope', { status: 500 })) })
  assertEquals((await handleTurn(bad, 'u')).status, 503)
  const thrown = deps({ fetch: () => Promise.reject(new Error('net')) })
  assertEquals((await handleTurn(thrown, 'u')).status, 503)
  const odd = deps({ fetch: () => Promise.resolve(new Response(JSON.stringify({ iceServers: 'x' }), { status: 201 })) })
  assertEquals((await handleTurn(odd, 'u')).status, 503)
})
