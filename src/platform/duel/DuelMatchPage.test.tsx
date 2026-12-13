import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ReactNode } from 'react'

// ---- 가짜 Realtime 채널
type Handler = () => void
let broadcastHandler: Handler | null = null
let presenceHandler: Handler | null = null
let presence: Record<string, { s?: unknown }[]> = {}
const tracked: unknown[] = []
let subscribeStatus = 'SUBSCRIBED'
let channelThrows = false
const removeChannel = vi.fn()
const channelMock = vi.fn((name: string) => {
  if (channelThrows) throw new Error('realtime unavailable')
  const ch = {
    name,
    on: vi.fn((type: string, _filter: unknown, cb: Handler) => {
      if (type === 'presence') presenceHandler = cb
      else broadcastHandler = cb
      return ch
    }),
    subscribe: vi.fn((cb?: (s: string) => void) => { cb?.(subscribeStatus); return ch }),
    presenceState: () => presence,
    track: vi.fn((p: unknown) => { tracked.push(p); return Promise.resolve('ok') }),
  }
  return ch
})
vi.mock('../../lib/supabase.ts', () => ({
  supabase: { channel: (n: string) => channelMock(n), removeChannel: (c: unknown) => removeChannel(c) },
  supabaseUrl: 'http://x',
  supabaseKey: 'k',
}))

const duelMock = vi.fn()
const rpcMock = vi.fn()
vi.mock('../../lib/api.ts', async (orig) => ({
  ...(await orig<typeof import('../../lib/api.ts')>()),
  duel: (...a: unknown[]) => duelMock(...a),
  rpc: (...a: unknown[]) => rpcMock(...a),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: 'u1', handle: 'kane', status: 'approved', is_admin: true } }),
}))

// ---- 등록부: 테스트용 실시간 대전(realtime-duel)을 끼운다
vi.mock('../../games/index.ts', async (orig) =>
  (await import('../../test-fixtures/duel.ts')).withRealtimeDuel(await orig<typeof import('../../games/index.ts')>()))

// ---- 가짜 실시간 연결
type FakeLink = { close: ReturnType<typeof vi.fn>; status(): string; send(): void; onMessage(): () => void; onStatus(): () => void }
const links: FakeLink[] = []
const openLinkMock = vi.fn((o: { matchId: string; mySeat: number; channel: unknown }) => {
  void o
  const l: FakeLink = { close: vi.fn(), status: () => 'connecting', send: () => {}, onMessage: () => () => {}, onStatus: () => () => {} }
  links.push(l)
  return l
})
vi.mock('./realtime/peer.ts', async (orig) => ({
  ...(await orig<typeof import('./realtime/peer.ts')>()),
  openLink: (o: { matchId: string; mySeat: number; channel: unknown }) => openLinkMock(o),
}))

// ---- 가짜 실시간 화면: 받은 props를 기록한다
type RtProps = {
  view?: unknown
  mode: string; matchId?: string; mySeat?: number; names?: [string, string]; startAt?: number
  link?: FakeLink; result?: { winner: number | null; void: boolean; scores: [number, number] | null } | null
  report?(r: unknown): void; serverNow?(): number; rated?: boolean
}
let rtProps: RtProps | null = null
function FakeRealtime(p: RtProps) {
  rtProps = p
  return <div>실시간 화면 {p.result ? (p.result.void ? '무효' : `승자 ${String(p.result.winner)}`) : '진행'}</div>
}

