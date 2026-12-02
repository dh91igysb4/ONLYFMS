// 아이템전 한 화면의 아이템 세션(아이템전 설계 §4·§5). 순수: 물리·네트워크를 모른다.
// 매 틱 stepItems가 줍기·룰렛·사용·맞대기를 하고, 보낼 패킷과 차에 걸 값(잠금·속도 배율·부스트·고양이·반전)을 돌려준다.
// 맞았는지는 내 차만 판정한다(맞은 쪽이 판정, 설계 §5.1). 남의 화면에서 온 spawn·hit·boom은 onItemPacket이 받는다.
import { TICK_HZ } from '../constants.ts'
import type { Course, Vec3 } from '../course/types.ts'
import type { BoomPacket, HitPacket, PickPacket, SpawnPacket } from '../net/codec.ts'
import { itemBoxes, type BoxRow } from './boxes.ts'
import {
  BANANA_BACK, BANANA_HIT_R, BANANA_MAX, BANANA_SELF_GRACE, BANANA_THROW_DIST, BANANA_THROW_GRACE, BANANA_THROW_HOLD, BLUE_SEC, BOLT_AHEAD, BOLT_HIT_R, BOMB_R, BOOST_KICK, BOX_PICK_R, BOX_RESPAWN_SEC,
  CAT_KICK, CAT_TOUCH_R, DRONE_WARN, WARN_R, DRONE_PATH_R, GEAR_PER_USE, GULL_SEC, ITEM_USES, ORB_R, OWNER_GRACE_SEC, REMOTE_SEC, ROCKET_HIT_R, ROCKET_LIFE_SEC,
  ROCKET_R, ROCKET_SPEED, ROCKET_TURN, ROULETTE_SEC, SHIELD_TOUCH_R, SHOT_GAP, YELLOW_GAUGE, type ItemId,
} from './constants.ts'
import { rollItem } from './roll.ts'
import { boltPos, droneArc, dronePos, groundAt, lobPos, makeBolt, makeDrone, makeLob, type Bolt, type Drone, type Lob } from './sim.ts'
import {
  addGears, applyCast, applyHit, lockOf, loseGears, newStatus, startCat, startShield, tickStatus, topMulOf, type Effect, type Status,
} from './status.ts'

const DT = 1 / TICK_HZ
/** 바나나가 놓이는 높이: 차 중심에서 이만큼 아래 */
const BANANA_DROP = 0.5
/** 위아래로 이만큼(m) 넘게 떨어져 있으면 맞지 않는다(고가 아래·위) */
const HIT_DY = 2.5
/** 그리기: 폭발이 보이는 시간(틱) */
const BLAST_TICKS = Math.round(0.45 * TICK_HZ)

export type Banana = { id: number; kind: 'banana'; owner: number; pos: Vec3; tick: number }
export type BoltObj = Bolt & { kind: 'ice' | 'bow' }
export type LobObj = Lob & { kind: 'bomb' | 'orb' }
/** 로켓: 화면마다 표적을 쫓는다(그래서 화면마다 조금 다르다, 설계 §5.1) */
export type RocketObj = { id: number; kind: 'rocket'; owner: number; tick: number; target: number | null; pos: Vec3; yaw: number; at: number }
export type DroneObj = Drone & { kind: 'drone' }
export type ItemObject = Banana | BoltObj | LobObj | RocketObj | DroneObj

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
  /** 아이템 칸 2개(마리오카트처럼, 2026-12-01). 앞 칸부터 쓰고, 다 쓰면 뒤 칸이 앞으로 온다 */
  slots: Slot[]
  roulette: { item: ItemId; until: number } | null
  status: Status
  objects: Map<number, ItemObject>
  /** 지운 물체 id: 늦게 온 spawn·boom을 다시 처리하지 않는다 */
  gone: Set<number>
  seq: number
  lastShot: number
  prevPress: boolean
  prevPress2: boolean
  /** 던져 두고 아직 안 터진 내 폭탄(다시 누르면 터진다) */
  myBomb: number | null
  /** 받은 폭발: 다음 틱에 내 자리와 맞대 본다 */
  booms: { pos: Vec3; r: number }[]
  /** 내가 이미 맞은 드론(지나가는 길에 한 번만) */
  struck: Set<number>
  /** 그리기용 폭발 */
  blasts: { pos: Vec3; r: number; tick: number }[]
  /** 마지막 틱 */
  tick: number
  /** 바나나 칸 버튼을 누른 틱(칸 번호 → 틱): 떼면 짧게 누른 건 뒤에, 길게 누른 건 앞으로 */
  charge: Map<number, number>
  /** 내 바나나가 나에게 걸리지 않는 끝 틱(id → 틱) */
  grace: Map<number, number>
}

