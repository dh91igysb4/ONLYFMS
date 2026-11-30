import { Fragment, useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BOARD_PAGE, boardErrorOf, listPosts, markBoardSeen, type BoardListItem, type BoardSort } from './api.ts'
import { BOARD_CATEGORIES, categoryName, isBoardCategory } from './categories.ts'
import { boardListTime } from './format.ts'
import './board.css'

const SORTS: [BoardSort, string][] = [['new', '최신'], ['likes', '추천순']]

/** 지난번에 목록을 본 뒤 남이 쓴 글. 처음 온 사람(prev = null)은 표시하지 않는다 */
const isNew = (p: BoardListItem, prev: string | null | undefined) =>
  !p.mine && !!prev && Date.parse(p.createdAt) > Date.parse(prev)

/** /board — 말머리·정렬은 주소(?c=·?s=)에 두어 글을 보고 돌아와도 그대로다 */
export function BoardListPage() {
  const [params, setParams] = useSearchParams()
  const c = params.get('c')
  const category = isBoardCategory(c) ? c : null
  const sort: BoardSort = params.get('s') === 'likes' ? 'likes' : 'new'
  const [items, setItems] = useState<BoardListItem[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [prevSeen, setPrevSeen] = useState<string | null | undefined>(undefined)
  const sortId = useId()
  const seq = useRef(0)
  const seenOnce = useRef(false)

  // 목록을 열면 본 것으로 적는다(탭의 새 글 점이 꺼진다). 지난 시각으로 이번 목록의 "새" 표시를 정한다
  useEffect(() => {
    if (seenOnce.current) return
    seenOnce.current = true
    markBoardSeen().then(setPrevSeen).catch(() => setPrevSeen(null))
  }, [])

  const load = useCallback(async () => {
    const mine = ++seq.current
    setError(null)
    try {
      const rows = await listPosts({ category, sort })
      if (mine !== seq.current) return
      setItems(rows)
      setHasMore(rows.length >= BOARD_PAGE)
    } catch (e) {
      if (mine === seq.current) setError(boardErrorOf(e))
    }
  }, [category, sort])

  useEffect(() => {
    setItems(null)
    void load()
    return () => { seq.current++ }
  }, [load])

  async function more() {
    if (!items) return
    const mine = seq.current
    setLoadingMore(true)
    setError(null)
    try {
      const rows = await listPosts({ category, sort, offset: items.length })
      if (mine !== seq.current) return
      // 그사이 새 글이 들어오면 쪽이 밀려 같은 글이 다시 올 수 있다
      setItems((cur) => {
        const have = new Set((cur ?? []).map((p) => p.id))
        return [...(cur ?? []), ...rows.filter((p) => !have.has(p.id))]
      })
      setHasMore(rows.length >= BOARD_PAGE)
    } catch (e) {
      if (mine === seq.current) setError(boardErrorOf(e))
    } finally {
      setLoadingMore(false)
    }
  }

  function setQuery(next: { c?: string | null; s?: BoardSort }) {
    const q = new URLSearchParams(params)
    const nc = next.c === undefined ? category : next.c
    const ns = next.s ?? sort
    if (nc) q.set('c', nc)
    else q.delete('c')
    if (ns === 'likes') q.set('s', 'likes')
    else q.delete('s')
    setParams(q, { replace: true })
  }

  const tabs: [string | null, string][] = [[null, '전체'], ...BOARD_CATEGORIES.map((x): [string, string] => [x.id, x.name])]
  const now = Date.now()

  return (
    <div className="stack">
      <h2 className="page-title sr-only">게시판</h2>

      <div className="fm-tabs" role="tablist" aria-label="말머리">
        {tabs.map(([id, label]) => (
          <button key={id ?? 'all'} type="button" role="tab" aria-selected={category === id} onClick={() => setQuery({ c: id })}>
            {label}
          </button>
        ))}
      </div>

      <div className="board-tools">
        <span className="fm-seg" role="radiogroup" aria-label="정렬">
          {SORTS.map(([v, label]) => (
            <Fragment key={v}>
              <input type="radio" id={`${sortId}-${v}`} name="board-sort" checked={sort === v} onChange={() => setQuery({ s: v })} />
              <label htmlFor={`${sortId}-${v}`}>{label}</label>
            </Fragment>
          ))}
        </span>
        <Link className="btn btn-primary btn-sm btn-link" to={category ? `/board/new?c=${category}` : '/board/new'}>글쓰기</Link>
      </div>

      {error && (
        <div className="stack">
          <p className="form-error" role="alert">{error}</p>
          {items === null && <div><button type="button" className="btn btn-ghost" onClick={() => void load()}>다시 시도</button></div>}
        </div>
      )}

      {items === null ? (
        !error && <p className="muted">불러오는 중…</p>
      ) : items.length === 0 ? (
        <section className="fm-panel">
          <p className="fm-empty board-empty">
            {category ? `${categoryName(category)} 글이 아직 없어요` : '아직 글이 없어요'}
          </p>
        </section>
      ) : (
        <section className="fm-panel">
          <ul className="board-list" aria-label="글 목록">
            {items.map((p) => (
              <li key={p.id}>
                <Link className={`fm-row board-row${p.pinned ? ' is-pinned' : ''}`} to={`/board/${p.id}`}>
                  <span className={`board-label${p.pinned ? ' is-pinned' : ''}`}>{p.pinned ? '공지' : categoryName(p.category)}</span>
                  <span className="fm-row-main">
                    <span className="board-row-title">
                      <span className="board-title-text">{p.title}</span>
                      {isNew(p, prevSeen) && <span className="board-new" aria-label="새 글">새</span>}
                    </span>
                    <span className="fm-row-sub">
                      {p.handle ?? '알 수 없음'} · {boardListTime(p.createdAt, now)}{p.editedAt ? ' · 수정됨' : ''}
                    </span>
                  </span>
                  <span className={`board-likes${p.liked ? ' is-on' : ''}`} aria-label={`추천 ${p.likes}`}>▲ {p.likes}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items !== null && hasMore && (
        <div className="board-more">
          <button type="button" className="btn btn-ghost" disabled={loadingMore} onClick={() => void more()}>
            {loadingMore ? '불러오는 중…' : '더 보기'}
          </button>
        </div>
      )}
    </div>
  )
}
