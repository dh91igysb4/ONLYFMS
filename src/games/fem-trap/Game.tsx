// 펨트랩 화면(설계 §8). 2D 픽셀 캔버스 + 단계별 아래 판. 고르기 상자는 게임 화면 위에 겹친다.
// 방 판(match): 판 연결(MultiLink) 위에서 Session이 사건을 주고받고, 끝나면 최종 점수표를 report한다.
// 혼자 연습(practice): 연결 없이 같은 Session을 내 화면이 방장으로 돌린다(점수·골드 없음).
// 캐릭터는 각자의 펨타듀 밸리 캐릭터(looks.ts), 그림은 art.ts·draw.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { MultiGameProps, MultiLink, MultiResult } from '../ui.ts'
import { useAuth } from '../../platform/auth/AuthProvider.tsx'
import type { Outfit } from '../fishing/wardrobe.ts'
import { manifest } from './manifest.ts'
import { DEFAULT_GOAL, MAP_CHOICES, logic } from './logic.ts'
import { CELL_U, MAP_NAMES, getMap } from './maps.ts'
import { BOMB_RADIUS, ITEMS, checkPlace, isBomb, itemCells, type ItemId, type Placed } from './items.ts'
import {
  BOX_DELAY, CRUMBLE_DELAY, InputRecorder, KEY_D, KEY_J, KEY_L, KEY_R, KEY_S, KEY_X, RUN_TICKS, HZ, START_GUARD_TICKS, addTouch, buildWorld, heightOf, resimulate, spawn, step,
  type Body, type How, type World,
} from './physics.ts'
import { CAP_STEPS, RUN_DELAY_MS, finalReport, initMatch, picksPer, ranks, roundTotal, toPlace, type MatchState } from './match.ts'
import { Session, type Msg, type Net, type Pos } from './session.ts'
import {
  POSE_CODE, SEAT_COLORS, beginFrame, camCenter, drawDark, drawItem, drawItemIcon, drawMap, drawPlaced, drawPlayer, drawStartLine, drawTags, endFrame, followCam,
  placeCam, placeFits, poseHeight, poseOf,
  type Cam, type Pose, type Tag,
} from './draw.ts'
import { Effects, HOW_CODE, fatePose } from './fx.ts'
import { useLooks } from './looks.ts'
import './fem-trap.css'

const STEP_MS = 1000 / 60
const POS_MS = 66
/** 달리는 중 이만큼 아무 입력이 없으면 자동 기권(시간제한이 없어 한 사람이 라운드를 붙잡지 않게), 그 5초 전부터 알린다 */
const AFK_MS = 20_000
const AFK_WARN_MS = 15_000
/** 끝난 뒤 기록을 보내기까지(연출이 보이게) */
const END_SHOW_MS = 1_200
/** 배치 카메라를 키·화면 가장자리로 미는 빠르기(u/ms) */
const PAN_SPEED = 0.6
/** 끝난 까닭 문구 */
const HOW_TEXT: Record<How, string> = {
  goal: '골인했습니다!', time: '시간이 다 됐습니다', quit: '기권했습니다', water: '물에 빠졌습니다', fall: '떨어졌습니다',
  spike: '가시에 찔렸습니다', saw: '톱날에 맞았습니다', bullet: '대포알에 맞았습니다', ball: '가시 공에 찔렸습니다', flip: '뒤집개 가시에 찔렸습니다',
  flame: '불에 탔습니다', spin: '회전 톱에 맞았습니다', hole: '소용돌이에 빨려 들어갔습니다', door: '문에 끼었습니다', trig: '숨은 가시에 찔렸습니다', wreck: '쇠공에 맞았습니다',
  arrow: '화살에 맞았습니다', stone: '돌에 맞았습니다', prop: '프로펠러에 닿았습니다', bite: '꽃에 물렸습니다', bee: '벌에 쏘였습니다',
  crush: '판자에 끼었습니다', icicle: '고드름에 맞았습니다', cart: '광차에 치였습니다', punch: '주먹에 맞았습니다',
}
/** 사후 골인(v13) */
const POST_TEXT = '시체가 골에 들어가 사후 골인했습니다!'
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
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * 키보드는 글자(e.key)가 아니라 자판 자리(e.code)로 읽는다: 한글 입력 상태에서는 e.key가 'ㄱ'·'ㅈ' 같은 자모라 R·WASD가 먹지 않았다.
 * 왼쪽 A·←, 오른쪽 D·→, 점프 W·↑·스페이스, 웅크리기 S·↓, 달리기 Shift, 돌리기 R, 기권 K(W 옆 Q는 잘못 누르기 쉬워 피했다).
 * 배치 단계에서는 이동 키가 화면을 민다
 */
export function keyAction(code: string): 'l' | 'r' | 'j' | 'd' | 's' | 'rotate' | 'quit' | null {
  switch (code) {
    case 'KeyA': case 'ArrowLeft': return 'l'
    case 'KeyD': case 'ArrowRight': return 'r'
    case 'KeyW': case 'ArrowUp': case 'Space': return 'j'
    case 'KeyS': case 'ArrowDown': return 'd'
    case 'ShiftLeft': case 'ShiftRight': return 's'
    case 'KeyR': return 'rotate'
    case 'KeyK': return 'quit'
    default: return null
  }
}

/** 전체화면 요청·해제는 실패해도(거절·미지원) 조용히 넘긴다 */
function ignoreRejection(fn: () => Promise<void> | void): void {
  try {
    void Promise.resolve(fn()).catch(() => {})
  } catch {
    /* 지원하지 않는 브라우저 */
  }
}

export function FemTrapGame(props: MultiGameProps) {
  if (props.mode === 'practice') return <Practice onExit={props.onExit} />
  return <MatchScreen {...props} />
}

