import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const rpcMock = vi.fn()
const refreshMock = vi.fn()
const applyMock = vi.fn()
let profile: Record<string, unknown> | null = null

vi.mock('../../lib/supabase.ts', () => ({ supabase: {}, supabaseUrl: 'x', supabaseKey: 'k' }))
vi.mock('../../lib/api.ts', async (orig) => ({
  ...(await orig<typeof import('../../lib/api.ts')>()),
  rpc: (...a: unknown[]) => rpcMock(...a),
}))
vi.mock('../auth/AuthProvider.tsx', () => ({
  useAuth: () => ({ profile, refresh: refreshMock }),
}))
vi.mock('../../app/appearance.ts', () => ({
  applyAppearance: (...a: unknown[]) => applyMock(...a),
  effectiveMode: (p: string, a: string) => (p.startsWith('fm') || a !== 'light' ? 'dark' : 'light'),
}))

import { ApiError } from '../../lib/api.ts'
import { AppearanceSettings } from './AppearanceSettings.tsx'
import { getBrandMode, setBrandMode } from '../layout/brandMode.ts'

beforeEach(() => {
  rpcMock.mockReset()
  refreshMock.mockReset()
  applyMock.mockReset()
  refreshMock.mockResolvedValue(undefined)
  profile = { handle: 'kane', palette: 'navy', appearance: 'light' }
  setBrandMode('all')
})

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement

test('renders_current_choice', () => {
  render(<AppearanceSettings />)
  expect(radio('미드나잇 네이비').checked).toBe(true)
  expect(radio('라이트').checked).toBe(true)
})

test('defaults_when_missing (기본 팔레트 FM24)', () => {
  profile = { handle: 'kane' }
  render(<AppearanceSettings />)
  expect(radio('FM24').checked).toBe(true)
  expect(radio('다크').checked).toBe(true)
})

test('pick_applies_and_saves', async () => {
  rpcMock.mockResolvedValue(null)
  render(<AppearanceSettings />)
  fireEvent.click(radio('인디고'))
  expect(applyMock).toHaveBeenCalledWith('indigo', 'light')
  expect(rpcMock).toHaveBeenCalledWith('set_appearance', { p_palette: 'indigo', p_appearance: 'light' })
  await waitFor(() => expect(refreshMock).toHaveBeenCalled())
})

test('disabled_while_saving', () => {
  rpcMock.mockReturnValue(new Promise(() => {}))
  render(<AppearanceSettings />)
  fireEvent.click(radio('인디고'))
  const radios = (screen.getAllByRole('radio') as HTMLInputElement[]).filter((r) => r.name !== 'brand')
  expect(radios.length).toBe(16)
  expect(radios.every((r) => r.disabled)).toBe(true)
})

test('failure_reverts_and_alerts', async () => {
  rpcMock.mockRejectedValue(new ApiError('appearance_invalid', 400))
  render(<AppearanceSettings />)
  fireEvent.click(radio('인디고'))
  expect((await screen.findByRole('alert')).textContent).toBe('화면 설정 값이 올바르지 않습니다')
  expect(applyMock).toHaveBeenLastCalledWith('navy', 'light')
  expect(radio('미드나잇 네이비').checked).toBe(true)
  expect(refreshMock).not.toHaveBeenCalled()
})

test('error_shows_above_choices', async () => {
  rpcMock.mockRejectedValue(new ApiError('appearance_invalid', 400))
  const { container } = render(<AppearanceSettings />)
  fireEvent.click(radio('인디고'))
  const alert = await screen.findByRole('alert')
  const firstFieldset = container.querySelector('fieldset')!
  // 오류 문구가 첫 선택지 묶음보다 앞에 있어야 누른 자리에서 보인다
  expect(alert.compareDocumentPosition(firstFieldset) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('logo_switch_applies_and_saves_to_account', async () => {
  rpcMock.mockResolvedValue(null)
  render(<AppearanceSettings />)
  expect(radio('기본').checked).toBe(true)
  fireEvent.click(radio('숨김'))
  expect(radio('숨김').checked).toBe(true)
  expect(getBrandMode()).toBe('hidden')
  expect(rpcMock).toHaveBeenCalledWith('set_brand_mode', { p_mode: 'hidden' })
  await waitFor(() => expect(refreshMock).toHaveBeenCalled())
})

test('logo_switch_failure_reverts', async () => {
  rpcMock.mockRejectedValue(new ApiError('appearance_invalid', 400))
  render(<AppearanceSettings />)
  fireEvent.click(radio('조재원'))
  expect((await screen.findByRole('alert')).textContent).toBe('화면 설정 값이 올바르지 않습니다')
  expect(radio('기본').checked).toBe(true)
  expect(getBrandMode()).toBe('all')
})

test('skins_listed_separately_with_notes', () => {
  render(<AppearanceSettings />)
  const group = screen.getByRole('group', { name: 'FM 스킨' })
  for (const name of ['FM23', 'FM24', 'FM27']) expect(group.contains(radio(name))).toBe(true)
  expect(screen.getByRole('group', { name: '팔레트' }).contains(radio('FM24'))).toBe(false)
  expect(radio('FM24')).toHaveAccessibleDescription('숯빛 판 · 호박색 제목 · 보라 버튼')
})

test('picking_skin_saves_and_locks_mode_to_dark', async () => {
  rpcMock.mockResolvedValue(null)
  render(<AppearanceSettings />)
  fireEvent.click(radio('FM27'))
  // 저장된 모드(light)는 그대로 보내고, 화면은 다크로 잠근다
  expect(applyMock).toHaveBeenCalledWith('fm27', 'light')
  expect(rpcMock).toHaveBeenCalledWith('set_appearance', { p_palette: 'fm27', p_appearance: 'light' })
  await waitFor(() => expect(refreshMock).toHaveBeenCalled())
  expect(radio('다크').checked).toBe(true)
  expect(radio('라이트').disabled).toBe(true)
  expect(screen.getByText('FM 스킨은 다크 모드만 있습니다. 팔레트로 바꾸면 고른 모드로 돌아갑니다.')).toBeTruthy()
})

test('back_to_palette_unlocks_mode', async () => {
  rpcMock.mockResolvedValue(null)
  profile = { handle: 'kane', palette: 'fm23', appearance: 'light' }
  render(<AppearanceSettings />)
  expect(radio('FM23').checked).toBe(true)
  expect(radio('다크').checked).toBe(true)
  fireEvent.click(radio('인디고'))
  await waitFor(() => expect(refreshMock).toHaveBeenCalled())
  expect(radio('라이트').checked).toBe(true)
  expect(radio('라이트').disabled).toBe(false)
})
