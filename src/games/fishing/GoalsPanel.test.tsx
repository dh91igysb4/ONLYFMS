// 과제 창(데일리·업적·지역 과제)과 완료 알림 문구.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { DEFAULT_AREAS } from './data.ts'
import type { View } from './logic.ts'
import { GoalsPanel } from './GoalsPanel.tsx'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { newDaily } from './daily.ts'
import { newStats } from './stats.ts'
import { SEASON_DEX } from './seasonDex.ts'

vi.mock('./sprites.ts', () => ({ spriteDataUrl: vi.fn((name: string) => `data:${name}`), drawSprite: vi.fn(), SPRITES: {} }))
vi.mock('./scene.ts', () => ({ drawWorld: vi.fn(), releaseSceneCache: vi.fn(), galleryScene: vi.fn(), SCENE_W: 160, SCENE_H: 240 }))

const NOW = Date.UTC(2026, 10, 28, 3)
function makeView(over: Partial<View> = {}): View {
  return {
    gold: 0, totalEarned: 0, rodTier: 1, bagTier: 1, areas: [...DEFAULT_AREAS], bag: [], dex: {}, legends: [], tackles: [], equipped: [],
    challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, ...over,
  }
}
const daily = {
  ...newDaily(), day: '2026-11-28',
  tasks: [
    { id: 'd-any', tier: 'easy' as const, target: 15, progress: 4, done: false, reward: { meal: 3 } },
    { id: 'd-night', tier: 'normal' as const, target: 5, progress: 5, done: true, reward: { meal: 5, baits: { attractor: 2 } } },
    { id: 'd-perfect-run', tier: 'hard' as const, target: 3, progress: 1, done: false, reward: { baits: { attractor: 5 } } },
  ],
}

