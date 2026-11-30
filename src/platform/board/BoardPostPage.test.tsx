import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'x', supabaseKey: 'k' }))
const getMock = vi.fn()
const likeMock = vi.fn()
const pinMock = vi.fn()
const deleteMock = vi.fn()
const signMock = vi.fn()
vi.mock('./api.ts', async (orig) => ({
  ...(await orig<typeof import('./api.ts')>()),
  getPost: (...a: unknown[]) => getMock(...a),
  likePost: (...a: unknown[]) => likeMock(...a),
  pinPost: (...a: unknown[]) => pinMock(...a),
  deletePost: (...a: unknown[]) => deleteMock(...a),
  signedBoardPhotoUrls: (...a: unknown[]) => signMock(...a),
}))
const auth = vi.hoisted(() => ({ isAdmin: false }))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile: { id: 'me', handle: 'boss', status: 'approved', is_admin: auth.isAdmin } }),
}))

import { ApiError } from '../../lib/api.ts'
import type { BoardPost } from './api.ts'
import { BoardPostPage } from './BoardPostPage.tsx'

const post = (over: Partial<BoardPost> = {}): BoardPost => ({
  id: 'p1', category: 'question', title: '드리프트 어떻게 해요?', body: '스페이스를 누르면\n미끄러져요',
  handle: 'kane', createdAt: '2026-11-30T05:07:00Z', editedAt: null, pinned: false, likes: 1, liked: false, mine: false,
  images: [], ...over,
})

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

const renderPage = () => render(
  <MemoryRouter initialEntries={['/board/p1']}>
    <Routes>
      <Route path="/board" element={<p>list</p>} />
      <Route path="/board/:id" element={<BoardPostPage />} />
      <Route path="/board/:id/edit" element={<p>edit</p>} />
    </Routes>
    <Where />
  </MemoryRouter>,
)
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  vi.clearAllMocks()
  auth.isAdmin = false
  getMock.mockResolvedValue(post())
})

test('말머리·제목·작성자·시각·본문이 뜬다', async () => {
  renderPage()
  expect(await screen.findByRole('heading', { name: '드리프트 어떻게 해요?' })).toBeTruthy()
  expect(getMock).toHaveBeenCalledWith('p1')
  expect(screen.getByText('질문')).toBeTruthy()
  expect(screen.getByText('kane')).toBeTruthy()
  expect(screen.getByText(/2026\. 11\. 30\. 14:07/)).toBeTruthy()
  expect(document.querySelector('.board-body')?.textContent).toBe('스페이스를 누르면\n미끄러져요')
})

test('본문은 글자 그대로, http 주소만 새 창 링크', async () => {
  getMock.mockResolvedValue(post({ body: '<b>굵게</b> https://youtu.be/x 보세요' }))
  renderPage()
  const a = await screen.findByRole('link', { name: 'https://youtu.be/x' })
  expect(a.getAttribute('href')).toBe('https://youtu.be/x')
  expect(a.getAttribute('target')).toBe('_blank')
  expect(a.getAttribute('rel')).toContain('noopener')
  expect(screen.getByText('<b>굵게</b>', { exact: false })).toBeTruthy()
  expect(document.querySelector('.board-body b')).toBeNull()
})

test('남의 글: 고치기·삭제·공지 버튼이 없다', async () => {
  renderPage()
  await screen.findByRole('heading', { name: '드리프트 어떻게 해요?' })
  expect(screen.queryByRole('link', { name: '고치기' })).toBeNull()
  expect(screen.queryByRole('button', { name: '삭제' })).toBeNull()
  expect(screen.queryByRole('button', { name: '공지로 고정' })).toBeNull()
})

