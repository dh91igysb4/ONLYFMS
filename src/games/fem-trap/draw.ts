// 펨트랩 캔버스 그리기(설계 §6·§8, 그림 개편 2026-12-09). 그림 자료는 art.ts(밸리 결 픽셀 그림), 캐릭터는 각자의 펨타듀 밸리 캐릭터.
// 1u = 그림 1픽셀인 작은 캔버스(frame)에 월드를 정수 좌표로 그린 뒤 화면 캔버스에 가장 가까운 이웃으로 키운다(픽셀이 번지지 않는다).
// 이름표·숫자 같은 글자는 키운 뒤 화면 해상도로 덧그린다.
// 캔버스 내부 색과 좌석 색 SEAT_COLORS는 CLAUDE.md 색 예외(펨트랩 캔버스 내부 색·좌석 색).
import { CELL_U, COLS, ROWS, type MapDef } from './maps.ts'
import { BOMB_RADIUS, isBomb, itemCells, type ItemId, type Placed } from './items.ts'
import {
  CANNON_EVERY, CANNON_FIRST, CRUMBLE_DELAY, DOOR_PERIOD, DOOR_SHUT, FAN_LEN, FLAME_LEN, FLAME_ON, FLAME_PERIOD, FLIP_PERIOD, HOLE_R,
  PORTAL_OPEN, PORTAL_PERIOD, SPIN_R, TRIG_DELAY, TRIG_UP, WRECK_L, MOVER_LEN, PLAT_H, WHEEL_R, WHEEL_W,
  moverAt, carryOffset, type Mover,
  bulletsAt, cannonDir, flameDir, flameOn, launchDir, launcherLoaded, flipSide, portalOpen, sawPos, sawRail, spinPos, trigUp, wreckPos, type Body, type World,
  ARROW_EVERY, ARROW_FIRST, BEE_WAIT, BOX_DELAY, BOX_SHOW, PLANT_DELAY, PLANT_HIT, PUMP_ON, PUMP_PERIOD, TIRE_PERIOD,
  cartX, icicleAt, icicleShake, moverLive, pickThere, hiveFull, pumpOn, pumpWarn, gliderWarn, stoneWarn, tirePhase,
  FIRE_WARN, GLIDER_EVERY, GLIDER_FIRST, STONE_EVERY, STONE_FIRST, boxerFires,
} from './physics.ts'
import { ART13, RAIL, STREAM } from './itemArt13.ts'
import { ART, NOPLACE, THEMES, flipX, flipY, paintMap, rotN, type Px } from './art.ts'
import { ART3, PORTAL_COLORS } from './itemArt.ts'
import type { FatePose } from './fx.ts'
import { playerSprites, outfitKey } from '../fishing/outfit.ts'
import { DEFAULT_OUTFIT, type Outfit } from '../fishing/wardrobe.ts'

/** 좌석 색(이름표·점수 칩·놓은 사람 점). 밸리 팔레트의 산호·청록·겨자·풀·라일락 */
export const SEAT_COLORS = ['#f27d5e', '#58a3b0', '#eaa53c', '#78b85c', '#b48cd9']

export const W_U = COLS * CELL_U
export const H_U = ROWS * CELL_U
const U = CELL_U
const FLAME_LEN_MAX = FLAME_LEN

export type Cam = { x: number; y: number; scale: number }

/** 맵 전체가 보이는 카메라. 픽셀이 고르게 보이도록 기기 픽셀 배율을 정수로 내리되, 화면이 20% 넘게 줄면 그대로 둔다 */
export function fitCam(w: number, h: number, dpr = 1): Cam {
  let scale = Math.min(w / W_U, h / H_U)
  const whole = Math.floor(scale * dpr)
  if (whole >= 1 && whole / (scale * dpr) >= 0.8) scale = whole / dpr
  return { scale, x: (w / scale - W_U) / -2, y: (h / scale - H_U) / -2 }
}

const clampCam = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)))
/** 기기 픽셀 배율이 정수가 되게(1 이상일 때) */
const snapScale = (scale: number, dpr: number) => (scale * dpr >= 1 ? Math.round(scale * dpr) / dpr : scale)

/**
 * 달리기 카메라: (px, py)를 화면 가운데 조금 아래에 두고 화면 높이에 약 14칸이 보이게(기기 픽셀 배율은 정수), 맵 밖은 보이지 않게.
 * px·py는 카메라가 바라볼 자리(u, 화면이 미리 앞쪽으로 당겨 둔다)
 */
export function followCam(w: number, h: number, px: number, py: number, dpr = 1): Cam {
  const fit = fitCam(w, h, dpr)
  const scale = snapScale(Math.max(fit.scale, Math.min(h / (14 * U), w / (18 * U))), dpr)
  const vw = w / scale
  const vh = h / scale
  return { scale, x: clampCam(px - vw / 2, 0, W_U - vw), y: clampCam(py - vh * 0.55, 0, H_U - vh) }
}

/** 배치 카메라에서 칸이 이보다 작아지면(화면 px) 맵 전체 대신 키워서 옆으로 민다 */
const MIN_CELL_PX = 18

/** 배치 카메라가 맵 전체를 보여 주는가 */
export function placeFits(w: number, h: number, dpr = 1): boolean {
  return fitCam(w, h, dpr).scale * U >= MIN_CELL_PX
}

/**
 * 고르기·배치 카메라: 맵 전체가 칸 18px 이상으로 들어가면 전체를, 아니면 세로를 맞추되 칸이 18px 이상이 되게 키우고
 * (cx, cy)(u, 보는 가운데)로 민다. 맵 밖은 보이지 않게 가운데를 고친다
 */
export function placeCam(w: number, h: number, cx: number, cy: number, dpr = 1): Cam {
  if (placeFits(w, h, dpr)) return fitCam(w, h, dpr)
  const raw = Math.max(MIN_CELL_PX / U, h / H_U)
  // 기기 픽셀 배율을 정수로 맞추다 칸이 너무 작아지면 맞추지 않는다
  const snapped = snapScale(raw, dpr)
  const scale = snapped * U >= MIN_CELL_PX ? snapped : raw
  const vw = w / scale
  const vh = h / scale
  return { scale, x: clampCam(cx - vw / 2, 0, W_U - vw), y: clampCam(cy - vh / 2, 0, H_U - vh) }
}

/** 카메라가 보여 주는 가운데(u) */
export const camCenter = (c: Cam, w: number, h: number): [number, number] => [c.x + w / c.scale / 2, c.y + h / c.scale / 2]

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

/** 출발 보호가 끝나는 지점. 달리기와 배치 미리보기 양쪽에서 같은 선을 그린다. */
export function drawStartLine(g: CanvasRenderingContext2D, map: MapDef) {
  const zone = map.startZone
  if (!zone) return
  const x = zone.right * U
  const y = zone.bottom * U
  g.fillStyle = '#59efd91e'
  g.fillRect(0, zone.top * U, x, y - zone.top * U)
  for (let i = zone.top * U; i < y; i += 10) {
    g.fillStyle = '#12424c'
    g.fillRect(x - 2, i, 4, 7)
    g.fillStyle = '#89fff0'
    g.fillRect(x - 1, i + 1, 2, 5)
  }
}

// ── 사물 ──

/** 사물 그리기 옵션. t: 걸음(달리기면 달리기 걸음, 아니면 미리보기 걸음), body: 내 달리기 몸(무너짐·숨은 가시·캐논처럼 사람마다 다른 것) */
export type ItemOpts = {
  t?: number
  owner?: number
  dir?: number
  ghost?: 'ok' | 'bad'
  id?: number
  /** 무너지는 발판이 지난 라운드까지 밟힌 수 */
  hits?: number
  body?: Body | null
  world?: World | null
  /** 순간이동 문 짝 번호(-1 짝 없음) */
  pair?: number
  /** 스프링이 눌린 뒤 ms */
  springMs?: number
  /** 상자 그림: 위험한 모습(불·가시·닫힌 문)을 보여 준다 */
  icon?: boolean
  /** 범위 표시(놓는 중) */
  hint?: boolean
  /** 눕힌 순간이동 문을 돌려 그리는 중(안에서만) */
  flatPass?: boolean
}

const STEEL_DARK = '#454858'
const STEEL = '#8d91a3'

/** 칸 사이 점선 원·호(범위 표시) */
function dotArc(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, a0: number, a1: number, color: string) {
  g.fillStyle = color
  const n = Math.max(8, Math.round((r * Math.abs(a1 - a0)) / 7))
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2)
  }
}

/** 점 사슬(굵기 2) */
function chain(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 4))
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n)
    const y = Math.round(y0 + ((y1 - y0) * i) / n)
    g.fillStyle = '#1e1f28'
    g.fillRect(x - 2, y - 2, 4, 4)
    g.fillStyle = i % 2 === 0 ? STEEL : STEEL_DARK
    g.fillRect(x - 1, y - 1, 2, 2)
  }
}

