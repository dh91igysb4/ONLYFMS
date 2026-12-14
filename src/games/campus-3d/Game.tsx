// 학교 캠퍼스 3D 화면. 3D 장면(render/viewer.ts, three)은 동적 import로만 불러 메인 번들에 넣지 않는다.
// 시점: 둘러보기(끌어서 돌리기·확대), 걷기(땅을 따라 눈높이 1.6 m), 드론 겹치기(드론 영상에서 푼 카메라 + 내 기기의 사진을 반투명하게 겹침).
// 드론 사진은 남의 영상이라 저장소에 두지 않는다: 화면에서 내 기기의 파일을 골라 겹친다(올리지 않는다).
import { useEffect, useRef, useState } from 'react'
import type { GameProps } from '../ui.ts'
import type { PublicState } from './logic.ts'
import type { MoveKey, ViewMode, Viewer } from './render/viewer.ts'
import './campus-3d.css'

type ViewerMod = typeof import('./render/viewer.ts')
let viewerPromise: Promise<ViewerMod> | null = null
function loadViewer(): Promise<ViewerMod> {
  viewerPromise ??= import('./render/viewer.ts').catch((e: unknown) => {
    viewerPromise = null
    throw e
  })
  return viewerPromise
}

const MODES: { id: ViewMode; name: string }[] = [
  { id: 'orbit', name: '둘러보기' },
  { id: 'walk', name: '걷기' },
  { id: 'drone', name: '드론 겹치기' },
]

const HELP: Record<ViewMode, string> = {
  orbit: '끌어서 돌리고, 휠·두 손가락으로 확대합니다. 오른쪽 끌기(두 손가락 끌기)는 옮기기입니다.',
  walk: '끌어서 둘러보고 W·A·S·D 또는 방향키로 걷습니다. Shift를 누르면 뜁니다.',
  drone: '드론 영상 화면을 골라 겹치면 모델과 실제가 다른 곳이 보입니다. 사진은 기기 밖으로 나가지 않습니다.',
}

const PAD: { key: MoveKey; label: string; cls: string }[] = [
  { key: 'f', label: '▲', cls: 'c3-pad-f' },
  { key: 'l', label: '◀', cls: 'c3-pad-l' },
  { key: 'r', label: '▶', cls: 'c3-pad-r' },
  { key: 'b', label: '▼', cls: 'c3-pad-b' },
]

function webglOk(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export function Game({ publicState, finished, busy, onAction }: GameProps) {
  const ps = publicState as PublicState | null
  const hostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Viewer | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed' | 'no-webgl'>('loading')
  const [progress, setProgress] = useState(0)
  const [mode, setMode] = useState<ViewMode>('orbit')
  const [photo, setPhoto] = useState<string | null>(null)
  const [opacity, setOpacity] = useState(50)
  const [run, setRun] = useState(false)

  useEffect(() => {
    if (!webglOk()) {
      setPhase('no-webgl')
      return
    }
    let alive = true
    let made: Viewer | null = null
    loadViewer()
      .then((mod) => {
        const host = hostRef.current
        if (!alive || !host) return null
        return mod.createViewer(host, { base: '/campus3d/', onProgress: (d, t) => alive && setProgress(Math.round((d * 100) / t)) })
      })
      .then((v) => {
        if (!v) return
        if (!alive) {
          v.dispose()
          return
        }
        made = v
        viewerRef.current = v
        setPhase('ready')
      })
      .catch(() => alive && setPhase('failed'))
    return () => {
      alive = false
      made?.dispose()
      viewerRef.current = null
    }
  }, [])

  useEffect(() => {
    viewerRef.current?.setMode(mode)
  }, [mode, phase])

  useEffect(() => {
    viewerRef.current?.setMove('run', run)
  }, [run])

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo)
  }, [photo])

  const done = finished || ps?.done === true
  const press = (key: MoveKey, down: boolean) => viewerRef.current?.setMove(key, down)

  return (
    <div className="c3">
      <div className="c3-bar">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`btn c3-mode${mode === m.id ? ' c3-on' : ''}`}
            aria-pressed={mode === m.id}
            onClick={() => setMode(m.id)}
          >
            {m.name}
          </button>
        ))}
        <button type="button" className="btn c3-end" disabled={busy || done} onClick={() => onAction({ type: 'give_up' })}>
          끝내기
        </button>
      </div>
      <div className={`c3-stage${mode === 'drone' ? ' c3-drone' : ''}`}>
        <div ref={hostRef} className="c3-host" />
        {mode === 'drone' && photo && (
          <img className="c3-photo" src={photo} alt="" style={{ opacity: opacity / 100 }} draggable={false} />
        )}
        {phase === 'loading' && <div className="c3-note">캠퍼스를 불러오는 중입니다 {progress}%</div>}
        {phase === 'failed' && <div className="c3-note">캠퍼스를 불러오지 못했습니다. 새로고침해 주세요.</div>}
        {phase === 'no-webgl' && <div className="c3-note">이 기기·브라우저는 3D 그리기(WebGL)를 지원하지 않습니다.</div>}
        {phase === 'ready' && mode === 'walk' && (
          <div className="c3-pad">
            {PAD.map((p) => (
              <button
                key={p.key}
                type="button"
                className={`c3-pad-btn ${p.cls}`}
                aria-label={p.label}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  press(p.key, true)
                }}
                onPointerUp={() => press(p.key, false)}
                onPointerCancel={() => press(p.key, false)}
              >
                {p.label}
              </button>
            ))}
            <button type="button" className={`c3-pad-btn c3-pad-run${run ? ' c3-on' : ''}`} onClick={() => setRun((r) => !r)}>
              달리기
            </button>
          </div>
        )}
      </div>
      {mode === 'drone' && (
        <div className="c3-tools">
          <label className="btn c3-file">
            드론 화면 고르기
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) setPhoto(URL.createObjectURL(f))
                e.target.value = ''
              }}
            />
          </label>
          <label className="c3-range">
            겹침 {opacity}%
            <input type="range" min={0} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
          </label>
        </div>
      )}
      <p className="c3-help">{HELP[mode]}</p>
      {mode === 'drone' && (
        <p className="c3-help">드론 영상(2021-03-15) 23초 화면(1920×1080)에 맞춘 카메라입니다.</p>
      )}
    </div>
  )
}