test('추천을 누르면 수와 눌림 상태가 바뀐다', async () => {
  likeMock.mockResolvedValueOnce(2).mockResolvedValueOnce(1)
  renderPage()
  const btn = await screen.findByRole('button', { name: '추천' })
  expect(btn.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(btn)
  await waitFor(() => expect(btn.textContent).toContain('2'))
  expect(likeMock).toHaveBeenLastCalledWith('p1', true)
  expect(btn.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(btn)
  await waitFor(() => expect(btn.textContent).toContain('1'))
  expect(likeMock).toHaveBeenLastCalledWith('p1', false)
})

test('내 글: 고치기 링크, 삭제는 한 번 더 눌러야 지우고 목록으로', async () => {
  getMock.mockResolvedValue(post({ mine: true }))
  deleteMock.mockResolvedValue(undefined)
  renderPage()
  expect((await screen.findByRole('link', { name: '고치기' })).getAttribute('href')).toBe('/board/p1/edit')
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  expect(deleteMock).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '정말 삭제' }))
  await waitFor(() => expect(where()).toBe('/board'))
  expect(deleteMock).toHaveBeenCalledWith('p1')
})

test('삭제 확인은 다른 곳을 누르면 풀린다', async () => {
  getMock.mockResolvedValue(post({ mine: true }))
  renderPage()
  const btn = await screen.findByRole('button', { name: '삭제' })
  fireEvent.click(btn)
  fireEvent.blur(screen.getByRole('button', { name: '정말 삭제' }))
  expect(screen.getByRole('button', { name: '삭제' })).toBeTruthy()
})

test('관리자: 남의 글도 지우고 공지로 고정·해제한다(고치기는 없다)', async () => {
  auth.isAdmin = true
  pinMock.mockResolvedValue(undefined)
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: '공지로 고정' }))
  await waitFor(() => expect(screen.getByRole('button', { name: '공지 해제' })).toBeTruthy())
  expect(pinMock).toHaveBeenLastCalledWith('p1', true)
  expect(screen.getByText('공지')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '공지 해제' }))
  await waitFor(() => expect(screen.getByRole('button', { name: '공지로 고정' })).toBeTruthy())
  expect(pinMock).toHaveBeenLastCalledWith('p1', false)
  expect(screen.getByRole('button', { name: '삭제' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: '고치기' })).toBeNull()
})

test('행동이 실패하면 오류 문구', async () => {
  likeMock.mockRejectedValue(new ApiError('not_found', 400))
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: '추천' }))
  expect((await screen.findByRole('alert')).textContent).toBe('없거나 지워진 글이에요')
})

test('없는 글이면 안내와 목록 링크', async () => {
  getMock.mockRejectedValue(new ApiError('not_found', 404))
  renderPage()
  expect((await screen.findByRole('alert')).textContent).toBe('없거나 지워진 글이에요')
  fireEvent.click(screen.getByRole('link', { name: '목록으로' }))
  expect(where()).toBe('/board')
})

test('고친 글은 수정됨', async () => {
  getMock.mockResolvedValue(post({ editedAt: '2026-11-30T06:00:00Z' }))
  renderPage()
  expect(await screen.findByText(/수정됨/)).toBeTruthy()
})

test('문단 제목이 있으면 목차가 뜨고, 목차 번호는 문단으로, 문단 번호는 목차로 간다', async () => {
  getMock.mockResolvedValue(post({ body: '머리말\n== 개요 ==\n드리프트란\n=== 조작 ===\n스페이스\n== 공략 ==\n끝' }))
  const scrolled: string[] = []
  const orig = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.textContent ?? '') }
  try {
    renderPage()
    const toc = await screen.findByRole('navigation', { name: '목차' })
    const items = Array.from(toc.querySelectorAll('li')).map((li) => li.textContent)
    expect(items).toEqual(['1. 개요', '1.1. 조작', '2. 공략'])
    expect(screen.getByRole('heading', { name: '1.1. 조작' }).tagName).toBe('H4')
    expect(screen.getByRole('heading', { name: '2. 공략' }).tagName).toBe('H3')
    // 머리말 → 목차 → 개요 순서
    const doc = document.querySelector('.board-doc')!
    expect(doc.firstElementChild?.textContent).toBe('머리말')
    expect(doc.children[1]).toBe(toc)

    fireEvent.click(within(toc).getByRole('link', { name: '2. 공략' }))
    expect(scrolled.pop()).toBe('2. 공략')
    fireEvent.click(within(screen.getByRole('heading', { name: '2. 공략' })).getByRole('link', { name: '2.' }))
    expect(scrolled.pop()).toContain('목차')
    expect(where()).toBe('/board/p1')
  } finally {
    Element.prototype.scrollIntoView = orig
  }
})