export type OtherCar = { seat: number; pos: Vec3; shield: boolean; cat?: boolean }

export type ItemCtx = {
  /** 레이스 틱(race.elapsed) */
  tick: number
  /** 출발했고 아직 도착하지 않았다 */
  racing: boolean
  pos: Vec3
  yaw: number
  rank: number | null
  field: number
  /** 1번 칸 버튼(Z·Shift)을 누르고 있다 */
  press: boolean
  /** 2번 칸 버튼(X)을 누르고 있다(2026-12-03: 두 칸을 따로 쓴다) */
  press2?: boolean
  /** 이번 틱에 복귀했다(기어를 잃는다) */
  respawned: boolean
  others: OtherCar[]
  /** 바로 앞 순위 좌석(로켓 표적), 없으면 null */
  ahead?: number | null
  /** 1등 좌석(드론 표적), 내가 1등이면 null */
  leader?: number | null
  /** 내가 코스를 따라 간 거리(m, 드론이 나를 지났는지) */
  arc?: number
}

export type ItemOut = {
  send: (SpawnPacket | HitPacket | BoomPacket | PickPacket)[]
  /** 잠금(조작 무시) */
  lock: Effect | null
  topMul: number
  /** 이만큼(s) 부스트를 건다(0이면 없음) */
  boost: number
  /** 로봇고양이: 자동 운전으로 돌진 */
  cat: boolean
  /** 리모콘: 좌우 반전 */
  invert: boolean
  /** 쓰는 순간 앞으로 더할 속도(m/s, 부스터·고양이) */
  kick: number
  /** 나를 향해 오는 것 가운데 가장 가까운 것(경고 표시) */
  warn: { kind: 'rocket' | 'drone'; dist: number } | null
}

export function createItems(o: { seed: number; seat: number; course: Course }): ItemSession {
  return {
    seed: o.seed, seat: o.seat, course: o.course, rows: itemBoxes(o.course), picked: new Map(), opened: 0,
    slots: [], roulette: null, status: newStatus(), objects: new Map(), gone: new Set(), seq: 0, lastShot: -Infinity, prevPress: false, prevPress2: false,
    myBomb: null, booms: [], struck: new Set(), blasts: [], tick: 0, charge: new Map(), grace: new Map(),
  }
}

const near = (a: Vec3, b: Vec3, r: number) => Math.abs(a.y - b.y) < HIT_DY && Math.hypot(a.x - b.x, a.z - b.z) < r
const near2 = (a: Vec3, b: Vec3, r: number) => Math.hypot(a.x - b.x, a.z - b.z) < r
/** 칸 수 */
export const SLOT_MAX = 2
const nextId = (s: ItemSession) => ((s.seat & 0xff) << 16) | (++s.seq & 0xffff)
const radiusOf = (o: ItemObject | undefined) => (o?.kind === 'bomb' ? BOMB_R : o?.kind === 'orb' ? ORB_R : ROCKET_R)

/** 사람마다 바나나는 BANANA_MAX개까지: 넘으면 그 사람의 가장 오래된 것을 지운다(모든 화면이 같은 규칙) */
function capBananas(s: ItemSession, owner: number): void {
  const mine = [...s.objects.values()].filter((o): o is Banana => o.kind === 'banana' && o.owner === owner).sort((a, b) => a.tick - b.tick || a.id - b.id)
  for (let i = 0; i < mine.length - BANANA_MAX; i++) remove(s, mine[i].id)
}

