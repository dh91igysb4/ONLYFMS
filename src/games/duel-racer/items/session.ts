// 아이템전 한 화면의 아이템 세션(아이템전 설계 §4·§5). 순수: 물리·네트워크를 모른다.
// 매 틱 stepItems가 줍기·룰렛·사용·맞대기를 하고, 보낼 패킷과 차에 걸 값(잠금·속도 배율·부스트)을 돌려준다.
// 맞았는지는 내 차만 판정한다(맞은 쪽이 판정, 설계 §5.1). 남의 화면에서 온 spawn·hit는 onItemPacket이 받는다.
import { TICK_HZ } from '../constants.ts'
import type { Course, Vec3 } from '../course/types.ts'
import type { HitPacket, SpawnPacket } from '../net/codec.ts'
import { itemBoxes, type BoxRow } from './boxes.ts'
import {
  BANANA_BACK, BANANA_HIT_R, BANANA_MAX, BANANA_SELF_GRACE, BLUE_SEC, BOLT_AHEAD, BOLT_HIT_R, BOX_PICK_R, BOX_RESPAWN_SEC,
  GEAR_PER_USE, ITEM_USES, ROULETTE_SEC, SHIELD_TOUCH_R, SHOT_GAP, YELLOW_GAUGE, type ItemId,
} from './constants.ts'
import { rollItem } from './roll.ts'
import { boltPos, makeBolt, type Bolt } from './sim.ts'
import { addGears, applyHit, lockOf, loseGears, newStatus, startShield, tickStatus, topMulOf, type Effect, type Status } from './status.ts'

const DT = 1 / TICK_HZ
/** 바나나가 놓이는 높이: 차 중심에서 이만큼 아래 */
const BANANA_DROP = 0.5
/** 위아래로 이만큼(m) 넘게 떨어져 있으면 맞지 않는다(고가 아래·위) */
const HIT_DY = 2.5

export type Banana = { id: number; kind: 'banana'; owner: number; pos: Vec3; tick: number }
export type BoltObj = Bolt & { kind: 'ice' | 'bow' }
export type ItemObject = Banana | BoltObj

export type Slot = { item: ItemId; uses: number; gauge: number }

export type ItemSession = {
  seed: number
  seat: number
  course: Course
  rows: BoxRow[]
  /** 상자(줄 × 4 + 칸) → 다시 나타나는 틱 */
  picked: Map<number, number>
  /** 연 상자 수(뽑기 난수) */
  opened: number
  slot: Slot | null
  roulette: { item: ItemId; until: number } | null
  status: Status
  objects: Map<number, ItemObject>
  /** 지운 물체 id: 늦게 온 spawn을 다시 만들지 않는다 */
  gone: Set<number>
  seq: number
  lastShot: number
  prevPress: boolean
}

export type OtherCar = { seat: number; pos: Vec3; shield: boolean }

export type ItemCtx = {
  /** 레이스 틱(race.elapsed) */
  tick: number
  /** 출발했고 아직 도착하지 않았다 */
  racing: boolean
  pos: Vec3
  yaw: number
  rank: number | null
  field: number
  /** 아이템 버튼을 누르고 있다 */
  press: boolean
  /** 이번 틱에 복귀했다(기어를 잃는다) */
  respawned: boolean
  others: OtherCar[]
}

export type ItemOut = {
  send: (SpawnPacket | HitPacket)[]
  /** 잠금(조작 무시) */
  lock: Effect | null
  topMul: number
  /** 이만큼(s) 부스트를 건다(0이면 없음) */
  boost: number
}

export function createItems(o: { seed: number; seat: number; course: Course }): ItemSession {
  return {
    seed: o.seed, seat: o.seat, course: o.course, rows: itemBoxes(o.course), picked: new Map(), opened: 0,
    slot: null, roulette: null, status: newStatus(), objects: new Map(), gone: new Set(), seq: 0, lastShot: -Infinity, prevPress: false,
  }
}

