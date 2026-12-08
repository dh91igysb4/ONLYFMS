import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { GameProps } from '../ui.ts'
import { searchFootballPlayers, type FootballPlayerHit } from '../../lib/footballSearch.ts'
import { NATIONS } from './nations.ts'
import {
  HINT_AFTER, HINT_PENALTY, MAX_TRIES, NATION_AFTER, POSITION_AFTER, REVEAL_PENALTY,
  type Position, type PublicLine, type PublicState, type Reveal,
} from './logic.ts'
import './cq.css'

function years(from: number, to: number | null): string {
  return to === null ? `${from}–` : from === to ? `${from}` : `${from}–${to}`
}

function Career({ lines, label }: { lines: readonly PublicLine[]; label: string }) {
  return (
    <ol className="cq-lines" aria-label={label}>
      {lines.map((l, i) => (
        <li key={i} className={l[2] === null ? 'cq-line cq-hidden' : 'cq-line'}>
          <span className="cq-years">{years(l[0], l[1])}</span>
          {l[2] === null ? (
            <span className="cq-team" aria-label="가린 클럽">■■■</span>
          ) : (
            <span className="cq-team">
              {l[2]}
              {l[3] === 1 && <span className="cq-loan">임대</span>}
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

// ---------------------------------------------------------------- 검색
/** iso2(gb-eng 같은 지역은 태그 시퀀스) → 국기 이모지. 없으면 흰 깃발(후알야와 같다) */
function flagEmoji(iso: string): string {
  if (iso === '') return '🏳️'
  const [cc, sub] = iso.split('-')
  if (sub) return String.fromCodePoint(0x1f3f4, ...[...cc + sub].map((ch) => 0xe0000 + ch.charCodeAt(0)), 0xe007f)
  return String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 97))
}

function Flag({ nationId }: { nationId: string | null }) {
  const [iso, name] = (nationId && NATIONS[nationId]) || ['', '국적 모름']
  return (
    <span className="cq-flag" title={name} role="img" aria-label={name}>
      <span>{flagEmoji(iso)}</span>
    </span>
  )
}

// 타이핑이 멈춘 뒤 서버 검색(football_search)까지 기다리는 시간. 길면 후보가 늦게 뜨고, 짧으면 호출이 는다
const DEBOUNCE_MS = 120
/** 검색 후보 최대 수. 이미 답한 선수를 빼도 남도록 서버에는 더 넉넉히 묻는다(RPC 상한 20) */
const SUGGEST_MAX = 12
const FETCH_MAX = 16

/** 마우스 같은 정밀 포인터 기기인가. 폰(거친 포인터)에서 입력칸에 바로 포커스하면 키보드가 저절로 떠서 가린다 */
function finePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: fine)').matches
}

function Search({ guessed, n, busy, onPick }: {
  guessed: ReadonlySet<string>
  n: number
  busy: boolean
  onPick(hit: FootballPlayerHit): void
}) {
  const [text, setText] = useState('')
  const [hits, setHits] = useState<FootballPlayerHit[]>([])
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState(0)
  const listId = useId()
  const seq = useRef(0)
  const input = useRef<HTMLInputElement>(null)

  // 새 판(스페이스로 "한 판 더" 포함)이 열리면 마우스 없이 바로 이름을 칠 수 있게 입력칸에 커서를 둔다
  useEffect(() => {
    if (finePointer()) input.current?.focus()
  }, [])

  useEffect(() => {
    const my = ++seq.current
    if (text.trim() === '') {
      setHits([])
      return
    }
    const t = setTimeout(() => {
      searchFootballPlayers(text, FETCH_MAX).then(
        (r) => { if (my === seq.current) { setHits(r); setFailed(false) } },
        () => { if (my === seq.current) { setHits([]); setFailed(true) } },
      )
    }, DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [text])

  const list = useMemo(() => hits.filter((h) => !guessed.has(h.id)).slice(0, SUGGEST_MAX), [hits, guessed])
  const shown = open && list.length > 0

  function pick(h: FootballPlayerHit) {
    if (busy) return
    onPick(h)
    setText('')
    setHits([])
    setOpen(false)
    setSel(0)
  }

  return (
    <div className="cq-search">
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label="선수 이름 (영문·한글로 검색)"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={`선수 이름 · ${n + 1}/${MAX_TRIES}`}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="go"
        value={text}
        readOnly={busy}
        onChange={(e) => { setText(e.target.value); setOpen(true); setSel(0) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!shown) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setSel((i) => (i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            pick(list[Math.min(sel, list.length - 1)])
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {failed && <p className="form-error" role="alert">검색이 안 됩니다. 잠시 뒤 다시 입력해 주세요</p>}
      {shown && (
        <ul className="cq-sugg" id={listId} role="listbox" aria-label="선수 후보">
          {list.map((h, i) => (
            <li
              key={h.id}
              role="option"
              aria-selected={i === sel}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(h)}
            >
              <Flag nationId={h.nation_id} />
              <span className="cq-n">{h.name_en}</span>
              <span className="cq-m">{[h.position, h.birth_year].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const POSITION_LABEL: Record<Position, string> = { GK: '골키퍼', DF: '수비수', MF: '미드필더', FW: '공격수' }

/**
 * 힌트 칸 아래 공개 버튼. 칸 이름이 바로 위에 있어 화면 글자는 짧게("공개 -1점"·"1번 틀린 뒤"·"공개함"),
 * 읽어 주는 이름은 칸 이름을 붙인 전체 문장("국적 공개 -1점")이다.
 */
function RevealButton({ what, opened, ready, penalty, after, verb, disabled, onClick }: {
  what: string
  opened: boolean
  ready: boolean
  penalty: number
  after: number
  verb: string
  disabled: boolean
  onClick(): void
}) {
  const short = opened ? '공개함' : ready ? `공개 -${penalty}점` : `${after}번 ${verb} 뒤`
  const full = opened ? `${what} 공개함` : ready ? `${what} 공개 -${penalty}점` : `${what} 공개는 ${after}번 ${verb} 뒤`
  return (
    <button type="button" aria-label={full} disabled={disabled} onClick={onClick}>
      {short}
    </button>
  )
}

// ---------------------------------------------------------------- 화면
export function Game({ publicState, finished, score, reveal, busy, error, onAction }: GameProps) {
  const s = publicState as PublicState
  const answer = reveal as Reveal | undefined
  const [confirmGiveUp, setConfirmGiveUp] = useState(false)
  const used = s.guesses.length + s.opens
  useEffect(() => {
    if (!confirmGiveUp) return
    const t = setTimeout(() => setConfirmGiveUp(false), 3000)
    return () => clearTimeout(t)
  }, [confirmGiveUp])
  useEffect(() => setConfirmGiveUp(false), [used])
  const guessed = useMemo(() => new Set(s.guesses.map((g) => g.id)), [s.guesses])
  const challenge = s.mode === 'challenge'
  const canOpen = challenge && !busy && s.opened < s.lines.length
  const canHint = !busy && s.initials === null && s.guesses.length >= HINT_AFTER
  // 진행 중에는 답한 수 = 틀린 수 (맞히면 끝난다). v1 상태에는 nation·position이 없다
  const wrongs = s.guesses.length
  const nation = s.nation ?? null
  const position = s.position ?? null
  const canNation = !busy && nation === null && wrongs >= NATION_AFTER
  const canPosition = !busy && position === null && wrongs >= POSITION_AFTER
  const lines: readonly PublicLine[] = finished && answer ? answer.lines : s.lines

  return (
    <section className="cq">
      {/* 넓은 화면: 왼쪽(따라붙음) 경력·결과, 오른쪽 위 입력·도구, 그 아래 답한 선수 기록 */}
      <div className="split split-sticky">
        <div className="cq-side">
          <div className="cq-meta">
            <strong>남은 기회 {MAX_TRIES - used}</strong>
            <span className="muted">{challenge ? `챌린지 · 열린 줄 ${s.opened}/${s.lines.length}` : '일반'}</span>
          </div>

          <div className="card cq-card">
            {finished && answer && (
              <p className="cq-ans">{answer.nameEn}</p>
            )}
            <Career lines={lines} label={finished ? '정답 선수의 경력' : '경력'} />
            {!finished && canOpen && (
              <button type="button" className="btn btn-ghost btn-sm cq-open" onClick={() => onAction({ type: 'open' })}>
                한 줄 열기 (기회 1번 사용)
              </button>
            )}
          </div>

          {finished && (
            <div className="cq-result" role="status">
              <p className={s.won ? 'cq-win' : 'cq-lose'}>
                {s.won ? (challenge ? `${s.opened}줄 보고 정답` : `${s.guesses.length}번 만에 정답`) : '정답을 못 맞혔습니다'}
              </p>
              {score !== null && <p className="cq-score">{score}점</p>}
            </div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
        <div className="cq-hist">
          {!finished && (
            <>
              <Search
                guessed={guessed}
                n={used}
                busy={busy}
                onPick={(h) => onAction({ type: 'guess', id: h.id, name: h.name_en })}
              />
              {/* 힌트 세 칸은 처음부터 자리를 잡아 두고, 공개하면 칸 안에 가운데로 채운다 */}
              <dl className="cq-hints" aria-label="힌트" aria-live="polite">
                <div className={nation ? 'cq-hint cq-hint-on' : 'cq-hint'}>
                  <dt>국적</dt>
                  {/* 국기 이모지는 Windows에서 글자(AR)로 보여 줄이 어긋나서 이름만 쓴다 */}
                  <dd>{nation ? NATIONS[nation]?.[1] ?? '모름' : '?'}</dd>
                </div>
                <div className={position ? 'cq-hint cq-hint-on' : 'cq-hint'}>
                  <dt>포지션</dt>
                  <dd>{position ? POSITION_LABEL[position] : '?'}</dd>
                </div>
                <div className={s.initials ? 'cq-hint cq-hint-on' : 'cq-hint'}>
                  <dt>이니셜</dt>
                  <dd>{s.initials ?? '?'}</dd>
                </div>
              </dl>
              {/* 공개 버튼은 위 힌트 칸과 같은 열에 둔다 */}
              <div className="cq-tools">
                <RevealButton
                  what="국적" opened={nation !== null} ready={wrongs >= NATION_AFTER} penalty={REVEAL_PENALTY}
                  after={NATION_AFTER} verb="틀린" disabled={!canNation} onClick={() => onAction({ type: 'nation' })}
                />
                <RevealButton
                  what="포지션" opened={position !== null} ready={wrongs >= POSITION_AFTER} penalty={REVEAL_PENALTY}
                  after={POSITION_AFTER} verb="틀린" disabled={!canPosition} onClick={() => onAction({ type: 'position' })}
                />
                <RevealButton
                  what="이니셜" opened={s.initials !== null} ready={s.guesses.length >= HINT_AFTER} penalty={HINT_PENALTY}
                  after={HINT_AFTER} verb="답한" disabled={!canHint} onClick={() => onAction({ type: 'hint' })}
                />
                {confirmGiveUp ? (
                  <button type="button" disabled={busy} onClick={() => { setConfirmGiveUp(false); onAction({ type: 'give_up' }) }}>
                    한 번 더 누르면 포기
                  </button>
                ) : (
                  <button type="button" disabled={busy} onClick={() => setConfirmGiveUp(true)}>포기하고 정답 보기</button>
                )}
              </div>
            </>
          )}

          <h3 className="cq-histhead">답한 선수{s.guesses.length > 0 && ` ${s.guesses.length}`}</h3>
          {s.guesses.length > 0 ? (
            <ol className="cq-guesses" aria-label="답한 선수">
              {s.guesses.map((g) => (
                <li key={g.id} className={s.won && g === s.guesses[s.guesses.length - 1] ? 'cq-hit' : ''}>{g.name}</li>
              ))}
            </ol>
          ) : (
            <p className="cq-histempty muted">아직 답한 선수가 없습니다</p>
          )}

          <p className="cq-foot muted">경력: 위키데이터(CC0) · 1군 클럽만, 연도는 시즌 기준이 아닐 수 있습니다</p>
        </div>
      </div>
    </section>
  )
}