function remove(s: ItemSession, id: number): void {
  s.objects.delete(id)
  s.gone.add(id)
  if (s.myBomb === id) s.myBomb = null
}

function addObject(s: ItemSession, p: SpawnPacket, now: number): void {
  if (s.gone.has(p.id) || s.objects.has(p.id)) return
  const owner = p.id >>> 16
  const base = { id: p.id, owner, tick: p.tick, pos: p.pos, yaw: p.yaw }
  switch (p.item) {
    case 'banana':
      s.objects.set(p.id, { id: p.id, kind: 'banana', owner, pos: p.pos, tick: p.tick })
      capBananas(s, owner)
      return
    case 'ice':
    case 'bow': {
      const b = makeBolt(s.course, { ...base, kind: p.item })
      // 이미 사거리를 지난 늦은 탄은 만들지 않는다
      if (now > p.tick && boltPos(b, now) === null) { s.gone.add(p.id); return }
      s.objects.set(p.id, { ...b, kind: p.item })
      return
    }
    case 'bomb':
    case 'orb': {
      const l = makeLob(s.course, { ...base, kind: p.item })
      if (now > l.fuse) { s.gone.add(p.id); return }
      s.objects.set(p.id, { ...l, kind: p.item })
      return
    }
    case 'rocket':
      if ((now - p.tick) / TICK_HZ > ROCKET_LIFE_SEC) { s.gone.add(p.id); return }
      s.objects.set(p.id, { id: p.id, kind: 'rocket', owner, tick: p.tick, target: p.target, pos: { ...p.pos }, yaw: p.yaw, at: p.tick })
      return
    case 'drone':
      s.objects.set(p.id, { ...makeDrone(s.course, { id: p.id, owner, tick: p.tick, pos: p.pos, target: p.target }), kind: 'drone' })
      return
    case 'gull':
    case 'remote':
      // 쓴 사람을 뺀 모두에게. 늦게 온 것(효과 시간이 이미 지남)은 버린다
      s.gone.add(p.id)
      if (owner !== s.seat && (now - p.tick) / TICK_HZ < (p.item === 'gull' ? GULL_SEC : REMOTE_SEC)) applyCast(s.status, p.item)
      return
    default:
  }
}

/** 남의 화면에서 온 아이템 패킷 */
export function onItemPacket(s: ItemSession, p: SpawnPacket | HitPacket | BoomPacket | PickPacket, now: number): void {
  if (p.kind === 'pick') {
    // 다른 사람이 먹은 상자: 같은 시간 동안 내 화면에서도 숨긴다
    s.picked.set(p.key, Math.max(s.picked.get(p.key) ?? -Infinity, p.tick + BOX_RESPAWN_SEC * TICK_HZ))
    return
  }
  if (p.kind === 'spawn') addObject(s, p, now)
  else if (p.kind === 'boom') {
    if (s.gone.has(p.id)) return
    s.booms.push({ pos: p.pos, r: radiusOf(s.objects.get(p.id)) })
    s.blasts.push({ pos: p.pos, r: radiusOf(s.objects.get(p.id)), tick: now })
    remove(s, p.id)
  } else if (p.id !== 0) remove(s, p.id)
}

function spawn(s: ItemSession, out: ItemOut, item: ItemId, c: ItemCtx, pos: Vec3, target: number | null = null): number {
  const p: SpawnPacket = { kind: 'spawn', id: nextId(s), item, tick: c.tick, pos, yaw: c.yaw, target }
  addObject(s, p, c.tick)
  out.send.push(p)
  return p.id
}

function hit(s: ItemSession, out: ItemOut, id: number, effect: Effect): boolean {
  const took = applyHit(s.status, effect)
  if (id !== 0) remove(s, id)
  if (took || id !== 0) out.send.push({ kind: 'hit', id, seat: s.seat, effect })
  return took
}