// ---- 가짜 게임 화면
let boardMissing = false
vi.mock('../../games/ui.ts', () => ({
  getRealtimeComponent: (id: string) => (id === 'realtime-duel' ? FakeRealtime : undefined),
  getDuelComponent: (id: string) =>
    id === 'realtime-duel' ? undefined :
    boardMissing
      ? undefined
      : (p: { onAction(a: unknown): void; toMove: number | null; error?: string | null; header?: ReactNode; footer?: ReactNode }) => (
          // 실제 화면처럼 플랫폼 머리(선수·차례·결과)는 맨 앞, 꼬리(기권)는 맨 뒤에 그린다
          <div>
            {p.header}
            {p.error && <p role="alert">{p.error}</p>}
            <p>보드 {String(p.toMove)}</p>
            <button onClick={() => p.onAction({ type: 'roll', keep: [] })}>둔다</button>
            {p.footer}
          </div>
        ),
}))

const refreshMock = vi.fn(async () => {})
vi.mock('../wallet/useWallet.ts', async (orig) => ({
  ...(await orig<typeof import('../wallet/useWallet.ts')>()),
  refreshWallet: () => refreshMock(),
}))

import { ApiError, type DuelView } from '../../lib/api.ts'
import { resetServerTime } from '../../lib/serverTime.ts'
import { DuelMatchPage } from './DuelMatchPage.tsx'

function dv(over: Partial<DuelView> = {}): DuelView {
  return {
    match_id: 'm1', game_id: 'yacht', options: {}, rated: true, visibility: 'public', status: 'active',
    turn_seconds: 60,
    players: [{ id: 'u1', handle: 'kane', rating: 1000 }, { id: 'u2', handle: 'son', rating: 1010 }],
    my_seat: 0, to_move: 0, action_no: 0,
    turn_deadline: new Date(Date.now() + 60_000).toISOString(), server_now: Date.now(),
    view: {}, winner: null, end_reason: null, final_scores: null, ...over,
  }
}

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

let nav: NavigateFunction | null = null
function Nav() {
  nav = useNavigate()
  return null
}

function renderAt(path = '/duel/m1', state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <Routes>
        <Route path="/duel/:id" element={<DuelMatchPage />} />
        <Route path="*" element={<p>다른 화면</p>} />
      </Routes>
      <Where />
      <Nav />
    </MemoryRouter>,
  )
}

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const calls = (action: string) => duelMock.mock.calls.filter((c) => (c[0] as { action: string }).action === action)

let current: DuelView
beforeEach(() => {
  vi.useFakeTimers()
  resetServerTime()
  duelMock.mockReset()
  rpcMock.mockReset()
  removeChannel.mockClear()
  channelMock.mockClear()
  broadcastHandler = null
  presenceHandler = null
  presence = {}
  tracked.length = 0
  subscribeStatus = 'SUBSCRIBED'
  channelThrows = false
  boardMissing = false
  refreshMock.mockClear()
  links.length = 0
  openLinkMock.mockClear()
  rtProps = null
  current = dv()
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'view') return current
    throw new Error(`unexpected ${b.action}`)
  })
})
afterEach(() => { vi.useRealTimers() })

test('match_my_turn_only', async () => {
  current = dv({ to_move: 1 })
  renderAt()
  await flush()
  expect(screen.getByText('상대 차례')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '둔다' }))
  await flush()
  expect(calls('move')).toHaveLength(0)

  // 내 차례가 되면 expected_action_no와 함께 보낸다
  current = dv({ to_move: 0, action_no: 3 })
  await advance(5000)
  expect(screen.getByText('내 차례')).toBeInTheDocument()
  duelMock.mockImplementationOnce(async () => dv({ to_move: 0, action_no: 4 }))
  fireEvent.click(screen.getByRole('button', { name: '둔다' }))
  await flush()
  expect(calls('move')).toEqual([[{ action: 'move', match_id: 'm1', expected_action_no: 3, payload: { type: 'roll', keep: [] } }]])
})

test('board placeholder when the game screen is not ready', async () => {
  boardMissing = true
  renderAt()
  await flush()
  expect(screen.getByText('준비 중인 게임입니다')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '기권' })).toBeInTheDocument()
})

