// ICE 서버(2026-11-30): turn 함수가 준 TURN 임시 자격을 만료 전까지 쓰고, 없거나 실패하면 STUN만
import { beforeEach, expect, test, vi } from 'vitest'
import { FALLBACK_ICE, currentIce, prefetchIce, resetIce } from './ice.ts'

const turn = [{ urls: ['stun:stun.cloudflare.com:3478'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'c' }]
beforeEach(() => resetIce())

test('before anything is fetched, STUN only', () => {
  expect(currentIce(0)).toEqual(FALLBACK_ICE)
})

test('fetched credentials are used until shortly before they expire, then refetched', async () => {
  const fetcher = vi.fn().mockResolvedValue({ ice_servers: turn, expires_at: 10 * 60 * 60 * 1000 })
  await prefetchIce(fetcher, 0)
  expect(currentIce(1000)).toEqual(turn)
  await prefetchIce(fetcher, 1000)
  expect(fetcher).toHaveBeenCalledTimes(1)
  // 만료 10분 전부터는 옛 자격을 쓰지 않고 다시 받는다
  const late = 10 * 60 * 60 * 1000 - 5 * 60 * 1000
  expect(currentIce(late)).toEqual(FALLBACK_ICE)
  await prefetchIce(fetcher, late)
  expect(fetcher).toHaveBeenCalledTimes(2)
})

test('concurrent prefetches share one request', async () => {
  let resolve!: (v: unknown) => void
  const fetcher = vi.fn().mockReturnValue(new Promise((r) => { resolve = r }))
  const a = prefetchIce(fetcher, 0)
  const b = prefetchIce(fetcher, 0)
  resolve({ ice_servers: turn, expires_at: 3_600_000 })
  await Promise.all([a, b])
  expect(fetcher).toHaveBeenCalledTimes(1)
})

test('a failed or malformed answer keeps STUN and waits a minute before trying again', async () => {
  const bad = vi.fn().mockRejectedValue(new Error('503'))
  await prefetchIce(bad, 0)
  expect(currentIce(0)).toEqual(FALLBACK_ICE)
  await prefetchIce(bad, 30_000)
  expect(bad).toHaveBeenCalledTimes(1)
  await prefetchIce(bad, 61_000)
  expect(bad).toHaveBeenCalledTimes(2)
  resetIce()
  await prefetchIce(vi.fn().mockResolvedValue({ ice_servers: 'x', expires_at: 1 }), 0)
  expect(currentIce(0)).toEqual(FALLBACK_ICE)
})
