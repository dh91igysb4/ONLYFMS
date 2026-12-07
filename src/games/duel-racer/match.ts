// 온라인 대국 세션(레이싱 설계 §4, §6). 각자 자기 차만 물리로 돌리고 상대 차는 받은 상태의 유령으로 둔다(3번 구조).
// 시간은 서버 시각 기준: 레이스 틱 0 = 출발 시각 - 카운트다운. 화면이 늦게 열리거나 탭이 숨었다 돌아오면
// 그 사이 틱을 한 번에 돌려 따라잡는다(연습과 달리 프레임 상한 없음, 설계 §6.3).
// 도착(또는 제한 시간 미완주)하면 바로 report를 한 번 부르고(아는 상대 기록과 함께) finish를 되풀이해 알린다.
// 먼저 들어온 쪽이 상대를 기다리면 그 사이 창을 닫을 때 기록을 잃는다(최종 리뷰 C2). 맞대 보기는 늦게 들어온 쪽의 opp가 한다.
import { CAR_IDS, CARS, NET_HZ, RACE_SECONDS, TICK_HZ, type CarId } from './constants.ts'
import { arcLength, progressAt } from './course/index.ts'
import { sideAt } from './course/road.ts'
import type { Course } from './course/types.ts'
import { logic, type RacerReport } from './logic.ts'
import { decode, encode } from './net/codec.ts'
import { catchUp } from './catchup.ts'
import { paintIndex, paintOf, type PaintId } from './render/paint.ts'
import { carState, resetCar } from './physics/car.ts'
import { NO_CONTROLS, type Controls } from './physics/controls.ts'
import { createOpponent, placeOpponent, receiveState, resolveContact, setLatency, type Opponent } from './physics/opponent.ts'
import { addRtt, newRtt, rttOf, type Rtt } from './net/rtt.ts'
import type { Rapier } from './physics/rapier.ts'
import { advance, COUNTDOWN_TICKS, createRace, disposeRace, snapshot, type Pose, type Race, type RaceSnapshot } from './race.ts'
import { EVENT_REPEAT, EVENT_REPEAT_MS, ITEM_USES, ROULETTE_SEC, type ItemId } from './items/constants.ts'
import { blastViews, createItems, objectViews, onItemPacket, stepItems, visibleBoxes, type ItemSession, type ObjectView, type OtherCar } from './items/session.ts'
import { railPose } from './items/rail.ts'
import { CAT_TOP } from './items/constants.ts'
import { SLIP_BOOST_SEC, SLIP_KICK, inWake, slipReady, stepSlip } from './items/slip.ts'
import type { Effect } from './items/status.ts'
import type { RacerMode } from './logic.ts'
import type { Vec3 } from './course/types.ts'

const TICK_MS = 1000 / TICK_HZ
const SEND_EVERY = Math.round(TICK_HZ / NET_HZ)
/** 레이스 끝 틱(카운트다운 포함). 여기까지 도착하지 못하면 미완주 */
const LIMIT_TICKS = COUNTDOWN_TICKS + RACE_SECONDS * TICK_HZ
/** hello·finish(꼭 닿아야 하는 드문 메시지)를 되풀이해 보내는 간격(ms) */
const URGENT_EVERY_MS = 500
/** 출발 뒤에도 hello(차)를 되풀이하는 간격(ms): 늦게 들어온 상대도 내 차를 알게 */
const HELLO_LATE_EVERY_MS = 2000
/** 그리기 보정: 새 패킷으로 위치가 바뀌면 그 차이를 틱마다 이만큼 남기며 줄인다(약 0.1초에 1/3) */
const GLIDE_KEEP = 0.85
/** 이보다 크게 바뀌면(복귀 등 순간이동) 미끄러지지 않고 바로 옮긴다(m) */
const GLIDE_SNAP = 5
/** 상대 앞바퀴 각 어림: 축거(m)와 최대 각(rad) */
const WHEELBASE_VIS = 2.6
const STEER_VIS_MAX = 0.5
/**
 * 왕복 지연을 재는 간격(ms). ping은 모두에게, pong은 받은 사람마다(2026-11-30 충돌 공평성).
 * 대체 경로(Supabase, 초당 100건 한도)에서 6명이면 ping 3건 + pong 15건/초라 2초로 둔다
 */
