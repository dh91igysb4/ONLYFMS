import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getMulti } from '../../games/index.ts'
import { getMultiComponent, type MultiLink, type MultiResult } from '../../games/ui.ts'
import type { MultiRoomView, MultiRoundView } from '../../lib/api.ts'
import { supabase } from '../../lib/supabase.ts'
import { now as serverNow } from '../../lib/serverTime.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useGameScreen } from '../games/useGameScreen.ts'
import { walletEnabled } from '../wallet/enabled.ts'
import { refreshWallet, useWallet } from '../wallet/useWallet.ts'
import { formatGold } from '../wallet/format.ts'
import { StakePicker } from '../duel/StakePicker.tsx'
import { OptionSelects } from '../duel/OptionSelects.tsx'
import { parseStake, stakeProblem } from '../duel/stake.ts'
import type { ChannelLike } from '../duel/realtime/peer.ts'
import { meshChannelName, openMesh, type MeshLink } from './realtime/mesh.ts'
import { useMultiRoom } from './data.ts'
import { usePrefetchIce } from '../duel/realtime/usePrefetchIce.ts'
import { optionText } from './MultiHomePage.tsx'

const CLOSED_LINK: MultiLink = { send() {}, onMessage: () => () => {}, status: () => 'closed' }

function resultOf(r: MultiRoundView): MultiResult | null {
  if (r.status === 'active') return null
  return { void: r.status === 'void', ticks: r.players.map((p) => p.ticks), gold: r.players.map((p) => p.gold) }
}

/** 판 화면: 내가 앉은 판에서 연결(메시)을 열고 게임 화면을 띄운다. 판이 끝나면 연결을 닫는다 */
function RoundScreen({ v, round, report, onExit }: { v: MultiRoomView; round: MultiRoundView; report(r: unknown): void; onExit(): void }) {
  const Screen = getMultiComponent(v.room.game_id)
  const seat = round.my_seat
  const active = round.status === 'active'
  const [link, setLink] = useState<{ id: string; link: MeshLink } | null>(null)
  useGameScreen(true)
  useEffect(() => {
    if (!active || seat === null) return
    const channel = supabase.channel(meshChannelName(round.id))
    const l = openMesh({ mySeat: seat, seats: round.players.length, channel: channel as unknown as ChannelLike })
    setLink({ id: round.id, link: l })
    return () => {
      l.close()
      try { void supabase.removeChannel(channel) } catch { /* ignore */ }
    }
  }, [active, seat, round.id, round.players.length])
  if (!Screen || seat === null) return null
  const mine = link?.id === round.id ? link.link : null
  const result = resultOf(round)
  if (!mine && !result) return null
  return (
    <Screen
      gameId={v.room.game_id}
      mode="match"
      onExit={onExit}
      roundId={round.id}
      mySeat={seat}
      names={round.players.map((p) => p.handle ?? '?')}
      startAt={round.start_at}
      serverNow={serverNow}
      link={mine ?? CLOSED_LINK}
      result={result}
      report={report}
      view={round.view}
    />
  )
}

/** 판돈 입력은 이만큼 멈추면 보낸다(빠른 선택 칩·옵션은 바로) */
const STAKE_PAUSE_MS = 600

