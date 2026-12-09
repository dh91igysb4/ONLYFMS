// 펨트랩 달리기 물리(설계 §5.4). 순수 함수, 외부 의존 없음(Deno 번들).
// 결정성: 좌표·속도는 정수(1u = 256 sub)이고 정수 사칙연산과 Math.trunc·min·max·abs만 쓴다(부동소수 반올림 차이가 없다).
// 고정 걸음 1/60초. 움직이는 사물(톱·대포 탄)은 출발 뒤 걸음 수 t의 함수로만 움직인다. 좌석끼리 몸 충돌이 없어 좌석마다 독립으로 재생한다.
import { COLS, ROWS, T_ROCK, T_WATER, type MapDef } from './maps.ts'
import { ITEMS, placedCells, type Placed } from './items.ts'

export const SUB = 256
/** 칸 크기(sub) */
export const C = 24 * SUB
export const HW = 7 * SUB
export const H = 20 * SUB
/** 웅크린 키: 가로로 날아오는 대포 탄(칸 윗부분)을 피한다 */
export const HC = 14 * SUB
export const HZ = 60
/** 달리기 최대 걸음(40초) */
export const RUN_TICKS = 40 * HZ

// 손맛 수치(sub/걸음, sub/걸음²). u/s → sub/걸음은 × 256 / 60
export const WALK_MAX = 640 // 150u/s
const ACC_GROUND = 110
const DEC_GROUND = 120
const ACC_AIR = 60
const DEC_AIR = 20
const ACC_ICE = 12
const DEC_ICE = 3
export const GRAV = 128 // 1800u/s²
const GRAV_RELEASE = 384 // 올라가는 중 점프를 떼면
export const JUMP_V = 2290 // 높이 약 80u
const GLUE_JUMP_V = 1620 // 높이 약 40u
const FALL_MAX = 2560 // 600u/s
const SLIDE_MAX = 384 // 90u/s
const WALLJUMP_VX = 760
/** 벽 점프 세로 속도: v1의 2150에서 높이 80%(속도 × √0.8) */
export const WALLJUMP_VY = 1923
/** 웅크려 걷는 최고 속도(서서 걷기의 40%) */
const CROUCH_MAX = 256
const WALL_LOCK = 10
export const SPRING_V = 3300
const SPRING_SIDE_VY = 1500
const BELT_PUSH = 340
const COYOTE = 6
const BUFFER = 6
/** 무너지는 발판: 밟고 사라질 때까지 */
export const CRUMBLE_DELAY = 30
/** 톱: 레일 4칸을 2.5초에 왕복 */
export const SAW_PERIOD = 150
const SAW_R = 10 * SUB
/** 대포: 출발 1초 뒤 첫 발, 2초 간격 */
export const CANNON_FIRST = 60
export const CANNON_EVERY = 120
export const BULLET_V = 768 // 180u/s
const BULLET_R = 5 * SUB
/** 가로로 쏘는 대포 탄은 칸 윗부분(칸 위에서 3u, 머리 높이)으로 날아간다: 선 키(20u)에는 맞고 웅크린 키(14u)는 피한다 */
const BULLET_HIGH = 3 * SUB
const SPIKE_INSET = 4 * SUB

export const KEY_L = 1
export const KEY_R = 2
export const KEY_J = 4
export const KEY_D = 8

// 칸 종류(세계 격자)
const K_EMPTY = 0
const K_ROCK = 1
const K_WATER = 2
const K_SOLID = 10
const K_ONEWAY = 11
const K_ICE = 12
const K_BELT_R = 13
const K_BELT_L = 14
const K_GLUE = 15
const K_CRUMBLE = 16
const K_SPRING = 20 // + 방향(0 위·1 오른쪽·2 아래·3 왼쪽)

export type Saw = { x0: number; y0: number; dx: number; dy: number; by: number }
export type Cannon = { mx: number; my: number; dx: number; dy: number; max: number; by: number }
export type World = {
  map: MapDef
  kind: Uint8Array
  /** 칸의 놓인 사물 id(무너지는 발판 추적), 없으면 -1 */
  owner: Int32Array
  spikes: { x: number; y: number; by: number }[]
  saws: Saw[]
  cannons: Cannon[]
}