test('match_tick_once_per_deadline', async () => {
  const deadline = new Date(Date.now() + 2000).toISOString()
  current = dv({ turn_deadline: deadline, to_move: 1 })
  const pending = new Promise<never>(() => {})
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'view') return { ...current, server_now: Date.now() }
    if (b.action === 'tick') return pending
    throw new Error(b.action)
  })
  renderAt()
  await flush()
  expect(calls('tick')).toHaveLength(0)
  await advance(3000)
  expect(calls('tick')).toEqual([[{ action: 'tick', match_id: 'm1' }]])
  await advance(20_000)
  expect(calls('tick')).toHaveLength(1)
})

test('match_tick: 409 not_due retries once per retry window, silently', async () => {
  const deadline = new Date(Date.now() + 1000).toISOString()
  current = dv({ turn_deadline: deadline, to_move: 1 })
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'view') return { ...current, server_now: Date.now() }
    if (b.action === 'tick') throw new ApiError('not_due', 409, { error: 'not_due', view: { ...current, server_now: Date.now() } })
    throw new Error(b.action)
  })
  renderAt()
  await flush()
  await advance(2000)
  expect(calls('tick')).toHaveLength(1)
  // 재시도 간격(5초) 안에서는 더 보내지 않는다
  await advance(3000)
  expect(calls('tick')).toHaveLength(1)
  // 간격이 지나면 정확히 한 번 더
  await advance(2500)
  expect(calls('tick')).toHaveLength(2)
  await advance(2000)
  expect(calls('tick')).toHaveLength(2)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('move: invalid_action shows the Korean message, never the raw logic code', async () => {
  renderAt()
  await flush()
  duelMock.mockImplementationOnce(async () => {
    throw new ApiError('invalid_action', 400, { error: 'invalid_action', message: 'bad_pick' })
  })
  fireEvent.click(screen.getByRole('button', { name: '둔다' }))
  await flush()
  expect(screen.getByRole('alert').textContent).toBe('할 수 없는 행동입니다')
  expect(screen.queryByText(/bad_pick/)).toBeNull()
})

test('move: invalid_action shows a logic sentence as is', async () => {
  renderAt()
  await flush()
  duelMock.mockImplementationOnce(async () => {
    throw new ApiError('invalid_action', 400, { error: 'invalid_action', message: '이미 쓴 선수입니다' })
  })
  fireEvent.click(screen.getByRole('button', { name: '둔다' }))
  await flush()
  expect(screen.getByRole('alert').textContent).toBe('이미 쓴 선수입니다')
})

test('match_polls_without_realtime', async () => {
  // Realtime을 아예 쓸 수 없어도(채널 생성이 던짐) 5초 폴링으로 진행된다
  channelThrows = true
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { unmount } = renderAt()
  await flush()
  expect(channelMock).toHaveBeenCalledWith('duel:m1')
  expect(warn).toHaveBeenCalled()
  expect(calls('view')).toHaveLength(1)
  current = dv({ to_move: 1, action_no: 1 })
  await advance(5000)
  expect(calls('view')).toHaveLength(2)
  expect(screen.getByText('상대 차례')).toBeInTheDocument()
  await advance(5000)
  expect(calls('view')).toHaveLength(3)
  unmount()
  await advance(20_000)
  expect(calls('view')).toHaveLength(3)
  expect(removeChannel).not.toHaveBeenCalled()
  warn.mockRestore()
})

test('match_polls_when_subscribe_reports_error; broadcast triggers a view', async () => {
  subscribeStatus = 'CHANNEL_ERROR'
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { unmount } = renderAt()
  await flush()
  expect(warn).toHaveBeenCalledWith('duel: realtime', 'CHANNEL_ERROR')
  expect(calls('view')).toHaveLength(1)
  await advance(5000)
  expect(calls('view')).toHaveLength(2)
  await advance(5000)
  expect(calls('view')).toHaveLength(3)
  warn.mockRestore()
  // 신호가 오면 바로 다시 읽는다
  await act(async () => { broadcastHandler?.() ; await vi.advanceTimersByTimeAsync(0) })
  expect(calls('view')).toHaveLength(4)
  unmount()
  expect(removeChannel).toHaveBeenCalledTimes(1)
  await advance(20_000)
  expect(calls('view')).toHaveLength(4)
})

