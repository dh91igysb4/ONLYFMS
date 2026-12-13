import { render, screen, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { ValleyPanel } from './ValleyPanel.tsx'
import { newIsle } from './logic.ts'
import { newFarm } from './farm/state.ts'

const NOW = 1_800_000_000_000

describe('ValleyPanel (내 밸리 창)', () => {
  test('섬이 없으면 가는 길을 알려 주고 할 일은 비어 있다', () => {
    render(<ValleyPanel view={{ isle: null, farm: null, mine: null }} now={NOW} farmOn />)
    expect(screen.getByText('아직 내 섬이 없습니다. 마을 선착장에서 배를 타고 섬을 고릅니다')).toBeInTheDocument()
    expect(screen.getByText('내 섬을 고르면 밸리 생활이 시작됩니다')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '농장' })).getByText(/섬 선착장에서 농장으로/)).toBeInTheDocument()
  })

  test('다 자란 작물·빈 밭·벨 나무가 오늘 할 일에 뜬다', () => {
    const farm = newFarm()
    farm.plots = [{ crop: 'radish', readyAt: NOW - 1 }, null, null, null, null, null]
    render(<ValleyPanel view={{ isle: newIsle('crescent'), farm, mine: null }} now={NOW} farmOn />)
    const todo = screen.getByRole('region', { name: '오늘 할 일' })
    expect(within(todo).getByText('밭에 다 자란 작물 1칸')).toBeInTheDocument()
    expect(within(todo).getByText('빈 밭 5칸')).toBeInTheDocument()
    expect(within(todo).getByText(/숲에서 오늘의 나무 베기/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '내 섬' })).getByText('개간 0/8구역')).toBeInTheDocument()
  })

  test('농장 플래그가 꺼지면 농장 카드가 없다', () => {
    render(<ValleyPanel view={{ isle: null, farm: null, mine: null }} now={NOW} farmOn={false} />)
    expect(screen.queryByRole('region', { name: '농장' })).not.toBeInTheDocument()
  })
})
