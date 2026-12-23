import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, test } from 'vitest'
import { SEASON_NAMES } from '../../games/fishing/clock.ts'
import { FISHING_AREAS, RARITY_NAMES, SPECIES } from '../../games/fishing/data.ts'
import { SEASON_DEX, SEASON_LIST } from '../../games/fishing/seasonDex.ts'
import { BoardBody, BoardDocPage } from './BoardDocPage.tsx'
import { getBoardDoc } from './docs/index.ts'
import { parseBoardBody } from './sections.ts'

const renderDoc = (id: string) => render(
  <MemoryRouter initialEntries={[`/board/${id}`]}>
    <Routes>
      <Route path="/board" element={<p>list</p>} />
      <Route path="/board/:id" element={<BoardDocPage />} />
    </Routes>
  </MemoryRouter>,
)

/** 스크롤한 요소의 글자를 모은다 */
function withScroll(run: (scrolled: string[]) => void) {
  const scrolled: string[] = []
  const orig = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.textContent ?? '') }
  try {
    run(scrolled)
  } finally {
    Element.prototype.scrollIntoView = orig
  }
}

test('가이드북: 제목·최근 수정·분류·목차가 뜨고 고치기·추천 같은 버튼은 없다', () => {
  renderDoc('fishing-guide')
  expect(screen.getByRole('heading', { level: 2, name: '펨타듀 밸리 가이드북' })).toBeTruthy()
  expect(screen.getByText('최근 수정 시각: 2026. 12. 23.')).toBeTruthy()
  expect(document.querySelector('.board-cat-name')?.textContent).toBe('펨타듀 밸리')
  const toc = screen.getByRole('navigation', { name: '목차' })
  const items = Array.from(toc.querySelectorAll('li')).map((li) => li.textContent)
  expect(items[0]).toBe('1. 개요')
  expect(items).toContain('16. 전체 어종')
  expect(items).toContainEqual(expect.stringMatching(/친구 전시관 방문$/))
  expect(items).toContainEqual(expect.stringMatching(/색이 다른 물고기$/))
  expect(document.querySelector('.board-doc')?.textContent).not.toMatch(/'''|\[\[#/)
  expect(screen.queryAllByRole('button')).toEqual([])
  expect(screen.getByRole('link', { name: '← 목록' }).getAttribute('href')).toBe('/board')
})

test.each(['fishing-guide', 'farm-guide'])('%s 문서 안 링크는 모두 있는 문단을 가리킨다', (id) => {
  const body = getBoardDoc(id)!.body
  const titles = new Set(parseBoardBody(body).headings.map((h) => h.title))
  const targets = [...body.matchAll(/\[\[#([^\]|]+)/g)].map((m) => m[1].trim())
  expect(targets.length).toBeGreaterThan(0)
  for (const t of targets) expect(titles).toContain(t)
})

test('가이드북의 계절별 목표와 지역별 어종 표가 게임 데이터와 일치한다', () => {
  const body = getBoardDoc('fishing-guide')!.body
  for (const season of SEASON_LIST) {
    expect(body).toContain(`|| ${SEASON_NAMES[season]} || ${SEASON_DEX[season].length}종 ||`)
  }
  const appendix = parseBoardBody(body.slice(body.indexOf('== 전체 어종 ==')))
  const tables = appendix.blocks.filter((block) => block.kind === 'table')
  expect(tables).toHaveLength(FISHING_AREAS.length)
  FISHING_AREAS.forEach((area, i) => {
    const fish = SPECIES.filter((s) => s.area === area.id)
    expect(appendix.headings[i + 1].title).toBe(`${area.name} (${fish.length}종)`)
    const rows = tables[i].table.rows.slice(1).map((row) => row.slice(0, 5).map((c) => c.text.replaceAll("'''", '')))
    const expected = fish.map((s) => [
      s.name, RARITY_NAMES[s.rarity], s.basePrice.toLocaleString('ko-KR'), `${s.minCm}~${s.maxCm}`, String(s.minRod),
    ])
    expect(rows, area.name).toHaveLength(fish.length)
    expect(rows, area.name).toEqual(expect.arrayContaining(expected))
  })
  expect(body).not.toMatch(/\d G\b/)
})

test('없는 문서면 안내와 목록 링크', () => {
  renderDoc('nope')
  expect(screen.getByRole('alert').textContent).toBe('없는 문서입니다')
  expect(screen.getByRole('link', { name: '목록으로' }).getAttribute('href')).toBe('/board')
})

