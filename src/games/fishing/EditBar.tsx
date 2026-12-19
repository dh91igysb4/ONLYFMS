// 꾸미기 도면 편집 막대(2026-12-13): 만들기·편집·삭제 탭, 만들기 물건 줄, 편집 옮기기 단추. 조작 상태는 Game.tsx가 쥔다.
import { HOUSE_MOVE_COST } from './isle.ts'
import { brushName, brushRotates, brushSprite, targetName, targetRotates, type Brush, type EditTab, type Selection } from './placing.ts'
import { ItemIcon } from './ItemIcon.tsx'

export type EditUi = { tab: EditTab; brush: Brush | null; sel: Selection | null; swipe: boolean }

type Props = {
  ui: EditUi
  /** 보관함 물건과 개수(섬은 꾸미기, 집 안은 가구) */
  list: readonly { brush: Brush; count: number }[]
  /** 집 안이면 true(빈 보관함 안내 문구가 다르다) */
  home: boolean
  busy: boolean
  /** 고른 것을 지금 미리보기 자리로 옮길 수 있는가 */
  canConfirm: boolean
  gold: number
  onTab: (t: EditTab) => void
  onBrush: (b: Brush) => void
  onRotate: () => void
  onSwipe: () => void
  onNudge: (dx: number, dy: number) => void
  onConfirm: () => void
  onCancel: () => void
  onClose: () => void
}

const TABS: readonly [EditTab, string][] = [['build', '만들기'], ['edit', '편집'], ['delete', '삭제']]
const sameBrush = (a: Brush | null, b: Brush) => !!a && a.kind === b.kind && a.id === b.id

export function EditBar({ ui, list, home, busy, canConfirm, gold, onTab, onBrush, onRotate, onSwipe, onNudge, onConfirm, onCancel, onClose }: Props) {
  const sel = ui.sel
  const houseCost = sel?.target.kind === 'house'
  return (
    <section className="fish-edit" aria-label="꾸미기 도면 편집">
      <div className="fish-edit-row">
        <div className="fish-edit-tabs" role="tablist" aria-label="편집 도구">
          {TABS.map(([t, name]) => (
            <button key={t} type="button" role="tab" aria-selected={ui.tab === t} className={`btn btn-sm ${ui.tab === t ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onTab(t)}>
              {name}
            </button>
          ))}
        </div>
        {ui.tab !== 'edit' && (
          <button type="button" className={`btn btn-sm ${ui.swipe ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={ui.swipe} title="켜면 끌어서 연달아 놓거나 지웁니다. 끄면 끌어서 화면을 옮깁니다" onClick={onSwipe}>
            연속
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost fish-edit-close" title="Esc" onClick={onClose}>끝내기</button>
      </div>

      {ui.tab === 'build' && (
        list.length === 0 ? (
          <p className="muted">{home ? '보관함이 비었습니다. 섬 작업대에서 가구를 만들어 주세요' : '보관함이 비었습니다. 작업대에서 꾸미기를 만들어 주세요'}</p>
        ) : (
          <>
            <div className="fish-edit-items" role="listbox" aria-label="놓을 물건">
              {list.map(({ brush, count }) => {
                const sp = brushSprite(brush)
                return (
                  <button key={brush.id} type="button" role="option" aria-selected={sameBrush(ui.brush, brush)} className={`fish-edit-item${sameBrush(ui.brush, brush) ? ' on' : ''}`} onClick={() => onBrush(brush)}>
                    <ItemIcon id={`${brush.kind}-${brush.id}`} sprite={sp} scale={1} />
                    <span>{brushName(brush)}</span>
                    <span className="fish-edit-count">{count}</span>
                  </button>
                )
              })}
            </div>
            <p className="fish-edit-hint">
              {ui.brush ? `${brushName(ui.brush)}: 놓을 칸을 누르세요` : '놓을 물건을 고르세요'}
              {ui.brush && brushRotates(ui.brush) && (
                <button type="button" className="btn btn-sm btn-ghost" title="R" onClick={onRotate}>돌리기 R</button>
              )}
            </p>
          </>
        )
      )}

      {ui.tab === 'edit' && (
        sel ? (
          <div className="fish-edit-move">
            <strong>{targetName(sel.target)}</strong>
            <div className="fish-edit-pad" role="group" aria-label="한 칸 옮기기">
              <button type="button" className="btn btn-sm btn-ghost" aria-label="위로" onClick={() => onNudge(0, -1)}>↑</button>
              <button type="button" className="btn btn-sm btn-ghost" aria-label="왼쪽으로" onClick={() => onNudge(-1, 0)}>←</button>
              <button type="button" className="btn btn-sm btn-ghost" aria-label="아래로" onClick={() => onNudge(0, 1)}>↓</button>
              <button type="button" className="btn btn-sm btn-ghost" aria-label="오른쪽으로" onClick={() => onNudge(1, 0)}>→</button>
            </div>
            {targetRotates(sel.target) && <button type="button" className="btn btn-sm btn-ghost" title="R" onClick={onRotate}>돌리기 R</button>}
            <button type="button" className="btn btn-sm btn-primary" title="Enter" disabled={busy || !canConfirm || (houseCost && gold < HOUSE_MOVE_COST)} onClick={onConfirm}>
              {houseCost ? `여기로 옮기기 (${HOUSE_MOVE_COST.toLocaleString('ko-KR')} JWD)` : '여기로 옮기기'}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onCancel}>취소</button>
            {houseCost && gold < HOUSE_MOVE_COST && <p className="fish-shop-note">JWD가 부족합니다</p>}
          </div>
        ) : (
          <p className="fish-edit-hint">{home ? '옮길 가구를 누르세요' : '옮길 물건·집·작업대를 누르세요'}. 고른 뒤 칸을 누르거나 화살표로 자리를 정합니다</p>
        )
      )}

      {ui.tab === 'delete' && <p className="fish-edit-hint">치울 물건을 누르면 보관함으로 돌아갑니다</p>}
    </section>
  )
}