/** 내 화면의 폭발: 그림에 남기고, 내 차가 반경 안이면 기절 */
function blast(s: ItemSession, out: ItemOut, pos: Vec3, r: number, me: Vec3): void {
  s.blasts.push({ pos, r, tick: s.tick })
  if (near(pos, me, r)) hit(s, out, 0, 'stun')
}

/** index번 칸을 쓴다. edge: 그 칸 버튼을 이번 틱에 눌렀다, held: 누르고 있다 */
function useSlot(s: ItemSession, c: ItemCtx, out: ItemOut, index: number, edge: boolean, held: boolean): void {
  const slot = s.slots[index]
  if (!slot) return
  const fx = Math.sin(c.yaw)
  const fz = Math.cos(c.yaw)
  const front = (d: number) => ({ x: c.pos.x + fx * d, y: c.pos.y, z: c.pos.z + fz * d })
  const drop = () => { const k = s.slots.indexOf(slot); if (k >= 0) s.slots.splice(k, 1) }
  const spend = () => { if (--slot.uses <= 0) drop() }
  switch (slot.item) {
    case 'yellow':
      // 누르는 동안 부스트, 게이지를 다 쓰면 사라진다
      if (!held) return
      if (edge) out.kick = Math.max(out.kick, BOOST_KICK / 2)
      out.boost = Math.max(out.boost, DT * 2)
      slot.gauge -= DT
      if (slot.gauge <= 0) drop()
      return
    case 'ice':
    case 'bow':
    case 'orb':
      if (!edge || (c.tick - s.lastShot) / TICK_HZ < SHOT_GAP) return
      s.lastShot = c.tick
      spawn(s, out, slot.item, c, front(BOLT_AHEAD))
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
      // 누르는 순간은 세기만 하고, 떼는 순간 던진다(throwBanana)
      s.charge.set(index, c.tick)
      return
    case 'blue':
    case 'blue3':
      out.boost = Math.max(out.boost, BLUE_SEC)
      out.kick = Math.max(out.kick, BOOST_KICK)
      break
    case 'shield':
      startShield(s.status)
      break
    case 'bomb':
      s.myBomb = spawn(s, out, 'bomb', c, front(2))
      break
    case 'rocket':
      // 앞 순위가 없으면(1등) 표적 없이 직진
      spawn(s, out, 'rocket', c, front(BOLT_AHEAD), c.ahead ?? null)
      break
    case 'drone':
      // 1등이 쓰면 사라지기만 한다
      if (c.leader != null) spawn(s, out, 'drone', c, front(0), c.leader)
      break
    case 'cat':
      startCat(s.status)
      out.kick = Math.max(out.kick, CAT_KICK)
      break
    case 'gull':
    case 'remote':
      spawn(s, out, slot.item, c, front(0))
      break
    default:
      return
  }
  spend()
}

/**
 * 바나나 칸 버튼을 뗐다: 짧게 눌렀으면 차 뒤에 놓고, BANANA_THROW_HOLD 넘게 눌렀으면 BANANA_THROW_DIST 앞 도로에 던진다.
 * 앞으로 던진 것은 BANANA_THROW_GRACE 동안 나에게 걸리지 않는다(달려가다 바로 밟지 않게)
 */
function throwBanana(s: ItemSession, c: ItemCtx, out: ItemOut, index: number, since: number): void {
  const slot = s.slots[index]
  if (!slot || (slot.item !== 'banana' && slot.item !== 'banana3')) return
  const fx = Math.sin(c.yaw)
  const fz = Math.cos(c.yaw)
  const far = (c.tick - since) / TICK_HZ >= BANANA_THROW_HOLD
  let id: number
  if (far) {
    const x = c.pos.x + fx * BANANA_THROW_DIST
    const z = c.pos.z + fz * BANANA_THROW_DIST
    const lift = c.pos.y - groundAt(s.course, c.pos.x, c.pos.z)
    id = spawn(s, out, 'banana', c, { x, y: groundAt(s.course, x, z) + lift - BANANA_DROP, z })
    s.grace.set(id, c.tick + BANANA_THROW_GRACE * TICK_HZ)
  } else {
    id = spawn(s, out, 'banana', c, { x: c.pos.x - fx * BANANA_BACK, y: c.pos.y - BANANA_DROP, z: c.pos.z - fz * BANANA_BACK })
    s.grace.set(id, c.tick + BANANA_SELF_GRACE * TICK_HZ)
  }
  if (--slot.uses <= 0) s.slots.splice(s.slots.indexOf(slot), 1)
}

