// 타임어택 화면(멀티 설계 §2.4): 기록판을 불러와 넘기고, 게임이 보낸 완주 기록을 submit_time으로 올린다.
import { act, render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'http://x', supabaseKey: 'k' }))
const rpcMock = vi.fn()
vi.mock('../../lib/api.ts', async (orig) => ({
  ...(await orig<typeof import('../../lib/api.ts')>()),
  rpc: (...a: unknown[]) => rpcMock(...a),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: 'u1', handle: 'kane', status: 'approved', is_admin: false } }),
}))
const props: Record<string, unknown>[] = []
vi.mock('../../games/ui.ts', async (orig) => ({
  ...(await orig<typeof import('../../games/ui.ts')>()),
  getMultiComponent: () => (p: Record<string, unknown>) => { props.push(p); return <p>race</p> },
}))

import { TimeAttackPage } from './TimeAttackPage.tsx'

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
beforeEach(() => { vi.useFakeTimers(); rpcMock.mockReset(); props.length = 0 })
afterEach(() => { vi.useRealTimers() })

test('passes the board and submits times with the logic version', async () => {
  rpcMock.mockImplementation(async (name: string) => (name === 'time_attack_board'
    ? { courses: [{ course: 'coast', rev: 1, top: [{ handle: 'son', ticks: 9000 }], mine: 9600 }, { course: 'touge', rev: 1, top: [], mine: null }] }
    : { best: 8900, improved: true }))
  render(<MemoryRouter initialEntries={['/multi/time-attack/duel-racer']}><Routes><Route path="/multi/time-attack/:game" element={<TimeAttackPage />} /></Routes></MemoryRouter>)
  await flush()
  expect(rpcMock).toHaveBeenCalledWith('time_attack_board', { p_game: 'duel-racer' })
  expect(props.at(-1)!.board).toEqual([
    { course: 'coast', top: { handle: 'son', ticks: 9000 }, mine: 9600 },
    { course: 'touge', top: null, mine: null },
  ])
  let r: unknown
  await act(async () => { r = await (props.at(-1)!.submitTime as (c: string, rev: number, t: number) => Promise<unknown>)('coast', 1, 8900) })
  expect(rpcMock).toHaveBeenCalledWith('submit_time', { p_game: 'duel-racer', p_course: 'coast', p_course_rev: 1, p_ticks: 8900, p_version: 10 })
  expect(r).toEqual({ best: 8900, improved: true })
})
