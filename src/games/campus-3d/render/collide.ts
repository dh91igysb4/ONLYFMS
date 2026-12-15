// 걷기(1인칭) 몸 판정(three 없이, 시험 가능). 좌표는 three 좌표 m: X 동, Y 위, Z 남.
// 건물은 복셀 모델이라 면이 모두 축에 나란하다: 세로 면은 벽(옆으로 못 지나감), 위를 보는 면은 디딜 바닥, 아래를 보는 면은 천장.
// 땅은 높이 격자(ground)이고 앞 한 칸(LOOK) 안에서 CLIFF보다 높이 솟는 곳(축대·절벽)만 못 올라간다. 몸은 반폭 R의 네모 기둥(높이 HEIGHT)이다.
import type { DetItem } from './data.ts'

export const R = 0.3
export const HEIGHT = 1.7
/** 땅에 서 있을 때 그냥 올라서는 턱(계단 한 단은 1복셀 0.22 m) */
export const STEP = 0.5
/** 공중에서 걸쳐 올라서는 턱 */
const AIR_STEP = 0.05
export const GRAV = 9.8
/** 점프 높이 0.6 m */
export const JUMP_V = Math.sqrt(2 * GRAV * 0.6)
const FALL_MAX = 50
/** 땅: 앞 LOOK m 안에서 발보다 CLIFF m 넘게 솟으면 막는다. 땅 격자 간격(2복셀 0.44 m) 한 칸에 3복셀(0.66 m) 턱·45° 비탈은 오르고,
 *  그보다 가파른 비탈·높은 턱(축대·절벽)은 막는다. 땅 그림은 이어진 비탈로 그려지니 낮은 턱에서 멈추면 보이지 않는 벽처럼 느껴진다 */
const LOOK = 0.45
const CLIFF = 0.75
/** 한 번에 옮기는 거리 상한(벽을 뚫지 않게, 벽 두께 1복셀 0.22 m보다 작게) */
const SUB = 0.05
const CELL = 2
const EPS = 1e-4

export type Body = { x: number; z: number; feet: number; vy: number; grounded: boolean }

/** 벽: 축 0 = X가 c인 면(Z lo~hi), 축 1 = Z가 c인 면(X lo~hi), 높이 y0~y1, s 법선 쪽(+1 = 축 +쪽을 본다).
 *  화면은 면을 앞쪽(법선 쪽)에서만 그리므로(FrontSide) 벽도 앞쪽에서 다가올 때만 막는다. 뒤쪽은 안 보이는 면이라 막으면 투명벽이 된다 */
type Wall = { axis: 0 | 1; c: number; lo: number; hi: number; y0: number; y1: number; s: 1 | -1; tag: string }
/** 바닥·천장: X x0~x1, Z z0~z1, 높이 y */
type Flat = { x0: number; x1: number; z0: number; z1: number; y: number }

export class World {
  readonly width: number
  readonly depth: number
  private readonly ground: (x: number, z: number) => number
  private walls: Wall[] = []
  private panels: Wall[] = []

  // Moving door leaves stay outside the static spatial index.
  slidingPanel(x:number,z:number,y0:number,y1:number,width:number,side:number) {
    const wall:Wall={axis:1,c:z,lo:x,hi:x,y0,y1,s:1,tag:'lobby-door'}
    this.panels.push(wall)
    const move=(fraction:number)=>{
      const center=x+side*width*(.5+fraction)
      wall.lo=center-width/2
      wall.hi=center+width/2
    }
    move(0)
    return move
  }

  private floors: Flat[] = []
  private ceils: Flat[] = []
  private cols = 0
  private rows = 0
  private wallGrid: number[][] = []
  private floorGrid: number[][] = []
  private ceilGrid: number[][] = []

  constructor(width: number, depth: number, ground: (x: number, z: number) => number) {
    this.width = width
    this.depth = depth
    this.ground = ground
  }