describe('과제 창', () => {
  test('서로 다른 어종 과제에 지역과 판정 대상 자리 이름을 함께 표시한다', () => {
    const task = { ...daily.tasks[1], id: 'd-variety', area: 'cape' as const, spot: 'reef', done: false, progress: 2 }
    render(<GoalsPanel view={makeView({ daily: { ...daily, tasks: [task] } })} busy={false} now={NOW} onReroll={() => {}} onTitle={() => {}} />)
    expect(screen.getByText('보통 · 등대 갯바위 조수 웅덩이에서 서로 다른 5종')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /등대 갯바위 조수 웅덩이/ })).toHaveValue(2)
  })
  test('오늘: 과제 3개·진행·보상, 끝나지 않은 과제만 바꾸기, 바꾸면 onReroll', () => {
    const onReroll = vi.fn()
    render(<GoalsPanel view={makeView({ daily })} busy={false} now={NOW} onReroll={onReroll} onTitle={() => {}} />)
    const list = screen.getByRole('list', { name: '오늘의 과제' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('쉬움 · 아무 물고기 15마리')
    expect(items[0]).toHaveTextContent('4/15 · 보상 어분 3')
    expect(items[1]).toHaveTextContent('완료 · 받은 보상 어분 5, 집어 미끼 2')
    expect(within(items[1]).queryByRole('button')).toBeNull()
    fireEvent.click(within(items[2]).getByRole('button', { name: /바꾸기/ }))
    expect(onReroll).toHaveBeenCalledWith(2)
  })
  test('오늘 과제가 아직 없거나 어제 것이면 불러오는 중, 리롤을 썼으면 버튼이 없다', () => {
    render(<GoalsPanel view={makeView({ daily: { ...daily, day: '2026-11-27' } })} busy={false} now={NOW} onReroll={() => {}} onTitle={() => {}} />)
    expect(screen.getByText('오늘의 과제를 불러오는 중입니다')).toBeInTheDocument()
  })
  test('계절 도감(v54): 이번 계절·진행·남은 시간·보상, 낚은 어종 ✓, 완성한 계절 칭호를 고를 수 있다', () => {
    const list = SEASON_DEX.spring
    const onTitle = vi.fn()
    const view = makeView({ seasonDex: { week: 0, caught: [list[1]], clears: { winter: 2 } }, achv: { tiers: {}, title: null } })
    render(<GoalsPanel view={view} busy={false} now={NOW} onReroll={() => {}} onTitle={onTitle} />)
    fireEvent.click(screen.getByRole('tab', { name: '계절 도감' }))
    expect(screen.getByText(`이번 계절 봄 · 1/${list.length}종 · 남은 시간 1일 12시간`)).toBeInTheDocument()
    expect(screen.getByText(/칭호 "봄의 낚시꾼"·섬 꾸미기 「벚나무」\(작업대\)를 얻습니다/)).toBeInTheDocument()
    const items = within(screen.getByRole('list', { name: '계절 도감' })).getAllByRole('listitem')
    expect(items).toHaveLength(list.length)
    expect(items[1]).toHaveTextContent(/^✓ /)
    expect(items[0]).not.toHaveTextContent(/^✓ /)
    fireEvent.click(screen.getByRole('tab', { name: '업적' }))
    expect(within(screen.getByRole('combobox', { name: '칭호' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['보이지 않기', '겨울의 낚시꾼'])
    fireEvent.change(screen.getByRole('combobox', { name: '칭호' }), { target: { value: 'season-winter' } })
    expect(onTitle).toHaveBeenCalledWith('season-winter')
  })
  test('계절 도감: 지난 주 진행은 비어 보이고, 이번 주에 다 채웠으면 완성 문구', () => {
    const list = SEASON_DEX.spring
    const { unmount } = render(<GoalsPanel view={makeView({ seasonDex: { week: -1, caught: ['x'], clears: {} } })} busy={false} now={NOW} onReroll={() => {}} onTitle={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: '계절 도감' }))
    expect(screen.getByText(new RegExp(`· 0/${list.length}종 ·`))).toBeInTheDocument()
    unmount()
    render(<GoalsPanel view={makeView({ seasonDex: { week: 0, caught: [...list], clears: { spring: 1 } } })} busy={false} now={NOW} onReroll={() => {}} onTitle={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: '계절 도감' }))
    expect(screen.getByText('이번 봄 도감을 완성했습니다(지금까지 1번). 4주 뒤 봄에 다시 시작합니다')).toBeInTheDocument()
  })
  test('업적: 점수·분야 탭·진행·숨은 업적은 ???, 칭호는 가진 것만 고른다', () => {
    const onTitle = vi.fn()
    const view = makeView({ dex: { anchovy: { count: 1, maxCm: 10 } }, stats: newStats(), achv: { tiers: { 'a-mythic': 3, 'a-dex': 1 }, title: null } })
    render(<GoalsPanel view={view} busy={false} now={NOW} onReroll={() => {}} onTitle={onTitle} />)
    fireEvent.click(screen.getByRole('tab', { name: '업적' }))
    expect(screen.getByText('업적 점수 95 · 4단계')).toBeInTheDocument()
    const collect = screen.getByRole('list', { name: '수집 업적' })
    expect(within(collect).getAllByRole('listitem')[0]).toHaveTextContent('도감 채우기 · 동')
    expect(within(collect).getAllByRole('listitem')[0]).toHaveTextContent('1/75종 · 다음 보상 15,000 JWD')
    fireEvent.change(screen.getByRole('combobox', { name: '칭호' }), { target: { value: 'a-mythic' } })
    expect(onTitle).toHaveBeenCalledWith('a-mythic')
    expect(within(screen.getByRole('combobox', { name: '칭호' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['보이지 않기', '용을 낚은 자'])
    fireEvent.click(screen.getByRole('tab', { name: '숨은 업적' }))
    expect(within(screen.getByRole('list', { name: '숨은 업적 업적' })).getAllByText('???')).toHaveLength(9)
  })
  test('칭호 목록에 문턱을 넘은 후원 칭호가 더해진다(직접 기부 누계)', () => {
    const onTitle = vi.fn()
    const view = makeView({ stats: newStats(), achv: { tiers: { 'a-mythic': 3 }, title: null } })
    render(<GoalsPanel view={view} busy={false} now={NOW} donated={300_000} onReroll={() => {}} onTitle={onTitle} />)
    fireEvent.click(screen.getByRole('tab', { name: '업적' }))
    const select = screen.getByRole('combobox', { name: '칭호' })
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['보이지 않기', '용을 낚은 자', '마을 후원자', '마을의 기둥'])
    fireEvent.change(select, { target: { value: 'patron-2' } })
    expect(onTitle).toHaveBeenCalledWith('patron-2')
  })
  test('금고 값을 아직 몰라도 지금 고른 후원 칭호는 목록에 남는다', () => {
    const view = makeView({ stats: newStats(), achv: { tiers: {}, title: 'patron-1' } })
    render(<GoalsPanel view={view} busy={false} now={NOW} onReroll={() => {}} onTitle={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: '업적' }))
    const select = screen.getByRole('combobox', { name: '칭호' })
    expect(select).toHaveValue('patron-1')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['보이지 않기', '마을 후원자'])
  })
  test('지역 과제 탭은 기존 도전과제 목록', () => {
    render(<GoalsPanel view={makeView({ daily })} busy={false} now={NOW} onReroll={() => {}} onTitle={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: '지역 과제' }))
    expect(screen.getByText('깬 과제 0/13')).toBeInTheDocument()
  })
})

describe('완료 알림 문구', async () => {
  const { goalsText } = await import('./Game.tsx')
  test('과제 완료·셋 다·주간, 업적 단계·칭호', () => {
    expect(goalsText(undefined)).toBeNull()
    expect(goalsText({ daily: ['d-any'], rewards: [{ meal: 3 }] })).toBe('오늘의 과제 완료: 어분 3')
    expect(goalsText({ daily: ['d-any'], allDone: true, weekly: true, rewards: [{ meal: 3 }, { baits: { legend: 3 } }] })).toBe('오늘의 과제 완료(셋 다!) · 주간 보너스: 어분 3, 전설 미끼 3')
    expect(goalsText({ achv: [{ id: 'a-mythic', tier: 3, gold: 80000 }] })).toBe('업적 금 단계: 신화 수집 · +80,000 JWD · 칭호 "용을 낚은 자"')
    expect(goalsText({ season: { added: 1, n: 3, of: 15 } })).toBe('계절 도감 3/15종')
    expect(goalsText({ season: { added: 1, n: 12, of: 12, cleared: 'winter' } })).toBe('겨울 도감 완성! 이제 칭호 "겨울의 낚시꾼"·꾸미기 「눈사람」(작업대)를 쓸 수 있습니다')
  })
})
