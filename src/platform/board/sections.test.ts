import { expect, test } from 'vitest'
import { parseBoardBody } from './sections.ts'

const kinds = (body: string) => parseBoardBody(body).blocks.map((b) =>
  b.kind === 'heading' ? `h${b.heading.num} ${b.heading.title}` : b.kind === 'text' ? `t:${b.text}` : 'toc')

test('문단 제목이 없으면 본문 하나, 목차 없음', () => {
  expect(kinds('안녕\n\n반가워요')).toEqual(['t:안녕\n\n반가워요'])
  expect(parseBoardBody('안녕').headings).toEqual([])
})

test('첫 문단 제목 앞에 목차가 저절로 들어가고 제목 줄 앞뒤 빈 줄은 뺀다', () => {
  expect(kinds('머리말\n\n== 개요 ==\n내용\n\n== 공략 ==\n끝')).toEqual([
    't:머리말', 'toc', 'h1 개요', 't:내용', 'h2 공략', 't:끝',
  ])
})

test('번호는 쓴 제목끼리의 포함 관계로 매긴다', () => {
  const { headings } = parseBoardBody('== 가 ==\n=== 나 ===\n=== 다 ===\n==== 라 ====\n== 마 ==\n==== 바 ====\n= 사 =\n== 아 ==')
  expect(headings.map((h) => `${h.num}:${h.title}:${h.depth}`)).toEqual([
    '1:가:1', '1.1:나:2', '1.2:다:2', '1.2.1:라:3', '2:마:1', '2.1:바:2', '3:사:1', '3.1:아:2',
  ])
})

test('[목차]를 쓰면 그 자리에만 목차가 놓인다', () => {
  expect(kinds('[목차]\n== 가 ==\n본문')).toEqual(['toc', 'h1 가', 't:본문'])
  expect(kinds('== 가 ==\n[TOC]\n== 나 ==')).toEqual(['h1 가', 'toc', 'h2 나'])
})

test('문단 제목이 없으면 [목차]는 지워질 뿐 목차를 그리지 않는다', () => {
  expect(kinds('[목차]\n그냥 글')).toEqual(['t:그냥 글'])
})

test('제목 줄이 아닌 것은 글자 그대로', () => {
  for (const line of ['==가==', '== 가 ===', '======= 가 =======', 'a = b = c', '== ==', ' == 가 ==', '[목차] 보기']) {
    expect(kinds(line)).toEqual([`t:${line}`])
  }
})

test('CRLF 줄도 제목으로 읽는다', () => {
  expect(kinds('== 가 ==\r\n내용')).toEqual(['toc', 'h1 가', 't:내용'])
})
