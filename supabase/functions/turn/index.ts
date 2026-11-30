// Edge Function `turn` 진입점: JWT 확인(supabase-js), CORS, Cloudflare TURN 키(시크릿 TURN_KEY_ID·TURN_KEY_API_TOKEN).
import { createClient } from '@supabase/supabase-js'
import { handleTurn } from './handler.ts'

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function firstKey(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const keys = JSON.parse(raw) as Record<string, string>
    return keys.default ?? Object.values(keys)[0] ?? null
  } catch {
    return null
  }
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? firstKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')) ?? ''
const supabase = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } })

async function getUserId(req: Request): Promise<string | null> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')
  if (!m) return null
  const { data, error } = await supabase.auth.getUser(m[1])
  return error || !data.user ? null : data.user.id
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405, headers: CORS })
  const out = await handleTurn({
    keyId: Deno.env.get('TURN_KEY_ID') ?? '',
    token: Deno.env.get('TURN_KEY_API_TOKEN') ?? '',
    now: () => Date.now(),
    fetch: (u, i) => fetch(u, i),
  }, await getUserId(req))
  return new Response(JSON.stringify(out.body), { status: out.status, headers: { ...CORS, 'Content-Type': 'application/json' } })
})