/** 로켓 한 틱: 표적(나면 내 자리, 남이면 받은 유령 자리) 쪽으로 ROCKET_TURN까지 돌며 난다 */
function stepRocket(o: RocketObj, c: ItemCtx, seat: number): void {
  while (o.at < c.tick) {
    o.at++
    const tp = o.target === null ? null : o.target === seat ? c.pos : c.others.find((x) => x.seat === o.target)?.pos ?? null
    if (tp) {
      const want = Math.atan2(tp.x - o.pos.x, tp.z - o.pos.z)
      let d = want - o.yaw
      while (d > Math.PI) d -= 2 * Math.PI
      while (d < -Math.PI) d += 2 * Math.PI
      o.yaw += Math.max(-ROCKET_TURN * DT, Math.min(ROCKET_TURN * DT, d))
      o.pos.y += (tp.y - o.pos.y) * 0.1
    }
    o.pos.x += Math.sin(o.yaw) * ROCKET_SPEED * DT
    o.pos.z += Math.cos(o.yaw) * ROCKET_SPEED * DT
  }
}

function stepObjects(s: ItemSession, c: ItemCtx, out: ItemOut): void {
  const me = c.pos
  for (const o of [...s.objects.values()]) {
    switch (o.kind) {
      case 'banana':
        if (!c.racing) break
        if (o.owner === s.seat && c.tick < (s.grace.get(o.id) ?? o.tick + BANANA_SELF_GRACE * TICK_HZ)) break
        if (near(o.pos, me, BANANA_HIT_R)) hit(s, out, o.id, 'stun')
        break
      case 'ice':
      case 'bow': {
        const p = boltPos(o, c.tick)
        if (!p) { if (c.tick > o.tick) remove(s, o.id); break }
        if (c.racing && o.owner !== s.seat && near(p, me, BOLT_HIT_R)) hit(s, out, o.id, o.kind === 'ice' ? 'freeze' : 'stun')
        break
      }
      case 'bomb':
      case 'orb':
        // 시간이 되면(폭탄 심지, 구체 착지) 모든 화면이 같은 자리에서 터진다
        if (c.tick >= o.fuse) {
          const p = lobPos(o, o.fuse)
          remove(s, o.id)
          if (p) blast(s, out, p, radiusOf(o), me)
        }
        break
      case 'rocket': {
        stepRocket(o, c, s.seat)
        const fresh = (c.tick - o.tick) / TICK_HZ < OWNER_GRACE_SEC
        if (c.racing && !(o.owner === s.seat && fresh) && near(o.pos, me, ROCKET_HIT_R)) {
          // 내 차에 닿았다: 내 자리에서 터뜨리고 알린다
          remove(s, o.id)
          out.send.push({ kind: 'boom', id: o.id, pos: { ...me } })
          blast(s, out, { ...me }, ROCKET_R, me)
        } else if ((c.tick - o.tick) / TICK_HZ >= ROCKET_LIFE_SEC) {
          remove(s, o.id)
          blast(s, out, { ...o.pos }, ROCKET_R, me)
        }
        break
      }
      case 'drone': {
        const p = dronePos(s.course, o, c.tick)
        if (!p) { remove(s, o.id); break }
        if (!c.racing || o.owner === s.seat) break
        if (o.target === s.seat) {
          // 드론이 내 자리를 지났다: 피할 수 없다(실드만 막는다)
          if (c.arc !== undefined && droneArc(o, c.tick) >= c.arc) { remove(s, o.id); hit(s, out, o.id, 'stun') }
        } else if (!s.struck.has(o.id) && near2(p, me, DRONE_PATH_R)) {
          s.struck.add(o.id)
          hit(s, out, 0, 'stun')
        }
        break
      }
    }
  }
}