/** 대포 방향: 돌림 0 오른쪽 · 1 아래 · 2 왼쪽 · 3 위 */
export function cannonDir(rot: number): [number, number] {
  return ([[1, 0], [0, 1], [-1, 0], [0, -1]] as [number, number][])[((rot % 4) + 4) % 4]
}

export function buildWorld(map: MapDef, placed: readonly Placed[]): World {
  const kind = new Uint8Array(COLS * ROWS)
  const owner = new Int32Array(COLS * ROWS).fill(-1)
  for (let i = 0; i < kind.length; i++) kind[i] = map.tiles[i] === T_ROCK ? K_ROCK : map.tiles[i] === T_WATER ? K_WATER : K_EMPTY
  const spikes: World['spikes'] = []
  const saws: Saw[] = []
  const cannons: World['cannons'] = []
  for (const p of placed) {
    const cells = placedCells(p)
    let k = K_SOLID
    switch (p.item) {
      case 'plank': k = p.rot === 0 ? K_ONEWAY : K_SOLID; break
      case 'ice': k = K_ICE; break
      case 'belt': k = p.rot === 0 ? K_BELT_R : K_BELT_L; break
      case 'glue': k = K_GLUE; break
      case 'crumble': k = K_CRUMBLE; break
      case 'spring': k = K_SPRING + (p.rot % 4); break
      case 'spikes': spikes.push({ x: p.x, y: p.y, by: p.by }); continue
      case 'sawrail': {
        const vert = p.rot === 1
        saws.push({ x0: p.x * C + C / 2, y0: p.y * C + C / 2, dx: vert ? 0 : 3 * C, dy: vert ? 3 * C : 0, by: p.by })
        continue
      }
      case 'bomb': continue
      default: k = K_SOLID
    }
    for (const [x, y] of cells) {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue
      kind[y * COLS + x] = k
      owner[y * COLS + x] = p.id
    }
  }
  // 대포 탄 사거리: 포구에서 단단한 칸(무너지는 발판은 있는 것으로 친다)이나 맵 밖까지
  for (const p of placed) {
    if (p.item !== 'cannon') continue
    const [dx, dy] = cannonDir(p.rot)
    let n = 0
    let cx = p.x + dx
    let cy = p.y + dy
    while (cx >= -1 && cx <= COLS && cy >= -1 && cy <= ROWS) {
      const inside = cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS
      if (inside) {
        const k = kind[cy * COLS + cx]
        if (k === K_ROCK || k >= K_SOLID) break
      }
      n++
      cx += dx
      cy += dy
    }
    const my = dy === 0 ? p.y * C + BULLET_HIGH : p.y * C + C / 2 + (dy * C) / 2
    cannons.push({ mx: p.x * C + C / 2 + (dx * C) / 2, my, dx, dy, max: n * C, by: p.by })
  }
  return { map, kind, owner, spikes, saws, cannons }
}

export type EndKind = 'goal' | 'dead' | 'time'
export type Body = {
  x: number
  y: number
  vx: number
  vy: number
  ground: boolean
  coyote: number
  buf: number
  prevJ: boolean
  /** 닿은 벽 쪽(-1 왼쪽, 1 오른쪽, 0 없음)과 미끄러지는 중인지 */
  touch: number
  slide: boolean
  lock: number
  /** 스프링에 튕겨 올라가는 중(점프를 떼도 덜 올라가지 않는다) */
  boost: boolean
  /** 웅크림(땅에서 아래 키): 키가 HC로 줄고 느리게 걷는다 */
  crouch: boolean
  /** 발밑 칸 종류 */
  surf: number
  t: number
  /** 무너지는 발판 id → 밟은 걸음 */
  crumble: Record<number, number>
  end: { kind: EndKind; t: number; by: number | null } | null
  /** 그리기용: 바라보는 쪽 */
  face: 1 | -1
}