  /** 축에 나란한 면 하나: n 법선(0 +X 1 −X 2 +Y 3 −Y 4 +Z 5 −Z), 평평한 축은 lo = hi */
  addFace(n: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tag = ''): void {
    const [ax0, ax1] = x0 <= x1 ? [x0, x1] : [x1, x0]
    const [ay0, ay1] = y0 <= y1 ? [y0, y1] : [y1, y0]
    const [az0, az1] = z0 <= z1 ? [z0, z1] : [z1, z0]
    if (n < 2) {
      if (az1 - az0 > EPS && ay1 - ay0 > EPS) this.walls.push({ axis: 0, c: ax0, lo: az0, hi: az1, y0: ay0, y1: ay1, s: n === 0 ? 1 : -1, tag })
    } else if (n < 4) {
      if (ax1 - ax0 > EPS && az1 - az0 > EPS) (n === 2 ? this.floors : this.ceils).push({ x0: ax0, x1: ax1, z0: az0, z1: az1, y: ay0 })
    } else if (ax1 - ax0 > EPS && ay1 - ay0 > EPS) this.walls.push({ axis: 1, c: az0, lo: ax0, hi: ax1, y0: ay0, y1: ay1, s: n === 4 ? 1 : -1, tag })
  }

  /** 꽉 찬 상자(진짜 도형의 축에 나란한 상자) */
  addBox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tag = ''): void {
    this.addFace(0, x1, x1, y0, y1, z0, z1, tag)
    this.addFace(1, x0, x0, y0, y1, z0, z1, tag)
    this.addFace(2, x0, x1, y1, y1, z0, z1, tag)
    this.addFace(3, x0, x1, y0, y0, z0, z1, tag)
    this.addFace(4, x0, x1, y0, y1, z1, z1, tag)
    this.addFace(5, x0, x1, y0, y1, z0, z0, tag)
  }

  /** 면을 모두 넣은 뒤 칸 색인을 만든다 */
  finish(): void {
    this.cols = Math.max(1, Math.ceil(this.width / CELL))
    this.rows = Math.max(1, Math.ceil(this.depth / CELL))
    const n = this.cols * this.rows
    const mk = () => Array.from({ length: n }, () => [] as number[])
    this.wallGrid = mk()
    this.floorGrid = mk()
    this.ceilGrid = mk()
    this.walls.forEach((w, i) => {
      if (w.axis === 0) this.index(this.wallGrid, i, w.c - R, w.c + R, w.lo - R, w.hi + R)
      else this.index(this.wallGrid, i, w.lo - R, w.hi + R, w.c - R, w.c + R)
    })
    this.floors.forEach((f, i) => this.index(this.floorGrid, i, f.x0 - R, f.x1 + R, f.z0 - R, f.z1 + R))
    this.ceils.forEach((f, i) => this.index(this.ceilGrid, i, f.x0 - R, f.x1 + R, f.z0 - R, f.z1 + R))
  }

  private index(grid: number[][], id: number, x0: number, x1: number, z0: number, z1: number): void {
    const c0 = Math.max(0, Math.floor(x0 / CELL)), c1 = Math.min(this.cols - 1, Math.floor(x1 / CELL))
    const r0 = Math.max(0, Math.floor(z0 / CELL)), r1 = Math.min(this.rows - 1, Math.floor(z1 / CELL))
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r * this.cols + c].push(id)
  }

  private cell(grid: number[][], x: number, z: number): number[] {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL)))
    const r = Math.min(this.rows - 1, Math.max(0, Math.floor(z / CELL)))
    return grid[r * this.cols + c]
  }

  /** 몸이 (x, z)·발 높이 feet에서 벽에 걸리는가. 발에서 lift 위까지의 벽은 넘는다 */
  blocked(x: number, z: number, feet: number, lift: number, from?: { x: number; z: number }): boolean {
    return this.blocker(x, z, feet, lift, from) !== null
  }

  /** 걸리는 벽(없으면 null). from(옮기기 전 자리)이 면 뒤쪽이면 그 면은 막지 않는다(덩이 안에서 빠져나오는 길) */
  blocker(x: number, z: number, feet: number, lift: number, from?: { x: number; z: number }): Readonly<Wall> | null {
    const lo = feet + lift, hi = feet + HEIGHT
    for(const p of this.panels) {
      if(p.y1>lo && p.y0<hi && Math.abs(z-p.c)<R+.02 && x>p.lo-R && x<p.hi+R) return p
    }
    for (const id of this.cell(this.wallGrid, x, z)) {
      const w = this.walls[id]
      if (w.y1 <= lo + EPS || w.y0 >= hi - EPS) continue
      if (w.axis === 0) {
        const d = (x - w.c) * w.s
        if (d > -EPS && d < R && z > w.lo - R && z < w.hi + R && (!from || (from.x - w.c) * w.s > -EPS)) return w
      } else {
        const d = (z - w.c) * w.s
        if (d > -EPS && d < R && x > w.lo - R && x < w.hi + R && (!from || (from.z - w.c) * w.s > -EPS)) return w
      }
    }
    return null
  }

  /** 발밑 바닥 높이: 땅과, 높이가 top 이하인 바닥 가운데 가장 높은 것 */
  floorAt(x: number, z: number, top: number): number {
    let y = this.ground(x, z)
    for (const id of this.cell(this.floorGrid, x, z)) {
      const f = this.floors[id]
      if (f.y > y && f.y <= top + EPS && x > f.x0 - R && x < f.x1 + R && z > f.z0 - R && z < f.z1 + R) y = f.y
    }
    return y
  }

  /** 머리 위 천장 높이(above 이상에서 가장 낮은 것, 없으면 Infinity) */
  ceilAt(x: number, z: number, above: number): number {
    let y = Infinity
    for (const id of this.cell(this.ceilGrid, x, z)) {
      const f = this.ceils[id]
      if (f.y < y && f.y >= above - EPS && x > f.x0 - R && x < f.x1 + R && z > f.z0 - R && z < f.z1 + R) y = f.y
    }
    return y
  }

  /** (x, y, z)가 건물 덩이 안인가: 바로 위에서 처음 만나는 가로 면이 위를 보는 면(지붕)이면 안이다 */
  inside(x: number, y: number, z: number): boolean {
    let best = Infinity
    let up = false
    for (const id of this.cell(this.floorGrid, x, z)) {
      const f = this.floors[id]
      if (f.y > y && f.y < best && x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) { best = f.y; up = true }
    }
    for (const id of this.cell(this.ceilGrid, x, z)) {
      const f = this.ceils[id]
      if (f.y > y && f.y < best && x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) { best = f.y; up = false }
    }
    return up
  }

  /** (x, z) 가까이에서 설 수 있는 자리(건물 밖 땅·바닥). 못 찾으면 null */
  spawn(x: number, z: number, maxR = 120): Body | null {
    const ok = (px: number, pz: number): Body | null => {
      if (px < R || pz < R || px > this.width - R || pz > this.depth - R) return null
      const g = this.ground(px, pz)
      const feet = this.floorAt(px, pz, g + STEP)
      // 건물 밑면(아래를 보는 면)이 발 높이에 깔린 곳은 건물 덩이 안이다(지붕 면 이음매에서 inside가 놓칠 때도 잡는다)
      if (this.ceilAt(px, pz, feet - 0.05) < feet + HEIGHT) return null
      if (this.inside(px, feet + 1, pz) || this.blocked(px, pz, feet, STEP)) return null
      return { x: px, z: pz, feet, vy: 0, grounded: true }
    }
    const first = ok(x, z)
    if (first) return first
    for (let r = 1; r <= maxR; r += 1) {
      const n = Math.max(8, Math.round(r * 6))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        const b = ok(x + Math.cos(a) * r, z + Math.sin(a) * r)
        if (b) return b
      }
    }
    return null
  }

  /** 앞 땅이 축대·절벽처럼 솟는가(건물 바닥 위에서는 땅이 발보다 낮아 걸리지 않는다) */
  steep(x: number, z: number, nx: number, nz: number, feet: number): boolean {
    const d = Math.hypot(nx - x, nz - z)
    if (d < EPS) return false
    const ax = x + ((nx - x) / d) * LOOK, az = z + ((nz - z) / d) * LOOK
    return Math.max(this.ground(nx, nz), this.ground(ax, az)) > feet + CLIFF
  }

  /** 한 축 옮기기: 걸리면 그 축은 움직이지 않는다(다른 축으로는 벽을 따라 미끄러진다) */
  private moveAxis(b: Body, dx: number, dz: number, lift: number): void {
    const nx = Math.min(this.width - R, Math.max(R, b.x + dx))
    const nz = Math.min(this.depth - R, Math.max(R, b.z + dz))
    if (nx === b.x && nz === b.z) return
    if (this.steep(b.x, b.z, nx, nz, b.feet)) return
    // 이미 벽에 끼어 있으면(처음 자리) 빠져나가는 것은 막지 않는다
    if (this.blocked(nx, nz, b.feet, lift, b) && !this.blocked(b.x, b.z, b.feet, lift)) return
    b.x = nx
    b.z = nz
  }

  /** 한 걸음: (dx, dz) 만큼 걸으려 하고, jump면 땅에서 뛰어오른다. dt 초 */
  step(b: Body, dx: number, dz: number, jump: boolean, dt: number): void {
    const lift = b.grounded ? STEP : AIR_STEP
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / SUB))
    for (let i = 0; i < n; i++) {
      this.moveAxis(b, dx / n, 0, lift)
      this.moveAxis(b, 0, dz / n, lift)
      // 땅에서는 걸음마다 턱을 올라서고 내리막·계단을 따라 내려간다
      if (b.grounded) {
        const f = this.floorAt(b.x, b.z, b.feet + STEP)
        if (f >= b.feet - STEP) b.feet = f
        else b.grounded = false
      }
    }
    if (b.grounded && jump) {
      b.vy = JUMP_V
      b.grounded = false
    }
    if (b.grounded) {
      b.vy = 0
      return
    }
    const floor = this.floorAt(b.x, b.z, b.feet + AIR_STEP)
    b.vy = Math.max(-FALL_MAX, b.vy - GRAV * dt)
    let feet = b.feet + b.vy * dt
    if (b.vy > 0) {
      const ceil = this.ceilAt(b.x, b.z, b.feet + HEIGHT)
      if (feet + HEIGHT > ceil) {
        feet = ceil - HEIGHT
        b.vy = 0
      }
    }
    if (feet <= floor) {
      b.feet = floor
      b.vy = 0
      b.grounded = true
    } else b.feet = feet
  }
}