/** 움직이는 발판 판자 하나(왼쪽 위 lx,ty, 폭 w, u 단위) */
function plank(g: CanvasRenderingContext2D, lx: number, ty: number, w: number) {
  const x = Math.round(lx)
  const y = Math.round(ty)
  const h = PLAT_H / 256
  g.fillStyle = '#3b2a22'
  g.fillRect(x, y, w, h)
  g.fillStyle = '#c8925a'
  g.fillRect(x + 1, y + 1, w - 2, h - 2)
  g.fillStyle = '#e9c58e'
  g.fillRect(x + 1, y + 1, w - 2, 2)
  g.fillStyle = '#a2703f'
  g.fillRect(x + 1, y + h - 3, w - 2, 2)
  // 판자 이음매와 끝 쇠붙이
  g.fillStyle = '#7a4f2a'
  for (let i = 24; i < w; i += 24) g.fillRect(x + i, y + 3, 1, h - 5)
  g.fillStyle = '#454858'
  g.fillRect(x + 1, y + 1, 4, h - 2)
  g.fillRect(x + w - 5, y + 1, 4, h - 2)
  g.fillStyle = '#c3c7d3'
  g.fillRect(x + 2, y + 3, 2, 2)
  g.fillRect(x + w - 4, y + 3, 2, 2)
}

/** 눌린 스프링: 코일 넷째 줄을 빼고 위판을 내린 그림 */
const springSquash = (): Px => {
  const p = ART.spring
  const keep = p.rows.filter((_, y) => !(y >= 10 && y <= 15))
  return { ...p, rows: [...Array(p.h - keep.length).fill('.'.repeat(p.w)), ...keep] }
}

/** 돌림 rot의 그림(오른쪽 기준 → 아래·왼쪽·위) */
const turned = (key: string, p: Px, rot: number) => (rot % 4 === 0 ? p : vary(`${key}:${rot % 4}`, () => rotN(p, rot)))
/** 받침이 밑에 있는 그림의 돌림(v13): 왼쪽은 좌우만 뒤집고(받침이 밑에 남는다), 아래·위는 돌린다 */
const facing = (key: string, p: Px, rot: number) => (rot % 4 === 0 ? p : rot % 4 === 2 ? vary(`${key}:f`, () => flipX(p)) : turned(key, p, rot))
/** 앞으로 길게 뻗는 그림(오른쪽 기준, 높이 24)을 돌림에 맞춰 칸 (px, py)에서 뻗게 놓는다 */
function reach(g: CanvasRenderingContext2D, key: string, p: Px, rot: number, px: number, py: number) {
  const r = rot % 4
  const q = turned(key, p, r)
  const extra = p.w - U
  blit(g, q, r === 2 ? px - extra : px, r === 3 ? py - extra : py)
}

