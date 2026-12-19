import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { ItemArt, ItemIcon } from './ItemIcon.tsx'
import { BagPanel, ShopPanel } from './Menus.tsx'
import { GalleryPanel } from './GalleryPanel.tsx'
import { newGallery } from './gallery.ts'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { DEFAULT_AREAS } from './data.ts'
import type { View } from './logic.ts'

vi.mock('./sprites.ts', () => ({ spriteDataUrl: (id: string) => 'data:' + id }))

const view: View = {
  gold: 50000, totalEarned: 0, rodTier: 3, bagTier: 1, areas: [...DEFAULT_AREAS], bag: [], dex: {},
  legends: [], tackles: ['cork', 'barbed'], equipped: ['cork'], buffs: ['dragon-pearl'],
  challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null,
}
it('상점 20품목은 모두 고유한 위치를 쓰고 가방 구매와 찌 구매는 원래 ID를 보낸다', () => {
  const bag = vi.fn(), tackle = vi.fn()
  const { container } = render(<ItemArt.Provider value>
    <ShopPanel view={view} busy={false} onSell={vi.fn()} onBuy={vi.fn()} onBuyBag={bag} onBuyShoes={vi.fn()} onBuyTackle={tackle} />
  </ItemArt.Provider>)
  const icons = [...container.querySelectorAll<HTMLElement>('[data-item]')]
  expect(icons).toHaveLength(20)
  expect(new Set(icons.map(i => i.style.backgroundPosition)).size).toBe(20)
  expect(icons.every(i => i.getAttribute('aria-hidden') === 'true')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: '30칸 가방 구매' }))
  fireEvent.click(screen.getByRole('button', { name: '호기심 찌 사기' }))
  expect(bag).toHaveBeenCalledWith(2)
  expect(tackle).toHaveBeenCalledWith('curious')
})
it('장착과 보유 칸은 같은 찌를 쓰고 미발견 신화 효과는 숨긴다', () => {
  const onEquip = vi.fn()
  const { container } = render(<ItemArt.Provider value>
    <BagPanel models view={view} busy={false} atShop={false} tab="tools" onEquip={onEquip} onLock={vi.fn()} />
  </ItemArt.Provider>)
  expect(container.querySelectorAll('[data-item=tackle-cork]')).toHaveLength(2)
  expect(container.querySelectorAll('[data-item^=buff-]')).toHaveLength(1)
  expect(container.querySelector('[data-item=buff-dragon-pearl]')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '코르크 찌' }))
  expect(onEquip).toHaveBeenCalledWith([])
})
it('첫 신화 전시 이전에 재료·포션을 노출하지 않는다', () => {
  const panel = (data: View) => <ItemArt.Provider value>
    <GalleryPanel view={data} busy={false} onAct={vi.fn()} />
  </ItemArt.Provider>
  const { container, rerender } = render(panel(view))
  expect(container.querySelectorAll('.fv-item,.fv-catch')).toHaveLength(0)
  rerender(panel({ ...view, legends: ['imugi'], gallery: { ...newGallery(), exhibits: ['imugi'] } }))
  expect(within(screen.getByRole('list', { name: '지역 재료' })).getAllByRole('listitem')).toHaveLength(10)
  expect(container.querySelectorAll('[data-item^=potion-]')).toHaveLength(3)
  expect(container.querySelectorAll('.fv-catch')).toHaveLength(1)
})
it('2D 원화와 알 수 없는 키를 구분한다', () => {
  const { container, rerender } = render(<ItemIcon id="rod-2" sprite="rod-2" />)
  expect(container.querySelector('img')?.src).toBe('data:rod-2')
  rerender(<ItemIcon id="future" models />)
  expect(container).toBeEmptyDOMElement()
})
