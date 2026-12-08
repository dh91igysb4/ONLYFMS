// 레이스 소리의 순수 로직: 화면 프레임 → 소리 프레임, 두 프레임 차이 → 한 번 나는 소리(사건), 이어지는 소리 크기.
// 레이스·아이템 판정 코드는 건드리지 않고 화면이 이미 읽는 스냅숏·아이템 화면만 본다(소리는 그리기와 같은 쪽).
// Web Audio는 synth.ts만 쓴다. 이 파일은 jsdom에서도 돈다.
import type { RaceSnapshot } from '../race.ts'
import type { ItemsView, OppEntry } from '../match.ts'
import type { ItemId } from '../items/constants.ts'
import type { ObjectKind } from '../items/session.ts'

export type V3 = { x: number; y: number; z: number }
export type V2 = { x: number; z: number }

export type ItemsAudio = {
  slots: { item: ItemId; uses: number; gauge: number }[]
  roulette: boolean
  gears: number
  lock: 'stun' | 'freeze' | null
  shield: boolean
  cat: boolean
  blind: boolean
  invert: boolean
  /** 나를 향해 오는 것까지 거리(m), 없으면 null */
  warn: number | null
  slipFired: boolean
  objects: { id: number; kind: ObjectKind; pos: V3 }[]
  blasts: { pos: V3; age: number }[]
}

export type OppAudio = { id: number; pos: V3; speed: number; nitro: boolean }

/** 소리 한 프레임: 화면이 매 프레임 넘기는 값만 */
export type AudioFrame = {
  /** 초(화면 시계) */
  t: number
  countdown: number | null
  finished: boolean
  /** 앞 방향 속도(m/s) */
  speed: number
  /** 이 차 최고 속도(m/s) */
  top: number
  throttle: number
  brake: number
  grounded: boolean
  velY: number
  /** 수평 속도(m/s) */
  hv: V2
  pos: V3
  /** 차 앞 방향(수평, 길이 1) */
  fwd: V2
  slipDeg: number
  drift: { level: number } | null
  /** 미니 터보 가속 중 */
  boost: boolean
  offroad: boolean
  nitro: boolean
  offCourse: boolean
  respawning: boolean
  items: ItemsAudio | null
  opps: OppAudio[]
}

export type SoundEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'finish' }
  | { kind: 'shift' }
  | { kind: 'driftStart' }
  | { kind: 'driftLevel'; level: number }
  | { kind: 'turbo'; level: number }
  | { kind: 'nitroOn' }
  | { kind: 'land'; force: number }
  | { kind: 'crash'; force: number }
  | { kind: 'offCourse' }
  | { kind: 'respawn' }
  | { kind: 'roulette' }
  | { kind: 'itemGet' }
  | { kind: 'itemUse'; item: ItemId }
  | { kind: 'spawn'; obj: ObjectKind; gain: number; pan: number }
  | { kind: 'blast'; gain: number; pan: number }
  | { kind: 'stun' }
  | { kind: 'freeze' }
  | { kind: 'shieldOn' }
  | { kind: 'shieldOff' }
  | { kind: 'cat' }
  | { kind: 'gull' }
  | { kind: 'jam' }
  | { kind: 'warn' }
  | { kind: 'slip' }
  | { kind: 'gear' }

/** 이어지는 소리의 크기(0..1)와 엔진 값 */
export type Continuous = {
  /** 내 엔진을 낼지(0/1) */
  engine: number
  rpm: number
  gear: number
  throttle: number
  skid: number
  offroad: number
  wind: number
  nitro: number
  boost: number
  warn: number | null
  roulette: boolean
  opps: { id: number; rpm: number; gain: number; pan: number; nitro: boolean }[]
}

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0)
const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d)

/** 0..1 슬라이더 → gain. 제곱해서 귀에 고르게 들리게 하고, 0이면 완전히 끈다 */
export function sliderGain(v: number): number {
  const k = clamp01(v)
  return k * k
}

/** v를 ±spread 비율 안에서 흔든다(반복 소리가 기계처럼 들리지 않게) */
export function vary(v: number, spread: number, rnd: () => number = Math.random): number {
  return v * (1 + spread * (rnd() * 2 - 1))
}

