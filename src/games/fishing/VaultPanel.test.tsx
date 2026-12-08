import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_VAULT, type VaultView } from '../../platform/vault/api.ts'
import { act } from 'react'
import { nextReward, VaultPanel, vaultDonateError, vaultDonateUnclear } from './VaultPanel.tsx'

const view: VaultView = {
  ...EMPTY_VAULT,
  total: 1_240_000,
  stage: 1,
  floor: 15_000,
  next: { stage: 2, need: 1_800_000, left: 560_000 },
  me: { gift: 60_000, auto: 9_000 },
  ranks: [{ handle: '가', gift: 410_000, auto: 90_000, avatar: null }, { handle: '나', gift: 0, auto: 20_000, avatar: null }],
  stages: [{ stage: 1, doneAt: '2026-12-20T00:00:00Z', closer: '가', names: [{ handle: '가', gift: 410_000, auto: 90_000 }, { handle: '나', gift: 0, auto: 20_000 }] }],
}
const panel = (over: Partial<Parameters<typeof VaultPanel>[0]> = {}) =>
  render(<VaultPanel view={view} balance={5000} busy={false} onDonate={vi.fn()} onRetry={vi.fn()} {...over} />)

describe('VaultPanel', () => {
  it('금고·다음 단계·바닥을 보여 준다', () => {
    panel()
    expect(screen.getByText(/마을 등대 — 1단계/)).toBeInTheDocument()
    expect(screen.getByText(/1,240,000 JWD/)).toBeInTheDocument()
    expect(screen.getByText(/2단계까지 560,000 JWD 남음/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', String(1_240_000 - 600_000))
    expect(screen.getByText(/하루 충전량 최소 15,000 JWD/)).toBeInTheDocument()
    expect(screen.getByText(/마지막 한 닢: 가/)).toBeInTheDocument()
  })

  it('0단계는 공사 전이고 바닥 줄이 없다', () => {
    panel({ view: { ...EMPTY_VAULT, total: 120_000, next: { stage: 1, need: 600_000, left: 480_000 } } })
    expect(screen.getByText('마을 등대 — 공사 전')).toBeInTheDocument()
    expect(screen.getByText(/1단계까지 480,000 JWD 남음/)).toBeInTheDocument()
    expect(screen.queryByText(/하루 충전량 최소/)).not.toBeInTheDocument()
  })

  it('5단계 뒤에는 완성 안내', () => {
    panel({ view: { ...view, total: 13_000_000, stage: 5, floor: 55_000, next: null } })
    expect(screen.getByText('등대가 완성됐습니다')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByText(/하루 충전량 최소 55,000 JWD/)).toBeInTheDocument()
  })

  it('내 기여·순위·새긴 이름', () => {
    panel()
    expect(screen.getByText('직접 기부 60,000 JWD · 자동 적립 9,000 JWD')).toBeInTheDocument()
    const ranks = screen.getByRole('list', { name: '기여 순위' })
    expect(ranks).toHaveTextContent('1. 가')
    expect(ranks).toHaveTextContent('기부 410,000 · 적립 90,000')
    expect(ranks).toHaveTextContent('2. 나')
    expect(screen.getByRole('list', { name: '새긴 이름' })).toHaveTextContent('가 · 나')
  })

  it('1,000 미만·정수 아님·잔액 초과는 기부할 수 없다', () => {
    panel()
    const input = screen.getByRole('spinbutton')
    const btn = screen.getByRole('button', { name: '기부하기' })
    expect(btn).toBeDisabled()
    fireEvent.change(input, { target: { value: '999' } })
    expect(btn).toBeDisabled()
    expect(screen.getByText('1,000 JWD부터 기부할 수 있습니다')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '1500.5' } })
    expect(btn).toBeDisabled()
    expect(screen.getByText('1,000 JWD부터 기부할 수 있습니다')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '5001' } })
    expect(btn).toBeDisabled()
    expect(screen.getByText('JWD가 부족합니다')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '5000' } })
    expect(btn).toBeEnabled()
  })

  it('확인한 뒤에만 기부한다', () => {
    const onDonate = vi.fn()
    panel({ onDonate })
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
    expect(onDonate).not.toHaveBeenCalled()
    expect(screen.getByText(/2,000 JWD를 기부하시겠습니까\? 되돌릴 수 없습니다/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '기부' }))
    expect(onDonate).toHaveBeenCalledWith(2000)
    expect(onDonate).toHaveBeenCalledTimes(1)
  })

  it('확인 창에서 취소하면 기부하지 않는다', () => {
    const onDonate = vi.fn()
    panel({ onDonate })
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(onDonate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '기부하기' })).toBeInTheDocument()
  })

  it('처리 중에는 기부 버튼이 꺼진다', () => {
    panel({ busy: true })
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2000' } })
    expect(screen.getByRole('button', { name: '기부하기' })).toBeDisabled()
  })

  it('다음 보상까지 남은 금액', () => {
    panel()
    expect(screen.getByText(/기념 등불까지 40,000 JWD/)).toBeInTheDocument()
    expect(nextReward(0)).toEqual({ need: 50_000, name: '칭호 「마을 후원자」', left: 50_000 })
    expect(nextReward(100_000)?.need).toBe(300_000)
    expect(nextReward(499_999)).toEqual({ need: 500_000, name: '옷 후원자 조끼', left: 1 })
    expect(nextReward(1_000_000)).toBeNull()
  })

  it('보상을 다 받으면 그렇게 알린다', () => {
    panel({ view: { ...view, me: { gift: 1_200_000, auto: 0 } } })
    expect(screen.getByText('후원 보상을 모두 받았습니다')).toBeInTheDocument()
  })

  it('못 불러오면 안내와 다시 시도', () => {
    const onRetry = vi.fn()
    render(<VaultPanel view={null} balance={0} busy={false} onDonate={vi.fn()} onRetry={onRetry} />)
    expect(screen.getByText('금고를 불러오지 못했습니다')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('기부 오류 문구: 확실한 거절과 결과를 모르는 실패', () => {
    expect(vaultDonateError('not_enough_gold')).toBe('JWD가 부족합니다')
    expect(vaultDonateError('bad_amount')).toBe('1,000 JWD부터 기부할 수 있습니다')
    expect(vaultDonateError('bad_ref')).toBe('다시 시도해 주세요')
    for (const code of ['network', 'bad_response', 'unknown']) {
      expect(vaultDonateUnclear(code)).toBe(true)
      expect(vaultDonateError(code)).toBe('확인 중입니다. 잔액을 확인해 주세요')
    }
    for (const code of ['not_enough_gold', 'bad_amount', 'bad_ref', 'forbidden']) expect(vaultDonateUnclear(code)).toBe(false)
  })

  it('기부가 실패하면 금액을 남기고, 성공하면 비운다', async () => {
    let result = false
    panel({ onDonate: () => Promise.resolve(result) })
    const give = async () => {
      fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2000' } })
      fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: '기부' })) })
    }
    await give()
    expect(screen.getByRole('spinbutton')).toHaveValue(2000)
    result = true
    await give()
    expect(screen.getByRole('spinbutton')).toHaveValue(null)
  })
})
