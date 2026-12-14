// 높이 있는 맵(학교, 설계 docs/superpowers/specs/2026-12-14-campus-elevation-design.md)의 땅 그리기. 화면 전용.
// 돌린 땅 좌표 U = c·x − s·y, Y' = s·x + c·y(rotView.turned와 같은 돌림)에서 화면은 (U, K·Y' − 높이·HH)다.
// 방향마다 화면을 조각(CH × CH 논리 픽셀, R배 해상도)으로 나눠, 조각의 열마다 앞(Y' 큰 쪽)에서 뒤로 땅을 훑으며
// 아직 안 칠한 화면 줄만 칠한다(복셀 공간 방식). 그러면 뒤의 높은 땅이 앞 땅 위로 올라오고, 높이가 끊긴 곳의 빈 줄은
// 돌 축대 면으로 칠한다. 칠한 픽셀마다 Y'(깊이)를 남겨, 사람·건물을 그린 뒤 그보다 앞(Y'가 더 큰)에 있는 땅 픽셀만
// 다시 덮어 높은 땅이 가리게 한다(occlude). 조각은 방향마다 남겨 두고 오래 안 쓴 것부터 버린다.
import { ELEV_TILE, elevAt, type Elev } from './elev.ts'
import { ROT_K, rotProj, snapProj, type GroundRect, type Proj, type Vec2 } from './rotView.ts'

/** 높이 1복셀이 화면에서 올라가는 픽셀(√(1−K²), 8방향 그림 voxlib의 height와 같다) */
export const ELEV_HH = Math.sqrt(1 - ROT_K * ROT_K)
/** 월드 점이 땅 높이만큼 화면에서 올라가는 픽셀 */
export const liftAt = (e: Elev, x: number, y: number): number => elevAt(e, x, y) * ELEV_HH

/** 높이 있는 맵의 투영: rotProj처럼 캐릭터를 화면 가운데에 두되, 캐릭터가 선 땅 높이만큼 화면을 내려 올라간 캐릭터가 가운데에 오게 한다 */
export function elevProj(e: Elev, pos: Vec2, deg: number, w: number, h: number, bounds?: readonly GroundRect[]): Proj {
  const p = rotProj(pos, deg, w, h, bounds)
  return snapProj({ ...p, cy: p.cy + Math.round(liftAt(e, Math.round(pos.x), Math.round(pos.y))) })
}

/** 돌린 깊이 Y'(투영 기준점과 무관한 값, 조각의 깊이와 같은 기준) */
export const depthOf = (p: Proj, x: number, y: number): number => p.sin * x + p.cos * y

/** 조각 한 변(논리 픽셀)과 해상도 배율 */
export const CHUNK = 256
const RES = 2
const N = CHUNK * RES
/** 한 프레임에 칠한 땅 칸 사이 Y' 걸음(월드 px) */
const STEP = 0.5
/** 한 번에 이보다 많은 줄(조각 픽셀)을 채우면 첫 줄 아래는 축대 면 */
const WALL_ROWS = 3
const MAX_CHUNKS = 28

export type GroundTex = { px: Uint32Array; w: number; h: number }
export type Box = { x: number; y: number; w: number; h: number }

type Chunk = { canvas: HTMLCanvasElement | null; px: Uint32Array; depth: Float32Array; empty: boolean; over: Map<string, HTMLCanvasElement | null> }

/** ABGR(리틀 엔디언 ImageData) */
const rgba = (r: number, g: number, b: number): number => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
const STONE = [rgba(0xa3, 0x9d, 0x91), rgba(0x9a, 0x94, 0x88), rgba(0xa8, 0xa2, 0x95)]
const JOINT = rgba(0x80, 0x7a, 0x6f)
const COPING = rgba(0xcd, 0xc8, 0xbc)
const LIP = rgba(0x6f, 0x6a, 0x60)

function shadeCol(col: number, k: number): number {
  if (k === 1) return col
  const r = Math.min(255, (col & 255) * k)
  const g = Math.min(255, ((col >>> 8) & 255) * k)
  const b = Math.min(255, ((col >>> 16) & 255) * k)
  return ((col & 0xff000000) | (b << 16) | (g << 8) | r) >>> 0
}

export class ElevGround {
  private readonly chunks = new Map<string, Chunk>()
  private readonly base: Float32Array
  private readonly gx: Float32Array
  private readonly gy: Float32Array
  private readonly lo: number
  private readonly hi: number
  private readonly shades = new Map<number, Float32Array>()