export function stepItems(s: ItemSession, c: ItemCtx): ItemOut {
  const out: ItemOut = { send: [], lock: null, topMul: 1, boost: 0, cat: false, invert: false, kick: 0, warn: null }
  const edge = c.press && !s.prevPress
  const press2 = c.press2 ?? false
  const edge2 = press2 && !s.prevPress2
  s.prevPress = c.press
  s.prevPress2 = press2
  s.tick = c.tick
  tickStatus(s.status, DT)
  if (c.respawned) loseGears(s.status)

  // 받은 폭발
  for (const b of s.booms.splice(0)) if (c.racing && near(b.pos, c.pos, b.r)) hit(s, out, 0, 'stun')

  if (c.racing) {
    // 룰렛이 멈추면 칸에 넣는다
    if (s.roulette && c.tick >= s.roulette.until) {
      const item = s.roulette.item
      s.slots.push({ item, uses: ITEM_USES[item] ?? 1, gauge: YELLOW_GAUGE })
      s.roulette = null
    }
    // 상자 줍기: 칸이 다 찼거나(룰렛 중인 칸 포함) 하면 상자만 사라지고 아무것도 얻지 않는다(뽑기 난수도 쓰지 않는다)
    s.rows.forEach((row, r) => row.boxes.forEach((b, k) => {
      const key = r * 4 + k
      if ((s.picked.get(key) ?? -Infinity) > c.tick || !near(b, c.pos, BOX_PICK_R)) return
      s.picked.set(key, c.tick + BOX_RESPAWN_SEC * TICK_HZ)
      // 다른 사람 화면에서도 숨긴다
      out.send.push({ kind: 'pick', key, tick: c.tick })
      if (s.roulette || s.slots.length >= SLOT_MAX) return
      s.roulette = { item: rollItem(s.seed, s.seat, s.opened, c.rank, c.field), until: c.tick + ROULETTE_SEC * TICK_HZ }
      s.opened++
    }))
    // 바나나: 누르고 있던 칸 버튼을 떼면 던진다(잠겨 있으면 그냥 버튼만 놓은 것으로)
    for (const [k, since] of [...s.charge]) {
      if ((k === 0 ? c.press : press2)) continue
      s.charge.delete(k)
      if (!lockOf(s.status)) throwBanana(s, c, out, k, since)
    }
    // 잠겨 있어도 실드는 쓸 수 있다(켜면 풀린다, 2026-12-03). 그 틱에는 다른 칸을 쓰지 않는다
    const wasLocked = lockOf(s.status) !== null
    if (wasLocked) {
      if (edge2 && s.slots[1]?.item === 'shield') useSlot(s, c, out, 1, edge2, press2)
      else if (edge && s.slots[0]?.item === 'shield') useSlot(s, c, out, 0, edge, c.press)
    }
    if (!wasLocked) {
      // 던져 둔 폭탄이 있으면 누름은 터뜨리기
      const bomb = s.myBomb !== null ? s.objects.get(s.myBomb) : undefined
      if ((edge || edge2) && bomb && bomb.kind === 'bomb') {
        const p = lobPos(bomb, c.tick) ?? bomb.pos
        remove(s, bomb.id)
        out.send.push({ kind: 'boom', id: bomb.id, pos: p })
        blast(s, out, p, BOMB_R, c.pos)
      } else {
        // 두 칸을 따로 쓴다: 1번(Z·Shift)이 앞 칸, 2번(X)이 뒤 칸. 같은 틱이면 뒤 칸부터 써서 칸 번호가 밀리지 않게
        if (s.slots[1]) useSlot(s, c, out, 1, edge2, press2)
        useSlot(s, c, out, 0, edge, c.press)
      }
    }
  }
  stepObjects(s, c, out)

  // 실드·고양이 중인 차에 닿으면 기절(나도 실드·고양이·면역이면 아니다)
  if (c.racing && s.status.shield <= 0 && s.status.cat <= 0 && s.status.immune <= 0 && !lockOf(s.status)) {
    if (c.others.some((o) => (o.shield && near(o.pos, c.pos, SHIELD_TOUCH_R)) || (o.cat && near(o.pos, c.pos, CAT_TOUCH_R)))) hit(s, out, 0, 'stun')
  }
  s.blasts = s.blasts.filter((b) => c.tick - b.tick < BLAST_TICKS)

  out.lock = lockOf(s.status)
  out.topMul = topMulOf(s.status)
  out.cat = s.status.cat > 0
  out.invert = s.status.invert > 0
  out.warn = c.racing ? threat(s, c) : null
  return out
}