test('match_resign_two_step', async () => {
  renderAt()
  await flush()
  fireEvent.click(screen.getByRole('button', { name: '기권' }))
  expect(screen.getByRole('button', { name: '한 번 더 누르면 기권' })).toBeInTheDocument()
  expect(calls('resign')).toHaveLength(0)
  await advance(3000)
  expect(screen.getByRole('button', { name: '기권' })).toBeInTheDocument()

  duelMock.mockImplementationOnce(async () => dv({ status: 'finished', winner: 1, end_reason: 'resign', to_move: null, turn_deadline: null }))
  fireEvent.click(screen.getByRole('button', { name: '기권' }))
  fireEvent.click(screen.getByRole('button', { name: '한 번 더 누르면 기권' }))
  await flush()
  expect(calls('resign')).toEqual([[{ action: 'resign', match_id: 'm1' }]])
  expect(screen.getByText('졌습니다')).toBeInTheDocument()
})

test('match_result', async () => {
  current = dv({
    status: 'finished', winner: 0, end_reason: 'normal', final_scores: [200, 150], to_move: null, turn_deadline: null,
    players: [{ id: 'u1', handle: 'kane', rating: 1020 }, { id: 'u2', handle: 'son', rating: 990 }],
    rating_change: { before: 1000, after: 1020 },
  })
  renderAt()
  await flush()
  expect(screen.getByText('이겼습니다')).toBeInTheDocument()
  expect(screen.getByText('200 : 150')).toBeInTheDocument()
  expect(screen.getByText(/1000 → 1020/)).toBeInTheDocument()

  duelMock.mockImplementation(async (b: { action: string; match_id?: string }) => {
    if (b.action === 'create') return { match_id: 'm2', invite_code: 'abcde12345' }
    if (b.action === 'view') return b.match_id === 'm2'
      ? dv({ match_id: 'm2', status: 'waiting', my_seat: null, to_move: null, turn_deadline: null, players: [{ id: 'u1', handle: 'kane', rating: 1020 }] })
      : current
    throw new Error(b.action)
  })
  fireEvent.click(screen.getByRole('button', { name: '재대결' }))
  await flush()
  expect(calls('create')).toEqual([[{ action: 'create', game_id: 'yacht', options: {}, rated: true, visibility: 'invite', turn_seconds: 60, stake: 0 }]])
  // 판돈 없는 대국은 골드 문구도, 잔액 다시 읽기도 없다
  expect(screen.queryByText(/판돈/)).toBeNull()
  expect(refreshMock).not.toHaveBeenCalled()
  expect(screen.getByTestId('where')).toHaveTextContent('/duel/m2')
  await flush()
  expect(screen.getByDisplayValue(`${location.origin}/duel/join/abcde12345`)).toBeInTheDocument()
})

test('match_waiting_invite', async () => {
  current = dv({ status: 'waiting', my_seat: null, to_move: null, turn_deadline: null, players: [{ id: 'u1', handle: 'kane', rating: 1000 }] })
  rpcMock.mockResolvedValue('abcde12345')
  renderAt()
  await flush()
  await flush()
  expect(rpcMock).toHaveBeenCalledWith('duel_invite_code', { p_match: 'm1' })
  expect(screen.getByDisplayValue(`${location.origin}/duel/join/abcde12345`)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '복사' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '기권' })).toBeNull()

  duelMock.mockImplementationOnce(async () => ({ ...current, status: 'void', end_reason: 'void' }))
  fireEvent.click(screen.getByRole('button', { name: '대국 취소' }))
  await flush()
  expect(calls('cancel')).toEqual([[{ action: 'cancel', match_id: 'm1' }]])
  expect(screen.getByText('무효가 된 대국입니다')).toBeInTheDocument()
})

