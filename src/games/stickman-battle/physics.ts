// 스틱맨 배틀 물리 (설계 §5). 순수 함수, 외부 의존 없음(Deno 번들).
// 결정성: 사칙연산·Math.sqrt·Math.round·Math.abs·Math.min·Math.max만 쓴다(sin·cos·atan2·pow 금지).
// 처리 순서는 좌석 0 → 1, 팀 안 번호 순으로 고정한다. 서버(apply)와 화면(애니메이션)이 같은 코드를 돈다.
import type { MapDef, Rect } from './maps.ts'

export const DT = 1 / 60
export const GRAVITY = 900
export const VMAX = 900
export const WALK_SPEED = 120
export const JUMP_SPEED = 360
/** 점프 키를 일찍 떼면 올라가는 동안 중력에 곱하는 값. 짧게 누르면 약 24u, 끝까지 누르면 72u */
export const JUMP_RELEASE_G = 3
/** 한 턴 걷기 수평 이동 예산(u). 원작의 "이동 거리" 막대 */
export const WALK_BUDGET = 220
/** 한 턴 걷기 입력 걸음 수 상한(10초) */
export const WALK_STEPS_MAX = 600
/** 입력이 끝난 뒤 땅에 설 때까지 기다리는 걸음 수 상한 */
const WALK_SETTLE_MAX = 300
/** 공격 뒤 모두 멈출 때까지 걸음 수 상한(30초) */
const SETTLE_MAX = 1800

export const UNIT_HW = 7
export const UNIT_H = 44
export const HAND_Y = 30
const GREN_HW = 4
const GREN_H = 8

export const GRENADE_FUSE = 180
export const GRENADE_RADIUS = 80
const GRENADE_DMG_MAX = 50
const GRENADE_DMG_MIN = 10
export const RIFLE_DMG = 35
/** 총알이 머리(발에서 HEAD_Y 위보다 높은 곳)에 맞으면 한 방 */
export const RIFLE_HEAD_DMG = 100
export const HEAD_Y = 32
export const KICK_DMG = 15
export const KICK_REACH = 28
/** 발차기 밀기: 세기(1~100)에 비례 */
export const KICK_PUSH_X = 5.5
export const KICK_PUSH_Y = 4
/** 옛 행동(v2, 발차기 세기 없음)을 다시 볼 때 쓰는 세기 */
export const KICK_POWER_LEGACY = 80
const FALL_SAFE = 600

export const KEY_L = 1
export const KEY_R = 2
export const KEY_J = 4

export type Unit = {
  x: number
  /** 발 높이 */
  y: number
  hp: number
  /** 바라보는 쪽 1 | -1 */
  f: 1 | -1
}

export type Weapon = 'grenade' | 'rifle' | 'kick' | 'stay'

export type TurnAction = {
  /** [누른 키 비트(KEY_L|KEY_R|KEY_J), 걸음 수] 묶음. 쉬는 중(땅에 멈춤 + 키 없음) 걸음은 적지 않는다 */
  walk: [number, number][]
  weapon: Weapon
  /** 조준 정수 벡터(화면 좌표, y 아래로). 수류탄·총·발차기에 필요, 발차기는 dx 부호만 본다 */
  aim?: [number, number]
  /** 수류탄·발차기 힘 1~100 */
  power?: number
  /** 내 막대 인간 이름(팀 인원만큼). 보내면 그 뒤로 이 이름으로 보인다 */
  names?: string[]
}

export type SimEvent =
  | { t: 'boom'; x: number; y: number }
  | { t: 'shot'; x0: number; y0: number; x1: number; y1: number; head: boolean }
  | { t: 'kick'; seat: number; i: number }
  | { t: 'hit'; seat: number; i: number; dmg: number }
  | { t: 'splash'; x: number; y: number }

type Body = { u: Unit; vx: number; vy: number; moving: boolean; dead: boolean; seat: number; i: number }
type Grenade = { x: number; y: number; vx: number; vy: number; fuse: number }

const clampV = (v: number) => (v > VMAX ? VMAX : v < -VMAX ? -VMAX : v)

function overlaps(r: Rect, x0: number, y0: number, x1: number, y1: number): boolean {
  return x0 < r.x + r.w && x1 > r.x && y0 < r.y + r.h && y1 > r.y
}

