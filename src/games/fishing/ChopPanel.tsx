// 벌목 미니게임 창(v51). 판은 chopGame.ts 순수 함수로 화면에서 돌리고, 끝나면 입력 기록만 서버(chop 행동)에 보낸다.
// 조작: ← → 또는 A·D(e.code라 한글 입력에서도), 화면 「왼쪽」「오른쪽」 단추(누르는 순간 반응하도록 pointerdown).
// 판 도중 창을 닫으면 그때까지의 기록을 보낸다(하루 한 판이라 남은 시간은 버린다).
import { useEffect, useRef, useState } from 'react'
import { CHOP_GAME, advance, energyOf, newChopSim, press, woodFor, type ChopSim, type Side } from './chopGame.ts'
import { CHOP_FLY_MS, CHOP_H, CHOP_W, drawChop, type ChopFly, type ChopPose } from './chopArt.ts'
import type { ChopLook, ChopStage } from '../../../valley-blockout/chop-stage.mjs'
import type { Sprite } from './sprites.ts'

export type ChopResult = { n: number; base: number; cuts: number; misses: number }

type Props = {
  seed: number
  axe: number
  /** 지금 가진 나무·상한(넘친 몫은 버린다는 안내) */
  wood: number
  woodCap: number
  hero: Record<ChopPose, Sprite>
  models?: ChopLook
  /** 기록을 보낸다. 실패하면 null(오류 안내는 부르는 쪽이 한다) */
  onSubmit: (log: number[]) => Promise<ChopResult | null>
  onClose: () => void
}

const KEYS: Readonly<Record<string, Side>> = { ArrowLeft: 0, KeyA: 0, ArrowRight: 1, KeyD: 1 }
const RAISE_MS = 60
const STRIKE_MS = 150
const DROP_MS = 70

type Phase = 'ready' | 'play' | 'sending' | 'done' | 'failed'

