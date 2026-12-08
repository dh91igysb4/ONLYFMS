import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ToolBar } from './ToolBar.tsx'

vi.mock('./sprites.ts', async (importOriginal) => ({
  SPRITES: (await importOriginal<typeof import('./sprites.ts')>()).SPRITES,
  spriteDataUrl: vi.fn((name: string) => `data:${name}`),
}))

describe('ToolBar', () => {
  it('네 칸, 고른 칸 표시, 잠긴 칸은 못 고른다', () => {
    const onPick = vi.fn()
    render(<ToolBar held="axe" tiers={{ rod: '대나무', axe: 2, pick: null, shovel: null }} locked={false} onPick={onPick} />)
    expect(screen.getAllByRole('button')).toHaveLength(4)
    expect(screen.getByRole('button', { name: /도끼/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /낚싯대/ }).getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: /곡괭이/ }))
    expect(onPick).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /곡괭이/ }).getAttribute('title')).toContain('내 섬을 고르면 생깁니다')
    expect(screen.getByRole('button', { name: /곡괭이/ }).getAttribute('aria-label')).toContain('내 섬을 고르면 생깁니다')
    fireEvent.click(screen.getByRole('button', { name: /낚싯대/ }))
    expect(onPick).toHaveBeenCalledWith('rod')
  })

  it('칸마다 그림·이름·단계와 단축키 숫자를 보인다(낚싯대 단계는 장착 낚싯대 짧은 이름)', () => {
    render(<ToolBar held="rod" tiers={{ rod: '카본', axe: 2, pick: 3, shovel: 1 }} locked={false} onPick={() => {}} />)
    const rod = screen.getByRole('button', { name: /낚싯대/ })
    expect(rod).toHaveTextContent('낚싯대')
    expect(rod).toHaveTextContent('카본')
    expect(rod).toHaveTextContent('1')
    expect(rod.getAttribute('aria-keyshortcuts')).toBe('1')
    expect(rod.querySelector('img')?.getAttribute('src')).toBe('data:rod-1')
    const pick = screen.getByRole('button', { name: /곡괭이/ })
    expect(pick).toHaveTextContent('3단계')
    expect(pick.getAttribute('aria-keyshortcuts')).toBe('3')
    expect(pick.querySelector('img')?.getAttribute('src')).toBe('data:tool-pick')
  })

  it('locked면 어떤 칸도 고를 수 없다', () => {
    const onPick = vi.fn()
    render(<ToolBar held="rod" tiers={{ rod: '대나무', axe: 1, pick: 1, shovel: 1 }} locked onPick={onPick} />)
    for (const b of screen.getAllByRole('button')) fireEvent.click(b)
    expect(onPick).not.toHaveBeenCalled()
  })
})
