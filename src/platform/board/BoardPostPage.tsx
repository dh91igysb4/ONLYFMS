import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.tsx'
import { boardErrorOf, deletePost, getPost, likePost, pinPost, type BoardPost } from './api.ts'
import { categoryName } from './categories.ts'
import { boardFullTime, splitLinks } from './format.ts'
import './board.css'

/** 본문: 글자는 그대로(줄바꿈 유지), http(s) 주소만 새 창 링크 */
export function BoardBody({ text }: { text: string }) {
  return (
    <p className="board-body">
      {splitLinks(text).map((part, i) =>
        part.href
          ? <a key={i} href={part.href} target="_blank" rel="noopener noreferrer nofollow">{part.text}</a>
          : <span key={i}>{part.text}</span>,
      )}
    </p>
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
