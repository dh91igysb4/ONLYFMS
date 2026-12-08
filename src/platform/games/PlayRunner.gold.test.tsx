// 자유 플레이 결과의 번 골드 표시 (지갑 설계 §7.4). 테스트 게임에 manifest gold {10, 50, 120}을 단다.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const submitMock = vi.fn(async (_row: unknown) => true)
const refreshMock = vi.fn(async () => {})
const gold = vi.hoisted(() => ({ on: true, enabled: true }))

vi.mock('../../games/index.ts', async (orig) => {
  const base = (await import('../../test-fixtures/registry.ts')).withTestGame(await orig())
  const getGame = (id: string) => {
    const g = base.getGame(id)
    if (!g || id !== 'test-guess' || !gold.on) return g
    return { ...g, manifest: { ...g.manifest, gold: { perPoint: 10, playCap: 50, minPlaySec: 30 } } }
  }
  return { ...base, getGame }
})
vi.mock('../../games/ui.ts', async (orig) => (await import('../../test-fixtures/ui.ts')).withTestGameUi(await orig()))
vi.mock('./seed.ts', async () => {
  const actual = await vi.importActual<typeof import('./seed.ts')>('./seed.ts')
  return { ...actual, newSeed: () => new Uint8Array(16).fill(3) }
})
vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'http://x', supabaseKey: 'k' }))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: 'u1', handle: 'kane', status: 'approved', is_admin: false } }),
}))
vi.mock('./freeQueue.ts', () => ({ submit: (row: unknown) => submitMock(row) }))
vi.mock('./freeLogQueue.ts', () => ({ submitLog: () => {} }))
vi.mock('../wallet/useWallet.ts', async (orig) => ({
  ...(await orig<typeof import('../wallet/useWallet.ts')>()),
  refreshWallet: () => refreshMock(),
}))
vi.mock('../wallet/enabled.ts', () => ({ walletEnabled: () => gold.enabled }))

import { PlayRunner } from './PlayRunner.tsx'
import { logic } from '../../test-fixtures/test-guess/logic.ts'
import { rngFromSeed } from '../../shared/rng.ts'
import { resetWallet, setWallet } from '../../lib/walletStore.ts'
import { resetServerTime, syncFromView } from '../../lib/serverTime.ts'

const answer = (logic.pickPuzzle(rngFromSeed(new Uint8Array(16).fill(3)), { range: '100' }) as { answer: number }).answer

function guess(n: number) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: String(n) } })
  fireEvent.click(screen.getByRole('button', { name: '추측' }))
}

/** 점수 = 11 − 추측 수 (테스트 게임) */
async function playTo(score: number) {
  render(<PlayRunner mode="local" gameId="test-guess" options={{ range: '100' }} />)
  await screen.findByText('남은 기회 8')
  const wrong = Array.from({ length: 100 }, (_, i) => i + 1).filter((v) => v !== answer)
  for (let i = 0; i < 11 - score - 1; i++) guess(wrong[i])
  guess(answer)
  await screen.findByText(new RegExp(`정답은 ${answer}`))
}

async function goldLine(text: string) {
  await waitFor(() => expect(document.querySelector('.free-gold[role="status"]')?.textContent).toBe(text))
}

/** 활동 한도(남은 한도·하루 충전량 C=econRate(invest), 투자 0이면 8,180)를 지금 받은 것으로 둔다 */
function wallet(allowance: number, extra: Record<string, unknown> = {}) {
  setWallet({ balance: 0, today: {}, allowance, allowanceMax: 100000, dailyCharge: 8180, allowanceAt: Date.now(), ...extra })
}

beforeEach(() => {
  submitMock.mockReset()
  submitMock.mockResolvedValue(true)
  refreshMock.mockReset()
  resetWallet()
  resetServerTime()
  wallet(100000)
  gold.on = true
  gold.enabled = true
})

test('score_3_shows_plus_30_and_refreshes_wallet_after_save', async () => {
  await playTo(3)
  await goldLine('+30 JWD')
  expect(refreshMock).toHaveBeenCalledTimes(1)
})

