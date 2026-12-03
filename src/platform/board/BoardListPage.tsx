import { Link } from 'react-router-dom'
import { BOARD_DOCS } from './docs/index.ts'
import { docDate } from './format.ts'
import './board.css'

/** /board — 문서 목록. 글쓰기는 없고 저장소의 문서(`docs/`)만 보여 준다 */
export function BoardListPage() {
  return (
    <div className="stack">
      <h2 className="page-title sr-only">게시판</h2>
      <section className="fm-panel">
        <ul className="board-list" aria-label="문서 목록">
          {BOARD_DOCS.map((d) => (
            <li key={d.id}>
              <Link className="fm-row board-row" to={`/board/${d.id}`}>
                <span className="board-label">{d.category}</span>
                <span className="fm-row-main">
                  <span className="board-row-title"><span className="board-title-text">{d.title}</span></span>
                  <span className="fm-row-sub">최근 수정 {docDate(d.updated)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
