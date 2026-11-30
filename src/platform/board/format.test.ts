import { expect, test } from 'vitest'
import { boardFullTime, boardListTime, splitLinks } from './format.ts'

// 2026-11-30 15:00 KST
const NOW = Date.parse('2026-11-30T06:00:00Z')

test('목록 시각: 오늘(KST)은 시:분, 올해는 월/일, 그 전은 연/월/일', () => {
  expect(boardListTime('2026-11-30T00:05:00Z', NOW)).toBe('09:05')
  // UTC로는 11/29지만 KST로는 11/30 오전 1시
  expect(boardListTime('2026-11-29T16:00:00Z', NOW)).toBe('01:00')
  // KST 11/29 23:59
  expect(boardListTime('2026-11-29T14:59:00Z', NOW)).toBe('11/29')
  expect(boardListTime('2025-12-31T03:00:00Z', NOW)).toBe('25/12/31')
})

test('글 보기 시각', () => {
  expect(boardFullTime('2026-11-30T05:07:00Z')).toBe('2026. 11. 30. 14:07')
})

test('본문 주소는 링크로, 나머지는 글자 그대로', () => {
  expect(splitLinks('그냥 글')).toEqual([{ text: '그냥 글' }])
  expect(splitLinks('보세요 https://youtu.be/abc?t=1 재밌음')).toEqual([
    { text: '보세요 ' },
    { text: 'https://youtu.be/abc?t=1', href: 'https://youtu.be/abc?t=1' },
    { text: ' 재밌음' },
  ])
})

test('끝에 붙은 문장부호는 주소에서 뺀다', () => {
  expect(splitLinks('여기(http://a.com/x).')).toEqual([
    { text: '여기(' },
    { text: 'http://a.com/x', href: 'http://a.com/x' },
    { text: ').' },
  ])
})

test('주소 안에서 짝이 맞는 괄호는 남긴다', () => {
  expect(splitLinks('https://en.wikipedia.org/wiki/Foo_(bar) 참고')).toEqual([
    { text: 'https://en.wikipedia.org/wiki/Foo_(bar)', href: 'https://en.wikipedia.org/wiki/Foo_(bar)' },
    { text: ' 참고' },
  ])
})

test('줄바꿈과 여러 주소', () => {
  expect(splitLinks('a\nhttps://x.io\nhttps://y.io')).toEqual([
    { text: 'a\n' },
    { text: 'https://x.io', href: 'https://x.io' },
    { text: '\n' },
    { text: 'https://y.io', href: 'https://y.io' },
  ])
})

test('http(s)가 아닌 주소와 빈 주소는 링크가 아니다', () => {
  expect(splitLinks('javascript:alert(1)')).toEqual([{ text: 'javascript:alert(1)' }])
  expect(splitLinks('https://...')).toEqual([{ text: 'https://...' }])
  expect(splitLinks('<a href="https://x.io">')).toEqual([
    { text: '<a href="' },
    { text: 'https://x.io', href: 'https://x.io' },
    { text: '">' },
  ])
})