test('409 with a view re-renders silently; version_changed shows its message', async () => {
  renderAt()
  await flush()
  duelMock.mockImplementationOnce(async () => {
    throw new ApiError('stale', 409, { error: 'stale', view: dv({ to_move: 1, action_no: 5 }) })
  })
  fireEvent.click(screen.getByRole('button', { name: '둔다' }))
  await flush()
  expect(screen.getByText('상대 차례')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).toBeNull()

  current = dv({ to_move: 0, action_no: 6 })
  await advance(5000)
  duelMock.mockImplementationOnce(async () => {
    throw new ApiError('version_changed', 409, { error: 'version_changed', view: dv({ status: 'void', end_reason: 'void', action_no: 6, to_move: null, turn_deadline: null }) })
  })
  fireEvent.click(screen.getByRole('button', { name: '둔다' }))
  await flush()
  expect(screen.getByText('규칙이 바뀌어 이 대국은 무효가 됐습니다')).toBeInTheDocument()
})

test('not a participant shows an error with a link to the duel tab', async () => {
  duelMock.mockImplementation(async () => { throw new ApiError('not_player', 403, { error: 'not_player' }) })
  renderAt()
  await flush()
  expect(screen.getByText('참가한 대국이 아닙니다')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '대전 탭으로' })).toHaveAttribute('href', '/duel')
})

type Deferred<T> = { promise: Promise<T>; resolve(v: T): void }
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

test('late view with a lower action_no does not undo a move response', async () => {
  current = dv({ to_move: 0, action_no: 3 })
  renderAt()
  await flush()
  expect(screen.getByText('내 차례')).toBeInTheDocument()
  const slow = deferred<DuelView>()
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'view') return slow.promise
    if (b.action === 'move') return dv({ to_move: 1, action_no: 4 })
    throw new Error(b.action)
  })
  await advance(5000) // 폴링 view가 걸려 있는 동안
  expect(calls('view')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: '둔다' }))
  await flush()
  expect(screen.getByText('상대 차례')).toBeInTheDocument()
  // 수를 두기 전에 읽은 옛 화면이 늦게 도착
  await act(async () => { slow.resolve(dv({ to_move: 0, action_no: 3 })); await vi.advanceTimersByTimeAsync(0) })
  expect(screen.getByText('상대 차례')).toBeInTheDocument()
  expect(screen.getByText('보드 1')).toBeInTheDocument()
})

test('switching match: old channel removed, new one subscribed, late old view ignored', async () => {
  const m1Slow = deferred<DuelView>()
  let m1Calls = 0
  duelMock.mockImplementation(async (b: { action: string; match_id: string }) => {
    if (b.action !== 'view') throw new Error(b.action)
    if (b.match_id === 'm1') {
      m1Calls += 1
      return m1Calls === 1 ? dv({ to_move: 0 }) : m1Slow.promise
    }
    return dv({ match_id: 'm2', to_move: 1, players: [{ id: 'u1', handle: 'kane', rating: 1000 }, { id: 'u9', handle: 'park', rating: 1200 }] })
  })
  renderAt()
  await flush()
  expect(screen.getByText('son')).toBeInTheDocument()
  await advance(5000) // m1 view 하나가 걸려 있다
  expect(m1Calls).toBe(2)
  await act(async () => { nav!('/duel/m2'); await vi.advanceTimersByTimeAsync(0) })
  expect(removeChannel).toHaveBeenCalledTimes(1)
  expect(channelMock).toHaveBeenLastCalledWith('duel:m2')
  expect(screen.getByText('park')).toBeInTheDocument()
  await act(async () => { m1Slow.resolve(dv({ to_move: 0, action_no: 9 })); await vi.advanceTimersByTimeAsync(0) })
  expect(screen.getByText('park')).toBeInTheDocument()
  expect(screen.queryByText('son')).toBeNull()
  expect(screen.getByText('상대 차례')).toBeInTheDocument()
})

