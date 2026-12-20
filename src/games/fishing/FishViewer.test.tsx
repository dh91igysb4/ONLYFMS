import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { DexPanel } from './Menus.tsx'
import type { View } from './logic.ts'
import { mountCatchView } from '../../../valley-blockout/catch-view.mjs'

vi.mock('../../../valley-blockout/catch-view.mjs', () => ({ mountCatchView: vi.fn() }))
vi.mock('./sprites.ts', () => ({ spriteDataUrl: () => 'data:thumb' }))

test('도감은 발견한 종만 3D로 열고 지역 변경과 2D 전환 시 뷰어를 닫는다', async () => {
  const dispose = vi.fn(), inspect = vi.fn()
  vi.mocked(mountCatchView).mockClear().mockReturnValue({ select: vi.fn(), pause: vi.fn(), inspect, dispose })
  try {
    const view = { dex: { anchovy: { count: 1, maxCm: 8 } }, legends: [] } as unknown as View
    const { rerender } = render(<DexPanel view={view} currentArea="village" models />)
    const buttons = () => screen.queryAllByRole('button', { name: /3D 보기/ })
    expect(buttons()).toHaveLength(1)
    fireEvent.click(buttons()[0])
    await waitFor(() => expect(mountCatchView).toHaveBeenCalledWith(screen.getByLabelText('멸치 3D 모형'), 'anchovy', false))
    fireEvent.click(screen.getByRole('button', { name: '2배 확대' }))
    expect(inspect).toHaveBeenLastCalledWith(false, true)
    fireEvent.click(screen.getByRole('button', { name: '전체 보기' }))
    expect(inspect).toHaveBeenLastCalledWith(false, false)
    fireEvent.click(screen.getAllByRole('tab')[1])
    expect(dispose).toHaveBeenCalledOnce()
    expect(buttons()).toHaveLength(0)
    fireEvent.click(screen.getAllByRole('tab')[0])
    fireEvent.click(buttons()[0])
    await waitFor(() => expect(mountCatchView).toHaveBeenCalledTimes(2))
    rerender(<DexPanel view={view} currentArea="village" />)
    expect(dispose).toHaveBeenCalledTimes(2)
    expect(buttons()).toHaveLength(0)
  } finally {
    vi.restoreAllMocks()
  }
})

test('색이 다른 물고기 도감은 어종별로 세고 발견한 색만 같은 3D 뷰어에서 비교한다', async () => {
  const select = vi.fn(), dispose = vi.fn()
  vi.mocked(mountCatchView).mockClear().mockReturnValue({ select, pause: vi.fn(), inspect: vi.fn(), dispose })
  const view = {
    legends: ['grouper', 'dragon-king', 'moon-eoreumchi'],
    dex: {
      grouper: { count: 7, maxCm: 135, shinyCount: 2 },
      'dragon-king': { count: 1, maxCm: 750 },
      'moon-eoreumchi': { count: 1, maxCm: 85 },
      anchovy: { count: 1, maxCm: 8 },
    },
  } as unknown as View
  render(<DexPanel view={view} currentArea="village" models />)
  expect(screen.getByText('4/215종')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '색이 다른 물고기 1/16종' }))
  expect(screen.getByText(/2\.5%/)).toBeInTheDocument()
  expect(screen.getByText('다른 색 2마리')).toBeInTheDocument()
  expect(screen.queryByText('멸치')).toBeNull()
  expect(screen.queryByText('빙해 대왕게')).toBeNull()
  expect(screen.getAllByText('???')).toHaveLength(13)
  expect(screen.getByText(/안개 계곡 · 여울/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '색이 다른 용왕 보기' })).toBeNull()
  expect(screen.getByRole('img', { name: '색이 다른 다금바리' })).toHaveAttribute('data-shiny', 'true')
  fireEvent.click(screen.getByRole('button', { name: '색이 다른 다금바리 3D 보기' }))
  const canvas = screen.getByLabelText('색이 다른 다금바리 3D 모형')
  await waitFor(() => expect(mountCatchView).toHaveBeenCalledWith(canvas, 'grouper', true))
  fireEvent.click(screen.getByRole('button', { name: '다금바리 일반색 보기' }))
  expect(screen.getByLabelText('다금바리 3D 모형')).toBe(canvas)
  expect(screen.getByRole('img', { name: '다금바리' })).not.toHaveAttribute('data-shiny')
  expect(select).toHaveBeenLastCalledWith('grouper', false)
  fireEvent.click(screen.getByRole('button', { name: '색이 다른 다금바리 보기' }))
  expect(select).toHaveBeenLastCalledWith('grouper', true)
  expect(mountCatchView).toHaveBeenCalledOnce()
  expect(dispose).not.toHaveBeenCalled()
})

test('황금 쏘가리의 도감 이름은 현재 표시한 색을 따른다', () => {
  const view = {
    legends: ['golden-mandarin'],
    dex: { 'golden-mandarin': { count: 2, maxCm: 78, shinyCount: 1 } },
  } as unknown as View
  render(<DexPanel view={view} />)
  fireEvent.click(screen.getByRole('button', { name: '색이 다른 물고기 1/16종' }))
  expect(screen.getByText('색이 다른 황금 쏘가리')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '황금 쏘가리 일반색 보기' }))
  expect(screen.getByText('황금 쏘가리')).toBeInTheDocument()
  expect(screen.queryByText('색이 다른 황금 쏘가리')).toBeNull()
})
