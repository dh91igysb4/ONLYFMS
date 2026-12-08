// Two player football 화면 (설계 §7). 판정은 서버 logic이 하고, 화면은 같은 물리로 다시 돌려 보여 준다.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { DuelGameProps } from '../ui.ts'
import { boardSize, orientFor, pickDisc, pullToShot, replayFrames, scaleFor, screenToField, type Orient } from './board.ts'
import { drawScene } from './draw.ts'
import { FORMATIONS, placeFormation, type FormationId } from './formations.ts'
import type { Seat, View } from './logic.ts'
import { DT, simulate, type Frame, type Vec } from './physics.ts'
import './tpf.css'

const GOAL_BANNER_MS = 1500
const TICK_MS = 16

type Anim = { frames: Frame[]; t0: number; conceded: Seat | null }
type Pending = { piece: number; dx: number; dy: number; moves: number; sawBusy: boolean }

function useBoxSize(ref: React.RefObject<HTMLDivElement | null>): [number, number] {
  const measure = useCallback((): [number, number] => {
    const w = ref.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 360)
    const h = typeof window !== 'undefined' ? Math.max(240, window.innerHeight * 0.72) : 480
    return [w, h]
  }, [ref])
  const [size, setSize] = useState<[number, number]>([360, 480])
  useLayoutEffect(() => {
    const update = () => setSize((old) => {
      const n = measure()
      return old[0] === n[0] && old[1] === n[1] ? old : n
    })
    update()
    window.addEventListener('resize', update)
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && ref.current) {
      ro = new ResizeObserver(update)
      ro.observe(ref.current)
    }
    return () => {
      window.removeEventListener('resize', update)
      ro?.disconnect()
    }
  }, [measure, ref])
  return size
}

function FormationPicker({ seatName, onPick, busy }: { seatName: string; onPick(id: FormationId): void; busy: boolean }) {
  const [chosen, setChosen] = useState<FormationId | null>(null)
  return (
    <div className="stack tpf-pick">
      <p className="tpf-pick-title">{seatName}의 진형을 골라 주세요</p>
      <div className="tpf-pick-grid">
        {FORMATIONS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`tpf-pick-card${chosen === f.id ? ' tpf-chosen' : ''}`}
            aria-pressed={chosen === f.id}
            aria-label={`${f.label} (${f.id})`}
            onClick={() => setChosen(f.id)}
          >
            <svg viewBox="0 0 520 640" className="tpf-mini" aria-hidden="true">
              <rect x="2" y="2" width="516" height="636" rx="20" className="tpf-mini-field" />
              {placeFormation(f.id, 0).map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="30" className={i === 0 ? 'tpf-mini-gk' : 'tpf-mini-disc'} />
              ))}
            </svg>
            <span>{f.label}</span>
            <span className="muted">{f.id}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-primary" disabled={!chosen || busy} onClick={() => chosen && onPick(chosen)}>
        이 진형으로
      </button>
    </div>
  )
}

