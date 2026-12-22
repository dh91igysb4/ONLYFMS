import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Game } from './Game.tsx'
import type { YState } from './logic.ts'
import { freshSolo } from './solo.ts'
import type { DiceTray } from './diceTray.ts'

const create = vi.hoisted(() => vi.fn())
vi.mock('./diceTray.ts', () => ({ createDiceTray: create }))

afterEach(() => {
  vi.unstubAllGlobals()
  create.mockReset()
  localStorage.clear()
})

function board(view: YState, spectator = false) {
  return <Game view={view} mySeat={spectator ? null : 0} toMove={0} finished={false}
    busy={false} error={null} names={['A', 'B']} onAction={vi.fn()} />
}

const first: YState = { ...freshSolo(), rolls: 1, dice: [6, 5, 1, 2, 4] }

test('3D 대전은 새 결과만 굴리고, 선택한 순서대로 보관한 눈은 다시 굴리지 않는다', async () => {
  vi.stubGlobal('WebGL2RenderingContext', class {})
  const show = vi.fn<DiceTray['show']>()
  const dispose = vi.fn()
  create.mockReturnValue({ show, dispose })
  const game = render(board(freshSolo()))
  await waitFor(() => expect(show).toHaveBeenCalledTimes(1))
  game.rerender(board(first))
  expect(show.mock.lastCall?.[3]).toBe('roll')
  expect(screen.getByRole('button', { name: /굴리기/ })).toBeDisabled()
  expect(screen.queryByRole('button', { name: /기록/ })).toBeNull()
  game.rerender(board({ ...first, dice: [...first.dice] }))
  expect(show).toHaveBeenCalledTimes(2)
  act(() => show.mock.lastCall![4]())
  fireEvent.click(screen.getByRole('button', { name: '주사위 4' }))
  fireEvent.click(screen.getByRole('button', { name: '주사위 5' }))
  expect(show.mock.lastCall?.[3]).toBe('place')
  expect(screen.getByRole('button', { name: '주사위 4, 고정됨' })).toHaveStyle({ left: '10%', top: '10%' })
  expect(screen.getByRole('button', { name: '주사위 5, 고정됨' })).toHaveStyle({ left: '30%', top: '10%' })

  const second = { ...first, rolls: 2, dice: [2, 5, 3, 3, 4], kept: [1, 4] }
  game.rerender(board(second))
  expect(show.mock.lastCall).toMatchObject([second.dice, expect.any(Array), second.kept, 'roll', expect.any(Function)])
  expect(screen.getByRole('button', { name: '주사위 4, 고정됨' })).toHaveStyle({ left: '10%' })
  fireEvent.click(screen.getByRole('radio', { name: '2D' }))
  expect(dispose).toHaveBeenCalledOnce()
  expect(screen.getByRole('button', { name: '주사위 5, 고정됨' })).toBeEnabled()
  expect(screen.getByRole('button', { name: '초이스 칸에 17점 기록' })).toBeEnabled()
  game.unmount()
  render(board(second))
  expect(screen.getByRole('radio', { name: '2D' })).toBeChecked()
  expect(create).toHaveBeenCalledOnce()
})

test('관전 중 재접속은 정지 화면으로 복원하고 그래픽 장치를 잃으면 2D로 돌아온다', async () => {
  vi.stubGlobal('WebGL2RenderingContext', class {})
  const show = vi.fn<DiceTray['show']>()
  const dispose = vi.fn()
  create.mockReturnValue({ show, dispose })
  render(board({ ...first, rolls: 2, kept: [2] }, true))
  await waitFor(() => expect(show.mock.lastCall?.[3]).toBe('still'))
  expect(screen.getByRole('button', { name: '주사위 1, 고정됨' })).toHaveStyle({ top: '10%' })
  act(() => create.mock.calls[0][1]())
  expect(dispose).toHaveBeenCalledOnce()
  expect(screen.getByRole('radio', { name: '2D' })).toBeChecked()
  expect(screen.getByRole('button', { name: '주사위 1, 고정됨' })).toBeDisabled()
  expect(screen.getByRole('button', { name: /굴리기/ })).toBeDisabled()
})

test('동작 줄이기 환경에서는 기본 2D로 바로 플레이한다', () => {
  vi.stubGlobal('WebGL2RenderingContext', class {})
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  render(board(first))
  expect(screen.getByRole('radio', { name: '2D' })).toBeChecked()
  expect(screen.getByRole('button', { name: '굴리기 (1/3)' })).toBeEnabled()
  expect(create).not.toHaveBeenCalled()
})
