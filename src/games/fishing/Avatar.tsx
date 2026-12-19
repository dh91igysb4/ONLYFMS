import { useEffect, useMemo, useRef } from 'react'
import type { AvatarProps } from '../ui.ts'
import { composePose, decodeAvatar } from './outfit.ts'
import { drawSpriteData } from './sprites.ts'
import { SLOT_NAMES, WEAR_SLOTS, wearItem } from './wardrobe.ts'

export const avatarTitle = (data: string) => decodeAvatar(data).title

export function Avatar({ data, scale, crop }: AvatarProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const look = useMemo(() => decodeAvatar(data), [data])
  const head = crop === 'head'
  const w = (head ? 12 : 16) * scale
  const h = (head ? 12 : 24) * scale
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    // Draw an immediate fallback, including on a recycled leaderboard row.
    canvas.width = w
    canvas.height = h
    canvas.style.imageRendering = 'pixelated'
    ctx.imageSmoothingEnabled = false
    drawSpriteData(ctx, composePose('player-idle-down', look.outfit), head ? -2 * scale : 0, 0, scale)
    if (typeof WebGL2RenderingContext === 'undefined') return
    let active = true
    let cancel: (() => void) | undefined
    void import('../../../valley-blockout/profile-view.mjs').then(({ requestPortrait }) => {
      if (!active) return
      cancel = requestPortrait(look, head, image => {
        if (!active) return
        canvas.width = image.width
        canvas.height = image.height
        canvas.style.imageRendering = 'auto'
        ctx.drawImage(image, 0, 0)
      })
    }).catch(() => { /* keep the sprite if the 3D chunk is unavailable */ })
    return () => { active = false; cancel?.() }
  }, [look, scale, head, w, h])
  const desc = WEAR_SLOTS.filter(s => s !== 'hairColor' && s !== 'rodSkin')
    .map(s => `${SLOT_NAMES[s]} ${wearItem(s, look.outfit[s])?.name ?? ''}`).join(', ')
  const picture = <canvas ref={ref} className="pf-avatar-canvas" width={w} height={h}
    style={{ display: 'block', width: w, height: h }} role="img" aria-label={`낚시 캐릭터: ${desc}`} />
  if (head) return picture
  return (
    <span style={{ display: 'inline-grid', justifyItems: 'center' }}>
      {picture}
      {look.title && <span className="fish-avatar-title" style={{ marginTop: 4, fontSize: 12, fontWeight: 600, color: 'var(--accent-strong)' }}>{look.title}</span>}
    </span>
  )
}

export function RankPortrait({ data, scale = 4 }: { data: string | null; scale?: number }) {
  if (!data) return null
  return <span className="fish-rank-face" aria-hidden="true"><Avatar data={data} scale={scale} crop="head" /></span>
}