export function spawn(map: MapDef): Body {
  return {
    x: map.start.x * C + C / 2, y: (map.start.y + 1) * C, vx: 0, vy: 0, ground: true, coyote: 0, buf: 0, prevJ: false,
    touch: 0, slide: false, lock: 0, boost: false, crouch: false, surf: K_ROCK, t: 0, crumble: {}, end: null, face: 1,
  }
}

const tdiv = (a: number, b: number) => Math.trunc(a / b)
const floorDiv = (a: number, b: number) => Math.floor(a / b)

/** 그 칸이 지금(걸음 t) 단단한가. 맵 좌우 밖은 벽, 위·아래 밖은 빈칸 */
function kindAt(w: World, b: Body, cx: number, cy: number): number {
  if (cx < 0 || cx >= COLS) return K_ROCK
  if (cy < 0 || cy >= ROWS) return K_EMPTY
  const i = cy * COLS + cx
  const k = w.kind[i]
  if (k === K_CRUMBLE) {
    const at = b.crumble[w.owner[i]]
    if (at !== undefined && b.t >= at + CRUMBLE_DELAY) return K_EMPTY
  }
  return k
}
const isSolid = (k: number) => k === K_ROCK || (k >= K_SOLID && k !== K_ONEWAY)
/** 지금 키(웅크리면 HC) */
export const heightOf = (b: Body) => (b.crouch ? HC : H)

/** 웅크렸다 일어설 자리가 있는가(머리 위 HC~H 사이에 단단한 칸이 없다) */
function canStand(w: World, b: Body): boolean {
  const l = floorDiv(b.x - HW, C)
  const r = floorDiv(b.x + HW - 1, C)
  const top = floorDiv(b.y - H, C)
  const bot = floorDiv(b.y - HC - 1, C)
  for (let cy = top; cy <= bot; cy++) for (let cx = l; cx <= r; cx++) if (isSolid(kindAt(w, b, cx, cy))) return false
  return true
}

/** 발밑이 얇은 판(아래로 내려갈 수 있는 발판)뿐인가 */
function onlyOneway(w: World, b: Body): boolean {
  if (b.y % C !== 0) return false
  const row = b.y / C
  const l = floorDiv(b.x - HW, C)
  const r = floorDiv(b.x + HW - 1, C)
  let any = false
  for (let cx = l; cx <= r; cx++) {
    const k = kindAt(w, b, cx, row)
    if (k === K_ONEWAY) any = true
    else if (k !== K_EMPTY && k !== K_WATER) return false
  }
  return any
}

function touchesWall(w: World, b: Body, side: number): boolean {
  const top = floorDiv(b.y - heightOf(b), C)
  const bot = floorDiv(b.y - 1, C)
  const col = side > 0 ? floorDiv(b.x + HW, C) : floorDiv(b.x - HW - 1, C)
  for (let cy = top; cy <= bot; cy++) if (isSolid(kindAt(w, b, col, cy))) return true
  return false
}

function approach(v: number, target: number, step: number): number {
  if (v < target) return Math.min(target, v + step)
  if (v > target) return Math.max(target, v - step)
  return v
}

function surfRank(k: number): number {
  if (k === K_SPRING) return 6
  if (k === K_BELT_R || k === K_BELT_L) return 5
  if (k === K_ICE) return 4
  if (k === K_GLUE) return 3
  if (k === K_CRUMBLE) return 2
  return k === K_EMPTY || k === K_WATER ? 0 : 1
}

function boxHitsRect(b: Body, l: number, t: number, r: number, bt: number): boolean {
  return b.x - HW < r && b.x + HW > l && b.y - heightOf(b) < bt && b.y > t
}
function boxHitsCircle(b: Body, cx: number, cy: number, r: number): boolean {
  const px = Math.max(b.x - HW, Math.min(cx, b.x + HW))
  const py = Math.max(b.y - heightOf(b), Math.min(cy, b.y))
  const dx = px - cx
  const dy = py - cy
  return dx * dx + dy * dy < r * r
}