test('문단 제목이 없으면 목차가 없다', async () => {
  renderPage()
  await screen.findByRole('heading', { name: '드리프트 어떻게 해요?' })
  expect(screen.queryByRole('navigation', { name: '목차' })).toBeNull()
})

test('표: 첫 줄은 머리칸, 나머지는 칸. 늘린 칸·굵게·링크도 그린다', async () => {
  getMock.mockResolvedValue(post({
    body: [
      '지역 표',
      "|| 지역 || 여는 값 || '''조건''' ||",
      '|| 산 호수 || 5,000 G || 다리 수리 ||',
      '|| 섬 || 50,000 G || https://x.io/boat ||',
      '||||합계 || 2곳 ||',
      '끝',
    ].join('\n'),
  }))
  renderPage()
  const region = await screen.findByRole('region', { name: '표' })
  const table = within(region).getByRole('table')
  const heads = within(table).getAllByRole('columnheader').map((th) => th.textContent)
  expect(heads).toEqual(['지역', '여는 값', '조건'])
  expect(table.querySelector('th strong')?.textContent).toBe('조건')
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows.map((r) => within(r).getAllByRole('cell').map((td) => td.textContent))).toEqual([
    ['산 호수', '5,000 G', '다리 수리'],
    ['섬', '50,000 G', 'https://x.io/boat'],
    ['합계', '2곳'],
  ])
  expect(within(rows[2]).getAllByRole('cell')[0].getAttribute('colspan')).toBe('2')
  expect(within(table).getByRole('link', { name: 'https://x.io/boat' }).getAttribute('target')).toBe('_blank')
  const texts = [...document.querySelectorAll('.board-body')].map((p) => p.textContent)
  expect(texts).toEqual(['지역 표', '끝'])
})

test("굵게: '''글자'''는 strong, 태그처럼 보이는 글자는 그대로", async () => {
  getMock.mockResolvedValue(post({ body: "'''비 오는 날'''에만 <b>나와요</b>\n'''닫지 않음" }))
  renderPage()
  await screen.findByRole('heading', { name: '드리프트 어떻게 해요?' })
  const body = document.querySelector('.board-body')
  expect(body?.querySelector('strong')?.textContent).toBe('비 오는 날')
  expect(body?.querySelector('b')).toBeNull()
  expect(body?.textContent).toBe("비 오는 날에만 <b>나와요</b>\n'''닫지 않음")
})

test('한 줄짜리 표는 머리줄 없이 칸만', async () => {
  getMock.mockResolvedValue(post({ body: '|| 혼자 || 줄 ||' }))
  renderPage()
  const table = await screen.findByRole('table')
  expect(within(table).queryAllByRole('columnheader')).toEqual([])
  expect(within(table).getAllByRole('cell').map((td) => td.textContent)).toEqual(['혼자', '줄'])
})

test('표 칸: 12자 이하는 한 줄(is-short), 더 길면 줄을 바꾼다(is-long)', async () => {
  getMock.mockResolvedValue(post({ body: '|| 이름 || 조건 ||\n|| 명장의 낚싯대 || 수렁, 사계절, 20~5시, 비 ||' }))
  renderPage()
  const cells = within(await screen.findByRole('table')).getAllByRole('cell')
  expect(cells.map((td) => td.className)).toEqual(['is-short', 'is-long'])
})

