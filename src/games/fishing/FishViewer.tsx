import { useEffect, useRef, useState } from 'react'
import type { Species } from './data.ts'

export function FishViewer({ species }: { species: Species }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const viewer = useRef<ReturnType<typeof import('../../../valley-blockout/catch-view.mjs').mountCatchView> | null>(null)
  const zoom = useRef(false)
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
      viewer.current = mountCatchView(node, species.id)
      viewer.current.inspect(false, zoom.current)
    }).catch(fail)
    return () => {
      stopped = true
      node.removeEventListener('webglcontextlost', fail)
      viewer.current?.dispose()
      viewer.current = null
    }
  }, [species.id, failed])
  if (failed) return <span role="alert">3D 미리보기를 불러오지 못했어요.</span>
  return <div className="fish-specimen">
    <canvas ref={canvas} tabIndex={0} role="img" aria-label={species.name + ' 3D 모형'} />
    <button type="button" className="btn btn-sm btn-ghost" aria-pressed={zoomed} onClick={toggleZoom}>
      {zoomed ? '전체 보기' : '2배 확대'}
    </button>{' '}
    <small>{zoomed ? '드래그로 위치를 옮겨 보세요.' : '드래그하거나 방향키로 돌려 보세요.'}</small>
  </div>
}