const PING_EVERY_MS = 2000
/** 답을 기다리는 ping 수(오래된 것부터 버린다) */
const PING_KEEP = 8
/** 추격 부스트가 목표값으로 따라가는 시간(s): 순위가 바뀌어도 툭 끊기지 않게 */
const DRAFT_EASE = 1

/** 출발 칸: 한 줄로 옆에 선다. 칸 사이(m), 도로 가장자리에서 남길 여유(m) */
const GRID_GAP = 6
const GRID_EDGE = 2

/** 플랫폼 실시간 연결(멀티 메시)에서 쓰는 부분. from: 보낸 사람 좌석 */
export type LinkLike = {
  send(data: ArrayBuffer, urgent?: boolean): void
  onMessage(cb: (data: ArrayBuffer, from: number) => void): () => void
}

export type MatchOpts = {
  mySeat: number
  /** 출발 인원(좌석 0..seats-1) */
  seats: number
  /** 출발 시각(서버 시각 ms) */
  startAt: number
  link: LinkLike
  report(r: RacerReport): void
  /** 내 차. hello로 상대에게 알린다(출발 전에는 setMatchCar로 바꿀 수 있다) */
  car: CarId
  /** 내 차 색(hello로 알린다, 출발 전에는 setMatchPaint로 바꿀 수 있다). 생략하면 기본 */
  paint?: PaintId
  /** 시험용: 코스와 로직 버전 */
  course?: string | Course
  version?: number
  /** 스피드전(기본)·아이템전과 아이템 뽑기 씨앗(판정 view, 아이템전 설계 §3) */
  mode?: RacerMode
  seed?: number
}

/** 그릴 상대 차: 자세와 바퀴 어림(앞 방향 속도, 앞바퀴 각 왼쪽 +) */
export type OppView = {
  pose: Pose; prev: Pose; fresh: boolean; speed: number; steer: number; nitro: boolean
  /** 아이템전 상태(받은 state 플래그) */
  stun: boolean; freeze: boolean; shield: boolean; cat: boolean
}

export type MatchPhase = 'waiting' | 'countdown' | 'racing' | 'done' | 'version_mismatch'

type StatePacketRef = object | null

/** 한 상대(좌석)의 유령과 아는 것 */
export type Peer = {
  seat: number
  opp: Opponent
  /** 알려 준 로직 버전·차(모르면 null) */
  version: number | null
  car: CarId | null
  /** 알려 준 차 색(모르면 기본) */
  paint: PaintId
  heard: boolean
  /** 완주 틱. undefined = 아직 모름, null = 미완주 */
  finish: number | null | undefined
  view: OppView | null
  /** 그리기 전용: 그린 위치 - 실제 유령 위치(패킷 보정 때 생겨 줄어든다) */
  glide: { x: number; y: number; z: number }
  glideFor: StatePacketRef
  /** 코스에서 위치를 찾을 때 쓰는 단서(그 상대 쪽 진행 점) */
  hint: number
  /** 마지막으로 잰 진행도(0..1, 모르면 null). 추격 부스트가 쓴다 */
  progress: number | null
  /** 왕복 지연 표본 */
  rtt: Rtt
}

export type MatchSession = {
  race: Race
  /** 상대 좌석마다 */
  peers: Map<number, Peer>
  opts: MatchOpts
  version: number
  unsub: () => void
  lastLateHello: number
  /** 내 완주 틱. undefined = 달리는 중, null = 미완주 */
  myFinish: number | null | undefined
  /** 내가 끝난 서버 시각 */
  doneAt: number | null
  reported: boolean
  /** 출발 전 누군가와 화면 버전이 달라 멈췄다(모두 멈추고 무효로 보고) */
  mismatch: boolean
  /** 멈춘 이유가 내 화면이 옛 버전이라서(새로고침할 쪽) */
  stale: boolean
  lastSlot: number
  lastUrgent: number
  /** 서버 시각이 지금 틱과 다음 틱 사이 어디쯤인지(그리기 보간, 0..1) */
  alpha: number
  /** 아이템전 세션(스피드전이면 null) */
  items: ItemSession | null
  /** 되풀이해 보낼 아이템 이벤트 */
  events: { data: ArrayBuffer; left: number; next: number }[]
  /** 직전 틱에 복귀해 묶여 있었는지(복귀 순간을 찾는다) */
  wasHeld: boolean
  /** 상대 차와 새로 부딪힌 횟수와 마지막 세기(m/s, 화면 흔들림용) */
  bump: { n: number; dv: number }
  /** 로봇고양이 레일: 코스 거리, 올라탈 때 어긋남, 올라탄 틱 */
  rail: { d: number; off: Vec3; at: number } | null
  /** 슬립스트림 게이지 0..1, 마지막으로 터진 틱 */
  slip: number
  slipAt: number
  /** 아이템 경고 */
  warn: { kind: string; dist: number } | null
  /** 마지막 stepMatch의 서버 시각(받은 pong의 왕복 계산) */
  now: number
  lastPing: number
  /** 답을 기다리는 ping: nonce → 보낸 시각 */
  pings: Map<number, number>
}

