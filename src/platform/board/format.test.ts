import { expect, test } from 'vitest'
import { boardFullTime, boardListTime, splitBold, splitLinks } from './format.ts'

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

test("굵게: 한 줄 안의 '''글자'''만 굵게, 짝이 없으면 글자 그대로", () => {
  expect(splitBold("팁 '''비 오는 날'''에만 '''이무기'''")).toEqual([
    { text: '팁 ', bold: false },
    { text: '비 오는 날', bold: true },
    { text: '에만 ', bold: false },
    { text: '이무기', bold: true },
  ])
  expect(splitBold("'''닫지 않음")).toEqual([{ text: "'''닫지 않음", bold: false }])
  expect(splitBold("'''줄\n바꿈'''")).toEqual([{ text: "'''줄\n바꿈'''", bold: false }])
  expect(splitBold("''''''")).toEqual([{ text: "''''''", bold: false }])
  expect(splitBold('')).toEqual([])
})

test('굵게 안의 주소는 따옴표 앞에서 끊긴다', () => {
  const [part] = splitBold("'''https://x.io/a'''")
  expect(part).toEqual({ text: 'https://x.io/a', bold: true })
  expect(splitLinks(part.text)).toEqual([{ text: 'https://x.io/a', href: 'https://x.io/a' }])
})
