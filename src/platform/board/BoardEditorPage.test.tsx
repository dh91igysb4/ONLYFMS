import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'x', supabaseKey: 'k' }))
const getMock = vi.fn()
const createMock = vi.fn()
const updateMock = vi.fn()
const uploadMock = vi.fn()
const discardMock = vi.fn()
const signMock = vi.fn()
vi.mock('./api.ts', async (orig) => ({
  ...(await orig<typeof import('./api.ts')>()),
  getPost: (...a: unknown[]) => getMock(...a),
  createPost: (...a: unknown[]) => createMock(...a),
  updatePost: (...a: unknown[]) => updateMock(...a),
  uploadBoardPhoto: (...a: unknown[]) => uploadMock(...a),
  discardBoardPhotos: (...a: unknown[]) => discardMock(...a),
  signedBoardPhotoUrls: (...a: unknown[]) => signMock(...a),
}))
const prepareMock = vi.fn()
vi.mock('./photo.ts', async (orig) => ({
  ...(await orig<typeof import('./photo.ts')>()),
  prepareBoardPhoto: (...a: unknown[]) => prepareMock(...a),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: 'me', handle: 'boss', status: 'approved', is_admin: false } }),
}))

import { ApiError } from '../../lib/api.ts'
import type { BoardPost } from './api.ts'
import { BoardEditorPage } from './BoardEditorPage.tsx'

