// 로그인 없는 보기 전용 화면(/view/:game). 앱 껍데기·인증 가드 밖이고 서버를 부르지 않는다.
// manifest `publicView`가 있고 숨김이 아닌 게임만 연다(화면은 `getPublicView`).
import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { getGame } from '../../games/index.ts'
import { getPublicView } from '../../games/ui.ts'
import './public.css'

export function PublicViewPage() {
  const { game = '' } = useParams()
  const m = getGame(game)?.manifest
  const View = m && m.publicView && !m.hidden ? getPublicView(game) : undefined

  useEffect(() => {
    if (!View || !m) return
    const before = document.title
    document.title = m.name
    return () => {
      document.title = before
    }
  }, [View, m])

  if (!View || !m) {
    return (
      <main className="pv">
        <p className="muted">찾을 수 없는 화면입니다.</p>
      </main>
    )
  }
  return (
    <main className="pv">
      <h1 className="pv-title">{m.name}</h1>
      <View />
    </main>
  )
}
