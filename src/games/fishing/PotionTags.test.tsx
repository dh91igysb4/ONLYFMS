// 켜진 포션 꼬리표: 남은 시간이 있는 포션만, 기능 플래그가 꺼지면 아무것도 그리지 않는다.
import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { activePotions, CLOCK_BAND, potionTagsTop, PotionTags } from './PotionTags.tsx'
import { newGallery } from './gallery.ts'

describe('activePotions', () => {
  test('남은 시간이 0보다 큰 포션만 POTION_IDS 순서로, 분은 올림', () => {
    const g = { ...newGallery(), potions: { calm: 61_000, luck: 600_000, gold: 0 } }
    expect(activePotions(g, true)).toEqual([
      { id: 'luck', label: '행운', minutes: 10 },
      { id: 'calm', label: '안정', minutes: 2 },
    ])
  })
  test('켜진 포션이 없거나 플래그가 꺼지면 빈 목록', () => {
    expect(activePotions(newGallery(), true)).toEqual([])
    expect(activePotions({ ...newGallery(), potions: { luck: 600_000 } }, false)).toEqual([])
  })
})

describe('PotionTags', () => {
  test('켜진 포션마다 이름과 남은 분을 보여 준다', () => {
    render(<PotionTags gallery={{ ...newGallery(), potions: { gold: 1_200_000 } }} on top={8} />)
    expect(screen.getByRole('list', { name: '켜진 포션' })).toBeTruthy()
    expect(screen.getByText('금전 20분')).toBeTruthy()
  })
  test('켜진 포션이 없으면 아무것도 그리지 않는다', () => {
    const { container } = render(<PotionTags gallery={newGallery()} on top={8} />)
    expect(container.firstChild).toBeNull()
  })
  test('플래그가 꺼지면 아무것도 그리지 않는다', () => {
    const { container } = render(<PotionTags gallery={{ ...newGallery(), potions: { luck: 600_000 } }} on={false} top={8} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('potionTagsTop', () => {
  test('시계 띠 아래(배율을 곱한 CSS px)', () => {
    expect(potionTagsTop(0, 1)).toBe(CLOCK_BAND)
    expect(potionTagsTop(24, 2)).toBe((24 + CLOCK_BAND) * 2)
  })
})