/** 막대 인간 상자가 지형과 겹치는가 */
export function unitBlocked(map: MapDef, x: number, y: number): boolean {
  for (const r of map.rects) if (overlaps(r, x - UNIT_HW, y - UNIT_H, x + UNIT_HW, y)) return true
  return false
}

export function grounded(map: MapDef, x: number, y: number): boolean {
  return unitBlocked(map, x, y + 0.5)
}

type Box = { x: number; y: number; hw: number; h: number }

/** x로 dx만큼 옮기고 지형에 막히면 면에 붙인다. 막혔으면 true */
function moveX(map: MapDef, b: Box, dx: number): boolean {
  b.x += dx
  let hit = false
  for (const r of map.rects) {
    if (!overlaps(r, b.x - b.hw, b.y - b.h, b.x + b.hw, b.y)) continue
    hit = true
    if (dx > 0) b.x = r.x - b.hw
    else b.x = r.x + r.w + b.hw
  }
  return hit
}

/** y로 dy만큼 옮긴다. 1: 바닥에 닿음, -1: 천장에 닿음, 0: 없음 */
function moveY(map: MapDef, b: Box, dy: number): number {
  b.y += dy
  let hit = 0
  for (const r of map.rects) {
    if (!overlaps(r, b.x - b.hw, b.y - b.h, b.x + b.hw, b.y)) continue
    if (dy > 0) {
      b.y = r.y
      hit = 1
    } else {
      b.y = r.y + r.h + b.h
      hit = -1
    }
  }
  return hit
}

export const round2 = (v: number) => Math.round(v * 100) / 100

export function cloneUnits(units: Unit[][]): Unit[][] {
  return units.map((team) => team.map((u) => ({ ...u })))
}

/**
 * 한 턴의 시뮬레이션. 서버는 replay()로 끝까지 돌리고, 화면은 걸음마다 불러 그린다.
 * 단계: walk(걷기 입력 재생) → fire(무기 한 번) → settle(밀린 막대 인간·수류탄이 멈출 때까지) → done.
 */
export class TurnSim {
  readonly map: MapDef
  readonly seat: number
  readonly idx: number
  readonly units: Unit[][]
  readonly bodies: Body[]
  grenade: Grenade | null = null
  phase: 'walk' | 'settle' | 'done' = 'walk'
  /** 남은 걷기 예산 = WALK_BUDGET - |지금 x - 출발 x|. 되돌아오면 다시 찬다 */
  budget = WALK_BUDGET
  /** 걷는 사람의 출발 x */
  readonly startX: number
  /** 기록한 걷기 걸음 수(쉬는 걸음 제외) */
  walkSteps = 0
  steps = 0
  /** 걸음마다 새로 생긴 사건(화면 효과용). 읽은 쪽이 비운다 */
  events: SimEvent[] = []
  private settleWait = 0
  /** 이번 점프에서 점프 키를 아직 누르고 있는가(떼면 낮은 점프) */
  private jumpHeld = false

  constructor(map: MapDef, units: Unit[][], seat: number, idx: number) {
    this.map = map
    this.seat = seat
    this.idx = idx
    this.units = cloneUnits(units)
    this.startX = this.units[seat][idx].x
    this.bodies = []
    for (let s = 0; s < this.units.length; s++) {
      for (let i = 0; i < this.units[s].length; i++) {
        const u = this.units[s][i]
        this.bodies.push({ u, vx: 0, vy: 0, moving: false, dead: u.hp <= 0, seat: s, i })
      }
    }
  }

  get actor(): Body {
    return this.bodies.find((b) => b.seat === this.seat && b.i === this.idx) as Body
  }

  /** 걷는 사람이 땅에 멈춰 있고 키도 없어서 이 걸음이 아무것도 바꾸지 않는가 */
  idle(bits: number): boolean {
    const a = this.actor
    if (a.dead) return true
    if (bits & KEY_J) return false
    if (this.canMove(bits)) return false
    return a.vx === 0 && a.vy === 0 && grounded(this.map, a.u.x, a.u.y)
  }

  /** 이 키로 좌우로 움직일 수 있는가(예산이 남았거나 출발 x 쪽으로 돌아가는 길) */
  private canMove(bits: number): boolean {
    const dir = (bits & KEY_R ? 1 : 0) - (bits & KEY_L ? 1 : 0)
    if (dir === 0) return false
    if (this.budget > 0) return true
    const off = this.actor.u.x - this.startX
    return off * dir < 0
  }

