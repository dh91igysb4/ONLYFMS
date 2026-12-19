import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { IsleShot, LiveRenderer } from '../../../valley-blockout/live-render.mjs'
import { ISLE_LAYOUTS, type IsleLayoutId } from './data.ts'
import { facilityScene } from './facility.ts'
import { isleMap } from './isle.ts'
import { newlyCleared } from './isleArt.ts'
import { ISLE_ZONES } from './isleEcon.ts'
import { replayDeco, type IsleState } from './logic.ts'
import { farmOn } from './research.ts'

export type IslePreviewSource = {
  renderer: RefObject<LiveRenderer | null>
  projects?: readonly string[]
}

// Both sides use the original island planner. No speculative state changes,
// unlocks or paid actions when changing the camera or inspecting the next zone.
export function islandPlan(layout: IsleLayoutId, island?: IsleState) {
  const cleared = island?.cleared ?? 0
  const deco = island?.deco ?? []
  const pos = { house: island?.housePos, bench: island?.benchPos }
  const current = isleMap(layout, cleared, island?.house, deco, farmOn(), pos)
  const opening = island && cleared < ISLE_ZONES
  // A fence that would cut off the new land goes back to storage on clear.
  const nextDeco = opening ? replayDeco({
    layout, cleared: cleared + 1, house: island.house, housePos: pos.house, benchPos: pos.bench,
  }, deco, island.decoBox).deco : deco
  const next = opening ? isleMap(layout, cleared + 1, island.house, nextDeco, farmOn(), pos) : current
  return { layout, cleared, deco, nextDeco, current, next, cells: newlyCleared(current, next) }
}

const ISLE_COLORS: Readonly<Record<string, string>> = {
  '~': '#3a7bd5', '.': '#e8d49a', ',': '#6fbf4a', '=': '#c9a36a', f: '#6fbf4a', T: '#2f7a32', o: '#8a8a8a', K: '#8b5a2b', B: '#b8935a', D: '#b8935a',
}
type Plan = ReturnType<typeof islandPlan>
function Grid({ plan, full }: { plan: Plan; full: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const map = plan.current
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx || typeof ctx.fillRect !== 'function') return
    const cells = new Set(plan.cells.map(p => p.ty * map.w + p.tx))
    map.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        ctx.fillStyle = cells.has(y * map.w + x) ? '#ffdb46' : ISLE_COLORS[row[x]] ?? '#8e6349'
        ctx.fillRect(x * 2, y * 2, 2, 2)
      }
    })
  }, [map, plan])
  return <canvas ref={ref} style={full ? { width: '100%', maxWidth: '240px', height: 'auto', display: 'block', margin: '8px auto' } : undefined} className="fish-isle-thumb" width={map.w * 2} height={map.h * 2} aria-hidden="true" />
}

function IslandImage({ plan, source, after = false, zoom = false, top = false, label, onFail }: {
  plan: Plan; source: IslePreviewSource; after?: boolean; zoom?: boolean; top?: boolean; label: string
  onFail: (failed: true) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { renderer, projects } = source
  const [pending, setPending] = useState(true)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const { layout, cleared, current, next, cells, deco, nextDeco } = plan
    const shot: IsleShot = {
      layout, map: after ? next : current, cleared: after ? cleared + 1 : cleared, cells, deco: after ? nextDeco : deco,
      facilities: facilityScene(layout, projects ?? []), top, zoom,
    }
    let frame = 0, attempts = 0
    setPending(true)
    function paint() {
      if (!canvas) return
      const live = renderer.current
      if (!live && attempts++ < 90) {
        frame = requestAnimationFrame(paint)
        return
      }
      try {
        const ctx = canvas.getContext('2d')
        if (!live || !ctx) return onFail(true)
        const image = live.previewIsle(shot)
        canvas.width = image.width
        canvas.height = image.height
        ctx.drawImage(image, 0, 0)
        setPending(false)
      } catch {
        onFail(true)
      }
    }
    // Let the first island reach the screen before building the second.
    frame = !cells.length && layout === 'twin' && cleared === 0
      ? requestAnimationFrame(() => { frame = requestAnimationFrame(paint) })
      : requestAnimationFrame(paint)
    return () => cancelAnimationFrame(frame)
  }, [plan, renderer, projects, top, zoom, after, onFail])
  return <span className="fv-isle-image" aria-busy={pending}>
    <canvas ref={ref} role="img" aria-label={label} />
    {pending && <span aria-hidden="true">섬을 그리는 중…</span>}
  </span>
}