test('slow view: no overlapping view calls, one rerun after it finishes', async () => {
  const slow = deferred<DuelView>()
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'view') return calls('view').length === 1 ? slow.promise : current
    throw new Error(b.action)
  })
  renderAt()
  await flush()
  await advance(12_000) // 폴링 두 번 + 신호
  await act(async () => { broadcastHandler?.(); await vi.advanceTimersByTimeAsync(0) })
  expect(calls('view')).toHaveLength(1)
  await act(async () => { slow.resolve(current); await vi.advanceTimersByTimeAsync(0) })
  await flush()
  expect(calls('view')).toHaveLength(2)
  expect(screen.getByText('내 차례')).toBeInTheDocument()
})

test('no early tick when the browser clock runs ahead of the server', async () => {
  // 서버 시계가 브라우저보다 10초 느리다. 마감은 서버 기준 5초 뒤(브라우저 기준으로는 이미 지난 시각)
  const skew = -10_000
  const deadline = new Date(Date.now() + skew + 5000).toISOString()
  current = dv({ turn_deadline: deadline, to_move: 1 })
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'view') return { ...current, server_now: Date.now() + skew }
    if (b.action === 'tick') return new Promise<never>(() => {})
    throw new Error(b.action)
  })
  renderAt()
  await flush()
  await advance(3000)
  expect(calls('tick')).toHaveLength(0)
  await advance(3000)
  expect(calls('tick')).toHaveLength(1)
})

// ---------------------------------------------------------------- 판돈 (지갑 4단계)
const ended = (over: Partial<DuelView>) => dv({ status: 'finished', to_move: null, turn_deadline: null, stake: 1000, ...over })

test('match_stake_badge_and_waiting_note', async () => {
  current = dv({ status: 'waiting', my_seat: null, to_move: null, turn_deadline: null, stake: 1000,
    players: [{ id: 'u1', handle: 'kane', rating: 1000 }] })
  rpcMock.mockResolvedValue('abcde12345')
  renderAt()
  await flush()
  expect(screen.getByText('판돈 1,000 JWD')).toBeInTheDocument()
  expect(screen.getByText(/판돈 1,000 JWD를 맡겼습니다/)).toBeInTheDocument()
})

test('match_stake_result: win shows +2,000 JWD and refreshes wallet', async () => {
  current = ended({ winner: 0, end_reason: 'normal' })
  renderAt()
  await flush()
  expect(screen.getByText('+2,000 JWD')).toBeInTheDocument()
  expect(refreshMock).toHaveBeenCalledTimes(1)
})

test('match_stake_result: loss shows −1,000 JWD', async () => {
  current = ended({ winner: 1, end_reason: 'timeout' })
  renderAt()
  await flush()
  expect(screen.getByText('−1,000 JWD')).toBeInTheDocument()
})

test('match_stake_result: draw and void refund', async () => {
  current = ended({ winner: null, end_reason: 'normal' })
  const r = renderAt()
  await flush()
  expect(screen.getByText('판돈을 돌려받았습니다')).toBeInTheDocument()
  r.unmount()
  current = ended({ status: 'void', winner: null, end_reason: 'void' })
  renderAt()
  await flush()
  expect(screen.getByText('판돈을 돌려받았습니다')).toBeInTheDocument()
})

test('match_stake_rematch_keeps_stake', async () => {
  current = ended({ winner: 0, end_reason: 'normal' })
  renderAt()
  await flush()
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'create') return { match_id: 'm2', invite_code: 'abcde12345', stake: 1000 }
    if (b.action === 'view') return current
    throw new Error(b.action)
  })
  fireEvent.click(screen.getByRole('button', { name: '재대결 (판돈 1,000 JWD)' }))
  await flush()
  expect((calls('create')[0][0] as { stake: number }).stake).toBe(1000)
})

