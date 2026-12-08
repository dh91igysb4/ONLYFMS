// 멀티 방 화면(멀티 설계 §2.3, 차 고르기 2026-12-08): 로비(시작·설정), 고르기 단계(차·준비), 판 화면, 결과 뒤 재대결.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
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

test('lobby: no ready step; the host starts once 2+ are in the room', async () => {
  multiMock.mockResolvedValue(viewOf({ members: [{ id: 'u1', handle: 'kane', ready: false, host: true }] }))
  renderRoom()
  await flush()
  expect(screen.getByText('kane (방장) · 나')).toBeTruthy()
  expect(screen.getByText('해안 산길 · 자유', { exact: false })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '준비' })).toBeNull()
  expect((screen.getByRole('button', { name: /시작 \(1명\)/ }) as HTMLButtonElement).disabled).toBe(true)
  multiMock.mockResolvedValue(viewOf())
  await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
  fireEvent.click(screen.getByRole('button', { name: /시작 \(2명\)/ }))
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'start', room_id: 'room1' })
})

test('lobby (not host): told that the host starts and then everyone picks a car', async () => {
  multiMock.mockResolvedValue(viewOf({}, { host: 'u2' }))
  renderRoom()
  await flush()
  expect(screen.queryByRole('button', { name: /시작/ })).toBeNull()
  expect(screen.getByText('방장이 시작하면 각자 차를 고르고 준비합니다')).toBeTruthy()
})

const selecting = (me: Partial<MultiRoomView['members'][number]> = {}, other: Partial<MultiRoomView['members'][number]> = {}) => viewOf({
  members: [
    { id: 'u1', handle: 'kane', ready: false, host: true, selecting: true, pick: null, ...me },
    { id: 'u2', handle: 'son', ready: false, host: false, selecting: true, pick: 'm5', ...other },
  ],
}, { status: 'select', pick_deadline: 1_045_000 })

test('select phase: car stats shown, last car picked by default, pick then ready; countdown; others\' cars listed', async () => {
  localStorage.setItem('racer.car', 'p993')
  multiMock.mockResolvedValue(selecting())
  renderRoom()
  await flush()
  expect(screen.getByTestId('racer-car-pick')).toBeTruthy()
  expect(screen.getAllByTestId('racer-stat-rating')).toHaveLength(4)
  expect(screen.getByText(/차 고르기 · \d+초/)).toBeTruthy()
  const players = within(screen.getByRole('region', { name: '참가자' }))
  expect(players.getByText('BMW M5')).toBeTruthy()
  expect(players.getByText('고르는 중')).toBeTruthy()
  // 아직 안 골랐으면 지난번 차를 보낸다
  expect(multiMock).toHaveBeenCalledWith({ action: 'pick', pick: 'p993', room_id: 'room1' })
  multiMock.mockResolvedValue(selecting({ pick: 'p993' }))
  fireEvent.click(screen.getByRole('button', { name: '차 에메리 아벤투스' }))
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'pick', pick: 'aventus', room_id: 'room1' })
  multiMock.mockResolvedValue(selecting({ pick: 'aventus', ready: true }))
  fireEvent.click(screen.getByRole('button', { name: '준비' }))
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'ready', ready: true, stake: 0, room_id: 'room1' })
  // 준비하면 차를 바꿀 수 없다
  expect(screen.getByRole('button', { name: '차 BMW M5' }).matches(':disabled')).toBe(true)
  expect(screen.getByRole('button', { name: '준비 풀기' })).toBeTruthy()
  expect(screen.getByText('참가자 1/2 준비')).toBeTruthy()
})

test('select phase: a fixed-car room shows that car and only asks for ready', async () => {
  multiMock.mockResolvedValue(viewOf({
    members: [{ id: 'u1', handle: 'kane', ready: false, host: true, selecting: true, pick: 'm5' }, { id: 'u2', handle: 'son', ready: false, host: false, selecting: true, pick: 'm5' }],
  }, { status: 'select', pick_deadline: 1_045_000, options: { course: 'coast', car: 'm5' } }))
  renderRoom()
  await flush()
  expect(screen.getByText('이 방은 BMW M5 고정입니다')).toBeTruthy()
  expect(multiMock.mock.calls.some((c) => (c[0] as { action: string }).action === 'pick')).toBe(false)
  expect((screen.getByRole('button', { name: '준비' }) as HTMLButtonElement).disabled).toBe(false)
})

test('select phase: someone who joined late waits for the next round', async () => {
  multiMock.mockResolvedValue(selecting({ selecting: false }))
  renderRoom()
  await flush()
  expect(screen.queryByTestId('racer-car-pick')).toBeNull()
  expect(screen.getByText('1명이 출발을 준비하는 중입니다. 이번 판이 끝나면 함께할 수 있습니다')).toBeTruthy()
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
  const v = selecting({ pick: 'm5' })
  v.room.stake = 500
  multiMock.mockResolvedValue(v)
  renderRoom()
  await flush()
  multiMock.mockRejectedValueOnce(new ApiError('not_enough_gold', 409, { error: 'not_enough_gold', short: ['kane'] }))
  fireEvent.click(screen.getByRole('button', { name: /준비 \(/ }))
  await flush()
  expect(screen.getByRole('alert').textContent).toBe('JWD가 부족한 사람이 있습니다: kane')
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
  expect(screen.getByText('없거나 닫힌 방입니다. 10분 동안 레이스가 없으면 방이 닫힙니다')).toBeTruthy()
})