/** 방 설정(방장): 고르는 순간 보낸다(사용자 요청 2026-12-03). 판돈 입력칸만 잠깐 멈춘 뒤 */
function Settings({ v, busy, onSave }: { v: MultiRoomView; busy: boolean; onSave(options: Record<string, string>, stake: number): void }) {
  const manifest = getMulti(v.room.game_id)?.manifest
  const [options, setOptions] = useState(v.room.options)
  const [stakeText, setStakeText] = useState(String(v.room.stake))
  const { balance } = useWallet()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => { setOptions(v.room.options); setStakeText(String(v.room.stake)) }, [v.room.options, v.room.stake])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  if (!manifest) return null
  const stakeOn = walletEnabled() && !manifest.hidden
  const stakeOf = (text: string) => (stakeOn ? parseStake(text) : 0)
  /** 보낼 수 있으면 보낸다. 판돈이 틀렸으면 방의 지금 판돈으로 */
  const save = (opts: Record<string, string>, text: string) => {
    const s = stakeOf(text)
    const stake = s !== null && (!stakeOn || stakeProblem(s, balance) === null) ? s : v.room.stake
    if (stake === v.room.stake && JSON.stringify(opts) === JSON.stringify(v.room.options)) return
    onSave(opts, stake)
  }
  const changeOptions = (next: Record<string, string>) => {
    setOptions(next)
    save(next, stakeText)
  }
  const changeStake = (text: string, now: boolean) => {
    setStakeText(text)
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const s = stakeOf(text)
    if (s === null || (stakeOn && stakeProblem(s, balance) !== null)) return
    if (now) save(options, text)
    else timer.current = setTimeout(() => { timer.current = null; save(options, text) }, STAKE_PAUSE_MS)
  }
  return (
    <section className="fm-panel" aria-label="방 설정" aria-busy={busy}>
      <h3 className="fm-panel-head">방 설정</h3>
      <div className="fm-form">
        <OptionSelects manifest={manifest} value={options} onChange={changeOptions} rowClass="fm-form-row" />
        {stakeOn && <StakePicker text={stakeText} onText={(t) => changeStake(t, false)} onPick={(t) => changeStake(t, true)} balance={balance} />}
        <p className="page-note">고르면 바로 바뀌어요. 바뀌면 모두 다시 준비해야 해요</p>
      </div>
    </section>
  )
}

/**
 * 멀티 방 (멀티 설계 §2.3). 로비: 멤버·준비·방 설정(방장)·시작(방장). 판이 열리면 내가 앉은 판의 게임 화면을 띄우고,
 * 끝나면 결과를 보인 뒤 "방으로"를 누르면 로비로 돌아온다(재대결 = 다시 준비).
 */
