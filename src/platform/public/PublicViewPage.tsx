// 로그인 없는 보기 전용 화면(/view/:game). 앱 껍데기·인증 가드 밖이다.
// manifest `publicView`가 있고 숨김이 아닌 게임만 연다(화면은 `getPublicView`).
// 들어가기 전에 방명록에 이름을 남긴다(RPC log_public_visit). 그 밖에는 서버를 부르지 않는다.
import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { getGame } from '../../games/index.ts'
import { getPublicView } from '../../games/ui.ts'
import { ApiError, errorMessage } from '../../lib/api.ts'
import { logVisit, saveName, savedName, VISIT_NAME_MAX } from './visits.ts'
import './public.css'

export function PublicViewPage() {
  const { game = '' } = useParams()
  const m = getGame(game)?.manifest
  const View = m && m.publicView && !m.hidden ? getPublicView(game) : undefined
  const [name, setName] = useState(savedName)
  const [entered, setEntered] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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

  const enter = async (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) {
      setError(errorMessage('visit_name_invalid'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await logVisit(game, n)
      saveName(n)
      setEntered(true)
    } catch (err) {
      setError(errorMessage(err instanceof ApiError ? err.code : 'network'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="pv">
      <h1 className="pv-title">{m.name}</h1>
      {entered ? (
        <View />
      ) : (
        <form className="pv-gate card" onSubmit={enter}>
          <p className="pv-lead">방명록에 이름을 남기고 들어가 주세요.</p>
          <label className="pv-field">
            이름
            <input
              className="input"
              value={name}
              maxLength={VISIT_NAME_MAX}
              autoFocus
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {error && <p role="alert" className="form-error">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            들어가기
          </button>
        </form>
      )}
    </main>
  )
}
