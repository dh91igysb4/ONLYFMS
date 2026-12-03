// 멀티 방 화면(멀티 설계 §2.3): 로비(준비·시작·설정), 판 화면, 결과 뒤 재대결.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const channel = { on: () => channel, subscribe: () => channel, send: () => Promise.resolve('ok'), unsubscribe: () => Promise.resolve('ok') }
vi.mock('../../lib/supabase.ts', () => ({ supabase: { channel: () => channel, removeChannel: () => Promise.resolve() }, supabaseUrl: 'http://x', supabaseKey: 'k' }))
const multiMock = vi.fn()
const turnMock = vi.fn().mockResolvedValue({ ice_servers: [{ urls: ['turn:t:3478'], username: 'u', credential: 'c' }], expires_at: Date.now() + 6 * 3600_000 })
vi.mock('../../lib/api.ts', async (orig) => ({
  ...(await orig<typeof import('../../lib/api.ts')>()),
  multi: (...a: unknown[]) => multiMock(...a),
  turnCredentials: () => turnMock(),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: 'u1', handle: 'kane', status: 'approved', is_admin: false } }),
}))
vi.mock('../wallet/useWallet.ts', async (orig) => ({
  ...(await orig<typeof import('../wallet/useWallet.ts')>()),
  refreshWallet: () => Promise.resolve(),
}))
const screenProps: Record<string, unknown>[] = []
vi.mock('../../games/ui.ts', async (orig) => ({
  ...(await orig<typeof import('../../games/ui.ts')>()),
  getMultiComponent: () => (p: Record<string, unknown>) => {
    screenProps.push(p)
    return (
      <div data-testid="race">
        {(p.names as string[]).join(',')}|{String(p.mySeat)}|{p.result ? 'result' : 'live'}
        <button type="button" onClick={() => (p.report as (r: unknown) => void)({ my: 900, seen: {} })}>보고</button>
        <button type="button" onClick={() => (p.onExit as () => void)()}>방으로</button>
      </div>
    )
  },
}))

import { ApiError, type MultiRoomView } from '../../lib/api.ts'
import { MultiRoomPage } from './MultiRoomPage.tsx'

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })

function viewOf(over: Partial<MultiRoomView> = {}, room: Partial<MultiRoomView['room']> = {}): MultiRoomView {
  return {
    room: {
      id: 'room1', game_id: 'duel-racer', code: 'ABCDEFGH23', host: 'u1', visibility: 'invite',
      options: { course: 'coast', car: 'free' }, stake: 0, status: 'lobby', round_no: 0, max_players: 6, ...room,
    },
    members: [
      { id: 'u1', handle: 'kane', ready: false, host: true },
      { id: 'u2', handle: 'son', ready: true, host: false },
    ],
    member: true,
    round: null,
    server_now: 1_000_000,
    ...over,
  }
}
const roundOf = (status: 'active' | 'finished' | 'void', extra: Record<string, unknown> = {}) => ({
  id: 'rd1', round_no: 1, status, stake: 0, options: {}, logic_version: 9, start_at: 1_008_000, deadline: 1_960_000,
  my_seat: 0, reported: [], view: { course: 'coast', car: 'free', seats: 2 },
  players: [{ id: 'u1', handle: 'kane', ticks: null, gold: 0 }, { id: 'u2', handle: 'son', ticks: null, gold: 0 }],
  ...extra,
})

function renderRoom() {
  return render(
    <MemoryRouter initialEntries={['/multi/room1']}>
      <Routes>
        <Route path="/multi/:id" element={<MultiRoomPage />} />
        <Route path="/multi" element={<p>멀티 홈</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => { vi.useFakeTimers(); multiMock.mockReset(); screenProps.length = 0 })
afterEach(() => { vi.useRealTimers() })

test('entering a room fetches TURN credentials ahead of the race', async () => {
  const { currentIce } = await import('../duel/realtime/ice.ts')
  multiMock.mockResolvedValue(viewOf())
  renderRoom()
  await flush()
  expect(turnMock).toHaveBeenCalled()
  expect(currentIce()[0].urls).toEqual(['turn:t:3478'])
})

test('lobby: members with ready chips, map and car settings, start needs the host ready', async () => {
  multiMock.mockResolvedValue(viewOf())
  renderRoom()
  await flush()
  expect(screen.getByText('kane (방장) · 나')).toBeTruthy()
  expect(screen.getByText('해안 산길 · 자유', { exact: false })).toBeTruthy()
  const start = screen.getByRole('button', { name: /시작/ }) as HTMLButtonElement
  expect(start.disabled).toBe(true)
  multiMock.mockResolvedValue(viewOf({ members: [{ id: 'u1', handle: 'kane', ready: true, host: true }, { id: 'u2', handle: 'son', ready: true, host: false }] }))
  fireEvent.click(screen.getByRole('button', { name: '준비' }))
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'ready', ready: true, stake: 0, room_id: 'room1' })
  expect((screen.getByRole('button', { name: /시작 \(2명\)/ }) as HTMLButtonElement).disabled).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: /시작 \(2명\)/ }))
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'start', room_id: 'room1' })
})