test('match_stake_result: uses server ledger amounts when present', async () => {
  // 이긴 사람 계정이 지워져 트리거가 환불한 경우: 진 사람에게 '−'가 아니라 환불
  current = ended({ winner: 1, end_reason: 'normal', stake_settled: { staked: 1000, payout: 0, refund: 1000 } })
  renderAt()
  await flush()
  expect(screen.getByText('판돈을 돌려받았습니다')).toBeInTheDocument()
  expect(screen.queryByText('−1,000 JWD')).toBeNull()
})

// ---------------------------------------------------------------- 실시간 대전 (레이싱 설계 §6·§7)
const RT_MATCH = 245
function rt(over: Partial<DuelView> = {}): DuelView {
  const started = Date.now() - 2000
  return dv({
    game_id: 'realtime-duel', turn_seconds: RT_MATCH, to_move: 0,
    turn_deadline: new Date(started + RT_MATCH * 1000).toISOString(), view: { course: 'canyon' }, ...over,
  })
}

test('active realtime match mounts the realtime component in match mode with startAt from the deadline', async () => {
  current = rt()
  renderAt()
  await flush()
  expect(screen.getByText(/실시간 화면 진행/)).toBeInTheDocument()
  expect(rtProps!.mode).toBe('match')
  expect(rtProps!.matchId).toBe('m1')
  expect(rtProps!.mySeat).toBe(0)
  expect(rtProps!.names).toEqual(['kane', 'son'])
  // 랭크·친선 구분도 넘긴다(레이싱은 랭크에서 차를 고정한다)
  expect(rtProps!.rated).toBe(current.rated)
  // 출발 = 마감 - 대국 시간 + 출발 지연(5초)
  expect(rtProps!.startAt).toBe(Date.parse(current.turn_deadline!) - RT_MATCH * 1000 + 5000)
  expect(rtProps!.result).toBeNull()
  expect(typeof rtProps!.serverNow!()).toBe('number')
  expect(openLinkMock).toHaveBeenCalledTimes(1)
  expect(openLinkMock.mock.calls[0][0]).toMatchObject({ matchId: 'm1', mySeat: 0 })
  expect(channelMock).toHaveBeenCalledWith('duel-rt:m1')
  expect(rtProps!.link).toBe(links[0])
  // 게임 상태(로직 view)를 그대로 넘긴다(레이싱은 여기서 맵을 읽는다)
  expect(rtProps!.view).toEqual(current.view)
  // 턴 게임의 차례 표시는 없다
  expect(screen.queryByText('내 차례')).toBeNull()
  expect(screen.queryByText('상대 차례')).toBeNull()
})

test('report() calls duel report and the finished view reaches the component as result', async () => {
  current = rt()
  renderAt()
  await flush()
  const done = rt({ status: 'finished', winner: 0, end_reason: 'normal', final_scores: [4300, 4500], turn_deadline: null })
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'report') { current = done; return done }
    if (b.action === 'view') return current
    throw new Error(`unexpected ${b.action}`)
  })
  act(() => rtProps!.report!({ my: 4300, opp: 4500 }))
  await flush()
  expect(calls('report')).toEqual([[{ action: 'report', match_id: 'm1', payload: { my: 4300, opp: 4500 } }]])
  expect(rtProps!.result).toEqual({ winner: 0, void: false, scores: [4300, 4500] })
  expect(screen.getByText(/실시간 화면 승자 0/)).toBeInTheDocument()
  // 플랫폼 결과 카드(레이팅·판돈·재대결)도 나온다
  expect(screen.getByText('이겼습니다')).toBeInTheDocument()
  // 대국이 끝나면 연결을 닫는다
  expect(links[0].close).toHaveBeenCalled()
})