  /** 걷기 단계 한 걸음. 쉬는 걸음이면 아무것도 하지 않고 false */
  stepWalk(bits: number): boolean {
    if (this.phase !== 'walk') return false
    if (this.idle(bits)) return false
    const a = this.actor
    const map = this.map
    const onGround = a.vy >= 0 && grounded(map, a.u.x, a.u.y)
    if (onGround) {
      const dir = (bits & KEY_R ? 1 : 0) - (bits & KEY_L ? 1 : 0)
      a.vx = this.canMove(bits) ? dir * WALK_SPEED : 0
      if (dir !== 0) a.u.f = dir > 0 ? 1 : -1
      if (bits & KEY_J) {
        a.vy = -JUMP_SPEED
        this.jumpHeld = true
      }
    } else if (this.canMove(bits)) {
      // 공중에서도 누른 쪽으로 움직인다(벽에 막혔다가 넘어설 수 있게)
      const dir = bits & KEY_R ? 1 : -1
      a.vx = dir * WALK_SPEED
      a.u.f = dir
    }
    if (!(bits & KEY_J)) this.jumpHeld = false
    // 점프 키를 일찍 떼면 올라가는 동안 더 세게 떨어뜨려 낮게 뛴다
    const g = a.vy < 0 && !this.jumpHeld ? GRAVITY * JUMP_RELEASE_G : GRAVITY
    a.vy = clampV(a.vy + g * DT)
    let dx = a.vx * DT
    // 땅에서는 출발 x에서 WALK_BUDGET보다 멀어지지 않게 자른다.
    // 공중에서는 자르지 않고 그때 속도로 날아가다가 땅에 닿으면 멈춘다
    if (onGround) {
      const lo = this.startX - WALK_BUDGET
      const hi = this.startX + WALK_BUDGET
      // 바깥쪽으로 가는 걸음만 자른다(한도 밖에 착지했어도 출발 쪽으로는 걸어 돌아온다)
      if (dx > 0 && a.u.x + dx > hi) dx = Math.max(0, hi - a.u.x)
      if (dx < 0 && a.u.x + dx < lo) dx = Math.min(0, lo - a.u.x)
      if (dx === 0) a.vx = 0
    }
    const box: Box = { x: a.u.x, y: a.u.y, hw: UNIT_HW, h: UNIT_H }
    if (moveX(map, box, dx)) a.vx = 0
    this.budget = Math.max(0, WALK_BUDGET - Math.abs(box.x - this.startX))
    const vyBefore = a.vy
    const hy = moveY(map, box, a.vy * DT)
    a.u.x = box.x
    a.u.y = box.y
    if (hy === 1) {
      a.vy = 0
      this.fallDamage(a, vyBefore)
      // 예산을 다 쓰고 착지하면 멈춘다
      if (!onGround && this.budget <= 0) a.vx = 0
    } else if (hy === -1) a.vy = 0
    if (onGround && hy === 1 && !(bits & (KEY_L | KEY_R))) a.vx = 0
    this.water(a)
    this.walkSteps++
    this.steps++
    return true
  }

  /** 입력이 끝났으면 걷는 사람이 땅에 설 때까지 돌린다(서버·화면 같은 규칙) */
  finishWalk(): void {
    if (this.phase !== 'walk') return
    let n = 0
    const a = this.actor
    while (!a.dead && n < WALK_SETTLE_MAX && !this.idle(0)) {
      // 키 없는 걸음: 공중이면 떨어지고, 땅에서는 멈춘다
      const before = this.walkSteps
      this.stepWalk(0)
      this.walkSteps = before
      n++
    }
    a.vx = 0
    a.vy = 0
  }

  /** 무기 한 번. 걷다 죽었으면 쓰지 않는다 */
  fire(action: TurnAction): void {
    if (this.phase !== 'walk') return
    this.finishWalk()
    this.phase = 'settle'
    const a = this.actor
    if (a.dead || action.weapon === 'stay') return
    const aim = action.aim as [number, number]
    const len = Math.sqrt(aim[0] * aim[0] + aim[1] * aim[1])
    const nx = aim[0] / len
    const ny = aim[1] / len
    if (aim[0] !== 0) a.u.f = aim[0] > 0 ? 1 : -1
    if (action.weapon === 'grenade') {
      const speed = 100 + 6.8 * (action.power as number)
      let gx = a.u.x + a.u.f * 6
      const gy = a.u.y - HAND_Y + GREN_H / 2
      for (const r of this.map.rects) if (overlaps(r, gx - GREN_HW, gy - GREN_H, gx + GREN_HW, gy)) gx = a.u.x
      this.grenade = { x: gx, y: gy, vx: clampV(nx * speed), vy: clampV(ny * speed), fuse: GRENADE_FUSE }
    } else if (action.weapon === 'rifle') {
      this.rifle(a, nx, ny)
    } else if (action.weapon === 'kick') {
      this.kick(a, aim[0] > 0 ? 1 : -1, action.power ?? KICK_POWER_LEGACY)
    }
  }

