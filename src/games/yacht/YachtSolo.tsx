import { useState } from 'react'
import type { DuelSoloProps } from '../ui.ts'
import { Game } from './Game.tsx'
import type { YAction } from './logic.ts'
import { CATEGORIES, total } from './scoring.ts'
import { freshSolo, playSolo, soloComplete } from './solo.ts'

function readBest(key: string) {
  try {
    const value = localStorage.getItem(key)
    const score = Number(value)
    if (value !== null && Number.isSafeInteger(score) && score >= 0) return score
  } catch { /* 저장소 접근이 차단된 경우에도 플레이 가능 */ }
  return null
}

export function YachtSolo({ playerId, onExit }: DuelSoloProps) {
  const key = 'onlyfms.yacht.best.' + playerId
  const [view, setView] = useState(freshSolo)
  const [best, setBest] = useState(() => readBest(key))
  const [record, setRecord] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const finished = soloComplete(view)
  const filled = Object.keys(view.sheets[0]).length
  const playing = !finished && (filled > 0 || view.rolls > 0)
  const score = total(view.sheets[0], view.bonus[0])

  function act(action: YAction) {
    if (finished) return
    const next = playSolo(view, action, Math.random)
    setView(next)
    if (!soloComplete(next)) return
    const points = total(next.sheets[0], next.bonus[0])
    const previous = Math.max(best ?? -1, readBest(key) ?? -1)
    setBest(Math.max(previous, points))
    if (points <= previous) return
    setRecord(true)
    try {
      localStorage.setItem(key, String(points))
    } catch {
      setUnsaved(true)
    }
  }

  function restart() {
    if (playing && !window.confirm('이번 판의 점수를 지우고 처음부터 다시 시작하시겠습니까?')) return
    setView(freshSolo())
    setRecord(false)
  }

  return (
    <section className="yacht-solo" aria-label="요트 다이스 솔로">
      <div className="yacht-nav">
        <button type="button" onClick={() => {
          if (!playing || window.confirm('이번 판의 점수는 저장되지 않습니다. 대전 화면으로 돌아가시겠습니까?')) onExit()
        }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7" /></svg>대전
        </button>
        <h2>요트 다이스 <span>솔로</span></h2>
        <button type="button" onClick={restart} disabled={!playing} aria-label="처음부터 다시 시작">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5v6h6M4 11a8 8 0 1 1 2 7" /></svg>
        </button>
      </div>
      <Game
        solo={{ onReplay: restart }}
        view={view} onAction={(action) => act(action as YAction)} finished={finished}
        mySeat={0} toMove={finished ? null : 0} busy={false} error={null} names={['점수', '']}
        header={
          <>
            <div className="yacht-stats" role="status">
              <div>
                {finished ? <strong className="yacht-record">{record ? '최고 기록!' : '게임 완료'}</strong> :
                  <><span>라운드</span><strong>{filled + 1} <small>/ {CATEGORIES.length}</small></strong></>}
              </div>
              <div><span>{finished ? '최종 점수' : '현재 점수'}</span><strong>{score}<small>점</small></strong></div>
              <div><span>이 기기 최고</span><strong className="yacht-record">{best ?? '–'}{best !== null && <small>점</small>}</strong></div>
            </div>
            {unsaved && <p className="muted yacht-hint">브라우저 저장이 차단되어 이 화면에서만 기록이 유지됩니다.</p>}
          </>
        }
      />
    </section>
  )
}