export function Game({ view, mySeat, toMove, finished, busy, error, onAction, names, header, footer, local = false }: DuelGameProps) {
  const v = view as View
  const boxRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [bw, bh] = useBoxSize(boxRef)
  const o: Orient = orientFor(bw, bh, mySeat, local)
  const scale = scaleFor(bw, bh, o)
  const [lw, lh] = boardSize(o)

  const [anim, setAnim] = useState<Anim | null>(null)
  const [, setTick] = useState(0)
  const [hold, setHold] = useState<Frame | null>(null)
  const [goal, setGoal] = useState(false)
  const [aim, setAim] = useState<{ piece: number; from: Vec; to: Vec } | null>(null)
  const pending = useRef<Pending | null>(null)
  const seenMoves = useRef(v.moves)

  const startAnim = useCallback((frames: Frame[], conceded: Seat | null) => {
    if (frames.length === 0) return
    setAnim({ frames, t0: Date.now(), conceded })
  }, [])

  const cancelMine = useCallback(() => {
    pending.current = null
    setHold(null)
    setAnim(null)
    setGoal(false)
  }, [])

  // 새 행동이 들어오면: 내가 방금 쏜 슛이 받아들여졌으면 재생을 그대로 두고,
  // 아니면(마감이 먼저 지나 시간 초과가 들어감 등) 내 재생을 멈추고 들어온 슛을 다시 돌린다
  useEffect(() => {
    if (v.moves === seenMoves.current) return
    seenMoves.current = v.moves
    const last = v.last
    const mine = pending.current
    pending.current = null
    setHold(null)
    const accepted =
      mine !== null && last?.kind === 'shot' && v.moves === mine.moves + 1 &&
      last.piece === mine.piece && last.dx === mine.dx && last.dy === mine.dy
    if (accepted) return
    if (mine) cancelMine()
    if (last?.kind === 'shot') startAnim(replayFrames(last), last.conceded)
  }, [v.moves, v.last, startAnim, cancelMine])

  // 서버가 내 슛을 거절했으면(요청이 끝났는데 진행이 그대로, 또는 오류) 바로 서버 자리로 돌아간다
  useEffect(() => {
    const mine = pending.current
    if (!mine || v.moves !== mine.moves) return
    if (busy) mine.sawBusy = true
    else if (mine.sawBusy || error) cancelMine()
  }, [busy, error, v.moves, cancelMine])

  // 재생 시계
  useEffect(() => {
    if (!anim) return
    const total = anim.frames.length * DT * 1000
    const t = setTimeout(() => {
      if (Date.now() - anim.t0 >= total) {
        const lastFrame = anim.frames[anim.frames.length - 1]
        setAnim(null)
        if (pending.current) setHold(lastFrame)
        if (anim.conceded !== null) setGoal(true)
      } else setTick((n) => n + 1)
    }, TICK_MS)
    return () => clearTimeout(t)
  })

  useEffect(() => {
    if (!goal) return
    const t = setTimeout(() => setGoal(false), GOAL_BANNER_MS)
    return () => clearTimeout(t)
  }, [goal])

  let frame: Frame | null = v.world
  if (anim) {
    const i = Math.min(anim.frames.length - 1, Math.floor((Date.now() - anim.t0) / (DT * 1000)))
    frame = anim.frames[i]
  } else if (hold) frame = hold

  const canShoot =
    v.phase === 'play' && mySeat !== null && toMove === mySeat && !busy && !finished && !anim && !pending.current && !hold

  // 그리기
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !frame) return
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    const pw = Math.round(lw * scale * dpr)
    const ph = Math.round(lh * scale * dpr)
    if (c.width !== pw) c.width = pw
    if (c.height !== ph) c.height = ph
    const ctx = c.getContext?.('2d')
    if (!ctx) return
    const selectable = canShoot && mySeat !== null ? [0, 1, 2, 3, 4].map((i) => mySeat * 5 + i) : null
    drawScene(ctx, frame, o, scale * dpr, { aim: aim ? { from: aim.from, to: aim.to } : null, selectable })
  })

  const toField = (e: ReactPointerEvent<HTMLCanvasElement>): Vec => {
    const r = e.currentTarget.getBoundingClientRect()
    const s = r.width / lw
    return screenToField([e.clientX - r.left, e.clientY - r.top], o, s)
  }

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!canShoot || !v.world || mySeat === null) return
    const p = toField(e)
    const piece = pickDisc(p, v.world.discs, mySeat)
    if (piece === null) return
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* jsdom 등 */ }
    setAim({ piece, from: v.world.discs[mySeat * 5 + piece], to: p })
  }
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!aim) return
    setAim({ ...aim, to: toField(e) })
  }
  const onUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!aim) return
    const a = { ...aim, to: toField(e) }
    setAim(null)
    if (!canShoot || !v.world || mySeat === null) return
    const shot = pullToShot(a.from, a.to)
    if (!shot) return
    // 서버 응답을 기다리지 않고 바로 재생한다(같은 물리라 결과가 같다)
    const frames: Frame[] = []
    const out = simulate(v.world, { index: mySeat * 5 + a.piece, dx: shot.dx, dy: shot.dy }, (f) => frames.push(f))
    pending.current = { piece: a.piece, dx: shot.dx, dy: shot.dy, moves: v.moves, sawBusy: false }
    startAnim(frames, out.conceded)
    onAction({ piece: a.piece, dx: shot.dx, dy: shot.dy })
  }
  const onCancel = () => setAim(null)

  const last = v.last
  const pickTurn = v.phase === 'pick' && mySeat !== null && toMove === mySeat && !finished

  return (
    <div className="tpf">
      {header && <div className="stack tpf-head">{header}</div>}
      <div className="tpf-score">
        <span className="tpf-name">{names[0]} <span className="muted tpf-color">빨강</span></span>
        <strong>{v.score[0]} : {v.score[1]}</strong>
        <span className="tpf-name"><span className="muted tpf-color">파랑</span> {names[1]}</span>
      </div>
      <p className="muted tpf-target">{v.goals}골 먼저</p>

      {v.phase === 'pick' ? (
        pickTurn ? (
          <FormationPicker key={mySeat} seatName={names[mySeat as Seat]} busy={busy} onPick={(id) => onAction({ formation: id })} />
        ) : (
          <p className="tpf-wait">{finished ? '진형을 고르기 전에 끝났어요' : '상대가 진형을 고르는 중이에요'}</p>
        )
      ) : (
        <div className="tpf-box" ref={boxRef}>
          <div className="tpf-stage" style={{ width: lw * scale, height: lh * scale }}>
            <canvas
              ref={canvasRef}
              aria-label="경기장"
              className="tpf-canvas"
              style={{ width: lw * scale, height: lh * scale }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
            />
            {goal && <div className="tpf-goal" role="status">골!</div>}
          </div>
        </div>
      )}
      {v.phase === 'pick' && <div ref={boxRef} />}

      {last?.kind === 'pass' && <p className="muted tpf-last">{names[last.seat]}: 시간 초과로 넘김</p>}
      {error && <p className="error">{error}</p>}
      {footer && <div className="stack tpf-foot">{footer}</div>}
    </div>
  )
}
