// 채비 창(UI 정리 2026-12-23): 찌 / 미끼 / 포션 탭.
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { GearPanel } from './GearPanel.tsx'
import { logic } from './logic.ts'

vi.mock('./sprites.ts', () => ({ spriteDataUrl: (name: string) => `data:${name}` }))
const view = logic.view(logic.init(), { now: 0, gold: 0 })
const names = () => screen.getAllByRole('tab').map((t) => t.textContent)

test('처음은 찌 탭이고, 탭을 누르면 넘겨받은 미끼·포션 내용으로 바뀐다', () => {
  render(<GearPanel view={view} busy={false} onEquip={() => {}} bait={<p>미끼 영역</p>} potion={<p>포션 영역</p>} />)
  expect(names()).toEqual(['찌', '미끼', '포션'])
  expect(screen.getByRole('group', { name: '신화의 힘' })).toBeInTheDocument()
  expect(screen.queryByText('미끼 영역')).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '미끼' }))
  expect(screen.getByText('미끼 영역')).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: '신화의 힘' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '포션' }))
  expect(screen.getByText('포션 영역')).toBeInTheDocument()
})

test('기능이 꺼져 내용이 없으면 탭도 없고, 쥐고 있던 탭이 사라지면 찌 탭으로 돌아온다', () => {
  render(<GearPanel view={view} busy={false} onEquip={() => {}} tab="potion" onTab={() => {}} />)
  expect(names()).toEqual(['찌'])
  expect(screen.getByRole('tab', { name: '찌' })).toHaveAttribute('aria-selected', 'true')
})
