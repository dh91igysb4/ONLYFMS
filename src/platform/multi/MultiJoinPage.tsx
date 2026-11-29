import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, multi, multiErrorMessage } from '../../lib/api.ts'

/** 초대 링크(/multi/join/:code): 방에 들어가 방 화면으로 옮긴다 */
export function MultiJoinPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    multi({ action: 'join', code })
      .then((v) => { if (alive) navigate(`/multi/${v.room.id}`, { replace: true }) })
      .catch((e) => { if (alive) setError(multiErrorMessage(e instanceof ApiError ? e.code : 'network')) })
    return () => { alive = false }
  }, [code, navigate])
  if (!error) return <p className="muted" role="status">방에 들어가는 중…</p>
  return (
    <div className="stack">
      <p className="form-error" role="alert">{error}</p>
      <Link to="/multi">멀티로</Link>
    </div>
  )
}
