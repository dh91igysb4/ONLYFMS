import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { resetWallet, setBalance, setWallet } from '../../lib/walletStore.ts'
import { WalletBadge } from './WalletBadge.tsx'
import { formatGold, formatMan, formatRate, signedGold } from './format.ts'

afterEach(() => resetWallet())

test('잔액을 모르면 — G', () => {
  render(<WalletBadge />)
  expect(screen.getByLabelText('지갑 — JWD').textContent).toBe('지갑 — JWD')
})

test('저장소 값이 바뀌면(world 응답) 다시 그린다', () => {
  render(<WalletBadge />)
  act(() => setBalance(1234))
  expect(screen.getByLabelText('지갑 1,234 JWD').textContent).toBe('지갑 1,234 JWD')
  act(() => setBalance(0))
  expect(screen.getByLabelText('지갑 0 JWD')).toBeTruthy()
})

test('금액 표기', () => {
  expect(formatGold(1234567)).toBe('1,234,567 JWD')
  expect(signedGold(500)).toBe('+500')
  expect(signedGold(-1200)).toBe('−1,200')
})

const LIMITS = { allowanceMax: 90000, dailyCharge: 30000, econInvest: 40000, econRate: 4.7, allowanceAt: Date.now(), lastFreeAt: null }

test('활동 한도를 알면 보조 줄 "남은 한도 3.2만 / 9만"', () => {
  setWallet({ balance: 1000, today: {}, allowance: 32000, ...LIMITS })
  render(<WalletBadge />)
  expect(screen.getByText('남은 한도 3.2만 / 9만')).toBeTruthy()
})

test('남은 한도 미리 계산은 하루 충전량(금고 바닥)으로 충전한다', () => {
  // 투자 0(곡선 8,180)이지만 금고 바닥으로 하루 충전량이 5.5만. 받은 지 반나절 → 0 + 2.75만
  setWallet({ balance: 1000, today: {}, allowance: 0, allowanceMax: 165000, dailyCharge: 55000, econInvest: 0, econRate: 6.7, allowanceAt: Date.now() - 43_200_000, lastFreeAt: null })
  render(<WalletBadge />)
  expect(screen.getByText('남은 한도 2.7만 / 16.5만')).toBeTruthy()
})

test('활동 한도를 모르면 보조 줄이 없다', () => {
  setWallet({ balance: 1000, today: {} })
  render(<WalletBadge />)
  expect(screen.queryByText(/남은 한도/)).toBeNull()
})

test('배지를 누르면 한도 설명이 열리고 다시 누르면 닫힌다', () => {
  setWallet({ balance: 1000, today: {}, allowance: 32000, ...LIMITS })
  render(<WalletBadge />)
  expect(screen.queryByRole('note')).toBeNull()
  fireEvent.click(screen.getByLabelText('지갑 1,000 JWD'))
  expect(screen.getByRole('note').textContent).toBe('활동 한도는 하루치씩 계속 충전되고 최대 3일치까지 쌓입니다. 미니게임은 한도까지, 낚시는 넘은 뒤에도 절반이 들어옵니다.')
  fireEvent.click(screen.getByLabelText('지갑 1,000 JWD'))
  expect(screen.queryByRole('note')).toBeNull()
})

test('만 단위·배율 표기', () => {
  expect(formatMan(32000)).toBe('3.2만')
  expect(formatMan(90000)).toBe('9만')
  expect(formatMan(9500)).toBe('9,500')
  expect(formatMan(0)).toBe('0')
  expect(formatMan(123456)).toBe('12.3만')
  expect(formatRate(2.4)).toBe('×2.4')
  expect(formatRate(1)).toBe('×1.0')
})