  private rifle(a: Body, nx: number, ny: number): void {
    const x0 = a.u.x
    const y0 = a.u.y - HAND_Y
    const RANGE = 2400
    let best = RANGE
    let target: Body | null = null
    for (const r of this.map.rects) {
      const t = rayBox(x0, y0, nx, ny, r.x, r.y, r.x + r.w, r.y + r.h)
      if (t !== null && t < best) best = t
    }
    for (const b of this.bodies) {
      if (b === a || b.dead) continue
      const t = rayBox(x0, y0, nx, ny, b.u.x - UNIT_HW, b.u.y - UNIT_H, b.u.x + UNIT_HW, b.u.y)
      if (t !== null && t < best) {
        best = t
        target = b
      }
    }
    const y1 = y0 + ny * best
    // 총은 밀지 않는다. 맞은 높이가 머리면 헤드샷
    const head = target !== null && y1 <= target.u.y - HEAD_Y
    this.events.push({ t: 'shot', x0, y0, x1: x0 + nx * best, y1, head })
    if (target) this.damage(target, head ? RIFLE_HEAD_DMG : RIFLE_DMG)
  }

  private kick(a: Body, dir: 1 | -1, power: number): void {
    a.u.f = dir
    let best = Infinity
    let target: Body | null = null
    for (const b of this.bodies) {
      if (b === a || b.dead) continue
      const dx = (b.u.x - a.u.x) * dir
      const dy = Math.abs(b.u.y - a.u.y)
      if (dx < 0 || dx > KICK_REACH + UNIT_HW || dy > 30) continue
      if (dx < best) {
        best = dx
        target = b
      }
    }
    this.events.push({ t: 'kick', seat: a.seat, i: a.i })
    if (target) {
      this.damage(target, KICK_DMG)
      this.push(target, dir * KICK_PUSH_X * power, -KICK_PUSH_Y * power)
    }
  }

  private push(b: Body, vx: number, vy: number): void {
    if (b.dead) return
    b.vx = clampV(b.vx + vx)
    b.vy = clampV(b.vy + vy)
    b.moving = true
  }

  private damage(b: Body, dmg: number): void {
    if (b.dead || dmg <= 0) return
    b.u.hp = Math.max(0, b.u.hp - dmg)
    this.events.push({ t: 'hit', seat: b.seat, i: b.i, dmg })
    if (b.u.hp === 0) {
      b.dead = true
      b.moving = false
    }
  }

  private fallDamage(b: Body, vy: number): void {
    if (vy <= FALL_SAFE) return
    const dmg = Math.min(30, Math.round((vy - FALL_SAFE) * 0.06))
    this.damage(b, dmg)
  }

  private water(b: Body): void {
    if (b.dead) return
    if (b.u.y >= this.map.water + 10) {
      this.events.push({ t: 'splash', x: b.u.x, y: this.map.water })
      b.u.hp = 0
      b.dead = true
      b.moving = false
      this.events.push({ t: 'hit', seat: b.seat, i: b.i, dmg: 0 })
    }
  }

