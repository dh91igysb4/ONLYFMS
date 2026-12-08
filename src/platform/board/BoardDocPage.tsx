import { createContext, Fragment, useContext, useId, useMemo, type MouseEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getBoardDoc } from './docs/index.ts'
import { docDate, splitAnchors, splitBold, splitLinks } from './format.ts'
import { parseBoardBody, type BoardTable } from './sections.ts'
import './board.css'

/** 문단 제목 → 그 문단 요소 id. 본문의 `[[#제목]]`이 이것으로 문단을 찾는다 */
const AnchorIds = createContext<ReadonlyMap<string, string>>(new Map())

/** 같은 쪽 안의 자리로 스크롤한다(주소는 바꾸지 않는다) */
function jumpTo(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

/** 주소 조각: http(s) 주소만 새 창 링크 */
function Links({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, j) =>
        part.href
          ? <a key={j} href={part.href} target="_blank" rel="noopener noreferrer nofollow">{part.text}</a>
          : <Fragment key={j}>{part.text}</Fragment>,
      )}
    </>
  )
}

/** 글자 조각: `[[#문단 제목]]`은 그 문단으로 가는 링크(없는 제목이면 글자만), `'''굵게'''`는 굵은 글씨, http(s) 주소는 새 창 링크 */
function Inline({ text }: { text: string }) {
  const ids = useContext(AnchorIds)
  return (
    <>
      {splitAnchors(text).map((a, k) => {
        if (a.anchor !== undefined) {
          const id = ids.get(a.anchor)
          return id
            ? <a key={k} className="board-anchor" href={`#${id}`} onClick={(e) => jumpTo(e, id)}>{a.text}</a>
            : <Fragment key={k}>{a.text}</Fragment>
        }
        return (
          <Fragment key={k}>
            {splitBold(a.text).map((seg, i) =>
              seg.bold ? <strong key={i}><Links text={seg.text} /></strong> : <Links key={i} text={seg.text} />,
            )}
          </Fragment>
        )
      })}
    </>
  )
}

/** 글 한 덩어리: 줄바꿈 유지 */
function BodyText({ text }: { text: string }) {
  return <p className="board-body"><Inline text={text} /></p>
}

const spanOf = (span: number) => (span > 1 ? span : undefined)
/** 짧은 칸(12자 이하: `40,000 JWD`, `명장의 낚싯대`)은 한 줄로, 긴 칸은 너무 좁아지지 않게 줄을 바꾼다 */
const cellClass = (text: string) => (text.length <= 12 ? 'is-short' : 'is-long')

/**
 * 표: 두 줄 이상이면 첫 줄이 머리줄. 좁은 화면에서는 표만 옆으로 밀어 본다.
 * 한 줄 한 칸짜리 표는 나무위키 안내 상자처럼 폭을 다 쓰는 상자로 그린다.
 */
function BodyTable({ table }: { table: BoardTable }) {
  const [first, ...rest] = table.rows
  const bodyRows = table.head ? rest : table.rows
  if (table.rows.length === 1 && first.length === 1) {
    return <div className="board-box"><Inline text={first[0].text} /></div>
  }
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

/**
 * 본문: 나무위키식 문단 제목(`== 제목 ==`)·목차·표(`|| 칸 ||`)·문서 안 링크(`[[#제목]]`).
 * 목차 번호를 누르면 그 문단으로, 문단 번호를 누르면 목차로 간다.
 */
export function BoardBody({ text }: { text: string }) {
  const { blocks, headings } = useMemo(() => parseBoardBody(text), [text])
  const base = useId()
  const secId = (num: string) => `${base}s-${num}`
  const tocId = `${base}toc`
  // 같은 제목이 여럿이면 처음 것으로 간다
  const ids = useMemo(() => {
    const m = new Map<string, string>()
    for (const h of headings) if (!m.has(h.title)) m.set(h.title, `${base}s-${h.num}`)
    return m
  }, [headings, base])
  let tocSeen = false
  return (
    <AnchorIds.Provider value={ids}>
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
    </AnchorIds.Provider>
  )
}

/** /board/:id — 문서 보기(나무위키식: 제목·최근 수정·분류·목차·본문) */
export function BoardDocPage() {
  const { id = '' } = useParams()
  const doc = getBoardDoc(id)

  if (!doc) {
    return (
      <div className="stack">
        <p className="form-error" role="alert">없는 문서입니다</p>
        <div><Link className="btn btn-ghost btn-link" to="/board">목록으로</Link></div>
      </div>
    )
  }

  return (
    <div className="stack">
      <div><Link className="btn-text" to="/board">← 목록</Link></div>
      <article className="fm-panel board-post">
        <header className="board-post-head">
          <h2 className="board-post-title">{doc.title}</h2>
          <p className="board-post-meta">최근 수정 시각: {docDate(doc.updated)}</p>
        </header>
        <p className="board-cat">분류: <span className="board-cat-name">{doc.category}</span></p>
        <BoardBody text={doc.body} />
      </article>
    </div>
  )
}