/** 좌석의 출발 칸 옆 거리(m, 중심선 기준). 인원이 많으면 도로 폭 안에 들게 칸 사이를 줄인다 */
export function gridLateral(seat: number, seats: number, width: number): number {
  if (seats <= 1) return 0
  const gap = Math.min(GRID_GAP, (width - 2 * GRID_EDGE) / (seats - 1))
  return (seat - (seats - 1) / 2) * gap
}

export function createMatch(R: Rapier, opts: MatchOpts): MatchSession {
  const race = createRace(R, opts.course ?? 'neon-1', CARS[opts.car])
  const c = race.course
  const side = sideAt(c, 0)
  const lateral = gridLateral(opts.mySeat, opts.seats, c.width[0])
  resetCar(race.car, {
    pos: { x: c.start.pos.x + side.x * lateral, y: c.start.pos.y, z: c.start.pos.z + side.z * lateral },
    yaw: c.start.yaw,
  })
  const s0 = carState(race.car)
  race.prevPose = { pos: s0.pos, quat: s0.quat }
  const peers = new Map<number, Peer>()
  for (let seat = 0; seat < opts.seats; seat++) {
    if (seat === opts.mySeat) continue
    peers.set(seat, {
      seat, opp: createOpponent(race.pw), version: null, car: null, paint: 'stock', heard: false, finish: undefined, view: null,
      glide: { x: 0, y: 0, z: 0 }, glideFor: null, hint: 0, progress: null, rtt: newRtt(),
    })
  }
  const s: MatchSession = {
    race, peers, opts, version: opts.version ?? logic.version, unsub: () => {}, lastLateHello: -Infinity,
    myFinish: undefined, doneAt: null, reported: false, mismatch: false, stale: false, lastSlot: -1, lastUrgent: -Infinity, alpha: 0, bump: { n: 0, dv: 0 },
    items: opts.mode === 'item' ? createItems({ seed: opts.seed ?? 0, seat: opts.mySeat, course: race.course }) : null,
    events: [], wasHeld: false, rail: null, slip: 0, slipAt: -Infinity, warn: null, now: 0, lastPing: -Infinity, pings: new Map(),
  }
  race.noNitro = s.items !== null
  s.unsub = opts.link.onMessage((d, from) => onPacket(s, d, from))
  return s
}

const helloOf = (s: MatchSession) => encode({ kind: 'hello', version: s.version, car: Math.max(0, CAR_IDS.indexOf(s.opts.car)), paint: paintIndex(s.opts.paint ?? 'stock') })

/** 출발 전(카운트다운까지)에만 내 차를 바꾼다. 바꿨으면 true. 다음 hello로 상대가 알게 된다 */
export function setMatchCar(s: MatchSession, id: CarId): boolean {
  if (s.race.elapsed > COUNTDOWN_TICKS || s.myFinish !== undefined) return false
  s.opts.car = id
  s.race.car.spec = CARS[id]
  s.lastUrgent = -Infinity
  return true
}

/** 출발 전(카운트다운까지)에만 내 차 색을 바꾼다. 바꿨으면 true */
export function setMatchPaint(s: MatchSession, id: PaintId): boolean {
  if (s.race.elapsed > COUNTDOWN_TICKS || s.myFinish !== undefined) return false
  s.opts.paint = id
  s.lastUrgent = -Infinity
  return true
}

