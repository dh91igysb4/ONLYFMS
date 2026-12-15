// 농산물 팔기(상점 구역). 예전 농장 출하함 창의 내용을 상점으로 옮긴 것이라 문구·금액 규칙이 같다.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { ProduceSell } from './ProduceSell.tsx'
import { ShopPanel } from './Menus.tsx'
import type { View } from './logic.ts'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { newFarm, type FarmState } from './farm/state.ts'
import { sellQuote } from './farm/sell.ts'
import { econRate } from '../economy.ts'
import { kstDate } from '../../shared/kst.ts'
import { FARM_MAP } from './maps/farm.ts'
import { ALL_AREAS_OPEN, isWalkable } from './map.ts'

vi.mock('./sprites.ts', () => ({ spriteDataUrl: vi.fn((name: string) => `data:${name}`) }))

afterEach(cleanup)

const NOW = 1_700_000_000_000
const now = () => NOW
const farmWith = (over: Partial<FarmState>): FarmState => ({ ...newFarm(), ...over })
const noop = () => {}
const makeView = (over: Partial<View> = {}): View => ({
  gold: 0, totalEarned: 0, rodTier: 1, bagTier: 1, areas: ['village'], bag: [], dex: {}, legends: [], tackles: [], equipped: [], challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, ...over,
})

