import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'x', supabaseKey: 'k' }))
const getMock = vi.fn()
const createMock = vi.fn()
const updateMock = vi.fn()
vi.mock('./api.ts', async (orig) => ({
  ...(await orig<typeof import('./api.ts')>()),
  getPost: (...a: unknown[]) => getMock(...a),
  createPost: (...a: unknown[]) => createMock(...a),
  updatePost: (...a: unknown[]) => updateMock(...a),
}))

import { ApiError } from '../../lib/api.ts'
import type { BoardPost } from './api.ts'
import { BoardEditorPage } from './BoardEditorPage.tsx'

const post = (over: Partial<BoardPost> = {}): BoardPost => ({
  id: 'p1', category: 'brag', title: '잡았다', body: '전설 물고기', handle: 'boss', createdAt: '2026-11-30T05:00:00Z',
  editedAt: null, pinned: false, likes: 0, liked: false, mine: true, ...over,
})

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

const renderAt = (at: string) => render(
  <MemoryRouter initialEntries={[at]}>
    <Routes>
      <Route path="/board" element={<p>list</p>} />
      <Route path="/board/new" element={<BoardEditorPage />} />
      <Route path="/board/:id" element={<p>post</p>} />
      <Route path="/board/:id/edit" element={<BoardEditorPage />} />
    </Routes>
    <Where />
  </MemoryRouter>,
)
const where = () => screen.getByTestId('where').textContent
const select = () => screen.getByRole('combobox', { name: '말머리' }) as HTMLSelectElement
const titleBox = () => screen.getByRole('textbox', { name: '제목' })
const bodyBox = () => screen.getByRole('textbox', { name: '본문' })

beforeEach(() => {
  vi.clearAllMocks()
})

test('글쓰기: 제목·본문이 있어야 올리기가 켜지고, 올리면 새 글로 간다', async () => {
  createMock.mockResolvedValue('new-id')
  renderAt('/board/new')
  expect(screen.getByRole('heading', { name: '글쓰기' })).toBeTruthy()
  expect(select().value).toBe('chat')
  const submit = screen.getByRole('button', { name: '올리기' }) as HTMLButtonElement
  expect(submit.disabled).toBe(true)
  fireEvent.change(titleBox(), { target: { value: '첫 글' } })
  fireEvent.change(bodyBox(), { target: { value: '   ' } })
  expect(submit.disabled).toBe(true)
  fireEvent.change(bodyBox(), { target: { value: '안녕하세요' } })
  fireEvent.change(select(), { target: { value: 'question' } })
  expect(submit.disabled).toBe(false)
  fireEvent.click(submit)
  await waitFor(() => expect(where()).toBe('/board/new-id'))
  expect(createMock).toHaveBeenCalledWith('question', '첫 글', '안녕하세요')
})

test('글쓰기: 주소의 말머리로 시작한다', () => {
  renderAt('/board/new?c=info')
  expect(select().value).toBe('info')
})

test('글쓰기: 입력칸 길이 제한과 글자 수', () => {
  renderAt('/board/new')
  expect(titleBox().getAttribute('maxlength')).toBe('60')
  expect(bodyBox().getAttribute('maxlength')).toBe('20000')
  fireEvent.change(bodyBox(), { target: { value: ' 다섯글자요 ' } })
  expect(screen.getByText('5/20,000')).toBeTruthy()
})

test('글쓰기: 실패하면 오류 문구를 띄우고 머문다', async () => {
  createMock.mockRejectedValue(new ApiError('too_many', 400))
  renderAt('/board/new')
  fireEvent.change(titleBox(), { target: { value: '제목' } })
  fireEvent.change(bodyBox(), { target: { value: '본문' } })
  fireEvent.click(screen.getByRole('button', { name: '올리기' }))
  expect((await screen.findByRole('alert')).textContent).toBe('글은 하루 20개까지 올릴 수 있어요')
  expect(where()).toBe('/board/new')
  expect((screen.getByRole('button', { name: '올리기' }) as HTMLButtonElement).disabled).toBe(false)
})

test('고치기: 내 글을 채워 두고 저장하면 그 글로 간다', async () => {
  getMock.mockResolvedValue(post())
  updateMock.mockResolvedValue(undefined)
  renderAt('/board/p1/edit')
  expect(screen.getByText('불러오는 중…')).toBeTruthy()
  expect(await screen.findByRole('heading', { name: '글 고치기' })).toBeTruthy()
  expect(getMock).toHaveBeenCalledWith('p1')
  expect(select().value).toBe('brag')
  expect((titleBox() as HTMLInputElement).value).toBe('잡았다')
  expect((bodyBox() as HTMLTextAreaElement).value).toBe('전설 물고기')
  expect(screen.getByRole('link', { name: '취소' }).getAttribute('href')).toBe('/board/p1')
  fireEvent.change(titleBox(), { target: { value: '잡았다!' } })
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(() => expect(where()).toBe('/board/p1'))
  expect(updateMock).toHaveBeenCalledWith('p1', 'brag', '잡았다!', '전설 물고기')
  expect(createMock).not.toHaveBeenCalled()
})

test('고치기: 남의 글이면 고칠 수 없다는 안내', async () => {
  getMock.mockResolvedValue(post({ mine: false }))
  renderAt('/board/p1/edit')
  expect((await screen.findByRole('alert')).textContent).toBe('내가 쓴 글만 고칠 수 있어요')
  expect(screen.queryByRole('button', { name: '저장' })).toBeNull()
})

test('고치기: 없는 글이면 안내', async () => {
  getMock.mockRejectedValue(new ApiError('not_found', 404))
  renderAt('/board/p1/edit')
  expect((await screen.findByRole('alert')).textContent).toBe('없거나 지워진 글이에요')
})

test('글쓰기 취소는 목록으로', () => {
  renderAt('/board/new')
  expect(screen.getByRole('link', { name: '취소' }).getAttribute('href')).toBe('/board')
})

test('문단 제목 넣기: 커서 줄 다음에 == 제목 == 줄을 넣는다', async () => {
  renderAt('/board/new')
  const box = bodyBox() as HTMLTextAreaElement
  fireEvent.change(box, { target: { value: '첫 줄\n둘째 줄' } })
  box.setSelectionRange(2, 2)
  fireEvent.click(screen.getByRole('button', { name: '문단 제목 넣기' }))
  expect(box.value).toBe('첫 줄\n== 제목 ==\n둘째 줄')
  fireEvent.change(box, { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: '문단 제목 넣기' }))
  expect(box.value).toBe('== 제목 ==\n')
  expect(screen.getByText(/목차가 생겨요/)).toBeTruthy()
})

test('표 넣기: 커서 줄 다음에 머리줄과 한 줄짜리 2칸 표를 넣는다', () => {
  renderAt('/board/new')
  const box = bodyBox() as HTMLTextAreaElement
  fireEvent.change(box, { target: { value: '앞\n뒤' } })
  box.setSelectionRange(0, 0)
  fireEvent.click(screen.getByRole('button', { name: '표 넣기' }))
  expect(box.value).toBe('앞\n|| 항목 || 내용 ||\n|| 칸 || 칸 ||\n뒤')
  expect(screen.getByText(/첫 줄은 머리줄/)).toBeTruthy()
})
