import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { DexPanel } from './Menus.tsx'
import type { View } from './logic.ts'
import { mountCatchView } from '../../../valley-blockout/catch-view.mjs'

vi.mock('../../../valley-blockout/catch-view.mjs', () => ({ mountCatchView: vi.fn() }))

test('도감은 발견한 종만 3D로 열고 지역 변경과 2D 전환 시 뷰어를 닫는다', async () => {
  const dispose = vi.fn(), inspect = vi.fn()
  vi.mocked(mountCatchView).mockReturnValue({ select: vi.fn(), pause: vi.fn(), inspect, dispose })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn() } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:thumb')
  try {
    const view = { dex: { anchovy: { count: 1, maxCm: 8 } }, legends: [] } as unknown as View
    const { rerender } = render(<DexPanel view={view} currentArea="village" models />)
    const buttons = () => screen.queryAllByRole('button', { name: /3D 보기/ })
    expect(buttons()).toHaveLength(1)
    fireEvent.click(buttons()[0])
    await waitFor(() => expect(mountCatchView).toHaveBeenCalledWith(screen.getByLabelText('멸치 3D 모형'), 'anchovy'))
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