function Practice({ onExit }: { onExit(): void }) {
  const { profile } = useAuth()
  const looks = useLooks([profile?.handle ?? null])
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
      looks={looks}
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
  const looks = useLooks(props.names)
  const session = useMemo(
    () => new Session({ state: initMatch({ seats: view.seats, map: view.map, goal: view.goal, seed: view.seed, at: startAt }), mySeat, now: serverNow, net: netOf(link), version: logic.version }),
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
  return <Board session={session} names={props.names} looks={looks} now={serverNow} onExit={props.onExit} result={result} />
}

/** 상자 칸 그림 */
function ItemIcon({ item, size = 56 }: { item: ItemId; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (ref.current) drawItemIcon(ref.current, item, size) }, [item, size])
  return <canvas ref={ref} className="femtrap-icon" style={{ width: size, height: size }} aria-hidden="true" />
}

type Keys = { l: boolean; r: boolean; j: boolean; d: boolean; s: boolean }
/** 위치 메시지에 붙이는 내가 무너지는 발판을 밟은 걸음(v12: [id, 걸음, …], 뒤에서 64번) */
function crumbleMsg(b: Body): { c?: number[] } {
  return b.mine.length > 0 ? { c: b.mine.slice(-128) } : {}
}

type RunLocal = {
  key: string; world: World; body: Body; rec: InputRecorder; sent: boolean; lastPos: number; endAt: number; ash: boolean
  /** 다른 사람들이 무너지는 발판을 밟은 걸음(좌석 → `id:걸음` 모음, v12) */
  ext: Map<number, Set<string>>
}
type Ghost = { cx: number; cy: number; rot: number; set: boolean }
/** 다른 사람 캐릭터의 보이는 자리(받은 위치로 부드럽게 따라간다) */
type Shown = { x: number; y: number; r: number }
/** 캔버스 위 손끝·마우스(화면 px, 캔버스 기준) */
type Pointer = { x: number; y: number; on: boolean; touch: boolean }

