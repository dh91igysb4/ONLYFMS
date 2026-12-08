// 펨트랩 화면(설계 §8). 2D 캔버스 + 단계별 아래 판.
// 방 판(match): 판 연결(MultiLink) 위에서 Session이 사건을 주고받고, 끝나면 최종 점수표를 report한다.
// 혼자 연습(practice): 연결 없이 같은 Session을 내 화면이 방장으로 돌린다(점수·골드 없음).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { MultiGameProps, MultiLink, MultiResult } from '../ui.ts'
import { manifest } from './manifest.ts'
import { DEFAULT_GOAL, MAP_CHOICES } from './logic.ts'
import { CELL_U, MAP_NAMES, getMap } from './maps.ts'
import { ITEMS, checkPlace, itemCells, type ItemId } from './items.ts'
import {
  InputRecorder, KEY_D, KEY_J, KEY_L, KEY_R, RUN_TICKS, buildWorld, spawn, step, CRUMBLE_DELAY,
  type Body, type World,
} from './physics.ts'
import { RUN_DELAY_MS, RUN_MS, finalReport, initMatch, ranks, roundTotal, type MatchState } from './match.ts'
import { Session, type Msg, type Net } from './session.ts'
import { JELLY, drawItem, drawItemIcon, drawJelly, drawMap, drawPlaced, fitCam, followCam, type Cam } from './draw.ts'
import './fem-trap.css'

const STEP_MS = 1000 / 60
const POS_MS = 66
const PHASE_NAME: Record<MatchState['phase'], string> = { pick: '고르기', place: '배치', run: '달리기', score: '점수', over: '끝' }

const enc = new TextEncoder()
const dec = new TextDecoder()
/** MultiLink 위의 JSON 메시지 */
export function netOf(link: MultiLink): Net {
  return {
    send(m, urgent) { link.send(enc.encode(JSON.stringify(m)).buffer as ArrayBuffer, urgent) },
    onMessage(cb) {
      return link.onMessage((d, from) => {
        let m: Msg
        try { m = JSON.parse(dec.decode(d)) as Msg } catch { return }
        cb(m, from)
      })
    },
  }
}

type View = { map: string; goal: number; seed: number; seats: number }
function parseView(v: unknown, seats: number): View {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
  return {
    map: typeof o.map === 'string' ? o.map : 'quarry',
    goal: typeof o.goal === 'number' ? o.goal : DEFAULT_GOAL,
    seed: typeof o.seed === 'number' ? o.seed : 0,
    seats: typeof o.seats === 'number' ? o.seats : seats,
  }
}

const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

export function FemTrapGame(props: MultiGameProps) {
  if (props.mode === 'practice') return <Practice onExit={props.onExit} />
  return <MatchScreen {...props} />
}

function Practice({ onExit }: { onExit(): void }) {
  const [map, setMap] = useState<string>(MAP_CHOICES[0])
  const [run, setRun] = useState(0)
  const session = useMemo(
    () => new Session({
      state: initMatch({ seats: 1, map, goal: DEFAULT_GOAL, seed: (Math.random() * 2 ** 32) >>> 0, practice: true, at: Date.now() }),
      mySeat: 0, now: () => Date.now(), net: null,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, run],
  )
  useEffect(() => () => session.dispose(), [session])
  return (
    <Board
      key={`${map}-${run}`}
      session={session}
      names={['나']}
      now={() => Date.now()}
      onExit={onExit}
      practice={
        <div className="femtrap-practice">
          <span className="muted">혼자 연습 · 점수와 JWD는 없습니다</span>
          <span className="femtrap-row">
            {MAP_CHOICES.map((id) => (
              <button key={id} type="button" className={`btn btn-sm${id === map ? ' btn-primary' : ' btn-ghost'}`} onClick={() => setMap(id)}>{MAP_NAMES[id]}</button>
            ))}
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setRun((n) => n + 1)}>처음부터</button>
          </span>
        </div>
      }
    />
  )
}

function MatchScreen(props: Extract<MultiGameProps, { mode: 'match' }>) {
  const { link, mySeat, startAt, serverNow, report, result } = props
  const view = parseView(props.view, props.names.length)
  const session = useMemo(
    () => new Session({ state: initMatch({ seats: view.seats, map: view.map, goal: view.goal, seed: view.seed, at: startAt }), mySeat, now: serverNow, net: netOf(link) }),
    // 판 하나에 하나
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.roundId, link],
  )
  useEffect(() => () => session.dispose(), [session])
  const reported = useRef(false)
  useEffect(() => {
    const check = () => {
      const r = finalReport(session.state)
      if (r && !reported.current) { reported.current = true; report(r) }
    }
    check()
    return session.subscribe(check)
  }, [session, report])
  return <Board session={session} names={props.names} now={serverNow} onExit={props.onExit} result={result} />
}

