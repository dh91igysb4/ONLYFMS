// 학교 캠퍼스 3D 보기(게임 화면 Game.tsx와 로그인 없는 공개 화면 PublicView.tsx가 함께 쓴다). 3D 장면(render/viewer.ts, three)은 동적 import로만 불러 메인 번들에 넣지 않는다.
// 시점: 둘러보기(끌어서 돌리기·확대), 걷기(1인칭: PC는 화면을 눌러 마우스를 잠그고 W·A·S·D·스페이스, 폰은 끌기 + 단추), 드론 겹치기(드론 영상에서 푼 카메라 + 내 기기의 사진을 반투명하게 겹침).
// 드론 사진은 남의 영상이라 저장소에 두지 않는다: 화면에서 내 기기의 파일을 골라 겹친다(올리지 않는다).
import { useCallback, useEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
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
  { id: 'fly', name: '드론 비행' },
  { id: 'drone', name: '드론 겹치기' },
]

const HELP: Record<ViewMode, string> = {
  orbit: '끌어서 돌리고, 휠·두 손가락으로 확대합니다. 오른쪽 끌기(두 손가락 끌기)는 옮기기입니다.',
  walk: '화면을 누르면 마우스로 둘러봅니다(Esc로 풉니다). W·A·S·D로 걷고 Shift로 달리고 스페이스로 점프합니다. 감도·시야각은 에임 훈련장 설정을 따릅니다.',
  fly: '화면을 누르면 마우스로 둘러봅니다(Esc로 풉니다). W·A·S·D로 날고 스페이스로 위, Ctrl(또는 C)로 아래로 갑니다. Shift는 빠르게입니다. 창 모드의 Chrome에서는 Ctrl+W가 탭을 닫으니 전체화면에서 쓰거나 C를 쓰세요.',
  drone: '드론 영상 화면을 골라 겹치면 모델과 실제가 다른 곳이 보입니다. 사진은 기기 밖으로 나가지 않습니다.',
}

const PAD: { key: MoveKey; label: string; cls: string }[] = [
  { key: 'f', label: '▲', cls: 'c3-pad-f' },
  { key: 'l', label: '◀', cls: 'c3-pad-l' },
  { key: 'r', label: '▶', cls: 'c3-pad-r' },
  { key: 'b', label: '▼', cls: 'c3-pad-b' },
]

const TOUCH_HELP: Partial<Record<ViewMode, string>> = {
  walk: '끌어서 둘러보고 ▲◀▶▼로 걷습니다. 「점프」로 뛰어오릅니다.',
  fly: '끌어서 둘러보고 ▲◀▶▼로 날고, 「위」·「아래」로 높이를 바꿉니다.',
}
/** 전체화면에서 브라우저 단축키(Ctrl+W 탭 닫기 등)보다 먼저 받을 키(Chrome Keyboard Lock) */
const LOCK_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'Space', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight']

function isCoarse(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
}

