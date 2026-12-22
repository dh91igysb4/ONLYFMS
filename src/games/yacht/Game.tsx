import { Fragment, useEffect, useId, useState } from 'react'
import type { DuelGameProps } from '../ui.ts'
import type { YAction, YState } from './logic.ts'
import { allowed, CATEGORIES, scoreFor, total, type Category, type Sheet } from './scoring.ts'
import { PIPS } from './pips.ts'
import { useDiceTray } from './useDiceTray.ts'
import './yacht.css'

const LABEL: Record<Category, string> = {
  aces: '에이스',
  twos: '투',
  threes: '쓰리',
  fours: '포',
  fives: '파이브',
  sixes: '식스',
  choice: '초이스',
  threeKind: '3 오브 어 카인드',
  fourKind: '4 오브 어 카인드',
  fullHouse: '풀 하우스',
  smallStraight: '스몰 스트레이트',
  largeStraight: '라지 스트레이트',
  yacht: '요트',
}

const UPPER = CATEGORIES.slice(0, 6)
const upperSum = (s: Sheet) => UPPER.reduce((a, c) => a + (s[c] ?? 0), 0)

function Face({ value }: { value: number | null }) {
  return (
    <svg className="yacht-face" viewBox="0 0 60 60" aria-hidden="true">
      {value !== null && (PIPS[value] ?? []).map((p) => (
        <circle key={p} cx={15 + (p % 3) * 15} cy={15 + Math.floor(p / 3) * 15} r="5" className="yacht-pip" />
      ))}
    </svg>
  )
}

