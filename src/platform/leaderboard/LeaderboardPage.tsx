import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage, rpc } from '../../lib/api.ts'
import { games, getGame } from '../../games/index.ts'
import { now } from '../../lib/serverTime.ts'
import { kstDate, kstWeekStart } from '../../shared/kst.ts'
import { formatFreeScore } from '../games/score.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { DuelBoard } from './DuelBoard.tsx'
import { TimeAttackBoard } from './TimeAttackBoard.tsx'
import { LbPanel, LbTable } from './LbTable.tsx'
import './leaderboard.css'

type Tab = 'daily' | 'week' | 'all' | 'contests' | 'free' | 'duel' | 'time'
const TABS: { id: Tab; label: string }[] = [
  { id: 'daily', label: '오늘' },
  { id: 'week', label: '주간' },
  { id: 'all', label: '전체' },
  { id: 'contests', label: '대회' },
  { id: 'free', label: '자유 플레이' },
  { id: 'duel', label: '대전' },
  { id: 'time', label: '개인전' },
]

type ScoreRow = { rank: number; user_id: string; handle: string; score: number; action_count: number; finished_at: string | null }
type ContestsData = {
  contests: { contest_id: string; title: string; ends_at: string; podium: { handle: string; score: number }[] }[]
  totals: { user_id: string; handle: string; total: number }[]
}
type FreeRow = { user_id: string; handle: string; plays: number; wins: number; win_rate: number; current_streak: number; best_streak: number | null; avg_score: number; best_score: number }
type Sort = 'wins' | 'rate' | 'plays' | 'best'
type Data = { tab: Tab; rows: ScoreRow[] | FreeRow[] | ContestsData }

export const pct = (r: number) => `${Math.round(r * 1000) / 10}%`

function sortFree(rows: FreeRow[], s: Sort): FreeRow[] {
  const by = {
    wins: (a: FreeRow, b: FreeRow) => b.wins - a.wins || b.win_rate - a.win_rate,
    rate: (a: FreeRow, b: FreeRow) => b.win_rate - a.win_rate || b.wins - a.wins,
    plays: (a: FreeRow, b: FreeRow) => b.plays - a.plays || b.wins - a.wins,
    best: (a: FreeRow, b: FreeRow) => b.best_score - a.best_score || b.avg_score - a.avg_score || b.plays - a.plays,
  }[s]
  return [...rows].sort(by)
}

function Handle({ handle }: { handle: string }) {
  return <Link to={`/u/${handle}`}>{handle}</Link>
}

const SORTS: [Sort, string][] = [['wins', '정답 수'], ['rate', '정답률'], ['plays', '플레이 수'], ['best', '최고 점수']]
const SORT_COLUMN: Record<Sort, string> = { wins: '정답', rate: '정답률', plays: '플레이', best: '최고' }

/** 점수 게임(freeStats 'score')은 최고 점수 순으로 고정한다 */
const isScoreGame = (id: string) => !!id && getGame(id)?.manifest.freeStats === 'score'
const defaultSortFor = (id: string): Sort => (isScoreGame(id) ? 'best' : 'wins')

