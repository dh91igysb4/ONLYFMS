// 경제 P2~P4 화면: 전시관 패널과 가방 기증·재료 모드.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { DEFAULT_AREAS } from './data.ts'
import type { Fish, View } from './logic.ts'
import { GalleryPanel, PotionSection } from './GalleryPanel.tsx'
import { BagPanel } from './Menus.tsx'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { CORE_EXHIBIT_IDS, SPECIAL_IDS, newGallery, type Gallery } from './gallery.ts'

vi.mock('./sprites.ts', () => ({ spriteDataUrl: vi.fn((name: string) => `data:${name}`) }))

function makeView(over: Partial<View> = {}, g: Partial<Gallery> = {}): View {
  return {
    gold: 10_000_000, totalEarned: 0, rodTier: 4, bagTier: 1, areas: [...DEFAULT_AREAS], bag: [], dex: {}, legends: [], tackles: [], equipped: [],
    challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, ...over, gallery: { ...newGallery(), ...g },
  }
}
const fish = (id: number, species: string, extra: Partial<Fish> = {}): Fish => ({ id, origin: 'normal', species, sizeCm: 12, perfect: false, ...extra })
const panel = (view: View) => {
  const onAct = vi.fn()
  render(<GalleryPanel view={view} busy={false} onAct={onAct} />)
  return onAct
}
const growTab = () => fireEvent.click(screen.getByRole('tab', { name: '확장·목표' }))
/** 채비 창의 포션 탭 */
const potions = (view: View) => {
  const onAct = vi.fn()
  const { unmount } = render(<PotionSection view={view} busy={false} onAct={onAct} />)
  return { onAct, unmount }
}

describe('GalleryPanel', () => {
  test('이미 전시하고 다른 색을 발견한 어종만 같은 받침대에서 색을 바꾼다', () => {
    const view = makeView({
      legends: ['grouper', 'imugi', 'glacier-king'],
      dex: {
        grouper: { count: 3, maxCm: 115, shinyCount: 1 },
        imugi: { count: 3, maxCm: 480 },
        'glacier-king': { count: 1, maxCm: 155, shinyCount: 1 },
      },
    }, { exhibits: ['grouper', 'imugi'], shinyExhibits: ['grouper'] })
    const onAct = vi.fn()
    const { rerender } = render(<GalleryPanel view={view} busy={false} onAct={onAct} />)
    const shiny = screen.getByRole('button', { name: '색이 다른 다금바리 전시' })
    expect(screen.getByText('색이 다른 다금바리')).toBeInTheDocument()
    expect(shiny).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: '색이 다른 이무기 전시' })).toBeNull()
    expect(screen.getByRole('button', { name: '색이 다른 빙해 대왕게 전시' })).toBeDisabled()
    expect(screen.queryByRole('group', { name: '빙해 대왕게 전시 색상' })).toBeNull()
    fireEvent.click(shiny)
    expect(onAct).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '다금바리 일반색 전시' }))
    expect(onAct).toHaveBeenLastCalledWith({ type: 'setExhibitShiny', species: 'grouper', shiny: false }, expect.any(String))
    const normal = { ...view, gallery: { ...view.gallery!, shinyExhibits: [] } }
    rerender(<GalleryPanel view={normal} busy onAct={onAct} />)
    expect(screen.getByText('다금바리')).toBeInTheDocument()
    expect(screen.queryByText('색이 다른 다금바리')).toBeNull()
    expect(shiny).toBeDisabled()
    rerender(<GalleryPanel view={normal} busy={false} onAct={onAct} />)
    fireEvent.click(shiny)
    expect(onAct).toHaveBeenLastCalledWith({ type: 'setExhibitShiny', species: 'grouper', shiny: true }, expect.any(String))
  })
  test('옛 서버(gallery 없음)도 그린다: 16종 모두 ??? , 확장 탭은 여는 길만 알린다', () => {
    render(<GalleryPanel view={{ ...makeView(), gallery: undefined }} busy={false} onAct={() => {}} />)
    expect(screen.getAllByText('???')).toHaveLength(16)
    growTab()
    expect(screen.getByText('첫 신화를 전시하면 전시관을 넓힐 수 있습니다')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '지역 재료' })).toBeNull()
  })
  test('한 목록에서 신규 전설을 전시할 수 있고 기존 13종 보상은 유지된다', () => {
    const onAct = panel(makeView({ legends: [...SPECIAL_IDS] }, { exhibits: [...CORE_EXHIBIT_IDS], donated: { 'glacier-king': 2 } }))
    const entries = within(screen.getByRole('list', { name: '전시' })).getAllByRole('listitem')
    expect(entries).toHaveLength(16)
    expect(entries[4]).toHaveTextContent('달빛 어름치')
    expect(entries[8]).toHaveTextContent('폭풍왕 부시리')
    expect(entries[12]).toHaveTextContent('빙해 대왕게')
    expect(screen.getByText(/전시 13\/16 · 기본 전시 완료/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '빙해 대왕게 전시' }))
    expect(onAct).toHaveBeenCalledWith({ type: 'exhibit', species: 'glacier-king', price: 100_000 }, expect.any(String))
  })
  test('기증 2마리가 찬 전설만 전시 버튼이 눌리고, 전시료를 보낸다', () => {
    const onAct = panel(makeView({ legends: ['grouper', 'golden-mandarin'] }, { donated: { grouper: 2, 'golden-mandarin': 1 } }))
    expect((screen.getByRole('button', { name: '황금 쏘가리 전시' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '다금바리 전시' }))
    expect(onAct).toHaveBeenCalledWith({ type: 'exhibit', species: 'grouper', price: 100_000 }, expect.any(String))
  })
  test('첫 신화 전시 뒤: 포션·확장이 보이고, 재료가 있으면 행운 포션·1단계 확장을 보낸다', () => {
    const mats = { village: 9, river: 9, forest: 9, lake: 9, cave: 9, tideflat: 9 }
    const view = makeView({ legends: ['imugi'] }, { exhibits: ['imugi'], mats, potions: { luck: 125_000 } })
    const { onAct: onPotion, unmount } = potions(view)
    expect(screen.getByText(/행운 포션 · 남은 3분/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '행운 포션 만들어 마시기' }))
    expect(onPotion).toHaveBeenLastCalledWith({ type: 'brew', potion: 'luck', price: 6000 }, expect.any(String))
    unmount()
    const onAct = panel(view)
    growTab()
    fireEvent.click(screen.getByRole('button', { name: '전시관 1단계 확장' }))
    expect(onAct).toHaveBeenLastCalledWith({ type: 'expand', stage: 1, price: 90_000 }, expect.any(String))
    expect(screen.queryByRole('list', { name: '완료 후 목표' })).toBeNull()
  })
  test('16종 전시 뒤: 3병 만들기·마시기, 완료 후 목표 사기, 산 배경 테마만 고를 수 있다', () => {
    const view = makeView({ legends: [...SPECIAL_IDS] }, { exhibits: [...SPECIAL_IDS], mats: { village: 99, tideflat: 99, cave: 99 }, stock: { gold: 2 }, projects: ['sea-bg'] })
    const { onAct: onPotion, unmount } = potions(view)
    fireEvent.click(screen.getByRole('button', { name: '금전 포션 3병 만들기' }))
    expect(onPotion).toHaveBeenLastCalledWith({ type: 'brew', potion: 'gold', price: 4500, adv: true }, expect.any(String))
    fireEvent.click(screen.getByRole('button', { name: '금전 포션 마시기' }))
    expect(onPotion).toHaveBeenLastCalledWith({ type: 'drink', potion: 'gold' }, expect.any(String))
    unmount()
    const onAct = panel(view)
    growTab()
    fireEvent.click(screen.getByRole('button', { name: '바다 바닥 사기' }))
    expect(onAct).toHaveBeenLastCalledWith({ type: 'buyProject', id: 'sea-floor', price: 160_000 }, expect.any(String))
    const themes = screen.getByRole('radiogroup', { name: '테마' })
    expect(within(themes).getAllByRole('radio').map((b) => b.textContent)).toEqual(['기본', '바다'])
  })
})

