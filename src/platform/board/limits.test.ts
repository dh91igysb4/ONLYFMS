import { expect, test } from 'vitest'
import { BODY_MAX, TITLE_MAX } from './api.ts'

const sqlFiles = import.meta.glob('../../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

/** 이름순 마지막 마이그레이션에서 re가 잡은 숫자 */
function lastNumber(re: RegExp): number | null {
  let found: number | null = null
  for (const name of Object.keys(sqlFiles).sort()) {
    const m = sqlFiles[name].match(re)
    if (m) found = Number(m[1])
  }
  return found
}

/** 이름순 마지막 _board_check 정의 */
function lastCheckFunction(): string {
  let found = ''
  for (const name of Object.keys(sqlFiles).sort()) {
    const m = sqlFiles[name].match(/function public\._board_check\([\s\S]*?\n\$\$;/)
    if (m) found = m[0]
  }
  return found
}

test('DB 본문 길이 제약이 BODY_MAX와 같다', () => {
  expect(lastNumber(/board_posts_body_len check \(body is null or char_length\(body\) between 1 and (\d+)\)/)).toBe(BODY_MAX)
})

test('DB 제목 길이 제약이 TITLE_MAX와 같다', () => {
  expect(lastNumber(/board_posts_title_len check \(title is null or char_length\(title\) between 1 and (\d+)\)/)).toBe(TITLE_MAX)
})

test('DB _board_check의 제목·본문 상한이 화면 상수와 같다', () => {
  const fn = lastCheckFunction()
  expect(fn.match(/char_length\(p_title\) > (\d+)/)?.[1]).toBe(String(TITLE_MAX))
  expect(fn.match(/char_length\(p_body\) > (\d+)/)?.[1]).toBe(String(BODY_MAX))
})