function onPacket(s: MatchSession, d: ArrayBuffer, from: number): void {
  const peer = s.peers.get(from)
  const p = decode(d)
  if (!peer || !p) return
  peer.heard = true
  if (p.kind === 'ping') { s.opts.link.send(encode({ kind: 'pong', to: from, nonce: p.nonce }), true); return }
  if (p.kind === 'pong') {
    const at = p.to === s.opts.mySeat ? s.pings.get(p.nonce) : undefined
    if (at !== undefined) {
      addRtt(peer.rtt, s.now - at)
      setLatency(peer.opp, rttOf(peer.rtt))
    }
    return
  }
  if (p.kind === 'state') receiveState(peer.opp, p, s.race.elapsed)
  else if (p.kind === 'finish') peer.finish = p.ticks
  else if (p.kind === 'spawn' || p.kind === 'hit' || p.kind === 'boom' || p.kind === 'pick') { if (s.items) onItemPacket(s.items, p, s.race.elapsed) }
  else if (p.kind === 'hello') {
    peer.version = p.version
    peer.car = CAR_IDS[p.car] ?? null
    peer.paint = paintOf(p.paint)
    // 출발 전에만 막는다(달리는 중에 끊지 않는다). 모두 멈추고 무효로 보고한다(최종 리뷰 I2).
    // 버전은 오르기만 하므로 낮은 쪽이 옛 화면(새로고침할 쪽)이다
    if (p.version !== s.version && s.race.elapsed <= COUNTDOWN_TICKS && !s.mismatch && s.myFinish === undefined) {
      s.mismatch = true
      s.stale = p.version > s.version
      s.reported = true
      s.opts.report({ my: null, seen: {}, met: true, abort: true })
    }
  }
}

function sendState(s: MatchSession): void {
  const st = carState(s.race.car)
  const it = s.items?.status
  s.opts.link.send(encode({
    kind: 'state', tick: s.race.elapsed, pos: st.pos, quat: st.quat, vel: st.vel, yawRate: st.angVel.y,
    nitro: s.race.nitro.burning || (s.items !== null && st.boost),
    stun: !!it && it.stun > 0, freeze: !!it && it.freeze > 0, shield: !!it && it.shield > 0, cat: !!it && it.cat > 0,
  }))
}

function finishRace(s: MatchSession, ticks: number | null, now: number): void {
  if (s.myFinish !== undefined) return
  s.myFinish = ticks
  s.doneAt = now
  s.lastUrgent = -Infinity
}

/** 보고: 내 기록, 상대마다 알려 준 기록(모르면 null), 본 차(내 차 포함), 누구든 소식을 들었는지 */
function reportOf(s: MatchSession): RacerReport {
  const seen: Record<string, number | null> = {}
  const cars: Record<string, string> = { [String(s.opts.mySeat)]: s.opts.car }
  let heard = false
  for (const p of s.peers.values()) {
    seen[String(p.seat)] = p.finish ?? null
    if (p.car) cars[String(p.seat)] = p.car
    heard ||= p.heard
  }
  const r: RacerReport = { my: s.myFinish ?? null, seen, cars }
  if (heard) r.met = true
  return r
}

/**
 * 서버 시각 serverNow까지 따라잡는다. 틱마다: 상대 유령 놓기 → 내 차 1틱 → 충돌 풀기.
 * 내 상태는 NET_HZ 칸을 넘을 때 한 번(따라잡는 동안 여러 칸을 넘어도 마지막 상태 하나만) 보낸다.
 */
