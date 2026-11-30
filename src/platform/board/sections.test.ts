import { expect, test } from 'vitest'
import { insertLineAfter, parseBoardBody, photoLine, removePhotoLines } from './sections.ts'

const kinds = (body: string) => parseBoardBody(body).blocks.map((b) => {
  if (b.kind === 'heading') return `h${b.heading.num} ${b.heading.title}`
  if (b.kind === 'text') return `t:${b.text}`
  if (b.kind === 'table') return `table${b.table.head ? '+head' : ''}:${b.table.rows.map((r) => r.map((c) => (c.span > 1 ? `${c.text}*${c.span}` : c.text)).join('|')).join('/')}`
  return 'toc'
})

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

test('|| 칸 || 칸 || 줄이 이어지면 표 하나, 두 줄 이상이면 첫 줄이 머리줄', () => {
  expect(kinds('지역\n|| 이름 || 여는 값 ||\n|| 산 호수 || 5,000 G ||\n|| 동굴 ||  15,000 G  ||\n끝')).toEqual([
    't:지역', 'table+head:이름|여는 값/산 호수|5,000 G/동굴|15,000 G', 't:끝',
  ])
  expect(kinds('|| 한 줄뿐 || 표 ||')).toEqual(['table:한 줄뿐|표'])
})

test('표 앞뒤 빈 줄은 빼고, 빈 줄을 사이에 두면 다른 표', () => {
  expect(kinds('위\n\n|| a || b ||\n|| c || d ||\n\n|| e ||\n\n아래')).toEqual([
    't:위', 'table+head:a|b/c|d', 'table:e', 't:아래',
  ])
})

test('빈 칸과 옆으로 늘린 칸(나무위키 ||||)', () => {
  expect(kinds('|| 이름 || 값 || 비고 ||\n|| 대나무 || || 기본 ||\n||||합계 || 3 ||\n||||||전체 ||')).toEqual([
    'table+head:이름|값|비고/대나무||기본/합계*2|3/전체*3',
  ])
})

test('표 줄이 아닌 것은 글자 그대로', () => {
  for (const line of ['||', '||||', '| a | b |', ' || a ||', '|| a', 'a || b ||', '|| a || b']) {
    expect(kinds(line)).toEqual([`t:${line}`])
  }
})

test('표는 문단 제목·목차와 함께 쓴다(CRLF 줄도)', () => {
  expect(kinds('== 장비 ==\r\n|| 이름 || 가격 ||\r\n|| 코르크 찌 || 1,000 G ||\r\n== 다음 ==')).toEqual([
    'toc', 'h1 장비', 'table+head:이름|가격/코르크 찌|1,000 G', 'h2 다음',
  ])
})

const withPhotos = (body: string, nums: number[]) => parseBoardBody(body, new Set(nums)).blocks.map((b) =>
  b.kind === 'image' ? `img${b.num}` : b.kind === 'text' ? `t:${b.text}` : b.kind)

test('사진 줄은 표 줄 사이에 오면 표를 끊는다', () => {
  expect(withPhotos('|| a || b ||\n[[사진:1]]\n|| c || d ||', [1])).toEqual(['table', 'img1', 'table'])
})

test('[[사진:N]] 줄은 글에 그 번호 사진이 있을 때만 사진 자리가 된다', () => {
  expect(withPhotos('앞\n[[사진:1]]\n뒤\n  [[사진 : 2]]  \n[[사진:3]]', [1, 2])).toEqual([
    't:앞', 'img1', 't:뒤', 'img2', 't:[[사진:3]]',
  ])
  // 번호 목록을 주지 않으면 모두 글자 그대로
  expect(kinds('[[사진:1]]')).toEqual(['t:[[사진:1]]'])
})

test('같은 사진을 두 번 놓을 수 있고, 문단 제목·목차와 섞인다', () => {
  expect(withPhotos('[[사진:1]]\n== 가 ==\n[[사진:1]]\r\n끝', [1])).toEqual(['img1', 'toc', 'heading', 'img1', 't:끝'])
})

test('사진 줄이 아닌 것은 글자 그대로', () => {
  for (const line of ['[[사진:0]]', '[[사진:1000]]', '[[사진:01]]', '[[사진:1]] 설명', '[사진:1]', '[[파일:1]]', '[[사진:a]]']) {
    expect(withPhotos(line, [0, 1, 1000])).toEqual([`t:${line}`])
  }
})

test('removePhotoLines는 그 번호 줄만 줄바꿈과 함께 뺀다', () => {
  expect(removePhotoLines('앞\n[[사진:2]]\n뒤\n [[사진:2]] \n[[사진:12]]', 2)).toBe('앞\n뒤\n[[사진:12]]')
  expect(removePhotoLines('[[사진:1]]\r\n끝', 1)).toBe('끝')
  const same = '사진 없음'
  expect(removePhotoLines(same, 1)).toBe(same)
  expect(photoLine(7)).toBe('[[사진:7]]')
})

test('insertLineAfter는 위치가 있는 줄 다음에 한 줄을 넣고 그 줄의 시작을 돌려준다', () => {
  expect(insertLineAfter('첫 줄\n둘째 줄', 1, '[[사진:1]]')).toEqual({ body: '첫 줄\n[[사진:1]]\n둘째 줄', start: 4 })
  expect(insertLineAfter('끝', 1, 'x')).toEqual({ body: '끝\nx\n', start: 2 })
  expect(insertLineAfter('', 0, 'x')).toEqual({ body: 'x\n', start: 0 })
  expect(insertLineAfter('가\n', 2, 'x')).toEqual({ body: '가\nx\n', start: 2 })
})
