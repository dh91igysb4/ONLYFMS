import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { BoatPanel, DecoPanel, IsleChoosePanel, sameGroundHint, WorkbenchPanel } from './IslePanels.tsx'
import { newIsle } from './logic.ts'
import { BOMB_COST } from './mine/data.ts'

const noop = () => {}

describe('BoatPanel', () => {
  test('세 목적지 버튼, 친구 목록 없음(누르기 전)', () => {
    render(<BoatPanel busy={false} friends={null} note={null} onIsland={noop} onMine={noop} onFriends={noop} onFriend={noop} />)
    for (const name of ['섬', '내 섬', '친구 섬']) expect(screen.getByRole('button', { name })).toBeEnabled()
    expect(screen.queryByText('아직 섬이 있는 친구가 없습니다')).not.toBeInTheDocument()
  })
  test('빈 목록 안내, 친구를 누르면 그 친구, 안내 문구', () => {
    const onFriend = vi.fn()
    const { rerender } = render(<BoatPanel busy={false} friends={[]} note={null} onIsland={noop} onMine={noop} onFriends={noop} onFriend={onFriend} />)
    expect(screen.getByText('아직 섬이 있는 친구가 없습니다')).toBeInTheDocument()
    const mj = { id: 'x', handle: 'mj', avatar: null }
    rerender(<BoatPanel busy={false} friends={[mj]} note="섬에 갈 수 없습니다" onIsland={noop} onMine={noop} onFriends={noop} onFriend={onFriend} />)
    fireEvent.click(screen.getByRole('button', { name: 'mj의 섬' }))
    expect(onFriend).toHaveBeenCalledWith(mj)
    expect(screen.getByRole('status')).toHaveTextContent('섬에 갈 수 없습니다')
  })
  test('busy면 버튼이 꺼진다', () => {
    render(<BoatPanel busy friends={null} note={null} onIsland={noop} onMine={noop} onFriends={noop} onFriend={noop} />)
    expect(screen.getByRole('button', { name: '내 섬' })).toBeDisabled()
  })
})

describe('IsleChoosePanel', () => {
  test('두 모양과 안내, 누르면 그 모양', () => {
    const onChoose = vi.fn()
    render(<IsleChoosePanel busy={false} onChoose={onChoose} />)
    expect(screen.getByText('고르면 바꿀 수 없습니다')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '쌍둥이 만 섬' }))
    expect(onChoose).toHaveBeenCalledWith('twin')
    expect(screen.getByRole('button', { name: '초승달 섬' })).toBeInTheDocument()
  })
})

describe('DecoPanel', () => {
  test('그 칸에 못 놓는 꾸미기(막는 것)는 버튼이 꺼진다', () => {
    render(<DecoPanel box={{ path: 1, fence: 2 }} busy={false} allowed={(id) => id === 'path'} onPick={() => {}} />)
    expect(screen.getByRole('button', { name: '흙길 1개' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '울타리 2개' })).toBeDisabled()
  })
})

describe('WorkbenchPanel 기념 등불', () => {
  const isle = { ...newIsle('twin'), mats: { wood: 99, stone: 99, iron: 99, crystal: 99, goldOre: 99 } }
  const lampRow = () => screen.getByText(/^기념 등불 ·/).closest('li') as HTMLElement
  const open = (donated?: number) => {
    render(<WorkbenchPanel isle={isle} gold={99_999} busy={false} onCraft={noop} onClear={noop} onBuild={noop} onMake={noop} onMakeDeco={noop} {...(donated === undefined ? {} : { donated })} />)
    fireEvent.click(screen.getByRole('tab', { name: '꾸미기' }))
  }
  test('직접 기부 누계가 10만 미만이면 버튼이 꺼지고 조건을 보여 준다', () => {
    open(60_000)
    expect(lampRow()).toHaveTextContent('마을 금고에 직접 100,000 JWD 이상 기부하면 만들 수 있습니다')
    expect(lampRow().querySelector('button')).toBeDisabled()
  })
  test('10만 이상이면 만들 수 있다', () => {
    open(100_000)
    expect(lampRow().querySelector('button')).toBeEnabled()
  })
  test('금고 값을 모르면 막지 않는다', () => {
    open()
    expect(lampRow().querySelector('button')).toBeEnabled()
  })
})

describe('같은 바닥 꾸미기 안내', () => {
  test('길 칸에 흙길, 꽃 칸에 꽃밭을 가졌을 때만 문구', () => {
    expect(sameGroundHint({ path: 1 }, 'path')).toBe('이미 길인 칸이라 흙길은 놓을 수 없습니다')
    expect(sameGroundHint({ bench: 1 }, 'path')).toBeNull()
    expect(sameGroundHint({ flowers: 2 }, 'flower')).toBe('이미 꽃밭인 칸이라 꽃밭은 놓을 수 없습니다')
    expect(sameGroundHint({ path: 1, flowers: 1 }, 'grass')).toBeNull()
    expect(sameGroundHint({ path: 1 }, null)).toBeNull()
  })
  test('DecoPanel은 안내 문구를 보여 주고 막힌 품목은 꺼진다', () => {
    render(<DecoPanel box={{ path: 1, bench: 1 }} busy={false} allowed={(id) => id !== 'path'} hint="이미 길인 칸이라 흙길은 놓을 수 없습니다" onPick={() => {}} />)
    expect(screen.getByText('이미 길인 칸이라 흙길은 놓을 수 없습니다')).toBeTruthy()
    expect((screen.getByRole('button', { name: '흙길 1개' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: '벤치 1개' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('WorkbenchPanel 폭탄 줄', () => {
  const mats = (stone: number, iron: number) => ({ wood: 0, stone, iron, crystal: 0, goldOre: 0 })
  const open = (stone: number, iron: number, bombs: number | undefined, onBomb = vi.fn()) => {
    const isle = { ...newIsle('twin'), mats: mats(stone, iron) }
    render(<WorkbenchPanel isle={isle} gold={0} busy={false} onCraft={noop} onClear={noop} onBuild={noop} onMake={noop} onMakeDeco={noop} {...(bombs === undefined ? {} : { bombs })} onBomb={onBomb} />)
    return onBomb
  }
  test('광산을 보수하지 않았으면(bombs 없음) 줄이 없다', () => {
    open(99, 99, undefined)
    expect(screen.queryByText(/^폭탄/)).not.toBeInTheDocument()
  })
  test('가진 수·비용을 보여 주고 5개 만들기가 onBomb(5)', () => {
    const onBomb = open(BOMB_COST.stone * 5, BOMB_COST.iron * 5, 3)
    expect(screen.getByText('폭탄 · 가진 것 3/99')).toBeInTheDocument()
    expect(screen.getByText(`돌 ${BOMB_COST.stone} · 철 ${BOMB_COST.iron}`)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '5개 만들기' }))
    expect(onBomb).toHaveBeenCalledWith(5)
    fireEvent.click(screen.getByRole('button', { name: '1개 만들기' }))
    expect(onBomb).toHaveBeenLastCalledWith(1)
  })
  test('재료가 모자라면 그 버튼이 꺼진다', () => {
    open(BOMB_COST.stone * 2, BOMB_COST.iron * 2, 0)
    expect(screen.getByRole('button', { name: '1개 만들기' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '5개 만들기' })).toBeDisabled()
  })
  test('99개를 넘게 되면 꺼진다', () => {
    open(99, 99, 99)
    expect(screen.getByRole('button', { name: '1개 만들기' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '5개 만들기' })).toBeDisabled()
  })
})