export function stepMatch(s: MatchSession, serverNow: number, controls: Controls): void {
  if (s.mismatch) {
    // 멈춘 쪽도 버전을 계속 알려 상대가 멈추게 한다
    if (serverNow - s.lastUrgent >= URGENT_EVERY_MS) {
      s.lastUrgent = serverNow
      s.opts.link.send(helloOf(s), true)
    }
    return
  }
  const { race } = s
  s.now = serverNow
  if (serverNow - s.lastPing >= PING_EVERY_MS && s.peers.size > 0) {
    s.lastPing = serverNow
    const nonce = Math.floor(serverNow) >>> 0
    s.pings.set(nonce, serverNow)
    if (s.pings.size > PING_KEEP) s.pings.delete(s.pings.keys().next().value!)
    s.opts.link.send(encode({ kind: 'ping', nonce }), true)
  }
  const origin = s.opts.startAt - COUNTDOWN_TICKS * TICK_MS
  // 1/60 ms 나눗셈의 부동소수 오차로 한 틱 모자라지 않게
  const exact = ((serverNow - origin) * TICK_HZ) / 1000
  const target = Math.min(LIMIT_TICKS, Math.floor(exact + 1e-6))
  // 레이스가 다 끝난 뒤 처음 연 화면: 한 번도 달리지 않았으니 통째로 돌리지 않고 미완주로
  if (race.elapsed === 0 && target >= LIMIT_TICKS && s.myFinish === undefined) finishRace(s, null, serverNow)
  else {
    while (race.elapsed < target) {
      for (const p of s.peers.values()) placeIt(s, p)
      updateDraft(s)
      const c = s.items ? stepItemTick(s, controls, origin) : controls
      advance(race, TICK_MS, c)
      if (s.items) rideRail(s)
      for (const p of s.peers.values()) {
        resolveContact(p.opp, race.car, race.elapsed)
        if (p.opp.impact > 0) s.bump = { n: s.bump.n + 1, dv: p.opp.impact }
      }
      if (race.finishTicks !== null) finishRace(s, race.finishTicks, origin + race.elapsed * TICK_MS)
    }
    if (race.elapsed >= LIMIT_TICKS && race.finishTicks === null) finishRace(s, null, serverNow)
  }
  s.alpha = Math.min(1, Math.max(0, exact - race.elapsed))
  flushEvents(s, serverNow)

  const slot = Math.floor(race.elapsed / SEND_EVERY)
  if (target >= 0 && slot !== s.lastSlot && race.elapsed < LIMIT_TICKS) {
    s.lastSlot = slot
    sendState(s)
  }
  if (serverNow - s.lastUrgent >= URGENT_EVERY_MS) {
    s.lastUrgent = serverNow
    // 출발 전에는 버전을, 끝난 뒤에는 완주 기록을 되풀이해 알린다(재전송 없는 전송이라)
    if (race.elapsed <= COUNTDOWN_TICKS) s.opts.link.send(helloOf(s), true)
    if (s.myFinish !== undefined) s.opts.link.send(encode({ kind: 'finish', ticks: s.myFinish }), true)
  }

  if (race.elapsed > COUNTDOWN_TICKS && serverNow - s.lastLateHello >= HELLO_LATE_EVERY_MS) {
    s.lastLateHello = serverNow
    s.opts.link.send(helloOf(s), true)
  }

  // 도착하면 바로 한 번 보고한다(먼저 들어온 쪽이 기다리다 창을 닫아도 기록이 남게, 최종 리뷰 C2)
  if (!s.reported && s.myFinish !== undefined) {
    s.reported = true
    s.opts.report(reportOf(s))
  }
}

/**
 * 아이템 한 틱: 줍기·사용·맞대기 결과를 차에 걸고, 보낼 이벤트를 쌓는다(아이템전 설계 §5).
 * 이번 틱에 쓸 조작을 돌려준다: 로봇고양이 중에는 자동 운전, 리모콘에 걸리면 좌우 반대
 */
function stepItemTick(s: MatchSession, controls: Controls, origin: number): Controls {
  const it = s.items!
  const race = s.race
  const st = carState(race.car)
  const held = race.hold > 0
  const respawned = held && !s.wasHeld
  s.wasHeld = held
  const others: OtherCar[] = []
  for (const p of s.peers.values()) if (p.view?.fresh) others.push({ seat: p.seat, pos: p.view.pose.pos, shield: p.view.shield, cat: p.view.cat })
  const q = st.quat
  const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y))
  const opps = [...s.peers.values()].map((p) => ({ seat: p.seat, view: p.view, progress: progressOf(s, p), car: p.car, paint: p.paint, finish: p.finish }))
  // 로켓 표적(바로 앞 순위)과 드론 표적(1등): 진행도로 고른다. 도착한 사람은 1
  const snap = snapshot(race)
  const mine = s.myFinish !== undefined ? 1 : snap.progress
  let ahead: { seat: number; p: number } | null = null
  let leader: { seat: number; p: number } | null = null
  for (const o of opps) {
    const p = typeof o.finish === 'number' ? 1 : o.progress
    if (p === null || p <= mine) continue
    if (!ahead || p < ahead.p) ahead = { seat: o.seat, p }
    if (!leader || p > leader.p) leader = { seat: o.seat, p }
  }
  const out = stepItems(it, {
    tick: race.elapsed,
    racing: race.elapsed >= COUNTDOWN_TICKS && race.finishTicks === null && !held,
    pos: st.pos, yaw, rank: rankOf(s, snap, opps), field: s.opts.seats,
    press: controls.nitro || !!controls.item1, press2: !!controls.item2, respawned, others,
    ahead: ahead?.seat ?? null, leader: leader?.seat ?? null, arc: arcLength(race.course)[race.progressIndex],
  })
  race.lock = out.lock
  race.car.topMul = out.topMul
  // 슬립스트림(아이템전): 앞차 바로 뒤를 따라가면 게이지가 차고 가득 차면 부스트
  const speed = Math.hypot(st.vel.x, st.vel.z)
  const ready = slipReady(race.elapsed / TICK_HZ, s.slipAt / TICK_HZ)
  const slip = stepSlip(s.slip, ready && out.lock === null && inWake({ pos: st.pos, yaw, speed }, others.map((o) => o.pos)), 1 / TICK_HZ)
  s.slip = slip.charge
  let boost = out.boost
  let kick = out.kick
  if (slip.fire) {
    boost = Math.max(boost, SLIP_BOOST_SEC)
    kick = Math.max(kick, SLIP_KICK)
    s.slipAt = race.elapsed
  }
  if (boost > 0) race.car.boostLeft = Math.max(race.car.boostLeft, boost)
  if (kick > 0) {
    // 쓰는 순간 앞으로 밀어 준다(부스터가 약하다, 2026-12-03)
    const v = race.car.body.linvel()
    race.car.body.setLinvel({ x: v.x + Math.sin(yaw) * kick, y: v.y, z: v.z + Math.cos(yaw) * kick }, true)
  }
  s.warn = out.warn
  const now = origin + race.elapsed * TICK_MS
  for (const p of out.send) s.events.push({ data: encode(p), left: EVENT_REPEAT, next: now })
  // 고양이: 레일(rideRail)이 차를 옮기므로 조작은 가속만
  let c = out.cat ? { ...NO_CONTROLS, throttle: 1 } : controls
  if (out.invert) c = { ...c, steer: -c.steer, yaw: -c.yaw, airX: c.airX === undefined ? undefined : -c.airX }
  return c
}

