import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameProps } from '../ui.ts'
import type { Hint } from './data.ts'
import { HINT_PENALTY, MAX_TRIES, type Color, type PublicCell, type PublicState, type Reveal } from './logic.ts'
import { gkKit, layout, longestChunk, nameWidths } from './pitch.ts'
import './m11.css'

// 설계 §5–§6. 경기장(11칸) → 유니폼 누르기 → 그 선수 워들 → 돌아오기.
// 색은 theme.css 토큰만. 예외: 유니폼 색(데이터의 킷 색·pitch.ts GK 색).

/** 맞히면 초록 줄을 잠깐 보여 주고 경기장으로 돌아간다 */
const BACK_AFTER_MS = 900
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']
const RANK: Record<Color, number> = { x: 0, y: 1, g: 2 }

/** iso2(gb-eng 같은 지역은 태그 시퀀스) → 국기 이모지 (커리어 퀴즈와 같다) */
function flagEmoji(iso: string): string {
  if (iso === '') return '🏳️'
  const [cc, sub] = iso.toLowerCase().split('-')
  if (sub) return String.fromCodePoint(0x1f3f4, ...[...cc + sub].map((ch) => 0xe0000 + ch.charCodeAt(0)), 0xe007f)
  return String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 97))
}

const letterCount = (mask: string) => mask.split('').filter((c) => c === '.').length
const dots = (mask: string) => mask.replace(/\./g, '•')
const fmtDate = (d: string) => d.replace(/-/g, '.')

function Shirt({ kit, number, className }: { kit: [string, string]; number?: number; className?: string }) {
  return (
    <svg className={className ?? 'm11-shirt'} viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M14 4 L7 7 L1 14 L6 19.5 L10 16.5 L10 37 L30 37 L30 16.5 L34 19.5 L39 14 L33 7 L26 4 Q20 9.5 14 4 Z"
        fill={kit[0]}
        className="m11-shirt-body"
      />
      {number !== undefined && (
        <text x="20" y="29" textAnchor="middle" fill={kit[1]} className="m11-shirt-no">{number}</text>
      )}
    </svg>
  )
}

function HintText({ hint }: { hint: Hint }) {
  return hint.kind === 'nation' ? (
    <><span className="m11-flag" aria-hidden="true">{flagEmoji(hint.iso)}</span>{hint.name}</>
  ) : (
    <>{hint.name}</>
  )
}

// ---------------------------------------------------------------- 경기장
function Header({ s }: { s: PublicState }) {
  const m = s.match
  const team = (side: 'home' | 'away') => {
    const name = side === 'home' ? m.homeName : m.awayName
    const kit = side === 'home' ? m.homeKit : m.awayKit
    const target = s.side === side
    return (
      <span className={`m11-team m11-team-${side}`} data-target={target || undefined}>
        <Shirt kit={kit} className="m11-mini" />
        <span className="m11-team-txt">
          <span className="m11-team-name">{name}</span>
          {target && <span className="m11-target">맞힐 팀</span>}
        </span>
      </span>
    )
  }
  return (
    <header className="m11-head">
      <div className="m11-head-top">
        <span>{m.comp} · {m.stage}</span>
        <time dateTime={m.date}>{fmtDate(m.date)}</time>
      </div>
      <div className="m11-board">
        {team('home')}
        <span className="m11-goals-score">
          <strong>{m.homeGoals}<span className="m11-colon">:</span>{m.awayGoals}</strong>
          {m.note && <small>{m.note}</small>}
        </span>
        {team('away')}
      </div>
    </header>
  )
}

