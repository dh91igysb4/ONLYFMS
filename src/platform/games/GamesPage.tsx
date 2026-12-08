import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { rpc } from '../../lib/api.ts'
import { kstDate } from '../../shared/kst.ts'
import { now } from '../../lib/serverTime.ts'
import { games, multis } from '../../games/index.ts'
import type { Manifest } from '../../games/types.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { UpcomingContests } from './UpcomingContests.tsx'
import { gameSections } from './sections.ts'
import { PRACTICE_NAME, TIME_ATTACK_NAME } from '../multi/names.ts'

type DailyRow = { user_id: string; score: number }
type Status = { kind: 'loading' } | { kind: 'done'; score: number } | { kind: 'todo' } | { kind: 'error' }

function statusText(s: Status | undefined): string {
  if (!s || s.kind === 'loading') return '확인 중…'
  if (s.kind === 'done') return `오늘 ${s.score}점`
  if (s.kind === 'todo') return '아직 안 풀었습니다'
  return '오늘 기록을 불러오지 못했습니다'
}

export function GamesPage() {
  const { profile } = useAuth()
  const visible = games.filter((g) => !g.manifest.hidden || profile?.is_admin)
  const [status, setStatus] = useState<Record<string, Status>>({})
  // 멀티 게임은 혼자 기록 겨루기(manifest multi.timeAttack)나 혼자 연습(multi.practice)이 있을 때만 게임 탭에 (방은 멀티 탭)
  const visibleSolo = multis.filter((x) => (x.manifest.multi?.timeAttack || x.manifest.multi?.practice) && (!x.manifest.hidden || profile?.is_admin))
  // 지속형 게임(펨타듀 밸리)은 게임 탭에 두지 않는다. 들어가는 길은 위 막대 「밸리」 버튼과 메인 미리보기
  const sections = gameSections(visible.map((g) => g.manifest), [], visibleSolo.map((x) => x.manifest))

  useEffect(() => {
    let alive = true
    const today = kstDate(now()) // 서버 시계 기준 (브라우저 시계가 틀려도 같은 날짜)
    for (const g of games.filter((x) => (!x.manifest.hidden || profile?.is_admin) && x.manifest.modes.daily)) {
      rpc<DailyRow[] | null>('lb_daily', { p_day: today, p_game: g.manifest.id })
        .then((rows) => {
          const mine = (rows ?? []).find((r) => r.user_id === profile?.id)
          return mine ? ({ kind: 'done', score: mine.score } as Status) : ({ kind: 'todo' } as Status)
        })
        .catch(() => ({ kind: 'error' }) as Status)
        .then((st) => {
          if (alive) setStatus((prev) => ({ ...prev, [g.manifest.id]: st }))
        })
    }
    return () => { alive = false }
  }, [profile?.id, profile?.is_admin])

  return (
    <div className="stack">
      <h2 className="page-title sr-only">게임 목록</h2>
      {/* 넓은 화면: 왼쪽 게임 구역, 오른쪽 좁은 열에 대회 */}
      <div className="split split-aside">
        <UpcomingContests />
        {/* 주제별 구역(manifest topic)마다 판 하나: 넓은 화면은 좌우 두 칸, 본문 칸이 충분히 넓으면 3단(게임이 많은 구역이 2칸),
            휴대폰은 위아래. 3단 기준은 theme.css .games-sections 컨테이너 쿼리 */}
        <div className="split-main games-sections">
          <div className="split split-even">
            {sections.length === 0 && <p className="muted">아직 열린 게임이 없습니다</p>}
            {sections.map((sec) => (
              <section key={sec.key} className={sec.wide ? 'fm-panel games-sec-wide' : 'fm-panel'} aria-label={sec.title}>
                <h3 className="fm-panel-head">{sec.title}</h3>
                <div className="games-rows">
                  {sec.games.map((m) => <GameRow key={m.id} m={m} status={status[m.id]} />)}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** 게임 한 줄(이름만, 설명 없음): 자유 플레이만 있는 게임은 줄 전체가 링크, 데일리 게임은 오른쪽에 데일리·자유 버튼 */
function GameRow({ m, status }: { m: Manifest; status: Status | undefined }) {
  if (m.category === 'multi') {
    const ta = !!m.multi?.timeAttack
    const label = `${m.name} ${ta ? TIME_ATTACK_NAME : PRACTICE_NAME}`
    return (
      <Link to={`/play/${m.id}/${ta ? 'time-attack' : 'practice'}`} className="fm-row" aria-label={label}>
        <span className="fm-row-main">
          <span className="fm-row-title">{label}</span>
        </span>
        <span className="fm-row-go" aria-hidden="true">›</span>
      </Link>
    )
  }
  if (!m.modes.daily && m.modes.free) {
    return (
      <Link to={`/play/${m.id}/free`} className="fm-row" aria-label={m.name}>
        <span className="fm-row-main">
          <span className="fm-row-title">{m.name}</span>
        </span>
        <span className="fm-row-go" aria-hidden="true">›</span>
      </Link>
    )
  }
  return (
    <div className="fm-row" role="group" aria-label={m.name}>
      <span className="fm-row-main">
        <span className="fm-row-title">{m.name}</span>
        {m.modes.daily && <span className="fm-row-sub"><span className="games-status">{statusText(status)}</span></span>}
      </span>
      <span className="fm-row-actions">
        {m.modes.daily && <Link className="btn btn-primary btn-sm" to={`/play/${m.id}/daily`} aria-label={`${m.name} 데일리`}>데일리</Link>}
        {m.modes.free && <Link className="btn btn-ghost btn-sm" to={`/play/${m.id}/free`} aria-label={`${m.name} 자유 플레이`}>자유</Link>}
      </span>
    </div>
  )
}