/** 레일에 올라탈 때 중심선 옆 어긋남이 0으로 줄어드는 시간 (s) */
const RAIL_EASE_SEC = 0.5

/**
 * 로봇고양이(2026-12-03): 굽이 제한 없이 코스 중심선을 따라 최고 속도(차 최고속도 × CAT_TOP)로 간다.
 * 물리 한 틱 뒤에 차를 레일 위 자리로 옮기고 속도를 진행 방향으로 맞춘다. 끝나면 그 속도 그대로 물리로 돌아간다
 */
function rideRail(s: MatchSession): void {
  const it = s.items!
  const race = s.race
  if (it.status.cat <= 0 || race.finishTicks !== null) { s.rail = null; return }
  const body = race.car.body
  const t = body.translation()
  if (!s.rail) {
    const d = arcLength(race.course)[race.progressIndex]
    const p = railPose(race.course, d).pos
    s.rail = { d, off: { x: t.x - p.x, y: t.y - p.y, z: t.z - p.z }, at: race.elapsed }
  }
  const speed = race.car.spec.top * CAT_TOP
  s.rail.d += speed / TICK_HZ
  const { pos, yaw } = railPose(race.course, s.rail.d)
  const k = Math.max(0, 1 - (race.elapsed - s.rail.at) / (RAIL_EASE_SEC * TICK_HZ))
  const o = s.rail.off
  body.setTranslation({ x: pos.x + o.x * k, y: pos.y + o.y, z: pos.z + o.z * k }, true)
  body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true)
  body.setLinvel({ x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed }, true)
  body.setAngvel({ x: 0, y: 0, z: 0 }, true)
}

/** 아이템 이벤트를 EVENT_REPEAT번 되풀이해 보낸다(재전송 없는 길이라). 받는 쪽은 id로 중복을 버린다 */
function flushEvents(s: MatchSession, now: number): void {
  if (s.events.length === 0) return
  for (const e of s.events) {
    if (now < e.next) continue
    s.opts.link.send(e.data, true)
    e.left--
    e.next = now + EVENT_REPEAT_MS
  }
  s.events = s.events.filter((e) => e.left > 0)
}

