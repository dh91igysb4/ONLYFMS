// 펨트랩 캔버스 그리기(설계 §6·§8, 그림 개편 2026-12-09). 그림 자료는 art.ts(밸리 결 픽셀 그림), 캐릭터는 각자의 펨타듀 밸리 캐릭터.
// 1u = 그림 1픽셀인 작은 캔버스(frame)에 월드를 정수 좌표로 그린 뒤 화면 캔버스에 가장 가까운 이웃으로 키운다(픽셀이 번지지 않는다).
// 이름표·숫자 같은 글자는 키운 뒤 화면 해상도로 덧그린다.
// 캔버스 내부 색과 좌석 색 SEAT_COLORS는 CLAUDE.md 색 예외(펨트랩 캔버스 내부 색·좌석 색).
import { CELL_U, COLS, ROWS, type MapDef } from './maps.ts'
import { itemCells, type ItemId, type Placed } from './items.ts'
import { C, bulletsAt, cannonDir, sawPos, type World } from './physics.ts'
import { ART, NOPLACE, THEMES, flipX, flipY, paintMap, rotN, type Px } from './art.ts'
import { playerSprites, outfitKey } from '../fishing/outfit.ts'
import { DEFAULT_OUTFIT, type Outfit } from '../fishing/wardrobe.ts'

/** 좌석 색(이름표·점수 칩·놓은 사람 점). 밸리 팔레트의 산호·청록·겨자·풀·라일락 */
export const SEAT_COLORS = ['#f27d5e', '#58a3b0', '#eaa53c', '#78b85c', '#b48cd9']

export const W_U = COLS * CELL_U
export const H_U = ROWS * CELL_U
const U = CELL_U

export type Cam = { x: number; y: number; scale: number }

/** 맵 전체가 보이는 카메라. 픽셀이 고르게 보이도록 기기 픽셀 배율을 정수로 내리되, 화면이 20% 넘게 줄면 그대로 둔다 */
export function fitCam(w: number, h: number, dpr = 1): Cam {
  let scale = Math.min(w / W_U, h / H_U)
  const whole = Math.floor(scale * dpr)
  if (whole >= 1 && whole / (scale * dpr) >= 0.8) scale = whole / dpr
  return { scale, x: (w / scale - W_U) / -2, y: (h / scale - H_U) / -2 }
}

/** 달리기 카메라: 내 캐릭터를 따라가며 화면 높이에 약 14칸이 보이게(기기 픽셀 배율은 정수), 맵 밖은 보이지 않게 */
export function followCam(w: number, h: number, px: number, py: number, dpr = 1): Cam {
  const fit = fitCam(w, h, dpr)
  let scale = Math.max(fit.scale, Math.min(h / (14 * U), w / (18 * U)))
  scale = Math.max(1, Math.round(scale * dpr)) / dpr
  const vw = w / scale
  const vh = h / scale
  const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)))
  return { scale, x: clamp(px - vw / 2, 0, W_U - vw), y: clamp(py - vh * 0.55, 0, H_U - vh) }
}

// ── 그림 캐시 ──

const canMake = () => typeof document !== 'undefined'

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (!canMake()) return null
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d') ? c : null
}

const hexCache = new Map<string, [number, number, number]>()
function hex(c: string): [number, number, number] {
  let v = hexCache.get(c)
  if (!v) { v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; hexCache.set(c, v) }
  return v
}

