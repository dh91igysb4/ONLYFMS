import { Fragment, useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, multi, multiErrorMessage, type MultiList, type MultiRoomView } from '../../lib/api.ts'
import { multis } from '../../games/index.ts'
import type { Manifest } from '../../games/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { walletEnabled } from '../wallet/enabled.ts'
import { useWallet } from '../wallet/useWallet.ts'
import { formatGold } from '../wallet/format.ts'
import { StakePicker } from '../duel/StakePicker.tsx'
import { defaultOptions, OptionSelects } from '../duel/OptionSelects.tsx'
import { parseStake, stakeProblem } from '../duel/stake.ts'
import { POLL_MS } from './data.ts'

/** 방 설정 글(맵·차 같은 manifest 선택지의 이름) */
export function optionText(m: Manifest | undefined, options: Record<string, string>): string {
  if (!m) return ''
  return m.options.map((o) => o.choices.find((c) => c.value === (options[o.key] ?? o.default))?.label).filter(Boolean).join(' · ')
}

function CreateForm({ visible }: { visible: Manifest[] }) {
  const navigate = useNavigate()
  const [gameId, setGameId] = useState(visible[0]?.id ?? '')
  const manifest = visible.find((m) => m.id === gameId) ?? visible[0]
  const [options, setOptions] = useState<Record<string, string>>(() => (manifest ? defaultOptions(manifest) : {}))
  const [visibility, setVisibility] = useState<'public' | 'invite'>('public')
  const [stakeText, setStakeText] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { balance } = useWallet()
  const stakeOn = walletEnabled() && !!manifest && !manifest.hidden
  const stake = stakeOn ? parseStake(stakeText) : 0
  const stakeIssue = stakeOn ? stakeProblem(stake, balance) : null
  const segId = useId()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || !manifest || stakeIssue !== null || stake === null) return
    setBusy(true)
    setError(null)
    try {
      const r = await multi<MultiRoomView>({ action: 'create', game_id: manifest.id, options, stake, visibility })
      navigate(`/multi/${r.room.id}`)
    } catch (e2) {
      setError(multiErrorMessage(e2 instanceof ApiError ? e2.code : 'network'))
      setBusy(false)
    }
  }

  if (!manifest) return <p className="muted">아직 열린 멀티 게임이 없어요</p>
  return (
    <form className="fm-panel" onSubmit={submit} noValidate aria-label="방 만들기">
      <h3 className="fm-panel-head">새 방</h3>
      <div className="fm-form">
        <label className="fm-form-row">
          <span>게임</span>
          <select className="input" value={manifest.id} onChange={(e) => { setGameId(e.target.value); const m = visible.find((x) => x.id === e.target.value); if (m) setOptions(defaultOptions(m)) }}>
            {visible.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <OptionSelects manifest={manifest} value={options} onChange={setOptions} rowClass="fm-form-row" />
        <div className="fm-form-row" role="radiogroup" aria-label="공개 범위">
          <span aria-hidden="true">공개 범위</span>
          <span className="fm-seg">
            {([['public', '공개'], ['invite', '초대 링크로만']] as const).map(([v, label]) => (
              <Fragment key={v}>
                <input type="radio" id={`${segId}-${v}`} name="visibility" value={v} checked={visibility === v} onChange={() => setVisibility(v)} />
                <label htmlFor={`${segId}-${v}`}>{label}</label>
              </Fragment>
            ))}
          </span>
        </div>
        {stakeOn && <StakePicker text={stakeText} onText={setStakeText} balance={balance} />}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || stakeIssue !== null}>방 만들기</button>
      </div>
    </form>
  )
}

function JoinByCode() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  return (
    <form className="fm-panel" aria-label="코드로 들어가기" onSubmit={(e) => { e.preventDefault(); const c = code.trim().toUpperCase(); if (c) navigate(`/multi/join/${c}`) }}>
      <h3 className="fm-panel-head">코드로 들어가기</h3>
      <div className="fm-form">
        <label className="fm-form-row">
          <span>초대 코드</span>
          <input className="input" value={code} maxLength={10} onChange={(e) => setCode(e.target.value)} placeholder="10자리" />
        </label>
        <button type="submit" className="btn btn-primary">들어가기</button>
      </div>
    </form>
  )
}

/**
 * 멀티플레이어 탭 (멀티 설계 §2.3): 공개 방 목록, 방 만들기, 코드로 들어가기, 혼자 타임어택.
 * 게임별 분기 없이 등록부 `multis`만 본다.
 */
export function MultiHomePage() {
  const { profile } = useAuth()
  const visible = multis.map((m) => m.manifest).filter((m) => !m.hidden || !!profile?.is_admin)
  const [list, setList] = useState<MultiList | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const load = () => multi<MultiList>({ action: 'list' })
      .then((r) => { if (alive) { setList(r); setError(null) } })
      .catch((e) => { if (alive) setError(multiErrorMessage(e instanceof ApiError ? e.code : 'network')) })
    void load()
    const t = setInterval(load, POLL_MS)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const name = (id: string) => visible.find((m) => m.id === id)?.name ?? id
  return (
    <div className="stack">
      <h2 className="page-title sr-only">멀티</h2>
      {list?.my_room && (
        <Link className="btn btn-primary" to={`/multi/${list.my_room}`}>내 방으로</Link>
      )}
      <section className="fm-panel" aria-label="열린 방">
        <h3 className="fm-panel-head">열린 방</h3>
        {error && <p className="form-error" role="alert">{error}</p>}
        {list && list.rooms.length === 0 && <p className="fm-empty">열린 공개 방이 없어요</p>}
        {list?.rooms.map((r) => (
          <Link key={r.id} className="fm-row" to={`/multi/${r.id}`}>
            <span className="fm-row-main">
              <span className="fm-row-title">{name(r.game_id)} · {r.host ?? '방장 없음'}</span>
              <span className="fm-row-sub">
                {optionText(visible.find((m) => m.id === r.game_id), r.options)}
                {r.stake > 0 ? ` · 판돈 ${formatGold(r.stake)}` : ''}
                {r.status === 'racing' ? ' · 경기 중' : ''}
              </span>
            </span>
            <span className="fm-row-go num">{r.count}/{r.max_players}</span>
          </Link>
        ))}
      </section>
      <div className="split">
        <CreateForm visible={visible} />
        <JoinByCode />
      </div>
      {visible.length > 0 && (
        <section className="fm-panel" aria-label="타임어택">
          <h3 className="fm-panel-head">타임어택</h3>
          {visible.map((m) => (
            <Link key={m.id} className="fm-row" to={`/multi/time-attack/${m.id}`}>
              <span className="fm-row-main"><span className="fm-row-title">{m.name}</span><span className="fm-row-sub">혼자 달려 코스 기록 세우기</span></span>
              <span className="fm-row-go">›</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
