import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage, rpc } from '../../lib/api.ts'
import { multis } from '../../games/index.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { TIME_ATTACK_NAME } from '../multi/names.ts'
import { clock } from '../world/hallOfFame.ts'
import { LbPanel, LbTable } from './LbTable.tsx'

type Row = { rank: number; user_id: string; handle: string; ticks: number; updated_at: string }

/**
 * 순위 탭 "개인전"(사용자 요청 2026-12-03): 스피드 개인전 맵별 기록, RPC lb_time_attack(상위 100).
 * 게임별 분기 없이 manifest multi.timeAttack(맵 목록·틱 빈도)만 본다.
 */
export function TimeAttackBoard() {
  const { profile } = useAuth()
  const visible = multis.filter((m) => m.manifest.multi?.timeAttack && (!m.manifest.hidden || profile?.is_admin))
  const [game, setGame] = useState(visible[0]?.manifest.id ?? '')
  const ta = visible.find((m) => m.manifest.id === game)?.manifest.multi?.timeAttack
  const [course, setCourse] = useState(ta?.courses[0]?.key ?? '')
  const [data, setData] = useState<{ key: string; rows: Row[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = `${game}:${course}`

  useEffect(() => {
    if (!game || !course) return
    let alive = true
    setError(null)
    rpc<Row[]>('lb_time_attack', { p_game: game, p_course: course })
      .then((r) => { if (alive) setData({ key, rows: r ?? [] }) })
      .catch((e) => { if (alive) setError(errorMessage(e instanceof ApiError ? e.code : 'network')) })
    return () => { alive = false }
  }, [game, course, key, attempt])

  if (visible.length === 0 || !ta) return <p className="muted">{TIME_ATTACK_NAME} 게임이 없습니다</p>
  const rows = data?.key === key ? data.rows : null
  const name = visible.find((m) => m.manifest.id === game)?.manifest.name ?? game
  const courseName = ta.courses.find((c) => c.key === course)?.label ?? course

  return (
    <>
      <div className="lb-filters">
        {visible.length > 1 && (
          <span className="lb-pill">
            <select aria-label="게임" value={game} onChange={(e) => {
              const next = visible.find((m) => m.manifest.id === e.target.value)?.manifest.multi?.timeAttack
              setGame(e.target.value)
              setCourse(next?.courses[0]?.key ?? '')
            }}>
              {visible.map((m) => <option key={m.manifest.id} value={m.manifest.id}>{m.manifest.name}</option>)}
            </select>
          </span>
        )}
        <span className="lb-pill">
          <select aria-label="맵" value={course} onChange={(e) => setCourse(e.target.value)}>
            {ta.courses.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </span>
      </div>
      {error && (
        <div className="stack" role="alert">
          <p className="form-error">{error}</p>
          <button className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>다시 시도</button>
        </div>
      )}
      {!error && !rows && <p className="page-note" role="status">불러오는 중…</p>}
      {!error && rows && rows.length === 0 && <p className="muted">아직 기록이 없습니다</p>}
      {!error && rows && rows.length > 0 && (
        <LbPanel title={`${TIME_ATTACK_NAME} · ${name} · ${courseName}`} count={rows.length}>
          <LbTable
            cols={[{ label: '순위', rank: true }, { label: '아이디' }, { label: '기록', num: true, sorted: true }]}
            rows={rows.map((r) => ({
              id: r.user_id, top: r.rank <= 3, me: r.user_id === profile?.id,
              cells: [r.rank, <Link to={`/u/${r.handle}`}>{r.handle}</Link>, clock(r.ticks / ta.tickHz)],
            }))}
          />
        </LbPanel>
      )}
    </>
  )
}
