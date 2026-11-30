import { Fragment, useEffect, useId, useMemo, useState, type MouseEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.tsx'
import {
  boardErrorOf, deletePost, getPost, likePost, pinPost, signedBoardPhotoUrls, type BoardImage, type BoardPost,
} from './api.ts'
import { categoryName } from './categories.ts'
import { boardFullTime, splitBold, splitLinks } from './format.ts'
import { pixelScale } from './photo.ts'
import { parseBoardBody, type BoardTable } from './sections.ts'
import './board.css'

/** 화면에 그릴 사진: url이 undefined면 불러오는 중, null이면 실패 */
export type BoardPhotoView = BoardImage & { url: string | null | undefined }

const NO_PHOTOS: BoardPhotoView[] = []

/** 사진 한 장. 누르면 원본을 새 창으로. 작은 PNG(픽셀 그림)는 정수배로 키워 또렷하게 그린다 */
export function BoardPhoto({ photo }: { photo: BoardPhotoView }) {
  const [width, setWidth] = useState<number | null>(null)
  const [broken, setBroken] = useState(false)
  if (photo.url === null || broken) return <p className="board-photo-note muted">사진을 불러오지 못했어요</p>
  if (photo.url === undefined) return <p className="board-photo-note muted">사진 불러오는 중…</p>
  return (
    <figure className="board-photo">
      <a href={photo.url} target="_blank" rel="noopener noreferrer" aria-label={`사진 ${photo.num} 원본 보기`}>
        <img
          src={photo.url}
          alt={`사진 ${photo.num}`}
          loading="lazy"
          decoding="async"
          className={width ? 'is-pixel' : undefined}
          style={width ? { width } : undefined}
          onLoad={(e) => {
            const img = e.currentTarget
            const k = pixelScale(photo.path, img.naturalWidth, img.naturalHeight)
            setWidth(k > 1 ? img.naturalWidth * k : null)
          }}
          onError={() => setBroken(true)}
        />
      </a>
    </figure>
  )
}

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

/**
 * 본문: 나무위키식 문단 제목(`== 제목 ==`)·목차·표(`|| 칸 ||`)·사진 줄(`[[사진:1]]`).
 * 목차 번호를 누르면 그 문단으로, 문단 번호를 누르면 목차로 간다. 본문에 놓지 않은 사진은 글 아래에 모은다.
 */
export function BoardBody({ text, photos = NO_PHOTOS }: { text: string; photos?: BoardPhotoView[] }) {
  const byNum = useMemo(() => new Map(photos.map((p) => [p.num, p])), [photos])
  const { blocks, headings } = useMemo(() => parseBoardBody(text, new Set(byNum.keys())), [text, byNum])
  const rest = useMemo(() => {
    const used = new Set(blocks.flatMap((b) => (b.kind === 'image' ? [b.num] : [])))
    return photos.filter((p) => !used.has(p.num))
  }, [blocks, photos])
  const base = useId()
  const secId = (num: string) => `${base}s-${num}`
  const tocId = `${base}toc`
  let tocSeen = false
  return (
    <div className="board-doc">
      {blocks.map((b, i) => {
        if (b.kind === 'text') return <BodyText key={i} text={b.text} />
        if (b.kind === 'table') return <BodyTable key={i} table={b.table} />
        if (b.kind === 'image') {
          const p = byNum.get(b.num)
          return p ? <BoardPhoto key={i} photo={p} /> : null
        }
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
      {rest.length > 0 && (
        <div className="board-photos-rest" aria-label="본문에 넣지 않은 사진">
          {rest.map((p) => <BoardPhoto key={p.path} photo={p} />)}
        </div>
      )}
    </div>
  )
}

/** 글의 사진에 서명 주소를 붙인다(한 번에 서명). 불러오는 동안은 url이 undefined */
function usePhotoViews(images: BoardImage[] | undefined): BoardPhotoView[] {
  const [urls, setUrls] = useState<Record<string, string | null>>({})
  useEffect(() => {
    if (!images || images.length === 0) return
    let alive = true
    void signedBoardPhotoUrls(images.map((i) => i.path)).then((u) => { if (alive) setUrls(u) })
    return () => { alive = false }
  }, [images])
  return useMemo(() => (images ?? []).map((i) => ({ ...i, url: urls[i.path] })), [images, urls])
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
  const photos = usePhotoViews(post?.images)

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
        <BoardBody text={post.body} photos={photos} />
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