/** 사물 하나(칸 좌표 x,y, 돌림 rot) */
export function drawItem(g: CanvasRenderingContext2D, item: ItemId, x: number, y: number, rot: number, o: ItemOpts = {}) {
  const t = o.t ?? 0
  const px = x * U
  const py = y * U
  const cells = itemCells(item, rot)
  const id = o.id ?? -1
  const body = o.body ?? null
  const each = (p: Px) => { for (const [dx, dy] of cells) blit(g, p, px + dx * U, py + dy * U) }
  g.save()
  if (isBomb(item) && o.ghost) {
    const r = BOMB_RADIUS[item] ?? 1
    g.fillStyle = o.ghost === 'ok' ? 'rgba(242,125,94,0.28)' : 'rgba(42,33,53,0.2)'
    g.fillRect(px - r * U, py - r * U, (2 * r + 1) * U, (2 * r + 1) * U)
  }
  if (o.ghost) g.globalAlpha = 0.72
  const hintC = 'rgba(255,243,196,0.75)'
  switch (item) {
    case 'crate': each(ART.crate); break
    case 'beam': each(ART.beam); break
    case 'ice': each(ART.ice); break
    case 'glue': each(ART.glue); break
    case 'honey': {
      if (o.icon) { blit(g, ART13.honey, px, py); break }
      // 꿀(v15)은 칸의 한 테두리에 칠한 접착제(돌림 0 오른쪽·1 아래·2 왼쪽·3 위). 판자와 그 밑 칸 사이면 판자 밑면까지 꿀 줄기로 잇는다
      const r = ((rot % 4) + 4) % 4
      for (const q of o.world?.strands ?? []) {
        if (q.host !== o.world?.carry.get(id) || q.x !== x || !((r === 1 && q.y === y + 1) || (r === 3 && q.y === y))) continue
        const qy = q.y * U
        const top = qy - U + PLAT_H / 256
        for (const sx of [px + 5, px + 16]) {
          g.fillStyle = '#6b3f12'
          g.fillRect(sx - 1, top, 4, qy - top + 2)
          g.fillStyle = '#e8a33a'
          g.fillRect(sx, top, 2, qy - top + 2)
          g.fillStyle = '#f6cd6e'
          g.fillRect(sx, top, 1, qy - top + 2)
        }
      }
      if (r === 0) blit(g, ART13.honeyV, px + U - 5, py - 1)
      else if (r === 2) blit(g, ART13.honeyV, px - 5, py - 1)
      else if (r === 1) blit(g, ART13.honeyH, px - 1, py + U - 5)
      else blit(g, ART13.honeyH, px - 1, py - 5)
      break
    }
    case 'crumble': case 'brick': {
      const at = body?.crumble[id]
      // 무너짐은 몸 걸음으로 센다(t는 내 세계 시계라 모래시계를 주우면 느리다)
      const ct = body ? body.t + Math.max(0, t - body.wt) : t
      const el = at === undefined ? -1 : ct - at
      const gone = el >= CRUMBLE_DELAY
      // 밟힌 만큼 금이 간다(v12): 지난 라운드까지(hits) + 이번 달리기에서 지금까지
      const worn = (o.hits ?? 0) + (body?.hitAt[id]?.filter((v) => v <= ct).length ?? 0)
      const stage = el < 0 ? Math.min(2, worn) : 3
      const shake = el >= 0 && !gone ? ((t >> 1) % 2 === 0 ? 1 : -1) * (el > CRUMBLE_DELAY / 2 ? 1 : el % 4 < 2 ? 1 : 0) : 0
      if (gone) g.globalAlpha *= 0.18
      for (const [dx, dy] of cells) blit(g, ART.crumble[(x + dx + y + dy) % 3][stage], px + dx * U + shake, py + dy * U + (stage === 3 && !gone ? 1 : 0))
      break
    }
    case 'plank':
      blit(g, rot % 2 === 0 ? vary('plank:h', () => rotN(ART.plankV, 1)) : ART.plankV, px, py)
      break
    case 'spikes': blit(g, turned('spikes', ART.spikes, o.dir ?? 0), px, py); break
    case 'spring': {
      const pressed = (o.springMs ?? 1e9) < 140
      blit(g, turned(pressed ? 'springP' : 'spring', pressed ? vary('springP', springSquash) : ART.spring, rot), px, py)
      break
    }
    case 'belt': {
      // v9: 0 가로 →, 1 세로(윗면 →), 2 가로 ←, 3 세로(윗면 ←)
      const f = Math.floor(t / 4) % 6
      const r = rot % 4
      const p = r === 0 ? ART.belt[f] : r === 2 ? vary(`belt:${f}`, () => flipX(ART.belt[f])) : vary(`belt:${r}:${f}`, () => rotN(r === 1 ? ART.belt[f] : flipX(ART.belt[f]), r === 1 ? 1 : 3))
      blit(g, p, px, py)
      break
    }
    case 'cannon': {
      const [cx, cy] = cannonDir(rot)
      // 탄은 칸 한가운데 줄로 나간다. 가로 대포도 포신이 가운데 오게 아래 그림을 돌려 쓴다(옛 옆 그림은 포신이 칸 위쪽이라 탄과 어긋났다)
      const p = cy === 0
        ? (cx > 0 ? vary('cannon:r', () => rotN(ART.cannonDown, 3)) : vary('cannon:l', () => rotN(ART.cannonDown, 1)))
        : (cy > 0 ? ART.cannonDown : vary('cannon:u', () => flipY(ART.cannonDown)))
      // 쏘기 직전 0.25초 움찔
      const since = t - CANNON_FIRST
      const recoil = since >= 0 && since % CANNON_EVERY < 6 ? 1 : 0
      blit(g, p, px - cx * recoil, py - cy * recoil)
      break
    }
    case 'sawrail': {
      const vert = rot % 2 === 1
      blit(g, vert ? vary('rail:v', () => rotN(ART.rail, 1)) : ART.rail, px, py)
      const sr = sawRail(x, y, rot)
      const [sx, sy] = sawPos({ ...sr, by: 0 }, t)
      blit(g, ART.saw[Math.floor(t / 3) % 4], sx / 256 - 12, sy / 256 - 12)
      break
    }
    case 'bomb': blit(g, ART.bomb[Math.floor(t / 10) % 2], px, py); break
    case 'tnt': blit(g, ART3.tnt[Math.floor(t / 10) % 2], px, py); break
    case 'megabomb': blit(g, ART3.megabomb[Math.floor(t / 8) % 2], px, py); break
    case 'spikeball': blit(g, ART3.spikeball, px, py); break
    case 'flipper': {
      // dir 0: 위·아래로, 1: 왼쪽·오른쪽으로. 바뀌기 0.3초 전부터 반대쪽 가시가 삐죽 나온다
      const side = o.icon ? 0 : flipSide(t) ^ (rot % 4 >= 2 ? 1 : 0)
      const p = t % FLIP_PERIOD
      const strip = (s: number) => {
        // s: 0 위 / 1 아래 (dir 0), 0 왼쪽 / 1 오른쪽 (dir 1)
        if (rot % 2 === 0) return s === 0 ? { p: ART3.flipSpikes, x: px + 2, y: py - 8, ix: 0, iy: 1 } : { p: vary('flip:d', () => flipY(ART3.flipSpikes)), x: px + 2, y: py + U, ix: 0, iy: -1 }
        return s === 0 ? { p: vary('flip:l', () => rotN(ART3.flipSpikes, 3)), x: px - 8, y: py + 2, ix: 1, iy: 0 } : { p: vary('flip:r', () => rotN(ART3.flipSpikes, 1)), x: px + U, y: py + 2, ix: -1, iy: 0 }
      }
      if (!o.icon && p >= FLIP_PERIOD - 18) {
        const peek = strip(1 - side)
        const k = 8 - Math.floor(((p - (FLIP_PERIOD - 18)) * 4) / 18) - 1
        blit(g, peek.p, peek.x + peek.ix * k, peek.y + peek.iy * k)
      }
      const on = strip(side)
      const grow = o.icon ? 0 : Math.max(0, 6 - p)
      blit(g, on.p, on.x + on.ix * grow, on.y + on.iy * grow)
      blit(g, ART3.flipBlock, px, py)
      break
    }
    case 'flame': {
      const r8 = ((rot % 8) + 8) % 8
      const diag = r8 % 2 === 1
      const r = r8 >> 1
      const [dx, dy] = flameDir(r8)
      // 대각선 그림은 오른쪽 위(7)가 원본: ↘ 위아래 뒤집기, ↙ 둘 다, ↖ 좌우 뒤집기
      const orient = (key: string, p: Px) => {
        if (r8 === 7) return p
        return vary(`${key}:d${r8}`, () => (r8 === 1 ? flipY(p) : r8 === 3 ? flipX(flipY(p)) : flipX(p)))
      }
      blit(g, diag ? orient('dnozzle', ART3.flameNozzleDiag) : turned('nozzle', ART3.flameNozzle, r), px, py)
      const len = o.icon ? 1 : o.world?.flames.find((f) => f.id === id)?.len ?? FLAME_LEN_MAX
      const p = ((t % FLAME_PERIOD) + FLAME_PERIOD) % FLAME_PERIOD
      const f = Math.floor(t / 3) % 3
      if (o.icon || flameOn(t)) {
        for (let i = 1; i <= len; i++) {
          const tip = i === len
          if (diag) blit(g, orient(tip ? `dftip${f}` : `dfl${f}`, tip ? ART3.flameDiagTip[f] : ART3.flameDiag[f]), px + dx * i * U + U / 2 - 20, py + dy * i * U + U / 2 - 20)
          else blit(g, turned(tip ? `ftip${f}` : `fl${f}`, tip ? ART3.flameTip[f] : ART3.flame[f], r), px + dx * i * U, py + dy * i * U)
        }
      } else if (p >= FLAME_ON - 30 && p < FLAME_ON && len > 0) {
        // 불 붙기 전: 주둥이에서 불똥이 튄다
        g.fillStyle = (p >> 1) % 2 === 0 ? '#ffd36a' : '#f28c3a'
        const mx = px + U / 2 + dx * (U / 2 + 2)
        const my = py + U / 2 + dy * (U / 2 + 2)
        for (let i = 0; i < 3; i++) {
          const k = (p * 3 + i * 5) % 9
          const side = i * 3 - 3
          g.fillRect(Math.round(mx + dx * k + (diag ? side / 2 : dy !== 0 ? side : 0)), Math.round(my + dy * k - (diag ? side / 2 : 0) + (!diag && dx !== 0 ? side : 0)), 2, 2)
        }
      }
      if (o.hint && !o.icon) {
        g.fillStyle = 'rgba(242,125,94,0.22)'
        const n = FLAME_LEN_MAX
        if (diag) for (let i = 1; i <= n; i++) g.fillRect(px + dx * i * U, py + dy * i * U, U, U)
        else g.fillRect(dx < 0 ? px - n * U : dx > 0 ? px + U : px, dy < 0 ? py - n * U : dy > 0 ? py + U : py, dx !== 0 ? n * U : U, dy !== 0 ? n * U : U)
      }
      break
    }
    case 'spinsaw': {
      const cx = px + U / 2
      const cy = py + U / 2
      if (o.hint) dotArc(g, cx, cy, SPIN_R / 256, 0, Math.PI * 2, hintC)
      const [bx, by] = o.icon ? [(x * U + U / 2 + SPIN_R / 256) * 256, cy * 256] : spinPos({ x, y, dir: rot }, t)
      chain(g, cx, cy, bx / 256, by / 256)
      blit(g, ART3.spinHub, px, py)
      blit(g, ART.saw[Math.floor(t / 2) % 4], bx / 256 - 12, by / 256 - 12)
      break
    }
    case 'hole': {
      const cx = px + U / 2
      const cy = py + U / 2
      if (o.hint) dotArc(g, cx, cy, HOLE_R / 256, 0, Math.PI * 2, 'rgba(167,123,214,0.8)')
      // 빨려 들어가는 점
      if (!o.icon) {
        for (let i = 0; i < 10; i++) {
          const k = 1 - (((t + i * 23) % 90) / 90)
          const a = i * 2.4 + t * 0.06 + (1 - k) * 2
          const r = (HOLE_R / 256) * k
          g.fillStyle = i % 3 === 0 ? '#e6d4ff' : '#a77bd6'
          g.globalAlpha = (o.ghost ? 0.72 : 1) * Math.min(1, (1 - k) * 2.2)
          g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 2, 2)
        }
        g.globalAlpha = o.ghost ? 0.72 : 1
      }
      blit(g, ART3.vortex[Math.floor(t / 6) % 4], cx - 20, cy - 20)
      break
    }
    case 'fan': {
      // 2칸(v6): 칸마다 선풍기 그림과 바람 줄
      const r = rot % 4
      const [dx, dy] = cannonDir(r)
      const art = turned(`fan${Math.floor(t / 2) % 3}`, ART3.fan[Math.floor(t / 2) % 3], r)
      for (const [cdx, cdy] of cells) {
        const qx = px + cdx * U
        const qy = py + cdy * U
        blit(g, art, qx, qy)
        const len = o.icon ? 1 : o.world?.fans.find((f) => f.id === id && f.x === x + cdx && f.y === y + cdy)?.len ?? FAN_LEN
        if (o.hint && !o.icon) {
          g.fillStyle = 'rgba(255,255,255,0.18)'
          g.fillRect(dx < 0 ? qx - FAN_LEN * U : dx > 0 ? qx + U : qx, dy < 0 ? qy - FAN_LEN * U : dy > 0 ? qy + U : qy, dx !== 0 ? FAN_LEN * U : U, dy !== 0 ? FAN_LEN * U : U)
        }
        // 바람 줄
        g.fillStyle = 'rgba(255,255,255,0.7)'
        const L = len * U
        for (let i = 0; i < len * 3; i++) {
          const along = (t * 4 + i * 29 + (cdx + cdy) * 13) % Math.max(1, L)
          const across = 4 + ((i * 7 + (cdx + cdy) * 5) % 16)
          const seg = 7
          const fade = along > L - 10 ? 0.3 : 1
          g.globalAlpha = (o.ghost ? 0.72 : 1) * fade
          if (dx !== 0) g.fillRect(Math.round(dx > 0 ? qx + U + along : qx - along - seg), qy + across, seg, 1)
          else g.fillRect(qx + across, Math.round(dy > 0 ? qy + U + along : qy - along - seg), 1, seg)
        }
        g.globalAlpha = o.ghost ? 0.72 : 1
      }
      break
    }
    case 'portal': {
      // 눕힌 문(돌림 홀수, v9)은 세운 문 그림을 돌려 그린다
      if (rot % 2 === 1 && !o.flatPass) {
        g.save()
        g.translate(px + 2 * U, py)
        g.rotate(Math.PI / 2)
        drawItem(g, item, 0, 0, 0, { ...o, ghost: undefined, flatPass: true })
        g.restore()
        break
      }
      const pair = o.pair ?? -1
      const open = o.icon || (pair >= 0 && portalOpen(t))
      const p = t % PORTAL_PERIOD
      const blink = !o.icon && open && p >= PORTAL_OPEN - 30 && (p >> 2) % 2 === 0
      const cols = pair >= 0 ? PORTAL_COLORS[pair % PORTAL_COLORS.length] : ['#2a2135', '#4a3b4f', '#6b6573'] as [string, string, string]
      const f = Math.floor(t / 5) % 3
      const sw = vary(`swirl:${pair}:${f}`, () => ({ ...ART3.portalSwirl[f], palette: { a: cols[0], b: cols[1], c: cols[2] } }))
      g.save()
      g.globalAlpha *= open ? (blink ? 0.45 : 1) : 0.28
      blit(g, sw, px, py)
      g.restore()
      blit(g, ART3.portalFrame, px, py)
      if (pair >= 0) {
        // 짝 색 보석
        g.fillStyle = '#1e1f28'
        g.fillRect(px + 9, py + 1, 6, 5)
        g.fillStyle = cols[1]
        g.fillRect(px + 10, py + 2, 4, 3)
        g.fillStyle = cols[2]
        g.fillRect(px + 10, py + 2, 2, 1)
      }
      break
    }
    case 'door': {
      const vert = rot % 2 === 0
      const p = o.icon ? 0 : ((t % DOOR_PERIOD) + DOOR_PERIOD) % DOOR_PERIOD
      // 문짝이 얼마나 올라갔나(0 닫힘 ~ 37 다 열림): 닫히기 0.13초 전부터 내려오고, 열린 뒤 0.13초에 걸쳐 올라간다
      const MOVE = 8
      let off = 37
      if (p < DOOR_SHUT) off = 0
      else if (p < DOOR_SHUT + MOVE) off = Math.round(((p - DOOR_SHUT) / MOVE) * 37)
      else if (p >= DOOR_PERIOD - MOVE) off = Math.round(((DOOR_PERIOD - p) / MOVE) * 37)
      const warn = !o.icon && p >= DOOR_PERIOD - 40
      const lamp = p < DOOR_SHUT ? '#e0584a' : warn ? ((p >> 2) % 2 === 0 ? '#ffd36a' : '#e0584a') : '#78b85c'
      if (vert) {
        g.save()
        g.beginPath()
        g.rect(px + 2, py + 5, 20, 38)
        g.clip()
        blit(g, ART3.doorPanel, px + 2, py + 6 - off)
        g.restore()
        blit(g, ART3.doorFrame, px, py)
        g.fillStyle = lamp
        g.fillRect(px + 10, py + 2, 4, 2)
      } else {
        g.save()
        g.beginPath()
        g.rect(px + 5, py + 2, 38, 20)
        g.clip()
        blit(g, vary('door:ph', () => rotN(ART3.doorPanel, 1)), px + 6 + off, py + 2)
        g.restore()
        blit(g, vary('door:fh', () => rotN(ART3.doorFrame, 1)), px, py)
        g.fillStyle = lamp
        g.fillRect(px + 44, py + 10, 2, 4)
      }
      break
    }
    case 'launcher': {
      // 2×2칸. 사람이나 대포 탄이 들어 있으면 흔들리고 포구에서 불똥이 튄다
      const inside = !!body?.inside && body.inside.id === id
      const loaded = inside || (!!o.world && id !== undefined && launcherLoaded(o.world, id, t))
      const shake = loaded ? ((t >> 1) % 2 === 0 ? 1 : -1) : 0
      // v9: 0 ↗ · 1 ↘ · 2 ↙ · 3 ↖ (원본 그림은 ↗)
      const [ld, up] = launchDir(rot)
      const art = ld > 0 ? (up ? ART3.launcher : vary('launch:d', () => flipY(ART3.launcher))) : up ? vary('launch:l', () => flipX(ART3.launcher)) : vary('launch:ld', () => flipX(flipY(ART3.launcher)))
      blit(g, art, px + shake, py)
      if (loaded) {
        const el = inside ? t - body!.inside!.t : 8
        g.fillStyle = (t >> 1) % 2 === 0 ? '#ffd36a' : '#f28c3a'
        const mx = ld > 0 ? px + 40 : px + 4
        const my = up ? py + 1 : py + 42
        for (let i = 0; i < Math.min(5, 1 + (el >> 3)); i++) g.fillRect(mx + ((i * 5 + t) % 5) - 2, my + ((i * 3 + t) % 5), 2, 2)
      }
      break
    }
    case 'trigger': {
      const at = body?.trig[id]
      const el = at === undefined ? -1 : t - at
      const up = o.icon || (!!body && trigUp(body, id, t))
      const armed = el >= 0 && el < TRIG_DELAY
      if (up) {
        const k = o.icon ? 99 : el - TRIG_DELAY
        const rise = Math.min(10, k * 3, (TRIG_UP - k) * 3)
        // v9: 돌림 0 위 · 1 오른쪽 · 2 아래 · 3 왼쪽으로 솟는다(가시 그림 18×10)
        const r = rot % 4
        const sp = turned('trigSp', ART3.trigSpikes, r)
        if (r === 0) blit(g, sp, px + 3, py - rise)
        else if (r === 1) blit(g, sp, px + U + rise - 10, py + 3)
        else if (r === 2) blit(g, sp, px + 3, py + U + rise - 10)
        else blit(g, sp, px - rise, py + 3)
      }
      blit(g, armed && (t >> 1) % 2 === 0 ? ART3.trigArmed : ART3.trig, px, py + (armed ? 1 : 0))
      break
    }
    // 한쪽 문(v9): 0 → · 1 ↓ · 2 ← · 3 ↑ 으로만 지나간다
    case 'gate': blit(g, rot % 4 === 0 ? ART3.gate : rot % 4 === 2 ? vary('gate:l', () => flipX(ART3.gate)) : turned('gate', ART3.gate, rot), px, py); break
    // 계단(v9): 0 ◢ · 1 ◣ · 2 ◤ · 3 ◥
    case 'stairs': {
      const r = rot % 4
      blit(g, r === 0 ? ART3.stairs : vary(`stairs:${r}`, () => (r === 1 ? flipX(ART3.stairs) : r === 2 ? flipX(flipY(ART3.stairs)) : flipY(ART3.stairs))), px, py)
      break
    }
    case 'scaffold': blit(g, rot % 2 === 1 ? vary('scaffold:v', () => rotN(ART3.scaffold, 1)) : ART3.scaffold, px, py); break
    case 'hay': blit(g, ART3.hay, px, py); break
    // 움직이는 발판(v10): 3칸 판자가 레일을 따라 4칸을 오간다
    case 'mover': {
      const r = rot % 4
      const m: Mover = { id, key: 0, kind: 'line', x, y, dir: r, k: 0, w: 3 * U * 256, by: -1 }
      const [ex, ey] = cannonDir(r)
      const len = MOVER_LEN * U
      const ry = py + PLAT_H / 512
      g.fillStyle = o.hint ? hintC : 'rgba(42,33,53,0.35)'
      for (let i = 0; i <= len; i += 4) {
        g.fillRect(px + 1.5 * U + ex * i - 1, ry + ey * i - 1, 2, 2)
      }
      g.fillStyle = 'rgba(42,33,53,0.5)'
      for (const e of [0, len]) g.fillRect(px + 1.5 * U + ex * e - 2, ry + ey * e - 2, 4, 4)
      if (o.hint && !o.icon) {
        g.fillStyle = 'rgba(255,243,196,0.18)'
        g.fillRect(px + Math.min(0, ex * len), py + Math.min(0, ey * len), 3 * U + Math.abs(ex) * len, PLAT_H / 256 + Math.abs(ey) * len)
      }
      const [lx, ty] = o.icon ? [px * 256, py * 256] : moverAt(m, t)
      plank(g, lx / 256, ty / 256, 3 * U)
      // 가는 쪽 화살
      g.fillStyle = '#fff3d0'
      const ax = lx / 256 + 1.5 * U
      const ay = ty / 256 + PLAT_H / 512
      if (ex !== 0) for (let i = 0; i < 3; i++) g.fillRect(ax + ex * i - 1, ay - 2 + i, 1, 4 - 2 * i)
      else for (let i = 0; i < 3; i++) g.fillRect(ax - 2 + i, ay + ey * i - 1, 4 - 2 * i, 1)
      break
    }
    // 회전 발판(v10): 굴대 둘레를 판자 넷이 수평을 지키며 돈다
    case 'wheel': {
      const cx = px + U / 2
      const cy = py + U / 2
      if (o.hint) dotArc(g, cx, cy, WHEEL_R / 256, 0, Math.PI * 2, hintC)
      const tops: [number, number][] = []
      for (let k = 0; k < 4; k++) {
        const m: Mover = { id, key: k, kind: 'wheel', x, y, dir: rot % 4, k, w: WHEEL_W, by: -1 }
        const [lx, ty] = moverAt(m, o.icon ? 0 : t)
        tops.push([lx / 256, ty / 256])
        chain(g, cx, cy, lx / 256 + WHEEL_W / 512, ty / 256)
      }
      blit(g, ART3.spinHub, px, py)
      for (const [lx, ty] of tops) plank(g, lx, ty, WHEEL_W / 256)
      break
    }
    // ── v13 사물 ──
    case 'arrow': {
      const since = t - ARROW_FIRST
      const [ex, ey] = cannonDir(rot)
      const kick = since >= 0 && since % ARROW_EVERY < 4 ? 1 : 0
      blit(g, facing('crossbow', ART13.crossbow, rot), px - ex * kick, py - ey * kick)
      break
    }
    case 'sling': {
      const warn = !o.icon && stoneWarn(t)
      blit(g, facing(warn ? 'slingPull' : 'sling', warn ? ART13.slingPull : ART13.sling, rot), px + (warn && (t >> 1) % 2 === 0 ? 1 : 0), py)
      if (warn) drawAlert(g, px + U / 2, py, t, warnLeft(t, STONE_FIRST, STONE_EVERY))
      break
    }
    case 'glider': {
      const warn = !o.icon && gliderWarn(t)
      blit(g, rot % 2 === 1 ? vary('glider:f', () => flipX(ART13.gliderTube)) : ART13.gliderTube, px + (warn && (t >> 1) % 2 === 0 ? 1 : 0), py)
      if (warn) drawAlert(g, px + U / 2, py, t, warnLeft(t, GLIDER_FIRST, GLIDER_EVERY))
      const m = o.world?.movers.find((q) => q.id === id && q.kind === 'glider')
      if (m && !o.icon && moverLive(m, t, body)) {
        const [lx, ty] = moverAt(m, t)
        const lf = ART13.leaf[(t >> 3) % 2]
        blit(g, m.dir % 2 === 1 ? vary(`leaf:f:${(t >> 3) % 2}`, () => flipX(lf)) : lf, lx / 256, ty / 256)
      } else if (o.icon || o.hint) blit(g, ART13.leaf[0], px + U + 2, py + 8)
      break
    }
    case 'copter': {
      const r = rot % 4
      const m: Mover = { id, key: 0, kind: 'copter', x, y, dir: r, k: 0, w: 3 * U * 256, by: -1 }
      const [ex, ey] = cannonDir(r)
      const len = MOVER_LEN * U
      g.fillStyle = o.hint ? hintC : 'rgba(42,33,53,0.35)'
      for (let i = 0; i <= len; i += 4) g.fillRect(px + 1.5 * U + ex * i - 1, py + PLAT_H / 512 + ey * i - 1, 2, 2)
      const [lx, ty] = o.icon ? [px * 256, py * 256] : moverAt(m, t)
      plank(g, lx / 256, ty / 256, 3 * U)
      blit(g, ART13.prop[(t >> 1) % 2], lx / 256 + U, ty / 256 + PLAT_H / 256)
      break
    }
    case 'tire': {
      // 가운데 굴대는 늘, 팔은 지금 방향(가로·세로) 쪽만. 바뀌기 0.3초 전부터 다음 팔이 흐릿하게 보이고 지금 팔이 떤다
      const phase = o.icon ? 0 : tirePhase({ dir: rot % 2 }, t)
      const soon = !o.icon && t % TIRE_PERIOD >= TIRE_PERIOD - 18
      const arms = (ph: number): [number, number][] => (ph === 0 ? [[0, 1], [2, 1]] : [[1, 0], [1, 2]])
      const armPx = (ph: number) => (ph === 0 ? ART13.tireArm : vary('tireArm:v', () => rotN(ART13.tireArm, 1)))
      if (soon || o.hint) {
        const a0 = g.globalAlpha
        g.globalAlpha = a0 * 0.35
        for (const [dx, dy] of arms(1 - phase)) blit(g, armPx(1 - phase), px + dx * U, py + dy * U)
        g.globalAlpha = a0
      }
      const wob = soon && (t >> 1) % 2 === 0 ? 1 : 0
      for (const [dx, dy] of arms(phase)) blit(g, armPx(phase), px + dx * U + (phase === 1 ? wob : 0), py + dy * U + (phase === 0 ? wob : 0))
      blit(g, ART13.tireHub, px + U, py + U)
      break
    }
    case 'gear': {
      // 돌림 짝수 = 시계 방향(물리 K_GEAR_CW와 같다). 3걸음마다 한 모습이면 테두리가 미는 속도(GEAR_PUSH)와 비슷하게 돈다
      const n = ART13.gear.length
      const f = Math.floor(t / 3) % n
      blit(g, ART13.gear[rot % 2 === 0 ? f : n - 1 - f], px, py)
      // 윗면에 미는 쪽 화살
      g.fillStyle = '#fff3d0'
      const d = rot % 2 === 0 ? 1 : -1
      for (let i = 0; i < 3; i++) g.fillRect(px + 24 + d * (i - 1) * 1, py - 3 + (i === 1 ? 0 : 1), 1, i === 1 ? 3 : 1)
      break
    }
    case 'plant': {
      const at = body?.trig[id]
      const k = at === undefined || o.icon ? -1 : (body?.t ?? 0) - at
      if (k >= PLANT_DELAY && k < PLANT_DELAY + PLANT_HIT) reach(g, 'plantBite', ART13.plantBite, rot, px, py)
      else blit(g, turned(k >= 0 && k < PLANT_DELAY ? 'plantOpen' : 'plant', k >= 0 && k < PLANT_DELAY ? ART13.plantOpen : ART13.plant, rot), px + (k >= 0 && k < PLANT_DELAY && (k >> 1) % 2 === 0 ? 1 : 0), py)
      // v14: 깜짝 놀란 동안 느낌표
      if (k >= 0 && k < PLANT_DELAY) drawAlert(g, px + U / 2, py, t, PLANT_DELAY - k)
      if (o.hint) {
        const [ex, ey] = cannonDir(rot)
        g.fillStyle = 'rgba(255,243,196,0.18)'
        g.fillRect(ex > 0 ? px + U : ex < 0 ? px - 2 * U : px, ey > 0 ? py + U : ey < 0 ? py - 2 * U : py, ex !== 0 ? 2 * U : U, ey !== 0 ? 2 * U : U)
      }
      break
    }
    case 'boxer': {
      // v14: 주먹은 함께 쓰는 발판 기록으로 나간다(누가 발판을 건드렸든)
      const ct = body ? body.t + Math.max(0, t - body.wt) : t
      const fires = o.icon ? [] : boxerFires(body, id)
      let k = -1
      for (const f of fires) if (f <= ct) k = ct - f
      const r = rot % 4
      const [ex, ey] = cannonDir(r)
      if (k >= 0 && k < BOX_SHOW) reach(g, 'punch', ART13.punch, r, px + ex * (U - 4), py + ey * (U - 4))
      blit(g, turned('boxer', ART13.boxer, rot), px, py)
      // 발판: 주먹 쪽에 수직인 두 면(눌린 동안은 낮아진다)
      const pressed = fires.some((f) => ct >= f - BOX_DELAY && ct < f + 6)
      const th = pressed ? 1 : 3
      for (const side of [-1, 1]) {
        const vert = r % 2 === 0
        const x = vert ? px + 4 : side < 0 ? px - th : px + U
        const y = vert ? (side < 0 ? py - th : py + U) : py + 4
        g.fillStyle = '#2a2135'
        g.fillRect(x - (vert ? 1 : 0), y - (vert ? 0 : 1), vert ? U - 6 : th, vert ? th : U - 6)
        g.fillStyle = pressed ? '#c84a3c' : '#ffd36a'
        g.fillRect(x, y + (vert && side < 0 ? 1 : 0), vert ? U - 8 : th - (side < 0 ? 1 : 0), vert ? th - 1 : U - 8)
      }
      if (o.hint) {
        g.fillStyle = 'rgba(255,243,196,0.18)'
        g.fillRect(ex > 0 ? px + U : ex < 0 ? px - 2 * U : px, ey > 0 ? py + U : ey < 0 ? py - 2 * U : py, ex !== 0 ? 2 * U : U, ey !== 0 ? 2 * U : U)
      }
      break
    }
    case 'hive': {
      blit(g, ART13.hive, px, py)
      // 아직 아무도 건드리지 않았으면 벌 둘이 둘레를 맴돈다(v14: 누가 건드려 벌이 나갔으면 그 라운드 동안 빈 벌집)
      const ct = body ? body.t + Math.max(0, t - body.wt) : t
      if (hiveFull(body, id, ct)) {
        for (let k = 0; k < 2; k++) {
          const a = t / 9 + k * Math.PI
          blit(g, ART13.bee[(t >> 1) % 2], px + 8 + Math.round(Math.cos(a) * 13), py + 6 + Math.round(Math.sin(a) * 7))
        }
      }
      break
    }
    case 'pump': {
      const warn = !o.icon && pumpWarn(t)
      blit(g, facing('pump', ART13.pump, rot), px + (warn && (t >> 1) % 2 === 0 ? 1 : 0), py)
      if (warn) {
        // 물이 나오기 전: 주둥이에서 물방울이 맺힌다
        const [wx, wy] = cannonDir(rot)
        const left = warnLeft(t, PUMP_ON, PUMP_PERIOD)
        const n = 1 + Math.floor(((FIRE_WARN - left) * 3) / FIRE_WARN)
        g.fillStyle = STREAM.a
        for (let i = 0; i < n; i++) g.fillRect(px + U / 2 - 1 + wx * (U / 2 + 2 + i * 3), py + U / 2 - 1 + wy * (U / 2 + 2 + i * 3), 2, 2)
        drawAlert(g, px + U / 2, py, t, left)
      }
      const q = o.world?.pumps.find((s2) => s2.id === id)
      const len = o.icon ? 2 : q ? q.len : 0
      const on = o.icon || pumpOn(t)
      const [ex, ey] = cannonDir(rot)
      if (on && len > 0) {
        const l = ex > 0 ? px + U : ex < 0 ? px - len * U : px + 4
        const tp = ey > 0 ? py + U : ey < 0 ? py - len * U : py + 6
        const w = ex !== 0 ? len * U : U - 8
        const h = ey !== 0 ? len * U : U - 12
        g.fillStyle = STREAM.a
        g.fillRect(l, tp, w, h)
        g.fillStyle = STREAM.b
        for (let i = 0; i < len * 6; i++) {
          const k = (i * 4 + t * 3) % (len * U)
          const side = (i * 7) % (ex !== 0 ? h - 2 : w - 2)
          g.fillRect(ex !== 0 ? (ex > 0 ? l + k : l + w - k - 3) : l + 1 + side, ey !== 0 ? (ey > 0 ? tp + k : tp + h - k - 3) : tp + 1 + side, 3, 2)
        }
      } else if (!o.icon) {
        // 뿜기 0.5초 전: 주둥이에서 물방울
        const p = ((t - PUMP_ON) % PUMP_PERIOD + PUMP_PERIOD) % PUMP_PERIOD
        if (p >= PUMP_PERIOD - 30 || (t < PUMP_ON && t >= PUMP_ON - 30)) {
          g.fillStyle = STREAM.b
          g.fillRect(px + U / 2 + ex * 13 - 1, py + U / 2 + ey * 13 + ((t >> 2) % 3), 2, 2)
        }
      }
      break
    }
    case 'cloud': {
      const at = body?.crumble[id]
      const ct = body ? body.t + Math.max(0, t - body.wt) : t
      const el = at === undefined ? -1 : ct - at
      const gone = el >= CRUMBLE_DELAY
      const shake = el >= 0 && !gone ? ((t >> 1) % 2 === 0 ? 1 : -1) : 0
      if (gone) g.globalAlpha *= 0.12
      else if (el >= 0) g.globalAlpha *= 1 - (el / CRUMBLE_DELAY) * 0.6
      const r = rot % 4
      const [c0x, c0y] = cells.reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1])], [9, 9])
      blit(g, r % 2 === 1 ? vary('cloud:v', () => rotN(ART13.cloud, 1)) : ART13.cloud, px + c0x * U + shake, py + c0y * U)
      break
    }
    case 'barrel': blit(g, rot % 2 === 1 ? vary('barrel:h', () => rotN(ART13.barrel, 1)) : ART13.barrel, px, py); break
    case 'coin': case 'jetpack': case 'watch': {
      if (!o.icon && !pickThere(body, id, body ? body.t + Math.max(0, t - body.wt) : t)) break
      const bob = o.icon ? 0 : Math.round(Math.sin(t / 14 + id) * 1.5)
      const p = item === 'coin' ? ART13.coin[o.icon ? 0 : (t >> 3) % 4] : item === 'jetpack' ? ART13.jetpack : ART13.watch
      blit(g, p, px, py + bob)
      break
    }
    case 'wrecking': {
      const cx = px + U / 2
      const cy = py + U / 2
      const r = rot % 4
      const base = Math.PI / 2 + (r * Math.PI) / 2
      if (o.hint) dotArc(g, cx, cy, WRECK_L / 256, base - 1.1, base + 1.1, hintC)
      const [bx, by] = o.icon ? [cx * 256, (cy + WRECK_L / 256) * 256] : wreckPos({ x, y, dir: r }, t)
      blit(g, turned('wmount', ART3.wreckMount, r), px, py)
      chain(g, cx, cy, bx / 256, by / 256)
      blit(g, ART3.wreckBall, bx / 256 - 12, by / 256 - 12)
      break
    }
  }
  g.restore()
  if (o.ghost === 'bad' && !isBomb(item)) {
    g.fillStyle = '#e0584a'
    for (const [dx, dy] of cells) {
      const cx = px + dx * U
      const cy = py + dy * U
      g.fillRect(cx, cy, U, 2); g.fillRect(cx, cy + U - 2, U, 2); g.fillRect(cx, cy, 2, U); g.fillRect(cx + U - 2, cy, 2, U)
    }
  }
  if (o.owner !== undefined && o.owner >= 0 && !o.ghost) {
    const [dx, dy] = isBomb(item) ? [0, 0] : cells[0]
    g.fillStyle = '#2a2135'
    g.fillRect(px + dx * U + 2, py + dy * U + 2, 5, 5)
    g.fillStyle = SEAT_COLORS[o.owner % SEAT_COLORS.length]
    g.fillRect(px + dx * U + 3, py + dy * U + 3, 3, 3)
  }
}

