import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getMulti } from '../../games/index.ts'
import { getMultiComponent, type TimeAttackBoard, type TimeAttackGhost, type TimeAttackResult } from '../../games/ui.ts'
import { rpc } from '../../lib/api.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useGameScreen } from '../games/useGameScreen.ts'

type RawBoard = { courses?: { course: string; top?: { handle: string; ticks: number; ghost?: boolean }[]; mine?: number | null; mine_ghost?: boolean }[] }

/**
 * 혼자 타임어택 = 스피드 개인전(멀티 설계 §2.4). 완주 기록·고스트는 RPC submit_time, 코스별 1위·내 기록은 time_attack_board,
 * 고스트 내려받기는 time_attack_ghost(2026-12-03).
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
  const [board, setBoard] = useState<TimeAttackBoard>([])
  useGameScreen(!!Race)

  const loadBoard = useCallback(async () => {
    try {
      const r = await rpc<RawBoard | null>('time_attack_board', { p_game: game })
      setBoard((r?.courses ?? []).map((c) => ({ course: c.course, top: c.top?.[0] ?? null, mine: c.mine ?? null, mineGhost: c.mine_ghost === true })))
    } catch {
      // 기록판은 없어도 달릴 수 있다
    }
  }, [game])
  useEffect(() => { if (mod) void loadBoard() }, [mod, loadBoard])

  const submitTime = useCallback(async (course: string, rev: number, ticks: number, ghost?: string): Promise<TimeAttackResult | null> => {
    try {
      const r = await rpc<TimeAttackResult | null>('submit_time', {
        p_game: game, p_course: course, p_course_rev: rev, p_ticks: ticks, p_version: version, ...(ghost ? { p_ghost: ghost } : {}),
      })
      void loadBoard()
      return r
    } catch {
      return null
    }
  }, [game, version, loadBoard])

  const loadGhost = useCallback(async (course: string, who: 'top' | 'mine'): Promise<TimeAttackGhost | null> => {
    try {
      const r = await rpc<{ handle: string; ticks: number; ghost: string } | null>('time_attack_ghost', { p_game: game, p_course: course, p_who: who })
      return r && typeof r.ghost === 'string' ? { handle: r.handle, ticks: r.ticks, data: r.ghost } : null
    } catch {
      return null
    }
  }, [game])

  if (!mod || !Race) {
    return (
      <div className="stack">
        <p className="muted">없는 게임입니다</p>
        <Link to="/games">게임 목록으로</Link>
      </div>
    )
  }
  return <Race key={game} gameId={game} mode="practice" onExit={() => navigate('/games')} submitTime={submitTime} board={board} loadGhost={loadGhost} />
}
