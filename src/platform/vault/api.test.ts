import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: { rpc: vi.fn() }, supabaseUrl: 'x', supabaseKey: 'k' }))

import { supabase } from '../../lib/supabase.ts'
import { donate, EMPTY_VAULT, loadVault, parseVault } from './api.ts'

const rpcMock = supabase.rpc as unknown as ReturnType<typeof vi.fn>

const ok = {
  total: 5, stage: 0, floor: 0, next: { stage: 1, need: 600000, left: 599995 }, me: { gift: 5, auto: 0 },
  ranks: [{ handle: 'a', gift: 5, auto: 0, avatar: null }], top: { handle: 'a', sum: 5, avatar: null }, stages: [],
}

beforeEach(() => rpcMock.mockReset())

describe('parseVault', () => {
  it('모양이 맞으면 그대로, 틀리면 null', () => {
    expect(parseVault(ok)).toMatchObject({ total: 5, ranks: [{ handle: 'a' }] })
    for (const bad of [null, 'x', {}, { total: -1 }, { total: 1, stage: 'a' }]) expect(parseVault(bad)).toBeNull()
  })
  it('이상한 순위 줄은 버리고 나머지는 살린다', () => {
    const v = parseVault({ ...ok, ranks: [{ handle: 'a', gift: 1, auto: 0, avatar: null }, { handle: 3 }, null] })!
    expect(v.ranks.map((r) => r.handle)).toEqual(['a'])
  })
  it('handle null은 알 수 없음으로 살리고, 음수·숫자 아닌 금액은 버린다', () => {
    const v = parseVault({
      ...ok,
      ranks: [{ handle: null, gift: 2, auto: 1, avatar: 'AV' }, { handle: 'b', gift: -1, auto: 0 }, { handle: 'c', gift: 'x', auto: 0 }],
      top: { handle: null, sum: 3, avatar: null },
    })!
    expect(v.ranks).toEqual([{ handle: '알 수 없음', gift: 2, auto: 1, avatar: 'AV' }])
    expect(v.top).toEqual({ handle: '알 수 없음', sum: 3, avatar: null })
  })
  it('stages: done_at → doneAt, closer null 허용, 이름 줄 정리', () => {
    const v = parseVault({
      ...ok, next: null,
      stages: [
        { stage: 1, done_at: '2026-12-05T00:00:00Z', closer: null, names: [{ handle: 'a', gift: 1, auto: 0 }, { handle: 5 }] },
        { stage: 2, done_at: 7, closer: 'a', names: [] },
      ],
    })!
    expect(v.next).toBeNull()
    expect(v.stages).toEqual([{ stage: 1, doneAt: '2026-12-05T00:00:00Z', closer: null, names: [{ handle: 'a', gift: 1, auto: 0 }] }])
  })
  it('top 없음, EMPTY_VAULT는 0단계', () => {
    expect(parseVault({ ...ok, top: null })!.top).toBeNull()
    expect(EMPTY_VAULT).toMatchObject({ stage: 0, ranks: [], stages: [], top: null })
  })
})

describe('loadVault', () => {
  it('RPC 이름·인자, 실패하면 null', async () => {
    rpcMock.mockResolvedValueOnce({ data: ok, error: null })
    expect(await loadVault('fishing')).toMatchObject({ total: 5 })
    expect(rpcMock).toHaveBeenCalledWith('vault_view', { p_avatar_game: 'fishing' })
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'x', code: '42P01' } })
    expect(await loadVault(null)).toBeNull()
    rpcMock.mockResolvedValueOnce({ data: { nope: 1 }, error: null })
    expect(await loadVault(null)).toBeNull()
  })
})

describe('donate', () => {
  it('기부: 네트워크 오류면 같은 ref로 한 번만 다시 보낸다', async () => {
    rpcMock.mockRejectedValueOnce(new Error('offline'))
    rpcMock.mockResolvedValueOnce({ data: { ...ok, balance: 900 }, error: null })
    const r = await donate(2000)
    expect(r).toMatchObject({ ok: true, balance: 900 })
    expect(rpcMock).toHaveBeenCalledTimes(2)
    const [a, b] = rpcMock.mock.calls
    expect(a[1].p_ref).toBe(b[1].p_ref)
    expect(a[1]).toMatchObject({ p_amount: 2000 })
  })
  it('기부: 네트워크 오류가 두 번이면 network로 끝낸다(호출 2번)', async () => {
    rpcMock.mockRejectedValueOnce(new Error('offline'))
    rpcMock.mockRejectedValueOnce(new Error('offline'))
    const r = await donate(2000)
    expect(r).toEqual({ ok: false, error: 'network' })
    expect(rpcMock.mock.calls.length).toBe(2)
  })
  it('기부: 서버 거절은 다시 보내지 않고 코드를 돌려준다', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'not_enough_gold', code: 'P0001' } })
    expect(await donate(2000)).toEqual({ ok: false, error: 'not_enough_gold' })
    expect(rpcMock).toHaveBeenCalledTimes(1)
  })
  it('기부: 호출마다 다른 ref, 응답 모양이 틀리면 거절', async () => {
    rpcMock.mockResolvedValue({ data: { ...ok, balance: 1 }, error: null })
    await donate(1000)
    await donate(1000)
    expect(rpcMock.mock.calls[0][1].p_ref).not.toBe(rpcMock.mock.calls[1][1].p_ref)
    rpcMock.mockReset()
    rpcMock.mockResolvedValueOnce({ data: { ...ok }, error: null })
    expect(await donate(1000)).toEqual({ ok: false, error: 'bad_response' })
  })
})