/** 추격 부스트: 1등(코스를 따라 가장 앞선 사람)보다 뒤처진 거리에 비례(catchup.ts). 출발 전·도착 뒤에는 없다. 아이템전에도 있다(2026-12-03) */
function updateDraft(s: MatchSession): void {
  const car = s.race.car
  let target = 0
  if (s.race.elapsed > COUNTDOWN_TICKS && s.myFinish === undefined) {
    const c = s.race.course
    const arc = arcLength(c)
    const total = arc[c.finish]
    const mine = arc[s.race.progressIndex]
    let lead = mine
    for (const p of s.peers.values()) {
      const d = typeof p.finish === 'number' ? total : p.progress !== null ? p.progress * total : null
      if (d !== null && d > lead) lead = d
    }
    target = catchUp(lead - mine)
  }
  car.draft += (target - car.draft) * Math.min(1, 1 / (DRAFT_EASE * TICK_HZ))
  if (car.draft < 1e-3) car.draft = 0
}

/**
 * 유령을 이번 틱에 놓고 그릴 자세를 정한다. 충돌은 실제 위치(placeOpponent)로, 그리기는 새 패킷이 와서 위치가 바뀐
 * 만큼을 남겨 두었다가 줄여 미끄러지듯 따라가게 한다(사용자 시험: 상대 차가 끊겨 보임).
 */
function placeIt(s: MatchSession, peer: Peer): void {
  const o = peer.opp
  // 직전 유령 자리와 속도: 옛 패킷대로라면 이번 틱에 있었을 자리(새 패킷으로 바뀐 만큼만 보정으로 남긴다)
  const before = o.pos && o.vel ? { x: o.pos.x + o.vel.x / TICK_HZ, y: o.pos.y + o.vel.y / TICK_HZ, z: o.pos.z + o.vel.z / TICK_HZ } : null
  const p = placeOpponent(o, s.race.elapsed)
  if (!p) return
  const raw = p.pose.pos
  const g = peer.glide
  const packet = o.latest?.p ?? null
  if (packet !== peer.glideFor && before) {
    // 새 패킷: 옛 예측 자리와 새 실제 자리의 차이를 기존 보정에 더한다(2026-11-29 톱니 수정)
    const dx = before.x - raw.x
    const dy = before.y - raw.y
    const dz = before.z - raw.z
    if (Math.hypot(dx, dy, dz) > GLIDE_SNAP) { g.x = 0; g.y = 0; g.z = 0 } else { g.x = g.x * GLIDE_KEEP + dx; g.y = g.y * GLIDE_KEEP + dy; g.z = g.z * GLIDE_KEEP + dz }
  } else {
    g.x *= GLIDE_KEEP
    g.y *= GLIDE_KEEP
    g.z *= GLIDE_KEEP
  }
  peer.glideFor = packet
  const pose: Pose = { pos: { x: raw.x + g.x, y: raw.y + g.y, z: raw.z + g.z }, quat: p.pose.quat }
  const prev = peer.view?.pose ?? pose
  // 바퀴 어림: 앞 방향 속도, 앞바퀴 각 = atan(yaw 각속도 × 축거 / 속도)
  const q = p.pose.quat
  const fx = 2 * (q.x * q.z + q.w * q.y)
  const fz = 1 - 2 * (q.x * q.x + q.y * q.y)
  const speed = o.vel.x * fx + o.vel.z * fz
  const w = o.latest?.p.yawRate ?? 0
  const steer = Math.max(-STEER_VIS_MAX, Math.min(STEER_VIS_MAX, Math.atan((w * WHEELBASE_VIS) / Math.max(3, Math.abs(speed)))))
  const lp = o.latest?.p
  peer.view = {
    pose, prev, fresh: p.fresh, speed, steer, nitro: p.fresh && (lp?.nitro ?? false),
    stun: p.fresh && !!lp?.stun, freeze: p.fresh && !!lp?.freeze, shield: p.fresh && !!lp?.shield, cat: p.fresh && !!lp?.cat,
  }
}

/** 그릴 상대 하나: 좌석, 유령 그림, 진행도(0..1, 소식 없으면 null, 도착하면 1), 차, 완주 */
export type OppEntry = { seat: number; view: OppView | null; progress: number | null; car: CarId | null; paint: PaintId; finish: number | null | undefined }

export type MatchView = {
  phase: MatchPhase
  /** version_mismatch일 때 내 화면이 옛 버전인지 */
  stale: boolean
  snap: RaceSnapshot
  /** 상대들(좌석 순서) */
  opponents: OppEntry[]
  /** 그리기 전용 순위(1부터, 진행도·완주 비교). 아무 소식이 없으면 null */
  rank: number | null
  /** 출발 인원 */
  field: number
  heard: boolean
  myFinish: number | null | undefined
  alpha: number
  /** 추격 부스트 0..1(1등과 거리 비례) */
  draft: number
  /** 아이템전 그림(스피드전이면 null) */
  items: ItemsView | null
  /** 상대 차와 새로 부딪힌 횟수(바뀌면 화면이 흔든다)와 마지막 세기(m/s) */
  bump: { n: number; dv: number }
}

