import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { YState } from './logic.ts'
import { trayLayout } from './trayLayout.ts'
import type { DiceTray } from './diceTray.ts'

const key = 'onlyfms.yacht.graphics'
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function initial3D() {
  if (typeof WebGL2RenderingContext === 'undefined') return false
  try {
    const stored = localStorage.getItem(key)
    if (stored === '2D' || stored === '3D') return stored === '3D'
  } catch { /* 기기 기본값 사용 */ }
  return !reducedMotion()
}

export function useDiceTray(v: YState, turn: number, finished: boolean, selected: number[]) {
  const [use3D, set3D] = useState(initial3D)
  const [failed, setFailed] = useState(false)
  const [tray, setTray] = useState<DiceTray | null>(null)
  const [rolling, setRolling] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const id = [turn, v.seat, v.rolls].join(':')
  const previous = useRef({ id, selection: '' })
  // 새 객체로 오는 동일한 서버 스냅샷은 진행 중인 모션을 끊지 않는다.
  const faces = v.dice.join('')
  const kept = v.kept?.join('') ?? ''
  const selection = selected.join('')
  const spots = useMemo(() => trayLayout(turn, v.rolls, faces, selection.split('').map(Number)),
    [turn, v.rolls, faces, selection])

  function select(enabled: boolean) {
    setFailed(false)
    set3D(enabled)
    try { localStorage.setItem(key, enabled ? '3D' : '2D') } catch { /* 이번 판에만 적용 */ }
  }

  useLayoutEffect(() => {
    const element = canvas.current
    if (!use3D || !element) return
    let disposed = false
    let instance: DiceTray | undefined
    function fallback() {
      if (disposed) return
      setFailed(true)
      set3D(false)
      setRolling(false)
    }
    import('./diceTray.ts').then(({ createDiceTray }) => {
      if (disposed) return
      instance = createDiceTray(element, fallback)
      setTray(instance)
    }).catch(fallback)
    return () => {
      disposed = true
      instance?.dispose()
      setTray(null)
    }
  }, [use3D])

  useLayoutEffect(() => {
    // 첫 로드·모드 전환·재접속은 정지 화면. 고정 변경과 새 굴림은 별개로 처리한다.
    const changed = previous.current.id !== id
    const moved = previous.current.selection !== selection
    previous.current = { id, selection }
    if (!tray || !use3D) {
      setRolling(false)
      return
    }
    const motion = !finished && faces.length === 5 && !reducedMotion()
    const roll = motion && changed && kept.length < 5
    setRolling(roll)
    tray.show(faces.split('').map(Number), spots, kept.split('').map(Number),
      roll ? 'roll' : motion && moved && !changed ? 'place' : 'still', () => setRolling(false))
  }, [tray, use3D, id, faces, kept, selection, spots, finished])

  return { canvas, use3D, select, failed, rolling, spots, ready: use3D && !!tray }
}
