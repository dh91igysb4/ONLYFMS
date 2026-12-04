import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FarmBedPanel, FarmBinPanel, FarmMachinePanel, FarmPenPanel, FarmSitePanel, FarmStoragePanel, farmArrivalNote, farmMessage } from './FarmPanels.tsx'
import type { AnimalSlot } from './farm/state.ts'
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
    const onPlant = vi.fn(async () => true)
    render(<FarmBedPanel farm={newFarm()} bed={0} now={now} gold={0} busy={false} onHarvest={vi.fn()} onPlant={onPlant} />)
    fireEvent.click(screen.getByRole('button', { name: /^무/ }))
    expect(screen.getByText('씨앗 6개 사용')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '빈 칸 모두 심기' }))
    expect(onPlant).toHaveBeenCalledWith(0, 'radish', undefined)
  })

  test('칸을 고르면 그 칸만 심고, 모자란 씨앗은 JWD(지갑이 모자라면 꺼짐)', () => {
    const onPlant = vi.fn(async () => true)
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

  test('고른 칸은 서버가 받아 준 뒤에만 지운다(실패하면 그대로)', async () => {
    let answer = false
    const onPlant = vi.fn(async () => answer)
    render(<FarmBedPanel farm={farmWith({ seeds: { wheat: 6 } })} bed={0} now={now} gold={0} busy={false} onHarvest={vi.fn()} onPlant={onPlant} />)
    fireEvent.click(screen.getByRole('button', { name: /^밀/ }))
    fireEvent.click(screen.getByRole('button', { name: '칸 3 빈 칸' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '고른 칸 심기 (1칸)' })) })
    expect(screen.getByRole('button', { name: '칸 3 빈 칸' })).toHaveAttribute('aria-pressed', 'true')
    answer = true
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '고른 칸 심기 (1칸)' })) })
    expect(screen.getByRole('button', { name: '칸 3 빈 칸' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: '빈 칸 모두 심기' })).toBeInTheDocument()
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
    expect(screen.getByText('한도를 넘은 작물(요리 재료 포함)은 씨앗값만 쳐 줘요')).toBeInTheDocument()
    rerender(<FarmBinPanel farm={newFarm()} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    expect(screen.getByText('창고가 비었어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /전체 팔기/ })).not.toBeInTheDocument()
  })
})