function Board({ session, names, looks, now, onExit, result, practice }: {
  session: Session
  names: string[]
  looks: (Outfit | null)[]
  now(): number
  onExit(): void
  result?: MultiResult | null
  practice?: React.ReactNode
}) {
  const [, setVer] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const keys = useRef<Keys>({ l: false, r: false, j: false, d: false, s: false })
  const runRef = useRef<RunLocal | null>(null)
  const camRef = useRef<Cam>({ x: 0, y: 0, scale: 1 })
  const ghostRef = useRef<Ghost>({ cx: 20, cy: 8, rot: 0, set: false })
  const shownRef = useRef<(Shown | null)[]>([])
  const looksRef = useRef(looks)
  looksRef.current = looks
  const fxRef = useRef<Effects>(new Effects())
  /** 배치 카메라가 보는 가운데(u) */
  const panRef = useRef<{ cx: number; cy: number } | null>(null)
  const pointerRef = useRef<Pointer>({ x: 0, y: 0, on: false, touch: false })
  /** 달리기 카메라가 앞쪽으로 당겨 보는 정도(u) */
  const lookRef = useRef(0)
  const lastFrameRef = useRef(0)
  /** 마지막 입력 시각(잠수 기권) */
  const inputAtRef = useRef(0)
  /** 기권 요청: 다음 걸음에 기권 키를 넣는다 */
  const quitRef = useRef(false)
  /** 폭탄 효과: 지난 상태의 놓음 여부 */
  /** 지난 화면에서 좌석마다 놓은 수(폭탄 연출을 한 번만) */
  const doneRef = useRef<number[]>([])
  const myBombRef = useRef<[number, number] | null>(null)
  const placedRef = useRef<{ placed: readonly Placed[]; world: World } | null>(null)
  const [afk, setAfk] = useState(false)
  const afkShown = useRef(false)
  const [rot, setRot] = useState(0)
  const [touch] = useState(coarse)
  /** 터치 「달리기」 단추(누를 때마다 켜고 끈다) */
  const [runOn, setRunOn] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  /** 사용자가 지금 전체화면을 원하는지, 요소 전체화면 요청이 아직 끝나지 않았는지 */
  const wantFull = useRef(false)
  const fullPending = useRef(false)
  const me = session.mySeat
  const st = session.state
  const map = getMap(st.map)
  /** 지금 놓을 사물(2인 판은 두 개를 차례로, v13) */
  const hand = toPlace(st, me)
  /** 아직 상자에서 더 집을 수 있는가 */
  const canPick = st.hand[me] === null || (picksPer(st) === 2 && st.hand2[me] === null)

  // 상태가 바뀌면 다시 그리고, 100ms마다 진행(심장 박동·방장 마감)
  useEffect(() => session.subscribe(() => setVer((n) => n + 1)), [session])
  useEffect(() => {
    const t = setInterval(() => { session.tick(); setVer((n) => n + 1) }, 100)
    return () => clearInterval(t)
  }, [session])
  // 새 라운드면 돌림 처음으로
  useEffect(() => { setRot(0); ghostRef.current.rot = 0; ghostRef.current.set = false }, [st.round, st.phase])

  const bits = () => (keys.current.l ? KEY_L : 0) | (keys.current.r ? KEY_R : 0) | (keys.current.j ? KEY_J : 0) | (keys.current.d ? KEY_D : 0) | (keys.current.s ? KEY_S : 0) | (quitRef.current ? KEY_X : 0)
  const giveUp = useCallback(() => { if (session.state.phase === 'run') quitRef.current = true }, [session])

  const rotate = useCallback(() => {
    const h = toPlace(session.state, session.mySeat)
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
    const h = toPlace(s, me)
    if (!h || s.phase !== 'place' || s.done[me]) return null
    const g = ghostRef.current
    const [ax, ay] = anchor(h, g.cx, g.cy, g.rot)
    return { item: h, x: ax, y: ay, rot: g.rot, ok: checkPlace(map, s.placed, h, ax, ay, g.rot).ok }
  }
  const [bad, setBad] = useState(false)
  const placeNow = () => {
    const c = ghostCheck()
    if (c?.ok) {
      if (isBomb(c.item)) myBombRef.current = [c.x, c.y]
      session.place(c.x, c.y, c.rot)
    }
    setBad(!!c && !c.ok)
  }

  // 키보드(자판 자리로 읽는다: keyAction)
  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
      const a = keyAction(e.code)
      if (a === null) return
      const ph = session.state.phase
      if (v) inputAtRef.current = performance.now()
      if (a === 'rotate') {
        if (v && ph === 'place' && !e.repeat) rotate()
      } else if (a === 'quit') {
        if (v && !e.repeat) giveUp()
      } else keys.current[a] = v
      // 달리기·배치 중에는 방향키·스페이스로 화면이 움직이지 않게
      if (ph === 'run' || ph === 'place' || e.code === 'Space') e.preventDefault()
    }
    const down = (e: KeyboardEvent) => set(e, true)
    const up = (e: KeyboardEvent) => set(e, false)
    const blur = () => { keys.current = { l: false, r: false, j: false, d: false, s: false }; setRunOn(false) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
  }, [session, rotate, giveUp])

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
      const pnow = performance.now()
      const dtMs = lastFrameRef.current === 0 ? 16.7 : Math.min(50, pnow - lastFrameRef.current)
      lastFrameRef.current = pnow
      const lk = looksRef.current
      const fx = fxRef.current
      // 달리기 진행
      let run = runRef.current
      let tick = Math.max(0, Math.floor((t - s.start) / STEP_MS))
      const runStart = s.start + RUN_DELAY_MS
      if (s.phase === 'run') {
        const key = `${s.round}:${s.start}`
        if (!run || run.key !== key) {
          const body = spawn(m)
          body.ev = []
          run = { key, world: buildWorld(m, s.placed), body, rec: new InputRecorder(), sent: false, lastPos: 0, endAt: 0, ash: false, ext: new Map() }
          runRef.current = run
          fx.reset()
          quitRef.current = false
          inputAtRef.current = pnow
          setAfk(false)
        }
        tick = Math.max(0, Math.min(RUN_TICKS, Math.floor((t - runStart) / STEP_MS)))
        if (s.runs[me] !== null) run.sent = true
        const body = run.body
        // 잠수: 출발 뒤 입력이 없으면 알리고, 더 없으면 기권
        if (!run.sent && !body.end && t >= runStart) {
          const idle = pnow - Math.max(inputAtRef.current, pnow - (t - runStart))
          if (idle >= AFK_MS) quitRef.current = true
          const warn = idle >= AFK_WARN_MS
          if (warn !== afkShown.current) { afkShown.current = warn; setAfk(warn) }
        }
        // 무너지는 발판은 함께 쓴다(v6): 다른 사람이 밟은 걸음을 받아 둔다. 소식이 늦어 이미 사라졌어야 했으면 내 몸을 처음부터 다시 돌린다
        let resim = false
        session.peers.forEach((p, seat) => {
          if (seat === me || !p || p.m !== 'run' || p.r !== s.round || !Array.isArray(p.c)) return
          let seen = run!.ext.get(seat)
          if (!seen) run!.ext.set(seat, (seen = new Set()))
          for (let i = 0; i + 1 < Math.min(p.c.length, 128); i += 2) {
            const id = p.c[i]
            const at = p.c[i + 1]
            // 줍는 것(v13)·벌집(v14)은 가장 먼저 닿은 사람 것
            const pick = run!.world.picks.some((q) => q.id === id) || run!.world.hives.some((q) => q.id === id)
            const boxer = run!.world.boxers.some((q) => q.id === id)
            if (!Number.isInteger(id) || !Number.isInteger(at) || at < 0 || (run!.world.hp[id] === undefined && !pick && !boxer)) continue
            const key = `${id}:${at}`
            if (seen.has(key)) continue
            seen.add(key)
            // 줍는 것(v13): 내가 주운 것을 남이 먼저 주웠으면 내 몸을 다시 돌린다(가장 이른 걸음, 같으면 앞 좌석이 갖는다)
            if (pick) {
              const k = body.mine.findIndex((v, j) => j % 2 === 0 && v === id)
              const myAt = k >= 0 ? body.mine[k + 1] : Infinity
              addTouch(run!.world, body, id, at)
              const mine = body.got.includes(id) || body.bees.some((e) => e.id === id)
              if (mine && (at < myAt || (at === myAt && seat < me)) && !run!.sent) resim = true
              continue
            }
            // 펀치 상자 발판(v14): 남이 건드린 소식이 늦어 주먹이 이미 나갔어야 했으면 다시 돌린다
            if (boxer) {
              addTouch(run!.world, body, id, at)
              if (at + BOX_DELAY <= body.t && !run!.sent && (!body.end || body.corpse > 0)) resim = true
              continue
            }
            const was = body.crumble[id]
            if (was !== undefined && was <= at) continue
            // 이 걸음으로 무너지는 때가 정해지거나 앞당겨졌고, 그때가 이미 지났으면 다시 돌린다
            const trig = addTouch(run!.world, body, id, at)
            if (trig >= 0 && trig !== was && trig + CRUMBLE_DELAY <= body.t && !run!.sent && (!body.end || body.corpse > 0)) resim = true
          }
        })
        if (resim) {
          const known: Record<number, number[]> = {}
          run.ext.forEach((seen) => seen.forEach((key) => { const [id, at] = key.split(':').map(Number); (known[id] ??= []).push(at) }))
          const nb = resimulate(run.world, run.rec.rle, known, tick)
          nb.ev = []
          Object.assign(body, nb)
        }
        let guard = 0
        // 산 몸은 입력을 기록하며, 시체(v13)는 입력 없이 멈출 때까지 돌린다(기록은 산 동안만)
        while (!run.sent && body.t < tick && guard++ < 600) {
          if (!body.end) {
            const b = bits()
            run.rec.push(b)
            step(run.world, body, b)
          } else if (body.corpse > 0) step(run.world, body, 0)
          else break
        }
        for (const e of body.ev ?? []) fx.event(e, pnow)
        if (body.ev) body.ev.length = 0
        if (!body.end) {
          fx.slide(body, pnow)
        }
        fx.crumbles(body, s.placed, body.end ? Math.max(tick, body.t) : body.t)
        if (body.end && run.endAt === 0) {
          run.endAt = pnow
          if (afkShown.current) { afkShown.current = false; setAfk(false) }
        }
        // 시체는 밀려 움직이고, 골에 들어가면 사후 골인 연출로 바뀐다(fate가 자리만 따라간다)
        if (body.end) fx.fate(me, body.end.how, body.x, body.y, body.face, pnow, heightOf(body))
        // 끝난 모습(죽음·골인 연출)이 보이게 조금 뒤에 보낸다: 마지막 사람이 보내면 바로 점수로 넘어가므로. 시체가 멈출 때까지 기다린다
        if (!run.sent && body.end && body.corpse <= 0 && pnow - run.endAt >= END_SHOW_MS) { run.sent = true; session.submitRun(run.rec.rle) }
        if (t - run.lastPos >= POS_MS && t >= runStart) {
          run.lastPos = t
          const pose = poseOf(body)
          session.sendPos({
            m: 'run', x: body.x, y: body.y, f: pose === 'wall' ? (-body.touch as 1 | -1) : body.face, r: s.round, s: POSE_CODE.indexOf(pose),
            ...(body.end ? { e: body.end.kind, h: HOW_CODE.indexOf(body.end.how) } : {}),
            ...crumbleMsg(body),
          })
        }
      }
      // 배치 중 내 사물 자리(보기 전용)
      if (s.phase === 'place' && toPlace(s, me) && Math.floor(t / 100) % 2 === 0) {
        const g = ghostRef.current
        if (g.set) session.sendPos({ m: 'place', cx: g.cx, cy: g.cy, rot: g.rot, r: s.round })
      }
      // 폭탄이 터지면(누가 폭탄류를 놓은 순간)
      if (s.phase === 'place') {
        for (let seat = 0; seat < s.seats; seat++) {
          // 방금 놓은 사물(2인 판은 두 번째일 수 있다)
          const n = s.put[seat]
          const item = n > (doneRef.current[seat] ?? 0) ? (n === 1 ? s.hand[seat] : s.hand2[seat]) : null
          if (item && isBomb(item)) {
            const p = session.peers[seat]
            const at = seat === me ? myBombRef.current : p && p.m === 'place' ? [p.cx, p.cy] as [number, number] : null
            if (at) fx.explode(at[0], at[1], BOMB_RADIUS[item] ?? 1)
          }
        }
      }
      doneRef.current = s.phase === 'place' ? [...s.put] : []
      // 캔버스 크기
      const dpr = window.devicePixelRatio || 1
      const w = wrap.clientWidth
      const h = wrap.clientHeight
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr)
        cv.height = Math.round(h * dpr)
      }
      const main = cv.getContext('2d')
      if (!main || w === 0 || h === 0) return
      // 카메라
      let cam: Cam
      const body = s.phase === 'run' ? run?.body ?? null : null
      // 처음엔 출발 자리가 왼쪽에 보이게
      if (!panRef.current) panRef.current = { cx: m.start.x * CELL_U + 200, cy: m.start.y * CELL_U }
      const pan = panRef.current
      if (body && (!body.end || pnow - run!.endAt < 1400)) {
        // 내 캐릭터: 바라보는 쪽을 조금 더 보여 준다
        lookRef.current += ((body.end ? 0 : body.face * 36) - lookRef.current) * Math.min(1, dtMs / 260)
        cam = followCam(w, h, body.x / 256 + lookRef.current, body.y / 256 - 20, dpr)
      } else if (body) {
        // 끝난 뒤: 아직 달리는 사람을 따라 본다
        let target: Shown | null = null
        for (let seat = 0; seat < s.seats; seat++) {
          const p = session.peers[seat]
          const sh = shownRef.current[seat]
          if (seat !== me && p && p.m === 'run' && p.r === s.round && !p.e && sh) { target = sh; break }
        }
        cam = target ? followCam(w, h, target.x / 256, target.y / 256 - 20, dpr) : placeCam(w, h, pan.cx, pan.cy, dpr)
      } else {
        // 고르기·배치·점수: 키(A·D·W·S, 방향키)와 화면 가장자리로 민다
        if (!placeFits(w, h, dpr)) {
          let vx = (keys.current.r ? 1 : 0) - (keys.current.l ? 1 : 0)
          let vy = (keys.current.d ? 1 : 0) - (keys.current.j ? 1 : 0)
          const pt = pointerRef.current
          if (pt.on && s.phase === 'place') {
            const edge = pt.touch ? Math.max(28, w * 0.12) : 28
            if (pt.x < edge) vx = -1
            else if (pt.x > w - edge) vx = 1
            if (pt.y < edge * 0.6) vy = -1
            else if (pt.y > h - edge * 0.6) vy = 1
          }
          const c0 = placeCam(w, h, pan.cx, pan.cy, dpr)
          const [ccx, ccy] = camCenter(c0, w, h)
          pan.cx = ccx + vx * PAN_SPEED * dtMs
          pan.cy = ccy + vy * PAN_SPEED * dtMs
        }
        cam = placeCam(w, h, pan.cx, pan.cy, dpr)
      }
      camRef.current = cam
      // 화면이 밀리면 손끝·마우스 아래 칸도 바뀐다
      if (s.phase === 'place' && pointerRef.current.on && toPlace(s, me)) {
        const pt = pointerRef.current
        const gh = ghostRef.current
        gh.cx = Math.floor((pt.x / cam.scale + cam.x) / CELL_U)
        gh.cy = Math.floor((pt.y / cam.scale + cam.y) / CELL_U) - (pt.touch ? 2 : 0)
        gh.set = true
      }
      const g = beginFrame(cam, w, h)
      if (!g) return
      drawMap(g, m, t, s.phase === 'place')
      // 놓인 사물(달리기 밖에서도 움직이는 모습을 미리 보여 준다)
      let world: World | null = s.phase === 'run' && run ? run.world : null
      if (!world) {
        if (!placedRef.current || placedRef.current.placed !== s.placed) placedRef.current = { placed: s.placed, world: buildWorld(m, s.placed) }
        world = placedRef.current.world
      }
      // 내 몸의 세계 시계(모래시계를 주우면 반 속도, v13)로 함정을 그린다
      drawPlaced(g, s.placed, body ? body.wt + Math.max(0, tick - body.t) : tick, world, body, (cx, cy) => fx.springMs(cx, cy, pnow))
      if (s.phase === 'place' || (body?.startGuard && !body.end)) drawStartLine(g, m)
      // 다른 사람이 끌고 있는 사물
      if (s.phase === 'place') {
        session.peers.forEach((p, seat) => {
          const it = toPlace(s, seat)
          if (!p || p.m !== 'place' || p.r !== s.round || !it || seat === me) return
          const [ax, ay] = anchor(it, p.cx, p.cy, p.rot)
          drawItem(g, it, ax, ay, p.rot, { ghost: 'ok', t: tick, dir: p.rot })
        })
        const c = ghostCheck()
        if (c && ghostRef.current.set) drawItem(g, c.item, c.x, c.y, c.rot, { ghost: c.ok ? 'ok' : 'bad', t: tick, dir: c.rot, hint: true })
      }
      // 캐릭터(이름표는 키운 뒤 화면 해상도로)
      const sx = m.start.x * 256 * CELL_U + 128 * CELL_U
      const sy = (m.start.y + 1) * 256 * CELL_U
      const tags: Tag[] = []
      for (let seat = 0; seat < s.seats; seat++) {
        if (seat === me) continue
        const p = session.peers[seat]
        if (s.phase === 'run' && p && p.m === 'run' && p.r === s.round) {
          const sh = shownRef.current[seat]
          const smooth = sh && sh.r === s.round && Math.abs(sh.x - p.x) < 40 * 256 && Math.abs(sh.y - p.y) < 40 * 256
          const shown: Shown = smooth ? { x: sh.x + (p.x - sh.x) * 0.35, y: sh.y + (p.y - sh.y) * 0.35, r: s.round } : { x: p.x, y: p.y, r: s.round }
          shownRef.current[seat] = shown
          const code = (p as Extract<Pos, { m: 'run' }>).s ?? 0
          const pose: Pose = POSE_CODE[code] ?? 'idle'
          if (p.e) fx.fate(seat, HOW_CODE[p.h ?? -1] ?? (p.e === 'goal' ? 'goal' : p.e === 'time' ? 'time' : 'spike'), shown.x, shown.y, p.f, pnow, pose === 'crouch' ? 24 * 256 : undefined)
          else fx.peer(seat, code, shown.x, shown.y)
          const fate = fx.fates.get(seat)
          const fp = fate ? fatePose(fate, pnow - fate.at) : undefined
          const fx0 = fate ? fate.x : shown.x
          const fy0 = fate ? fate.y : shown.y
          drawPlayer(g, lk[seat] ?? null, fx0, fy0, { face: fate ? fate.face : p.f, pose: fate ? 'idle' : pose, time: t, ghost: true, wall: pose === 'wall' ? -p.f : 0, fate: fp })
          if (!fp?.hide) tags.push({ x: fx0 / 256 + (fp?.dx ?? 0), y: fy0 / 256 + (fp?.dy ?? 0) - poseHeight(pose), name: names[seat] ?? '?', seat, ghost: true })
        } else if (s.phase !== 'run') {
          // 출발 자리 양옆으로 18u씩 번갈아(+1, -1, +2, -2칸째): 캐릭터·이름표가 겹치지 않게
          const k = (seat < me ? seat : seat - 1) + 1
          const px = sx + (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * 18 * 256
          drawPlayer(g, lk[seat] ?? null, px, sy, { time: t, ghost: true })
          tags.push({ x: px / 256, y: sy / 256 - 43, name: names[seat] ?? '?', seat, ghost: true })
        }
      }
      if (body && run) {
        const fate = fx.fates.get(me)
        const fp = fate ? fatePose(fate, pnow - fate.at) : undefined
        if (fate && fp) {
          const ms = pnow - fate.at
          if (fate.how === 'flame' && ms >= 700 && !run.ash) { run.ash = true; fx.ash(fate.x, fate.y) }
          if (fate.how === 'water' && ms < 900 && Math.random() < 0.3) fx.bubble(fate.x, fate.y + (fp.dy - 20) * 256)
          drawPlayer(g, lk[me] ?? null, fate.x, fate.y, { face: fate.face, pose: 'idle', time: t, fate: fp })
          if (!fp.hide) tags.unshift({ x: fate.x / 256 + fp.dx, y: fate.y / 256 + fp.dy - 43, name: names[me] ?? '?', seat: me, ghost: false })
        } else if (!body.inside) {
          const pose = poseOf(body)
          drawPlayer(g, lk[me] ?? null, body.x, body.y, {
            face: pose === 'wall' ? -body.touch : body.face, pose, time: t, wall: pose === 'wall' ? body.touch : 0, scale: fx.bodyScale(pnow),
          })
          // 로켓 배낭(v13): 등에 통, 뿜는 동안 불꽃
          if (body.jet > 0 || body.thrust) {
            const bx = Math.round(body.x / 256) - body.face * 9
            const by = Math.round(body.y / 256) - 30
            g.fillStyle = '#1e1f28'
            g.fillRect(bx - 3, by - 1, 6, 14)
            g.fillStyle = '#e0584a'
            g.fillRect(bx - 2, by, 4, 12)
            if (body.thrust) {
              const fl = 4 + ((t >> 5) % 3)
              g.fillStyle = '#f28c3a'
              g.fillRect(bx - 2, by + 13, 4, fl)
              g.fillStyle = '#ffd36a'
              g.fillRect(bx - 1, by + 13, 2, fl - 2)
            }
          }
          const name = names[me] ?? '?'
          const guard = body.startGuard ? ` · 보호 ${Math.ceil((START_GUARD_TICKS - body.t) / HZ)}초` : ''
          tags.unshift({ x: body.x / 256, y: body.y / 256 - poseHeight(pose), name: name + guard, seat: me, ghost: false })
        } else {
          tags.unshift({ x: body.x / 256, y: body.y / 256 - 24, name: names[me] ?? '?', seat: me, ghost: false })
        }
      } else {
        drawPlayer(g, lk[me] ?? null, sx, sy, { time: t })
        tags.unshift({ x: sx / 256, y: sy / 256 - 43, name: names[me] ?? '?', seat: me, ghost: false })
      }
      fx.update(pnow)
      fx.draw(g)
      // 어두운 맵(v13): 골 등불과 달리는 사람 둘레만 보인다(내 둘레가 가장 넓다). 고르기·배치 동안은 덜 어둡다
      if (m.dark) {
        const lights: [number, number, number][] = [[(m.goal.x + 1) * CELL_U, (m.goal.y + 1) * CELL_U, 60]]
        if (s.phase === 'run') {
          if (body && !body.inside) lights.push([body.x / 256, body.y / 256 - 20, body.end ? 70 : 110])
          if (body?.end) { const [ccx, ccy] = camCenter(cam, w, h); lights.push([ccx, ccy, 90]) }
          for (let seat = 0; seat < s.seats; seat++) {
            const sh = shownRef.current[seat]
            if (seat !== me && sh && sh.r === s.round) lights.push([sh.x / 256, sh.y / 256 - 20, 44])
          }
        }
        drawDark(g, cam, w, h, lights, s.phase === 'run' ? 0.93 : 0.5)
      }
      endFrame(main, cam, dpr)
      drawTags(main, cam, dpr, tags)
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
  const onPointer = (e: ReactPointerEvent<HTMLCanvasElement>, kind: 'down' | 'move' | 'up' | 'leave') => {
    const rect = e.currentTarget.getBoundingClientRect()
    const pt = pointerRef.current
    pt.x = e.clientX - rect.left
    pt.y = e.clientY - rect.top
    pt.touch = e.pointerType !== 'mouse'
    // 가장자리로 밀기: 마우스는 올려 두기만 해도, 손끝은 끄는 동안만
    pt.on = kind !== 'leave' && kind !== 'up' ? (pt.touch ? e.buttons !== 0 || kind === 'down' : true) : false
    inputAtRef.current = performance.now()
    if (kind === 'leave') return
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

  const toggleRun = () => {
    const v = !keys.current.s
    keys.current.s = v
    setRunOn(v)
    inputAtRef.current = performance.now()
  }

  // 전체화면: 게임 전체가 화면을 덮는 고정 덮개가 된다(아이폰 사파리처럼 요소 전체화면이 없어도 동작).
  // 데스크톱·안드로이드에서는 브라우저 전체화면도 요청한다. Esc나 브라우저 전체화면 종료로 나간다.
  const toggleFull = () => {
    const root = rootRef.current
    if (full) { wantFull.current = false; setFull(false); return }
    wantFull.current = true
    setFull(true)
    if (root && typeof root.requestFullscreen === 'function') {
      fullPending.current = true
      ignoreRejection(() =>
        Promise.resolve(root.requestFullscreen()).then(
          () => {
            fullPending.current = false
            if (!wantFull.current && document.fullscreenElement && typeof document.exitFullscreen === 'function') ignoreRejection(() => document.exitFullscreen())
          },
          () => { fullPending.current = false },
        ),
      )
    }
  }
  useEffect(() => {
    if (!full) return
    const root = rootRef.current
    const html = document.documentElement
    const prevOverflow = html.style.overflow
    html.style.overflow = 'hidden'
    const leave = () => { wantFull.current = false; setFull(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') leave() }
    const onChange = () => { if (!document.fullscreenElement && !fullPending.current) leave() }
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      wantFull.current = false
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onChange)
      html.style.overflow = prevOverflow
      if (root && document.fullscreenElement === root && typeof document.exitFullscreen === 'function') ignoreRejection(() => document.exitFullscreen())
    }
  }, [full])

  const hold = (k: keyof Keys) => ({
    onPointerDown: (e: ReactPointerEvent) => { e.preventDefault(); keys.current[k] = true; inputAtRef.current = performance.now() },
    onPointerUp: () => { keys.current[k] = false },
    onPointerLeave: () => { keys.current[k] = false },
    onPointerCancel: () => { keys.current[k] = false },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  })

  const t = now()
  const runStart = st.start + RUN_DELAY_MS
  const left = Math.max(0, Math.ceil((st.end - t) / 1000))
  const countdown = st.phase === 'run' && t < runStart ? Math.ceil((runStart - t) / 1000) : null
  const host = session.host()
  const stale = session.staleSeats()
  const myRun = st.phase === 'run' ? runRef.current?.body.end ?? null : null
  const last = st.history[st.history.length - 1]
  const order = Array.from({ length: st.seats }, (_, i) => i).sort((a, b) => st.score[b] - st.score[a] || a - b)

  let hint = ''
  if (st.phase === 'place') {
    if (!hand) hint = '이번 라운드에는 놓을 사물이 없습니다'
    else if (st.done[me]) hint = '놓았습니다. 다른 사람을 기다리는 중입니다'
    else if (touch) hint = '맵을 눌러 자리를 고른 뒤 「놓기」를 누르세요. 끌어서 가장자리로 가면 화면이 밀립니다'
    else hint = '마우스로 자리를 고르고 클릭해 놓습니다. R로 돌리고, A·D(← →)나 화면 가장자리로 화면을 밉니다'
  } else if (st.phase === 'run') {
    const waiting = st.runs.some((r, i) => r === null && i !== me && session.alive(i))
    const how = runRef.current?.body.end?.how
    if (countdown !== null) hint = `출발 보호는 최대 ${START_GUARD_TICKS / HZ}초입니다. 민트색 점선을 넘으면 바로 끝납니다.`
    else if (myRun && how) hint = `${runRef.current?.body.end?.post ? POST_TEXT : HOW_TEXT[how]}${waiting ? ' 다른 사람을 기다리는 중입니다' : ''}`
    else hint = touch ? '' : 'A·D(← →) 이동, Shift 달리기, W·스페이스 점프, S(↓) 웅크리기(웅크리면 멈춥니다), K 기권'
  }

  return (
    <div className={full ? 'femtrap femtrap-full' : 'femtrap'} ref={rootRef}>
      <div className="femtrap-top">
        <span className="femtrap-title">{manifest.name}</span>
        <span className="femtrap-phase">{st.round}라운드 · {PHASE_NAME[st.phase]}{st.phase === 'pick' || st.phase === 'place' ? ` · ${left}초` : ''}</span>
        <button type="button" className={`btn btn-sm ${full ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={full} onClick={toggleFull}>{full ? '원래 크기' : '전체화면'}</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onExit}>나가기</button>
      </div>
      {practice}
      {stale.length > 0 && (
        <p className="notice" role="alert">
          {stale.map((i) => names[i] ?? '?').join(', ')} 님의 게임이 다른 버전입니다. 점수가 서로 달라질 수 있으니 모두 새로고침한 뒤 새 판을 시작해 주세요.
        </p>
      )}
      <div className="femtrap-players" aria-label="점수">
        {Array.from({ length: st.seats }, (_, i) => (
          <span key={i} className={`femtrap-chip${session.alive(i) ? '' : ' femtrap-off'}${i === me ? ' femtrap-me' : ''}`}>
            <span className="femtrap-dot" style={{ background: SEAT_COLORS[i % SEAT_COLORS.length] }} />
            {names[i] ?? '?'}{st.seats > 1 && i === host ? ' ★' : ''}
            {!practice && <b>{st.score[i]}</b>}
            {!practice && st.cap[i] > 0 && <small className="femtrap-cap-tag" title="핸디캡">-{st.cap[i]}%</small>}
          </span>
        ))}
        {!practice && <span className="muted femtrap-goal">목표 {st.goal}점</span>}
        {!practice && st.phase !== 'over' && (
          <label className="femtrap-cap">
            핸디캡
            <select className="input" value={st.cap[me]} onChange={(e) => session.setCap(Number(e.target.value))} aria-label="내 핸디캡: 받는 점수를 이만큼 줄입니다">
              {CAP_STEPS.map((v) => <option key={v} value={v}>{v}%</option>)}
            </select>
          </label>
        )}
      </div>
      <div className={`femtrap-stage${st.phase === 'run' ? ' femtrap-running' : ''}${st.phase === 'pick' ? ' femtrap-picking' : ''}`} ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="femtrap-canvas"
          onPointerDown={(e) => onPointer(e, 'down')}
          onPointerMove={(e) => onPointer(e, 'move')}
          onPointerUp={(e) => onPointer(e, 'up')}
          onPointerLeave={(e) => onPointer(e, 'leave')}
          onPointerCancel={(e) => onPointer(e, 'leave')}
          onWheel={(e) => {
            const pan = panRef.current
            if (!pan || st.phase === 'run') return
            const sc = camRef.current.scale
            pan.cx += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / sc
          }}
        />
        {countdown !== null && <div className="femtrap-count" aria-live="polite">{countdown}</div>}
        {st.phase === 'pick' && (
          <div className="femtrap-overlay">
            <div className="femtrap-sheet" role="group" aria-label="상자">
              <p className="femtrap-sheet-title">
                <span>{!canPick ? '다른 사람이 고르기를 기다리는 중입니다' : st.hand[me] ? '하나 더 고르세요(2인 판은 두 개씩 놓습니다)' : picksPer(st) === 2 ? '상자에서 사물을 두 개 고르세요' : '상자에서 사물을 하나 고르세요'}</span>
                <b>{left}초</b>
              </p>
              <div className="femtrap-box" role="list">
                {st.box.map((b, slot) => (
                  <button
                    key={slot}
                    type="button"
                    role="listitem"
                    className={`femtrap-card${b.by !== null ? ' femtrap-taken' : ''}${b.by === me ? ' femtrap-mine' : ''}`}
                    disabled={b.by !== null || !canPick}
                    onClick={() => session.pick(slot)}
                  >
                    <ItemIcon item={b.item} size={touch ? 44 : 56} />
                    <span>{ITEMS[b.item].name}</span>
                    {b.by !== null && <small className="femtrap-by" style={{ borderColor: SEAT_COLORS[b.by % SEAT_COLORS.length] }}>{names[b.by] ?? '?'}</small>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="femtrap-panel">
        {hint && <p className="muted femtrap-hint">{hint}</p>}
        {bad && st.phase === 'place' && !st.done[me] && <p className="form-error femtrap-hint" role="alert">그 자리에는 놓을 수 없습니다</p>}
        {afk && st.phase === 'run' && !myRun && <p className="form-error femtrap-hint" role="alert">입력이 없어 곧 자동으로 기권합니다</p>}
        {st.phase === 'place' && hand && !st.done[me] && (
          <div className="femtrap-row">
            <span className="femtrap-holding"><ItemIcon item={hand} size={32} />{ITEMS[hand].name}{picksPer(st) === 2 && st.hand2[me] ? ` (${st.put[me] + 1}/2)` : ''}</span>
            {ITEMS[hand].rots > 1 && <button type="button" className="btn" onClick={rotate}>돌리기{touch ? '' : ' (R)'} {rot + 1}/{ITEMS[hand].rots}</button>}
            <button type="button" className="btn btn-primary" onClick={placeNow}>놓기</button>
          </div>
        )}
        {st.phase === 'run' && countdown === null && !myRun && (
          <div className="femtrap-row femtrap-quit">
            <button type="button" className="btn btn-sm btn-ghost" onClick={giveUp}>기권{touch ? '' : ' (K)'}</button>
          </div>
        )}
        {st.phase === 'run' && touch && countdown === null && !myRun && (
          <div className="femtrap-pad">
            <button type="button" className="btn" aria-label="왼쪽" {...hold('l')}>◀</button>
            <button type="button" className="btn" aria-label="오른쪽" {...hold('r')}>▶</button>
            <button type="button" className="btn" aria-label="웅크리기" {...hold('d')}>▼</button>
            <button type="button" className={`btn femtrap-run${runOn ? ' btn-primary' : ''}`} aria-pressed={runOn} onPointerDown={(e) => { e.preventDefault(); toggleRun() }} onContextMenu={(e) => e.preventDefault()}>달리기</button>
            <button type="button" className="btn btn-primary" aria-label="점프" {...hold('j')}>점프</button>
          </div>
        )}
        {(st.phase === 'score' || st.phase === 'over') && last && !practice && (
          <ScoreBoard key={st.history.length} st={st} names={names} order={order} />
        )}
        {st.phase === 'score' && last && practice && (
          <p className="femtrap-hint">{last.results[me]?.end === 'goal' ? '골인했습니다' : '골에 닿지 못했습니다'}</p>
        )}
        {st.phase === 'over' && <Final st={st} names={names} result={result ?? null} />}
      </div>
    </div>
  )
}

/** 숫자가 from에서 to로 올라간다(ms 동안) */
function CountUp({ to, ms = 450 }: { to: number; ms?: number }) {
  const [shown, setShown] = useState(to)
  const fromRef = useRef(to)
  useEffect(() => {
    const from = fromRef.current
    if (from === to || reducedMotion()) { fromRef.current = to; setShown(to); return }
    const t0 = performance.now()
    let raf = 0
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / ms)
      const v = Math.round(from + (to - from) * (1 - (1 - k) * (1 - k)))
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(tick)
      else fromRef.current = to
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); fromRef.current = to }
  }, [to, ms])
  return <>{shown}</>
}

const SEGS = ['goal', 'post', 'first', 'solo', 'comeback', 'coin', 'trap'] as const
const SEG_LABEL: Record<(typeof SEGS)[number], string> = { goal: '골인', post: '사후 골인', first: '첫 골인', solo: '혼자 골인', comeback: '역전', coin: '금화', trap: '함정' }
/** 점수판 애니메이션: 처음엔 이전 점수만, 골인 → 사후 골인 → 첫 골인 → 혼자 골인 → 역전 → 금화 → 함정 순서로 막대가 차오르고 숫자가 올라간다(그 라운드에 없는 종류는 건너뛴다) */
const SEG_STEP_MS = 550

export function ScoreBoard({ st, names, order }: { st: MatchState; names: string[]; order: number[] }) {
  const last = st.history[st.history.length - 1]
  const scale = Math.max(st.goal, ...st.score)
  const segOf = (k: (typeof SEGS)[number], seat: number) => last[k]?.[seat] ?? 0
  // 이번 라운드에 누가 받은 종류만 차례로 보인다
  const segs = SEGS.filter((k) => Array.from({ length: st.seats }, (_, i) => segOf(k, i)).some((v) => v > 0))
  // 몇 번째 점수 종류까지 보였는가(0 = 이전 점수만, segs.length = 다)
  const [shown, setShown] = useState(() => (reducedMotion() ? SEGS.length : 0))
  useEffect(() => {
    if (reducedMotion()) return
    const timers = SEGS.map((_, i) => setTimeout(() => setShown(i + 1), 350 + i * SEG_STEP_MS))
    return () => timers.forEach(clearTimeout)
  }, [])
  const active = shown > 0 && shown <= segs.length ? segs[shown - 1] : null
  return (
    <div className="femtrap-score" aria-label="점수판">
      {last.void && (
        <p className="muted femtrap-hint">{last.results.every((r) => r?.end === 'goal') ? '모두 골인해 이번 라운드는 점수가 없습니다' : '아무도 골인하지 못해 이번 라운드는 점수가 없습니다'}</p>
      )}
      {order.map((seat) => {
        const gain = roundTotal(last, seat)
        const before = st.score[seat] - gain
        // 핸디캡(v13): 막대·숫자 모두 받는 비율만큼 줄여 보인다(끝 숫자는 내림한 라운드 점수와 같다)
        const keep = (100 - (last.cap?.[seat] ?? 0)) / 100
        const raw = segs.slice(0, shown).reduce((a, k) => a + segOf(k, seat), 0)
        const now = before + (shown >= segs.length ? gain : Math.floor(raw * keep))
        const seg = (v: number, cls: string, on: boolean) => (v > 0 ? <span className={cls} style={{ width: on ? `${(v / scale) * 100}%` : '0%' }} /> : null)
        const pop = active && segOf(active, seat) > 0 ? `+${segOf(active, seat)} ${SEG_LABEL[active]}` : null
        return (
          <div key={seat} className="femtrap-bar-row">
            <span className="femtrap-bar-name"><span className="femtrap-dot" style={{ background: SEAT_COLORS[seat % SEAT_COLORS.length] }} />{names[seat] ?? '?'}{(last.cap?.[seat] ?? 0) > 0 && <small className="femtrap-cap-tag">-{last.cap[seat]}%</small>}</span>
            <span className="femtrap-bar">
              {seg(before, 'seg-before', true)}
              {segs.map((k, i) => <span key={k} style={{ display: 'contents' }}>{seg(segOf(k, seat) * keep, `seg-${k}`, shown > i)}</span>)}
              <i className="femtrap-goal-line" style={{ left: `${(st.goal / scale) * 100}%` }} />
            </span>
            <b className="femtrap-num">
              <CountUp to={now} />
              {pop && <span key={`${active}-${seat}`} className={`femtrap-pop pop-${active}`}>{pop}</span>}
            </b>
          </div>
        )
      })}
      <p className="femtrap-legend">{SEGS.map((k) => <span key={k} style={{ display: 'contents' }}><span className={`seg-${k}`} />{SEG_LABEL[k]} </span>)}</p>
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
