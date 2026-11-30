import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider.tsx'
import {
  BOARD_PHOTO_MAX, BODY_MAX, boardErrorMessage, boardErrorOf, createPost, discardBoardPhotos, getPost,
  signedBoardPhotoUrls, TITLE_MAX, updatePost, uploadBoardPhoto, type BoardImage,
} from './api.ts'
import { BOARD_CATEGORIES, isBoardCategory, type BoardCategory } from './categories.ts'
import { pixelScale, prepareBoardPhoto } from './photo.ts'
import { insertLineAfter, photoLine, removePhotoLines } from './sections.ts'
import './board.css'

/**
 * 글쓰기 사진. url은 미리보기(새로 올린 것은 내 기기의 blob 주소, 있던 것은 서명 주소, undefined는 불러오는 중, null은 실패).
 * fresh는 이번에 새로 올린 것(저장하지 않고 나가면 지운다).
 */
type EditorPhoto = BoardImage & { url: string | null | undefined; fresh: boolean }

/** 비어 있는 가장 작은 사진 번호 */
function freeNum(photos: EditorPhoto[]): number {
  const used = new Set(photos.map((p) => p.num))
  let n = 1
  while (used.has(n)) n++
  return n
}

function Thumb({ photo }: { photo: EditorPhoto }) {
  const [pixel, setPixel] = useState(false)
  if (!photo.url) {
    return <span className="board-thumb is-empty">{photo.url === null ? '없음' : '…'}</span>
  }
  return (
    <img
      className={`board-thumb${pixel ? ' is-pixel' : ''}`}
      src={photo.url}
      alt={`사진 ${photo.num} 미리보기`}
      onLoad={(e) => setPixel(pixelScale(photo.path, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight) > 1)}
    />
  )
}

