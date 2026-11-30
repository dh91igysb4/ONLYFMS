import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BODY_MAX, boardErrorOf, createPost, getPost, TITLE_MAX, updatePost } from './api.ts'
import { BOARD_CATEGORIES, isBoardCategory, type BoardCategory } from './categories.ts'
import './board.css'

/** /board/new(글쓰기)와 /board/:id/edit(고치기). 고치기는 내 글만 */
export function BoardEditorPage() {
  const { id } = useParams()
  const editing = id !== undefined
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const initial = params.get('c')
  const [category, setCategory] = useState<BoardCategory>(isBoardCategory(initial) ? initial : 'chat')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  // 고치기: 글을 불러오기 전엔 false, 못 고치는 글이면 오류 문구
  const [ready, setReady] = useState(!editing)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const fid = useId()
  const bodyRef = useRef<HTMLTextAreaElement>(null)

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
        setReady(true)
      })
      .catch((e) => { if (alive) setLoadError(boardErrorOf(e)) })
    return () => { alive = false }
  }, [id])

  /** 커서가 있는 줄 다음에 줄들(`lines`, 끝 줄바꿈 포함)을 넣고, 넣은 글의 `from`부터 `len`자를 골라 둔다 */
  function insertLines(lines: string, from: number, len: number) {
    const el = bodyRef.current
    const at = el ? el.selectionEnd : body.length
    const lineEnd = body.indexOf('\n', at)
    const cut = lineEnd === -1 ? body.length : lineEnd
    const before = body.slice(0, cut)
    const lead = before.length === 0 || before.endsWith('\n') ? '' : '\n'
    const next = before + lead + lines + body.slice(cut).replace(/^\n/, '')
    if (next.length > BODY_MAX) return
    setBody(next)
    const start = before.length + lead.length + from
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start, start + len)
    })
  }

  /** `== 제목 ==` 줄을 넣고 "제목"을 골라 둔다 */
  const insertHeading = () => insertLines('== 제목 ==\n', 3, 2)
  /** 머리줄과 한 줄짜리 2칸 표를 넣고 첫 머리칸을 골라 둔다 */
  const insertTable = () => insertLines('|| 항목 || 내용 ||\n|| 칸 || 칸 ||\n', 3, 2)

  const canSave = ready && !saving && title.trim().length > 0 && body.trim().length > 0

  async function submit() {
    setSaving(true)
    setSaveError(null)
    try {
      if (id !== undefined) {
        await updatePost(id, category, title, body)
        navigate(`/board/${id}`, { replace: true })
      } else {
        const newId = await createPost(category, title, body)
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
            placeholder="내용을 적어 주세요"
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="board-form-hint">
            <div className="board-form-tools">
              <button type="button" className="btn btn-ghost btn-sm" onClick={insertHeading}>문단 제목 넣기</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={insertTable}>표 넣기</button>
            </div>
            <p className="muted" id={`${fid}-h`}>
              한 줄에 <code>== 제목 ==</code>처럼 쓰면 문단 제목이 되고 글 위에 목차가 생겨요.
              {' '}<code>=== 작은 제목 ===</code>은 그 아래 문단, <code>[목차]</code> 줄은 목차 자리예요.
              {' '}<code>|| 칸 || 칸 ||</code> 줄을 이어 쓰면 표가 되고 첫 줄은 머리줄이에요.
              {' '}<code>{"'''굵게'''"}</code>는 굵은 글씨예요.
            </p>
          </div>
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