/** 단 경계: 최고 속도(니트로 포함 약 1.3배) 대비 비율 */
const GEARS = [0.1, 0.22, 0.37, 0.55, 0.76, 1]
const IDLE_RPM = 0.15
const SHIFT_RPM = 0.3
/** 최고 속도 × 이만큼에서 마지막 단 끝 */
const GEAR_SPAN = 1.3

/** 속도 → 단·회전수(0..1). 단 안에서 SHIFT_RPM에서 1까지 오르고, 단이 오르면 떨어진다 */
export function engineState(speed: number, top: number, throttle: number): { gear: number; rpm: number } {
  const f = Math.abs(num(speed)) / (Math.max(1, num(top, 50)) * GEAR_SPAN)
  let gear = GEARS.findIndex((hi) => f < hi)
  if (gear < 0) gear = GEARS.length - 1
  const lo = gear === 0 ? 0 : GEARS[gear - 1]
  const hi = GEARS[gear]
  const k = clamp01((f - lo) / (hi - lo))
  let rpm = gear === 0 ? IDLE_RPM + (1 - IDLE_RPM) * k : SHIFT_RPM + (1 - SHIFT_RPM) * k
  // 멈춘 채 밟으면 헛돈다
  rpm = Math.max(rpm, IDLE_RPM + 0.25 * clamp01(throttle) * (gear === 0 ? 1 : 0))
  return { gear: gear + 1, rpm: clamp01(rpm) }
}

/** 이 거리(m)까지는 그대로 */
const REF_DIST = 8
/** 이 거리(m)에서 0 */
const MAX_DIST = 250

export function distGain(d: number): number {
  if (!(d > REF_DIST)) return 1
  if (d >= MAX_DIST) return 0
  const fade = d < MAX_DIST / 2 ? 1 : 2 - (2 * d) / MAX_DIST
  return Math.min(1, REF_DIST / d) * fade
}

/** 듣는 차(자리·앞 방향) 기준 좌우(-1 왼쪽 .. 1 오른쪽). 앞이 +z면 오른쪽은 -x(y 위 오른손 좌표) */
export function panOf(me: V3, fwd: V2, at: V3): number {
  const rx = at.x - me.x
  const rz = at.z - me.z
  const d = Math.hypot(rx, rz)
  if (d < 1e-6) return 0
  const side = (rx * -fwd.z + rz * fwd.x) / d
  return Math.max(-1, Math.min(1, side)) * 0.85
}

type SnapLike = Partial<Omit<RaceSnapshot, 'car' | 'nitro'>> & {
  car: Partial<RaceSnapshot['car']>
  nitro: Partial<RaceSnapshot['nitro']>
}

/** 화면이 가진 값 → 소리 프레임. 값이 빠져도(테스트 가짜 스냅숏) 던지지 않는다 */
export function frameOf(o: {
  t: number
  snap: SnapLike
  throttle: number
  brake: number
  top: number
  items?: ItemsView | null
  opps?: OppEntry[]
}): AudioFrame {
  const car = o.snap.car ?? {}
  const vel = car.vel ?? { x: 0, y: 0, z: 0 }
  const q = car.quat ?? { x: 0, y: 0, z: 0, w: 1 }
  let fx = 2 * (q.x * q.z + q.w * q.y)
  let fz = 1 - 2 * (q.x * q.x + q.y * q.y)
  const fl = Math.hypot(fx, fz)
  if (fl > 1e-6) { fx /= fl; fz /= fl } else { fx = 0; fz = 1 }
  const it = o.items
  return {
    t: o.t,
    countdown: o.snap.countdown ?? null,
    finished: o.snap.finishTicks !== null && o.snap.finishTicks !== undefined,
    speed: num(car.speed),
    top: o.top,
    throttle: clamp01(o.throttle),
    brake: clamp01(o.brake),
    grounded: car.grounded ?? true,
    velY: num(vel.y),
    hv: { x: num(vel.x), z: num(vel.z) },
    pos: car.pos ?? { x: 0, y: 0, z: 0 },
    fwd: { x: fx, z: fz },
    slipDeg: num(car.slipDeg),
    drift: car.drift ? { level: car.drift.level } : null,
    boost: !!car.boost,
    offroad: !!car.offroad,
    nitro: !!o.snap.nitro?.burning,
    offCourse: !!o.snap.offCourse,
    respawning: o.snap.respawn !== null && o.snap.respawn !== undefined,
    items: it ? {
      slots: it.slots.map((s) => ({ item: s.item, uses: s.uses, gauge: s.gauge })),
      roulette: it.roulette !== null,
      gears: it.gears,
      lock: it.lock,
      shield: it.shield > 0,
      cat: it.cat > 0,
      blind: it.blind > 0,
      invert: it.invert > 0,
      warn: it.warn ? it.warn.dist : null,
      slipFired: it.slipFired,
      objects: it.objects.map((x) => ({ id: x.id, kind: x.kind, pos: x.pos })),
      blasts: it.blasts.map((b) => ({ pos: b.pos, age: b.age })),
    } : null,
    opps: (o.opps ?? []).flatMap((p) => (p.view ? [{ id: p.seat, pos: p.view.pose.pos, speed: num(p.view.speed), nitro: !!p.view.nitro }] : [])),
  }
}