/** 건물 메시(data.ts parseMesh와 같은 형식)의 면을 넣는다. at: 모델 자리(복셀), m: 1복셀 m */
export function addMeshFaces(w: World, buf: ArrayBuffer, at: { x: number; y: number; z: number }, m: number, tag = ''): void {
  const dv = new DataView(buf)
  const n = dv.getUint32(0, true)
  for (let q = 0; q < n; q++) {
    const o = 4 + q * 16
    const x0 = (at.x + dv.getInt16(o, true)) * m, y0 = (at.y + dv.getInt16(o + 2, true)) * m, z0 = (at.z + dv.getInt16(o + 4, true)) * m
    const x1 = (at.x + dv.getInt16(o + 6, true)) * m, y1 = (at.y + dv.getInt16(o + 8, true)) * m, z1 = (at.z + dv.getInt16(o + 10, true)) * m
    const nid = dv.getUint8(o + 12) & 7
    // 자료 법선(0 +x 1 −x 2 +y(남) 3 −y 4 +z(위) 5 −z) → three 법선 번호(0 +X 1 −X 2 +Y 3 −Y 4 +Z 5 −Z)
    const tn = nid < 2 ? nid : nid < 4 ? nid + 2 : nid - 2
    // 자료 x → X, z(위) → Y, y(남) → Z. 평평한 축은 lo = hi(x면은 x0, y면은 y0, z면은 z0)
    if (nid < 2) w.addFace(tn, x0, x0, z0, z1, y0, y1, tag)
    else if (nid < 4) w.addFace(tn, x0, x1, z0, z1, y0, y0, tag)
    else w.addFace(tn, x0, x1, z0, z0, y0, y1, tag)
  }
}