const post = (over: Partial<BoardPost> = {}): BoardPost => ({
  id: 'p1', category: 'brag', title: '잡았다', body: '전설 물고기', handle: 'boss', createdAt: '2026-11-30T05:00:00Z',
  editedAt: null, pinned: false, likes: 0, liked: false, mine: true, images: [], ...over,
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

let blobs = 0
beforeEach(() => {
  vi.clearAllMocks()
  blobs = 0
  // jsdom에는 blob 주소가 없다
  URL.createObjectURL = vi.fn(() => `blob:x/${++blobs}`)
  URL.revokeObjectURL = vi.fn()
  prepareMock.mockImplementation(async (f: File) => ({ blob: { size: 1 } as Blob, ext: f.name.endsWith('.png') ? 'png' : 'jpg' }))
  let n = 0
  uploadMock.mockImplementation(async (_uid: string, p: { ext: string }) => `me/${++n}.${p.ext}`)
  discardMock.mockResolvedValue(undefined)
})
afterEach(() => { vi.restoreAllMocks() })

const fileInput = () => screen.getByLabelText('사진 고르기') as HTMLInputElement
const pick = (...names: string[]) =>
  fireEvent.change(fileInput(), { target: { files: names.map((n) => new File(['x'], n, { type: 'image/png' })) } })
const tray = () => screen.getByRole('list', { name: '올린 사진' })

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
  expect(createMock).toHaveBeenCalledWith('question', '첫 글', '안녕하세요', [])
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
  expect(updateMock).toHaveBeenCalledWith('p1', 'brag', '잡았다!', '전설 물고기', [])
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

test('사진 넣기: 고른 사진을 차례로 올리고 커서 줄 다음에 [[사진:n]] 줄을 넣는다', async () => {
  createMock.mockResolvedValue('new-id')
  renderAt('/board/new')
  const box = bodyBox() as HTMLTextAreaElement
  fireEvent.change(box, { target: { value: '첫 줄\n끝 줄' } })
  box.setSelectionRange(1, 1)
  const click = vi.spyOn(fileInput(), 'click').mockImplementation(() => {})
  fireEvent.click(screen.getByRole('button', { name: '사진 넣기' }))
  expect(click).toHaveBeenCalled()
  pick('fish.png', 'shot.jpg')
  await waitFor(() => expect(box.value).toBe('첫 줄\n[[사진:1]]\n[[사진:2]]\n끝 줄'))
  expect(prepareMock).toHaveBeenCalledTimes(2)
  expect(uploadMock.mock.calls.map((c) => c[0])).toEqual(['me', 'me'])
  expect(within(tray()).getAllByRole('listitem').map((li) => li.querySelector('.board-photo-num')?.textContent))
    .toEqual(['사진 1', '사진 2'])
  expect((within(tray()).getByAltText('사진 1 미리보기') as HTMLImageElement).src).toBe('blob:x/1')
  expect(screen.getByText('사진 2/50')).toBeTruthy()

  fireEvent.change(titleBox(), { target: { value: '물고기 도감' } })
  fireEvent.click(screen.getByRole('button', { name: '올리기' }))
  await waitFor(() => expect(where()).toBe('/board/new-id'))
  expect(createMock).toHaveBeenCalledWith('chat', '물고기 도감', '첫 줄\n[[사진:1]]\n[[사진:2]]\n끝 줄', [
    { num: 1, path: 'me/1.png' }, { num: 2, path: 'me/2.jpg' },
  ])
  // 저장했으니 나가도 파일을 지우지 않는다
  expect(discardMock).not.toHaveBeenCalled()
})

test('사진 빼기: 본문의 그 사진 줄을 지우고, 새로 올린 파일은 바로 지운다. 빈 번호는 다음 사진이 쓴다', async () => {
  renderAt('/board/new')
  const box = bodyBox() as HTMLTextAreaElement
  pick('a.png', 'b.png')
  await waitFor(() => expect(box.value).toBe('[[사진:1]]\n[[사진:2]]\n'))
  fireEvent.click(screen.getByRole('button', { name: '사진 1 빼기' }))
  expect(box.value).toBe('[[사진:2]]\n')
  expect(discardMock).toHaveBeenCalledWith(['me/1.png'])
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x/1')
  expect(screen.queryByRole('button', { name: '사진 1 빼기' })).toBeNull()
  box.setSelectionRange(box.value.length, box.value.length)
  pick('c.png')
  await waitFor(() => expect(screen.getByRole('button', { name: '사진 1 빼기' })).toBeTruthy())
  expect(box.value).toBe('[[사진:2]]\n[[사진:1]]\n')
})

test('사진 본문에 넣기: 이미 올린 사진 줄을 커서 줄 다음에 다시 넣는다', async () => {
  renderAt('/board/new')
  const box = bodyBox() as HTMLTextAreaElement
  pick('a.png')
  await waitFor(() => expect(box.value).toBe('[[사진:1]]\n'))
  fireEvent.change(box, { target: { value: '설명' } })
  box.setSelectionRange(0, 0)
  fireEvent.click(screen.getByRole('button', { name: '사진 1 본문에 넣기' }))
  expect(box.value).toBe('설명\n[[사진:1]]\n')
})

test('저장하지 않고 나가면 새로 올린 사진 파일을 지운다', async () => {
  const view = renderAt('/board/new')
  pick('a.png')
  await waitFor(() => expect(screen.getByRole('button', { name: '사진 1 빼기' })).toBeTruthy())
  view.unmount()
  expect(discardMock).toHaveBeenCalledWith(['me/1.png'])
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x/1')
})

test('사진을 올리지 못하면 그 뒤 사진은 멈추고 오류 문구', async () => {
  prepareMock.mockImplementation(async (f: File) => {
    if (f.name === 'bad.heic') throw new ApiError('image_unsupported', 0)
    return { blob: { size: 1 } as Blob, ext: 'png' }
  })
  renderAt('/board/new')
  pick('a.png', 'bad.heic', 'c.png')
  expect((await screen.findByRole('alert')).textContent).toBe('지원하지 않는 사진 형식이에요')
  expect(uploadMock).toHaveBeenCalledTimes(1)
  expect((bodyBox() as HTMLTextAreaElement).value).toBe('[[사진:1]]\n')
})

test('사진은 글 하나에 50장까지', async () => {
  getMock.mockResolvedValue(post({
    images: Array.from({ length: 49 }, (_, i) => ({ num: i + 1, path: `me/old${i + 1}.png` })),
  }))
  signMock.mockResolvedValue({})
  renderAt('/board/p1/edit')
  await screen.findByRole('heading', { name: '글 고치기' })
  pick('a.png', 'b.png')
  expect((await screen.findByRole('alert')).textContent).toBe('사진은 글 하나에 50장까지예요')
  expect(uploadMock).toHaveBeenCalledTimes(1)
  expect(screen.getByText('사진 50/50')).toBeTruthy()
  expect((screen.getByRole('button', { name: '사진 넣기' }) as HTMLButtonElement).disabled).toBe(true)
})

test('고치기: 있던 사진을 미리보기로 보여 주고, 빼면 파일은 저장할 때(서버가 돌려준 경로로) 지운다', async () => {
  getMock.mockResolvedValue(post({
    body: '[[사진:1]]\n잡은 물고기\n[[사진:3]]',
    images: [{ num: 1, path: 'me/a.png' }, { num: 3, path: 'me/b.jpg' }],
  }))
  signMock.mockResolvedValue({ 'me/a.png': 'https://s/a', 'me/b.jpg': null })
  updateMock.mockResolvedValue(undefined)
  renderAt('/board/p1/edit')
  await screen.findByRole('heading', { name: '글 고치기' })
  expect(signMock).toHaveBeenCalledWith(['me/a.png', 'me/b.jpg'])
  expect(((await screen.findByAltText('사진 1 미리보기')) as HTMLImageElement).src).toBe('https://s/a')
  expect(within(tray()).getByText('없음')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '사진 1 빼기' }))
  expect(discardMock).not.toHaveBeenCalled()
  pick('new.png')
  await waitFor(() => expect(screen.getByRole('button', { name: '사진 1 빼기' })).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(() => expect(where()).toBe('/board/p1'))
  expect(updateMock).toHaveBeenCalledWith('p1', 'brag', '잡았다', '잡은 물고기\n[[사진:3]]\n[[사진:1]]\n', [
    { num: 3, path: 'me/b.jpg' }, { num: 1, path: 'me/1.png' },
  ])
  expect(discardMock).not.toHaveBeenCalled()
})