describe('BagPanel 기증·재료 모드', () => {
  test('크기가 같은 개체도 색 표시와 이름으로 구분해 기증한다', () => {
    const onDonate = vi.fn()
    const view = makeView({ bag: [fish(1, 'grouper', { origin: 'recatch' }), fish(2, 'grouper', { origin: 'recatch', shiny: true })] })
    render(<BagPanel models view={view} atShop={false} busy={false} onLock={() => {}} onDonate={onDonate} />)
    fireEvent.click(screen.getByRole('button', { name: '기증' }))
    const target = screen.getByRole('button', { name: /전설 색이 다른 다금바리 .*기증/ })
    expect(target.querySelector('[data-shiny]')).not.toBeNull()
    fireEvent.click(target)
    expect(onDonate).toHaveBeenCalledWith(1)
  })
  test('기증: 재포획 개체만 눌리고 onDonate(칸)', () => {
    const onDonate = vi.fn()
    const view = makeView({ bag: [fish(1, 'grouper', { origin: 'first', sizeCm: 100 }), fish(2, 'grouper', { origin: 'recatch', sizeCm: 100 })] })
    render(<BagPanel view={view} atShop={false} busy={false} onLock={() => {}} onDonate={onDonate} />)
    fireEvent.click(screen.getByRole('button', { name: '기증' }))
    const cells = screen.getAllByRole('button', { name: /다금바리/ })
    expect((cells[0] as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(cells[1])
    expect(onDonate).toHaveBeenCalledWith(1)
  })
  test('재료: 일반 물고기를 골라 onExtract(칸)', () => {
    const onExtract = vi.fn()
    render(<BagPanel view={makeView({ bag: [fish(1, 'anchovy'), fish(2, 'goby')] })} atShop={false} busy={false} onLock={() => {}} onExtract={onExtract} />)
    fireEvent.click(screen.getByRole('button', { name: '추출' }))
    fireEvent.click(screen.getByRole('button', { name: '잠기지 않은 것 모두 선택' }))
    fireEvent.click(screen.getByRole('button', { name: '재료 만들기 확인' }))
    expect(onExtract).toHaveBeenCalledWith([0, 1])
  })
})
