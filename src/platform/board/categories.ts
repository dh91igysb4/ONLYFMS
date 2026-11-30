/**
 * 게시판 말머리(설계 2026-11-30 board §2). DB의 check 제약·`_board_categories()`와 같아야 한다(categories.test.ts).
 * 순서가 화면의 칩·select 순서다.
 */
export const BOARD_CATEGORIES = [
  { id: 'chat', name: '잡담' },
  { id: 'question', name: '질문' },
  { id: 'brag', name: '자랑' },
  { id: 'info', name: '정보' },
] as const

export type BoardCategory = (typeof BOARD_CATEGORIES)[number]['id']

const NAMES = new Map<string, string>(BOARD_CATEGORIES.map((c) => [c.id, c.name]))

export function isBoardCategory(v: unknown): v is BoardCategory {
  return typeof v === 'string' && NAMES.has(v)
}

export function categoryName(id: string): string {
  return NAMES.get(id) ?? id
}
