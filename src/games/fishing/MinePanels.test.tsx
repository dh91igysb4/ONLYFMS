import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EnergyBar, GemSellSection, MineFloorPanel, MineRepairPanel } from './MinePanels.tsx'

describe('MineRepairPanel', () => {
  it('보수 패널: 나무가 모자라면 버튼이 꺼지고 지금 개수를 보여 준다', () => {
    render(<MineRepairPanel wood={12} hasIsle onRepair={vi.fn()} />)
    expect(screen.getByRole('button', { name: /보수/ })).toBeDisabled()
    expect(screen.getByText(/지금 12/)).toBeInTheDocument()
    expect(screen.getByText('나무 20이 필요합니다 (지금 12)')).toBeInTheDocument()
  })
  it('보수 패널: 섬이 없으면 안내만', () => {
    render(<MineRepairPanel wood={20} hasIsle={false} onRepair={vi.fn()} />)
    expect(screen.getByText('내 섬을 먼저 골라야 합니다')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
  it('보수 패널: 나무가 넉넉하면 누를 수 있다', () => {
    const onRepair = vi.fn()
    render(<MineRepairPanel wood={25} hasIsle onRepair={onRepair} />)
    fireEvent.click(screen.getByRole('button', { name: /보수/ }))
    expect(onRepair).toHaveBeenCalledTimes(1)
  })
})

describe('MineFloorPanel', () => {
  it('층 고르기: 1층과 도달한 엘리베이터 층', () => {
    const onGo = vi.fn()
    render(<MineFloorPanel deepest={17} here="door" onGo={onGo} />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['1층', '5층', '10층', '15층'])
    expect(screen.getByText('층을 고르면 체력 1이 듭니다')).toBeInTheDocument()
    fireEvent.click(screen.getByText('10층'))
    expect(onGo).toHaveBeenCalledWith(10)
  })
  it('엘리베이터 층에서는 입구로 가기도 있고 지금 층은 없다', () => {
    const onGo = vi.fn()
    render(<MineFloorPanel deepest={17} here={10} onGo={onGo} />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['폐광 입구로', '1층', '5층', '15층'])
    fireEvent.click(screen.getByText('폐광 입구로'))
    expect(onGo).toHaveBeenCalledWith('door')
  })
})

describe('GemSellSection', () => {
  it('보석 팔기: 합계를 seen으로 보낸다', () => {
    const onSell = vi.fn()
    render(<GemSellSection gems={{ amethyst: 2, ruby: 1 }} onSell={onSell} />)
    expect(screen.getByText(/7,000 JWD/)).toBeInTheDocument()
    expect(screen.getByText(/1,500 JWD/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /모두 팔기/ }))
    expect(onSell).toHaveBeenCalledWith({ amethyst: 2, ruby: 1 }, 7000)
  })
  it('보석이 없으면 그리지 않는다', () => {
    const { container } = render(<GemSellSection gems={{}} onSell={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })
  it('busy면 버튼이 꺼진다', () => {
    render(<GemSellSection gems={{ diamond: 1 }} busy onSell={vi.fn()} />)
    expect(screen.getByRole('button', { name: /모두 팔기/ })).toBeDisabled()
  })
})

describe('MineFloorPanel 이어 하기', () => {
  it('머무는 층이 있으면 맨 앞에 "n층 이어 하기", 누르면 resume', () => {
    const onGo = vi.fn()
    render(<MineFloorPanel deepest={17} here="door" resume={7} onGo={onGo} />)
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['7층 이어 하기', '1층', '5층', '10층', '15층'])
    fireEvent.click(screen.getByText('7층 이어 하기'))
    expect(onGo).toHaveBeenCalledWith('resume')
    expect(screen.getByText('층을 고르면 체력 1이 듭니다 (이어 하기는 그대로)')).toBeInTheDocument()
  })
  it('resume이 null이면 버튼이 없다', () => {
    render(<MineFloorPanel deepest={5} here="door" resume={null} onGo={vi.fn()} />)
    expect(screen.queryByText(/이어 하기/)).not.toBeInTheDocument()
  })
})

describe('EnergyBar', () => {
  it('meter 역할·라벨·값·글', () => {
    render(<EnergyBar energy={87.6} max={300} />)
    const m = screen.getByRole('meter', { name: '체력' })
    expect(m).toHaveAttribute('aria-valuenow', '87')
    expect(m).toHaveAttribute('aria-valuemax', '300')
    expect(m).toHaveTextContent('체력 87/300')
  })
  it('범위를 넘는 값은 줄인다', () => {
    render(<EnergyBar energy={999} max={300} />)
    expect(screen.getByRole('meter')).toHaveTextContent('체력 300/300')
  })
})
