import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { expect, test } from 'vitest'
import { BOARD_DOCS } from './docs/index.ts'
import { BoardListPage } from './BoardListPage.tsx'

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname}</p>
}

const renderPage = () => render(
  <MemoryRouter initialEntries={['/board']}>
    <Routes>
      <Route path="/board" element={<BoardListPage />} />
      <Route path="/board/:id" element={<p>doc</p>} />
    </Routes>
    <Where />
  </MemoryRouter>,
)

test('문서 목록에 가이드북이 분류·최근 수정일과 함께 뜨고 글쓰기는 없다', () => {
  renderPage()
  const link = screen.getByRole('link', { name: /펨타듀 밸리 가이드북/ })
  expect(link.textContent).toContain('펨타듀 밸리')
  expect(link.textContent).toContain('최근 수정 2026. 12. 21.')
  expect(screen.getByRole('link', { name: /개인 농장 가이드북/ }).textContent).toContain('최근 수정 2026. 12. 21.')
  expect(screen.getAllByRole('listitem')).toHaveLength(BOARD_DOCS.length)
  expect(screen.queryByText('글쓰기')).toBeNull()
})

test('문서를 누르면 그 문서 주소로 간다', () => {
  renderPage()
  fireEvent.click(screen.getByRole('link', { name: /펨타듀 밸리 가이드북/ }))
  expect(screen.getByTestId('where').textContent).toBe('/board/fishing-guide')
})

test('문서 id는 영문 소문자·숫자·-이고 겹치지 않으며, 수정일은 YYYY-MM-DD', () => {
  const ids = BOARD_DOCS.map((d) => d.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const d of BOARD_DOCS) {
    expect(d.id).toMatch(/^[a-z0-9-]+$/)
    expect(d.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(d.body.trim().length).toBeGreaterThan(0)
  }
})