/** 걸음 t의 톱 중심 */
export function sawPos(s: Saw, t: number): [number, number] {
  const p = t % SAW_PERIOD
  const half = SAW_PERIOD / 2
  const f = p < half ? p : SAW_PERIOD - p
  return [s.x0 + tdiv(s.dx * f, half), s.y0 + tdiv(s.dy * f, half)]
}

/** 걸음 t에 날고 있는 대포 탄 중심들 */
export function bulletsAt(c: Cannon, t: number): [number, number][] {
  const out: [number, number][] = []
  if (t < CANNON_FIRST) return out
  const last = CANNON_FIRST + Math.floor((t - CANNON_FIRST) / CANNON_EVERY) * CANNON_EVERY
  for (let f = last; f >= CANNON_FIRST; f -= CANNON_EVERY) {
    const d = (t - f) * BULLET_V
    if (d >= c.max) break
    out.push([c.mx + c.dx * d, c.my + c.dy * d])
  }
  return out
}

/** 한 걸음. b를 바꾼다 */
export function step(w: World, b: Body, bits: number): void {
  if (b.end) return
  const L = (bits & KEY_L) !== 0
  const R = (bits & KEY_R) !== 0
  const J = (bits & KEY_J) !== 0
  const D = (bits & KEY_D) !== 0
  const pressed = J && !b.prevJ
  b.prevJ = J
  if (pressed) b.buf = BUFFER
  else if (b.buf > 0) b.buf--

  // 웅크리기: 땅에서 아래 키. 떼거나 땅을 떠나면 일어선다(머리 위가 막혔으면 웅크린 채)
  if (D && b.ground) b.crouch = true
  else if (b.crouch && canStand(w, b)) b.crouch = false

  // 가로 속도
  let dir = (R ? 1 : 0) - (L ? 1 : 0)
  if (dir !== 0) b.face = dir as 1 | -1
  if (b.lock > 0) { b.lock--; dir = 0 }
  const s = b.ground ? b.surf : K_EMPTY
  const max = b.crouch ? CROUCH_MAX : s === K_GLUE ? WALK_MAX / 2 : WALK_MAX
  let acc = b.ground ? ACC_GROUND : ACC_AIR
  let dec = b.ground ? DEC_GROUND : DEC_AIR
  if (s === K_ICE) { acc = ACC_ICE; dec = DEC_ICE }
  if (dir === 0) b.vx = approach(b.vx, 0, dec)
  else b.vx = approach(b.vx, dir * max, Math.abs(b.vx) > max && Math.sign(b.vx) === dir ? dec : acc)

  // 점프·벽 점프. 얇은 판 위에서 아래 + 점프는 판 아래로 내려간다
  if (b.buf > 0 && b.ground && D && onlyOneway(w, b)) {
    b.y += 1
    b.vy = 0
    b.buf = 0
    b.coyote = 0
    b.ground = false
  } else if (b.buf > 0 && (b.ground || b.coyote > 0)) {
    b.vy = -(s === K_GLUE ? GLUE_JUMP_V : JUMP_V)
    b.buf = 0
    b.coyote = 0
    b.ground = false
    if (b.crouch && canStand(w, b)) b.crouch = false
  } else if (b.buf > 0 && !b.ground && b.touch !== 0) {
    b.vy = -WALLJUMP_VY
    b.vx = -b.touch * WALLJUMP_VX
    b.face = (-b.touch) as 1 | -1
    b.lock = WALL_LOCK
    b.buf = 0
  }

  // 중력
  if (b.vy >= 0) b.boost = false
  b.vy += b.vy < 0 && !J && !b.boost ? GRAV_RELEASE : GRAV
  b.vy = Math.min(b.vy, b.slide ? SLIDE_MAX : FALL_MAX)

  // 가로 이동
  const push = b.ground ? (s === K_BELT_R ? BELT_PUSH : s === K_BELT_L ? -BELT_PUSH : 0) : 0
  const dx = b.vx + push
  const bh = heightOf(b)
  if (dx !== 0) {
    const top = floorDiv(b.y - bh, C)
    const bot = floorDiv(b.y - 1, C)
    const nx = b.x + dx
    if (dx > 0) {
      const c0 = floorDiv(b.x + HW - 1, C) + 1
      const c1 = floorDiv(nx + HW - 1, C)
      let hit: number | null = null
      let hitK = 0
      for (let cx = c0; cx <= c1 && hit === null; cx++) {
        for (let cy = top; cy <= bot; cy++) { const k = kindAt(w, b, cx, cy); if (isSolid(k)) { hit = cx; hitK = k; break } }
      }
      if (hit === null) b.x = nx
      else {
        b.x = hit * C - HW
        b.vx = 0
        if (hitK === K_SPRING + 3) { b.vx = -SPRING_V; b.vy = -SPRING_SIDE_VY; b.lock = WALL_LOCK; b.face = -1; b.boost = true }
      }
    } else {
      const c0 = floorDiv(b.x - HW, C) - 1
      const c1 = floorDiv(nx - HW, C)
      let hit: number | null = null
      let hitK = 0
      for (let cx = c0; cx >= c1 && hit === null; cx--) {
        for (let cy = top; cy <= bot; cy++) { const k = kindAt(w, b, cx, cy); if (isSolid(k)) { hit = cx; hitK = k; break } }
      }
      if (hit === null) b.x = nx
      else {
        b.x = (hit + 1) * C + HW
        b.vx = 0
        if (hitK === K_SPRING + 1) { b.vx = SPRING_V; b.vy = -SPRING_SIDE_VY; b.lock = WALL_LOCK; b.face = 1; b.boost = true }
      }
    }
  }

  // 세로 이동
  const wasGround = b.ground
  b.ground = false
  const l = floorDiv(b.x - HW, C)
  const r = floorDiv(b.x + HW - 1, C)
  const ny = b.y + b.vy
  if (b.vy > 0) {
    const r0 = floorDiv(b.y - 1, C) + 1
    const r1 = floorDiv(ny - 1, C)
    let land: number | null = null
    let best = K_EMPTY
    for (let cy = r0; cy <= r1 && land === null; cy++) {
      for (let cx = l; cx <= r; cx++) {
        const k = kindAt(w, b, cx, cy)
        if (isSolid(k) || k === K_ONEWAY) {
          land = cy
          const kk = k >= K_SPRING ? (k === K_SPRING ? K_SPRING : K_SOLID) : k
          if (surfRank(kk) > surfRank(best)) best = kk
        }
      }
    }
    if (land === null) b.y = ny
    else {
      b.y = land * C
      b.vy = 0
      b.ground = true
      b.surf = best
      if (best === K_SPRING) { b.vy = -SPRING_V; b.ground = false; b.boost = true }
      // 밟은 무너지는 발판
      for (let cx = l; cx <= r; cx++) {
        if (cx < 0 || cx >= COLS || land >= ROWS) continue
        const i = land * COLS + cx
        if (kindAt(w, b, cx, land) === K_CRUMBLE && b.crumble[w.owner[i]] === undefined) b.crumble[w.owner[i]] = b.t
      }
    }
  } else if (b.vy < 0) {
    const r0 = floorDiv(b.y - bh, C) - 1
    const r1 = floorDiv(ny - bh, C)
    let hit: number | null = null
    let hitK = 0
    for (let cy = r0; cy >= r1 && hit === null; cy--) {
      for (let cx = l; cx <= r; cx++) { const k = kindAt(w, b, cx, cy); if (isSolid(k)) { hit = cy; hitK = k; break } }
    }
    if (hit === null) b.y = ny
    else {
      b.y = (hit + 1) * C + bh
      b.vy = hitK === K_SPRING + 2 ? SPRING_SIDE_VY : 0
    }
  }
  if (b.ground) b.coyote = COYOTE
  else if (wasGround && b.vy >= 0) b.coyote = COYOTE - 1
  else if (b.coyote > 0) b.coyote--

  // 벽
  if (!b.ground) {
    const wr = touchesWall(w, b, 1)
    const wl = touchesWall(w, b, -1)
    b.touch = wr ? 1 : wl ? -1 : 0
    b.slide = b.vy > 0 && ((R && wr) || (L && wl))
  } else {
    b.touch = 0
    b.slide = false
  }

  b.t++
  judge(w, b)
}