describe('FarmBinPanel 요리', () => {
  test('요리도 출하함 목록에 보이고, 판매 예상은 재료 작물 몫을 한도에서 뺀다', () => {
    const rate = econRate(0)
    const cap = Math.floor((rate * 30) / 100)
    // 한도를 다 쓴 날: 감자수프 = 4,900 − 재료 감자 3개의 작물 몫
    const farm = farmWith({ stock: { soup: 1 }, margin: { day: kstDate(NOW), used: cap } })
    render(<FarmBinPanel farm={farm} now={now} econRate={rate} busy={false} onSell={vi.fn()} />)
    const pay = sellQuote(farm, { soup: 1 }, NOW, rate).pay
    expect(pay).toBeLessThan(4900)
    expect(screen.getByText('감자수프 1개')).toBeInTheDocument()
    expect(screen.getByText('한도를 넘은 작물(요리 재료 포함)은 씨앗값만 쳐 줘요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `감자수프 1개 팔기 ${pay.toLocaleString('ko-KR')} JWD` })).toBeInTheDocument()
  })
})

describe('FarmMachinePanel', () => {
  const stove = (over: Partial<FarmState> = {}) => farmWith({ built: ['stove'], ...over })
  const job = (recipe: 'soup' | 'pickle' | 'chickenFeed', startAt: number, doneAt: number) => ({ recipe, startAt, doneAt })

  test('대기열 2칸(품목·남은 시간·다 됨·빈 칸), 다 된 것 꺼내기 → onRun(설비, [])', () => {
    const onRun = vi.fn()
    const farm = stove({ queues: { stove: [job('soup', NOW - 40 * MIN, NOW - 1), job('pickle', NOW - 1, NOW + 25 * MIN - 1)] } })
    render(<FarmMachinePanel farm={farm} facility="stove" now={now} gold={0} busy={false} onRun={onRun} />)
    const q = screen.getByRole('list', { name: '대기열' })
    expect(within(q).getByText('칸 1 감자수프')).toBeInTheDocument()
    expect(within(q).getByText('다 됨')).toBeInTheDocument()
    expect(within(q).getByText('칸 2 무 피클')).toBeInTheDocument()
    expect(within(q).getByText('25분')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '다 된 것 꺼내기 (1개)' }))
    expect(onRun).toHaveBeenCalledWith('stove', [])
    cleanup()
    render(<FarmMachinePanel farm={stove()} facility="stove" now={now} gold={0} busy={false} onRun={onRun} />)
    expect(within(screen.getByRole('list', { name: '대기열' })).getAllByText(/빈 칸/)).toHaveLength(2)
    expect(screen.getByRole('button', { name: '다 된 것 꺼내기 (0개)' })).toBeDisabled()
  })

  test('품목 목록: 재료(가진 것)·시간·수수료·판매가, 넣기 → onRun(설비, [품목]). 재료가 없으면 꺼짐', () => {
    const onRun = vi.fn()
    render(<FarmMachinePanel farm={stove({ stock: { potato: 3, radish: 1 } })} facility="stove" now={now} gold={1000} busy={false} onRun={onRun} />)
    const list = screen.getByRole('list', { name: '품목' })
    expect(within(list).getByText('감자 3 (가진 것 3) · 40분 · 수수료 200 JWD · 판매가 4,900 JWD')).toBeInTheDocument()
    expect(within(list).getAllByRole('button')).toHaveLength(4)
    expect(screen.getByRole('button', { name: '무 피클 넣기' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '당근양파스튜 넣기' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '감자수프 넣기' }))
    expect(onRun).toHaveBeenCalledWith('stove', ['soup'])
  })

  test('빈 칸이 없으면 넣기가 모두 꺼지고 "빈 칸이 없어요", 다 된 칸은 꺼내며 비므로 넣을 수 있다', () => {
    const busyQ = { stove: [job('soup', NOW, NOW + 40 * MIN), job('soup', NOW + 40 * MIN, NOW + 80 * MIN)] }
    const { rerender } = render(<FarmMachinePanel farm={stove({ stock: { potato: 9 }, queues: busyQ })} facility="stove" now={now} gold={9999} busy={false} onRun={vi.fn()} />)
    expect(screen.getByRole('button', { name: '감자수프 넣기' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('빈 칸이 없어요')
    const oneDone = { stove: [job('soup', NOW - 80 * MIN, NOW - 40 * MIN), job('soup', NOW - 40 * MIN, NOW + 5 * MIN)] }
    rerender(<FarmMachinePanel farm={stove({ stock: { potato: 9 }, queues: oneDone })} facility="stove" now={now} gold={9999} busy={false} onRun={vi.fn()} />)
    expect(screen.getByRole('button', { name: '감자수프 넣기' })).toBeEnabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  test('수수료가 지갑보다 크면 꺼짐, 사료 분쇄기는 판매가 대신 사료 개수', () => {
    render(<FarmMachinePanel farm={stove({ stock: { potato: 3 } })} facility="stove" now={now} gold={199} busy={false} onRun={vi.fn()} />)
    expect(screen.getByRole('button', { name: '감자수프 넣기' })).toBeDisabled()
    cleanup()
    render(<FarmMachinePanel farm={farmWith({ built: ['mill'], stock: { radish: 1 } })} facility="mill" now={now} gold={999} busy={false} onRun={vi.fn()} />)
    expect(screen.getByText('무 1 (가진 것 1) · 30분 · 수수료 40 JWD · 닭 사료 3개')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '닭 사료 넣기' })).toBeEnabled()
  })
})

describe('FarmSitePanel', () => {
  const mats = { wood: 100, stone: 100, iron: 100, crystal: 0, goldOre: 0 }
  const site = (farm: FarmState, id: Parameters<typeof FarmSitePanel>[0]['id'], gold = 999_999, m = mats, onBuild = vi.fn()) =>
    render(<FarmSitePanel farm={farm} mats={m} id={id} gold={gold} busy={false} onBuild={onBuild} />)

  test('비용·재료·조건을 보이고, 수확한 날이 모자라면 "수확한 날이 n일 더 필요해요"·짓기 꺼짐', () => {
    site(farmWith({ harvestDays: 0 }), 'stove')
    expect(screen.getByText('18,000 JWD')).toBeInTheDocument()
    expect(screen.getByText('나무 8개 (가진 것 100)')).toBeInTheDocument()
    expect(screen.getByText('돌 6개 (가진 것 100)')).toBeInTheDocument()
    expect(screen.queryByText(/^철/)).not.toBeInTheDocument()
    expect(screen.getByText('수확한 날 0/1일')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('수확한 날이 1일 더 필요해요')
    expect(screen.getByRole('button', { name: '짓기 (18,000 JWD)' })).toBeDisabled()
  })

  test('앞 시설이 없으면 "{시설}을 먼저 지어야 해요"', () => {
    site(farmWith({ built: ['field12'] }), 'pen')
    expect(screen.getByRole('status')).toHaveTextContent('밭 18칸을 먼저 지어야 해요')
    expect(screen.getByRole('button', { name: /^짓기/ })).toBeDisabled()
    cleanup()
    site(farmWith({ built: [] }), 'coop')
    expect(screen.getByRole('status')).toHaveTextContent('조리대를 먼저 지어야 해요')
  })

  test('재료가 모자라면 "재료가 부족해요", JWD가 모자라면 "JWD가 부족해요"', () => {
    site(farmWith({ harvestDays: 1 }), 'stove', 999_999, { wood: 7, stone: 6, iron: 0, crystal: 0, goldOre: 0 })
    expect(screen.getByRole('status')).toHaveTextContent('재료가 부족해요')
    expect(screen.getByRole('button', { name: /^짓기/ })).toBeDisabled()
    cleanup()
    site(farmWith({ harvestDays: 1 }), 'stove', 17_999)
    expect(screen.getByRole('status')).toHaveTextContent('JWD가 부족해요')
    expect(screen.getByRole('button', { name: /^짓기/ })).toBeDisabled()
  })

  test('조건을 채우면 짓기 → onBuild(시설, 화면이 본 값)', () => {
    const onBuild = vi.fn()
    site(farmWith({ harvestDays: 1 }), 'stove', 18_000, mats, onBuild)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '짓기 (18,000 JWD)' }))
    expect(onBuild).toHaveBeenCalledWith('stove', 18000)
  })
})

describe('FarmPenPanel', () => {
  const H = 3_600_000
  const hen = (over: Partial<AnimalSlot>): AnimalSlot => ({ id: 1, kind: 'chicken', fedAt: null, cycles: 0, ready: 0, ...over })
  const coop = (animals: AnimalSlot[], over: Partial<FarmState> = {}) => farmWith({ built: ['stove', 'coop'], animals, ...over })

  test('마리별 상태: 먹는 중(남은 시간)·달걀 수거 대기·배고파요, 사료 재고 줄', () => {
    const farm = coop([hen({ id: 1, fedAt: NOW - 1 * H }), hen({ id: 2, fedAt: NOW - 6 * H }), hen({ id: 3 })], { feed: { chicken: 2 } })
    render(<FarmPenPanel farm={farm} facility="coop" now={now} gold={0} busy={false} onTend={vi.fn()} onBuy={vi.fn()} />)
    const list = screen.getByRole('list', { name: '닭' })
    expect(within(list).getByText('먹는 중 · 5시간')).toBeInTheDocument()
    expect(within(list).getByText('달걀 1개 수거 대기')).toBeInTheDocument()
    expect(within(list).getByText('배고파요')).toBeInTheDocument()
    expect(screen.getByText('닭 사료 2개 · 없으면 한 마리 160 JWD')).toBeInTheDocument()
  })

  test('돼지: 첫 주기 중이면 "먹는 중 · 1/2번째", 둘째가 끝나면 "출하 준비"', () => {
    const farm = farmWith({
      built: ['pen'],
      animals: [{ id: 1, kind: 'pig', fedAt: NOW - H, cycles: 0, ready: 0 }, { id: 2, kind: 'pig', fedAt: NOW - 24 * H, cycles: 1, ready: 0 }],
    })
    render(<FarmPenPanel farm={farm} facility="pen" now={now} gold={0} busy={false} onTend={vi.fn()} onBuy={vi.fn()} />)
    expect(screen.getByText('먹는 중 · 23시간 (1/2번째)')).toBeInTheDocument()
    expect(screen.getByText('출하 준비 (돼지고기 4개)')).toBeInTheDocument()
  })

  test('"모두 수거하고 먹이 주기" → onTend(시설), 가축이 없으면 꺼짐', () => {
    const onTend = vi.fn()
    const { rerender } = render(<FarmPenPanel farm={coop([])} facility="coop" now={now} gold={0} busy={false} onTend={onTend} onBuy={vi.fn()} />)
    expect(screen.getByText('아직 가축이 없어요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '모두 수거하고 먹이 주기' })).toBeDisabled()
    rerender(<FarmPenPanel farm={coop([hen({})])} facility="coop" now={now} gold={0} busy={false} onTend={onTend} onBuy={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '모두 수거하고 먹이 주기' }))
    expect(onTend).toHaveBeenCalledWith('coop')
  })

  test('"닭 사기 (2,000 JWD)" → onBuy(종, 값). 가득 차거나 JWD가 모자라면 꺼짐', () => {
    const onBuy = vi.fn()
    const { rerender } = render(<FarmPenPanel farm={coop([hen({})])} facility="coop" now={now} gold={2000} busy={false} onTend={vi.fn()} onBuy={onBuy} />)
    expect(screen.getByText('닭 1/3마리')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '닭 사기 (2,000 JWD)' }))
    expect(onBuy).toHaveBeenCalledWith('chicken', 2000)
    rerender(<FarmPenPanel farm={coop([hen({})])} facility="coop" now={now} gold={1999} busy={false} onTend={vi.fn()} onBuy={onBuy} />)
    expect(screen.getByRole('button', { name: '닭 사기 (2,000 JWD)' })).toBeDisabled()
    const full = coop([hen({ id: 1 }), hen({ id: 2 }), hen({ id: 3 })])
    rerender(<FarmPenPanel farm={full} facility="coop" now={now} gold={99999} busy={false} onTend={vi.fn()} onBuy={onBuy} />)
    expect(screen.getByRole('button', { name: '닭 사기 (2,000 JWD)' })).toBeDisabled()
    expect(screen.getByText('우리가 가득 찼어요')).toBeInTheDocument()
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
  test('들어올 때: 수거할 달걀·우유 n개, 출하할 돼지 n마리', () => {
    const H = 3_600_000
    const farm = farmWith({
      animals: [
        { id: 1, kind: 'chicken', fedAt: NOW - 6 * H, cycles: 0, ready: 0 },
        { id: 2, kind: 'chicken', fedAt: null, cycles: 0, ready: 1 },
        { id: 3, kind: 'cow', fedAt: NOW - 12 * H, cycles: 0, ready: 0 },
        { id: 4, kind: 'pig', fedAt: NOW - 24 * H, cycles: 1, ready: 0 },
        { id: 5, kind: 'pig', fedAt: NOW - 24 * H, cycles: 0, ready: 0 },
      ],
      plots: [{ crop: 'radish', readyAt: NOW }, null, null, null, null, null],
    })
    expect(farmArrivalNote(farm, NOW)).toBe('다 자란 작물 1칸, 수거할 달걀 2개, 우유 1개, 출하할 돼지 1마리')
    expect(farmArrivalNote(farmWith({ animals: [{ id: 1, kind: 'cow', fedAt: NOW, cycles: 0, ready: 0 }] }), NOW)).toBeNull()
  })
  test('들어올 때: 다 된 요리 n개(사료는 따로 다 된 사료 n개)', () => {
    const farm = farmWith({
      built: ['stove', 'oven', 'mill'],
      queues: {
        stove: [{ recipe: 'soup', startAt: NOW - 50 * MIN, doneAt: NOW - 10 * MIN }, { recipe: 'pickle', startAt: NOW - 10 * MIN, doneAt: NOW }],
        oven: [{ recipe: 'bread', startAt: NOW, doneAt: NOW + 50 * MIN }],
        mill: [{ recipe: 'chickenFeed', startAt: NOW - 30 * MIN, doneAt: NOW }],
      },
    })
    expect(farmArrivalNote(farm, NOW)).toBe('다 된 요리 2개, 다 된 사료 3개')
  })
  test('설비 오류 문구', () => {
    expect(farmMessage('no_inputs')).toBe('재료가 부족해요')
    expect(farmMessage('queue_full')).toBe('빈 칸이 없어요')
    expect(farmMessage('bad_recipe')).toMatch(/새로고침/)
  })
  test('가축·시설 오류 문구', () => {
    expect(farmMessage('no_animals')).toBe('가축이 없어요')
    expect(farmMessage('full')).toBe('우리가 가득 찼어요')
    expect(farmMessage('no_facility')).toBe('시설을 먼저 지어야 해요')
    expect(farmMessage('not_enough_mats')).toBe('재료가 부족해요')
    expect(farmMessage('harvest_days')).toMatch(/수확한 날/)
  })
  test('농장 오류 문구(창고가 가득), 모르는 코드는 null', () => {
    expect(farmMessage('stock_full')).toBe('창고가 가득 찼어요')
    expect(farmMessage('nothing_ready')).toBe('다 자란 작물이 없어요')
    expect(farmMessage('price_mismatch')).toMatch(/금액이 바뀌었어요/)
    expect(farmMessage('whatever')).toBeNull()
  })
})