/** 상자 칸 그림 */
function ItemIcon({ item }: { item: ItemId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (ref.current) drawItemIcon(ref.current, item) }, [item])
  return <canvas ref={ref} className="femtrap-icon" width={64} height={64} aria-hidden="true" />
}

type Keys = { l: boolean; r: boolean; j: boolean; d: boolean }
type RunLocal = { key: string; world: World; body: Body; rec: InputRecorder; sent: boolean; lastPos: number }
type Ghost = { cx: number; cy: number; rot: number; set: boolean }

function Board({ session, names, now, onExit, result, practice }: {
  session: Session
  names: string[]
  now(): number
  onExit(): void
  result?: MultiResult | null
  practice?: React.ReactNode
}) {
  const [, setVer] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const keys = useRef<Keys>({ l: false, r: false, j: false, d: false })
  const runRef = useRef<RunLocal | null>(null)
  const camRef = useRef<Cam>({ x: 0, y: 0, scale: 1 })
  const ghostRef = useRef<Ghost>({ cx: 20, cy: 8, rot: 0, set: false })
  const [rot, setRot] = useState(0)
  const [touch] = useState(coarse)
  const me = session.mySeat
  const st = session.state
  const map = getMap(st.map)
  const hand = st.hand[me]

  // 상태가 바뀌면 다시 그리고, 100ms마다 진행(심장 박동·방장 마감)
  useEffect(() => session.subscribe(() => setVer((n) => n + 1)), [session])
  useEffect(() => {
    const t = setInterval(() => { session.tick(); setVer((n) => n + 1) }, 100)
    return () => clearInterval(t)
  }, [session])
  // 새 라운드면 돌림 처음으로
  useEffect(() => { setRot(0); ghostRef.current.rot = 0; ghostRef.current.set = false }, [st.round, st.phase])

  const bits = () => (keys.current.l ? KEY_L : 0) | (keys.current.r ? KEY_R : 0) | (keys.current.j ? KEY_J : 0) | (keys.current.d ? KEY_D : 0)

  const rotate = useCallback(() => {
    const h = session.state.hand[session.mySeat]
    if (!h) return
    const n = ITEMS[h].rots
    ghostRef.current.rot = (ghostRef.current.rot + 1) % n
    setRot(ghostRef.current.rot)
  }, [session])

  /** 끌고 있는 사물의 기준 칸(사물 가운데가 손끝에 오게) */
  const anchor = (item: ItemId, cx: number, cy: number, r: number): [number, number] => {
    if (item === 'bomb') return [cx, cy]
    const cs = itemCells(item, r)
    const w = Math.max(...cs.map((c) => c[0])) + 1
    const h = Math.max(...cs.map((c) => c[1])) + 1
    return [cx - Math.floor((w - 1) / 2), cy - Math.floor((h - 1) / 2)]
  }
  const ghostCheck = () => {
    const s = session.state
    const h = s.hand[me]
    if (!h || s.phase !== 'place' || s.done[me]) return null
    const g = ghostRef.current
    const [ax, ay] = anchor(h, g.cx, g.cy, g.rot)
    return { item: h, x: ax, y: ay, rot: g.rot, ok: checkPlace(map, s.placed, h, ax, ay, g.rot).ok }
  }
  const [bad, setBad] = useState(false)
  const placeNow = () => {
    const c = ghostCheck()
    if (c?.ok) session.place(c.x, c.y, c.rot)
    setBad(!!c && !c.ok)
  }

  // 키보드
  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
      const k = e.key
      const ph = session.state.phase
      let used = true
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.current.l = v
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.current.r = v
      else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') keys.current.j = v
      else if (k === 'ArrowDown' || k === 's' || k === 'S') keys.current.d = v
      else if ((k === 'r' || k === 'R') && v && ph === 'place') rotate()
      else used = false
      if (used && (ph === 'run' || k === ' ')) e.preventDefault()
    }
    const down = (e: KeyboardEvent) => set(e, true)
    const up = (e: KeyboardEvent) => set(e, false)
    const blur = () => { keys.current = { l: false, r: false, j: false, d: false } }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
  }, [session, rotate])

  // 그리기·달리기(애니메이션 프레임마다)
  useEffect(() => {
    let raf = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const cv = canvasRef.current
      const wrap = wrapRef.current
      if (!cv || !wrap) return
      const s = session.state
      const m = getMap(s.map)
      const t = now()
      // 달리기 진행
      let run = runRef.current
      let tick = 0
      if (s.phase === 'run') {
        const key = `${s.round}:${s.start}`
        if (!run || run.key !== key) {
          run = { key, world: buildWorld(m, s.placed), body: spawn(m), rec: new InputRecorder(), sent: false, lastPos: 0 }
          runRef.current = run
        }
        const runStart = s.start + RUN_DELAY_MS
        tick = Math.max(0, Math.min(RUN_TICKS, Math.floor((t - runStart) / STEP_MS)))
        if (s.runs[me] !== null) run.sent = true
        let guard = 0
        while (!run.sent && !run.body.end && run.body.t < tick && guard++ < 600) {
          const b = bits()
          run.rec.push(b)
          step(run.world, run.body, b)
        }
        if (!run.sent && run.body.end) { run.sent = true; session.submitRun(run.rec.rle) }
        if (t - run.lastPos >= POS_MS && t >= runStart) {
          run.lastPos = t
          const b = run.body
          session.sendPos({ m: 'run', x: b.x, y: b.y, f: b.face, r: s.round, ...(b.end ? { e: b.end.kind } : {}) })
        }
      }
      // 배치 중 내 사물 자리(보기 전용)
      if (s.phase === 'place' && s.hand[me] && !s.done[me] && Math.floor(t / 100) % 2 === 0) {
        const g = ghostRef.current
        if (g.set) session.sendPos({ m: 'place', cx: g.cx, cy: g.cy, rot: g.rot, r: s.round })
      }
      // 캔버스 크기
      const dpr = window.devicePixelRatio || 1
      const w = wrap.clientWidth
      const h = wrap.clientHeight
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr)
        cv.height = Math.round(h * dpr)
      }
      const g = cv.getContext('2d')
      if (!g || w === 0 || h === 0) return
      const following = s.phase === 'run' && run && !run.body.end
      const cam = following ? followCam(w, h, run!.body.x / 256, run!.body.y / 256 - 10) : fitCam(w, h)
      camRef.current = cam
      g.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, -cam.x * cam.scale * dpr, -cam.y * cam.scale * dpr)
      drawMap(g, m, t, s.phase === 'place')
      const body = s.phase === 'run' ? run?.body : undefined
      drawPlaced(g, s.placed, tick, s.phase === 'run' ? run!.world : null, (id) => {
        const at = body?.crumble[id]
        return at !== undefined && body!.t >= at + CRUMBLE_DELAY
      })
      // 다른 사람이 끌고 있는 사물
      if (s.phase === 'place') {
        session.peers.forEach((p, seat) => {
          const it = s.hand[seat]
          if (!p || p.m !== 'place' || p.r !== s.round || !it || s.done[seat] || seat === me) return
          const [ax, ay] = anchor(it, p.cx, p.cy, p.rot)
          drawItem(g, it, ax, ay, p.rot, { ghost: 'ok', t: 0 })
        })
        const c = ghostCheck()
        if (c && ghostRef.current.set) drawItem(g, c.item, c.x, c.y, c.rot, { ghost: c.ok ? 'ok' : 'bad', t: 0, dir: 0 })
      }
      // 캐릭터
      const sx = m.start.x * 256 * CELL_U + 128 * CELL_U
      const sy = (m.start.y + 1) * 256 * CELL_U
      for (let seat = 0; seat < s.seats; seat++) {
        if (seat === me) continue
        const p = session.peers[seat]
        if (s.phase === 'run' && p && p.m === 'run' && p.r === s.round) {
          drawJelly(g, seat, p.x, p.y, { face: p.f, name: names[seat], ghost: true, dead: p.e === 'dead', time: t })
        } else if (s.phase !== 'run') {
          drawJelly(g, seat, sx + (seat - me) * 6 * 256, sy, { name: names[seat], ghost: true, time: t })
        }
      }
      if (body) drawJelly(g, me, body.x, body.y, { face: body.face, name: names[me], dead: body.end?.kind === 'dead', time: t })
      else drawJelly(g, me, sx, sy, { name: names[me], time: t })
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, names, now])

  // 배치: 손끝·마우스 → 칸
  const toCell = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect()
    const cam = camRef.current
    const wx = (e.clientX - rect.left) / cam.scale + cam.x
    const wy = (e.clientY - rect.top) / cam.scale + cam.y
    const lift = e.pointerType === 'touch' ? 2 : 0
    return [Math.floor(wx / CELL_U), Math.floor(wy / CELL_U) - lift]
  }
  const onPointer = (e: ReactPointerEvent<HTMLCanvasElement>, kind: 'down' | 'move' | 'up') => {
    if (session.state.phase !== 'place' || !hand || st.done[me]) return
    if (kind === 'move' && e.pointerType !== 'mouse' && e.buttons === 0) return
    const [cx, cy] = toCell(e)
    const g = ghostRef.current
    g.cx = cx
    g.cy = cy
    g.set = true
    setBad(false)
    if (kind === 'down' && e.pointerType === 'mouse') placeNow()
  }

  const hold = (k: keyof Keys) => ({
    onPointerDown: (e: ReactPointerEvent) => { e.preventDefault(); keys.current[k] = true },
    onPointerUp: () => { keys.current[k] = false },
    onPointerLeave: () => { keys.current[k] = false },
    onPointerCancel: () => { keys.current[k] = false },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  })

  const t = now()
  const runStart = st.start + RUN_DELAY_MS
  const left = Math.max(0, Math.ceil(((st.phase === 'run' ? Math.min(st.end, runStart + RUN_MS) : st.end) - t) / 1000))
  const countdown = st.phase === 'run' && t < runStart ? Math.ceil((runStart - t) / 1000) : null
  const host = session.host()
  const myRun = st.phase === 'run' ? runRef.current?.body.end ?? null : null
  const last = st.history[st.history.length - 1]
  const order = Array.from({ length: st.seats }, (_, i) => i).sort((a, b) => st.score[b] - st.score[a] || a - b)

  let hint = ''
  if (st.phase === 'pick') hint = hand ? '다른 사람이 고르기를 기다리는 중입니다' : '상자에서 사물을 하나 고르세요'
  else if (st.phase === 'place') {
    if (!hand) hint = '이번 라운드에는 놓을 사물이 없습니다'
    else if (st.done[me]) hint = '놓았습니다. 다른 사람을 기다리는 중입니다'
    else hint = touch ? '맵을 눌러 자리를 고른 뒤 「놓기」를 누르세요' : '마우스로 자리를 고르고 클릭해 놓습니다. R로 돌립니다'
  } else if (st.phase === 'run') {
    if (countdown !== null) hint = '곧 출발합니다'
    else if (myRun?.kind === 'goal') hint = '골인했습니다!'
    else if (myRun?.kind === 'dead') hint = '탈락했습니다'
    else if (myRun?.kind === 'time') hint = '시간이 다 됐습니다'
    else hint = touch ? '' : '← → 이동, 스페이스 점프, ↓ 얇은 판에서 내려가기'
  }

  return (
    <div className="femtrap">
      <div className="femtrap-top">
        <span className="femtrap-title">{manifest.name}</span>
        <span className="femtrap-phase">{st.round}라운드 · {PHASE_NAME[st.phase]}{st.phase !== 'over' && st.phase !== 'score' ? ` · ${left}초` : ''}</span>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onExit}>나가기</button>
      </div>
      {practice}
      <div className="femtrap-players" aria-label="점수">
        {Array.from({ length: st.seats }, (_, i) => (
          <span key={i} className={`femtrap-chip${session.alive(i) ? '' : ' femtrap-off'}${i === me ? ' femtrap-me' : ''}`}>
            <span className="femtrap-dot" style={{ background: JELLY[i % JELLY.length] }} />
            {names[i] ?? '?'}{st.seats > 1 && i === host ? ' ★' : ''}
            {!practice && <b>{st.score[i]}</b>}
          </span>
        ))}
        {!practice && <span className="muted femtrap-goal">목표 {st.goal}점</span>}
      </div>
      <div className={`femtrap-stage${st.phase === 'run' ? ' femtrap-running' : ''}`} ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="femtrap-canvas"
          onPointerDown={(e) => onPointer(e, 'down')}
          onPointerMove={(e) => onPointer(e, 'move')}
          onPointerUp={(e) => onPointer(e, 'up')}
        />
        {countdown !== null && <div className="femtrap-count" aria-live="polite">{countdown}</div>}
      </div>
      <div className="femtrap-panel">
        {hint && <p className="muted femtrap-hint">{hint}</p>}
        {bad && st.phase === 'place' && !st.done[me] && <p className="form-error femtrap-hint" role="alert">그 자리에는 놓을 수 없습니다</p>}
        {st.phase === 'pick' && (
          <div className="femtrap-box" role="list" aria-label="상자">
            {st.box.map((b, slot) => (
              <button
                key={slot}
                type="button"
                role="listitem"
                className={`femtrap-card${b.by !== null ? ' femtrap-taken' : ''}${b.by === me ? ' femtrap-mine' : ''}`}
                disabled={b.by !== null || !!hand}
                onClick={() => session.pick(slot)}
              >
                <ItemIcon item={b.item} />
                <span>{ITEMS[b.item].name}</span>
                {b.by !== null && <small style={{ color: JELLY[b.by % JELLY.length] }}>{names[b.by] ?? '?'}</small>}
              </button>
            ))}
          </div>
        )}
        {st.phase === 'place' && hand && !st.done[me] && (
          <div className="femtrap-row">
            <span className="femtrap-holding"><ItemIcon item={hand} />{ITEMS[hand].name}</span>
            {ITEMS[hand].rots > 1 && <button type="button" className="btn" onClick={rotate}>돌리기{touch ? '' : ' (R)'} {rot + 1}/{ITEMS[hand].rots}</button>}
            <button type="button" className="btn btn-primary" onClick={placeNow}>놓기</button>
          </div>
        )}
        {st.phase === 'run' && touch && countdown === null && !myRun && (
          <div className="femtrap-pad">
            <button type="button" className="btn" aria-label="왼쪽" {...hold('l')}>◀</button>
            <button type="button" className="btn" aria-label="오른쪽" {...hold('r')}>▶</button>
            <button type="button" className="btn" aria-label="내려가기" {...hold('d')}>▼</button>
            <button type="button" className="btn btn-primary" aria-label="점프" {...hold('j')}>점프</button>
          </div>
        )}
        {(st.phase === 'score' || st.phase === 'over') && last && !practice && (
          <ScoreBoard st={st} names={names} order={order} />
        )}
        {st.phase === 'score' && last && practice && (
          <p className="femtrap-hint">{last.results[me]?.end === 'goal' ? '골인했습니다' : '골에 닿지 못했습니다'}</p>
        )}
        {st.phase === 'over' && <Final st={st} names={names} result={result ?? null} />}
      </div>
    </div>
  )
}