const near = (a: Vec3, b: Vec3, r: number) => Math.abs(a.y - b.y) < HIT_DY && Math.hypot(a.x - b.x, a.z - b.z) < r
const nextId = (s: ItemSession) => ((s.seat & 0xff) << 16) | (++s.seq & 0xffff)

/** 사람마다 바나나는 BANANA_MAX개까지: 넘으면 그 사람의 가장 오래된 것을 지운다(모든 화면이 같은 규칙) */
function capBananas(s: ItemSession, owner: number): void {
  const mine = [...s.objects.values()].filter((o): o is Banana => o.kind === 'banana' && o.owner === owner).sort((a, b) => a.tick - b.tick || a.id - b.id)
  for (let i = 0; i < mine.length - BANANA_MAX; i++) remove(s, mine[i].id)
}

function remove(s: ItemSession, id: number): void {
  s.objects.delete(id)
  s.gone.add(id)
}

function addObject(s: ItemSession, p: SpawnPacket, now: number): void {
  if (s.gone.has(p.id) || s.objects.has(p.id)) return
  const owner = p.id >>> 16
  if (p.item === 'banana') {
    s.objects.set(p.id, { id: p.id, kind: 'banana', owner, pos: p.pos, tick: p.tick })
    capBananas(s, owner)
  } else if (p.item === 'ice' || p.item === 'bow') {
    const b = makeBolt(s.course, { id: p.id, kind: p.item, owner, tick: p.tick, pos: p.pos, yaw: p.yaw })
    // 이미 사거리를 지난 늦은 탄은 만들지 않는다
    if (now > p.tick && boltPos(b, now) === null) { s.gone.add(p.id); return }
    s.objects.set(p.id, { ...b, kind: p.item })
  }
}

/** 남의 화면에서 온 아이템 패킷 */
export function onItemPacket(s: ItemSession, p: SpawnPacket | HitPacket, now: number): void {
  if (p.kind === 'spawn') addObject(s, p, now)
  else if (p.id !== 0) remove(s, p.id)
}

function spawn(s: ItemSession, out: ItemOut, item: ItemId, tick: number, pos: Vec3, yaw: number): void {
  const p: SpawnPacket = { kind: 'spawn', id: nextId(s), item, tick, pos, yaw, target: null }
  addObject(s, p, tick)
  out.send.push(p)
}

function hit(s: ItemSession, out: ItemOut, id: number, effect: Effect): void {
  applyHit(s.status, effect)
  if (id !== 0) remove(s, id)
  out.send.push({ kind: 'hit', id, seat: s.seat, effect })
}

function useSlot(s: ItemSession, c: ItemCtx, out: ItemOut, edge: boolean): void {
  const slot = s.slot
  if (!slot) return
  const fx = Math.sin(c.yaw)
  const fz = Math.cos(c.yaw)
  const spend = () => { if (--slot.uses <= 0) s.slot = null }
  switch (slot.item) {
    case 'yellow':
      // 누르는 동안 부스트, 게이지를 다 쓰면 사라진다
      if (!c.press) return
      out.boost = Math.max(out.boost, DT * 2)
      slot.gauge -= DT
      if (slot.gauge <= 0) s.slot = null
      return
    case 'ice':
    case 'bow':
      if (!edge || (c.tick - s.lastShot) / TICK_HZ < SHOT_GAP) return
      s.lastShot = c.tick
      spawn(s, out, slot.item, c.tick, { x: c.pos.x + fx * BOLT_AHEAD, y: c.pos.y, z: c.pos.z + fz * BOLT_AHEAD }, c.yaw)
      spend()
      return
    default:
      if (!edge) return
  }
  switch (slot.item) {
    case 'gear':
      addGears(s.status, GEAR_PER_USE)
      break
    case 'banana':
    case 'banana3':
      spawn(s, out, 'banana', c.tick, { x: c.pos.x - fx * BANANA_BACK, y: c.pos.y - BANANA_DROP, z: c.pos.z - fz * BANANA_BACK }, c.yaw)
      break
    case 'blue':
    case 'blue3':
      out.boost = Math.max(out.boost, BLUE_SEC)
      break
    case 'shield':
      startShield(s.status)
      break
    default:
      // 2단계 아이템: 아직 쓰지 못한다(1단계 표에는 나오지 않는다)
      return
  }
  spend()
}

