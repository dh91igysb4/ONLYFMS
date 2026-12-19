import { useEffect, useRef, useState, type ReactNode } from 'react'
import { outfitKey } from './outfit.ts'
import type { Look } from '../../../valley-blockout/live-fitting.mjs'

type Props = Look & { label: string; fallback?: ReactNode; onRotate(angle: number): void }

export function FittingPreview({ label, fallback, onRotate, ...look }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(look)
  latest.current = look
  const drag = useRef<{ x: number; angle: number; id: number } | null>(null)
  const redraw = useRef<(() => void) | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    let disposed = false, frame = 0
    let viewer: ReturnType<typeof import('../../../valley-blockout/live-fitting.mjs').fittingView> | undefined
    const fail = () => { if (!disposed) setFailed(true) }
    const request = () => {
      if (frame || disposed || !viewer) return
      frame = requestAnimationFrame(() => {
        frame = 0
        try { viewer?.draw(latest.current) } catch { fail() }
      })
    }
    redraw.current = request
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(request) : null
    observer?.observe(c)
    c.addEventListener('webglcontextlost', fail)
    void import('../../../valley-blockout/live-fitting.mjs').then(({ fittingView }) => {
      if (disposed) return
      viewer = fittingView(c)
      request()
    }).catch(fail)
    return () => {
      disposed = true
      observer?.disconnect()
      c.removeEventListener('webglcontextlost', fail)
      redraw.current = null
      if (frame) cancelAnimationFrame(frame)
      viewer?.dispose()
    }
  }, [failed])
  const equipped = outfitKey(look.outfit)
  useEffect(() => { redraw.current?.() }, [look.angle, look.close, look.faceCode, equipped, look.rod])

  if (failed) return fallback ?? <p role="alert">이 브라우저에서 3D 미리보기를 열 수 없어요. WebGL 2 설정을 확인해 주세요.</p>
  return (
    <canvas className="fish-fit-canvas" ref={canvas} role="img" aria-label={label}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: e.pointerId, x: e.clientX, angle: look.angle }
      }}
      onPointerMove={e => {
        const start = drag.current
        if (start?.id === e.pointerId) onRotate(start.angle + 270 * (e.clientX - start.x) / Math.max(160, e.currentTarget.clientWidth))
      }}
      onLostPointerCapture={() => { drag.current = null }}
    />
  )
}