describe('ProduceSell', () => {
  const rate = econRate(0)
  const stock = { radish: 40, egg: 2 }

  test('머리글과 한도 줄: 오늘 농장 이익 한도 {남음} / {상한} JWD (오늘 쓴 이익을 뺀다)', () => {
    const cap = Math.floor((rate * 30) / 100)
    const farm = farmWith({ stock, margin: { day: kstDate(NOW), used: 1000 } })
    render(<ProduceSell farm={farm} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    expect(screen.getByRole('heading', { name: '농산물 팔기' })).toBeInTheDocument()
    expect(screen.getByText(`오늘 농장 이익 한도 ${(cap - 1000).toLocaleString('ko-KR')} / ${cap.toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
  })

  test('품목별 팔기·모두 팔기는 sellQuote 금액을 seen으로 보낸다', () => {
    const onSell = vi.fn()
    const farm = farmWith({ stock })
    render(<ProduceSell farm={farm} now={now} econRate={rate} busy={false} onSell={onSell} />)
    const radish = sellQuote(farm, { radish: 40 }, NOW, rate).pay
    fireEvent.click(screen.getByRole('button', { name: `무 40개 팔기 ${radish.toLocaleString('ko-KR')} JWD` }))
    expect(onSell).toHaveBeenLastCalledWith({ radish: 40 }, radish)
    const all = sellQuote(farm, stock, NOW, rate).pay
    fireEvent.click(screen.getByRole('button', { name: `모두 팔기 ${all.toLocaleString('ko-KR')} JWD` }))
    expect(onSell).toHaveBeenLastCalledWith(stock, all)
  })

  test('개수를 골라 일부만 판다: 고른 개수와 그 금액을 보낸다', () => {
    const onSell = vi.fn()
    const farm = farmWith({ stock })
    render(<ProduceSell farm={farm} now={now} econRate={rate} busy={false} onSell={onSell} />)
    const less = screen.getByRole('button', { name: '무 하나 덜 팔기' })
    for (let i = 0; i < 3; i++) fireEvent.click(less)
    expect(screen.getByLabelText('무 팔 개수')).toHaveTextContent('37')
    fireEvent.click(screen.getByRole('button', { name: '무 하나 더 팔기' }))
    const pay = sellQuote(farm, { radish: 38 }, NOW, rate).pay
    fireEvent.click(screen.getByRole('button', { name: `무 38개 팔기 ${pay.toLocaleString('ko-KR')} JWD` }))
    expect(onSell).toHaveBeenLastCalledWith({ radish: 38 }, pay)
  })

  test('개수는 1개 아래·보유 수 위로 가지 않는다', () => {
    const farm = farmWith({ stock: { egg: 2 } })
    render(<ProduceSell farm={farm} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    const more = screen.getByRole('button', { name: '달걀 하나 더 팔기' })
    const less = screen.getByRole('button', { name: '달걀 하나 덜 팔기' })
    expect(more).toBeDisabled()
    fireEvent.click(less)
    expect(screen.getByLabelText('달걀 팔 개수')).toHaveTextContent('1')
    expect(less).toBeDisabled()
  })

  test('한도를 넘으면 씨앗값만 준다는 안내', () => {
    const farm = farmWith({ stock: { pumpkin: 50 } })
    render(<ProduceSell farm={farm} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    expect(screen.getByText('한도를 넘은 작물(요리 재료 포함)은 씨앗값만 쳐 줍니다')).toBeInTheDocument()
  })

  test('창고가 비면 아무것도 그리지 않는다', () => {
    const { container } = render(<ProduceSell farm={newFarm()} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  test('요리도 목록에 보이고, 판매 예상은 재료 작물 몫을 한도에서 뺀다', () => {
    const cap = Math.floor((rate * 30) / 100)
    // 한도를 다 쓴 날: 감자수프 = 4,900 − 재료 감자 3개의 작물 몫
    const farm = farmWith({ stock: { soup: 1 }, margin: { day: kstDate(NOW), used: cap } })
    render(<ProduceSell farm={farm} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    const pay = sellQuote(farm, { soup: 1 }, NOW, rate).pay
    expect(pay).toBeLessThan(4900)
    expect(screen.getByText('감자수프 1개')).toBeInTheDocument()
    expect(screen.getByText('한도를 넘은 작물(요리 재료 포함)은 씨앗값만 쳐 줍니다')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `감자수프 1개 팔기 ${pay.toLocaleString('ko-KR')} JWD` })).toBeInTheDocument()
  })
})

describe('상점 창의 농산물 팔기 구역', () => {
  const rate = econRate(0)
  const shop = (farm: FarmState | null | undefined, onSellProduce = vi.fn()) => {
    render(<ShopPanel view={makeView({ farm })} busy={false} onSell={noop} onBuy={noop} onBuyBag={noop} onBuyTackle={noop} farm={farm} farmRate={rate} now={now} onSellProduce={onSellProduce} />)
    return onSellProduce
  }

  test('농산물이 있으면 구역이 보이고, 모두 팔기는 예전 출하함 때와 같은 items·seen을 보낸다', () => {
    const farm = farmWith({ stock: { radish: 10, wheat: 2 } })
    const onSell = shop(farm)
    expect(screen.getByRole('heading', { name: '농산물 팔기' })).toBeInTheDocument()
    const seen = sellQuote(farm, { radish: 10, wheat: 2 }, NOW, rate).pay
    fireEvent.click(screen.getByRole('button', { name: `모두 팔기 ${seen.toLocaleString('ko-KR')} JWD` }))
    expect(onSell).toHaveBeenCalledWith({ radish: 10, wheat: 2 }, seen)
  })

  test('농산물이 없거나 농장이 없으면 구역이 없다', () => {
    shop(newFarm())
    expect(screen.queryByRole('heading', { name: '농산물 팔기' })).not.toBeInTheDocument()
    cleanup()
    shop(null)
    expect(screen.queryByRole('heading', { name: '농산물 팔기' })).not.toBeInTheDocument()
    cleanup()
    shop(undefined)
    expect(screen.queryByRole('heading', { name: '농산물 팔기' })).not.toBeInTheDocument()
  })
})

describe('농장에 출하함이 없다', () => {
  test('고정물 bin이 없고, 옛 출하함 칸(17, 21)은 걸을 수 있다', () => {
    const ids = FARM_MAP.fixtures.map((f) => (f.act.kind === 'farm' ? f.act.id : ''))
    expect(ids).not.toContain('bin')
    expect(isWalkable(FARM_MAP, 17, 21, ALL_AREAS_OPEN)).toBe(true)
  })
})