/** 놓인 사물 전부 + 대포 탄. body: 내 달리기 몸(없으면 아무도 밟지 않은 모습), springMs: 스프링이 눌린 뒤 ms */
export function drawPlaced(g: CanvasRenderingContext2D, placed: readonly Placed[], t: number, w: World | null, body: Body | null = null, springMs?: (cx: number, cy: number) => number) {
  const portals = placed.filter((p) => p.item === 'portal').sort((a, b) => a.id - b.id)
  const pairOf = (id: number) => {
    const i = portals.findIndex((p) => p.id === id)
    return i < 0 || (i === portals.length - 1 && portals.length % 2 === 1) ? -1 : Math.floor(i / 2)
  }
  // 몸이 없는 것(소용돌이·톱 레일)과 매단 것(쇠공·회전 톱)이 단단한 사물 위에 오게 두 번에 나눠 그린다
  const late = (it: ItemId) => it === 'mover' || it === 'wheel' || it === 'hole' || it === 'spinsaw' || it === 'wrecking' || it === 'sawrail' || it === 'fan' || it === 'flame' || it === 'copter' || it === 'glider' || it === 'pump' || it === 'plant' || it === 'boxer' || it === 'hive' || it === 'coin' || it === 'jetpack' || it === 'watch'
  // 꿀로 움직이는 발판에 붙은 것(v15)은 발판 레일 위에 오게 뒤에, 발판을 따라 옮겨 그린다. 꿀은 덧칠이라 맨 마지막
  for (const pass of [0, 1, 2, 3]) {
    for (const p of placed) {
      const host = w?.carry.get(p.id)
      if (pass !== (p.item === 'honey' ? 3 : host ? 2 : late(p.item) ? 1 : 0)) continue
      if (host) {
        const [ox, oy] = carryOffset(host, t)
        g.save()
        g.translate(Math.round(ox / 256), Math.round(oy / 256))
      }
      drawItem(g, p.item, p.x, p.y, p.rot, {
        hits: p.hits,
        t, owner: p.by, dir: p.dir, id: p.id, body, world: w,
        pair: p.item === 'portal' ? pairOf(p.id) : undefined,
        springMs: p.item === 'spring' && springMs ? springMs(p.x, p.y) : undefined,
      })
      if (host) g.restore()
    }
  }
  if (w) {
    for (const c of w.cannons) {
      for (const [bx, by] of bulletsAt(c, t)) {
        if (c.kind === 'ball') blit(g, ART.bullet, bx / 256 - 6, by / 256 - 6)
        else if (c.kind === 'stone') blit(g, ART13.stone, bx / 256 - 5, by / 256 - 5)
        else {
          const r = c.dx > 0 ? 0 : c.dy > 0 ? 1 : c.dx < 0 ? 2 : 3
          const p = turned('arrowShot', ART13.arrow, r)
          blit(g, p, bx / 256 - p.w / 2, by / 256 - p.h / 2)
        }
      }
    }
    drawGimmicks(g, w, t)
  }
  // 나를 쫓는 벌
  for (const e of body?.bees ?? []) {
    const wait = body!.t < e.t + BEE_WAIT
    blit(g, ART13.bee[(t >> 1) % 2], e.x / 256 - 4 + (wait ? Math.round(Math.sin(t / 3) * 3) : 0), e.y / 256 - 3)
  }
}

