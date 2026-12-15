// /admin "방명록" 섹션: 로그인 없는 공개 보기(/view/:game)에 들어온 사람이 남긴 이름. 서버 함수가 관리자인지 확인한다.
import { useEffect, useState } from 'react'
import { ApiError, errorMessage } from '../../lib/api.ts'
import { games } from '../../games/index.ts'
import { adminVisits, type VisitRow } from './visits.ts'
import '../wallet/wallet.css'

const kst = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso))

export function AdminVisitsSection() {
  const [rows, setRows] = useState<VisitRow[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    adminVisits()
      .then((r) => alive && setRows(r))
      .catch((e) => alive && setError(errorMessage(e instanceof ApiError ? e.code : 'network')))
    return () => {
      alive = false
    }
  }, [])

  return (
    <section className="stack" aria-labelledby="admin-visits-title">
      <h3 className="section-title" id="admin-visits-title">방명록</h3>
      {error && <p className="form-error" role="alert">{error}</p>}
      {rows === null && !error && <p className="muted" role="status">불러오는 중…</p>}
      {rows !== null && rows.length === 0 && <p className="muted">아직 남긴 이름이 없습니다</p>}
      {rows !== null && rows.length > 0 && (
        <div className="admin-gold-wrap">
          <table className="admin-gold-table">
            <thead>
              <tr><th scope="col">시각</th><th scope="col">이름</th><th scope="col">화면</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.created_at}-${i}`}>
                  <td>{kst(r.created_at)}</td>
                  <td>{r.name}</td>
                  <td>{games.find((g) => g.manifest.id === r.game_id)?.manifest.name ?? r.game_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