  constructor(
    private readonly elev: Elev,
    private readonly tex: GroundTex,
  ) {
    this.base = Float32Array.from(elev.base)
    this.gx = Float32Array.from(elev.gx)
    this.gy = Float32Array.from(elev.gy)
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < this.base.length; i++) {
      const b = this.base[i]
      const corners = [b, b + this.gx[i], b + this.gy[i], b + this.gx[i] + this.gy[i]]
      lo = Math.min(lo, ...corners)
      hi = Math.max(hi, ...corners)
    }
    this.lo = lo
    this.hi = hi
  }

  /** 칸마다 밝기: 빛(카메라 기준 왼쪽 위 뒤)을 향한 비탈은 밝게, 등진 비탈은 어둡게 */
  private shadeOf(view: number): Float32Array {
    let sh = this.shades.get(view)
    if (sh) return sh
    const a = (view * Math.PI) / 4
    const c = Math.cos(a)
    const s = Math.sin(a)
    // 화면 왼쪽 위(−U, −Y')에서 오는 빛의 월드 방향
    const lu = -0.6
    const lv = -0.8
    const lx = c * lu + s * lv
    const ly = -s * lu + c * lv
    sh = new Float32Array(this.base.length)
    for (let i = 0; i < sh.length; i++) {
      const k = 1 + 0.035 * (this.gx[i] * lx + this.gy[i] * ly)
      sh[i] = Math.round(Math.min(1.25, Math.max(0.7, k)) * 20) / 20
    }
    this.shades.set(view, sh)
    return sh
  }

  /** 월드 점의 땅 높이(맵 밖은 가장 가까운 칸) */
  heightAt(x: number, y: number): number {
    const e = this.elev
    const tx = Math.min(Math.max(Math.floor(x / ELEV_TILE), 0), e.w - 1)
    const ty = Math.min(Math.max(Math.floor(y / ELEV_TILE), 0), e.h - 1)
    const i = ty * e.w + tx
    const fx = Math.min(Math.max(x / ELEV_TILE - tx, 0), 1)
    const fy = Math.min(Math.max(y / ELEV_TILE - ty, 0), 1)
    return this.base[i] + this.gx[i] * fx + this.gy[i] * fy
  }

  private build(view: number, ci: number, cj: number): Chunk {
    const a = (view * Math.PI) / 4
    const c = Math.cos(a)
    const s = Math.sin(a)
    const { w: ew, h: eh } = this.elev
    const TW = ew * ELEV_TILE
    const TH = eh * ELEV_TILE
    const { px: tpx, w: tw, h: th } = this.tex
    const sx = tw / TW
    const sy = th / TH
    const base = this.base
    const gxa = this.gx
    const gya = this.gy
    const shade = this.shadeOf(view)
    const px = new Uint32Array(N * N)
    const depth = new Float32Array(N * N)
    const U0 = ci * CHUNK
    const V0 = cj * CHUNK
    const yNear = (V0 + CHUNK + this.hi * ELEV_HH) / ROT_K + 2
    const yFar = (V0 + this.lo * ELEV_HH) / ROT_K - 2
    let any = false
    for (let i = 0; i < N; i++) {
      const U = U0 + (i + 0.5) / RES
      let ybuf = N
      for (let Y = yNear; Y >= yFar; Y -= STEP) {
        const x = c * U + s * Y
        const y = -s * U + c * Y
        if (x < 0 || y < 0 || x >= TW || y >= TH) continue
        const tx = Math.floor(x / ELEV_TILE)
        const ty = Math.floor(y / ELEV_TILE)
        const ti = ty * ew + tx
        const h = base[ti] + gxa[ti] * (x / ELEV_TILE - tx) + gya[ti] * (y / ELEV_TILE - ty)
        const V = ROT_K * Y - h * ELEV_HH
        const row = Math.floor((V - V0) * RES)
        if (row >= ybuf) continue
        const top = row < 0 ? 0 : row
        const col = shadeCol(tpx[Math.floor(y * sy) * tw + Math.floor(x * sx)], shade[ti])
        const wall = ybuf - row > WALL_ROWS
        for (let r = top; r < ybuf; r++) {
          const k = r * N + i
          depth[k] = Y
          if (!wall || r === row) {
            px[k] = col
            continue
          }
          // 축대 면: 이 줄의 높이 z(위 끝에서 내려온 깊이 dz)로 갓돌·돌 줄눈을 그린다
          const z = (ROT_K * Y - (V0 + (r + 0.5) / RES)) / ELEV_HH
          const dz = h - z
          if (dz < 1.2) px[k] = COPING
          else if (dz < 2) px[k] = LIP
          else {
            const course = Math.floor(z / 5)
            const joint = z - course * 5 < 0.8 || (U + course * 4.5 + 90) % 9 < 0.7
            px[k] = joint ? JOINT : STONE[((course % 3) + 3) % 3]
          }
        }
        ybuf = top
        any = true
        if (ybuf <= 0) break
      }
    }
    let canvas: HTMLCanvasElement | null = null
    if (any && typeof document !== 'undefined') {
      canvas = document.createElement('canvas')
      canvas.width = N
      canvas.height = N
      const g = canvas.getContext('2d')
      if (g) g.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), N, N), 0, 0)
    }
    return { canvas, px, depth, empty: !any, over: new Map() }
  }

  private get(view: number, ci: number, cj: number, make: boolean): Chunk | null {
    const key = `${view}:${ci}:${cj}`
    const hit = this.chunks.get(key)
    if (hit) {
      this.chunks.delete(key)
      this.chunks.set(key, hit)
      return hit
    }
    if (!make) return null
    const ch = this.build(view, ci, cj)
    this.chunks.set(key, ch)
    while (this.chunks.size > MAX_CHUNKS) {
      const old = this.chunks.keys().next().value
      if (old === undefined) break
      this.chunks.delete(old)
    }
    return ch
  }

  /** 화면 점 (U, V)(돌린 땅 좌표, 옮김 전)의 칠한 색(ABGR, 0 = 빈 곳)과 깊이 Y'. 조각을 만든다(시험용) */
  pixelAt(view: number, U: number, V: number): { col: number; depth: number } {
    const ci = Math.floor(U / CHUNK)
    const cj = Math.floor(V / CHUNK)
    const ch = this.get(view, ci, cj, true) as Chunk
    const k = Math.floor((V - cj * CHUNK) * RES) * N + Math.floor((U - ci * CHUNK) * RES)
    return { col: ch.px[k], depth: ch.depth[k] }
  }

  /**
   * 땅을 깐다. (e, f) = 돌린 땅 좌표 (U, K·Y')가 화면에 놓이는 옮김(groundMatrix의 e·f, 정수).
   * 없는 조각은 budgetMs 안에서만 새로 만든다(나머지는 다음 프레임에). 다 깔았으면 true
   */
  draw(ctx: CanvasRenderingContext2D, view: number, e: number, f: number, w: number, h: number, budgetMs = 12): boolean {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0
    const now = () => (typeof performance !== 'undefined' ? performance.now() : t0)
    let done = true
    const i0 = Math.floor(-e / CHUNK)
    const i1 = Math.floor((w - e - 1) / CHUNK)
    const j0 = Math.floor(-f / CHUNK)
    const j1 = Math.floor((h - f - 1) / CHUNK)
    let built = 0
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        let ch = this.get(view, i, j, false)
        if (!ch && (built === 0 || now() - t0 < budgetMs)) {
          ch = this.get(view, i, j, true)
          built++
        }
        if (!ch) {
          done = false
          continue
        }
        if (ch.canvas) ctx.drawImage(ch.canvas, e + i * CHUNK, f + j * CHUNK, CHUNK, CHUNK)
      }
    }
    return done
  }

  /**
   * 화면 상자 box 안에서 깊이(Y')가 depth보다 앞인 땅 픽셀을 다시 덮는다(그린 사람·건물을 높은 땅이 가린다).
   * key를 주면 조각마다 결과를 남겨 둔다(움직이지 않는 건물·나무). 이미 만든 조각에만 덮는다. 덮은 픽셀이 있으면 true
   */
  occlude(ctx: CanvasRenderingContext2D, view: number, e: number, f: number, box: Box, depth: number, key?: string): boolean {
    const u0 = box.x - e
    const v0 = box.y - f
    let drew = false
    for (let j = Math.floor(v0 / CHUNK); j <= Math.floor((v0 + box.h - 1) / CHUNK); j++) {
      for (let i = Math.floor(u0 / CHUNK); i <= Math.floor((u0 + box.w - 1) / CHUNK); i++) {
        const ch = this.get(view, i, j, false)
        if (!ch || ch.empty) continue
        const x0 = Math.max(0, Math.floor((u0 - i * CHUNK) * RES))
        const y0 = Math.max(0, Math.floor((v0 - j * CHUNK) * RES))
        const x1 = Math.min(N, Math.ceil((u0 + box.w - i * CHUNK) * RES))
        const y1 = Math.min(N, Math.ceil((v0 + box.h - j * CHUNK) * RES))
        if (x1 <= x0 || y1 <= y0) continue
        let cv: HTMLCanvasElement | null | undefined = key ? ch.over.get(key) : undefined
        if (cv === undefined) {
          cv = this.mask(ch, x0, y0, x1, y1, depth)
          if (key) ch.over.set(key, cv)
        }
        if (cv) {
          ctx.drawImage(cv, e + i * CHUNK + x0 / RES, f + j * CHUNK + y0 / RES, (x1 - x0) / RES, (y1 - y0) / RES)
          drew = true
        }
      }
    }
    return drew
  }

  private mask(ch: Chunk, x0: number, y0: number, x1: number, y1: number, depth: number): HTMLCanvasElement | null {
    const w = x1 - x0
    const h = y1 - y0
    const out = new Uint32Array(w * h)
    let any = false
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const k = y * N + x
        if (ch.depth[k] > depth && ch.px[k] !== 0) {
          out[(y - y0) * w + (x - x0)] = ch.px[k]
          any = true
        }
      }
    }
    if (!any || typeof document === 'undefined') return null
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const g = cv.getContext('2d')
    if (!g) return null
    g.putImageData(new ImageData(new Uint8ClampedArray(out.buffer), w, h), 0, 0)
    return cv
  }
}