/** /board/new(글쓰기)와 /board/:id/edit(고치기). 고치기는 내 글만 */
export function BoardEditorPage() {
  const { id } = useParams()
  const editing = id !== undefined
  const { profile } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const initial = params.get('c')
  const [category, setCategory] = useState<BoardCategory>(isBoardCategory(initial) ? initial : 'chat')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [photos, setPhotos] = useState<EditorPhoto[]>([])
  // 고치기: 글을 불러오기 전엔 false, 못 고치는 글이면 오류 문구
  const [ready, setReady] = useState(!editing)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const fid = useId()
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // 저장하지 않고 나가면 지울 새 사진 경로, 풀어 줄 blob 주소
  const freshPaths = useRef(new Set<string>())
  const blobUrls = useRef(new Set<string>())
  const saved = useRef(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    const fresh = freshPaths.current
    const blobs = blobUrls.current
    return () => {
      mounted.current = false
      if (!saved.current && fresh.size > 0) void discardBoardPhotos([...fresh])
      fresh.clear()
      for (const u of blobs) URL.revokeObjectURL(u)
      blobs.clear()
    }
  }, [])

  useEffect(() => {
    if (id === undefined) return
    let alive = true
    setReady(false)
    setLoadError(null)
    getPost(id)
      .then((p) => {
        if (!alive) return
        if (!p.mine) {
          setLoadError('내가 쓴 글만 고칠 수 있어요')
          return
        }
        setCategory(isBoardCategory(p.category) ? p.category : 'chat')
        setTitle(p.title)
        setBody(p.body)
        setPhotos(p.images.map((i) => ({ ...i, url: undefined, fresh: false })))
        setReady(true)
        if (p.images.length > 0) {
          void signedBoardPhotoUrls(p.images.map((i) => i.path)).then((urls) => {
            if (!alive) return
            setPhotos((cur) => cur.map((x) => (x.fresh ? x : { ...x, url: urls[x.path] ?? null })))
          })
        }
      })
      .catch((e) => { if (alive) setLoadError(boardErrorOf(e)) })
    return () => { alive = false }
  }, [id])

  /** 커서가 있는 줄 다음에 줄(여러 줄이면 `\n`으로 이어서)을 넣고, 넣은 글의 [from, to)를 골라 둔다 */
  function insertAtCaret(line: string, from: number, to: number) {
    const el = bodyRef.current
    const r = insertLineAfter(body, el ? el.selectionEnd : body.length, line)
    if (r.body.length > BODY_MAX) return
    setBody(r.body)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(r.start + from, r.start + to)
    })
  }

  /** `== 제목 ==` 줄을 넣고 "제목"을 골라 둔다 */
  const insertHeading = () => insertAtCaret('== 제목 ==', 3, 5)
  /** 머리줄과 한 줄짜리 2칸 표를 넣고 첫 머리칸을 골라 둔다 */
  const insertTable = () => insertAtCaret('|| 항목 || 내용 ||\n|| 칸 || 칸 ||', 3, 5)

  /** 이미 올린 사진의 줄을 다시 넣는다(커서는 그 줄 끝) */
  function insertPhoto(p: EditorPhoto) {
    const line = photoLine(p.num)
    insertAtCaret(line, line.length, line.length)
  }

  /** 고른 사진을 차례로 줄여 올리고, 커서 줄 다음부터 한 줄씩 `[[사진:n]]`을 넣는다 */
  async function addPhotos(files: File[]) {
    const uid = profile?.id
    if (!uid || files.length === 0) return
    const room = BOARD_PHOTO_MAX - photos.length
    if (room <= 0) {
      setPhotoError(boardErrorMessage('too_many_images'))
      return
    }
    const list = files.slice(0, room)
    let error = files.length > room ? boardErrorMessage('too_many_images') : null
    // 올리는 동안 본문은 읽기 전용이라 여기서 본문을 이어 쓴다
    let text = body
    let at = bodyRef.current ? bodyRef.current.selectionEnd : text.length
    let current = photos
    setPhotoError(null)
    setUploading({ done: 0, total: list.length })
    for (const [i, file] of list.entries()) {
      try {
        const prepared = await prepareBoardPhoto(file)
        const path = await uploadBoardPhoto(uid, prepared)
        if (!mounted.current) {
          void discardBoardPhotos([path])
          return
        }
        freshPaths.current.add(path)
        const url = URL.createObjectURL(prepared.blob)
        blobUrls.current.add(url)
        const num = freeNum(current)
        current = [...current, { num, path, url, fresh: true }]
        setPhotos(current)
        const line = photoLine(num)
        const r = insertLineAfter(text, at, line)
        if (r.body.length <= BODY_MAX) {
          text = r.body
          at = r.start + line.length
          setBody(text)
        }
      } catch (e) {
        error = boardErrorOf(e)
        break
      }
      setUploading({ done: i + 1, total: list.length })
    }
    if (!mounted.current) return
    setUploading(null)
    setPhotoError(error)
  }

  /** 사진을 글에서 빼고 본문의 그 사진 줄도 지운다. 이번에 올린 사진 파일은 바로, 있던 사진은 저장할 때 지운다 */
  function removePhoto(p: EditorPhoto) {
    setPhotos((cur) => cur.filter((x) => x.path !== p.path))
    setBody((b) => removePhotoLines(b, p.num))
    if (p.fresh) {
      freshPaths.current.delete(p.path)
      void discardBoardPhotos([p.path])
    }
    if (p.url && blobUrls.current.delete(p.url)) URL.revokeObjectURL(p.url)
  }

  const canSave = ready && !saving && uploading === null && title.trim().length > 0 && body.trim().length > 0

  async function submit() {
    setSaving(true)
    setSaveError(null)
    const images = photos.map(({ num, path }) => ({ num, path }))
    try {
      if (id !== undefined) {
        await updatePost(id, category, title, body, images)
        saved.current = true
        navigate(`/board/${id}`, { replace: true })
      } else {
        const newId = await createPost(category, title, body, images)
        saved.current = true
        navigate(`/board/${newId}`, { replace: true })
      }
    } catch (e) {
      setSaveError(boardErrorOf(e))
      setSaving(false)
    }
  }

  const back = id !== undefined ? `/board/${id}` : '/board'

  if (loadError) {
    return (
      <div className="stack">
        <p className="form-error" role="alert">{loadError}</p>
        <div><Link className="btn btn-ghost btn-link" to="/board">목록으로</Link></div>
      </div>
    )
  }
  if (!ready) return <p className="muted">불러오는 중…</p>

  return (
    <div className="stack">
      <h2 className="page-title">{editing ? '글 고치기' : '글쓰기'}</h2>
      <form className="fm-panel fm-form board-form" onSubmit={(e) => { e.preventDefault(); if (canSave) void submit() }}>
        <div className="fm-form-row">
          <label htmlFor={`${fid}-c`}>말머리</label>
          <select id={`${fid}-c`} className="input" value={category} onChange={(e) => { if (isBoardCategory(e.target.value)) setCategory(e.target.value) }}>
            {BOARD_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="fm-form-row">
          <label htmlFor={`${fid}-t`}>제목</label>
          <input id={`${fid}-t`} className="input" value={title} maxLength={TITLE_MAX} placeholder="제목" onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="board-form-body">
          <label htmlFor={`${fid}-b`} className="sr-only">본문</label>
          <textarea
            id={`${fid}-b`}
            ref={bodyRef}
            aria-describedby={`${fid}-h`}
            className="input"
            rows={12}
            value={body}
            maxLength={BODY_MAX}
            readOnly={uploading !== null}
            placeholder="내용을 적어 주세요"
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="board-form-hint">
            <div className="board-form-tools">
              <button type="button" className="btn btn-ghost btn-sm" disabled={uploading !== null} onClick={insertHeading}>문단 제목 넣기</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={uploading !== null} onClick={insertTable}>표 넣기</button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={uploading !== null || photos.length >= BOARD_PHOTO_MAX}
                onClick={() => fileRef.current?.click()}
              >
                사진 넣기
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                aria-label="사진 고르기"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? [])
                  e.target.value = ''
                  void addPhotos(files)
                }}
              />
            </div>
            <p className="muted" id={`${fid}-h`}>
              한 줄에 <code>== 제목 ==</code>처럼 쓰면 문단 제목이 되고 글 위에 목차가 생겨요.
              {' '}<code>=== 작은 제목 ===</code>은 그 아래 문단, <code>[목차]</code> 줄은 목차 자리예요.
              {' '}<code>|| 칸 || 칸 ||</code> 줄을 이어 쓰면 표가 되고 첫 줄은 머리줄이에요.
              {' '}<code>{"'''굵게'''"}</code>는 굵은 글씨예요.
              {' '}<code>[[사진:1]]</code> 줄에는 그 번호 사진이 오고, 본문에 넣지 않은 사진은 글 아래에 모여요.
            </p>
          </div>
          {uploading && (
            <p className="muted board-upload-status" role="status">사진 올리는 중… {uploading.done}/{uploading.total}</p>
          )}
          {photoError && <p className="form-error" role="alert">{photoError}</p>}
          {photos.length > 0 && (
            <div className="board-photo-tray">
              <p className="muted board-photo-count">사진 {photos.length}/{BOARD_PHOTO_MAX}</p>
              <ul aria-label="올린 사진">
                {photos.map((p) => (
                  <li key={p.path} className="board-photo-item">
                    <Thumb photo={p} />
                    <span className="board-photo-num">사진 {p.num}</span>
                    <span className="board-photo-btns">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`사진 ${p.num} 본문에 넣기`}
                        disabled={uploading !== null}
                        onClick={() => insertPhoto(p)}
                      >
                        넣기
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`사진 ${p.num} 빼기`}
                        disabled={uploading !== null}
                        onClick={() => removePhoto(p)}
                      >
                        빼기
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {saveError && <p className="form-error" role="alert">{saveError}</p>}
        <div className="board-form-actions">
          <span className="muted">{body.trim().length.toLocaleString('ko-KR')}/{BODY_MAX.toLocaleString('ko-KR')}</span>
          <div className="card-actions">
            <Link className="btn btn-ghost btn-sm btn-link" to={back}>취소</Link>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!canSave}>
              {saving ? '저장 중…' : editing ? '저장' : '올리기'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
