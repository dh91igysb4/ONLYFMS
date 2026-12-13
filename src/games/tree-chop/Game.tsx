// 나무 베기 화면. 판은 logic.ts와 같은 순수 함수(fishing/chopGame.ts)로 화면 시계에 맞춰 돌리고,
// 받아들여진 입력만 행동 { type: 'p', t, s }로 보낸다. 기력이 바닥나면 { type: 't', t }로 끝을 알린다.
// 그림은 밸리 벌목 그림(fishing/chopArt.ts)을 그대로 쓰고, 캐릭터는 내 밸리 캐릭터(없으면 기본 옷차림)다.
// 조작: ← → 또는 A·D(e.code라 한글 입력에서도), 화면 「왼쪽」「오른쪽」 단추(누르는 순간 반응하도록 pointerdown).
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../platform/auth/AuthProvider.tsx'
import { advance, energyOf, press, type ChopSim, type Side } from '../fishing/chopGame.ts'
import { CHOP_FLY_MS, CHOP_H, CHOP_W, drawChop, type ChopFly, type ChopPose } from '../fishing/chopArt.ts'
import { playerSprites } from '../fishing/outfit.ts'
import type { Sprite } from '../fishing/sprites.ts'
import { DEFAULT_OUTFIT, type Outfit } from '../fishing/wardrobe.ts'
import { loadLook } from '../fem-trap/looks.ts'
import type { GameProps } from '../ui.ts'
import { RUN_MAX_MS, simOf, type PublicState } from './logic.ts'
import './tree-chop.css'

const KEYS: Readonly<Record<string, Side>> = { ArrowLeft: 0, KeyA: 0, ArrowRight: 1, KeyD: 1 }
const RAISE_MS = 60
const STRIKE_MS = 150
const DROP_MS = 70

function heroOf(outfit: Outfit): Record<ChopPose, Sprite> {
  const set = playerSprites(outfit, 'axe')
  return { idle: set['player-idle-side'], raise: set['player-cast-side'], strike: set['player-reel-side'] }
}

/** 내 밸리 캐릭터 옷차림(없거나 못 불러오면 기본) */
function useMyOutfit(): Outfit {
  const { profile } = useAuth()
  const handle = profile?.handle ?? null
  const [outfit, setOutfit] = useState<Outfit>(DEFAULT_OUTFIT)
  useEffect(() => {
    if (!handle) return
    let alive = true
    void loadLook(handle).then((o) => {
      if (alive && o) setOutfit(o)
    })
    return () => {
      alive = false
    }
  }, [handle])
  return outfit
}

/** 그림 1픽셀을 화면 몇 픽셀로 키울지: 부모 폭과 남은 화면 높이에 맞는 가장 큰 정수 배율(픽셀 아트가 고르게 보이도록) */
const CHROME_PX = 132 // 기력 줄 + 단추 줄 + 틈
function useFitScale(ref: React.RefObject<HTMLElement | null>): number {
  const [k, setK] = useState(3)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      const w = el.parentElement?.clientWidth ?? el.clientWidth
      const top = el.getBoundingClientRect().top + window.scrollY
      const h = window.innerHeight - Math.max(0, Math.min(top, window.innerHeight / 2)) - CHROME_PX
      const next = Math.max(1, Math.floor(Math.min(w / CHOP_W, h / CHOP_H)))
      setK((cur) => (cur === next ? cur : next))
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    if (el.parentElement) ro?.observe(el.parentElement)
    window.addEventListener('resize', fit)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [ref])
  return k
}

type Hud = { cuts: number; misses: number; energy: number; sec: number; stunned: boolean }

