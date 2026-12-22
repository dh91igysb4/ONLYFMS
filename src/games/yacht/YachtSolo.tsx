import { useEffect, useState } from 'react'
import { useAuth } from '../../platform/auth/AuthProvider.tsx'
import type { GameProps } from '../ui.ts'
import { Game } from './Game.tsx'
import type { YState } from './logic.ts'
import { CATEGORIES, total } from './scoring.ts'

function readBest(key: string) {
  try {
    const value = localStorage.getItem(key)
    const score = Number(value)
    if (value !== null && Number.isSafeInteger(score) && score >= 0) return score
  } catch { /* 저장소 접근이 차단된 경우에도 플레이 가능 */ }
  return null
}

// 기존 기기 기록은 표시용으로만 유지한다. 서버 기록은 공용 PlayRunner가 완주 시 제출한다.
function SoloStats({ playerId, view, final }: { playerId: string; view: YState; final: number | null }) {
  const key = 'onlyfms.yacht.best.' + playerId
  const [previous] = useState(() => readBest(key))
  const [unsaved, setUnsaved] = useState(false)
  const record = final !== null && final > (previous ?? -1)
  const best = record ? final : previous
  useEffect(() => {
    if (final === null || final <= (readBest(key) ?? -1)) return
    try {
      localStorage.setItem(key, String(final))
    } catch {
      setUnsaved(true)
    }
  }, [key, final])

  return (
    <>
      <div className="yacht-stats" role="status">
        <div>
          {final !== null ? <strong className="yacht-record">{record ? '최고 기록!' : '게임 완료'}</strong> :
            <><span>라운드</span><strong>{Object.keys(view.sheets[0]).length + 1} <small>/ {CATEGORIES.length}</small></strong></>}
        </div>
        <div><span>{final !== null ? '최종 점수' : '현재 점수'}</span><strong>{final ?? total(view.sheets[0], view.bonus[0])}<small>점</small></strong></div>
        <div><span>이 기기 최고</span><strong className="yacht-record">{best ?? '–'}{best !== null && <small>점</small>}</strong></div>
      </div>
      {unsaved && <p className="muted yacht-hint">이 기기에 최고 점수를 저장할 수 없습니다.</p>}
    </>
  )
}

export function YachtSolo({ publicState, finished, score, onAction, busy, error }: GameProps) {
  const { profile } = useAuth()
  const view = publicState as YState
  return (
    <section className="yacht-solo" aria-label="요트 다이스 자유 플레이">
      <Game
        solo view={view} onAction={onAction} finished={finished}
        mySeat={0} toMove={finished ? null : 0} busy={busy} error={error} names={['점수', '']}
        header={profile && <SoloStats key={profile.id} playerId={profile.id} view={view} final={finished ? score : null} />}
      />
    </section>
  )
}
