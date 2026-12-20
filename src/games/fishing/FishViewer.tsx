import { useEffect, useRef, useState } from 'react'
import { fishDisplayName } from './fishName.ts'
import type { Species } from './data.ts'

export function FishViewer({ species, shiny = false }: { species: Species; shiny?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const viewer = useRef<ReturnType<typeof import('../../../valley-blockout/catch-view.mjs').mountCatchView> | null>(null)
  const zoom = useRef(false)
  // 동적 import 중 바뀐 선택도 반영하고, 색을 바꿀 때는 카메라·확대 상태를 유지한다.
  const selected = useRef({ id: species.id, shiny })
  useEffect(() => {
    selected.current = { id: species.id, shiny }
    viewer.current?.select(species.id, shiny)
  }, [species.id, shiny])
  function toggleZoom() {
    zoom.current = !zoom.current
    viewer.current?.inspect(false, zoom.current)
    setZoomed(zoom.current)
  }
  useEffect(() => {
    const node = canvas.current
    if (!node) return
    let stopped = false
    const fail = () => { if (!stopped) setFailed(true) }
    node.addEventListener('webglcontextlost', fail)
    void import('../../../valley-blockout/catch-view.mjs').then(({ mountCatchView }) => {
      if (stopped) return
      viewer.current = mountCatchView(node, selected.current.id, selected.current.shiny)
      viewer.current.inspect(false, zoom.current)
    }).catch(fail)
    return () => {
      stopped = true
      node.removeEventListener('webglcontextlost', fail)
      viewer.current?.dispose()
      viewer.current = null
    }
  }, [failed])
  if (failed) return <span role="alert">3D 미리보기를 불러오지 못했어요.</span>
  return <div className="fish-specimen">
    <canvas ref={canvas} tabIndex={0} role="img" aria-label={fishDisplayName(species.name, shiny) + ' 3D 모형'} />
    <button type="button" className="btn btn-sm btn-ghost" aria-pressed={zoomed} onClick={toggleZoom}>
      {zoomed ? '전체 보기' : '2배 확대'}
    </button>{' '}
    <small>{zoomed ? '드래그로 위치를 옮겨 보세요.' : '드래그하거나 방향키로 돌려 보세요.'}</small>
  </div>
}
