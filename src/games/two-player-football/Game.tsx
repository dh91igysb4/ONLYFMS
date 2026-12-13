// Two player football 화면 (설계 §7). 판정은 서버 logic이 하고, 화면은 같은 물리로 다시 돌려 보여 준다.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { DuelGameProps } from '../ui.ts'
import { aimGuide, boardSize, orientFor, pickDisc, PULL_GAIN, pullToShot, replayFrames, scaleFor, screenToField, type Orient } from './board.ts'
import { drawScene } from './draw.ts'
import { LineupEditor } from './LineupEditor.tsx'
import type { Seat, View } from './logic.ts'
import { DT, simulate, type Frame, type Vec } from './physics.ts'
import { aimLenOf, kitsFor, pullMaxOf, teamById } from './teams.ts'
import { Flag } from './Flag.tsx'
import './tpf.css'

/** 골이 들어간 뒤 공이 그물에 있는 장면과 득점 문구를 보여 주고 킥오프 배치로 넘어가기까지(2026-12-08 사용자: 1초쯤) */
export const GOAL_HOLD_MS = 1000
const TICK_MS = 16

type Anim = { frames: Frame[]; t0: number; conceded: Seat | null; shooter: Seat }
/** 득점 연출: 득점한 좌석, 자책골인지, 그물에 들어간 마지막 장면 */
type Goal = { scorer: Seat; own: boolean; frame: Frame }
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
  const [goal, setGoal] = useState<Goal | null>(null)
  /** disc: 원판 중심, start: 누른 자리, to: 지금 손가락 자리 */
  const [aim, setAim] = useState<{ piece: number; disc: Vec; start: Vec; to: Vec } | null>(null)
  const pending = useRef<Pending | null>(null)
  const seenMoves = useRef(v.moves)

  const startAnim = useCallback((frames: Frame[], conceded: Seat | null, shooter: Seat) => {
    if (frames.length === 0) return
    setGoal(null)
    setAnim({ frames, t0: Date.now(), conceded, shooter })
  }, [])

  const cancelMine = useCallback(() => {
    pending.current = null
    setHold(null)
    setAnim(null)
    setGoal(null)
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
    if (last?.kind === 'shot') startAnim(replayFrames(last), last.conceded, last.seat)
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
        if (anim.conceded !== null) {
          const c = anim.conceded
          setGoal({ scorer: (1 - c) as Seat, own: anim.shooter === c, frame: lastFrame })
        }
      } else setTick((n) => n + 1)
    }, TICK_MS)
    return () => clearTimeout(t)
  })

  useEffect(() => {
    if (!goal) return
    const t = setTimeout(() => setGoal(null), GOAL_HOLD_MS)
    return () => clearTimeout(t)
  }, [goal])

  // 쉬는 장면: 경기장이 없으면(득점 뒤 배치 단계) 마지막 슛이 끝난 자리
  const restFrame = useMemo((): Frame | null => {
    if (v.world) return v.world
    if (v.last?.kind !== 'shot') return null
    const f = replayFrames(v.last)
    return f[f.length - 1] ?? null
  }, [v.world, v.last])
  let frame: Frame | null = restFrame
  if (anim) {
    const i = Math.min(anim.frames.length - 1, Math.floor((Date.now() - anim.t0) / (DT * 1000)))
    frame = anim.frames[i]
  } else if (goal) frame = goal.frame
  else if (hold) frame = hold

  const teamOf = (seat: Seat) => {
    const t = v.team?.[seat]
    return t && t !== 'hidden' ? teamById(t) : null
  }
  const teams = [teamOf(0), teamOf(1)] as const
  const kits = kitsFor(teams[0], teams[1])
  const myTeam = mySeat === null ? null : teams[mySeat]
  const myPull = pullMaxOf(myTeam)
  const myAim = aimLenOf(myTeam)

  // 시간제 시계: 1초마다 다시 그린다
  const clockOn = v.timeMs !== null && v.clockStart !== null && !finished && !v.golden
  const [, setNowTick] = useState(0)
  useEffect(() => {
    if (!clockOn) return
    const t = setInterval(() => setNowTick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [clockOn])

  const canShoot =
    v.phase === 'play' && mySeat !== null && toMove === mySeat && !busy && !finished && !anim && !goal && !pending.current && !hold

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
    let aimOpt = null
    if (aim && mySeat !== null) {
      const shot = pullToShot(aim.start, aim.to, PULL_GAIN, myPull)
      const len = shot ? Math.sqrt(shot.dx * shot.dx + shot.dy * shot.dy) : 0
      const guide = shot && v.world ? aimGuide(v.world, mySeat * 5 + aim.piece, [-shot.dx / len, -shot.dy / len], myAim) : null
      aimOpt = { from: aim.disc, shot, guide }
    }
    drawScene(ctx, frame, o, scale * dpr, { aim: aimOpt, selectable, kits, pullMax: myPull })
  })

  const toField = (e: { clientX: number; clientY: number }): Vec | null => {
    const c = canvasRef.current
    if (!c) return null
    const r = c.getBoundingClientRect()
    const s = r.width / lw
    if (!s) return null
    return screenToField([e.clientX - r.left, e.clientY - r.top], o, s)
  }

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!canShoot || !v.world || mySeat === null) return
    const p = toField(e)
    if (!p) return
    const piece = pickDisc(p, v.world.discs, mySeat)
    if (piece === null) return
    e.preventDefault()
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* jsdom 등 */ }
    setAim({ piece, disc: v.world.discs[mySeat * 5 + piece], start: p, to: p })
  }
  const onMove = (e: PointerEvent) => {
    if (!aim) return
    const p = toField(e)
    if (p) setAim({ ...aim, to: p })
  }
  const onUp = (e: PointerEvent) => {
    if (!aim) return
    const a = { ...aim, to: toField(e) ?? aim.to }
    setAim(null)
    if (!canShoot || !v.world || mySeat === null) return
    const shot = pullToShot(a.start, a.to, PULL_GAIN, myPull)
    if (!shot) return
    // 서버 응답을 기다리지 않고 바로 재생한다(같은 물리라 결과가 같다)
    const frames: Frame[] = []
    const out = simulate(v.world, { index: mySeat * 5 + a.piece, dx: shot.dx, dy: shot.dy }, (f) => frames.push(f))
    pending.current = { piece: a.piece, dx: shot.dx, dy: shot.dy, moves: v.moves, sawBusy: false }
    startAnim(frames, out.conceded, mySeat)
    onAction({ piece: a.piece, dx: shot.dx, dy: shot.dy })
  }
  const onCancel = () => setAim(null)

  // 당기는 동안은 창 전체에서 손가락을 따라간다(경기장 밖으로 나가도 끊기지 않게)
  const handlers = useRef({ onMove, onUp, onCancel })
  handlers.current = { onMove, onUp, onCancel }
  const aiming = aim !== null
  useEffect(() => {
    if (!aiming) return
    const mv = (e: PointerEvent) => handlers.current.onMove(e)
    const up = (e: PointerEvent) => handlers.current.onUp(e)
    const cc = () => handlers.current.onCancel()
    window.addEventListener('pointermove', mv)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cc)
    return () => {
      window.removeEventListener('pointermove', mv)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cc)
    }
  }, [aiming])

  const last = v.last
  const pickTurn = (v.phase === 'pick' || v.phase === 'place') && mySeat !== null && toMove === mySeat && !finished
  // 득점 장면(재생·골 문구)이 끝날 때까지는 경기장을 보여 준다
  const showBoard = v.phase === 'play' || anim !== null || goal !== null || hold !== null || (finished && restFrame !== null)
  const myLineup = mySeat === null ? null : v.formation[mySeat]
  const colorName = (seat: Seat) => teams[seat]?.name ?? (seat === 0 ? '빨강' : '파랑')

  let target: string
  if (v.timeMs === null) target = `${v.goals}골 먼저`
  else if (v.golden) target = '골든골! 다음 골이 이깁니다'
  else if (v.clockStart === null) target = `${Math.round(v.timeMs / 60000)}분 경기`
  else {
    const left = Math.max(0, v.clockStart + v.timeMs - Date.now())
    const sec = Math.ceil(left / 1000)
    target = `남은 시간 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
  }

  return (
    <div className="tpf">
      {header && <div className="stack tpf-head">{header}</div>}
      <div className="tpf-score">
        <span className="tpf-name">{names[0]} {teams[0] && <Flag id={teams[0].id} className="tpf-head-flag" />}<span className="muted tpf-color">{colorName(0)}</span></span>
        <strong>{v.score[0]} : {v.score[1]}</strong>
        <span className="tpf-name"><span className="muted tpf-color">{colorName(1)}</span>{teams[1] && <Flag id={teams[1].id} className="tpf-head-flag" />} {names[1]}</span>
      </div>
      <p className={`muted tpf-target tpf-clock${v.golden ? ' tpf-golden' : ''}`}>{target}</p>

      {!showBoard ? (
        pickTurn ? (
          <LineupEditor
            key={`${mySeat}-${v.moves}`}
            seatName={names[mySeat as Seat]}
            mirror={mySeat === 1}
            busy={busy}
            teamPick={v.phase === 'pick'}
            initial={v.phase === 'place' && Array.isArray(myLineup) ? myLineup : undefined}
            onPick={(spots, team) => onAction(team ? { formation: spots, team } : { formation: spots })}
          />
        ) : (
          <p className="tpf-wait">
            {finished
              ? '경기가 끝났습니다'
              : mySeat === null
                ? v.phase === 'pick' ? '선수들이 팀과 진형을 고르는 중입니다' : '선수들이 진형을 다시 배치하는 중입니다'
                : v.phase === 'pick' ? '상대가 팀과 진형을 고르는 중입니다' : '상대가 진형을 다시 배치하는 중입니다'}
          </p>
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
            />
            {goal && (
              <div className="tpf-goal" role="status">
                <span className="tpf-goal-big">골!</span>
                <span className="tpf-goal-who">{names[goal.scorer]} 득점{goal.own ? ' (자책골)' : ''}!</span>
              </div>
            )}
          </div>
        </div>
      )}
      {!showBoard && <div ref={boxRef} />}

      {last?.kind === 'pass' && <p className="muted tpf-last">{names[last.seat]}: 시간 초과로 넘김</p>}
      {error && <p className="error">{error}</p>}
      {footer && <div className="stack tpf-foot">{footer}</div>}
    </div>
  )
}