/** 한 프레임에 수평 속도가 이만큼(m/s) 넘게 꺾이면 충돌 */
const CRASH_DV = 6
/** 이보다 긴 프레임(s)은 충돌로 보지 않는다(멈췄던 탭·따라잡기) */
const CRASH_MAX_DT = 0.1
/** 떨어지던 속도가 이만큼(m/s) 넘어야 착지 소리 */
const LAND_VY = 3

function useTotals(slots: ItemsAudio['slots']): Map<ItemId, number> {
  const m = new Map<ItemId, number>()
  for (const s of slots) m.set(s.item, (m.get(s.item) ?? 0) + Math.max(1, s.uses))
  return m
}

const blastKey = (p: V3) => `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`

/** 직전 프레임과 비교해 이번에 한 번 낼 소리. 첫 프레임은 비교할 것이 없어 조용하다 */
export function diffFrames(prev: AudioFrame | null, cur: AudioFrame): SoundEvent[] {
  if (!prev) return []
  const out: SoundEvent[] = []
  // 출발·도착
  if (cur.countdown !== null && cur.countdown !== prev.countdown) out.push({ kind: 'count', n: cur.countdown })
  if (cur.countdown === null && prev.countdown !== null) out.push({ kind: 'go' })
  if (cur.finished && !prev.finished) out.push({ kind: 'finish' })
  // 변속
  const g0 = engineState(prev.speed, prev.top, prev.throttle).gear
  const g1 = engineState(cur.speed, cur.top, cur.throttle).gear
  if (g1 > g0 && cur.throttle > 0 && cur.grounded) out.push({ kind: 'shift' })
  // 드리프트
  if (cur.drift && !prev.drift) out.push({ kind: 'driftStart' })
  if (cur.drift && prev.drift && cur.drift.level > prev.drift.level) out.push({ kind: 'driftLevel', level: cur.drift.level })
  if (!cur.drift && prev.drift && prev.drift.level > 0 && cur.boost) out.push({ kind: 'turbo', level: prev.drift.level })
  if (cur.nitro && !prev.nitro) out.push({ kind: 'nitroOn' })
  // 착지·충돌
  if (cur.grounded && !prev.grounded && prev.velY < -LAND_VY) out.push({ kind: 'land', force: clamp01((-prev.velY - LAND_VY) / 15) })
  const dt = cur.t - prev.t
  const stunned = cur.items?.lock === 'stun' || prev.items?.lock === 'stun'
  if (dt > 0 && dt <= CRASH_MAX_DT && !cur.respawning && !prev.respawning && !stunned) {
    const dv = Math.hypot(cur.hv.x - prev.hv.x, cur.hv.z - prev.hv.z)
    if (dv > CRASH_DV) out.push({ kind: 'crash', force: clamp01((dv - CRASH_DV) / 20 + 0.2) })
  }
  if (cur.offCourse && !prev.offCourse) out.push({ kind: 'offCourse' })
  if (cur.respawning && !prev.respawning) out.push({ kind: 'respawn' })
  // 아이템
  const a = prev.items
  const b = cur.items
  if (a && b) {
    if (b.roulette && !a.roulette) out.push({ kind: 'roulette' })
    if (!b.roulette && a.roulette && b.slots.length > 0) out.push({ kind: 'itemGet' })
    const before = useTotals(a.slots)
    const after = useTotals(b.slots)
    for (const [item, n] of before) if ((after.get(item) ?? 0) < n) out.push({ kind: 'itemUse', item })
    const seen = new Set(a.objects.map((o) => `${o.kind}:${o.id}`))
    for (const o of b.objects) {
      if (seen.has(`${o.kind}:${o.id}`)) continue
      const gain = distGain(Math.hypot(o.pos.x - cur.pos.x, o.pos.z - cur.pos.z))
      if (gain > 0) out.push({ kind: 'spawn', obj: o.kind, gain, pan: panOf(cur.pos, cur.fwd, o.pos) })
    }
    const booms = new Set(a.blasts.map((x) => blastKey(x.pos)))
    for (const x of b.blasts) {
      if (booms.has(blastKey(x.pos))) continue
      const gain = distGain(Math.hypot(x.pos.x - cur.pos.x, x.pos.z - cur.pos.z) / 2)
      if (gain > 0) out.push({ kind: 'blast', gain, pan: panOf(cur.pos, cur.fwd, x.pos) })
    }
    if (b.lock && b.lock !== a.lock) out.push({ kind: b.lock === 'stun' ? 'stun' : 'freeze' })
    if (b.shield && !a.shield) out.push({ kind: 'shieldOn' })
    if (!b.shield && a.shield) out.push({ kind: 'shieldOff' })
    if (b.cat && !a.cat) out.push({ kind: 'cat' })
    if (b.blind && !a.blind) out.push({ kind: 'gull' })
    if (b.invert && !a.invert) out.push({ kind: 'jam' })
    if (b.warn !== null && a.warn === null) out.push({ kind: 'warn' })
    if (b.slipFired && !a.slipFired) out.push({ kind: 'slip' })
    if (b.gears > a.gears) out.push({ kind: 'gear' })
  }
  return out
}