export function Game({ view, mySeat, toMove, finished, busy, error, onAction, names, header, footer, solo }: DuelGameProps & { solo?: boolean }) {
  const v = view as YState
  const turnKey = v.sheets.reduce((n, s) => n + Object.keys(s).length, 0)
  const seats = solo ? [0] : [0, 1]
  const graphicsId = useId()
  const [keptState, setKept] = useState<{ k: number; idx: number[] }>({ k: turnKey, idx: [] })
  // 솔로에서 같은 라운드를 재시작해도 이전 판의 고정을 물려받지 않는다.
  useEffect(() => {
    if (!v.rolls) setKept((old) => old.idx.length ? { k: turnKey, idx: [] } : old)
  }, [turnKey, v.rolls])
  const myTurn = !finished && mySeat !== null && toMove === mySeat && v.seat === mySeat
  // 내 차례에는 내가 고르는 값, 아니면(상대 차례·같은 화면의 상대 쪽) 서버가 알려 준 고정 자리
  const kept = myTurn ? (keptState.k === turnKey && v.rolls > 0 ? keptState.idx : []) : (v.rolls > 0 ? v.kept ?? [] : [])
  const tray = useDiceTray(v, turnKey, finished, kept)
  const last = v.last ?? null

  const mine = myTurn && !busy && !tray.rolling
  const rolled = v.rolls > 0
  const canKeep = mine && rolled && v.rolls < 3
  const canRoll = mine && v.rolls < 3 && kept.length < 5
  const can: Category[] = mine && rolled && mySeat !== null ? allowed(v.dice, v.sheets[mySeat]) : []

  function toggle(i: number) {
    if (!canKeep) return
    setKept({ k: turnKey, idx: kept.includes(i) ? kept.filter((x) => x !== i) : [...kept, i] })
  }

  function rollStatus() {
    if (finished) return '게임 종료'
    if (tray.rolling) return '굴리는 중…'
    if (!rolled) return '첫 굴림 전'
    if (!myTurn) return '굴림 결과'
    return v.rolls < 3 ? `고정 ${kept.length} / 5` : '마지막 굴림'
  }

  const slots = [0, 1, 2, 3, 4]
  return (
    <div className={solo ? 'yacht' : 'yacht yacht-match'}>
      {/* 넓은 화면: 왼쪽 조작 열(플랫폼 머리·주사위·굴리기), 오른쪽 점수표 */}
      <div className={tray.ready ? 'yacht-side yacht-3d' : 'yacht-side'}>
        {header && <div className="stack yacht-head">{header}</div>}
        <div className="yacht-tools">
          <span className="yacht-status" aria-live="polite">{rollStatus()}</span>
          <div className="yacht-mode" role="group" aria-label="그래픽">
            <span>그래픽</span>
            {['2D', '3D'].map((mode) => (
              <label key={mode}>
                <input type="radio" name={graphicsId} value={mode} checked={tray.use3D === (mode === '3D')}
                  onChange={() => tray.select(mode === '3D')} />
                <span>{mode}</span>
              </label>
            ))}
          </div>
        </div>
        {tray.failed && <p className="muted yacht-hint" role="status">3D 화면을 표시할 수 없어 2D로 전환했습니다.</p>}
        <div className={tray.ready ? 'yacht-felt' : ''}>
          <div className="yacht-dice" role="group" aria-label="주사위" aria-busy={tray.rolling}>
            {tray.ready && (
              <div className="yacht-rack" aria-hidden="true">
                {slots.map((i) => <span key={i} className={i < kept.length ? 'occupied' : ''} />)}
              </div>
            )}
            {tray.ready && <svg className="yacht-anchor" viewBox="0 0 136 28" aria-hidden="true">
              <path d="M1 14h46m42 0h46M68 8v16m-6-12h12m-17 4q1 6 11 8 10-2 11-8m-23 4 1-4 4 1m14 0 4-1 1 4" />
              <circle cx="68" cy="5" r="3" />
            </svg>}
            {tray.use3D && <canvas ref={tray.canvas} aria-hidden="true" />}
            {slots.map((i) => {
              const val = rolled ? v.dice[i] : null
              const on = kept.includes(i)
              return (
                <button
                  key={i}
                  type="button"
                  className={`yacht-die${on ? ' yacht-kept' : ''}`}
                  style={tray.ready ? { left: tray.spots[i].x + '%', top: tray.spots[i].y + '%' } : undefined}
                  aria-pressed={on}
                  aria-label={tray.rolling && !on ? '굴리는 중' : val === null ? '주사위, 아직 굴리지 않음' : `주사위 ${val}${on ? ', 고정됨' : ''}`}
                  disabled={!canKeep}
                  onClick={() => toggle(i)}
                >
                  {!tray.ready && <Face value={val} />}
                </button>
              )
            })}
          </div>
        </div>
        {(!solo || !finished) && (
          <button
            type="button"
            className="btn btn-primary yacht-roll"
            disabled={!canRoll}
            onClick={() => onAction({ type: 'roll', keep: v.rolls === 0 ? [] : [...kept].sort((a, b) => a - b) } satisfies YAction)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="4" />
              <path d="M8 8h.01M12 12h.01M16 16h.01" strokeWidth="3" />
            </svg>
            굴리기 ({v.rolls}/3)
          </button>
        )}
        {myTurn && <p className="muted yacht-hint">
          {!rolled ? '굴리면 점수표에 예상 점수가 표시됩니다.' :
            v.rolls === 3 ? '점수표에서 칸을 선택하면 해당 점수가 기록됩니다.' :
            kept.length === 5 ? '고정을 풀면 다시 굴릴 수 있습니다.' :
            tray.ready ? '누르면 위 칸에 고정되고 다시 누르면 풀립니다.' :
            '주사위를 고정한 뒤 다시 굴리거나 채점할 수 있습니다.'}
        </p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>

      <table className="yacht-sheet">
        <thead>
          <tr>
            <th scope="col">{solo ? '점수표' : <span className="yacht-vh">칸</span>}</th>
            {seats.map((s) => (
              <th key={s} scope="col" className={!finished && v.seat === s ? 'yacht-active' : ''} aria-current={!finished && v.seat === s ? 'true' : undefined}>
                {!solo && <span className="yacht-seat" aria-hidden="true">{s + 1}P</span>}{names[s]}
              </th>
            ))}
          </tr>
          {!solo && (
            <tr className="yacht-keys" aria-hidden="true">
              <th colSpan={3}>
                {['위 칸', '아래 칸'].map(group => (
                  <span key={group}>{group}<b>1P</b><b>2P</b></span>
                ))}
              </th>
            </tr>
          )}
        </thead>
        <tbody>
          {CATEGORIES.map((c, ci) => (
            <Fragment key={c}>
              <tr className={ci < 6 ? 'yacht-upper' : 'yacht-lower'}>
                <th scope="row">
                  {solo && ci < 6 && <Face value={ci + 1} />}
                  {LABEL[c]}
                </th>
                {seats.map((s) => {
                  const done = v.sheets[s][c]
                  if (done !== undefined) {
                    const isLast = last !== null && last.seat === s && last.category === c
                    return (
                      <td key={s} className={`yacht-done${isLast ? ' yacht-last' : ''}`} aria-current={isLast ? 'true' : undefined}>
                        {done}
                        {isLast && <span className="yacht-vh"> 방금 기록</span>}
                      </td>
                    )
                  }
                  if (s === mySeat && can.includes(c)) {
                    const pts = scoreFor(v.dice, c, v.sheets[s])
                    return (
                      <td key={s}>
                        <button
                          type="button"
                          className={pts === 0 ? 'yacht-cell yacht-zero' : 'yacht-cell'}
                          aria-label={`${LABEL[c]} 칸에 ${pts}점 기록`}
                          disabled={!mine}
                          onClick={() => onAction({ type: 'score', category: c } satisfies YAction)}
                        >
                          {pts}
                        </button>
                      </td>
                    )
                  }
                  return <td key={s} className="yacht-empty">·</td>
                })}
              </tr>
              {ci === 5 && (
                <tr key="upper" className="yacht-sub">
                  <th scope="row">위 칸 합 (63↑ 보너스)</th>
                  {seats.map((s) => <td key={s}>{upperSum(v.sheets[s])}/63</td>)}
                </tr>
              )}
              {ci === 5 && (
                <tr key="bonus" className="yacht-sub">
                  <th scope="row">위 칸 보너스</th>
                  {seats.map((s) => <td key={s} data-testid={`bonus-${s}`}>{upperSum(v.sheets[s]) >= 63 ? 35 : 0}</td>)}
                </tr>
              )}
            </Fragment>
          ))}
          <tr className="yacht-sub">
            <th scope="row">추가 요트 보너스</th>
            {seats.map((s) => <td key={s} data-testid={`yacht-bonus-${s}`}>{v.bonus[s]}</td>)}
          </tr>
          <tr className="yacht-total">
            <th scope="row">총점</th>
            {seats.map((s) => <td key={s} data-testid={`total-${s}`}>{total(v.sheets[s], v.bonus[s])}</td>)}
          </tr>
        </tbody>
      </table>
      {footer && <div className="stack yacht-foot">{footer}</div>}
    </div>
  )
}
