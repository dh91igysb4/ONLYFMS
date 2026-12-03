// 상대 차(레이싱 설계 §4, §6.5). 3번 구조: 각자 자기 차만 물리로 돌리고, 상대 차는 받은 상태를 외삽한
// 센서 운동학 몸체(유령)로 내 세계에 둔다. 겹치면 같은 질량 충돌 공식으로 내 차에만 충격을 준다(상대 세계에서는
// 상대가 같은 일을 한다). 공식은 0단계 시험판(spike/duel.ts)의 placeGhost·resolve를 옮긴 것.
import type { Collider, RigidBody } from '@dimforge/rapier3d-compat'
import {
  CAR_HALF, CAR_MASS, GHOST_EXTRAP_MAX_MS, GHOST_LEAD_MAX_MS, GHOST_MARGIN, GHOST_STALE_TICKS, HIT_COOLDOWN_SEC, HIT_MAX_DV, HIT_MAX_DY,
  HIT_PUSH_OUT, HIT_RESTITUTION,
  TICK_HZ, TRUST_RTT_MS, TRUST_STALE_TICKS,
} from '../constants.ts'
import type { StatePacket } from '../net/codec.ts'
import type { Pose } from '../race.ts'
import { carState, type Car } from './car.ts'
import type { PhysWorld } from './world.ts'

const TICK_MS = 1000 / TICK_HZ
const PARKED = { x: 0, y: -500, z: 0 }

export type Opponent = {
  pw: PhysWorld
  body: RigidBody
  collider: Collider
  latest: { p: StatePacket; atTick: number } | null
  /** 이번 틱 유령 자세·속도(충돌용). 소식이 끊기면 pos는 null */
  pos: Pose['pos'] | null
  quat: Pose['quat']
  vel: StatePacket['vel']
  /** 그 상대와의 왕복 지연(ms, 핑으로 잰다). 모르면 null */
  rttMs: number | null
  /** 이번 틱 유령이 마지막 소식에서 얼마나(틱) 지났는지 */
  ageTicks: number
  /** 이 상대에게 마지막으로 충격을 받은 틱 */
  lastHit: number
}

/** 상대 유령과의 접촉. 유령에 맞아 도는 일은 없다(2026-11-30: 연결 상태에 따라 한쪽만 돌았다) */
export type Contact = 'none' | 'touch' | 'hit'

/** 핑으로 잰 왕복 지연. 유령을 편도만큼 앞으로 민다 */
export function setLatency(o: Opponent, rttMs: number | null): void {
  o.rttMs = rttMs
}

/**
 * 충돌을 얼마나 믿을지(0..1): 느린 연결이나 끊긴 소식의 유령은 실제 자리와 어긋났을 수 있어 약하게 민다.
 * 왕복 TRUST_RTT_MS 넘으면 절반, 두 배 넘으면 1/4, 소식이 TRUST_STALE_TICKS 넘게 끊겼으면 다시 절반
 */
export function contactTrust(rttMs: number | null, ageTicks: number): number {
  let t = 1
  if (rttMs !== null && rttMs > 2 * TRUST_RTT_MS) t = 0.25
  else if (rttMs !== null && rttMs > TRUST_RTT_MS) t = 0.5
  if (ageTicks > TRUST_STALE_TICKS) t /= 2
  return t
}

export function createOpponent(pw: PhysWorld): Opponent {
  const R = pw.R
  const body = pw.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(PARKED.x, PARKED.y, PARKED.z))
  const collider = pw.world.createCollider(
    R.ColliderDesc.cuboid(CAR_HALF.x + GHOST_MARGIN, CAR_HALF.y + GHOST_MARGIN, CAR_HALF.z + GHOST_MARGIN).setSensor(true),
    body,
  )
  return { pw, body, collider, latest: null, pos: null, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 0 }, rttMs: null, ageTicks: 0, lastHit: -Infinity }
}

/** 받은 상태. atTick: 받은 때 내 틱. 이미 받은 것보다 옛 틱이면 버린다(순서 없는 전송) */
export function receiveState(o: Opponent, p: StatePacket, atTick: number): void {
  if (o.latest && p.tick <= o.latest.p.tick) return
  o.latest = { p, atTick }
}

/**
 * 유령을 이번 틱 위치로 옮긴다. 받은 뒤 흐른 만큼(지금 - 받은 틱 + 1틱) 속도로 외삽하고 GHOST_EXTRAP_MAX_MS에서 멈춘다.
 * 보낸 틱은 쓰지 않는다: 두 기기의 서버 시각 추정이 수십 ms 어긋나면 보낸 쪽이 앞설 때 유령이 패킷 사이에 멈췄다
 * 튀었다(사용자 시험). 대신 편도 지연만큼(왕복 30ms면 약 15ms) 뒤처져 보인다. 소식이 GHOST_STALE_TICKS보다 오래 없으면 fresh=false: 그리기는 반투명,
 * 몸체는 치워서 충돌하지 않는다(보이지 않는 차에 부딪히지 않게).
 */