export function Game({ publicState, finished, score, onAction }: GameProps) {
  const ps = publicState as PublicState
  const seed = ps.seed
  const outfit = useMyOutfit()
  const [started, setStarted] = useState(false)
  const [hud, setHud] = useState<Hud>({ cuts: ps.cuts, misses: ps.misses, energy: energyOf(simOf(ps)), sec: 0, stunned: false })
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)
  const k = useFitScale(rootRef)
  const g = useRef({
    sim: simOf(ps) as ChopSim,
    start: 0,
    side: 0 as Side,
    pressAt: -Infinity,
    cutAt: -Infinity,
    flies: [] as ChopFly[],
    ended: false,
  })
  const heroRef = useRef<Record<ChopPose, Sprite> | null>(null)
  const outfitRef = useRef<Outfit | null>(null)
  if (outfitRef.current !== outfit) {
    outfitRef.current = outfit
    heroRef.current = heroOf(outfit)
  }
  const send = useRef(onAction)
  send.current = onAction
  const live = useRef(false)
  live.current = started && !finished

  const hit = (side: Side) => {
    if (!live.current) return
    const s = g.current
    const now = performance.now()
    const t = Math.min(RUN_MAX_MS, Math.floor(now - s.start))
    const before = s.sim
    const after = press(before, seed, t, side, RUN_MAX_MS)
    s.sim = after
    if (after.cuts === before.cuts && after.misses === before.misses) return
    send.current({ type: 'p', t, s: side })
    s.side = side
    s.pressAt = now
    if (after.cuts > before.cuts) {
      s.cutAt = now
      s.flies = [...s.flies.filter((f) => now - f.born < CHOP_FLY_MS), { side, born: now, k: before.cuts }]
    }
  }

  // 그리기·시계: 판 중에는 매 프레임 기력을 줄이고, 바닥나면 끝을 알린다
  useEffect(() => {
    let raf = 0
    const frame = () => {
      const s = g.current
      const now = performance.now()
      if (live.current) {
        s.sim = advance(s.sim, Math.min(RUN_MAX_MS, Math.floor(now - s.start)), RUN_MAX_MS)
        if (s.sim.over && !s.ended) {
          s.ended = true
          send.current({ type: 't', t: s.sim.t })
        }
      }
      const stunned = live.current && now - s.start < s.sim.stunUntil
      const since = now - s.pressAt
      const pose: ChopPose = since < RAISE_MS ? 'raise' : since < STRIKE_MS ? 'strike' : 'idle'
      const ctx = canvasRef.current?.getContext('2d')
      if (ctx && heroRef.current) {
        drawChop(ctx, {
          seed, cuts: s.sim.cuts, side: s.side, pose, stunned, now,
          drop: Math.max(0, 1 - (now - s.cutAt) / DROP_MS),
          flies: s.flies, hero: heroRef.current,
        })
      }
      setHud((h) => {
        const next = { cuts: s.sim.cuts, misses: s.sim.misses, energy: energyOf(s.sim), sec: Math.floor(s.sim.t / 1000), stunned }
        return h.cuts === next.cuts && h.misses === next.misses && h.stunned === next.stunned && h.sec === next.sec && Math.abs(h.energy - next.energy) < 0.005 ? h : next
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [seed])

  const start = () => {
    if (started || finished) return
    g.current.start = performance.now()
    setStarted(true)
    live.current = true
  }
  const startRef = useRef(start)
  startRef.current = start

  // 키보드: 판 중에는 ← → A D, 시작 전에는 스페이스·엔터로 시작
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const side = KEYS[e.code]
      if (side !== undefined && live.current) {
        e.preventDefault()
        if (!e.repeat) hit(side)
        return
      }
      if (!live.current && (e.code === 'Space' || e.code === 'Enter') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        startRef.current()
      }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  })

  const low = hud.energy < 0.3
  const pad = (side: Side) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      hit(side)
    },
  })

  return (
    <section className="tc" ref={rootRef} style={{ width: CHOP_W * k }}>
      <div className="tc-row">
        <span>기력</span>
        <div className="tc-bar" role="progressbar" aria-label="기력" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.energy * 100)}>
          <i className={low ? 'low' : ''} style={{ width: `${hud.energy * 100}%` }} />
        </div>
        <span className="tc-sec">{`${hud.sec}초`}</span>
      </div>
      <div className="tc-stage" style={{ width: CHOP_W * k, height: CHOP_H * k }}>
        <canvas ref={canvasRef} width={CHOP_W} height={CHOP_H} aria-label="나무 베기" />
        {started && <div className="tc-count">{hud.cuts}</div>}
        {started && !finished && hud.stunned && <div className="tc-stun">멈칫!</div>}
        {!started && !finished && (
          <div className="tc-over">
            <b>나무 베기</b>
            <p>
              가지가 없는 쪽을 눌러 벱니다
              <br />
              가지 쪽을 누르면 0.5초 멈칫합니다
              <br />
              기력은 갈수록 빨리 줄고, 바닥나면 끝납니다
            </p>
            <button type="button" className="btn tc-start" onClick={start} autoFocus>
              시작
            </button>
            <span className="tc-keys">← → 또는 A D · 화면 단추</span>
          </div>
        )}
        {finished && (
          <div className="tc-over">
            <b>끝!</b>
            <p className="tc-score">{`${score ?? hud.cuts}번 벰`}</p>
            <p>{`실수 ${hud.misses}번 · ${hud.sec}초 버팀`}</p>
          </div>
        )}
      </div>
      <div className="tc-pads">
        <button type="button" className="btn" disabled={!started || finished} aria-label="왼쪽 베기" {...pad(0)}>
          ◀ 왼쪽<small>← / A</small>
        </button>
        <button type="button" className="btn" disabled={!started || finished} aria-label="오른쪽 베기" {...pad(1)}>
          오른쪽 ▶<small>→ / D</small>
        </button>
      </div>
    </section>
  )
}
