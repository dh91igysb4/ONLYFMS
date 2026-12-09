import { Link, useNavigate, useParams } from 'react-router-dom'
import { getMulti } from '../../games/index.ts'
import { getMultiComponent } from '../../games/ui.ts'
import { useAuth } from '../auth/AuthProvider.tsx'
import { useGameScreen } from '../games/useGameScreen.ts'

/**
 * 멀티 게임 혼자 연습(manifest `multi.practice`, 펨트랩 설계 §8): 서버 없이 게임 화면을 `mode: 'practice'`로 띄운다.
 * 기록·골드 없음. 숨김 게임은 관리자에게만.
 */
export function MultiPracticePage() {
  const { game = '' } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const found = getMulti(game)
  const mod = found && found.manifest.multi?.practice && (!found.manifest.hidden || !!profile?.is_admin) ? found : undefined
  const Screen = mod ? getMultiComponent(game) : undefined
  useGameScreen(!!Screen)
  if (!mod || !Screen) {
    return (
      <div className="stack">
        <p className="muted">없는 게임입니다</p>
        <Link to="/games">게임 목록으로</Link>
      </div>
    )
  }
  return <Screen key={game} gameId={game} mode="practice" onExit={() => navigate('/games')} />
}