/** 쏘기까지 남은 걸음(예고 중일 때, first부터 every마다 쏜다) */
function warnLeft(t: number, first: number, every: number): number {
  return t < first ? first - t : every - (((t - first) % every) + every) % every
}

/**
 * 발사 예고(v14): 사물 위에 느낌표 말풍선. cx = 가운데 x, top = 사물 윗변. 쏘기 직전 3분의 1은 깜빡인다.
 * 판정과 무관한 그림이라 시험은 FIRE_WARN 시간만 본다
 */
function drawAlert(g: CanvasRenderingContext2D, cx: number, top: number, t: number, left: number) {
  if (left * 3 < FIRE_WARN && (t >> 1) % 2 === 1) return
  const x = Math.round(cx) - 4
  const y = top - 15 - ((t >> 3) % 2)
  g.fillStyle = '#2a2135'
  g.fillRect(x, y, 9, 12)
  g.fillRect(x + 3, y + 12, 3, 2)
  g.fillStyle = left * 3 < FIRE_WARN ? '#ffd36a' : '#fff3d0'
  g.fillRect(x + 1, y + 1, 7, 10)
  g.fillRect(x + 4, y + 11, 1, 2)
  g.fillStyle = '#e0584a'
  g.fillRect(x + 3, y + 2, 3, 5)
  g.fillRect(x + 3, y + 8, 3, 2)
}

