import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { YachtSolo } from './YachtSolo.tsx'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

function expectStats(...parts: string[]) {
  const stats = screen.getByRole('status')
  for (const part of parts) expect(stats).toHaveTextContent(part)
}

function playAllRounds() {
  const sheet = within(screen.getByRole('table'))
  for (let round = 1; round <= 13; round++) {
    expectStats(`라운드${round} / 13`)
    click('굴리기 (0/3)')
    fireEvent.click(sheet.getAllByRole('button')[0])
  }
}

test('솔로 13라운드 완료 후 다시 해도 이 기기의 계정별 최고 점수를 유지한다', () => {
  const rng = vi.spyOn(Math, 'random').mockReturnValue(0.99)
  const game = render(<YachtSolo playerId="a" onExit={vi.fn()} />)
  expect(screen.getByRole('radio', { name: '2D' })).toBeChecked()
  expect(screen.getAllByRole('columnheader')).toHaveLength(2)
  playAllRounds() // 모두 6 → 식스·초이스·3카인드·4카인드 각 30점, 요트 50점
  expectStats('최고 기록!', '최종 점수170점', '이 기기 최고170점')
  expect(screen.queryByRole('button', { name: /굴리기/ })).toBeNull()

  click('다시 하기')
  expectStats('현재 점수0점', '이 기기 최고170점')
  rng.mockReturnValue(0)
  playAllRounds()
  expectStats('게임 완료', '최종 점수70점', '이 기기 최고170점')

  game.unmount()
  const other = render(<YachtSolo playerId="b" onExit={vi.fn()} />)
  expectStats('이 기기 최고–')
  other.unmount()
  render(<YachtSolo playerId="a" onExit={vi.fn()} />)
  expectStats('이 기기 최고170점')
})

test('첫 라운드 재시작 취소 시 고정을 유지하고, 확인하면 새 판에 고정이 남지 않는다', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<YachtSolo playerId="a" onExit={vi.fn()} />)
  click('굴리기 (0/3)')
  fireEvent.click(screen.getAllByRole('button', { name: /^주사위/ })[0])
  click('처음부터 다시 시작')
  expect(screen.getByRole('button', { pressed: true })).toBeEnabled()
  click('처음부터 다시 시작')
  expect(confirm).toHaveBeenCalledTimes(2)
  click('굴리기 (0/3)')
  expect(screen.getAllByRole('button', { pressed: false })).toHaveLength(5)
})

test('진행 중 대전으로 나가기를 취소하면 계속 플레이하고, 확인하면 나간다', () => {
  const exit = vi.fn()
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<YachtSolo playerId="a" onExit={exit} />)
  click('굴리기 (0/3)')
  click('대전')
  expect(exit).not.toHaveBeenCalled()
  click('굴리기 (1/3)')
  click('대전')
  expect(exit).toHaveBeenCalledOnce()
})