export function placeOpponent(o: Opponent, nowTick: number): { pose: Pose; fresh: boolean } | null {
  const l = o.latest
  if (!l) return null
  const m = l.p
  // 받은 뒤 흐른 시간 + 편도 지연: 보낸 순간보다 지연만큼 앞, 곧 상대의 '지금' 자리에 가깝게 둔다(2026-11-30).
  // 지연을 빼먹으면 양쪽 모두 상대를 뒤에 보고, 뒤차만 앞차 유령에 박혀 손해였다
  const lead = o.rttMs === null ? 0 : Math.min(GHOST_LEAD_MAX_MS, o.rttMs / 2)
  o.ageTicks = nowTick - l.atTick
  const ageMs = Math.min(GHOST_EXTRAP_MAX_MS, Math.max(1, nowTick - l.atTick + 1) * TICK_MS + lead)
  const t = ageMs / 1000
  // yaw 회전 속도 w로 수평 속도가 돌면서 간다고 보고 적분한다(코너에서 바깥으로 곧게 빠졌다 튀지 않게).
  // y축 오른손 회전 R(θ): x' = x cosθ + z sinθ, z' = -x sinθ + z cosθ. ∫R(ws)ds = [S, C; -C, S], S = sin(wt)/w, C = (1-cos(wt))/w
  const w = m.yawRate
  const th = w * t
  const small = Math.abs(w) < 1e-4
  const S = small ? t : Math.sin(th) / w
  const C = small ? 0 : (1 - Math.cos(th)) / w
  const pos = {
    x: m.pos.x + m.vel.x * S + m.vel.z * C,
    y: m.pos.y + m.vel.y * t,
    z: m.pos.z - m.vel.x * C + m.vel.z * S,
  }
  const cos = Math.cos(th)
  const sin = Math.sin(th)
  const vel = { x: m.vel.x * cos + m.vel.z * sin, y: m.vel.y, z: -m.vel.x * sin + m.vel.z * cos }
  // 자세: y축으로 th만큼 더 돌린다(q' = r·q, r = (0, sin(th/2), 0, cos(th/2)))
  const rh = Math.sin(th / 2)
  const rw = Math.cos(th / 2)
  const q = m.quat
  const quat = { x: rw * q.x + rh * q.z, y: rw * q.y + rh * q.w, z: rw * q.z - rh * q.x, w: rw * q.w - rh * q.y }
  const fresh = nowTick - l.atTick <= GHOST_STALE_TICKS
  if (fresh) {
    o.pos = pos
    o.quat = quat
    o.vel = vel
    o.body.setNextKinematicTranslation(pos)
    o.body.setNextKinematicRotation(quat)
  } else {
    o.pos = null
    o.body.setNextKinematicTranslation(PARKED)
  }
  return { pose: { pos, quat }, fresh }
}

/**
 * 같은 질량 두 차의 충돌을 내 차에만 적용한다(시험판 resolve). world.step 뒤에 부른다.
 * 겹침은 지금 자세끼리 모양 대 모양으로 잰다: world.intersectionPair는 운동학 몸체가 옮겨진 다음 단계에야
 * 겹침을 알아서(한 틱 늦음), 소식이 끊겼다 다시 와 유령이 크게 뛸 때 첫 틱을 놓친다.
 */
export function resolveContact(o: Opponent, car: Car, tick: number): Contact {
  if (!o.pos) return 'none'
  // 점프 중인 유령(위아래로 멀다)과는 부딪히지 않는다
  if (Math.abs(car.body.translation().y - o.pos.y) > HIT_MAX_DY) return 'none'
  const carCol = car.body.collider(0)
  if (!carCol.intersectsShape(o.collider.shape, o.pos, o.quat)) return 'none'
  const s = carState(car)
  let nx = s.pos.x - o.pos.x
  let nz = s.pos.z - o.pos.z
  const nl = Math.hypot(nx, nz) || 1
  nx /= nl
  nz /= nl
  const rel = (s.vel.x - o.vel.x) * nx + (s.vel.z - o.vel.z) * nz
  const body = car.body
  const trust = contactTrust(o.rttMs, o.ageTicks)
  let out: Contact = 'touch'
  if (rel < 0 && (tick - o.lastHit) / TICK_HZ >= HIT_COOLDOWN_SEC) {
    // 속도 변화는 HIT_MAX_DV까지: 아주 빠르거나 순간이동한 유령에 날아가지 않게(2026-12-03)
    const dv = Math.min(HIT_MAX_DV, (-(1 + HIT_RESTITUTION) / 2) * rel * trust)
    body.applyImpulse({ x: nx * dv * CAR_MASS, y: 0, z: nz * dv * CAR_MASS }, true)
    o.lastHit = tick
    out = 'hit'
  } else if (rel < 0) out = 'hit'
  const t = body.translation()
  const push = HIT_PUSH_OUT * trust
  body.setTranslation({ x: t.x + nx * push, y: t.y, z: t.z + nz * push }, true)
  return out
}