  private explode(x: number, y: number): void {
    this.events.push({ t: 'boom', x, y })
    for (const b of this.bodies) {
      if (b.dead) continue
      const cx = b.u.x
      const cy = b.u.y - UNIT_H / 2
      const dx = cx - x
      const dy = cy - y
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d >= GRENADE_RADIUS) continue
      const k = d / GRENADE_RADIUS
      const dmg = Math.round(GRENADE_DMG_MAX - (GRENADE_DMG_MAX - GRENADE_DMG_MIN) * k)
      let ux = 0
      let uy = -1
      if (d >= 1) {
        ux = dx / d
        uy = dy / d
      }
      const imp = 80 + 240 * (1 - k)
      this.damage(b, dmg)
      this.push(b, ux * imp, uy * imp - 90)
    }
  }

  /** 공격 뒤 한 걸음. 모두 멈추면 done */
  stepSettle(): void {
    if (this.phase !== 'settle') return
    const map = this.map
    for (const b of this.bodies) {
      if (!b.moving || b.dead) continue
      b.vy = clampV(b.vy + GRAVITY * DT)
      const box: Box = { x: b.u.x, y: b.u.y, hw: UNIT_HW, h: UNIT_H }
      if (moveX(map, box, b.vx * DT)) b.vx = -b.vx * 0.3
      const vyBefore = b.vy
      const hy = moveY(map, box, b.vy * DT)
      b.u.x = box.x
      b.u.y = box.y
      if (b.vx !== 0) b.u.f = b.vx > 0 ? 1 : -1
      if (hy === 1) {
        this.fallDamage(b, vyBefore)
        b.vy = vyBefore > 120 ? -vyBefore * 0.3 : 0
        b.vx *= 0.8
      } else if (hy === -1) b.vy = 0
      this.water(b)
      if (!b.dead && b.vy === 0 && Math.abs(b.vx) < 6 && grounded(map, b.u.x, b.u.y)) {
        b.vx = 0
        b.moving = false
      }
    }
    const g = this.grenade
    if (g) {
      g.vy = clampV(g.vy + GRAVITY * DT)
      const box: Box = { x: g.x, y: g.y, hw: GREN_HW, h: GREN_H }
      if (moveX(map, box, g.vx * DT)) g.vx = -g.vx * 0.5
      const hy = moveY(map, box, g.vy * DT)
      if (hy === 1) {
        g.vy = g.vy > 40 ? -g.vy * 0.35 : 0
        g.vx *= 0.6
      } else if (hy === -1) g.vy = 0
      g.x = box.x
      g.y = box.y
      g.fuse--
      if (g.y >= map.water + 6 || g.x < -200 || g.x > 1800) {
        this.events.push({ t: 'splash', x: g.x, y: map.water })
        this.grenade = null
      } else if (g.fuse <= 0) {
        this.grenade = null
        this.explode(g.x, g.y - GREN_H / 2)
      }
    }
    this.steps++
    const anyMoving = this.bodies.some((b) => b.moving && !b.dead)
    this.settleWait++
    if ((!anyMoving && this.grenade === null) || this.settleWait >= SETTLE_MAX) this.finish()
  }

  private finish(): void {
    for (const b of this.bodies) {
      b.vx = 0
      b.vy = 0
      b.moving = false
      b.u.x = round2(b.u.x)
      b.u.y = round2(b.u.y)
    }
    this.grenade = null
    this.phase = 'done'
  }
}

/** 광선(x0,y0)+(nx,ny)t, t>0가 상자에 처음 닿는 t. 없으면 null (슬랩 방식) */
export function rayBox(x0: number, y0: number, nx: number, ny: number, bx0: number, by0: number, bx1: number, by1: number): number | null {
  let tmin = 0
  let tmax = Infinity
  if (nx === 0) {
    if (x0 <= bx0 || x0 >= bx1) return null
  } else {
    let t1 = (bx0 - x0) / nx
    let t2 = (bx1 - x0) / nx
    if (t1 > t2) [t1, t2] = [t2, t1]
    tmin = Math.max(tmin, t1)
    tmax = Math.min(tmax, t2)
  }
  if (ny === 0) {
    if (y0 <= by0 || y0 >= by1) return null
  } else {
    let t1 = (by0 - y0) / ny
    let t2 = (by1 - y0) / ny
    if (t1 > t2) [t1, t2] = [t2, t1]
    tmin = Math.max(tmin, t1)
    tmax = Math.min(tmax, t2)
  }
  if (tmax < tmin || tmax <= 0) return null
  return tmin
}

/** 서버용: 행동 하나를 처음부터 끝까지 돌린다 */
export function replay(map: MapDef, units: Unit[][], seat: number, idx: number, action: TurnAction): TurnSim {
  const sim = new TurnSim(map, units, seat, idx)
  for (const [bits, n] of action.walk) {
    for (let k = 0; k < n; k++) sim.stepWalk(bits)
  }
  sim.fire(action)
  while (sim.phase === 'settle') sim.stepSettle()
  return sim
}