function ScoreBoard({ st, names, order }: { st: MatchState; names: string[]; order: number[] }) {
  const last = st.history[st.history.length - 1]
  const scale = Math.max(st.goal, ...st.score)
  return (
    <div className="femtrap-score" aria-label="점수판">
      {last.void && (
        <p className="muted femtrap-hint">{last.results.every((r) => r?.end === 'goal') ? '모두 골인해 이번 라운드는 점수가 없습니다' : '아무도 골인하지 못해 이번 라운드는 점수가 없습니다'}</p>
      )}
      {order.map((seat) => {
        const gain = roundTotal(last, seat)
        const before = st.score[seat] - gain
        const seg = (v: number, cls: string) => (v > 0 ? <span className={cls} style={{ width: `${(v / scale) * 100}%` }} /> : null)
        return (
          <div key={seat} className="femtrap-bar-row">
            <span className="femtrap-bar-name"><span className="femtrap-dot" style={{ background: JELLY[seat % JELLY.length] }} />{names[seat] ?? '?'}</span>
            <span className="femtrap-bar">
              {seg(before, 'seg-before')}{seg(last.goal[seat], 'seg-goal')}{seg(last.first[seat], 'seg-first')}{seg(last.solo[seat], 'seg-solo')}{seg(last.trap[seat], 'seg-trap')}
              <i className="femtrap-goal-line" style={{ left: `${(st.goal / scale) * 100}%` }} />
            </span>
            <b>{st.score[seat]}{gain > 0 ? ` (+${gain})` : ''}</b>
          </div>
        )
      })}
      <p className="femtrap-legend"><span className="seg-goal" />골인 <span className="seg-first" />첫 골인 <span className="seg-solo" />혼자 골인 <span className="seg-trap" />함정</p>
    </div>
  )
}

function Final({ st, names, result }: { st: MatchState; names: string[]; result: MultiResult | null }) {
  const rk = ranks(st.score)
  return (
    <div className="femtrap-final">
      <p className="femtrap-hint"><b>{rk.map((r, i) => (r === 1 ? names[i] : null)).filter(Boolean).join(', ')}</b> 1등입니다</p>
      {!result && <p className="muted femtrap-hint">점수표를 서버에서 맞춰 보는 중입니다</p>}
      {result?.void && <p className="muted femtrap-hint">점수표가 서로 맞지 않아 이번 판은 무효입니다. 판돈은 돌려받습니다</p>}
      {result && !result.void && result.gold.some((g) => g > 0) && (
        <p className="femtrap-hint">{result.gold.map((g, i) => (g > 0 ? `${names[i]} +${g.toLocaleString('ko-KR')} JWD` : null)).filter(Boolean).join(' · ')}</p>
      )}
    </div>
  )
}