function Pitch({ s, names, onPick }: { s: PublicState; names: string[] | null; onPick(i: number): void }) {
  const kit = s.side === 'home' ? s.match.homeKit : s.match.awayKit
  const gk = useMemo(() => gkKit(kit), [kit])
  const pts = useMemo(() => layout(s.cells.map((c) => c.slot)), [s.cells])
  // 이름 칸 너비는 같은 줄 이웃과 겹치지 않게(pitch.ts), 글자 크기는 m11.css가 --w·--len으로 맞춘다
  const widths = useMemo(() => nameWidths(pts), [pts])
  return (
    <div className="m11-pitch">
      <svg className="m11-lines" viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden="true">
        <rect x="1" y="1" width="66" height="98" />
        <line x1="1" y1="50" x2="67" y2="50" />
        <circle cx="34" cy="50" r="8" />
        <rect x="14" y="1" width="40" height="15" />
        <rect x="25" y="1" width="18" height="5" />
        <rect x="14" y="84" width="40" height="15" />
        <rect x="25" y="94" width="18" height="5" />
        <path d="M27 16 A8 8 0 0 0 41 16 M27 84 A8 8 0 0 1 41 84" />
      </svg>
      <span className="m11-formation">{s.formation}</span>
      <ul className="m11-players" aria-label="선발 11명">
        {s.cells.map((c, i) => {
          const status = c.status === 'solved' ? '맞힘' : c.status === 'failed' ? '실패' : `시도 ${c.tries.length}/${MAX_TRIES}`
          const shown = c.name ?? names?.[i] ?? null
          return (
            <li
              key={i}
              style={{
                left: `${pts[i].x * 100}%`, top: `${pts[i].y * 100}%`, width: `${widths[i] * 100}%`,
                ['--w' as string]: widths[i], ['--len' as string]: longestChunk(shown ?? c.mask),
              }}
            >
              <button
                type="button"
                className="m11-player"
                data-status={c.status}
                aria-label={`${c.shirt}번 ${c.slot} ${status}`}
                onClick={() => onPick(i)}
              >
                <span className="m11-kit">
                  <Shirt kit={c.slot === 'GK' ? gk : kit} number={c.shirt} />
                  {c.captain && <span className="m11-cap">C</span>}
                  {c.goals > 0 && (
                    <span className="m11-ball" role="img" aria-label={`${c.goals}골`}>
                      <span aria-hidden="true">⚽</span>{c.goals > 1 && <b>{c.goals}</b>}
                    </span>
                  )}
                  {c.tries.length > 0 && c.status === 'open' && <span className="m11-tries">{c.tries.length}/{MAX_TRIES}</span>}
                </span>
                <span
                  className="m11-name"
                  data-reveal={c.name === null && shown !== null ? true : undefined}
                >
                  {shown ?? dots(c.mask)}
                </span>
                {c.hint && <span className="m11-cellhint"><HintText hint={c.hint} /></span>}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------- 워들
function Row({ mask, word, colors, label, active }: {
  mask: string; word: string; colors: Color[] | null; label: string; active?: boolean
}) {
  let k = 0
  const cols = mask.split('').filter((ch) => ch === '.').length
  return (
    <div className="m11-row" role="group" aria-label={label} data-active={active || undefined}
      style={{ ['--cols' as string]: cols }}>
      {mask.split('').map((ch, i) => {
        if (ch !== '.') return <span key={i} className="m11-sym">{ch === ' ' ? '' : ch}</span>
        const j = k++
        const c = colors?.[j]
        return (
          <span key={i} className="m11-box" data-color={c} data-filled={word[j] ? true : undefined}>
            {word[j] ?? ''}
          </span>
        )
      })}
    </div>
  )
}

function Wordle({ cell, slot, kit, answer, busy, finished, error, onAction, onBack }: {
  cell: PublicCell; slot: number; kit: [string, string]; answer: string | null
  busy: boolean; finished: boolean; error: string | null
  onAction(a: unknown): void; onBack(): void
}) {
  const n = letterCount(cell.mask)
  const editable = !finished && cell.status === 'open'
  const [draft, setDraft] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const used = cell.tries.length
  useEffect(() => { setDraft(''); setMsg(null) }, [slot, used])

  const best = useMemo(() => {
    const m: Record<string, Color> = {}
    for (const t of cell.tries)
      t.colors.forEach((c, i) => {
        const ch = t.word[i]
        if (!m[ch] || RANK[c] > RANK[m[ch]]) m[ch] = c
      })
    return m
  }, [cell.tries])

  // 실제 키보드와 화면 자판이 함께 쓴다. 최신 값을 ref로 읽어 리스너를 한 번만 붙인다
  const live = useRef({ draft, editable, busy, n })
  live.current = { draft, editable, busy, n }
  const press = useRef((key: string) => {
    const { draft: d, editable: ed, busy: b, n: len } = live.current
    if (key === 'Escape') return onBackRef.current()
    if (!ed) return
    if (key === 'Enter') {
      if (b) return
      if (d.length !== len) return setMsg(`${len}글자를 넣어 주세요`)
      onActionRef.current({ type: 'guess', slot: slotRef.current, word: d })
      return
    }
    // 렌더 전에 keydown이 이어 와도 누른 순서대로 쌓이게 함수형 업데이트로 고친다
    if (key === 'Backspace') { setMsg(null); return setDraft((cur) => cur.slice(0, -1)) }
    if (/^[a-z]$/i.test(key)) {
      setMsg(null)
      setDraft((cur) => (cur.length < len ? cur + key.toUpperCase() : cur))
    }
  })
  const onBackRef = useRef(onBack)
  onBackRef.current = onBack
  const onActionRef = useRef(onAction)
  onActionRef.current = onAction
  const slotRef = useRef(slot)
  slotRef.current = slot

  useEffect(() => {
    // 눌린 채인 물리 키. 입력기가 조합 중(isComposing·keyCode 229)에 같은 키 keydown을 한 번 더 보내면 버린다
    const down = new Set<string>()
    function onKeyUp(e: KeyboardEvent) { down.delete(e.code) }
    function onBlur() { down.clear() }
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code) {
        const composing = e.isComposing || e.keyCode === 229
        if (composing && !e.repeat && down.has(e.code)) return
        down.add(e.code)
      }
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      if (e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Escape') {
        e.preventDefault()
        return press.current(e.key)
      }
      // 한글 입력 상태에서는 e.key가 자모(ㅠ 등)로 온다. 물리 키 위치(e.code)로 영문을 읽는다
      const letter = /^Key([A-Z])$/.exec(e.code)?.[1] ?? (/^[a-z]$/i.test(e.key) ? e.key : null)
      if (letter) {
        e.preventDefault()
        press.current(letter)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  const rows = Array.from({ length: MAX_TRIES }, (_, i) => {
    const t = cell.tries[i]
    if (t) return <Row key={i} mask={cell.mask} word={t.word} colors={t.colors} label={`시도 ${i + 1}`} />
    const active = editable && i === used
    return <Row key={i} mask={cell.mask} word={active ? draft : ''} colors={null} label={`시도 ${i + 1}`} active={active} />
  })

  const status = cell.status === 'solved' ? '맞혔습니다' : cell.status === 'failed' ? '기회를 다 썼습니다' : `${used}/${MAX_TRIES}`

  return (
    <section className="m11-wordle" aria-label={`${cell.shirt}번 선수 맞히기`}>
      <div className="m11-wbar">
        <button type="button" className="m11-back" onClick={onBack}>‹ 경기장</button>
        <span className="m11-who">
          <Shirt kit={kit} number={cell.shirt} className="m11-mini" />
          <span>{cell.slot}</span>
          {cell.captain && <span className="m11-cap m11-cap-inline">C</span>}
        </span>
        <span className="m11-wstatus" data-status={cell.status}>{status}</span>
      </div>

      {(cell.name ?? answer) && (
        <p className="m11-answer" data-status={cell.status}>{cell.name ?? answer}</p>
      )}

      <div className="m11-grid">{rows}</div>

      <div className="m11-hintbar">
        {cell.hint ? (
          <p className="m11-hint">
            <span className="m11-hint-k">{cell.hint.kind === 'nation' ? '국적' : '소속 클럽'}</span>
            <span className="m11-hint-v"><HintText hint={cell.hint} /></span>
          </p>
        ) : (
          <span className="m11-hint m11-hint-off">{n}글자</span>
        )}
        {editable && (
          <button
            type="button"
            className="m11-hintbtn"
            disabled={busy || cell.hint !== null}
            onClick={() => onAction({ type: 'hint', slot })}
          >
            {cell.hint ? '힌트 열었음' : <>힌트 <small>-{HINT_PENALTY}점</small></>}
          </button>
        )}
      </div>

      {(msg || error) && <p className="form-error m11-msg" role="alert">{msg ?? error}</p>}

      {editable && (
        <div className="m11-kb" role="group" aria-label="자판">
          {ROWS.map((r, ri) => (
            <div key={ri} className="m11-kbrow">
              {ri === 2 && (
                <button type="button" className="m11-key m11-key-wide" aria-label="지우기" onClick={() => press.current('Backspace')}>Delete</button>
              )}
              {r.split('').map((ch) => (
                <button key={ch} type="button" className="m11-key" data-color={best[ch]} onClick={() => press.current(ch)}>{ch}</button>
              ))}
              {ri === 2 && (
                <button type="button" className="m11-key m11-key-wide" aria-label="입력" disabled={busy} onClick={() => press.current('Enter')}>Enter</button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- 화면
export function Game({ publicState, finished, score, reveal, busy, error, onAction }: GameProps) {
  const s = publicState as PublicState
  const answer = reveal as Reveal | undefined
  const names = finished && answer ? answer.players.map((p) => p.shirtName) : null
  const [sel, setSel] = useState<number | null>(null)
  const [confirmGiveUp, setConfirmGiveUp] = useState(false)

  useEffect(() => {
    if (!confirmGiveUp) return
    const t = setTimeout(() => setConfirmGiveUp(false), 3000)
    return () => clearTimeout(t)
  }, [confirmGiveUp])

  // 보고 있던 칸을 방금 맞히면 잠깐 뒤 경기장으로
  const cur = sel === null ? null : s.cells[sel]
  const prev = useRef<{ sel: number | null; status: string | undefined }>({ sel, status: cur?.status })
  useEffect(() => {
    const was = prev.current
    prev.current = { sel, status: cur?.status }
    if (sel === null || was.sel !== sel || was.status !== 'open' || cur?.status !== 'solved') return
    const t = setTimeout(() => setSel(null), BACK_AFTER_MS)
    return () => clearTimeout(t)
  }, [sel, cur?.status])

  const kit = s.side === 'home' ? s.match.homeKit : s.match.awayKit
  const gk = useMemo(() => gkKit(kit), [kit])

  // 서버 오류는 그 오류가 났을 때 보던 칸에서만 보인다(다른 칸으로 옮기면 숨긴다). sel은 일부러 의존성에서 뺀다
  const [errSlot, setErrSlot] = useState<number | null>(null)
  useEffect(() => { if (error) setErrSlot(sel) }, [error])

  if (sel !== null && cur) {
    return (
      <div className="m11">
        <Wordle
          cell={cur}
          slot={sel}
          kit={cur.slot === 'GK' ? gk : kit}
          answer={names?.[sel] ?? null}
          busy={busy}
          finished={finished}
          error={errSlot === sel ? error : null}
          onAction={onAction}
          onBack={() => setSel(null)}
        />
      </div>
    )
  }

  return (
    <div className="m11">
      <Header s={s} />
      <Pitch s={s} names={names} onPick={setSel} />
      <div className="m11-foot">
        <span className="m11-count">
          <small>맞힌 수</small>
          <strong>{s.solved}/11</strong>
          {s.hintsUsed > 0 && <small className="m11-pen">힌트 {s.hintsUsed} · -{s.hintsUsed * HINT_PENALTY}점</small>}
        </span>
        {!finished && (
          confirmGiveUp ? (
            <button type="button" className="m11-giveup" data-confirm disabled={busy} onClick={() => { setConfirmGiveUp(false); onAction({ type: 'give_up' }) }}>
              한 번 더 누르면 포기
            </button>
          ) : (
            <button type="button" className="m11-giveup" disabled={busy} onClick={() => setConfirmGiveUp(true)}>포기</button>
          )
        )}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}

      {finished && (
        <section className="fm-panel m11-result" role="status">
          <div className="fm-panel-head m11-result-head">
            <span>결과</span>
            {score !== null && <strong className="m11-score">{score}점</strong>}
          </div>
          {answer && (
            <ol className="m11-reveal" aria-label="정답 11명">
              {answer.players.map((p, i) => {
                const c = s.cells[i]
                return (
                  <li key={i} data-status={c?.status}>
                    <span className="m11-rv-no">{c?.shirt}</span>
                    <span className="m11-rv-pos">{c?.slot}</span>
                    <span className="m11-rv-name">
                      <b>{p.shirtName}</b>
                      <small>{p.nameKo}</small>
                    </span>
                    <span className="m11-rv-mark">{c?.status === 'solved' ? '맞힘' : '놓침'}</span>
                  </li>
                )
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  )
}