const pxCache = new WeakMap<Px, HTMLCanvasElement | null>()
/** 픽셀 그림 → 캔버스(한 번만 만든다) */
function pxCanvas(p: Px): HTMLCanvasElement | null {
  if (pxCache.has(p)) return pxCache.get(p) ?? null
  const c = makeCanvas(p.w, p.h)
  if (c) {
    const g = c.getContext('2d')!
    const img = g.createImageData(p.w, p.h)
    for (let y = 0; y < p.h; y++) {
      const row = p.rows[y]
      for (let x = 0; x < p.w; x++) {
        const ch = row[x]
        if (ch === '.') continue
        const [r, gg, b] = hex(p.palette[ch])
        const i = (y * p.w + x) * 4
        img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  }
  pxCache.set(p, c)
  return c
}

/** 돌리거나 뒤집은 그림 캐시 */
const variant = new Map<string, Px>()
function vary(key: string, make: () => Px): Px {
  let v = variant.get(key)
  if (!v) { v = make(); variant.set(key, v) }
  return v
}

function blit(g: CanvasRenderingContext2D, p: Px, x: number, y: number) {
  const c = pxCanvas(p)
  if (c) g.drawImage(c, Math.round(x), Math.round(y))
}

// ── 맵 ──

const mapCache = new Map<string, HTMLCanvasElement | null>()
function mapLayer(m: MapDef, f: number): HTMLCanvasElement | null {
  const key = `${m.id}:${f}`
  if (mapCache.has(key)) return mapCache.get(key) ?? null
  const th = THEMES[m.id] ?? THEMES.quarry
  const r = paintMap(th, { cols: COLS, rows: ROWS, cell: U, tiles: m.tiles }, f)
  const c = makeCanvas(r.w, r.h)
  if (c) {
    const g = c.getContext('2d')!
    const img = g.createImageData(r.w, r.h)
    img.data.set(r.data)
    g.putImageData(img, 0, 0)
  }
  mapCache.set(key, c)
  return c
}

const noPlaceCache = new Map<string, HTMLCanvasElement | null>()
function noPlaceLayer(m: MapDef): HTMLCanvasElement | null {
  if (noPlaceCache.has(m.id)) return noPlaceCache.get(m.id) ?? null
  const c = makeCanvas(W_U, H_U)
  if (c) {
    const g = c.getContext('2d')!
    g.fillStyle = NOPLACE
    for (let cy = 0; cy < ROWS; cy++) {
      for (let cx = 0; cx < COLS; cx++) {
        if (!m.noPlace[cy * COLS + cx] || m.tiles[cy * COLS + cx] !== 0) continue
        // 빗금(4픽셀 간격)
        for (let y = 0; y < U; y++) for (let x = (4 - ((cy * U + y) % 4)) % 4; x < U; x += 4) g.fillRect(cx * U + x, cy * U + y, 1, 1)
      }
    }
  }
  noPlaceCache.set(m.id, c)
  return c
}

export function drawMap(g: CanvasRenderingContext2D, m: MapDef, time: number, showNoPlace: boolean) {
  const th = THEMES[m.id] ?? THEMES.quarry
  // 맵 밖(화면이 맵보다 넓을 때): 하늘 맨 윗색과 땅 그늘
  g.fillStyle = th.sky[0]
  g.fillRect(-W_U, -H_U, W_U * 3, H_U * 3)
  const layer = mapLayer(m, Math.floor(time / 450) % 2)
  if (layer) g.drawImage(layer, 0, 0)
  if (showNoPlace) {
    const np = noPlaceLayer(m)
    if (np) g.drawImage(np, 0, 0)
  }
  blit(g, ART.start, m.start.x * U - 2, (m.start.y + 1) * U - 3)
  blit(g, ART.goal[Math.floor(time / 380) % 2], m.goal.x * U, m.goal.y * U)
}

// ── 사물 ──

function itemPx(item: ItemId, rot: number, dir: number, t: number): { p: Px; dx: number; dy: number }[] {
  const cells = itemCells(item, rot)
  const each = (p: Px) => cells.map(([dx, dy]) => ({ p, dx: dx * U, dy: dy * U }))
  switch (item) {
    case 'crate': return each(ART.crate)
    case 'beam': return each(ART.beam)
    case 'ice': return each(ART.ice)
    case 'crumble': return each(ART.crumble)
    case 'glue': return each(ART.glue)
    case 'plank': return [{ p: rot === 0 ? ART.plankH : ART.plankV, dx: 0, dy: 0 }]
    case 'spikes': return [{ p: vary(`spikes:${dir}`, () => rotN(ART.spikes, dir)), dx: 0, dy: 0 }]
    case 'spring': return [{ p: vary(`spring:${rot}`, () => rotN(ART.spring, rot)), dx: 0, dy: 0 }]
    case 'belt': {
      const f = Math.floor(t / 4) % 6
      return [{ p: rot === 0 ? ART.belt[f] : vary(`belt:${f}`, () => flipX(ART.belt[f])), dx: 0, dy: 0 }]
    }
    case 'cannon': {
      const [cx, cy] = cannonDir(rot)
      const p = cy === 0
        ? (cx > 0 ? ART.cannonSide : vary('cannon:l', () => flipX(ART.cannonSide)))
        : (cy > 0 ? ART.cannonDown : vary('cannon:u', () => flipY(ART.cannonDown)))
      return [{ p, dx: 0, dy: 0 }]
    }
    case 'sawrail': return [{ p: rot === 1 ? vary('rail:v', () => rotN(ART.rail, 1)) : ART.rail, dx: 0, dy: 0 }]
    case 'bomb': return [{ p: ART.bomb[Math.floor(t / 10) % 2], dx: 0, dy: 0 }]
  }
}

/** 사물 하나(칸 좌표 x,y, 돌림 rot). t: 달리기 걸음(움직이는 사물), owner: 놓은 좌석(작은 색 점) */
export function drawItem(g: CanvasRenderingContext2D, item: ItemId, x: number, y: number, rot: number, o: { t?: number; owner?: number; dir?: number; ghost?: 'ok' | 'bad'; gone?: boolean } = {}) {
  const t = o.t ?? 0
  const px = x * U
  const py = y * U
  const cells = itemCells(item, rot)
  g.save()
  if (item === 'bomb' && o.ghost) {
    g.fillStyle = o.ghost === 'ok' ? 'rgba(242,125,94,0.28)' : 'rgba(42,33,53,0.2)'
    g.fillRect(px - U, py - U, 3 * U, 3 * U)
  }
  if (o.ghost) g.globalAlpha = 0.7
  if (o.gone) g.globalAlpha = 0.22
  for (const { p, dx, dy } of itemPx(item, rot, o.dir ?? 0, t)) blit(g, p, px + dx, py + dy)
  if (item === 'sawrail') {
    const vert = rot === 1
    const [sx, sy] = sawPos({ x0: (px + U / 2) * 256, y0: (py + U / 2) * 256, dx: vert ? 0 : 3 * C, dy: vert ? 3 * C : 0, by: 0 }, t)
    blit(g, ART.saw[Math.floor(t / 3) % 4], sx / 256 - 12, sy / 256 - 12)
  }
  g.restore()
  if (o.ghost === 'bad' && item !== 'bomb') {
    g.fillStyle = '#e0584a'
    for (const [dx, dy] of cells) {
      const cx = px + dx * U
      const cy = py + dy * U
      g.fillRect(cx, cy, U, 2); g.fillRect(cx, cy + U - 2, U, 2); g.fillRect(cx, cy, 2, U); g.fillRect(cx + U - 2, cy, 2, U)
    }
  }
  if (o.owner !== undefined && !o.ghost) {
    const [dx, dy] = cells[0]
    g.fillStyle = '#2a2135'
    g.fillRect(px + dx * U + 2, py + dy * U + 2, 5, 5)
    g.fillStyle = SEAT_COLORS[o.owner % SEAT_COLORS.length]
    g.fillRect(px + dx * U + 3, py + dy * U + 3, 3, 3)
  }
}

/** 놓인 사물 전부 + 대포 탄. crumbleGone: 내 달리기에서 사라진 무너지는 발판 id */
export function drawPlaced(g: CanvasRenderingContext2D, placed: readonly Placed[], t: number, w: World | null, crumbleGone?: (id: number) => boolean) {
  for (const p of placed) drawItem(g, p.item, p.x, p.y, p.rot, { t, owner: p.by, dir: p.dir, gone: p.item === 'crumble' && !!crumbleGone?.(p.id) })
  if (w) {
    for (const c of w.cannons) {
      for (const [bx, by] of bulletsAt(c, t)) blit(g, ART.bullet, bx / 256 - 6, by / 256 - 6)
    }
  }
}

// ── 캐릭터(펨타듀 밸리 캐릭터, 빈손) ──

export type Pose = 'idle' | 'walk' | 'air' | 'crouch' | 'dead'
/** 위치 메시지의 자세 번호 */
export const POSE_CODE: readonly Pose[] = ['idle', 'walk', 'air', 'crouch', 'dead']

/** 색 격자 → 픽셀 그림(글자는 색마다 새로 붙인다) */
function fromColors(rows: (string | null)[][]): Px {
  const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  const map = new Map<string, string>()
  const palette: Record<string, string> = {}
  const out = rows.map((r) => r.map((c) => {
    if (c === null) return '.'
    let ch = map.get(c)
    if (!ch) { ch = letters[map.size]; map.set(c, ch); palette[ch] = c }
    return ch
  }).join(''))
  return { w: out[0].length, h: out.length, rows: out, palette }
}

type PlayerSet = { idle: Px; walk: [Px, Px]; air: Px; crouch: Px; dead: Px }
const playerCache = new Map<string, PlayerSet>()

/** 옷차림 하나의 자세 그림. 웅크리기는 옆 대기 그림의 머리 + 몸통 두 줄 + 옆 걷기 0의 벌린 발(17줄) */
function playerSet(outfit: Outfit): PlayerSet {
  const key = outfitKey(outfit)
  const hit = playerCache.get(key)
  if (hit) return hit
  const sp = playerSprites(outfit, 'none')
  const idle = sp['player-idle-side'] as Px
  const w0 = sp['player-walk-side-0'] as Px
  const w1 = sp['player-walk-side-1'] as Px
  const grid = (p: Px) => p.rows.map((r) => [...r].map((ch) => (ch === '.' ? null : p.palette[ch])))
  const I = grid(idle)
  const W = grid(w0)
  const crouch = fromColors([...I.slice(0, 12), I[12], I[17], W[21], W[22], W[23]])
  const set: PlayerSet = { idle, walk: [w0, w1], air: w0, crouch, dead: flipY(idle) }
  playerCache.set(key, set)
  while (playerCache.size > 16) playerCache.delete(playerCache.keys().next().value!)
  return set
}

/** 캐릭터: 발 위치(sub 좌표 x,y). 옆모습 그림은 오른쪽을 본다 */
export function drawPlayer(g: CanvasRenderingContext2D, look: Outfit | null, x: number, y: number, o: { face?: number; pose?: Pose; time?: number; ghost?: boolean } = {}) {
  const set = playerSet(look ?? DEFAULT_OUTFIT)
  const pose = o.pose ?? 'idle'
  let p = set.idle
  if (pose === 'walk') p = set.walk[Math.floor((o.time ?? 0) / 130) % 2]
  else if (pose === 'air') p = set.air
  else if (pose === 'crouch') p = set.crouch
  else if (pose === 'dead') p = set.dead
  if ((o.face ?? 1) < 0) p = vary(`flip:${outfitKey(look ?? DEFAULT_OUTFIT)}:${pose}:${p === set.walk[1] ? 1 : 0}`, () => flipX(p))
  const cx = Math.round(x / 256)
  const bottom = Math.round(y / 256)
  g.save()
  if (o.ghost) g.globalAlpha = 0.6
  if (pose === 'dead') g.globalAlpha *= 0.75
  blit(g, p, cx - 8, bottom - p.h)
  g.restore()
}

/** 몸 높이(u): 이름표 자리 */
export const poseHeight = (pose: Pose) => (pose === 'crouch' ? 17 : 24)

// ── 작은 캔버스(frame)에 그려서 키우기 ──

let frameCanvas: HTMLCanvasElement | null = null

/** 월드 좌표로 그릴 작은 캔버스를 준비한다(1u = 1픽셀, 카메라 왼쪽 위 정수 칸에 맞춘다) */
export function beginFrame(cam: Cam, w: number, h: number): CanvasRenderingContext2D | null {
  const fw = Math.ceil(w / cam.scale) + 2
  const fh = Math.ceil(h / cam.scale) + 2
  if (!frameCanvas) frameCanvas = makeCanvas(fw, fh)
  if (!frameCanvas) return null
  if (frameCanvas.width !== fw || frameCanvas.height !== fh) { frameCanvas.width = fw; frameCanvas.height = fh }
  const g = frameCanvas.getContext('2d')!
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, fw, fh)
  g.imageSmoothingEnabled = false
  g.setTransform(1, 0, 0, 1, -Math.floor(cam.x), -Math.floor(cam.y))
  return g
}

/** 작은 캔버스를 화면 캔버스에 키워 붙인다 */
export function endFrame(main: CanvasRenderingContext2D, cam: Cam, dpr: number) {
  if (!frameCanvas) return
  const s = cam.scale * dpr
  main.setTransform(1, 0, 0, 1, 0, 0)
  main.imageSmoothingEnabled = false
  const ox = Math.round((cam.x - Math.floor(cam.x)) * s)
  const oy = Math.round((cam.y - Math.floor(cam.y)) * s)
  main.drawImage(frameCanvas, -ox, -oy, Math.round(frameCanvas.width * s), Math.round(frameCanvas.height * s))
}

const TAG_FONT = "11px 'Galmuri11', 'Pretendard Variable', sans-serif"
let fontAsked = false

export type Tag = { x: number; y: number; name: string; seat: number; ghost: boolean }

/**
 * 이름표들(화면 해상도): 월드 좌표(u)의 머리 위. 앞의 것일수록 위에 그린다(내 이름표를 맨 앞에 넣는다).
 * 겹치면 뒤의 이름표를 한 줄씩 위로 올린다(전체 맵 보기에서 출발 자리에 모여 있을 때).
 */
export function drawTags(main: CanvasRenderingContext2D, cam: Cam, dpr: number, tags: readonly Tag[]) {
  if (!fontAsked && typeof document !== 'undefined') {
    fontAsked = true
    void document.fonts?.load(TAG_FONT).catch(() => {})
  }
  main.save()
  main.setTransform(dpr, 0, 0, dpr, 0, 0)
  main.font = TAG_FONT
  main.textAlign = 'center'
  main.textBaseline = 'alphabetic'
  const boxes: { bx: number; by: number; bw: number; t: Tag; sx: number }[] = []
  for (const t of tags) {
    const sx = Math.round((t.x - cam.x) * cam.scale)
    const bw = Math.ceil(main.measureText(t.name).width) + 10
    const bx = Math.round(sx - bw / 2)
    let by = Math.round((t.y - cam.y) * cam.scale - 4 - 15)
    for (let guard = 0; guard < 8; guard++) {
      const hit = boxes.some((o) => bx < o.bx + o.bw + 2 && bx + bw + 2 > o.bx && by < o.by + 16 && by + 16 > o.by)
      if (!hit) break
      by -= 17
    }
    boxes.push({ bx, by, bw, t, sx })
  }
  // 뒤의 것부터 그려 앞의 것이 위에 오게
  for (let i = boxes.length - 1; i >= 0; i--) {
    const { bx, by, bw, t, sx } = boxes[i]
    main.globalAlpha = t.ghost ? 0.75 : 1
    main.fillStyle = '#1a0f08'
    main.fillRect(bx - 1, by - 1, bw + 2, 16)
    main.fillStyle = '#4a2e1a'
    main.fillRect(bx, by, bw, 14)
    main.fillStyle = SEAT_COLORS[t.seat % SEAT_COLORS.length]
    main.fillRect(bx, by + 12, bw, 2)
    main.fillStyle = '#fff3d0'
    main.fillText(t.name, sx, by + 11)
  }
  main.restore()
}

/** 상자 칸 그림(작은 캔버스): 사물 하나를 가운데에, 정수 배율 */
export function drawItemIcon(cv: HTMLCanvasElement, item: ItemId, size = 56) {
  const g = cv.getContext('2d')
  if (!g) return
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  cv.width = Math.round(size * dpr)
  cv.height = Math.round(size * dpr)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, cv.width, cv.height)
  g.imageSmoothingEnabled = false
  const cells = itemCells(item, 0)
  const cw = item === 'bomb' ? 1 : Math.max(...cells.map((c) => c[0])) + 1
  const ch = item === 'bomb' ? 1 : Math.max(...cells.map((c) => c[1])) + 1
  const s2 = Math.max(1, Math.floor(Math.min((cv.width - 4) / (cw * U), (cv.height - 4) / (ch * U))))
  const ox = Math.round(cv.width / 2 - (cw * U * s2) / 2)
  const oy = Math.round(cv.height / 2 - (ch * U * s2) / 2)
  g.setTransform(s2, 0, 0, s2, ox, oy)
  drawItem(g, item, 0, 0, 0, { t: 20, dir: 0 })
}