/** 아이템전 화면: 칸, 룰렛, 기어, 내 상태, 상자·물체 자리 */
export type ItemsView = {
  /** 칸 2개: 앞 칸부터(2026-12-01) */
  slots: { item: ItemId; uses: number; max: number; gauge: number }[]
  /** 룰렛이 도는 중이면 남은 비율(1 → 0) */
  roulette: number | null
  gears: number
  lock: Effect | null
  /** 남은 시간(s) */
  lockLeft: number
  shield: number
  boxes: Vec3[]
  objects: ObjectView[]
  blasts: { pos: Vec3; r: number; age: number }[]
  /** 남은 시간(s): 갈매기 시야 가림, 리모콘 좌우 반전, 로봇고양이 */
  blind: number
  invert: number
  cat: number
  /** 나를 향해 오는 것(경고) */
  warn: { kind: string; dist: number } | null
  /** 슬립스트림 게이지 0..1, 방금(1초 안) 터졌는지 */
  slip: number
  slipFired: boolean
}

function itemsView(s: MatchSession): ItemsView | null {
  const it = s.items
  if (!it) return null
  const t = s.race.elapsed
  const st = it.status
  return {
    slots: it.slots.map((x) => ({ item: x.item, uses: x.uses, max: ITEM_USES[x.item] ?? 1, gauge: x.gauge })),
    roulette: it.roulette ? Math.max(0, (it.roulette.until - t) / (ROULETTE_SEC * TICK_HZ)) : null,
    gears: st.gears,
    lock: st.stun > 0 ? 'stun' : st.freeze > 0 ? 'freeze' : null,
    lockLeft: Math.max(st.stun, st.freeze),
    shield: st.shield,
    boxes: visibleBoxes(it, t),
    objects: objectViews(it, t),
    blasts: blastViews(it),
    blind: st.blind,
    invert: st.invert,
    cat: st.cat,
    warn: s.warn,
    slip: s.slip,
    slipFired: t - s.slipAt < TICK_HZ,
  }
}

export function matchView(s: MatchSession): MatchView {
  const snap = snapshot(s.race)
  let phase: MatchPhase
  if (s.mismatch) phase = 'version_mismatch'
  else if (s.myFinish !== undefined) phase = 'done'
  else if (s.race.elapsed === 0) phase = 'waiting'
  else if (snap.countdown !== null) phase = 'countdown'
  else phase = 'racing'
  const opponents = [...s.peers.values()].map((p) => ({ seat: p.seat, view: p.view, progress: progressOf(s, p), car: p.car, paint: p.paint, finish: p.finish }))
  const heard = [...s.peers.values()].some((p) => p.heard)
  return { phase, stale: s.stale, snap, opponents, rank: rankOf(s, snap, opponents), field: s.opts.seats, heard, myFinish: s.myFinish, alpha: s.alpha, draft: s.race.car.draft, items: itemsView(s), bump: s.bump }
}

function progressOf(s: MatchSession, p: Peer): number | null {
  if (typeof p.finish === 'number') return (p.progress = 1)
  if (!p.view) return p.progress
  const c = s.race.course
  const arc = arcLength(c)
  const q = progressAt(c, p.view.pose.pos, p.hint)
  p.hint = q.index
  return (p.progress = Math.min(1, Math.max(0, arc[q.index] / arc[c.finish])))
}

/** 나보다 앞선 상대 수 + 1. 비교할 수 있는 상대가 하나도 없으면 null */
function rankOf(s: MatchSession, snap: RaceSnapshot, opps: OppEntry[]): number | null {
  const mine = s.myFinish
  let ahead = 0
  let known = false
  for (const o of opps) {
    const theirs = o.finish
    if (typeof mine === 'number' && typeof theirs === 'number') { known = true; if (theirs < mine) ahead++ }
    else if (typeof mine === 'number') known = true
    else if (typeof theirs === 'number') { known = true; ahead++ }
    else if (o.progress !== null) { known = true; if (o.progress > snap.progress) ahead++ }
  }
  return known ? ahead + 1 : null
}

export function disposeMatch(s: MatchSession): void {
  s.unsub()
  disposeRace(s.race)
}
