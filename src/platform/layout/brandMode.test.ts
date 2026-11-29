import { beforeEach, expect, test } from 'vitest'
import { getBrandMode, messagesForMode, setBrandMode } from './brandMode.ts'

beforeEach(() => window.localStorage.clear())

test('저장된 값이 없거나 이상하면 전체', () => {
  expect(getBrandMode()).toBe('all')
  window.localStorage.setItem('onlyfms.brandMode', 'weird')
  expect(getBrandMode()).toBe('all')
})

test('고른 값은 기기에 남는다', () => {
  setBrandMode('jaewon')
  expect(getBrandMode()).toBe('jaewon')
})

test('모드별 문구', () => {
  const list = ['playONLYFMS', '재원이 전역까지 D-10']
  expect(messagesForMode('all', list, 'playONLYFMS')).toEqual(list)
  expect(messagesForMode('jaewon', list, 'playONLYFMS')).toEqual(['재원이 전역까지 D-10'])
  expect(messagesForMode('jaewon', ['playONLYFMS'], 'playONLYFMS')).toEqual(['playONLYFMS'])
})