export function ChopPanel({ seed, axe, wood, woodCap, hero, models, onSubmit, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>('ready')
  const [hud, setHud] = useState<{ cuts: number; misses: number; energy: number; left: number; stunned: boolean }>({ cuts: 0, misses: 0, energy: 1, left: CHOP_GAME.durationMs, stunned: false })
  const [result, setResult] = useState<ChopResult | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stageCanvas = useRef<HTMLCanvasElement | null>(null)
  const stage = useRef<ChopStage | null>(null)
  const look = useRef(models)
  look.current = models
  const in3D = !!models
  useEffect(() => {
    const canvas = stageCanvas.current
    if (!canvas || !in3D) return
    let stopped = false
    // If loading takes longer than the ready screen, finish that round in
    // pixel mode. Never compile a shader in the middle of a timed attempt.
    void import('../../../valley-blockout/chop-stage.mjs').then(({ createChopStage }) => {
      if (stopped || phaseRef.current !== 'ready') return
      const view = createChopStage(canvas)
      stage.current = view
      view.draw({ ...look.current, seed, cuts: 0, side: 0, stunned: false, flies: [], drop: 0, since: Infinity, now: performance.now() })
      canvas.style.visibility = 'visible'
    }).catch(() => {
      if (stopped) return
      stage.current?.dispose()
      stage.current = null
      canvas.style.visibility = 'hidden'
    })
    return () => {
      stopped = true
      stage.current?.dispose()
      stage.current = null
      canvas.style.visibility = 'hidden'
    }
  }, [in3D, seed])
  const g = useRef({
    sim: newChopSim() as ChopSim,
    log: [] as number[],
    start: 0,
    side: 0 as Side,
    pressAt: -Infinity,
    cutAt: -Infinity,
    flies: [] as ChopFly[],
    sent: false,
  })
  const heroRef = useRef(hero)
  heroRef.current = hero
  const submitRef = useRef(onSubmit)
  submitRef.current = onSubmit
  const phaseRef = useRef<Phase>('ready')
  phaseRef.current = phase

  const send = async () => {
    const s = g.current
    if (s.sent) return
    s.sent = true
    setPhase('sending')
    const r = await submitRef.current(s.log)
    setResult(r)
    setPhase(r ? 'done' : 'failed')
  }
  const sendRef = useRef(send)
  sendRef.current = send

  const hit = (side: Side) => {
    if (phaseRef.current !== 'play') return
    const s = g.current
    const now = performance.now()
    // 서버와 같은 정수 시각(프레임 시계도 내림이라 줄지 않는다)
    const t = Math.floor(now - s.start)
    const before = s.sim
    const after = press(before, seed, t, side)
    s.sim = after
    if (after === before || (after.cuts === before.cuts && after.misses === before.misses)) return
    s.log.push(t, side)
    s.side = side
    s.pressAt = now
    if (after.cuts > before.cuts) {
      s.cutAt = now
      s.flies = [...s.flies.filter((f) => now - f.born < CHOP_FLY_MS), { side, born: now, k: before.cuts }]
    }
  }

  // 그리기·시계: 판 중에는 매 프레임 기력을 줄이고 끝나면 기록을 보낸다
  useEffect(() => {
    let raf = 0
    const frame = () => {
      const s = g.current
      const now = performance.now()
      if (phaseRef.current === 'play') {
        s.sim = advance(s.sim, Math.floor(now - s.start))
        if (s.sim.over) void sendRef.current()
      }
      const t = phaseRef.current === 'play' ? now - s.start : s.sim.t
      const stunned = phaseRef.current === 'play' && t < s.sim.stunUntil
      const since = now - s.pressAt
      const pose: ChopPose = since < RAISE_MS ? 'raise' : since < STRIKE_MS ? 'strike' : 'idle'
      const picture = {
        seed, cuts: s.sim.cuts, side: s.side, stunned, now,
        drop: Math.max(0, 1 - (now - s.cutAt) / DROP_MS), flies: s.flies,
      }
      if (stage.current) {
        try {
          stage.current.draw({ ...look.current, ...picture, since })
        } catch {
          if (stageCanvas.current) stageCanvas.current.style.visibility = 'hidden'
          stage.current.dispose()
          stage.current = null
        }
      }
      if (!stage.current) {
        const ctx = canvasRef.current?.getContext('2d')
        if (ctx) drawChop(ctx, { ...picture, pose, hero: heroRef.current })
      }
      setHud((h) => {
        const next = { cuts: s.sim.cuts, misses: s.sim.misses, energy: energyOf(s.sim), left: CHOP_GAME.durationMs - s.sim.t, stunned }
        return h.cuts === next.cuts && h.misses === next.misses && h.stunned === next.stunned && Math.abs(h.energy - next.energy) < 0.005 && Math.floor(h.left / 1000) === Math.floor(next.left / 1000) ? h : next
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [seed])

  // 키보드: 판 중에는 ← → A D를 받고, 시작 전에는 스페이스·엔터로 시작
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const side = KEYS[e.code]
      if (side !== undefined && phaseRef.current === 'play') {
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) hit(side)
      }
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  })

  // 판 도중 창을 닫으면 그때까지의 기록을 보낸다
  useEffect(
    () => () => {
      if (phaseRef.current === 'play' && !g.current.sent) {
        g.current.sent = true
        void submitRef.current(g.current.log)
      }
    },
    [],
  )

  const start = () => {
    const s = g.current
    s.sim = newChopSim()
    s.log = []
    s.start = performance.now()
    s.pressAt = -Infinity
    s.cutAt = -Infinity
    s.flies = []
    setPhase('play')
    phaseRef.current = 'play'
  }

  const preview = woodFor(hud.cuts)
  const full = wood >= woodCap
  const low = hud.energy < 0.3
  const sec = Math.ceil(Math.max(0, hud.left) / 1000)
  const pad = (side: Side) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      hit(side)
    },
  })

  return (
    <div className="fish-chop">
      <div className="fish-chop-row">
        <span>기력</span>
        <div className="fish-chop-bar" role="progressbar" aria-label="기력" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.energy * 100)}>
          <i className={low ? 'low' : ''} style={{ width: `${hud.energy * 100}%` }} />
        </div>
      </div>
      <div className="fish-chop-row">
        <span>시간</span>
        <div className="fish-chop-bar time" aria-hidden="true">
          <i style={{ width: `${(Math.max(0, hud.left) / CHOP_GAME.durationMs) * 100}%` }} />
        </div>
        <span>{`${sec}초`}</span>
      </div>
      <div className="fish-chop-fit">
      <div className="fish-chop-stage">
        <canvas ref={canvasRef} width={CHOP_W} height={CHOP_H} aria-label="벌목" />
        {in3D && <canvas ref={stageCanvas} aria-hidden="true" style={{ position: 'absolute', inset: 0, visibility: 'hidden', imageRendering: 'auto' }} />}
        {phase !== 'ready' && (
          <>
            <div className="fish-chop-count" aria-live="off">{hud.cuts}</div>
            <div className="fish-chop-gain">{`나무 +${preview}`}</div>
            {hud.stunned && <div className="fish-chop-stun">멈칫!</div>}
          </>
        )}
        {phase === 'ready' && (
          <div className="fish-chop-over">
            <b>벌목</b>
            <p>
              가지가 없는 쪽을 눌러 벱니다
              <br />
              가지 쪽을 누르면 0.5초 멈칫합니다
              <br />
              기력은 갈수록 빨리 줄어듭니다
              <br />
              {`${CHOP_GAME.perfectCuts}번 베면 나무 ${CHOP_GAME.maxWood}개(도끼 단계만큼 곱합니다)`}
            </p>
            {full && <p className="fish-chop-warn">나무가 가득 차 있어 받은 나무는 버려집니다</p>}
            <button type="button" className="fish-chop-start" onClick={start} autoFocus>
              시작
            </button>
            <span className="fish-chop-keys">← → 또는 A D · 화면 단추</span>
          </div>
        )}
        {(phase === 'sending' || phase === 'done' || phase === 'failed') && (
          <div className="fish-chop-over dim">
            <b>끝!</b>
            <p>{`${hud.cuts}번 벰 · 실수 ${hud.misses}번`}</p>
            {phase === 'sending' && <p>나무를 받는 중입니다</p>}
            {phase === 'done' && result && (
              <p className="fish-chop-total">{axe > 1 ? `나무 +${result.base} × 도끼 ${axe} = ${result.n}` : `나무 +${result.n}`}</p>
            )}
            {phase === 'done' && result && result.n < result.base * axe && <p className="fish-chop-warn">나무 칸이 가득 차 넘친 몫은 버렸습니다</p>}
            {phase === 'failed' && <p className="fish-chop-warn">나무를 받지 못했습니다</p>}
            {phase !== 'sending' && <p>내일은 다른 나무가 켜집니다</p>}
            {phase !== 'sending' && (
              <button type="button" className="fish-chop-start" onClick={onClose} autoFocus>
                확인
              </button>
            )}
          </div>
        )}
      </div>
      </div>
      <div className="fish-chop-pads">
        <button type="button" disabled={phase !== 'play'} aria-label="왼쪽 베기" {...pad(0)}>
          ◀ 왼쪽<small>← / A</small>
        </button>
        <button type="button" disabled={phase !== 'play'} aria-label="오른쪽 베기" {...pad(1)}>
          오른쪽 ▶<small>→ / D</small>
        </button>
      </div>
    </div>
  )
}