/** 맵 장치(v13): 낮은 중력 구역·고드름·철길과 광차 */
export function drawGimmicks(g: CanvasRenderingContext2D, w: World, t: number) {
  if (w.low) {
    const [l, tp, r, b] = w.low.map((v) => v / 256)
    g.fillStyle = 'rgba(190,170,255,0.10)'
    g.fillRect(l, tp, r - l, b - tp)
    // 위로 떠오르는 반짝이
    g.fillStyle = 'rgba(255,255,255,0.55)'
    for (let i = 0; i < 40; i++) {
      const sx = l + ((i * 97) % Math.max(1, r - l))
      const sy = b - (((t * 0.6 + i * 53) % Math.max(1, b - tp)))
      g.fillRect(Math.round(sx), Math.round(sy), 1, i % 3 === 0 ? 2 : 1)
    }
  }
  for (const ic of w.icicles) {
    const y = icicleAt(ic, t)
    const hx = ic.x * U + 6
    if (y === null) blit(g, ART13.icicle, hx + (icicleShake(ic, t) ? ((t >> 1) % 2 === 0 ? 1 : -1) : 0), ic.y * U)
    else {
      blit(g, ART13.icicle, hx, y / 256 - 15)
      // 매달린 자리에는 새 고드름이 자라는 중
      const a0 = g.globalAlpha
      g.globalAlpha = a0 * 0.35
      blit(g, ART13.icicle, hx, ic.y * U - 8)
      g.globalAlpha = a0
    }
  }
  if (w.cart) {
    const ry = (w.cart.row + 1) * U
    for (let x = 0; x < W_U; x += 8) {
      g.fillStyle = RAIL.tie
      g.fillRect(x + 1, ry - 3, 5, 3)
      g.fillStyle = RAIL.tieL
      g.fillRect(x + 1, ry - 3, 5, 1)
    }
    g.fillStyle = RAIL.railK
    g.fillRect(0, ry - 6, W_U, 3)
    g.fillStyle = RAIL.rail
    g.fillRect(0, ry - 5, W_U, 1)
    g.fillStyle = RAIL.railL
    g.fillRect(0, ry - 6, W_U, 1)
    const cx = cartX(w.cart, t)
    if (cx !== null) blit(g, ART13.cart[(t >> 2) % 4], cx / 256, (w.cart.row - 1) * U)
  }
}