/** 축에 나란한 상자와 출입구 기둥만 넣는다. 난간 막대·장식·둥근 계단은 제외한다. */
export function addDetBoxes(w: World, items: DetItem[], at: { x: number; y: number; z: number }, m: number, tag = ''): void {
  for (const it of items) {
    if(it.t==='cyl' && it.column){
      const [cx,cy,lo,hi,r]=it.p
      const x=(at.x+cx)*m,z=(at.y+cy)*m
      // 서로 교차하는 내접 직사각형 두 개로 기둥 모서리 바깥의 빈 공간을 남긴다.
      for(const [a,b] of [[.866,.5],[.5,.866]]){
        w.addBox(x-a*r*m,x+a*r*m,(at.z+lo)*m,(at.z+hi)*m,z-b*r*m,z+b*r*m,tag)
      }
    }
    if (it.t !== 'box') continue
    const [cx, cy, cz, sx0, sy0, sz, rz, tilt] = it.p
    if (tilt !== 0 || rz % 90 !== 0) continue
    const turn = Math.abs(rz / 90) % 2 === 1
    const sx = turn ? sy0 : sx0, sy = turn ? sx0 : sy0
    const X = (at.x + cx) * m, Y = (at.z + cz) * m, Z = (at.y + cy) * m
    const hx = (sx * m) / 2, hy = (sz * m) / 2, hz = (sy * m) / 2
    if (hx < 0.02 || hy < 0.02 || hz < 0.02) continue
    w.addBox(X - hx, X + hx, Y - hy, Y + hy, Z - hz, Z + hz, tag)
  }
}