test('사진: [[사진:n]] 줄 자리에 놓고, 본문에 없는 사진은 글 아래에, 없는 번호 줄은 글자 그대로', async () => {
  getMock.mockResolvedValue(post({
    body: '물고기 도감\n[[사진:2]]\n설명\n[[사진:9]]',
    images: [{ num: 1, path: 'u/a.jpg' }, { num: 2, path: 'u/b.png' }],
  }))
  signMock.mockResolvedValue({ 'u/a.jpg': 'https://s/a', 'u/b.png': 'https://s/b' })
  renderPage()
  const b = await screen.findByAltText('사진 2')
  expect(signMock).toHaveBeenCalledWith(['u/a.jpg', 'u/b.png'])
  const doc = document.querySelector('.board-doc')!
  expect(Array.from(doc.children).map((el) => el.className)).toEqual([
    'board-body', 'board-photo', 'board-body', 'board-photos-rest',
  ])
  expect(doc.children[2].textContent).toBe('설명\n[[사진:9]]')
  expect(b.getAttribute('src')).toBe('https://s/b')
  expect(b.getAttribute('loading')).toBe('lazy')
  const link = screen.getByRole('link', { name: '사진 2 원본 보기' })
  expect(link.getAttribute('href')).toBe('https://s/b')
  expect(link.getAttribute('target')).toBe('_blank')
  const rest = screen.getByLabelText('본문에 넣지 않은 사진')
  expect(within(rest).getByAltText('사진 1').getAttribute('src')).toBe('https://s/a')
})

test('사진: 작은 PNG는 정수배로 키워 픽셀 그대로, 큰 사진·JPEG는 그대로', async () => {
  getMock.mockResolvedValue(post({
    body: '[[사진:1]]\n[[사진:2]]\n[[사진:3]]',
    images: [{ num: 1, path: 'u/fish.png' }, { num: 2, path: 'u/shot.png' }, { num: 3, path: 'u/tiny.jpg' }],
  }))
  signMock.mockResolvedValue({ 'u/fish.png': 'https://s/1', 'u/shot.png': 'https://s/2', 'u/tiny.jpg': 'https://s/3' })
  renderPage()
  const load = (alt: string, w: number, h: number) => {
    const img = screen.getByAltText(alt) as HTMLImageElement
    Object.defineProperty(img, 'naturalWidth', { value: w })
    Object.defineProperty(img, 'naturalHeight', { value: h })
    fireEvent.load(img)
    return img
  }
  await screen.findByAltText('사진 1')
  const fish = load('사진 1', 32, 16)
  expect(fish.className).toBe('is-pixel')
  expect(fish.style.width).toBe('128px')
  const shot = load('사진 2', 1600, 900)
  expect(shot.className).toBe('')
  expect(shot.style.width).toBe('')
  expect(load('사진 3', 16, 16).style.width).toBe('')
})

test('사진: 서명에 실패하거나 열리지 않으면 안내 문구', async () => {
  getMock.mockResolvedValue(post({
    body: '[[사진:1]]\n[[사진:2]]',
    images: [{ num: 1, path: 'u/a.png' }, { num: 2, path: 'u/b.png' }],
  }))
  let resolve!: (v: Record<string, string | null>) => void
  signMock.mockReturnValue(new Promise((r) => { resolve = r }))
  renderPage()
  expect(await screen.findAllByText('사진 불러오는 중…')).toHaveLength(2)
  resolve({ 'u/a.png': null, 'u/b.png': 'https://s/b' })
  expect(await screen.findByText('사진을 불러오지 못했어요')).toBeTruthy()
  fireEvent.error(screen.getByAltText('사진 2'))
  expect(screen.getAllByText('사진을 불러오지 못했어요')).toHaveLength(2)
})

test('사진이 없는 글은 서명하지 않는다', async () => {
  renderPage()
  await screen.findByRole('heading', { name: '드리프트 어떻게 해요?' })
  expect(signMock).not.toHaveBeenCalled()
  expect(document.querySelector('.board-photos-rest')).toBeNull()
})