export function MultiRoomPage() {
  const { id = '' } = useParams()
  // 직접 연결용 TURN 자격을 미리 받아 둔다(2026-11-30)
  usePrefetchIce()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const room = useMultiRoom(id)
  const v = room.view
  // 화면을 닫은(방으로 돌아온) 판
  const [closedRound, setClosedRound] = useState<string | null>(null)
  const round = v?.round ?? null
  const me = profile?.id ?? null
  const iAmIn = !!round && round.my_seat !== null
  // 끝난 판 화면은 그 판을 화면에서 본 사람에게만(로비에 늦게 들어온 사람에게 옛 결과를 띄우지 않는다)
  const [seenRound, setSeenRound] = useState<string | null>(null)
  useEffect(() => { if (round?.status === 'active' && iAmIn) setSeenRound(round.id) }, [round?.id, round?.status, iAmIn])
  useEffect(() => { if (round && round.status !== 'active' && round.id === seenRound) void refreshWallet() }, [round?.status, round?.id, seenRound])

  const members = v?.members ?? []
  const host = !!me && v?.room.host === me
  const myReady = members.find((m) => m.id === me)?.ready ?? false
  const readyCount = members.filter((m) => m.ready).length
  const manifest = v ? getMulti(v.room.game_id)?.manifest : undefined
  const inviteUrl = useMemo(() => (v?.room.code ? `${window.location.origin}/multi/join/${v.room.code}` : null), [v?.room.code])

  if (room.fatal) {
    return (
      <div className="stack">
        <p className="muted">{room.fatal}</p>
        <Link to="/multi">멀티로</Link>
      </div>
    )
  }
  if (!v) return <p className="muted" role="status">불러오는 중…</p>

  if (round && iAmIn && round.id !== closedRound && (round.status === 'active' || round.id === seenRound)) {
    return <RoundScreen v={v} round={round} report={(r) => room.report(round.id, r)} onExit={() => setClosedRound(round.id)} />
  }

  const racing = v.room.status === 'racing'
  return (
    <div className="stack">
      <h2 className="page-title">{manifest?.name ?? v.room.game_id} 방</h2>
      <p className="page-note">
        {optionText(manifest, v.room.options)}
        {v.room.stake > 0 ? ` · 판돈 ${formatGold(v.room.stake)}` : ' · 판돈 없음'}
        {` · ${members.length}/${v.room.max_players}명`}
      </p>
      {room.error && <p className="form-error" role="alert">{room.error}</p>}
      <section className="fm-panel" aria-label="멤버">
        <h3 className="fm-panel-head">멤버</h3>
        {members.map((m) => (
          <div key={m.id} className="fm-row">
            <span className="fm-row-main">
              <span className="fm-row-title">{m.handle ?? '?'}{m.host ? ' (방장)' : ''}{m.id === me ? ' · 나' : ''}</span>
            </span>
            <span className={m.ready ? 'fm-chip is-win' : 'fm-chip'}>{m.ready ? '준비' : '대기'}</span>
          </div>
        ))}
      </section>
      {racing && (
        <section className="fm-panel" aria-label="경기 중">
          <h3 className="fm-panel-head">경기 중</h3>
          <p className="fm-empty">{round?.players.length ?? 0}명이 달리는 중이에요. 끝나면 다음 판을 준비할 수 있어요</p>
          {iAmIn && round?.status === 'active' && (
            <button type="button" className="btn btn-primary" onClick={() => { setClosedRound(null); setSeenRound(round.id) }}>레이스로 돌아가기</button>
          )}
        </section>
      )}
      {round && round.status !== 'active' && (
        <section className="fm-panel" aria-label="지난 판">
          <h3 className="fm-panel-head">지난 판 #{round.round_no}{round.status === 'void' ? ' · 무효' : ''}</h3>
          {[...round.players].map((p, seat) => ({ ...p, seat }))
            .sort((a, b) => (a.ticks ?? Infinity) - (b.ticks ?? Infinity) || a.seat - b.seat)
            .map((p) => (
              <div key={p.id} className="fm-row">
                <span className="fm-row-main"><span className="fm-row-title">{p.handle ?? '?'}</span></span>
                <span className="num">{p.ticks !== null ? `${(p.ticks / 60).toFixed(2)}초` : '미완주'}{p.gold > 0 ? ` · +${formatGold(p.gold)}` : ''}</span>
              </div>
            ))}
        </section>
      )}
      {!racing && v.member && (
        <div className="split">
          <button type="button" className={myReady ? 'btn btn-ghost' : 'btn btn-primary'} disabled={room.busy} onClick={() => room.ready(!myReady)}>
            {myReady ? '준비 풀기' : v.room.stake > 0 ? `준비 (${formatGold(v.room.stake)})` : '준비'}
          </button>
          {host && (
            <button type="button" className="btn btn-primary" disabled={room.busy || readyCount < 2 || !myReady} onClick={() => room.start()}>
              {round ? '재대결 시작' : '시작'} ({readyCount}명)
            </button>
          )}
        </div>
      )}
      {!racing && v.member && host && <Settings v={v} busy={room.busy} onSave={room.settings} />}
      {inviteUrl && (
        <section className="fm-panel" aria-label="초대">
          <h3 className="fm-panel-head">초대</h3>
          <p className="fm-row-sub">코드 <strong className="num">{v.room.code}</strong></p>
          <button type="button" className="btn btn-ghost" onClick={() => { void navigator.clipboard?.writeText(inviteUrl) }}>초대 링크 복사</button>
        </section>
      )}
      {!v.member && v.room.status !== 'closed' && (
        <button type="button" className="btn btn-primary" disabled={room.busy} onClick={() => room.join()}>들어가기</button>
      )}
      {v.member && (
        <button type="button" className="btn btn-ghost" onClick={async () => { if (await room.leave()) navigate('/multi') }}>방 나가기</button>
      )}
    </div>
  )
}