/** 나를 향해 오는 것 가운데 가장 가까운 것: 나를 노리거나 나 쪽으로 오는 로켓, 나를 노리는 드론 */
function threat(s: ItemSession, c: ItemCtx): ItemOut['warn'] {
  let best: ItemOut['warn'] = null
  const consider = (kind: NonNullable<ItemOut['warn']>['kind'], dist: number) => { if (!best || dist < best.dist) best = { kind, dist } }
  const toward = (p: Vec3, yaw: number) => {
    const dx = c.pos.x - p.x
    const dz = c.pos.z - p.z
    const d = Math.hypot(dx, dz)
    return { d, cos: d > 0 ? (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d : 1 }
  }
  for (const o of s.objects.values()) {
    if (o.owner === s.seat) continue
    if (o.kind === 'rocket') {
      const t = toward(o.pos, o.yaw)
      if (t.d < WARN_R && (o.target === s.seat || t.cos > 0.8)) consider('rocket', t.d)
    } else if (o.kind === 'drone') {
      if (o.target === s.seat && c.arc !== undefined && dronePos(s.course, o, c.tick)) {
        const gap = c.arc - droneArc(o, c.tick)
        if (gap >= 0 && gap < DRONE_WARN) consider('drone', gap)
      }
    }
    // 논타깃(석궁·아이스 건·구체·폭탄)은 경고하지 않는다(2026-12-03)
  }
  return best
}

/** 그리기: 지금 보이는 상자(줄·칸·자리) */
export function visibleBoxes(s: ItemSession, tick: number): Vec3[] {
  const out: Vec3[] = []
  s.rows.forEach((row, r) => row.boxes.forEach((b, k) => { if ((s.picked.get(r * 4 + k) ?? -Infinity) <= tick) out.push(b) }))
  return out
}

export type ObjectKind = 'banana' | 'ice' | 'bow' | 'bomb' | 'orb' | 'rocket' | 'drone'
export type ObjectView = { id: number; kind: ObjectKind; pos: Vec3; yaw: number }

/** 그리기: 물체 자리(날아가는 것은 지금 틱 자리) */
export function objectViews(s: ItemSession, tick: number): ObjectView[] {
  const out: ObjectView[] = []
  for (const o of s.objects.values()) {
    let p: Vec3 | null = null
    let yaw = 0
    switch (o.kind) {
      case 'banana': p = o.pos; break
      case 'ice': case 'bow': p = boltPos(o, tick); yaw = o.yaw; break
      case 'bomb': case 'orb': p = lobPos(o, tick); yaw = o.yaw; break
      case 'rocket': p = o.pos; yaw = o.yaw; break
      case 'drone': p = dronePos(s.course, o, tick); break
    }
    if (p) out.push({ id: o.id, kind: o.kind, pos: p, yaw })
  }
  return out
}

/** 그리기: 지금 보이는 폭발 */
export function blastViews(s: ItemSession): { pos: Vec3; r: number; age: number }[] {
  return s.blasts.map((b) => ({ pos: b.pos, r: b.r, age: (s.tick - b.tick) / BLAST_TICKS }))
}
