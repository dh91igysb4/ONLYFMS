import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { DEFAULT_AREAS } from './data.ts'
import type { View } from './logic.ts'
import { WardrobePanel } from './WardrobePanel.tsx'
import { DEFAULT_OUTFIT } from './wardrobe.ts'

function makeView(over: Partial<View> = {}): View {
  return {
    gold: 10_000, totalEarned: 0, rodTier: 1, bagTier: 1, areas: [...DEFAULT_AREAS], bag: [], dex: {}, legends: [], tackles: [], equipped: [],
    challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, ...over,
  }
}
const setup = (over: Partial<View> = {}, atShop = true, busy = false) => {
  const onWear = vi.fn()
  const onBuy = vi.fn()
  render(<WardrobePanel view={makeView(over)} canBuy={atShop} busy={busy} onWear={onWear} onBuy={onBuy} />)
  return { onWear, onBuy }
}
const row = (name: string) => screen.getByRole('button', { name: `${name} 입혀 보기` }).closest('li') as HTMLElement

describe('WardrobePanel', () => {
  test('부위 탭 6개, 처음은 모자, 입는 중 표시', () => {
    setup()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['모자', '상의', '하의', '머리 모양', '머리 색', '낚싯대'])
    expect(screen.getByRole('tab', { name: '모자' }).getAttribute('aria-selected')).toBe('true')
    expect(within(row('청록 비니')).getByText('입는 중')).toBeTruthy()
  })

  test('가진 무료 품목은 입기', () => {
    const { onWear } = setup()
    fireEvent.click(screen.getByRole('button', { name: '모자 없음 입기' }))
    expect(onWear).toHaveBeenCalledWith('hat', 'none')
  })

  test('상점 품목: 상점 앞이고 골드가 되면 사기, 아니면 꺼짐', () => {
    const { onBuy } = setup({ gold: 10_000 })
    fireEvent.click(screen.getByRole('button', { name: '남색 야구모자 사기' }))
    expect(onBuy).toHaveBeenCalledWith('hat', 'cap')
    expect((screen.getByRole('button', { name: '밀짚모자 사기' }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(row('밀짚모자')).getByText('JWD가 부족합니다')).toBeTruthy()
  })

  test('옷 가게 밖이면 사기가 꺼지고 어디서 사는지 알려 준다', () => {
    setup({ gold: 1_000_000 }, false)
    expect((screen.getByRole('button', { name: '남색 야구모자 사기' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/옷은 마을회관 9번 방 옷 가게에서 살 수 있습니다/)).toBeTruthy()
  })

  test('업적 품목은 조건 문구만, 채우면 입기', () => {
    setup()
    expect(within(row('전설의 왕관')).getByText('전설 물고기 잡기')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '전설의 왕관 사기' })).toBeNull()
    expect(screen.queryByRole('button', { name: '전설의 왕관 입기' })).toBeNull()
  })

  test('얻은(저장된) 업적 옷은 입을 수 있다', () => {
    const { onWear } = setup({ legends: ['grouper'], wardrobe: ['hat:crown'] })
    fireEvent.click(screen.getByRole('button', { name: '전설의 왕관 입기' }))
    expect(onWear).toHaveBeenCalledWith('hat', 'crown')
  })

  test('산 옷은 보유, 입고 있는 옷은 입는 중', () => {
    setup({ wardrobe: ['top:kit-stripes', 'top:kit-red'], outfit: { ...DEFAULT_OUTFIT, top: 'kit-red' } })
    fireEvent.click(screen.getByRole('tab', { name: '상의' }))
    expect(within(row('뉴캐슬 유나이티드 26/27 홈')).getByText('보유')).toBeTruthy()
    expect(within(row('맨체스터 유나이티드 26/27 홈')).getByText('입는 중')).toBeTruthy()
    expect(screen.getByRole('button', { name: '뉴캐슬 유나이티드 26/27 홈 입기' })).toBeTruthy()
    // 홈 상의 여섯 벌이 구단명과 시즌으로 보인다
    for (const n of ['아스톤 빌라 26/27 홈', '맨체스터 유나이티드 26/27 홈', '리버풀 26/27 홈', '토트넘 홋스퍼 26/27 홈', '레스터 시티 26/27 홈', '뉴캐슬 유나이티드 26/27 홈']) expect(row(n)).toBeTruthy()
  })

  test('품목을 누르면 미리보기에 입혀 보고, 돌려 보기로 방향이 바뀐다', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: '밀짚모자 입혀 보기' }))
    expect(screen.getByText('입혀 보는 중')).toBeTruthy()
    expect(screen.getByRole('img', { name: '캐릭터 미리보기 (앞)' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '돌려 보기' }))
    expect(screen.getByRole('img', { name: '캐릭터 미리보기 (오른쪽)' })).toBeTruthy()
  })

  test('바쁠 때는 입기·사기가 꺼진다', () => {
    setup({}, true, true)
    expect((screen.getByRole('button', { name: '모자 없음 입기' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: '남색 야구모자 사기' }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('옛 서버 응답(옷장 필드 없음)에도 기본 옷차림으로 그린다', () => {
    const v = makeView() as Partial<View>
    delete v.wardrobe
    delete v.outfit
    render(<WardrobePanel view={v as View} canBuy busy={false} onWear={() => {}} onBuy={() => {}} />)
    expect(within(row('청록 비니')).getByText('입는 중')).toBeTruthy()
  })
})

describe('비싼 옷 사기 확인', () => {
  test('20,000 JWD 이상은 한 번 더 묻고, 확인해야 산다. 취소하면 그대로', () => {
    const { onBuy } = setup({ gold: 1_000_000 })
    fireEvent.click(screen.getByRole('button', { name: '밀짚모자 사기' }))
    expect(onBuy).not.toHaveBeenCalled()
    expect(screen.getByText('20,000 JWD에 사시겠습니까?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(screen.queryByText('20,000 JWD에 사시겠습니까?')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '개구리 모자 사기' }))
    fireEvent.click(screen.getByRole('button', { name: '개구리 모자 140,000 JWD에 사기' }))
    expect(onBuy).toHaveBeenCalledWith('hat', 'frog')
  })

  test('20,000 JWD 미만은 바로 산다', () => {
    const { onBuy } = setup({ gold: 1_000_000 })
    fireEvent.click(screen.getByRole('button', { name: '카키 버킷햇 사기' }))
    expect(onBuy).toHaveBeenCalledWith('hat', 'bucket')
  })
})
