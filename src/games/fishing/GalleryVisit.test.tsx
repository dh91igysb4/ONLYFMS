import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { worldPlayers, worldVisit } from '../../lib/api.ts'
import { GalleryVisitors, VisitedGallery } from './GalleryVisit.tsx'
import { ElevatorPanel } from './HallPanels.tsx'
import { ItemArt } from './ItemIcon.tsx'
import { type PublicGallery, SPECIAL_IDS } from './gallery.ts'

vi.mock('../../lib/api.ts', () => ({ worldPlayers: vi.fn(), worldVisit: vi.fn() }))
vi.mock('./sprites.ts', () => ({
  spriteDataUrl: (id: string, _: number, opts: { shiny: boolean }) => `data:${id}${opts.shiny ? '-shiny' : ''}`,
}))

const owner = { id: '42', handle: 'Sora' }
const player = { ...owner, avatar: null }
const empty: PublicGallery = { exhibits: [], expansions: 0, theme: null, projects: [] }
const gallery: PublicGallery = {
  exhibits: ['grouper', 'imugi'], shinyExhibits: ['grouper'], expansions: 2, theme: 'coral', projects: ['coral-bg'],
}

describe('전시관 찾기', () => {
  beforeEach(() => {
    vi.mocked(worldPlayers).mockReset().mockResolvedValue([player])
    vi.mocked(worldVisit).mockReset()
  })
  test('닫힌 2층은 공사 중으로 표시하고 친구 목록을 요청하지 않는다', () => {
    render(<ElevatorPanel gameId="fishing" here="hall" canGo={(a) => a === 'hall'} onGo={vi.fn()} onVisit={vi.fn()} />)
    expect(screen.getByRole('button', { name: /2층.*공사 중/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: '친구 전시관' })).toBeNull()
    expect(worldPlayers).not.toHaveBeenCalled()
  })
  test('친구 전시관을 눌러야 목록이 열리고 뒤로 가면 선택 버튼으로 초점이 돌아온다', async () => {
    render(<ElevatorPanel gameId="fishing" here="hall2" canGo={() => true} onGo={vi.fn()} onVisit={vi.fn()} />)
    const toggle = screen.getByRole('button', { name: '친구 전시관' })
    expect(worldPlayers).not.toHaveBeenCalled()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(await screen.findByRole('button', { name: 'Sora의 전시관' })).toBeEnabled()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
    expect(toggle).toHaveFocus()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
  test('섬이 없어도 전체 목록에서 아이디로 찾아 선택한 사람의 전시관만 가져온다', async () => {
    const people = Array.from({ length: 25 }, (_, i) => ({ ...player, id: String(i), handle: `sea${i}` }))
    vi.mocked(worldPlayers).mockResolvedValue([...people, player])
    vi.mocked(worldVisit).mockResolvedValue({ owner, view: { gallery: empty } })
    const visit = vi.fn()
    render(<GalleryVisitors gameId="fishing" onVisit={visit} onBack={vi.fn()} />)
    const query = await screen.findByRole('searchbox', { name: '아이디 검색' })
    expect(worldPlayers).toHaveBeenCalledWith('fishing', 'dex')
    expect(screen.queryByText('Sora의 전시관')).toBeNull()
    fireEvent.change(query, { target: { value: 'mango' } })
    expect(screen.getByText('일치하는 아이디가 없습니다.')).toBeInTheDocument()
    fireEvent.change(query, { target: { value: 'sOrA ' } })
    expect(worldVisit).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sora의 전시관' }))
    expect(worldVisit).toHaveBeenCalledWith('fishing', owner.id)
    await waitFor(() => expect(visit).toHaveBeenCalledWith(owner, empty))
  })

  test('목록 요청에 실패하면 다시 시도할 수 있고, 빈 목록도 안내한다', async () => {
    vi.mocked(worldPlayers).mockRejectedValueOnce(new Error()).mockResolvedValueOnce([])
    render(<GalleryVisitors gameId="fishing" onVisit={vi.fn()} onBack={vi.fn()} />)
    fireEvent.click(await screen.findByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('아직 방문할 전시관이 없습니다.')).toBeInTheDocument()
  })

  test('이전 서버의 응답이나 방문 실패 때는 떠나지 않고 재시도한다', async () => {
    vi.mocked(worldVisit).mockResolvedValueOnce({ owner, view: { isle: null } }).mockRejectedValueOnce(new Error())
      .mockResolvedValueOnce({ owner, view: { gallery } })
    const visit = vi.fn()
    render(<GalleryVisitors gameId="fishing" onVisit={visit} onBack={vi.fn()} />)
    const button = await screen.findByRole('button', { name: 'Sora의 전시관' })
    for (let i = 0; i < 2; i++) {
      fireEvent.click(button)
      expect(await screen.findByText(/전시관에 갈 수 없습니다/)).toBeInTheDocument()
      expect(visit).not.toHaveBeenCalled()
    }
    fireEvent.click(button)
    await waitFor(() => expect(visit).toHaveBeenCalledWith(owner, gallery))
  })

  test.each(['뒤로', '닫기'])('%s 후 늦게 도착한 방문 응답으로 이동하지 않는다', async (mode) => {
    let done!: () => void
    vi.mocked(worldVisit).mockImplementationOnce(() => new Promise((resolve) => {
      done = () => resolve({ owner, view: { gallery } })
    }))
    const visit = vi.fn()
    const back = vi.fn()
    const { unmount } = render(<GalleryVisitors gameId="fishing" onVisit={visit} onBack={back} />)
    const button = await screen.findByRole('button', { name: 'Sora의 전시관' })
    fireEvent.click(button)
    expect(button).toBeDisabled()
    if (mode === '닫기') unmount()
    else {
      fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
      expect(back).toHaveBeenCalledOnce()
    }
    await act(async () => done())
    expect(visit).not.toHaveBeenCalled()
  })
})

describe('방문 중인 전시관', () => {
  test.each([false, true])('주인이 전시한 모습만 읽기 전용으로 표시한다 (3D %s)', (models) => {
    const leave = vi.fn()
    const { container } = render(<ItemArt.Provider value={models}>
      <VisitedGallery handle="Sora" gallery={gallery} onReturn={leave} />
    </ItemArt.Provider>)
    expect(screen.getByRole('region', { name: 'Sora의 전시관' })).toHaveTextContent(`전시 2/${SPECIAL_IDS.length} · 확장 2/5 · 산호 테마`)
    expect(screen.getByText('색이 다른 다금바리')).toBeInTheDocument()
    expect(screen.getByText('이무기')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(container.querySelectorAll(models ? '.fv-catch[data-shiny]' : 'img[src="data:fish-grouper-shiny"]')).toHaveLength(1)
    expect(screen.getAllByRole('button')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '내 전시관으로' }))
    expect(leave).toHaveBeenCalledOnce()
  })
  test('빈 전시관에서도 돌아갈 수 있다', () => {
    render(<VisitedGallery handle="Sora" gallery={empty} onReturn={vi.fn()} />)
    expect(screen.getByText('아직 전시한 물고기가 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '내 전시관으로' })).toBeEnabled()
  })
})
