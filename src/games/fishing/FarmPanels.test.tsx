import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FarmBedPanel, FarmBinPanel, FarmStoragePanel, farmArrivalNote, farmMessage } from './FarmPanels.tsx'
import { newFarm, type FarmState } from './farm/state.ts'
import { sellQuote } from './farm/sell.ts'
import { econRate } from '../economy.ts'
import { kstDate } from '../../shared/kst.ts'

const NOW = 1_700_000_000_000
const MIN = 60_000
const now = () => NOW
const farmWith = (over: Partial<FarmState>): FarmState => ({ ...newFarm(), ...over })

describe('FarmBedPanel', () => {
  test('칸별 상태(빈 칸·남은 시간·다 자람), 다 자란 칸 모두 거두기 → onHarvest(이랑)', () => {
    const onHarvest = vi.fn()
    const farm = farmWith({
      plots: [{ crop: 'radish', readyAt: NOW - 1 }, { crop: 'wheat', readyAt: NOW + 95 * MIN }, null, null, null, { crop: 'radish', readyAt: NOW }],
    })
    render(<FarmBedPanel farm={farm} bed={0} now={now} gold={0} busy={false} onHarvest={onHarvest} onPlant={vi.fn()} />)
    const list = screen.getByRole('list', { name: '이랑 1' })
    expect(within(list).getAllByText('다 자람')).toHaveLength(2)
    expect(within(list).getByText('1시간 35분')).toBeInTheDocument()
    expect(within(list).getAllByRole('button', { name: /빈 칸/ })).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: '다 자란 칸 모두 거두기 (2칸)' }))
    expect(onHarvest).toHaveBeenCalledWith(0)
  })

  test('다 자란 칸이 없으면 거두기가 꺼진다', () => {
    render(<FarmBedPanel farm={newFarm()} bed={0} now={now} gold={0} busy={false} onHarvest={vi.fn()} onPlant={vi.fn()} />)
    expect(screen.getByRole('button', { name: /다 자란 칸 모두 거두기/ })).toBeDisabled()
  })

  test('빈 칸 모두 심기: 씨앗 재고 먼저(무 6개면 0 JWD) → onPlant(이랑, 작물) (칸 생략)', () => {
    const onPlant = vi.fn()
    render(<FarmBedPanel farm={newFarm()} bed={0} now={now} gold={0} busy={false} onHarvest={vi.fn()} onPlant={onPlant} />)
    fireEvent.click(screen.getByRole('button', { name: /^무/ }))
    expect(screen.getByText('씨앗 6개 사용')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '빈 칸 모두 심기' }))
    expect(onPlant).toHaveBeenCalledWith(0, 'radish', undefined)
  })

  test('칸을 고르면 그 칸만 심고, 모자란 씨앗은 JWD(지갑이 모자라면 꺼짐)', () => {
    const onPlant = vi.fn()
    const farm = farmWith({ seeds: {} })
    const { rerender } = render(<FarmBedPanel farm={farm} bed={0} now={now} gold={300} busy={false} onHarvest={vi.fn()} onPlant={onPlant} />)
    fireEvent.click(screen.getByRole('button', { name: /^밀/ }))
    fireEvent.click(screen.getByRole('button', { name: '칸 2 빈 칸' }))
    fireEvent.click(screen.getByRole('button', { name: '칸 5 빈 칸' }))
    expect(screen.getByText('씨앗 2개 구매 420 JWD')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '고른 칸 심기 (2칸)' })).toBeDisabled()
    expect(screen.getByText('JWD가 부족해요')).toBeInTheDocument()
    rerender(<FarmBedPanel farm={farm} bed={0} now={now} gold={420} busy={false} onHarvest={vi.fn()} onPlant={onPlant} />)
    fireEvent.click(screen.getByRole('button', { name: '고른 칸 심기 (2칸)' }))
    expect(onPlant).toHaveBeenCalledWith(0, 'wheat', [1, 4])
  })

  test('밭 6칸이면 12칸 작물(당근 등)은 고를 수 없다', () => {
    render(<FarmBedPanel farm={newFarm()} bed={0} now={now} gold={99999} busy={false} onHarvest={vi.fn()} onPlant={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /^당근/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^호박/ })).toBeInTheDocument()
  })

  test('남은 시간은 1초마다 다시 센다', () => {
    vi.useFakeTimers()
    try {
      let t = NOW
      const farm = farmWith({ plots: [{ crop: 'radish', readyAt: NOW + 2 * MIN }, null, null, null, null, null] })
      render(<FarmBedPanel farm={farm} bed={0} now={() => t} gold={0} busy={false} onHarvest={vi.fn()} onPlant={vi.fn()} />)
      expect(screen.getByText('2분')).toBeInTheDocument()
      t = NOW + 2 * MIN
      act(() => { vi.advanceTimersByTime(1000) })
      expect(screen.getByText('다 자람')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('FarmBinPanel', () => {
  const rate = econRate(0)
  const stock = { radish: 40, egg: 2 }

  test('한도 줄: 오늘 농장 이익 한도 {남음} / {상한} JWD (오늘 쓴 이익을 뺀다)', () => {
    const cap = Math.floor((rate * 30) / 100)
    const farm = farmWith({ stock, margin: { day: kstDate(NOW), used: 1000 } })
    render(<FarmBinPanel farm={farm} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    expect(screen.getByText(`오늘 농장 이익 한도 ${(cap - 1000).toLocaleString('ko-KR')} / ${cap.toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
  })

  test('품목별 팔기·전체 팔기는 sellQuote 금액을 seen으로 보낸다', () => {
    const onSell = vi.fn()
    const farm = farmWith({ stock })
    render(<FarmBinPanel farm={farm} now={now} econRate={rate} busy={false} onSell={onSell} />)
    const radish = sellQuote(farm, { radish: 40 }, NOW, rate).pay
    fireEvent.click(screen.getByRole('button', { name: `무 40개 팔기 ${radish.toLocaleString('ko-KR')} JWD` }))
    expect(onSell).toHaveBeenLastCalledWith({ radish: 40 }, radish)
    const all = sellQuote(farm, stock, NOW, rate).pay
    fireEvent.click(screen.getByRole('button', { name: `전체 팔기 ${all.toLocaleString('ko-KR')} JWD` }))
    expect(onSell).toHaveBeenLastCalledWith(stock, all)
  })

  test('한도를 넘으면 안내, 창고가 비면 안내만', () => {
    const farm = farmWith({ stock: { pumpkin: 50 } })
    const { rerender } = render(<FarmBinPanel farm={farm} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    expect(screen.getByText('한도를 넘은 작물은 씨앗값만 받아요')).toBeInTheDocument()
    rerender(<FarmBinPanel farm={newFarm()} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    expect(screen.getByText('창고가 비었어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /전체 팔기/ })).not.toBeInTheDocument()
  })
})

describe('FarmStoragePanel', () => {
  test('창고 품목과 씨앗 목록만(버튼 없음)', () => {
    render(<FarmStoragePanel farm={farmWith({ stock: { wheat: 3, egg: 1 }, seeds: { radish: 6 } })} />)
    expect(screen.getByText('밀 3개')).toBeInTheDocument()
    expect(screen.getByText('달걀 1개')).toBeInTheDocument()
    expect(screen.getByText('무 씨앗 6개')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('farmArrivalNote·farmMessage', () => {
  beforeEach(() => vi.useRealTimers())
  afterEach(() => vi.useRealTimers())
  test('다 자란 작물 n칸, 없으면 null', () => {
    expect(farmArrivalNote(newFarm(), NOW)).toBeNull()
    expect(farmArrivalNote(farmWith({ plots: [{ crop: 'radish', readyAt: NOW }, { crop: 'radish', readyAt: NOW - 5 }, null, null, null, null] }), NOW)).toBe('다 자란 작물 2칸')
  })
  test('농장 오류 문구(창고가 가득), 모르는 코드는 null', () => {
    expect(farmMessage('stock_full')).toBe('창고가 가득 찼어요')
    expect(farmMessage('nothing_ready')).toBe('다 자란 작물이 없어요')
    expect(farmMessage('price_mismatch')).toMatch(/금액이 바뀌었어요/)
    expect(farmMessage('whatever')).toBeNull()
  })
})