const descriptions = { crescent: '숲을 따라 휘어진 해변', twin: '양쪽으로 바다가 들어온 두 만' }
export function IsleChoosePanel({ busy, onChoose, preview }: {
  busy: boolean; onChoose: (layout: IsleLayoutId) => void; preview?: IslePreviewSource
}) {
  const [top, setTop] = useState(false)
  const [failed, fail] = useState(false)
  const plans = useMemo(() => ISLE_LAYOUTS.map(l => ({ ...l, plan: islandPlan(l.id) })), [])
  const source = failed ? undefined : preview
  return (
    <section className="fish-panel-body fish-isle-choose" aria-label="섬 고르기">
      <div className="fv-isle-head">
        <p className="muted">고르면 바꿀 수 없습니다</p>
        {source && <button type="button" className="btn btn-ghost btn-sm"
          onClick={() => setTop(!top)}>{top ? '비스듬히 보기' : '위에서 보기'}</button>}
      </div>
      <div className="fish-isle-options">
        {plans.map(({ id, name, plan }) => (
          <button key={id} type="button" className="btn btn-ghost fish-isle-option" disabled={busy}
            aria-label={name} onClick={() => onChoose(id)}>
            {source ? <IslandImage plan={plan} source={source} top={top} label={name} onFail={fail} />
              : <Grid plan={plan} full={false} />}
            <span>{name}</span>
            {source && <small>{descriptions[id]}</small>}
          </button>
        ))}
      </div>
    </section>
  )
}

export function ClearancePreview({ island, preview, children }: {
  island: IsleState; preview?: IslePreviewSource; children: ReactNode
}) {
  const plan = useMemo(() => islandPlan(island.layout, island), [island])
  const [after, setAfter] = useState(true)
  const [zoom, setZoom] = useState(false)
  const [failed, fail] = useState(false)
  const done = island.cleared >= ISLE_ZONES
  if (!preview || failed) return <>
    {!done && <><Grid plan={plan} full /><p className="muted" style={{ textAlign: 'center' }}>노란색 땅이 이번에 열려요</p></>}
    {children}
  </>
  const name = ISLE_LAYOUTS.find(l => l.id === island.layout)!.name
  const label = done ? name : `${name} · ${after ? '개간 후' : '현재'} · 개간 범위 ${plan.cells.length}칸`
  return <div className="fv-clearance">
    <IslandImage plan={plan} source={preview} after={!done && after} zoom={zoom} label={label} onFail={fail} />
    <div className="fv-clear-info">
      <h3>{name}</h3>
      <div className="fv-clear-steps" aria-label={`${ISLE_ZONES}구역 중 ${island.cleared}구역 개간 완료`} role="img">
        {Array.from({ length: ISLE_ZONES }, (_, i) => <i key={i} data-state={i < island.cleared ? 'done' : i === island.cleared ? 'next' : undefined} />)}
      </div>
      {!done && <>
        <p className="fv-clear-note">{`노란 테두리 안 ${plan.cells.length}칸이 열려요`}</p>
        {plan.deco.length > plan.nextDeco.length && <p className="fish-shop-note">
          {`길을 막는 장식 ${plan.deco.length - plan.nextDeco.length}개는 보관함으로 돌아가요`}
        </p>}
        <div className="fv-clear-toggle" role="group" aria-label="개간 전후 비교">
          <button type="button" className="btn" aria-pressed={!after} onClick={() => setAfter(false)}>현재</button>
          <button type="button" className="btn" aria-pressed={after} onClick={() => setAfter(true)}>개간 후</button>
          <button type="button" className="btn" onClick={() => setZoom(!zoom)}>{zoom ? '섬 전체' : '구역 확대'}</button>
        </div>
      </>}
      {children}
    </div>
  </div>
}