const yellowGauge = (it: ItemsAudio | null | undefined) => it?.slots.find((s) => s.item === 'yellow')?.gauge ?? null

const SILENT: Continuous = { engine: 0, rpm: 0, gear: 1, throttle: 0, skid: 0, offroad: 0, wind: 0, nitro: 0, boost: 0, warn: null, roulette: false, opps: [] }

/** 이어지는 소리의 크기. cur가 null이면(메뉴·멈춤) 모두 끈다 */
export function continuousOf(prev: AudioFrame | null, cur: AudioFrame | null): Continuous {
  if (!cur) return SILENT
  const speed = Math.abs(cur.speed)
  const eng = engineState(cur.speed, cur.top, cur.throttle)
  const wheels = cur.grounded
  let skid = 0
  if (wheels && !cur.offroad) {
    if (cur.drift) skid = Math.min(1, 0.7 + 0.1 * cur.drift.level)
    else if (cur.slipDeg > 12 && speed > 6) skid = clamp01((cur.slipDeg - 12) / 30)
    else if (cur.brake > 0.5 && speed > 15) skid = 0.35
  }
  const y0 = yellowGauge(prev?.items)
  const y1 = yellowGauge(cur.items)
  const yellow = y0 !== null && y1 !== null && y1 < y0
  return {
    engine: 1,
    rpm: eng.rpm,
    gear: eng.gear,
    throttle: cur.throttle,
    skid,
    offroad: wheels && cur.offroad ? clamp01(speed / 25) : 0,
    wind: clamp01((speed / (cur.top * 1.2)) ** 2),
    nitro: cur.nitro ? 1 : 0,
    boost: cur.boost || cur.items?.cat || yellow ? 1 : 0,
    warn: cur.items?.warn ?? null,
    roulette: cur.items?.roulette ?? false,
    opps: cur.opps.flatMap((o) => {
      const gain = distGain(Math.hypot(o.pos.x - cur.pos.x, o.pos.z - cur.pos.z))
      return gain > 0 ? [{ id: o.id, rpm: engineState(o.speed, cur.top, 1).rpm, gain, pan: panOf(cur.pos, cur.fwd, o.pos), nitro: o.nitro }] : []
    }),
  }
}
