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

test('goalkeeper는 통합 다이빙이 기본이며 조작 방식과 이동 키에 맞는 안내를 보여준다', () => {
  render(<GameSettings />)
  fireEvent.click(screen.getByText('goalkeeper'))
  const scheme = screen.getByLabelText('선방 방식') as HTMLSelectElement
  expect(scheme.value).toBe('auto')
  expect(scheme.selectedOptions[0].textContent).toBe('통합 다이빙')
  expect(screen.getByText(/가까운 공은 잡고 먼 공은 쳐냅니다/)).toBeTruthy()
  expect(screen.queryByText(/짧게|길게|우클릭/)).toBeNull()
  expect(Array.from(scheme.options, o => o.value)).toEqual(['auto', 'height', 'manual'])
  expect(screen.getByText(/WASD 이동.*Space 또는 좌클릭 다이빙.*높이와 거리 자동 조절/)).toBeTruthy()
  expect(screen.getByText(/Ctrl 수비 자세 전환.*Shift 질주.*E 슬라이딩 태클.*R 공 보기/)).toBeTruthy()
  expect(screen.queryByText(/F 준비 자세/)).toBeNull()
  expect(screen.queryByText('선방 보조 키')).toBeNull()
  fireEvent.change(screen.getByLabelText('이동 키'), {target:{value:'방향키'}})
  fireEvent.change(screen.getByLabelText('조작 방식'), {target:{value:'keys'}})
  expect(screen.getByText(/방향키 이동.*Space 또는 I 다이빙/)).toBeTruthy()
  expect(screen.getByText(/공 자동 추적.*V 시점 변경/)).toBeTruthy()
  expect(screen.queryByText(/R 공 보기/)).toBeNull()
})

test('goalkeeper는 선방 방식을 바꿔도 세부 조작의 보조 키와 키보드 설정을 유지한다', async () => {
  const {preferences} = await import('../../games/goalkeeper/controls.ts')
  render(<GameSettings />)
  fireEvent.click(screen.getByText('goalkeeper'))
  const choose = (value: string) => fireEvent.change(screen.getByLabelText('선방 방식'), {target:{value}})
  fireEvent.change(screen.getByLabelText('조작 방식'), {target:{value:'keys'}})
  choose('manual')
  expect(preferences().scheme).toBe('manual')
  expect(screen.getByText(/F 준비 자세/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', {name:/미들/}))
  fireEvent.keyDown(window, {code:'KeyI'})
  expect(screen.getByRole('alert')).toBeTruthy()
  fireEvent.keyDown(window, {code:'KeyJ'})
  expect(preferences().codes[3]).toBe('KeyJ')
  choose('height')
  expect(preferences().scheme).toBe('height')
  expect(screen.getByText(/I 낮게 · O 높게/)).toBeTruthy()
  expect(screen.getByText(/F 준비 자세/)).toBeTruthy()
  expect(screen.queryByText('선방 보조 키')).toBeNull()
  choose('auto')
  expect(preferences().scheme).toBe('auto')
  expect(preferences().keyboard).toBe(true)
  expect(preferences().codes[3]).toBe('KeyJ')
  fireEvent.click(screen.getByText('펨타듀 밸리'))
  fireEvent.click(screen.getByText('goalkeeper'))
  choose('manual')
  expect(screen.getByRole('button', {name:/미들.*J/})).toBeTruthy()
  fireEvent.click(screen.getByRole('button', {name:'goalkeeper 설정 초기화'}))
  expect(preferences().scheme).toBe('auto')
  expect(screen.getByText(/R 공 보기/)).toBeTruthy()
})

test('이전에 저장한 세부 조작 키는 통합 다이빙으로 전환해도 보관한다', async () => {
  const {preferences} = await import('../../games/goalkeeper/controls.ts')
  const codes = ['KeyQ', 'KeyE', 'KeyR', 'Digit4']
  localStorage.setItem('onlyfms.lastline.1', JSON.stringify({
    assisted: false, keyboard: false, mode: 'WASD', codes, eyes: false, audio: false,
  }))
  render(<GameSettings />)
  fireEvent.click(screen.getByText('goalkeeper'))
  expect(screen.getByRole('button', {name:/로우.*Q/})).toBeTruthy()
  fireEvent.change(screen.getByLabelText('선방 방식'), {target:{value:'auto'}})
  expect(preferences()).toMatchObject({scheme:'auto', codes, eyes:false, audio:false})
  expect(screen.queryByText('선방 보조 키')).toBeNull()
})

test('기존 거리 선택 설정을 통합 다이빙으로 이관하고 다른 설정은 보존한다', async () => {
  const {preferences} = await import('../../games/goalkeeper/controls.ts')
  const stored = {scheme:'distance', keyboard:true, mode:'방향키', codes:['KeyJ','KeyK','KeyL','Digit4'], eyes:false, audio:false}
  localStorage.setItem('onlyfms.lastline.1', JSON.stringify(stored))
  render(<GameSettings />)
  fireEvent.click(screen.getByText('goalkeeper'))
  expect(preferences()).toEqual({...stored, scheme:'auto'})
  expect(screen.getByText(/방향키 이동.*Space 또는 I 다이빙/)).toBeTruthy()
  fireEvent.click(screen.getByLabelText('경기 소리'))
  expect(JSON.parse(localStorage.getItem('onlyfms.lastline.1')!)).toEqual({...stored, scheme:'auto', audio:true})
})