test('play_cap_limits_to_50', async () => {
  await playTo(9)
  await goldLine('+50 JWD')
})

test('allowance_leftover_gives_partial', async () => {
  wallet(20)
  await playTo(3)
  await goldLine('+20 JWD · 활동 한도가 모자라 일부만')
})

test('allowance_spent_message', async () => {
  wallet(0)
  await playTo(3)
  await goldLine('활동 한도를 다 써서 이번 판은 JWD가 없습니다')
})

test('too_fast_message_when_previous_play_within_min_play_sec', async () => {
  wallet(100000, { lastFreeAt: Date.now() - 5_000 })
  await playTo(3)
  await goldLine('직전 판과 3초 안에 낸 판은 JWD가 없습니다')
})

test('previous_play_older_than_min_play_sec_pays', async () => {
  wallet(100000, { lastFreeAt: Date.now() - 600_000 })
  await playTo(3)
  await goldLine('+30 JWD')
})

test('too_fast_uses_server_clock_for_last_free_at', async () => {
  // 서버 시계가 브라우저보다 60초 늦다. 직전 판은 서버 시각으로 10초 전(브라우저 시각으로는 70초 전처럼 보임) → 30초 미만
  syncFromView(Date.now() - 60_000)
  wallet(100000, { lastFreeAt: Date.now() - 70_000 })
  await playTo(3)
  await goldLine('직전 판과 3초 안에 낸 판은 JWD가 없습니다')
})

test('econ_rate_scales_and_shows_multiplier', async () => {
  // invest 15,300 → econRate(15,300)/econRate(0) = 23,700/8,180 → 30 × 2.897 내림 = 86. 배율 표기는 저장소 econRate(2.4)
  wallet(100000, { econInvest: 15300, econRate: 2.4, dailyCharge: 23700 })
  await playTo(3)
  await goldLine('+86 JWD (진행 배율 ×2.4)')
})

test('vault_floor_daily_charge_scales_free_gold', async () => {
  // 투자 0(곡선 8,180)이지만 금고 바닥으로 하루 충전량 55,000 → 30 × 55,000/8,180 내림 = 201
  wallet(100000, { dailyCharge: 55000, econRate: 6.7 })
  await playTo(3)
  await goldLine('+201 JWD (진행 배율 ×6.7)')
})

test('vault_floor_refills_allowance_since_received', async () => {
  // 남은 한도 0을 10분 전에 받음: 곡선(8,180)이면 56만 다시 차서 일부만, 바닥(55,000)이면 381이 차서 전액(201)
  wallet(0, { dailyCharge: 55000, econRate: 6.7, allowanceMax: 165000, allowanceAt: Date.now() - 600_000 })
  await playTo(3)
  await goldLine('+201 JWD (진행 배율 ×6.7)')
})

test('rate_1_shows_no_multiplier', async () => {
  wallet(100000, { econRate: 1 })
  await playTo(3)
  await goldLine('+30 JWD')
})

test('unknown_allowance_does_not_block', async () => {
  setWallet({ balance: 0, today: {} })
  await playTo(3)
  await goldLine('+30 JWD')
})

test('save_failure_says_gold_comes_later', async () => {
  submitMock.mockResolvedValue(false)
  await playTo(3)
  await goldLine('+30 JWD · 늦게 저장되면 JWD가 없을 수 있습니다')
  expect(refreshMock).not.toHaveBeenCalled()
})

test('game_without_gold_shows_nothing', async () => {
  gold.on = false
  await playTo(3)
  await Promise.resolve()
  expect(document.querySelector('.free-gold')).toBeNull()
})

test('wallet_not_enabled_shows_nothing', async () => {
  gold.enabled = false
  await playTo(3)
  await Promise.resolve()
  expect(document.querySelector('.free-gold')).toBeNull()
  expect(refreshMock).not.toHaveBeenCalled()
})