/** 어두운 맵(v13): 빛(월드 u 좌표·반지름) 둘레만 보이게 덮는다 */
let darkCanvas: HTMLCanvasElement | null = null
export function drawDark(g: CanvasRenderingContext2D, cam: Cam, w: number, h: number, lights: readonly [number, number, number][], dim = 0.93) {
  const fw = Math.ceil(w / cam.scale) + 2
  const fh = Math.ceil(h / cam.scale) + 2
  if (!darkCanvas) darkCanvas = makeCanvas(fw, fh)
  if (!darkCanvas) return
  if (darkCanvas.width !== fw || darkCanvas.height !== fh) { darkCanvas.width = fw; darkCanvas.height = fh }
  const d = darkCanvas.getContext('2d')!
  d.setTransform(1, 0, 0, 1, 0, 0)
  d.globalCompositeOperation = 'source-over'
  d.clearRect(0, 0, fw, fh)
  d.fillStyle = `rgba(8,6,16,${dim})`
  d.fillRect(0, 0, fw, fh)
  d.globalCompositeOperation = 'destination-out'
  const ox = Math.floor(cam.x)
  const oy = Math.floor(cam.y)
  for (const [lx, ly, r] of lights) {
    const gr = d.createRadialGradient(lx - ox, ly - oy, r * 0.35, lx - ox, ly - oy, r)
    gr.addColorStop(0, 'rgba(0,0,0,1)')
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    d.fillStyle = gr
    d.fillRect(lx - ox - r, ly - oy - r, r * 2, r * 2)
  }
  d.globalCompositeOperation = 'source-over'
  g.drawImage(darkCanvas, ox, oy)
}

// ── 캐릭터(펨타듀 밸리 캐릭터를 2배 해상도로, 빈손) ──

export type Pose = 'idle' | 'walk' | 'air' | 'crouch' | 'dead' | 'fall' | 'wall'
/** 위치 메시지의 자세 번호(뒤에만 더한다) */
export const POSE_CODE: readonly Pose[] = ['idle', 'walk', 'air', 'crouch', 'dead', 'fall', 'wall']

/** 내 몸의 자세 */
export function poseOf(b: Body): Pose {
  if (b.end?.kind === 'dead') return 'dead'
  if (b.inside) return 'air'
  if (!b.ground) return b.slide ? 'wall' : b.vy < 0 ? 'air' : 'fall'
  if (b.crouch) return 'crouch'
  return b.vx !== 0 ? 'walk' : 'idle'
}

/** Scale2x(EPX): 픽셀 계단을 살짝 둥글리며 2배로 */
export function scale2x(p: Px): Px {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= p.w || y >= p.h ? '.' : p.rows[y][x])
  const out: string[][] = Array.from({ length: p.h * 2 }, () => Array<string>(p.w * 2).fill('.'))
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const P = at(x, y)
      const A = at(x, y - 1)
      const B = at(x + 1, y)
      const L = at(x - 1, y)
      const D = at(x, y + 1)
      out[2 * y][2 * x] = L === A && L !== D && A !== B ? A : P
      out[2 * y][2 * x + 1] = A === B && A !== L && B !== D ? B : P
      out[2 * y + 1][2 * x] = D === L && D !== B && L !== A ? L : P
      out[2 * y + 1][2 * x + 1] = B === D && B !== A && D !== L ? D : P
    }
  }
  return { w: p.w * 2, h: p.h * 2, rows: out.map((r) => r.join('')), palette: p.palette }
}

/** 외곽선 글자: 투명 칸(그림 밖 포함)에 가장 많이 닿는 글자 */
function outlineOf(p: Px): string {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= p.w || y >= p.h ? '.' : p.rows[y][x])
  const n = new Map<string, number>()
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const ch = at(x, y)
    if (ch !== '.' && (at(x - 1, y) === '.' || at(x + 1, y) === '.' || at(x, y - 1) === '.' || at(x, y + 1) === '.')) n.set(ch, (n.get(ch) ?? 0) + 1)
  }
  let best = '.'
  let most = 0
  for (const [ch, c] of n) if (c > most) { best = ch; most = c }
  return best
}

const DIRS: readonly [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]]

/**
 * 2배 해상도 그림(2026-12-09 v4): Scale2x로 2배(drop 줄은 뺀다) → 2픽셀 두께가 된 외곽선을 1픽셀로 줄이고
 * (바깥 외곽선은 바깥쪽 반만, 안쪽 선은 왼쪽·위쪽 반만 남긴다), 피부 안에 홀로 있는 외곽선 점(눈)은 세로 1×2로 그린다.
 * 그림 1픽셀이 세계 1u라서 캐릭터 선의 굵기가 맵·사물과 같아진다.
 */
