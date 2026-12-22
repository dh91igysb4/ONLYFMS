import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { resetWallet, setWallet } from '../../lib/walletStore.ts'
import { FreePage } from '../../platform/games/FreePage.tsx'
import { submitLog } from '../../platform/games/freeLogQueue.ts'
import { submit } from '../../platform/games/freeQueue.ts'
import { refreshWallet } from '../../platform/wallet/useWallet.ts'
import { rngFromSeed } from '../../shared/rng.ts'
import { freeGold } from '../economy.ts'
import { getGame } from '../index.ts'
import { CATEGORIES } from './scoring.ts'

let userId = 'a'
vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'http://x', supabaseKey: 'k' }))
vi.mock('../../platform/auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: userId, handle: userId, status: 'approved', is_admin: false } }),
}))
vi.mock('../../platform/games/seed.ts', async (orig) => ({
  ...(await orig<typeof import('../../platform/games/seed.ts')>()),
  newSeed: () => new Uint8Array(16).fill(7),
}))
vi.mock('../../platform/games/freeQueue.ts', () => ({ submit: vi.fn(async () => true) }))
vi.mock('../../platform/games/freeLogQueue.ts', () => ({ submitLog: vi.fn(async () => {}) }))
vi.mock('../../platform/wallet/useWallet.ts', () => ({ refreshWallet: vi.fn(async () => {}) }))

beforeEach(() => {
  setWallet({ balance: 0, today: {}, allowance: 100000, allowanceMax: 100000 })
})
afterEach(() => {
  vi.clearAllMocks()
  resetWallet()
  localStorage.clear()
})

function openGame(id = 'a') {
  userId = id
  return render(
    <MemoryRouter initialEntries={['/play/yacht-solo/free']}>
      <Link to="/games">게임</Link>
      <Routes>
        <Route path="/play/:game/free" element={<FreePage />} />
        <Route path="/games" element={<p>게임 목록</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

function expectStats(...parts: string[]) {
  const stats = within(screen.getByRole('region', { name: '요트 다이스 자유 플레이' })).getByRole('status')
  for (const part of parts) expect(stats).toHaveTextContent(part)
}

function finishGame() {
  const sheet = within(screen.getByRole('table'))
  for (let round = 1; round <= 13; round++) {
    expectStats(`라운드${round} / 13`)
    click('굴리기 (0/3)')
    if (round === 1) {
      fireEvent.click(screen.getAllByRole('button', { name: /^주사위/ })[0])
      click('굴리기 (1/3)')
    }
    expect(submit).not.toHaveBeenCalled()
    expect(submitLog).not.toHaveBeenCalled()
    fireEvent.click(sheet.getAllByRole('button')[0])
  }
  return Number(sheet.getByTestId('total-0').textContent)
}

test('13칸 완주 시 점수와 로그는 한 번씩 제출되고 시드와 행동으로 같은 결과가 재현된다', async () => {
  const game = openGame()
  expect(screen.getByRole('radio', { name: '2D' })).toBeChecked()
  expect(screen.getAllByRole('columnheader')).toHaveLength(2)
  const score = finishGame()
  expect(score).toBeGreaterThan(0)
  expectStats('최고 기록!', `최종 점수${score}점`, `이 기기 최고${score}점`)
  expect(screen.queryByRole('button', { name: /굴리기/ })).toBeNull()

  expect(submit).toHaveBeenCalledOnce()
  expect(submitLog).toHaveBeenCalledOnce()
  const [row] = vi.mocked(submit).mock.calls[0]
  const [log, after] = vi.mocked(submitLog).mock.calls[0]
  const { logic, manifest } = getGame('yacht-solo')!
  expect(row).toEqual({
    client_id: expect.stringMatching(/^[0-9a-f-]{36}$/), game_id: 'yacht-solo', user_id: 'a', options: {},
    logic_version: logic.version, solved: true, score, action_count: 14,
  })
  expect(after).toBe(vi.mocked(submit).mock.results[0].value)
  expect(log).toEqual({
    client_id: row.client_id, user_id: row.user_id, seed: '07'.repeat(16),
    actions: CATEGORIES.flatMap((category, i) => [
      { type: 'roll', keep: [] },
      ...(i === 0 ? [{ type: 'roll', keep: [0] }] : []),
      { type: 'score', category },
    ]),
  })

  const ctx = { now: 0, startedAt: 0, deadline: null }
  const seed = Uint8Array.from(log.seed.match(/../g)!, (s) => parseInt(s, 16))
  const puzzle = logic.pickPuzzle(rngFromSeed(seed), row.options)
  let state = logic.initState(puzzle, ctx)
  for (const action of log.actions) {
    const result = logic.apply(puzzle, state, action, ctx)
    if ('error' in result) throw new Error(result.error)
    state = result.state
  }
  expect(logic.isFinished(state, ctx)).toBe(true)
  expect(logic.score(state, ctx)).toBe(row.score)
  expect(logic.actionCount(state)).toBe(row.action_count)

  const { got } = freeGold(score, manifest.gold, 0, 100000, null)
  expect(got).toBeGreaterThan(0)
  await waitFor(() => expect(refreshWallet).toHaveBeenCalledOnce())
  expect(screen.getByText(`+${got.toLocaleString('ko-KR')} JWD`)).toHaveAttribute('role', 'status')

  click(/한 판 더/)
  expectStats('라운드1 / 13', '현재 점수0점', `이 기기 최고${score}점`)
  game.unmount()
  expect(submit).toHaveBeenCalledOnce()
  expect(submitLog).toHaveBeenCalledOnce()
  const other = openGame('b')
  expectStats('이 기기 최고–')
  other.unmount()
  openGame('a')
  expectStats(`이 기기 최고${score}점`)
})

test('기존 기기 최고 기록보다 낮은 점수도 이번 판 점수로 제출한다', async () => {
  localStorage.setItem('onlyfms.yacht.best.a', '1575')
  openGame()
  const score = finishGame()
  expectStats('게임 완료', `최종 점수${score}점`, '이 기기 최고1575점')
  expect(localStorage.getItem('onlyfms.yacht.best.a')).toBe('1575')
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ score }))
  await waitFor(() => expect(refreshWallet).toHaveBeenCalledOnce())
})

test('진행 중 새 판과 게임 목록 이동은 점수·로그·보상을 남기지 않고 고정도 초기화한다', () => {
  openGame()
  click('굴리기 (0/3)')
  fireEvent.click(screen.getAllByRole('button', { name: /^주사위/ })[0])
  expect(screen.getByRole('button', { pressed: true })).toBeEnabled()
  click('새 판')
  click('굴리기 (0/3)')
  expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(5)
  click(/초이스 칸에/)
  expectStats('라운드2 / 13')
  click('새 판')
  expectStats('라운드1 / 13', '현재 점수0점')
  click('굴리기 (0/3)')
  click(/초이스 칸에/)
  fireEvent.click(screen.getByRole('link', { name: '게임' }))
  expect(screen.getByText('게임 목록')).toBeInTheDocument()
  expect(submit).not.toHaveBeenCalled()
  expect(submitLog).not.toHaveBeenCalled()
  expect(refreshWallet).not.toHaveBeenCalled()
  expect(localStorage.getItem('onlyfms.yacht.best.a')).toBeNull()
})
