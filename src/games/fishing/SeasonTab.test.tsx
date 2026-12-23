import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { DexPanel } from './Menus.tsx'
import { SEASON_ANCHOR_MS } from './clock.ts'
import { logic } from './logic.ts'
import { SEASON_DEX } from './seasonDex.ts'
import { SPECIES } from './data.ts'
import { skyLabel } from './SeaHud.tsx'

vi.mock('./FishViewer.tsx', () => ({ FishViewer: ({ species }: { species: { name: string } }) => <div>{species.name} 모형</div> }))
vi.mock('./sprites.ts', () => ({ spriteDataUrl: vi.fn(() => 'data:fish'), SPRITES: {} }))
afterEach(cleanup)
const now = SEASON_ANCHOR_MS + 180000
const [caught, previous] = SEASON_DEX.spring
const name = (id: string) => SPECIES.find(s => s.id === id)!.name
const view = logic.view({
  ...logic.init(),
  dex: Object.fromEntries([caught, previous, 'coho'].map(id => [id, { count: 1, maxCm: 50 }])),
  seasonDex: { week: 0, caught: [caught], clears: {} },
}, { now, gold: 0 })

test('일반 도감의 새 모델과 이번 주에 잡은 기록은 구분한다', () => {
  const panel = render(<DexPanel view={view} currentArea="summit" models now={now} />)
  fireEvent.click(screen.getByRole('button', { name: '은연어 3D 보기' }))
  expect(screen.getByText('은연어 모형')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: '계절 도감' }))
  expect(screen.getByRole('progressbar')).toHaveAttribute('value','1')
  expect(screen.getByRole('progressbar')).toHaveAttribute('max','18')
  expect(panel.container.querySelectorAll('[data-caught]')).toHaveLength(1)
  expect(screen.getByText('✓ ' + name(caught))).toBeVisible()
  expect(screen.queryByText('은연어 모형')).toBeNull()
  fireEvent.click(screen.getByRole('button',{name:name(previous)+' 3D 보기'}))
  expect(screen.getByText(name(previous)+' 모형')).toBeVisible()
  expect(screen.getByRole('progressbar')).toHaveAttribute('value','1')
  expect(panel.container.querySelector('[data-item="deco-cherryTree"]')).toBeTruthy()
})

test('도감 창은 주가 바뀌면 이전 주 체크를 해제한다', () => {
  const props = {models:true, view}
  const panel=render(<DexPanel {...props} now={now}/>)
  fireEvent.click(screen.getByRole('button',{name:'계절 도감'}))
  expect(screen.getByRole('progressbar')).toHaveAttribute('value','1')
  panel.rerender(<DexPanel {...props} now={now+604800000}/>)
  expect(screen.getByRole('progressbar')).toHaveAttribute('value','0')
  expect(screen.getByRole('progressbar')).toHaveAttribute('max','22')
  expect(panel.container.querySelector('[data-item="deco-parasol"]')).toBeTruthy()
})

test('눈 지역과 일반 지역에서 같은 폭우를 다르게 표시한다',()=>{
  const sky={tidal:false,cond:{gameMinute:720,gameDay:0,season:'autumn' as const,weather:'downpour' as const}}
  expect(skyLabel({...sky,snowy:true}).weather).toBe('blizzard')
  expect(skyLabel({...sky,snowy:false}).weather).toBe('downpour')
})

test('2D 화면에서도 계절 도감이 열린다: 이번 계절·진행·남은 시간·보상·낚은 어종 ✓', () => {
  const list = SEASON_DEX.spring, at = SEASON_ANCHOR_MS + 5.5 * 86_400_000
  const { unmount } = render(<DexPanel view={{ ...view, seasonDex: { week: 0, caught: [list[1]], clears: {} } }} now={at} />)
  fireEvent.click(screen.getByRole('button', { name: '계절 도감' }))
  expect(screen.getByText(`이번 계절 봄 · 1/${list.length}종 · 남은 시간 1일 12시간`)).toBeInTheDocument()
  expect(screen.getByText(/칭호 "봄의 낚시꾼"·섬 꾸미기 「벚나무」\(작업대\)를 얻습니다/)).toBeInTheDocument()
  const items = within(screen.getByRole('list', { name: '계절 도감' })).getAllByRole('listitem')
  expect(items).toHaveLength(list.length)
  expect(items[1]).toHaveTextContent(/^✓ /)
  expect(items[0]).not.toHaveTextContent(/^✓ /)
  unmount()
  const old = render(<DexPanel view={{ ...view, seasonDex: { week: -1, caught: ['x'], clears: {} } }} now={at} />)
  fireEvent.click(screen.getByRole('button', { name: '계절 도감' }))
  expect(screen.getByText(new RegExp(`· 0/${list.length}종 ·`))).toBeInTheDocument()
  old.unmount()
  render(<DexPanel view={{ ...view, seasonDex: { week: 0, caught: [...list], clears: { spring: 1 } } }} now={at} />)
  fireEvent.click(screen.getByRole('button', { name: '계절 도감' }))
  expect(screen.getByText('이번 봄 도감을 완성했습니다(지금까지 1번). 4주 뒤 봄에 다시 시작합니다')).toBeInTheDocument()
})

test('도감에서 전시관을 연다(여는 길이 있을 때만 단추가 보인다)', () => {
  const open = vi.fn()
  const { rerender } = render(<DexPanel view={view} onOpenGallery={open} />)
  fireEvent.click(screen.getByRole('button', { name: '전시관' }))
  expect(open).toHaveBeenCalledTimes(1)
  rerender(<DexPanel view={view} />)
  expect(screen.queryByRole('button', { name: '전시관' })).toBeNull()
})
