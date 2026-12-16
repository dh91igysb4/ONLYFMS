import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { DEFAULTS, loadSettings, saveSettings } from '../../games/aim-range/sens.ts'
import { loadKeyMap, setKeyMap } from '../../games/duel-racer/keymap.ts'
import { loadGhostChoice, loadSound } from '../../games/duel-racer/prefs.ts'
import { loadRotView } from '../../games/fishing/viewPrefs.ts'
import GameSettings from './GameSettings.tsx'

afterEach(() => {
  vi.restoreAllMocks()
  setKeyMap(null, false)
  localStorage.clear()
})
test('공유 감도를 불러오고 다른 설정을 유지한다', () => {
  saveSettings({...DEFAULTS, dpi: 1600, sens: 6})
  render(<GameSettings />)
  const dpi = screen.getByLabelText('DPI') as HTMLInputElement
  expect(dpi.value).toBe('1600')
  fireEvent.change(dpi, {target:{value:'50'}})
  expect(loadSettings().dpi).toBe(1600)
  fireEvent.change(dpi, {target:{value:'1200'}})
  expect(loadSettings()).toEqual({...DEFAULTS, dpi:1200, sens:6})
})
test('게임에서 사용하는 레이싱 키, 음량, 고스트와 지도 시점을 저장한다', () => {
  render(<GameSettings />)
  fireEvent.click(screen.getByText('레이싱'))
  fireEvent.click(screen.getByRole('button', {name:/가속 키보드 1칸:/}))
  fireEvent.keyDown(window, {code:'KeyJ'})
  expect(loadKeyMap().kb.up[0]).toBe('KeyJ')
  fireEvent.change(screen.getByLabelText('엔진 소리'), {target:{value:'34'}})
  expect(loadSound().engine).toBe(.34)
  fireEvent.change(screen.getByLabelText('고스트'), {target:{value:'mine'}})
  expect(loadGhostChoice()).toBe('mine')
  fireEvent.click(screen.getByText('펨타듀 밸리'))
  fireEvent.change(screen.getByLabelText('지도 회전 각도'), {target:{value:'3'}})
  expect(loadRotView()).toBe(3)
})
test('저장이 막힌 브라우저에서는 저장 완료로 표시하지 않는다', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {throw new Error('blocked')})
  render(<GameSettings />)
  fireEvent.click(screen.getByLabelText('효과음'))
  expect(screen.getByText(/저장되지 않았습니다/)).toBeTruthy()
})

test('goalkeeper의 키보드 모드와 보조 키를 저장한다', async () => {
  const {preferences} = await import('../../games/goalkeeper/controls.ts')
  render(<GameSettings />)
  fireEvent.click(screen.getByText('goalkeeper'))
  fireEvent.change(screen.getByLabelText('조작 방식'), {target:{value:'keys'}})
  expect(screen.getByText(/I 낮게 · O 높게/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('선방 방식'), {target:{value:'manual'}})
  expect(preferences().assisted).toBe(false)
  fireEvent.click(screen.getByRole('button', {name:/미들/}))
  fireEvent.keyDown(window, {code:'KeyI'})
  expect(screen.getByRole('alert')).toBeTruthy()
  fireEvent.keyDown(window, {code:'KeyJ'})
  expect(preferences().codes[3]).toBe('KeyJ')
  expect(preferences().keyboard).toBe(true)
  fireEvent.change(screen.getByLabelText('선방 방식'), {target:{value:'assisted'}})
  expect(preferences().assisted).toBe(true)
  expect(preferences().codes[3]).toBe('KeyJ')
})
