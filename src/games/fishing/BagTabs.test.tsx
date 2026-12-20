// 밸리 개편 §4.3: 가방 탭 다섯(도구·물고기·재료·농산물·보석).
import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, test, vi } from 'vitest'
import { DEFAULT_AREAS, SPECIES } from './data.ts'
import { newFarm } from './farm/state.ts'

import { newIsle, type View } from './logic.ts'
import { BagPanel, type BagTab } from './Menus.tsx'
import { mineView } from './mine/actions.ts'
import { newMine } from './mine/state.ts'
import type { ToolTiers } from './ToolBar.tsx'
import { DEFAULT_OUTFIT } from './wardrobe.ts'

vi.mock('./sprites.ts', () => ({ spriteDataUrl: vi.fn((name: string) => `data:${name}`) }))

function makeView(over: Partial<View> = {}): View {
  return { gold: 0, totalEarned: 0, rodTier: 1, bagTier: 1, areas: [...DEFAULT_AREAS], bag: [], dex: {}, legends: [], tackles: [], equipped: [], challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, ...over }
}
const noop = () => {}
const base = { atShop: false, busy: false, onEquip: noop, onLock: noop }
const TIERS: ToolTiers = { rod: '대나무', axe: 1, pick: 1, shovel: 1 }

describe('BagPanel 탭', () => {
  test('새 세 지역 일반어 37종은 전체 선택과 개별 추출에서 빠지고 어분으로는 만들 수 있다', () => {
    const recent = SPECIES.filter((s) => ['gorge', 'cape', 'floe'].includes(s.area) && !s.legend)
    expect(recent).toHaveLength(37)
    const common = SPECIES.find((s) => s.area === 'village' && !s.legend)!
    const special = SPECIES.find((s) => s.legend)!
    const bag: View['bag'] = [...recent, common, common, special].map((s, i) => ({
      id: i + 1, species: s.id, sizeCm: 10, origin: 'normal', perfect: false,
    }))
    bag[38].locked = true
    const onExtract = vi.fn()
    const onGrind = vi.fn()
    render(<BagPanel view={makeView({ bag, bagTier: 3 })} {...base} onExtract={onExtract} onGrind={onGrind} />)
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    click('추출')
    expect(screen.getByText(/안개 계곡·등대 갯바위·유빙 바다.*어분/)).toBeInTheDocument()
    const cells = screen.getAllByRole('button', { name: /재료 추출$/ })
    expect(cells).toHaveLength(40)
    for (const [i, cell] of cells.entries()) {
      if (i === 37) expect(cell).toBeEnabled()
      else expect(cell).toBeDisabled()
    }
    fireEvent.click(cells[0])
    expect(screen.queryByRole('button', { name: '재료 만들기 확인' })).toBeNull()
    click('잠기지 않은 것 모두 선택')
    click('재료 만들기 확인')
    expect(onExtract).toHaveBeenCalledWith([37])
    click('어분')
    click('잠기지 않은 것 모두 선택')
    click('어분 만들기 확인')
    expect(onGrind).toHaveBeenCalledWith(Array.from({ length: 38 }, (_, i) => i))
  })

  test('탭 다섯이 보이고 처음은 물고기 탭이다', () => {
    render(<BagPanel view={makeView()} {...base} />)
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['물고기 0/20', '도구·장비', '재료', '농산물', '보석'])
    expect(screen.getByRole('tab', { name: '물고기 0/20' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('마을회관 상점에서 팔 수 있습니다')).toBeInTheDocument()
  })

  test('탭을 누르면 내용이 바뀐다', () => {
    render(<BagPanel view={makeView()} {...base} />)
    fireEvent.click(screen.getByRole('tab', { name: '재료' }))
    expect(screen.queryByText('마을회관 상점에서 팔 수 있습니다')).toBeNull()
    expect(screen.getByRole('tab', { name: '재료' })).toHaveAttribute('aria-selected', 'true')
  })

  test('도구 탭: 도구 칸과 econ 영역', () => {
    const onPick = vi.fn()
    render(<BagPanel view={makeView()} {...base} tab="tools" held="rod" tiers={TIERS} onPickTool={onPick} econ={<div>미끼 영역</div>} />)
    const tools = screen.getByRole('group', { name: '도구' })
    expect(within(tools).getAllByRole('button')).toHaveLength(4)
    fireEvent.click(within(tools).getByRole('button', { name: /도끼/ }))
    expect(onPick).toHaveBeenCalledWith('axe')
    expect(screen.getByText('미끼 영역')).toBeInTheDocument()
  })

  test('재료 탭: 어분 개수도 섬이 없어도 보이고, 도구 탭은 toolsLocked면 잠긴다', () => {
    const { unmount } = render(<BagPanel view={makeView({ econ: { meal: 4 } as never })} {...base} tab="mats" />)
    expect(within(screen.getByRole('list', { name: '재료' })).getByText('어분 4')).toBeInTheDocument()
    unmount()
    render(<BagPanel view={makeView()} {...base} tab="tools" held="rod" tiers={TIERS} onPickTool={() => {}} toolsLocked />)
    for (const b of within(screen.getByRole('group', { name: '도구' })).getAllByRole('button')) expect(b).toHaveAttribute('aria-disabled', 'true')
  })

  test('재료 탭: 개수를 0도 보인다. 섬이 없으면 안내', () => {
    const isle = newIsle('twin')
    isle.mats = { wood: 85, stone: 3, iron: 0, crystal: 0, goldOre: 0 }
    const { unmount } = render(<BagPanel view={makeView({ isle })} {...base} tab="mats" />)
    const list = screen.getByRole('list', { name: '재료' })
    expect(within(list).getByText('나무 85')).toBeInTheDocument()
    expect(within(list).getByText('돌 3')).toBeInTheDocument()
    expect(within(list).getByText('금광석 0')).toBeInTheDocument()
    unmount()
    render(<BagPanel view={makeView()} {...base} tab="mats" />)
    expect(screen.getByText('내 섬을 고르면 섬 재료가 생깁니다')).toBeInTheDocument()
  })

  test('농산물 탭: 창고 품목·개수·개당 판매가. 농장이 없으면 안내', () => {
    const farm = newFarm()
    farm.stock = { ...farm.stock, pumpkin: 7 } as typeof farm.stock
    const { unmount } = render(<BagPanel view={makeView({ farm })} {...base} tab="produce" />)
    const list = screen.getByRole('list', { name: '농산물' })
    expect(list.textContent).toBe('호박 7개 · 개당 2,400 JWD')
    expect(screen.getByText('마을회관 상점에서 팔 수 있습니다 (오늘 농장 이익 한도를 넘으면 씨앗값)')).toBeInTheDocument()
    unmount()
    render(<BagPanel view={makeView()} {...base} tab="produce" />)
    expect(screen.getByText('농장을 시작하면 생깁니다')).toBeInTheDocument()
  })

  test('보석 탭: 개수·개당 값. 없으면 안내', () => {
    const mine = { ...mineView(newMine(0), 0), gems: { ruby: 2 } }
    const { unmount } = render(<BagPanel view={makeView({ mine })} {...base} tab="gems" />)
    expect(screen.getByRole('list', { name: '보석' }).textContent).toMatch(/2개 · 개당 [\d,]+ JWD/)
    unmount()
    render(<BagPanel view={makeView()} {...base} tab="gems" />)
    expect(screen.getByText('폐광에서 캐면 생깁니다')).toBeInTheDocument()
  })

  test('쓰레기통 모드에는 탭이 없다', () => {
    render(<BagPanel view={makeView()} {...base} discardAt="trash" onDiscard={noop} />)
    expect(screen.queryByRole('tablist')).toBeNull()
  })

  test('다시 열면 마지막 탭이 열린다(부모가 탭을 쥔다)', () => {
    function Host() {
      const [tab, setTab] = useState<BagTab>('fish')
      const [open, setOpen] = useState(true)
      return (
        <>
          <button onClick={() => setOpen((o) => !o)}>토글</button>
          {open && <BagPanel view={makeView()} {...base} tab={tab} onTab={setTab} />}
        </>
      )
    }
    render(<Host />)
    fireEvent.click(screen.getByRole('tab', { name: '보석' }))
    fireEvent.click(screen.getByRole('button', { name: '토글' }))
    fireEvent.click(screen.getByRole('button', { name: '토글' }))
    expect(screen.getByRole('tab', { name: '보석' })).toHaveAttribute('aria-selected', 'true')
  })
})