function webglOk(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

type Props = {
  /** 고를 수 있는 시점. 첫 값이 처음 시점이다 */
  modes?: ViewMode[]
  /** 시점 단추 줄 오른쪽 끝에 붙는 내용(게임 화면의 「끝내기」) */
  end?: ReactNode
}

export function CampusView({ modes = ['orbit', 'walk', 'fly', 'drone'], end }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Viewer | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed' | 'no-webgl'>('loading')
  const [progress, setProgress] = useState(0)
  const [mode, setMode] = useState<ViewMode>(modes[0])
  const [photo, setPhoto] = useState<string | null>(null)
  const [opacity, setOpacity] = useState(50)
  const [run, setRun] = useState(false)
  const [locked, setLocked] = useState(false)
  const [full, setFull] = useState(false)
  const [coarse] = useState(isCoarse)
  const rootRef = useRef<HTMLDivElement>(null)
  const wantFull = useRef(false)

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
        return mod.createViewer(host, {
          base: '/campus3d/',
          onProgress: (d, t) => alive && setProgress(Math.round((d * 100) / t)),
          onLock: (l) => {
            if (!alive) return
            setLocked(l)
            // 잠긴 동안 스페이스(점프)가 눌러 둔 단추를 누르지 않게 한다
            if (l && document.activeElement instanceof HTMLElement) document.activeElement.blur()
          },
        })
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

  // 전체화면: 보기 전체가 화면을 덮는 고정 덮개가 된다(아이폰 사파리처럼 요소 전체화면이 없어도 동작, 펨트랩과 같은 방식).
  // 데스크톱·안드로이드에서는 브라우저 전체화면도 요청한다. 단추·F 키·Esc·브라우저 전체화면 종료로 나간다.
  const toggleFull = useCallback(() => {
    if (wantFull.current) {
      wantFull.current = false
      setFull(false)
      return
    }
    wantFull.current = true
    setFull(true)
    const root = rootRef.current
    if (root && typeof root.requestFullscreen === 'function') {
      Promise.resolve()
        .then(() => root.requestFullscreen())
        .then(
          () => {
            if (!wantFull.current && document.fullscreenElement) {
              void document.exitFullscreen().catch(() => undefined)
              return
            }
            const kb = (navigator as Navigator & { keyboard?: { lock?: (codes?: string[]) => Promise<void> } }).keyboard
            void kb?.lock?.(LOCK_KEYS).catch(() => undefined)
          },
          () => undefined,
        )
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return
      e.preventDefault()
      toggleFull()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleFull])

  useEffect(() => {
    if (!full) return
    const root = rootRef.current
    const html = document.documentElement
    const prevOverflow = html.style.overflow
    html.style.overflow = 'hidden'
    const leave = () => {
      wantFull.current = false
      setFull(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && document.pointerLockElement === null) leave()
    }
    let wasFull = false
    const onChange = () => {
      if (document.fullscreenElement) wasFull = true
      else if (wasFull) leave()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onChange)
      html.style.overflow = prevOverflow
      ;(navigator as Navigator & { keyboard?: { unlock?: () => void } }).keyboard?.unlock?.()
      if (root && document.fullscreenElement === root) void document.exitFullscreen().catch(() => undefined)
    }
  }, [full])

  const fp = mode === 'walk' || mode === 'fly'
  const press = (key: MoveKey, down: boolean) => viewerRef.current?.setMove(key, down)
  const hold = (key: MoveKey) => ({
    onPointerDown: (e: RPointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      press(key, true)
    },
    onPointerUp: () => press(key, false),
    onPointerCancel: () => press(key, false),
    onContextMenu: (e: RMouseEvent) => e.preventDefault(),
  })

  return (
    <div className={full ? 'c3 c3-full' : 'c3'} ref={rootRef}>
      <div className="c3-bar">
        {MODES.filter((m) => modes.includes(m.id)).map((m) => (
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
        <button
          type="button"
          className={`btn c3-fs${full ? ' c3-on' : ''}`}
          aria-pressed={full}
          onClick={toggleFull}
        >
          {full ? '원래 크기' : '전체화면'}
        </button>
        {end}
      </div>
      <div className={`c3-stage${mode === 'drone' ? ' c3-drone' : ''}`}>
        <div ref={hostRef} className="c3-host" />
        {mode === 'drone' && photo && (
          <img className="c3-photo" src={photo} alt="" style={{ opacity: opacity / 100 }} draggable={false} />
        )}
        {phase === 'loading' && <div className="c3-note">캠퍼스를 불러오는 중입니다 {progress}%</div>}
        {phase === 'failed' && <div className="c3-note">캠퍼스를 불러오지 못했습니다. 새로고침해 주세요.</div>}
        {phase === 'no-webgl' && <div className="c3-note">이 기기·브라우저는 3D 그리기(WebGL)를 지원하지 않습니다.</div>}
        {phase === 'ready' && fp && (locked || coarse) && <div className="c3-cross" aria-hidden="true" />}
        {phase === 'ready' && fp && !coarse && !locked && (
          <div className="c3-lockhint">화면을 누르면 마우스로 둘러봅니다</div>
        )}
        {phase === 'ready' && fp && !locked && (
          <div className="c3-pad">
            {PAD.map((p) => (
              <button key={p.key} type="button" className={`c3-pad-btn ${p.cls}`} aria-label={p.label} {...hold(p.key)}>
                {p.label}
              </button>
            ))}
            <button type="button" className={`c3-pad-btn c3-pad-run${run ? ' c3-on' : ''}`} onClick={() => setRun((r) => !r)}>
              달리기
            </button>
          </div>
        )}
        {phase === 'ready' && mode === 'walk' && !locked && (
          <button type="button" className="c3-pad-btn c3-jump" {...hold('jump')}>
            점프
          </button>
        )}
        {phase === 'ready' && mode === 'fly' && !locked && (
          <div className="c3-updown">
            <button type="button" className="c3-pad-btn" {...hold('jump')}>
              위
            </button>
            <button type="button" className="c3-pad-btn" {...hold('down')}>
              아래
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
      <p className="c3-help">{(coarse && TOUCH_HELP[mode]) || HELP[mode]}{coarse ? '' : ' 전체화면은 F 키로도 켜고 끕니다.'}</p>
      {mode === 'drone' && (
        <p className="c3-help">드론 영상(2021-03-15) 23초 화면(1920×1080)에 맞춘 카메라입니다.</p>
      )}
    </div>
  )
}