export function hiRes(src: Px, drop: ReadonlySet<number> = new Set()): Px {
  const O = outlineOf(src)
  const big = scale2x(src)
  const kept: number[] = []
  for (let y = 0; y < big.h; y++) if (!drop.has(y)) kept.push(y)
  const rows = kept.map((y) => [...big.rows[y]])
  const w = big.w
  const h = rows.length
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? '.' : rows[y][x])
  const outside = (x: number, y: number) => at(x - 1, y) === '.' || at(x + 1, y) === '.' || at(x, y - 1) === '.' || at(x, y + 1) === '.'
  const out = rows.map((r) => r.slice())
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rows[y][x] !== O || outside(x, y)) continue
    let to: string | null = null
    for (const tie of [false, true]) {
      for (const [dx, dy] of DIRS) {
        const f = at(x + dx, y + dy)
        if (f === '.' || f === O || at(x - dx, y - dy) !== O) continue
        if (tie ? dx > 0 || dy > 0 : outside(x - dx, y - dy)) { to = f; break }
      }
      if (to) break
    }
    if (to) out[y][x] = to
  }
  // 눈: 원래 그림에서 위아래·양옆이 다 칠한 칸(외곽선 아님)인 외곽선 점
  const sat = (x: number, y: number) => (x < 0 || y < 0 || x >= src.w || y >= src.h ? '.' : src.rows[y][x])
  for (let sy = 0; sy < src.h; sy++) for (let sx = 0; sx < src.w; sx++) {
    if (sat(sx, sy) !== O) continue
    const nb = [sat(sx - 1, sy), sat(sx + 1, sy), sat(sx, sy - 1), sat(sx, sy + 1)]
    if (nb.some((c) => c === '.' || c === O)) continue
    const fill = nb[1]
    for (const [bx, by] of [[2 * sx, 2 * sy], [2 * sx + 1, 2 * sy], [2 * sx, 2 * sy + 1], [2 * sx + 1, 2 * sy + 1]]) {
      const ky = kept.indexOf(by)
      if (ky >= 0) out[ky][bx] = bx === 2 * sx ? O : fill
    }
  }
  return { w, h, rows: out.map((r) => r.join('')), palette: src.palette }
}

/** 키 43줄로 맞추려고 2배 그림에서 뺄 줄(머리카락·윗옷·바지 가운데) */
const DROP_ROWS = new Set([5, 9, 27, 31, 39])
const tall = (p: Px): Px => hiRes(p, DROP_ROWS)
/** 웅크린 그림(24줄): 원래 그림 12줄을 골라(머리·몸·발이 다 남게 찌그러뜨려) 2배로 */
const CROUCH_ROWS = [0, 2, 4, 6, 8, 10, 12, 15, 18, 20, 22, 23]
const squat = (p: Px): Px => hiRes({ ...p, h: CROUCH_ROWS.length, rows: CROUCH_ROWS.map((y) => p.rows[y]) })
/** 불탄 몸: 실루엣 */
const charred = (p: Px): Px => ({
  ...p,
  rows: p.rows.map((r, y) => [...r].map((ch, x) => (ch === '.' ? '.' : (x * 7 + y * 3) % 11 === 0 ? 'b' : 'a')).join('')),
  palette: { a: '#2a2135', b: '#4a3b4f' },
})

type PlayerSet = { idle: Px; walk: [Px, Px]; air: Px; fall: Px; crouch: Px; wall: Px; dead: Px; char: Px }
const playerCache = new Map<string, PlayerSet>()

/** 옷차림 하나의 자세 그림(오른쪽을 본다) */
function playerSet(outfit: Outfit): PlayerSet {
  const key = outfitKey(outfit)
  const hit = playerCache.get(key)
  if (hit) return hit
  const sp = playerSprites(outfit, 'none')
  const idle0 = sp['player-idle-side'] as Px
  const w0 = sp['player-walk-side-0'] as Px
  const w1 = sp['player-walk-side-1'] as Px
  const idle = tall(idle0)
  const walk: [Px, Px] = [tall(w0), tall(w1)]
  const set: PlayerSet = { idle, walk, air: walk[0], fall: walk[1], crouch: squat(idle0), wall: walk[1], dead: flipY(idle), char: charred(idle) }
  playerCache.set(key, set)
  while (playerCache.size > 16) playerCache.delete(playerCache.keys().next().value!)
  return set
}

const bboxCache = new WeakMap<Px, [number, number]>()
/** 그림에서 칠한 픽셀의 가로 범위 */
function bboxX(p: Px): [number, number] {
  let v = bboxCache.get(p)
  if (!v) {
    let x0 = p.w
    let x1 = -1
    for (const r of p.rows) for (let x = 0; x < p.w; x++) if (r[x] !== '.') { x0 = Math.min(x0, x); x1 = Math.max(x1, x) }
    v = [x0, x1]
    bboxCache.set(p, v)
  }
  return v
}

export type PlayerOpts = {
  face?: number
  pose?: Pose
  time?: number
  ghost?: boolean
  /** 찌그러짐 [가로, 세로] */
  scale?: readonly [number, number]
  /** 벽에 붙은 쪽(그림을 벽에 딱 맞춘다) */
  wall?: number
  /** 끝난 뒤 연출 */
  fate?: FatePose
}

/** 캐릭터: 발 위치(sub 좌표 x,y) */
export function drawPlayer(g: CanvasRenderingContext2D, look: Outfit | null, x: number, y: number, o: PlayerOpts = {}) {
  const outfit = look ?? DEFAULT_OUTFIT
  const set = playerSet(outfit)
  const pose = o.pose ?? 'idle'
  const fate = o.fate
  if (fate?.hide) return
  let p = set.idle
  let tag: string = pose
  if (pose === 'walk') { const i = Math.floor((o.time ?? 0) / 110) % 2; p = set.walk[i]; tag = `walk${i}` }
  else if (pose === 'air') p = set.air
  else if (pose === 'fall') p = set.fall
  else if (pose === 'crouch') p = set.crouch
  else if (pose === 'wall') p = set.wall
  else if (pose === 'dead') p = set.idle
  if (fate?.char) { p = set.char; tag = 'char' }
  else if (fate?.upside) { p = set.dead; tag = 'dead' }
  const face = (o.face ?? 1) < 0 ? -1 : 1
  if (face < 0) { const src = p; p = vary(`flip:${outfitKey(outfit)}:${tag}`, () => flipX(src)) }
  const cx = Math.round(x / 256) + (fate ? Math.round(fate.dx) : 0)
  const bottom = Math.round(y / 256) + (fate ? Math.round(fate.dy) : 0)
  let left = cx - 16
  if (o.wall) {
    const [x0, x1] = bboxX(p)
    left += o.wall > 0 ? cx + 8 - (left + x1 + 1) : cx - 8 - (left + x0)
  }
  const [sx0, sy0] = o.scale ?? [1, 1]
  const sx = sx0 * (fate?.sx ?? 1)
  const sy = sy0 * (fate?.sy ?? 1)
  const c = pxCanvas(p)
  if (!c || sx <= 0 || sy <= 0) return
  g.save()
  if (o.ghost) g.globalAlpha = 0.62
  if (fate) g.globalAlpha *= fate.alpha
  if (sx === 1 && sy === 1) g.drawImage(c, left, bottom - p.h)
  else {
    const w = Math.max(1, Math.round(p.w * sx))
    const h = Math.max(1, Math.round(p.h * sy))
    g.drawImage(c, Math.round(left + p.w / 2 - w / 2), bottom - h, w, h)
  }
  g.restore()
}

/** 몸 높이(u): 이름표 자리 */
export const poseHeight = (pose: Pose) => (pose === 'crouch' ? 24 : 43)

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
  const [x0, y0, x1, y1] = iconBox(item)
  const fit = Math.min((cv.width - 4) / (x1 - x0), (cv.height - 4) / (y1 - y0))
  const s2 = fit >= 1 ? Math.floor(fit) : fit
  const ox = Math.round(cv.width / 2 - ((x1 + x0) / 2) * s2)
  const oy = Math.round(cv.height / 2 - ((y1 + y0) / 2) * s2)
  g.setTransform(s2, 0, 0, s2, ox, oy)
  drawItem(g, item, 0, 0, 0, { t: 20, dir: 0, icon: true })
}

/** 상자 그림에 담을 범위(u, 기준 칸 왼쪽 위 0,0) */
function iconBox(item: ItemId): [number, number, number, number] {
  switch (item) {
    case 'hole': return [-8, -8, 32, 32]
    case 'spinsaw': return [0, 0, 24 + SPIN_R / 256, 24]
    case 'wrecking': return [-2, 0, 26, 24 + WRECK_L / 256]
    case 'flipper': return [0, -8, 24, 24]
    case 'trigger': return [0, -10, 24, 24]
    case 'flame': return [0, 0, 48, 24]
    case 'mover': return [0, -2, 72, 10]
    case 'wheel': {
      const r = WHEEL_R / 256
      return [12 - r - 24, 12 - r, 12 + r + 24, 12 + r + 8]
    }
    case 'fan': return [0, 0, 48, 48]
    case 'glider': return [0, 0, 72, 24]
    case 'copter': return [0, 0, 72, 16]
    case 'pump': return [0, 0, 72, 24]
    default: {
      if (isBomb(item)) return [0, 0, 24, 24]
      const cells = itemCells(item, 0)
      return [0, 0, (Math.max(...cells.map((c) => c[0])) + 1) * U, (Math.max(...cells.map((c) => c[1])) + 1) * U]
    }
  }
}
