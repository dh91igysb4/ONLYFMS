import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getMulti } from '../../games/index.ts'
import { getMultiComponent, type TimeAttackResult } from '../../games/ui.ts'
import { rpc } from '../../lib/api.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useGameScreen } from '../games/useGameScreen.ts'

type Board = { course: string; top: { handle: string; ticks: number } | null; mine: number | null }[]
type RawBoard = { courses?: { course: string; top?: { handle: string; ticks: number }[]; mine?: number | null }[] }

/**
 * 혼자 타임어택(멀티 설계 §2.4). 완주 기록은 RPC submit_time, 코스별 1위·내 기록은 time_attack_board.
 * 숨김 게임은 관리자에게만.
 */
export function TimeAttackPage() {
  const { game = '' } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const found = getMulti(game)
  const mod = found && (!found.manifest.hidden || !!profile?.is_admin) ? found : undefined
  const Race = mod ? getMultiComponent(game) : undefined
  const version = mod?.logic.version ?? 0
  const [board, setBoard] = useState<Board>([])
  useGameScreen(!!Race)

  const loadBoard = useCallback(async () => {
    try {
      const r = await rpc<RawBoard | null>('time_attack_board', { p_game: game })
      setBoard((r?.courses ?? []).map((c) => ({ course: c.course, top: c.top?.[0] ?? null, mine: c.mine ?? null })))
    } catch {
      // 기록판은 없어도 달릴 수 있다
    }
  }, [game])
  useEffect(() => { if (mod) void loadBoard() }, [mod, loadBoard])

  const submitTime = useCallback(async (course: string, rev: number, ticks: number): Promise<TimeAttackResult | null> => {
    try {
      const r = await rpc<TimeAttackResult | null>('submit_time', { p_game: game, p_course: course, p_course_rev: rev, p_ticks: ticks, p_version: version })
      void loadBoard()
      return r
    } catch {
      return null
    }
  }, [game, version, loadBoard])

  if (!mod || !Race) {
    return (
      <div className="stack">
        <p className="muted">없는 게임이에요</p>
        <Link to="/multi">멀티로</Link>
      </div>
    )
  }
  return <Race key={game} gameId={game} mode="practice" onExit={() => navigate('/multi')} submitTime={submitTime} board={board} />
}