export function LeaderboardPage() {
  const { profile } = useAuth()
  const myId = profile?.id
  const [tab, setTab] = useState<Tab>('daily')
  const [game, setGame] = useState('')
  const [sort, setSort] = useState<Sort>('wins')
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const visible = games.filter((g) => !g.manifest.hidden || profile?.is_admin)

  useEffect(() => {
    if (tab === 'duel' || tab === 'time') return
    let alive = true
    setError(null)
    setData(null)
    const today = kstDate(now())
    const p_game = game || null
    const call = async (): Promise<Data['rows']> => {
      switch (tab) {
        case 'daily': return rpc<ScoreRow[]>('lb_daily', { p_day: today, p_game })
        case 'week': return rpc<ScoreRow[]>('lb_range', { p_from: kstWeekStart(today), p_to: today, p_game })
        case 'all': return rpc<ScoreRow[]>('lb_range', { p_from: '2000-01-01', p_to: today, p_game })
        case 'contests': return rpc<ContestsData>('lb_contests', { p_from: '2000-01-01', p_to: today })
        case 'free': return rpc<FreeRow[]>('lb_free', { p_game })
      }
    }
    call()
      .then((rows) => { if (alive) setData({ tab, rows }) })
      .catch((e) => { if (alive) setError(errorMessage(e instanceof ApiError ? e.code : 'network')) })
    return () => { alive = false }
  }, [tab, game, attempt])

  const ready = data && data.tab === tab ? data.rows : null
  const tabLabel = TABS.find((t) => t.id === tab)!.label
  const panelTitle = `${tabLabel} · ${game ? (getGame(game)?.manifest.name ?? game) : '전체 합계'}`
  const freeRows = useMemo(() => (tab === 'free' && Array.isArray(ready) ? sortFree(ready as FreeRow[], sort) : []), [tab, ready, sort])

  return (
    <div className="stack lb-page">
      <h2 className="page-title sr-only">순위</h2>
      <div className="fm-tabs" role="tablist" aria-label="기간">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab !== 'contests' && tab !== 'duel' && tab !== 'time' && (
        <div className="lb-filters">
          <span className="lb-pill">
            <select aria-label="게임" value={game} onChange={(e) => { setGame(e.target.value); setSort(defaultSortFor(e.target.value)) }}>
              <option value="">전체 합계</option>
              {visible.map((g) => <option key={g.manifest.id} value={g.manifest.id}>{g.manifest.name}</option>)}
            </select>
          </span>
          {tab === 'free' && !isScoreGame(game) && (
            <span className="lb-pill">
              <select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.filter(([id]) => game || id !== 'best').map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </span>
          )}
        </div>
      )}
      {tab === 'duel' && <DuelBoard />}
      {tab === 'time' && <TimeAttackBoard />}
      {tab !== 'duel' && tab !== 'time' && error && (
        <div className="stack" role="alert">
          <p className="form-error">{error}</p>
          <button className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>
        </div>
      )}
      {tab !== 'duel' && tab !== 'time' && !error && !ready && <p className="page-note" role="status">불러오는 중…</p>}
      {tab !== 'duel' && tab !== 'time' && !error && ready && (tab === 'daily' || tab === 'week' || tab === 'all') && (
        (ready as ScoreRow[]).length === 0 ? <p className="muted">아직 기록이 없습니다</p> : (
          <LbPanel title={panelTitle} count={(ready as ScoreRow[]).length}>
            <LbTable
              cols={[{ label: '순위', rank: true }, { label: '아이디' }, { label: '점수', num: true, sorted: true }, { label: '행동', num: true }]}
              rows={(ready as ScoreRow[]).map((r) => ({
                id: r.user_id, top: r.rank <= 3, me: r.user_id === myId,
                cells: [r.rank, <Handle handle={r.handle} />, r.score, r.action_count],
              }))}
            />
          </LbPanel>
        )
      )}
      {!error && ready && tab === 'contests' && <ContestsView data={ready as ContestsData} myId={myId} />}
      {!error && ready && tab === 'free' && (
        freeRows.length === 0 ? <p className="muted">아직 기록이 없습니다</p> : (
          <LbPanel title={panelTitle} count={freeRows.length}>
            {isScoreGame(game) && getGame(game)?.manifest.freeBestOnly ? (
              <LbTable
                cols={[{ label: '순위', rank: true }, { label: '아이디' }, { label: '최고', num: true, sorted: true }]}
                rows={freeRows.map((r, i) => ({
                  id: r.user_id, top: i < 3, me: r.user_id === myId,
                  cells: [i + 1, <Handle handle={r.handle} />, formatFreeScore(game, r.best_score)],
                }))}
              />
            ) : isScoreGame(game) ? (
              <LbTable
                cols={[{ label: '아이디' }, { label: '플레이', num: true }, { label: '평균', num: true }, { label: '최고', num: true, sorted: true }]}
                rows={freeRows.map((r, i) => ({
                  id: r.user_id, top: i < 3, me: r.user_id === myId,
                  cells: [<Handle handle={r.handle} />, r.plays, formatFreeScore(game, r.avg_score), formatFreeScore(game, r.best_score)],
                }))}
              />
            ) : (
              <LbTable
                cols={[
                  { label: '아이디' },
                  ...(['플레이', '정답', '정답률', '평균', ...(game ? ['최고'] : [])].map((label) => ({ label, num: true, sorted: SORT_COLUMN[sort] === label }))),
                  ...(game ? [{ label: '연속', num: true }, { label: '최고 연속', num: true }] : []),
                ]}
                rows={freeRows.map((r, i) => ({
                  id: r.user_id, top: i < 3, me: r.user_id === myId,
                  cells: [
                    <Handle handle={r.handle} />, r.plays, r.wins, pct(r.win_rate), Math.round(r.avg_score * 10) / 10,
                    ...(game ? [r.best_score] : []),
                    ...(game ? [r.current_streak, r.best_streak ?? '-'] : []),
                  ],
                }))}
              />
            )}
          </LbPanel>
        )
      )}
    </div>
  )
}

function ContestsView({ data, myId }: { data: ContestsData; myId?: string }) {
  if (data.contests.length === 0 && data.totals.length === 0) return <p className="muted">아직 공식 대회 기록이 없습니다</p>
  return (
    <>
      <h3 className="section-title">공식 대회 시상대</h3>
      {data.contests.map((c) => (
        <LbPanel key={c.contest_id} title={<Link to={`/contests/${c.contest_id}`}>{c.title}</Link>}>
          <LbTable
            cols={[{ label: '순위', rank: true }, { label: '아이디' }, { label: '점수', num: true, sorted: true }]}
            rows={c.podium.map((p, i) => ({ id: p.handle, top: true, me: false, cells: [i + 1, <Handle handle={p.handle} />, p.score] }))}
          />
        </LbPanel>
      ))}
      <LbPanel title="누적 점수" count={data.totals.length}>
        <LbTable
          cols={[{ label: '순위', rank: true }, { label: '아이디' }, { label: '합계', num: true, sorted: true }]}
          rows={data.totals.map((t, i) => ({ id: t.user_id, top: i < 3, me: t.user_id === myId, cells: [i + 1, <Handle handle={t.handle} />, t.total] }))}
        />
      </LbPanel>
    </>
  )
}