export function stepItems(s: ItemSession, c: ItemCtx): ItemOut {
  const out: ItemOut = { send: [], lock: null, topMul: 1, boost: 0 }
  const edge = c.press && !s.prevPress
  s.prevPress = c.press
  tickStatus(s.status, DT)
  if (c.respawned) loseGears(s.status)

  if (c.racing) {
    // 룰렛이 멈추면 칸에 넣는다
    if (s.roulette && c.tick >= s.roulette.until) {
      const item = s.roulette.item
      s.slot = { item, uses: ITEM_USES[item] ?? 1, gauge: YELLOW_GAUGE }
      s.roulette = null
    }
    // 상자 줍기: 들고 있거나 룰렛 중이면 상자만 사라지고 아무것도 얻지 않는다(뽑기 난수도 쓰지 않는다)
    s.rows.forEach((row, r) => row.boxes.forEach((b, k) => {
      const key = r * 4 + k
      if ((s.picked.get(key) ?? -Infinity) > c.tick || !near(b, c.pos, BOX_PICK_R)) return
      s.picked.set(key, c.tick + BOX_RESPAWN_SEC * TICK_HZ)
      if (s.slot || s.roulette) return
      s.roulette = { item: rollItem(s.seed, s.seat, s.opened, c.rank, c.field), until: c.tick + ROULETTE_SEC * TICK_HZ }
      s.opened++
    }))
    if (!lockOf(s.status)) useSlot(s, c, out, edge)

    // 맞대기: 내 차만
    for (const o of [...s.objects.values()]) {
      if (o.kind === 'banana') {
        if (o.owner === s.seat && (c.tick - o.tick) / TICK_HZ < BANANA_SELF_GRACE) continue
        if (near(o.pos, c.pos, BANANA_HIT_R)) hit(s, out, o.id, 'stun')
      } else if (o.owner !== s.seat) {
        const p = boltPos(o, c.tick)
        if (p && near(p, c.pos, BOLT_HIT_R)) hit(s, out, o.id, o.kind === 'ice' ? 'freeze' : 'stun')
      }
    }
    // 실드 중인 차에 닿으면 기절
    if (s.status.shield <= 0 && s.status.immune <= 0 && !lockOf(s.status)) {
      if (c.others.some((o) => o.shield && near(o.pos, c.pos, SHIELD_TOUCH_R))) hit(s, out, 0, 'stun')
    }
  }
  // 다 날아간 탄은 지운다
  for (const o of [...s.objects.values()]) if (o.kind !== 'banana' && c.tick > o.tick && boltPos(o, c.tick) === null) remove(s, o.id)

  out.lock = lockOf(s.status)
  out.topMul = topMulOf(s.status)
  return out
}

/** 그리기: 지금 보이는 상자(줄·칸·자리) */
export function visibleBoxes(s: ItemSession, tick: number): Vec3[] {
  const out: Vec3[] = []
  s.rows.forEach((row, r) => row.boxes.forEach((b, k) => { if ((s.picked.get(r * 4 + k) ?? -Infinity) <= tick) out.push(b) }))
  return out
}

/** 그리기: 물체 자리(탄은 지금 틱 자리) */
export function objectViews(s: ItemSession, tick: number): { id: number; kind: 'banana' | 'ice' | 'bow'; pos: Vec3; yaw: number }[] {
  const out: { id: number; kind: 'banana' | 'ice' | 'bow'; pos: Vec3; yaw: number }[] = []
  for (const o of s.objects.values()) {
    if (o.kind === 'banana') out.push({ id: o.id, kind: 'banana', pos: o.pos, yaw: 0 })
    else {
      const p = boltPos(o, tick)
      if (p) out.push({ id: o.id, kind: o.kind, pos: p, yaw: o.yaw })
    }
  }
  return out
}