function judge(w: World, b: Body): void {
  const t = b.t
  // 함정
  for (const sp of w.spikes) {
    if (boxHitsRect(b, sp.x * C + SPIKE_INSET, sp.y * C + SPIKE_INSET, (sp.x + 1) * C - SPIKE_INSET, (sp.y + 1) * C - SPIKE_INSET)) {
      b.end = { kind: 'dead', t, by: sp.by }
      return
    }
  }
  for (const s of w.saws) {
    const [cx, cy] = sawPos(s, t)
    if (boxHitsCircle(b, cx, cy, SAW_R)) { b.end = { kind: 'dead', t, by: s.by }; return }
  }
  for (const c of w.cannons) {
    for (const [cx, cy] of bulletsAt(c, t)) {
      if (boxHitsCircle(b, cx, cy, BULLET_R)) { b.end = { kind: 'dead', t, by: c.by }; return }
    }
  }
  // 물·떨어짐
  const l = floorDiv(b.x - HW, C)
  const r = floorDiv(b.x + HW - 1, C)
  const top = floorDiv(b.y - heightOf(b), C)
  const bot = floorDiv(b.y - 1, C)
  for (let cy = Math.max(0, top); cy <= Math.min(ROWS - 1, bot); cy++) {
    for (let cx = Math.max(0, l); cx <= Math.min(COLS - 1, r); cx++) {
      if (w.kind[cy * COLS + cx] === K_WATER) { b.end = { kind: 'dead', t, by: null }; return }
    }
  }
  if (b.y - heightOf(b) > ROWS * C + C) { b.end = { kind: 'dead', t, by: null }; return }
  // 골
  const g = w.map.goal
  if (boxHitsRect(b, g.x * C, g.y * C, (g.x + 2) * C, (g.y + 2) * C)) { b.end = { kind: 'goal', t, by: null }; return }
  if (t >= RUN_TICKS) b.end = { kind: 'time', t, by: null }
}

