// 조작 설정 패널(사용자 요청 2026-12-03): 칸을 누르고 키(또는 패드 버튼)를 누르면 그 키로 바뀐다.
// 고르는 동안은 게임이 키·패드 입력을 무시한다(isCapturing). Esc는 취소.
import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  ACTIONS, SLOTS, bindKey, bindPad, clearSlot, getKeyMap, keyLabel, padLabel, setCapturing, setKeyMap, subscribeKeyMap, type Action,
} from './keymap.ts'
import { newButton, readPad, type PadInput } from './pad.ts'

type Wait = { kind: 'kb' | 'pad'; action: Action; slot: number }

export function KeyBinder({ onClose, onSave }: { onClose?(): void; onSave?(saved: boolean): void }) {
  const map = useSyncExternalStore(subscribeKeyMap, getKeyMap)
  function commit(next: typeof map | null) {
    const ok = setKeyMap(next)
    onSave?.(ok)
  }
  const [wait, setWait] = useState<Wait | null>(null)

  useEffect(() => {
    setCapturing(wait !== null)
    return () => setCapturing(false)
  }, [wait])

  // 키보드 칸: 다음 키 하나. 창보다 먼저(capture) 받아 게임 키 처리로 새지 않게 한다
  useEffect(() => {
    if (!wait) return
    const down = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.code === 'Escape') { setWait(null); return }
      if (wait.kind !== 'kb' || e.code === 'Enter' || !e.code) return
      commit(bindKey(getKeyMap(), wait.action, wait.slot, e.code))
      setWait(null)
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [wait])

  // 패드 칸: 새로 누른 버튼 하나(이미 누르고 있던 버튼은 떼었다 다시 눌러야)
  useEffect(() => {
    if (!wait || wait.kind !== 'pad') return
    let raf = 0
    let alive = true
    let prev: PadInput | null = readPad()
    const poll = () => {
      if (!alive) return
      const cur = readPad()
      const b = newButton(prev, cur)
      prev = cur
      if (b !== null) {
        commit(bindPad(getKeyMap(), wait.action, wait.slot, b))
        setWait(null)
        return
      }
      raf = requestAnimationFrame(poll)
    }
    raf = requestAnimationFrame(poll)
    return () => { alive = false; cancelAnimationFrame(raf) }
  }, [wait])

  const slot = (kind: 'kb' | 'pad', action: Action, label: string, i: number) => {
    const list = kind === 'kb' ? map.kb[action] : map.pad[action]
    const v = list[i]
    const text = v === undefined ? '—' : kind === 'kb' ? keyLabel(v as string) : padLabel(v as number)
    const on = wait?.kind === kind && wait.action === action && wait.slot === i
    const name = `${label} ${kind === 'kb' ? '키보드' : '패드'} ${i + 1}칸: ${text}`
    return (
      <span key={`${kind}${i}`} className="dr-bind-slot">
        <button type="button" aria-label={name} className={`btn btn-ghost btn-sm dr-bind-key${on ? ' is-on' : ''}`}
          onClick={() => setWait(on ? null : { kind, action, slot: Math.min(i, list.length) })}>
          {on ? '…' : text}
        </button>
        {v !== undefined && !on && (
          <button type="button" aria-label={`${label} ${kind === 'kb' ? '키보드' : '패드'} ${i + 1}칸 지우기`} className="dr-bind-clear"
            onClick={() => commit(clearSlot(getKeyMap(), kind, action, i))}>×</button>
        )}
      </span>
    )
  }

  return (
    <section className="dr-binder" role="region" aria-label="조작 설정">
      <div className="dr-binder-head">
        <h3>조작 설정</h3>
        {onClose && <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>닫기</button>}
      </div>
      <p className="dr-board" role="status">
        {wait ? (wait.kind === 'kb' ? '바꿀 키를 누르세요 (Esc 취소)' : '바꿀 버튼을 누르세요 (Esc 취소)')
          : '칸을 누르고 쓸 키를 누르세요. 다른 동작에 있던 키는 거기서 빠집니다. 이 브라우저에 저장됩니다'}
      </p>
      <table className="dr-binds">
        <thead><tr><th>동작</th><th>키보드</th><th>패드</th></tr></thead>
        <tbody>
          {ACTIONS.map((a) => (
            <tr key={a.id}>
              <th scope="row">{a.label}</th>
              <td>{a.kb ? Array.from({ length: SLOTS }, (_, i) => slot('kb', a.id, a.label, i)) : <span className="dr-bind-fixed">Enter</span>}</td>
              <td>{Array.from({ length: SLOTS }, (_, i) => slot('pad', a.id, a.label, i))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="dr-board">패드 왼쪽 스틱은 늘 조향입니다. Esc 나가기는 바꿀 수 없습니다</p>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setWait(null); commit(null) }}>기본값으로</button>
    </section>
  )
}
