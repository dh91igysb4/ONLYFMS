import { Fragment, useEffect, useId, useMemo, useState, type MouseEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.tsx'
import { boardErrorOf, deletePost, getPost, likePost, pinPost, type BoardPost } from './api.ts'
import { categoryName } from './categories.ts'
import { boardFullTime, splitBold, splitLinks } from './format.ts'
import { parseBoardBody, type BoardTable } from './sections.ts'
import './board.css'

/** 글자 조각: `'''굵게'''`는 굵은 글씨, http(s) 주소만 새 창 링크, 나머지는 글자 그대로 */
function Inline({ text }: { text: string }) {
  return (
    <>
      {splitBold(text).map((seg, i) => {
        const parts = splitLinks(seg.text).map((part, j) =>
          part.href
            ? <a key={j} href={part.href} target="_blank" rel="noopener noreferrer nofollow">{part.text}</a>
            : <span key={j}>{part.text}</span>,
        )
        return seg.bold ? <strong key={i}>{parts}</strong> : <Fragment key={i}>{parts}</Fragment>
      })}
    </>
  )
}

/** 글 한 덩어리: 줄바꿈 유지 */
function BodyText({ text }: { text: string }) {
  return <p className="board-body"><Inline text={text} /></p>
}

const spanOf = (span: number) => (span > 1 ? span : undefined)
/** 짧은 칸(12자 이하: `40,000 G`, `명장의 낚싯대`)은 한 줄로, 긴 칸은 너무 좁아지지 않게 줄을 바꾼다 */
const cellClass = (text: string) => (text.length <= 12 ? 'is-short' : 'is-long')

/** 표: 두 줄 이상이면 첫 줄이 머리줄. 좁은 화면에서는 표만 옆으로 밀어 본다 */
function BodyTable({ table }: { table: BoardTable }) {
  const [first, ...rest] = table.rows
  const bodyRows = table.head ? rest : table.rows
  return (
    <div className="board-table-wrap" role="region" aria-label="표" tabIndex={0}>
      <table className="board-table">
        {table.head && (
          <thead>
            <tr>
              {first.map((c, j) => <th key={j} scope="col" colSpan={spanOf(c.span)}><Inline text={c.text} /></th>)}
            </tr>
          </thead>
        )}
        <tbody>
          {bodyRows.map((row, i) => (
            <tr key={i}>
              {row.map((c, j) => (
                <td key={j} className={cellClass(c.text)} colSpan={spanOf(c.span)}><Inline text={c.text} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** 같은 쪽 안의 자리로 스크롤한다(주소는 바꾸지 않는다) */
function jumpTo(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

/** 본문: 나무위키식 문단 제목(`== 제목 ==`)·목차·표(`|| 칸 ||`). 목차 번호를 누르면 그 문단으로, 문단 번호를 누르면 목차로 간다 */
export function BoardBody({ text }: { text: string }) {
  const { blocks, headings } = useMemo(() => parseBoardBody(text), [text])
  const base = useId()
  const secId = (num: string) => `${base}s-${num}`
  const tocId = `${base}toc`
  let tocSeen = false
  return (
    <div className="board-doc">
      {blocks.map((b, i) => {
        if (b.kind === 'text') return <BodyText key={i} text={b.text} />
        if (b.kind === 'table') return <BodyTable key={i} table={b.table} />
        if (b.kind === 'toc') {
          const first = !tocSeen
          tocSeen = true
          return (
            <nav key={i} id={first ? tocId : undefined} className="board-toc" aria-label="목차">
              <p className="board-toc-title">목차</p>
              <ol className="board-toc-list">
                {headings.map((h) => (
                  <li key={h.num} style={{ paddingLeft: `${(h.depth - 1) * 16}px` }}>
                    <a href={`#${secId(h.num)}`} onClick={(e) => jumpTo(e, secId(h.num))}>
                      <span className="board-sec-num">{h.num}.</span> {h.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )
        }
        const h = b.heading
        const Tag = h.depth === 1 ? 'h3' : h.depth === 2 ? 'h4' : 'h5'
        return (
          <Tag key={i} id={secId(h.num)} className={`board-sec board-sec-${Math.min(h.depth, 3)}`}>
            <a className="board-sec-num" href={`#${tocId}`} title="목차로" onClick={(e) => jumpTo(e, tocId)}>{h.num}.</a>
            {' '}{h.title}
          </Tag>
        )
      })}
    </div>
  )
}

/** /board/:id — 글 보기. 본인은 고치기·삭제, 관리자는 공지 고정·삭제 */
export function BoardPostPage() {
  const { id = '' } = useParams()
  const { profile } = useAuth()
  const isAdmin = !!profile?.is_admin
  const navigate = useNavigate()
  const [post, setPost] = useState<BoardPost | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    let alive = true
    setPost(null)
    setLoadError(null)
    getPost(id)
      .then((p) => { if (alive) setPost(p) })
      .catch((e) => { if (alive) setLoadError(boardErrorOf(e)) })
    return () => { alive = false }
  }, [id])

  async function act(fn: () => Promise<void>) {
    setBusy(true)
    setActionError(null)
    try {
      await fn()
    } catch (e) {
      setActionError(boardErrorOf(e))
    } finally {
      setBusy(false)
    }
  }

  const toggleLike = (p: BoardPost) => act(async () => {
    const likes = await likePost(p.id, !p.liked)
    setPost((cur) => cur && { ...cur, likes, liked: !p.liked })
  })

  const togglePin = (p: BoardPost) => act(async () => {
    await pinPost(p.id, !p.pinned)
    setPost((cur) => cur && { ...cur, pinned: !p.pinned })
  })

  function remove(p: BoardPost) {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setConfirmDelete(false)
    void act(async () => {
      await deletePost(p.id)
      navigate('/board', { replace: true })
    })
  }

  if (loadError) {
    return (
      <div className="stack">
        <p className="form-error" role="alert">{loadError}</p>
        <div><Link className="btn btn-ghost btn-link" to="/board">목록으로</Link></div>
      </div>
    )
  }
  if (!post) return <p className="muted">불러오는 중…</p>

  return (
    <div className="stack">
      <div><Link className="btn-text" to="/board">← 목록</Link></div>
      <article className="fm-panel board-post">
        <header className="board-post-head">
          <div className="board-post-labels">
            {post.pinned && <span className="board-label is-pinned">공지</span>}
            <span className="board-label">{categoryName(post.category)}</span>
          </div>
          <h2 className="board-post-title">{post.title}</h2>
          <p className="board-post-meta">
            <span>{post.handle ?? '알 수 없음'}</span>
            <span> · {boardFullTime(post.createdAt)}</span>
            {post.editedAt && <span title={boardFullTime(post.editedAt)}> · 수정됨</span>}
          </p>
        </header>
        <BoardBody text={post.body} />
        <div className="board-post-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm board-like"
            aria-label="추천"
            aria-pressed={post.liked}
            disabled={busy}
            onClick={() => void toggleLike(post)}
          >
            ▲ {post.likes}
          </button>
          <div className="card-actions">
            {post.mine && <Link className="btn btn-ghost btn-sm btn-link" to={`/board/${post.id}/edit`}>고치기</Link>}
            {isAdmin && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void togglePin(post)}>
                {post.pinned ? '공지 해제' : '공지로 고정'}
              </button>
            )}
            {(post.mine || isAdmin) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => remove(post)}
                onBlur={() => setConfirmDelete(false)}
              >
                {confirmDelete ? '정말 삭제' : '삭제'}
              </button>
            )}
          </div>
        </div>
        {actionError && <p className="form-error" role="alert">{actionError}</p>}
      </article>
    </div>
  )
}