test('host changes settings → each choice is sent at once (no save button)', async () => {
  multiMock.mockResolvedValue(viewOf())
  renderRoom()
  await flush()
  expect(screen.queryByRole('button', { name: '설정 바꾸기' })).toBeNull()
  fireEvent.change(screen.getByLabelText('맵'), { target: { value: 'touge' } })
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'settings', options: { course: 'touge', car: 'free' }, stake: 0, room_id: 'room1' })
  fireEvent.change(screen.getByLabelText('차'), { target: { value: 'm5' } })
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'settings', options: { course: 'touge', car: 'm5' }, stake: 0, room_id: 'room1' })
})

test('typed stake is sent after a short pause; a stake chip at once; bad input not at all', async () => {
  multiMock.mockResolvedValue(viewOf())
  renderRoom()
  await flush()
  const settingsCalls = () => multiMock.mock.calls.filter((c) => (c[0] as { action: string }).action === 'settings')
  const input = screen.getByLabelText('판돈')
  fireEvent.change(input, { target: { value: '1' } })
  fireEvent.change(input, { target: { value: '12' } })
  await flush()
  expect(settingsCalls()).toHaveLength(0)
  await act(async () => { await vi.advanceTimersByTimeAsync(800) })
  expect(settingsCalls()).toHaveLength(1)
  expect(settingsCalls()[0][0]).toMatchObject({ stake: 12 })
  fireEvent.change(input, { target: { value: '1x' } })
  await act(async () => { await vi.advanceTimersByTimeAsync(800) })
  expect(settingsCalls()).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: '100 JWD' }))
  await flush()
  expect(settingsCalls().at(-1)![0]).toMatchObject({ stake: 100 })
})

test('not enough gold names who is short', async () => {
  multiMock.mockResolvedValueOnce(viewOf({ members: [{ id: 'u1', handle: 'kane', ready: true, host: true }, { id: 'u2', handle: 'son', ready: true, host: false }] }))
  renderRoom()
  await flush()
  multiMock.mockRejectedValueOnce(new ApiError('not_enough_gold', 409, { error: 'not_enough_gold', short: ['son'] }))
  multiMock.mockResolvedValue(viewOf())
  fireEvent.click(screen.getByRole('button', { name: /시작/ }))
  await flush()
  expect(screen.getByRole('alert').textContent).toBe('JWD가 부족한 사람이 있어요: son')
})

test('active round: the race screen gets the seat names and reports go to the server; result then back to the lobby for a rematch', async () => {
  multiMock.mockResolvedValue(viewOf({ round: roundOf('active') }, { status: 'racing', round_no: 1 }))
  renderRoom()
  await flush()
  expect(screen.getByTestId('race').textContent).toContain('kane,son|0|live')
  expect(screenProps.at(-1)).toMatchObject({ roundId: 'rd1', startAt: 1_008_000, view: { course: 'coast', car: 'free', seats: 2 } })
  const done = viewOf({ round: roundOf('finished', { players: [{ id: 'u1', handle: 'kane', ticks: 900, gold: 0 }, { id: 'u2', handle: 'son', ticks: 800, gold: 2000 }] }) }, { round_no: 1 })
  multiMock.mockResolvedValue(done)
  fireEvent.click(screen.getByRole('button', { name: '보고' }))
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'report', room_id: 'room1', round_id: 'rd1', payload: { my: 900, seen: {} } })
  expect(screen.getByTestId('race').textContent).toContain('result')
  expect(screenProps.at(-1)!.result).toEqual({ void: false, ticks: [900, 800], gold: [0, 2000] })
  fireEvent.click(screen.getByRole('button', { name: '방으로' }))
  await flush()
  expect(screen.queryByTestId('race')).toBeNull()
  expect(screen.getByText('지난 판 #1')).toBeTruthy()
  expect(screen.getByRole('button', { name: /재대결 시작/ })).toBeTruthy()
})

test('a finished round I never watched does not pop up; I just see the lobby', async () => {
  multiMock.mockResolvedValue(viewOf({ round: roundOf('finished') }, { round_no: 1 }))
  renderRoom()
  await flush()
  expect(screen.queryByTestId('race')).toBeNull()
  expect(screen.getByText('지난 판 #1')).toBeTruthy()
})

test('missing room shows a message', async () => {
  multiMock.mockRejectedValue(new ApiError('room_not_found', 404, { error: 'room_not_found' }))
  renderRoom()
  await flush()
  expect(screen.getByText('없거나 닫힌 방이에요. 10분 동안 레이스가 없으면 방이 닫혀요')).toBeTruthy()
})
