// 학교 캠퍼스 3D 게임 화면: 보기(Campus.tsx)에 「끝내기」를 붙인다.
import type { GameProps } from '../ui.ts'
import type { PublicState } from './logic.ts'
import { CampusView } from './Campus.tsx'

export function Game({ publicState, finished, busy, onAction }: GameProps) {
  const ps = publicState as PublicState | null
  const done = finished || ps?.done === true
  return (
    <CampusView
      end={
        <button type="button" className="btn c3-end" disabled={busy || done} onClick={() => onAction({ type: 'give_up' })}>
          끝내기
        </button>
      }
    />
  )
}
