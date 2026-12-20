import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { DexPanel } from './Menus.tsx'
import { GoalsPanel } from './GoalsPanel.tsx'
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

test('과제 창도 같은 주를 반영하고 주가 바뀌면 이전 주 체크를 해제한다', () => {
  const props = {models:true, view, busy:false, onReroll:vi.fn(), onTitle:vi.fn()}
  const panel=render(<GoalsPanel {...props} now={now}/>)
  fireEvent.click(screen.getByRole('tab',{name:'계절 도감'}))
  expect(screen.getByRole('progressbar')).toHaveAttribute('value','1')
  panel.rerender(<GoalsPanel {...props} now={now+604800000}/>)
  expect(screen.getByRole('progressbar')).toHaveAttribute('value','0')
  expect(screen.getByRole('progressbar')).toHaveAttribute('max','22')
  expect(panel.container.querySelector('[data-item="deco-parasol"]')).toBeTruthy()
})

test('눈 지역과 일반 지역에서 같은 폭우를 다르게 표시한다',()=>{
  const sky={tidal:false,cond:{gameMinute:720,gameDay:0,season:'autumn' as const,weather:'downpour' as const}}
  expect(skyLabel({...sky,snowy:true}).weather).toBe('blizzard')
  expect(skyLabel({...sky,snowy:false}).weather).toBe('downpour')
})