test('void match passes result.void', async () => {
  current = rt({ status: 'void', end_reason: 'void', turn_deadline: null })
  renderAt()
  await flush()
  expect(rtProps!.result).toEqual({ winner: null, void: true, scores: null })
  expect(openLinkMock).not.toHaveBeenCalled()
})

test('spectators and waiting matches do not open a link', async () => {
  current = rt({ my_seat: null })
  const r = renderAt()
  await flush()
  expect(openLinkMock).not.toHaveBeenCalled()
  expect(rtProps).toBeNull()
  expect(screen.getByText('실시간 대국은 관전할 수 없습니다')).toBeInTheDocument()
  r.unmount()
  rpcMock.mockResolvedValue('abcde12345')
  current = rt({ status: 'waiting', turn_deadline: null })
  renderAt()
  await flush()
  expect(openLinkMock).not.toHaveBeenCalled()
  expect(rtProps).toBeNull()
})

test('unmount closes the link', async () => {
  current = rt()
  const r = renderAt()
  await flush()
  expect(links).toHaveLength(1)
  r.unmount()
  expect(links[0].close).toHaveBeenCalled()
})

test('a report that keeps failing on the network is retried until it lands (최종 리뷰 I5)', async () => {
  current = rt()
  renderAt()
  await flush()
  const done = rt({ status: 'finished', winner: 0, end_reason: 'normal', final_scores: [4300, 4500], turn_deadline: null })
  let fails = 3
  duelMock.mockImplementation(async (b: { action: string }) => {
    if (b.action === 'report') {
      if (fails-- > 0) throw new ApiError('internal', 503)
      current = done
      return done
    }
    if (b.action === 'view') return current
    throw new Error(`unexpected ${b.action}`)
  })
  act(() => rtProps!.report!({ my: 4300, opp: null, met: true }))
  await advance(60_000)
  expect(calls('report')).toHaveLength(4)
  expect(rtProps!.result).toEqual({ winner: 0, void: false, scores: [4300, 4500] })
})

test('spectator: neutral status line, no move or resign, tracks presence (관전 2026-12-13)', async () => {
  current = dv({ my_seat: null, to_move: 1, spectator: true, visibility: 'invite' })
  renderAt()
  await flush()
  expect(screen.getByText('관전 중 · son 차례')).toBeInTheDocument()
  expect(screen.getByText('관전')).toBeInTheDocument()
  expect(screen.queryByText('내 차례')).toBeNull()
  expect(screen.queryByText('상대 차례')).toBeNull()
  expect(screen.queryByRole('button', { name: '기권' })).toBeNull()
  expect(screen.queryByRole('button', { name: '관전 링크 복사' })).toBeNull()
  fireEvent.click(screen.getByText('둔다'))
  await flush()
  expect(calls('move')).toHaveLength(0)
  // 마감이 지나도 관전자는 tick을 보내지 않는다
  current = dv({ my_seat: null, to_move: 1, spectator: true, turn_deadline: new Date(Date.now() - 1000).toISOString() })
  await advance(5000)
  expect(calls('tick')).toHaveLength(0)
  expect(tracked).toEqual([{ s: true }])
})

test('spectator result names the winner and offers no rematch', async () => {
  current = dv({ my_seat: null, spectator: true, status: 'finished', winner: 1, end_reason: 'normal', final_scores: [100, 120] })
  renderAt()
  await flush()
  expect(screen.getByText('son 승')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /재대결/ })).toBeNull()
})

test('players see the spectator count and a spectate link; players do not track', async () => {
  renderAt()
  await flush()
  expect(screen.getByRole('button', { name: '관전 링크 복사' })).toBeInTheDocument()
  expect(screen.queryByText(/관전 \d+명/)).toBeNull()
  presence = { a: [{ s: true }], b: [{ s: true }], c: [{}] }
  await act(async () => { presenceHandler?.() })
  expect(screen.getByText('관전 2명')).toBeInTheDocument()
  expect(tracked).toEqual([])
})
