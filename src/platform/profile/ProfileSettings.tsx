import { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AppearanceSettings } from './AppearanceSettings.tsx'
import './settings.css'

const GameSettings = lazy(() => import('./GameSettings.tsx'))

export function ProfileSettings() {
  const [params, update] = useSearchParams()
  const games = params.get('section') === 'games'
  function choose(next: boolean) {
    const query = new URLSearchParams(params)
    if (next) query.set('section', 'games')
    else query.delete('section')
    update(query, { replace: true })
  }
  return <>
    <div role="group" aria-label="설정 분류" className="ps-nav">
      <button type="button" aria-pressed={!games} onClick={() => choose(false)}>화면 설정</button>
      <button type="button" aria-pressed={games} onClick={() => choose(true)}>게임 설정</button>
    </div>
    {games ? <Suspense fallback={<p role="status">게임 설정 불러오는 중…</p>}><GameSettings /></Suspense> : <AppearanceSettings />}
  </>
}
