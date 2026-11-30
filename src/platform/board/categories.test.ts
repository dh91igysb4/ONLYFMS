import { expect, test } from 'vitest'
import { BOARD_CATEGORIES, categoryName, isBoardCategory } from './categories.ts'

const sqlFiles = import.meta.glob('../../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

/** 이름순 마지막 마이그레이션에서 re가 잡은 작은따옴표 목록 */
function lastList(re: RegExp): string[] | null {
  let found: string[] | null = null
  for (const name of Object.keys(sqlFiles).sort()) {
    const m = sqlFiles[name].match(re)
    if (m) found = [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1])
  }
  return found
}

const ids = BOARD_CATEGORIES.map((c) => c.id)

test('DB check 제약의 말머리가 categories.ts와 같다', () => {
  expect(lastList(/board_posts_category check \(category in \(([^)]*)\)\)/)).toEqual(ids)
})

test('DB _board_categories()의 말머리가 categories.ts와 같다', () => {
  expect(lastList(/function public\._board_categories\(\)[\s\S]*?array\[([^\]]*)\]/)).toEqual(ids)
})

test('말머리 이름과 검사', () => {
  expect(categoryName('question')).toBe('질문')
  expect(categoryName('nope')).toBe('nope')
  expect(isBoardCategory('brag')).toBe(true)
  expect(isBoardCategory('notice')).toBe(false)
  expect(isBoardCategory(null)).toBe(false)
  expect(new Set(ids).size).toBe(ids.length)
})
