import { Link, useNavigate, useParams } from 'react-router-dom'
import { getMulti } from '../../games/index.ts'
import { getMultiComponent } from '../../games/ui.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useGameScreen } from '../games/useGameScreen.ts'

/** 혼자 타임어택(멀티 설계 §2.4). 숨김 게임은 관리자에게만 */
export function TimeAttackPage() {
  const { game = '' } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const found = getMulti(game)
  const mod = found && (!found.manifest.hidden || !!profile?.is_admin) ? found : undefined
  const Race = mod ? getMultiComponent(game) : undefined
  useGameScreen(!!Race)
  if (!mod || !Race) {
    return (
      <div className="stack">
        <p className="muted">없는 게임이에요</p>
        <Link to="/multi">멀티로</Link>
      </div>
    )
  }
  return <Race key={game} gameId={game} mode="practice" onExit={() => navigate('/multi')} />
}
