import { afterEach, expect, test, vi } from 'vitest'
import { getWallet, resetWallet, setBalance, setWallet, subscribeWallet } from './walletStore.ts'

afterEach(() => resetWallet())

test('처음에는 잔액을 모른다', () => {
  expect(getWallet()).toEqual({ balance: null, today: {}, allowance: 0, allowanceMax: 0, dailyCharge: 0, econInvest: 0, econRate: 1, allowanceAt: 0, lastFreeAt: null })
})

test('setWallet은 구독자를 부르고 값을 바꾼다', () => {
  const fn = vi.fn()
  const off = subscribeWallet(fn)
  const full = { balance: 1234, today: { a: 10 }, allowance: 32000, allowanceMax: 90000, dailyCharge: 30000, econInvest: 5000, econRate: 2.4, allowanceAt: 1_000, lastFreeAt: 900 }
  setWallet(full)
  expect(fn).toHaveBeenCalledTimes(1)
  expect(getWallet()).toEqual(full)
  off()
  setWallet({ balance: 1, today: {} })
  expect(fn).toHaveBeenCalledTimes(1)
})

test('setBalance는 today·활동 한도를 그대로 둔다', () => {
  setWallet({ balance: 10, today: { a: 3 }, allowance: 7, allowanceMax: 9, dailyCharge: 3, econInvest: 1, econRate: 1.5, allowanceAt: 5, lastFreeAt: 4 })
  const before = getWallet()
  setBalance(77)
  expect(getWallet()).toEqual({ ...before, balance: 77 })
  expect(getWallet()).not.toBe(before) // useSyncExternalStore가 바뀐 것을 알도록 새 객체
})

test('같은 잔액이면 구독자를 부르지 않는다', () => {
  setBalance(5)
  const fn = vi.fn()
  subscribeWallet(fn)
  setBalance(5)
  expect(fn).not.toHaveBeenCalled()
})

test('setWallet은 활동 한도 값이 없으면 모름(0·1·null)으로 둔다', () => {
  setWallet({ balance: 5, today: {} })
  expect(getWallet()).toMatchObject({ allowance: 0, allowanceMax: 0, dailyCharge: 0, econInvest: 0, econRate: 1, lastFreeAt: null })
})

test('resetWallet은 처음 상태로 되돌리고 알린다', () => {
  setWallet({ balance: 10, today: { a: 3 }, allowance: 7 })
  const fn = vi.fn()
  subscribeWallet(fn)
  resetWallet()
  expect(fn).toHaveBeenCalledTimes(1)
  expect(getWallet()).toEqual({ balance: null, today: {}, allowance: 0, allowanceMax: 0, dailyCharge: 0, econInvest: 0, econRate: 1, allowanceAt: 0, lastFreeAt: null })
})

test('상한 알림 구독', async () => {
  const { notifyGoldCapped, subscribeGoldCapped } = await import('./walletStore.ts')
  const fn = vi.fn()
  const off = subscribeGoldCapped(fn)
  notifyGoldCapped({ asked: 1000, got: 800 })
  expect(fn).toHaveBeenCalledWith({ asked: 1000, got: 800 })
  off()
  notifyGoldCapped({ asked: 1, got: 0 })
  expect(fn).toHaveBeenCalledTimes(1)
})

// ---- 받은 상금 (지갑 3단계) ----
const prize = (id: number, amount = 6150) => ({
  id, reason: 'daily_prize' as const, contestId: `c${id}`, gameId: 'who-are-ya', amount, note: '1등', at: '2026-11-25T00:00:00Z',
})

test('상금 목록: setPrizes → 구독자, resetWallet이 비운다', async () => {
  const { getPrizes, setPrizes, subscribePrizes } = await import('./walletStore.ts')
  expect(getPrizes()).toEqual([])
  const fn = vi.fn()
  const off = subscribePrizes(fn)
  setPrizes([prize(1)])
  expect(fn).toHaveBeenCalledTimes(1)
  expect(getPrizes()).toEqual([prize(1)])
  resetWallet()
  expect(getPrizes()).toEqual([])
  off()
})

test('unseenPrizes·markPrizesSeen: 사용자별로 확인한 가장 큰 장부 id를 기억한다', async () => {
  const { markPrizesSeen, unseenPrizes } = await import('./walletStore.ts')
  localStorage.clear()
  const list = [prize(12), prize(10)]
  expect(unseenPrizes('u1', list)).toEqual(list)
  markPrizesSeen('u1', [prize(10)])
  expect(unseenPrizes('u1', list)).toEqual([prize(12)])
  markPrizesSeen('u1', list)
  expect(unseenPrizes('u1', list)).toEqual([])
  // 더 작은 id로 되돌리지 않는다
  markPrizesSeen('u1', [prize(3)])
  expect(unseenPrizes('u1', list)).toEqual([])
  // 다른 사용자는 따로
  expect(unseenPrizes('u2', list)).toEqual(list)
})

test('unseenPrizes·markPrizesSeen: localStorage가 던져도 던지지 않는다', async () => {
  const { markPrizesSeen, unseenPrizes } = await import('./walletStore.ts')
  const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
  expect(unseenPrizes('u1', [prize(1)])).toEqual([prize(1)])
  expect(() => markPrizesSeen('u1', [prize(1)])).not.toThrow()
  get.mockRestore()
  set.mockRestore()
})
