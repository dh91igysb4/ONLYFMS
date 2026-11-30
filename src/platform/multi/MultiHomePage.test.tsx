// 멀티 탭(멀티 설계 §2.3): 공개 방 목록, 방 만들기, 코드로 들어가기, 타임어택 링크.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'http://x', supabaseKey: 'k' }))
const multiMock = vi.fn()
vi.mock('../../lib/api.ts', async (orig) => ({
  ...(await orig<typeof import('../../lib/api.ts')>()),
  multi: (...a: unknown[]) => multiMock(...a),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: 'u1', handle: 'kane', status: 'approved', is_admin: false } }),
}))

import { MultiHomePage } from './MultiHomePage.tsx'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/multi']}>
      <Routes><Route path="/multi" element={<MultiHomePage />} /><Route path="*" element={<p>다른 화면</p>} /></Routes>
      <Where />
    </MemoryRouter>,
  )
}

beforeEach(() => { vi.useFakeTimers(); multiMock.mockReset() })
afterEach(() => { vi.useRealTimers() })

test('lists public rooms with players and stake, links time attack, shows my room', async () => {
  multiMock.mockResolvedValue({
    rooms: [{ id: 'r1', game_id: 'duel-racer', stake: 1000, status: 'lobby', options: { course: 'touge', car: 'free' }, host: 'son', count: 3, max_players: 6 }],
    my_room: 'r9',
  })
  renderHome()
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'list' })
  const row = screen.getByRole('link', { name: /레이싱 · son/ })
  expect(row.getAttribute('href')).toBe('/multi/r1')
  expect(row.textContent).toContain('3/6')
  expect(row.textContent).toContain('판돈 1,000 JWD')
  expect(screen.getByRole('link', { name: '내 방으로' }).getAttribute('href')).toBe('/multi/r9')
  expect(screen.getByRole('link', { name: /레이싱혼자 달려/ }).getAttribute('href')).toBe('/multi/time-attack/duel-racer')
})

test('create a room with the chosen map and car, then go to it', async () => {
  multiMock.mockResolvedValueOnce({ rooms: [], my_room: null })
  renderHome()
  await flush()
  multiMock.mockResolvedValueOnce({ room: { id: 'new1' } })
  fireEvent.change(screen.getByLabelText('맵'), { target: { value: 'canyon' } })
  fireEvent.change(screen.getByLabelText('차'), { target: { value: 'p993' } })
  fireEvent.click(screen.getByRole('button', { name: '방 만들기' }))
  await flush()
  expect(multiMock).toHaveBeenCalledWith({ action: 'create', game_id: 'duel-racer', options: { mode: 'speed', course: 'canyon', car: 'p993' }, stake: 0, visibility: 'public' })
  expect(screen.getByTestId('where').textContent).toBe('/multi/new1')
})

test('join by code goes to the join page', async () => {
  multiMock.mockResolvedValue({ rooms: [], my_room: null })
  renderHome()
  await flush()
  fireEvent.change(screen.getByPlaceholderText('10자리'), { target: { value: 'abcdefgh23' } })
  fireEvent.click(screen.getByRole('button', { name: '들어가기' }))
  expect(screen.getByTestId('where').textContent).toBe('/multi/join/ABCDEFGH23')
})
