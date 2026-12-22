import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, test, expect, vi } from 'vitest'
import { setAuth } from '../platform/auth/testUtils.tsx'

vi.mock('../lib/supabase.ts', async () => (await import('../platform/auth/testUtils.tsx')).supabaseMock())

import { App } from './App.tsx'

beforeEach(() => window.history.pushState({}, '', '/'))

test('renders app shell title', async () => {
  setAuth(null, false) // 로그아웃 상태 → 로그인 화면
  render(<App />)
  expect(await screen.findByText('playONLYFMS')).toBeInTheDocument()
})

test('approved user sees layout nav and placeholder home', async () => {
  setAuth({ id: 'u1', handle: 'kane', status: 'approved', is_admin: false })
  render(<App />)
  expect(await screen.findByRole('heading', { name: '홈' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: '내 프로필' })).toBeNull() // 탭 대신 오른쪽 위 메뉴
  fireEvent.click(screen.getByRole('button', { name: 'kane 계정 메뉴' }))
  expect(screen.getByRole('menuitem', { name: '내 프로필' })).toHaveAttribute('href', '/u/kane')
  expect(screen.queryByRole('link', { name: '관리자' })).toBeNull()
})

test('/games shows the game list', async () => {
  setAuth({ id: 'u1', handle: 'kane', status: 'approved', is_admin: false })
  window.history.pushState({}, '', '/games')
  render(<App />)
  expect(await screen.findByRole('heading', { name: '게임 목록' })).toBeInTheDocument()
})

test('the legacy yacht solo link requires login and preserves the requested path', async () => {
  setAuth(null, false)
  window.history.pushState({}, '', '/duel/solo/yacht')
  render(<App />)
  expect(await screen.findByRole('button', { name: '구글로 로그인' })).toBeInTheDocument()
  expect(new URLSearchParams(window.location.search).get('redirect')).toBe('/duel/solo/yacht')
})

test('the old duel solo link opens yacht free play', async () => {
  setAuth({ id: 'u1', handle: 'kane', status: 'approved', is_admin: false })
  window.history.pushState({}, '', '/duel/solo/yacht')
  render(<App />)
  expect(await screen.findByRole('button', { name: /굴리기/ })).toBeEnabled()
  expect(window.location.pathname).toBe('/play/yacht-solo/free')
})

test('the games tab starts yacht solo as a regular free game', async () => {
  setAuth({ id: 'u1', handle: 'kane', status: 'approved', is_admin: false })
  window.history.pushState({}, '', '/games')
  render(<App />)
  const solo = await screen.findByRole('link', { name: /요트 다이스/ })
  expect(solo).toHaveAttribute('href', '/play/yacht-solo/free')
  fireEvent.click(solo)
  expect(await screen.findByRole('heading', { name: /요트 다이스.*자유 플레이/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /굴리기/ })).toBeEnabled()
})

test('account brand_mode drives the header on every device', async () => {
  const { getBrandMode, setBrandMode } = await import('../platform/layout/brandMode.ts')
  setBrandMode('all')
  setAuth({ id: 'u1', handle: 'kane', status: 'approved', is_admin: false, brand_mode: 'hidden' })
  render(<App />)
  expect(await screen.findByRole('heading', { level: 1, name: 'fmgames' })).toBeInTheDocument()
  expect(getBrandMode()).toBe('hidden')
  setBrandMode('all')
})

test('/view/campus-3d opens without login', async () => {
  setAuth(null, false)
  window.history.pushState({}, '', '/view/campus-3d')
  render(<App />)
  expect(await screen.findByRole('heading', { name: '학교 캠퍼스 3D' })).toBeInTheDocument()
  // 방명록에 이름을 남겨야 들어간다
  expect(screen.queryByRole('button', { name: '둘러보기' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '들어가기' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('이름을 1~20자로 적어 주세요')
  fireEvent.change(screen.getByRole('textbox', { name: '이름' }), { target: { value: ' 홍길동 ' } })
  fireEvent.click(screen.getByRole('button', { name: '들어가기' }))
  expect(await screen.findByRole('button', { name: '둘러보기' })).toBeInTheDocument()
  const { mocks } = await import('../platform/auth/testUtils.tsx')
  expect(mocks.rpc).toHaveBeenCalledWith('log_public_visit', { p_game: 'campus-3d', p_name: '홍길동' })
  expect(screen.queryByRole('button', { name: '드론 겹치기' })).toBeNull()
  expect(screen.queryByText('playONLYFMS')).toBeNull() // 로그인 화면으로 보내지 않는다
})

test('/view of a game without publicView is not found', async () => {
  setAuth(null, false)
  window.history.pushState({}, '', '/view/who-are-ya')
  render(<App />)
  expect(await screen.findByText('찾을 수 없는 화면입니다.')).toBeInTheDocument()
})