test('문단 제목이 있으면 목차가 뜨고, 목차 번호는 문단으로, 문단 번호는 목차로 간다', () => {
  withScroll((scrolled) => {
    render(<BoardBody text={'머리말\n== 개요 ==\n드리프트란\n=== 조작 ===\n스페이스\n== 공략 ==\n끝'} />)
    const toc = screen.getByRole('navigation', { name: '목차' })
    const items = Array.from(toc.querySelectorAll('li')).map((li) => li.textContent)
    expect(items).toEqual(['1. 개요', '1.1. 조작', '2. 공략'])
    expect(screen.getByRole('heading', { name: '1.1. 조작' }).tagName).toBe('H4')
    expect(screen.getByRole('heading', { name: '2. 공략' }).tagName).toBe('H3')
    // 머리말 → 목차 → 개요 순서
    const doc = document.querySelector('.board-doc')!
    expect(doc.firstElementChild?.textContent).toBe('머리말')
    expect(doc.children[1]).toBe(toc)

    fireEvent.click(within(toc).getByRole('link', { name: '2. 공략' }))
    expect(scrolled.pop()).toBe('2. 공략')
    fireEvent.click(within(screen.getByRole('heading', { name: '2. 공략' })).getByRole('link', { name: '2.' }))
    expect(scrolled.pop()).toContain('목차')
  })
})

test('문단 제목이 없으면 목차가 없다', () => {
  render(<BoardBody text={'그냥 글'} />)
  expect(screen.queryByRole('navigation', { name: '목차' })).toBeNull()
})

test('문서 안 링크 [[#제목]]은 그 문단으로 가고, 없는 제목이면 글자만 남는다', () => {
  withScroll((scrolled) => {
    render(<BoardBody text={'== 장비 ==\n자세한 건 [[#지역|지역 표]] 참고, [[#없음]]도\n== 지역 ==\n끝'} />)
    const link = screen.getByRole('link', { name: '지역 표' })
    fireEvent.click(link)
    expect(scrolled.pop()).toBe('2. 지역')
    expect(screen.queryByRole('link', { name: '없음' })).toBeNull()
    expect(document.querySelector('.board-body')?.textContent).toBe('자세한 건 지역 표 참고, 없음도')
  })
})

test('표: 첫 줄은 머리칸, 나머지는 칸. 늘린 칸·굵게·링크도 그린다', () => {
  render(<BoardBody text={[
    '지역 표',
    "|| 지역 || 여는 값 || '''조건''' ||",
    '|| 산 호수 || 5,000 JWD || 다리 수리 ||',
    '|| 섬 || 50,000 JWD || https://x.io/boat ||',
    '||||합계 || 2곳 ||',
    '끝',
  ].join('\n')} />)
  const region = screen.getByRole('region', { name: '표' })
  const table = within(region).getByRole('table')
  const heads = within(table).getAllByRole('columnheader').map((th) => th.textContent)
  expect(heads).toEqual(['지역', '여는 값', '조건'])
  expect(table.querySelector('th strong')?.textContent).toBe('조건')
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows.map((r) => within(r).getAllByRole('cell').map((td) => td.textContent))).toEqual([
    ['산 호수', '5,000 JWD', '다리 수리'],
    ['섬', '50,000 JWD', 'https://x.io/boat'],
    ['합계', '2곳'],
  ])
  expect(within(rows[2]).getAllByRole('cell')[0].getAttribute('colspan')).toBe('2')
  expect(within(table).getByRole('link', { name: 'https://x.io/boat' }).getAttribute('target')).toBe('_blank')
  const texts = [...document.querySelectorAll('.board-body')].map((p) => p.textContent)
  expect(texts).toEqual(['지역 표', '끝'])
})

test("굵게: '''글자'''는 strong, 태그처럼 보이는 글자는 그대로", () => {
  render(<BoardBody text={"'''비 오는 날'''에만 <b>나옵니다</b>\n'''닫지 않음"} />)
  const body = document.querySelector('.board-body')
  expect(body?.querySelector('strong')?.textContent).toBe('비 오는 날')
  expect(body?.querySelector('b')).toBeNull()
  expect(body?.textContent).toBe("비 오는 날에만 <b>나옵니다</b>\n'''닫지 않음")
})

test('한 줄 여러 칸 표는 머리줄 없이 칸만, 한 줄 한 칸 표는 안내 상자', () => {
  render(<BoardBody text={"|| 혼자 || 줄 ||\n\n|| '''팁''' 비가 오면 우선순위를 바꾸자 ||"} />)
  const table = screen.getByRole('table')
  expect(within(table).queryAllByRole('columnheader')).toEqual([])
  expect(within(table).getAllByRole('cell').map((td) => td.textContent)).toEqual(['혼자', '줄'])
  const box = document.querySelector('.board-box')
  expect(box?.textContent).toBe('팁 비가 오면 우선순위를 바꾸자')
  expect(box?.querySelector('strong')?.textContent).toBe('팁')
})

test('표 칸: 12자 이하는 한 줄(is-short), 더 길면 줄을 바꾼다(is-long)', () => {
  render(<BoardBody text={'|| 이름 || 조건 ||\n|| 명장의 낚싯대 || 수렁, 사계절, 20~5시, 비 ||'} />)
  const cells = within(screen.getByRole('table')).getAllByRole('cell')
  expect(cells.map((td) => td.className)).toEqual(['is-short', 'is-long'])
})
