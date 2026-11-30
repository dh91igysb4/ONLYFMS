import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'x', supabaseKey: 'k' }))
const listMock = vi.fn()
const seenMock = vi.fn()
vi.mock('./api.ts', async (orig) => ({
  ...(await orig<typeof import('./api.ts')>()),
  listPosts: (...a: unknown[]) => listMock(...a),
  markBoardSeen: (...a: unknown[]) => seenMock(...a),
}))

import { ApiError } from '../../lib/api.ts'
import { BOARD_PAGE, type BoardListItem } from './api.ts'
import { BoardListPage } from './BoardListPage.tsx'

const post = (over: Partial<BoardListItem> = {}): BoardListItem => ({
  id: 'p1', category: 'chat', title: '오늘 낚시 대박', handle: 'kane', createdAt: '2026-11-30T05:00:00Z', editedAt: null,
  pinned: false, likes: 2, liked: false, mine: false, ...over,
})

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

const renderPage = (at = '/board') => render(
  <MemoryRouter initialEntries={[at]}>
    <Routes>
      <Route path="/board" element={<BoardListPage />} />
      <Route path="/board/:id" element={<p>post</p>} />
      <Route path="/board/new" element={<p>new</p>} />
    </Routes>
    <Where />
  </MemoryRouter>,
)
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  vi.clearAllMocks()
  listMock.mockResolvedValue([post()])
  seenMock.mockResolvedValue('2026-11-30T04:00:00Z')
})

test('목록이 말머리·제목·작성자·추천 수와 함께 뜨고, 줄을 누르면 글 보기', async () => {
  renderPage()
  expect(screen.getByText('불러오는 중…')).toBeTruthy()
  const link = (await screen.findByText('오늘 낚시 대박')).closest('a') as HTMLElement
  expect(within(link).getByText('잡담')).toBeTruthy()
  expect(within(link).getByText(/kane/)).toBeTruthy()
  expect(within(link).getByLabelText('추천 2').textContent).toContain('2')
  expect(listMock).toHaveBeenCalledWith({ category: null, sort: 'new' })
  fireEvent.click(link)
  expect(where()).toBe('/board/p1')
})

test('목록을 열면 본 것으로 한 번 적고, 지난번 뒤에 남이 쓴 글에만 "새"', async () => {
  listMock.mockResolvedValue([
    post({ id: 'a', title: '새 글', createdAt: '2026-11-30T05:00:00Z' }),
    post({ id: 'b', title: '지난 글', createdAt: '2026-11-30T03:00:00Z' }),
    post({ id: 'c', title: '내 새 글', createdAt: '2026-11-30T05:00:00Z', mine: true }),
  ])
  renderPage()
  const row = async (t: string) => (await screen.findByText(t)).closest('a') as HTMLElement
  await waitFor(async () => expect(within(await row('새 글')).queryByLabelText('새 글')).toBeTruthy())
  expect(within(await row('지난 글')).queryByLabelText('새 글')).toBeNull()
  expect(within(await row('내 새 글')).queryByLabelText('새 글')).toBeNull()
  expect(seenMock).toHaveBeenCalledTimes(1)
})

test('처음 온 사람(지난 시각 없음)은 "새" 표시가 없다', async () => {
  seenMock.mockResolvedValue(null)
  renderPage()
  await screen.findByText('오늘 낚시 대박')
  await waitFor(() => expect(seenMock).toHaveBeenCalled())
  expect(screen.queryByLabelText('새 글')).toBeNull()
})

test('공지는 "공지" 표시', async () => {
  listMock.mockResolvedValue([post({ pinned: true, title: '대회 일정' })])
  renderPage()
  const link = (await screen.findByText('대회 일정')).closest('a') as HTMLElement
  expect(within(link).getByText('공지')).toBeTruthy()
  expect(within(link).queryByText('잡담')).toBeNull()
})

test('말머리 탭과 정렬은 주소에 남고 목록을 다시 부른다', async () => {
  renderPage()
  await screen.findByText('오늘 낚시 대박')
  fireEvent.click(screen.getByRole('tab', { name: '질문' }))
  await waitFor(() => expect(listMock).toHaveBeenLastCalledWith({ category: 'question', sort: 'new' }))
  expect(where()).toBe('/board?c=question')
  expect(screen.getByRole('tab', { name: '질문' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByLabelText('추천순'))
  await waitFor(() => expect(listMock).toHaveBeenLastCalledWith({ category: 'question', sort: 'likes' }))
  expect(where()).toBe('/board?c=question&s=likes')
  fireEvent.click(screen.getByRole('tab', { name: '전체' }))
  await waitFor(() => expect(where()).toBe('/board?s=likes'))
})

test('주소의 말머리로 시작하고, 모르는 말머리는 전체', async () => {
  renderPage('/board?c=brag&s=likes')
  await screen.findByText('오늘 낚시 대박')
  expect(listMock).toHaveBeenCalledWith({ category: 'brag', sort: 'likes' })
  expect(screen.getByRole('link', { name: '글쓰기' }).getAttribute('href')).toBe('/board/new?c=brag')
})

test('모르는 말머리 주소는 전체로 본다', async () => {
  renderPage('/board?c=nope')
  await screen.findByText('오늘 낚시 대박')
  expect(listMock).toHaveBeenCalledWith({ category: null, sort: 'new' })
  expect(screen.getByRole('link', { name: '글쓰기' }).getAttribute('href')).toBe('/board/new')
})

test('한 쪽이 꽉 차면 더 보기로 다음 쪽을 이어 붙인다(겹친 글은 한 번만)', async () => {
  const first = Array.from({ length: BOARD_PAGE }, (_, i) => post({ id: `p${i}`, title: `글 ${i}` }))
  listMock.mockResolvedValueOnce(first).mockResolvedValueOnce([post({ id: 'p29', title: '글 29' }), post({ id: 'x', title: '다음 쪽 글' })])
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: '더 보기' }))
  expect(await screen.findByText('다음 쪽 글')).toBeTruthy()
  expect(listMock).toHaveBeenLastCalledWith({ category: null, sort: 'new', offset: BOARD_PAGE })
  expect(screen.getAllByText('글 29')).toHaveLength(1)
  expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
})

test('글이 없으면 빈 안내, 말머리별 문구', async () => {
  listMock.mockResolvedValue([])
  renderPage('/board?c=info')
  expect(await screen.findByText('정보 글이 아직 없어요')).toBeTruthy()
})

test('불러오기 실패하면 오류와 다시 시도', async () => {
  listMock.mockRejectedValueOnce(new ApiError('network', 0)).mockResolvedValueOnce([post()])
  renderPage()
  expect((await screen.findByRole('alert')).textContent).toBe('연결이 불안정해요. 다시 시도해 주세요')
  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
  expect(await screen.findByText('오늘 낚시 대박')).toBeTruthy()
})

test('제목은 글자 그대로 렌더링된다', async () => {
  listMock.mockResolvedValue([post({ title: '<img src=x onerror=alert(1)>' })])
  renderPage()
  expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy()
  expect(document.querySelector('img')).toBeNull()
})

test('작성자가 없으면 알 수 없음, 고친 글은 수정됨', async () => {
  listMock.mockResolvedValue([post({ handle: null, editedAt: '2026-11-30T05:10:00Z' })])
  renderPage()
  expect(await screen.findByText(/알 수 없음.*수정됨/)).toBeTruthy()
})