// ---- 입력 기록(RLE: [비트, 걸음 수, 비트, 걸음 수, …])

export class InputRecorder {
  private out: number[] = []
  push(bits: number) {
    const n = this.out.length
    if (n > 0 && this.out[n - 2] === bits) this.out[n - 1]++
    else this.out.push(bits, 1)
  }
  get rle(): number[] { return this.out.slice() }
  get length(): number {
    let s = 0
    for (let i = 1; i < this.out.length; i += 2) s += this.out[i]
    return s
  }
}

export function validRle(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length % 2 !== 0 || v.length > RUN_TICKS * 2) return false
  let total = 0
  for (let i = 0; i < v.length; i += 2) {
    const b = v[i]
    const n = v[i + 1]
    if (!Number.isInteger(b) || b < 0 || b > 15 || !Number.isInteger(n) || n < 1) return false
    total += n
    if (total > RUN_TICKS) return false
  }
  return true
}

export type RunResult = { end: EndKind; t: number; by: number | null }

/** 입력 기록을 처음부터 다시 돌려 결과를 정한다. 기록이 끝나면 아무것도 누르지 않은 채 끝까지 */
export function replay(w: World, rle: readonly number[]): RunResult {
  const b = spawn(w.map)
  let i = 0
  let left = rle.length > 0 ? rle[1] : 0
  while (!b.end) {
    let bits = 0
    if (i < rle.length) {
      bits = rle[i]
      if (--left === 0) { i += 2; left = i < rle.length ? rle[i + 1] : 0 }
    }
    step(w, b, bits)
  }
  return { end: b.end.kind, t: b.end.t, by: b.end.by }
}

/** 함정류 사물인가(점수 규칙용) */
export const isTrapItem = (item: keyof typeof ITEMS) => ITEMS[item].trap
