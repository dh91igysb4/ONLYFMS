import { expect, test, vi } from 'vitest'
import { graphicsQuality, loadGraphicsQuality, saveGraphicsQuality } from './graphics.ts'

test('비교용 주소를 우선하고 알 수 없는 설정은 기기 기본값으로 돌린다', () => {
  expect(graphicsQuality('?quality=desktop', true, 'low')).toBe('high')
  expect(graphicsQuality('?quality=mobile', false, 'high')).toBe('low')
  expect(graphicsQuality('', true, 'unknown')).toBe('low')
  expect(graphicsQuality('', false, 'unknown')).toBe('high')
})

test('저장소를 쓸 수 없어도 밸리의 그래픽 설정을 바꿀 수 있다', () => {
  const blocked = () => { throw new Error('Storage disabled') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  try {
    expect(loadGraphicsQuality()).toBe('low')
    expect(() => saveGraphicsQuality('high')).not.toThrow()
  } finally {
    vi.unstubAllGlobals()
  }
})
