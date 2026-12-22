import { Suspense } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getDuel } from '../../games/index.ts'
import { getDuelSoloComponent } from '../../games/ui.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { Loading } from '../auth/Guard.tsx'
import { useGameScreen } from '../games/useGameScreen.ts'

/** 혼자 점수를 내는 로컬 게임. 대국을 만들거나 결과를 서버에 보내지 않는다. */
export function DuelSoloPage() {
  const { game = '' } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const found = getDuel(game)
  const Solo = found && (!found.manifest.hidden || profile?.is_admin) ? getDuelSoloComponent(game) : undefined
  useGameScreen(!!profile && !!Solo)

  if (!profile || !Solo) {
    return (
      <div className="stack">
        <p className="muted">없는 게임입니다</p>
        <Link to="/duel">대전으로</Link>
      </div>
    )
  }
  return (
    <Suspense fallback={<Loading />}>
      <Solo key={`${game}:${profile.id}`} playerId={profile.id} onExit={() => navigate('/duel', { replace: true })} />
    </Suspense>
  )
}
