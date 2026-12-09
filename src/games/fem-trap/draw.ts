// 펨트랩 캔버스 그림(설계 §6·§8). 모두 새로 그린 단순한 모양(원작 사물·캐릭터를 따라 그리지 않는다).
// 캔버스 내부 색과 캐릭터 색은 CLAUDE.md 색 예외(펨트랩 캔버스 내부 색·캐릭터 색 JELLY).
import { CELL_U, COLS, ROWS, T_ROCK, T_WATER, type MapDef } from './maps.ts'
import { ITEMS, itemCells, type ItemId, type Placed } from './items.ts'
import { C, H, HW, bulletsAt, cannonDir, sawPos, type World } from './physics.ts'

/** 캐릭터(젤리) 색: 좌석 순서 */
export const JELLY = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#c084fc']
export const JELLY_DARK = ['#c92a2a', '#1864ab', '#e67700', '#2b8a3e', '#7e22ce']

const THEMES: Record<string, { sky: [string, string]; rock: string; rockTop: string; rockEdge: string; water: string; waterTop: string }> = {
  quarry: { sky: ['#f6d7a7', '#fff4e0'], rock: '#a1785a', rockTop: '#c99a6b', rockEdge: '#6e4f39', water: '#3a7bc8', waterTop: '#7fb2e5' },
  canal: { sky: ['#a9d6f5', '#eaf6ff'], rock: '#7d8a96', rockTop: '#9fb0be', rockEdge: '#4f5a64', water: '#2f6fb3', waterTop: '#6aa8de' },
}

export const W_U = COLS * CELL_U
export const H_U = ROWS * CELL_U
const U = CELL_U

export type Cam = { x: number; y: number; scale: number }

/** 맵 전체가 보이는 카메라 */
export function fitCam(w: number, h: number): Cam {
  const scale = Math.min(w / W_U, h / H_U)
  return { scale, x: (w / scale - W_U) / -2, y: (h / scale - H_U) / -2 }
}

/** 달리기 카메라: 내 캐릭터를 따라가며 화면 높이에 약 14칸이 보이게, 맵 밖은 보이지 않게 */
export function followCam(w: number, h: number, px: number, py: number): Cam {
  const fit = fitCam(w, h)
  const scale = Math.max(fit.scale, Math.min(h / (14 * U), w / (18 * U)))
  const vw = w / scale
  const vh = h / scale
  const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)))
  return { scale, x: clamp(px - vw / 2, 0, W_U - vw), y: clamp(py - vh * 0.55, 0, H_U - vh) }
}

export function drawMap(g: CanvasRenderingContext2D, m: MapDef, time: number, showNoPlace: boolean) {
  const th = THEMES[m.id] ?? THEMES.quarry
  const sky = g.createLinearGradient(0, 0, 0, H_U)
  sky.addColorStop(0, th.sky[0])
  sky.addColorStop(1, th.sky[1])
  g.fillStyle = sky
  g.fillRect(-W_U, -H_U, W_U * 3, H_U * 3)
  // 먼 언덕(장식)
  g.fillStyle = 'rgba(255,255,255,0.35)'
  g.beginPath()
  for (let i = 0; i < 6; i++) {
    g.moveTo(80 + i * 170 + 120, H_U * 0.55)
    g.ellipse(80 + i * 170, H_U * 0.55, 120, 60 + (i % 3) * 20, 0, 0, Math.PI * 2)
  }
  g.rect(-W_U, H_U * 0.55, W_U * 3, H_U)
  g.fill('nonzero')
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = m.tiles[y * COLS + x]
      if (t === T_ROCK) {
        g.fillStyle = th.rock
        g.fillRect(x * U, y * U, U + 0.5, U + 0.5)
        const above = y > 0 ? m.tiles[(y - 1) * COLS + x] : 0
        if (above !== T_ROCK) {
          g.fillStyle = th.rockTop
          g.fillRect(x * U, y * U, U + 0.5, 6)
        }
        g.fillStyle = th.rockEdge
        if ((x * 7 + y * 13) % 5 === 0) g.fillRect(x * U + 6, y * U + 12, 5, 3)
        if ((x * 11 + y * 3) % 7 === 0) g.fillRect(x * U + 14, y * U + 17, 4, 2)
      } else if (t === T_WATER) {
        g.fillStyle = th.water
        g.fillRect(x * U, y * U, U + 0.5, U + 0.5)
        const above = y > 0 ? m.tiles[(y - 1) * COLS + x] : 0
        if (above !== T_WATER) {
          g.fillStyle = th.waterTop
          const off = Math.sin(time / 400 + x) * 2
          g.fillRect(x * U, y * U + 2 + off, U + 0.5, 4)
        }
      }
      if (showNoPlace && m.noPlace[y * COLS + x] && t !== T_ROCK) {
        g.fillStyle = 'rgba(0,0,0,0.12)'
        g.fillRect(x * U, y * U, U, U)
      }
    }
  }
  // 출발 표시: 바닥 발판 모양
  g.fillStyle = 'rgba(255,255,255,0.7)'
  g.fillRect(m.start.x * U - 6, (m.start.y + 1) * U - 3, U + 12, 3)
  drawFlag(g, m.goal.x * U, m.goal.y * U, time)
}

/** 골: 둥근 문틀과 별 모양 표지(2×2칸) */
function drawFlag(g: CanvasRenderingContext2D, x: number, y: number, time: number) {
  g.save()
  g.fillStyle = '#5c4033'
  g.fillRect(x + 4, y + 6, 5, 42)
  g.fillRect(x + 39, y + 6, 5, 42)
  g.fillStyle = '#f4a261'
  g.beginPath()
  g.arc(x + 24, y + 10, 22, Math.PI, 0)
  g.lineWidth = 5
  g.strokeStyle = '#f4a261'
  g.stroke()
  const r = 8 + Math.sin(time / 300) * 1
  g.fillStyle = '#ffd43b'
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 === 0 ? r : r * 0.45
    g.lineTo(x + 24 + Math.cos(a) * rr, y + 24 + Math.sin(a) * rr)
  }
  g.closePath()
  g.fill()
  g.restore()
}

/** 사물 하나(셀 좌표 x,y, 돌림 rot). t: 달리기 걸음(움직이는 사물), owner: 놓은 좌석(작은 색 점) */
export function drawItem(g: CanvasRenderingContext2D, item: ItemId, x: number, y: number, rot: number, o: { t?: number; owner?: number; dir?: number; ghost?: 'ok' | 'bad'; gone?: boolean } = {}) {
  const t = o.t ?? 0
  g.save()
  if (o.ghost) g.globalAlpha = 0.65
  if (o.gone) g.globalAlpha = 0.2
  const cells = itemCells(item, rot)
  const px = x * U
  const py = y * U
  switch (item) {
    case 'crate':
      box(g, px, py, '#b5793f', '#7a4b22')
      g.strokeStyle = '#7a4b22'
      g.lineWidth = 2
      g.beginPath(); g.moveTo(px + 4, py + 4); g.lineTo(px + 20, py + 20); g.moveTo(px + 20, py + 4); g.lineTo(px + 4, py + 20); g.stroke()
      break
    case 'plank':
      for (const [dx, dy] of cells) {
        if (rot === 0) {
          g.fillStyle = '#d9a35f'
          g.fillRect(px + dx * U, py + dy * U, U, 8)
          g.fillStyle = '#9c6b30'
          g.fillRect(px + dx * U, py + dy * U + 8, U, 2)
          g.fillRect(px + dx * U + 4, py + dy * U + 10, 3, 6)
        } else box(g, px + dx * U, py + dy * U, '#d9a35f', '#9c6b30')
      }
      break
    case 'beam':
      for (const [dx, dy] of cells) {
        box(g, px + dx * U, py + dy * U, '#8d99a6', '#4a545e')
        g.fillStyle = '#4a545e'
        g.fillRect(px + dx * U + 4, py + dy * U + 4, 3, 3)
        g.fillRect(px + dx * U + 17, py + dy * U + 17, 3, 3)
      }
      break
    case 'spikes': {
      const d = o.dir ?? 0
      g.translate(px + U / 2, py + U / 2)
      g.rotate((d * Math.PI) / 2)
      g.fillStyle = '#6c757d'
      g.fillRect(-U / 2, U / 2 - 5, U, 5)
      g.fillStyle = '#dee2e6'
      g.strokeStyle = '#495057'
      g.lineWidth = 1
      for (let i = 0; i < 3; i++) {
        g.beginPath()
        g.moveTo(-U / 2 + i * 8, U / 2 - 5)
        g.lineTo(-U / 2 + i * 8 + 4, -U / 2 + 4)
        g.lineTo(-U / 2 + i * 8 + 8, U / 2 - 5)
        g.closePath()
        g.fill()
        g.stroke()
      }
      break
    }
    case 'sawrail': {
      const vert = rot === 1
      g.strokeStyle = '#495057'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(px + U / 2, py + U / 2)
      g.lineTo(px + U / 2 + (vert ? 0 : 3 * U), py + U / 2 + (vert ? 3 * U : 0))
      g.stroke()
      g.fillStyle = '#495057'
      for (let i = 0; i < 4; i++) g.fillRect(px + U / 2 - 3 + (vert ? 0 : i * U), py + U / 2 - 3 + (vert ? i * U : 0), 6, 6)
      const [sx, sy] = sawPos({ x0: (x * U + U / 2) * 256, y0: (y * U + U / 2) * 256, dx: vert ? 0 : 3 * C, dy: vert ? 3 * C : 0, by: 0 }, t)
      drawSaw(g, sx / 256, sy / 256, t)
      break
    }
    case 'spring': {
      g.translate(px + U / 2, py + U / 2)
      g.rotate((rot * Math.PI) / 2)
      g.fillStyle = '#495057'
      g.fillRect(-U / 2 + 2, U / 2 - 5, U - 4, 5)
      g.strokeStyle = '#adb5bd'
      g.lineWidth = 2
      g.beginPath()
      for (let i = 0; i <= 4; i++) g.lineTo(i % 2 === 0 ? -6 : 6, U / 2 - 5 - i * 3)
      g.stroke()
      g.fillStyle = '#e03131'
      g.fillRect(-U / 2 + 1, -U / 2 + 4, U - 2, 5)
      break
    }
    case 'ice':
      for (const [dx, dy] of cells) {
        box(g, px + dx * U, py + dy * U, '#c5f0ff', '#74c0fc')
        g.fillStyle = 'rgba(255,255,255,0.8)'
        g.fillRect(px + dx * U + 4, py + dy * U + 4, 8, 2)
      }
      break
    case 'belt': {
      for (const [dx, dy] of cells) box(g, px + dx * U, py + dy * U, '#343a40', '#212529')
      const dir = rot === 0 ? 1 : -1
      g.fillStyle = '#fab005'
      const shift = ((t * 2) % 12) * dir
      for (let i = 0; i < 6; i++) {
        const cx = px + 6 + ((i * 12 + shift + 72) % 72)
        g.beginPath()
        g.moveTo(cx - 3 * dir, py + 6)
        g.lineTo(cx + 3 * dir, py + 12)
        g.lineTo(cx - 3 * dir, py + 18)
        g.lineWidth = 2
        g.strokeStyle = '#fab005'
        g.stroke()
      }
      break
    }
    case 'crumble':
      for (const [dx, dy] of cells) {
        box(g, px + dx * U, py + dy * U, '#e9c46a', '#a7833a')
        g.strokeStyle = '#a7833a'
        g.lineWidth = 1
        g.beginPath(); g.moveTo(px + dx * U + 6, py + dy * U); g.lineTo(px + dx * U + 10, py + dy * U + 10); g.lineTo(px + dx * U + 7, py + dy * U + 24); g.stroke()
      }
      break
    case 'cannon': {
      box(g, px, py, '#495057', '#212529')
      const [dx, dy] = cannonDir(rot)
      g.fillStyle = '#212529'
      g.fillRect(px + U / 2 - 5 + dx * 10, py + U / 2 - 5 + dy * 10, 10, 10)
      g.fillStyle = '#ff922b'
      g.beginPath(); g.arc(px + U / 2, py + U / 2, 4, 0, Math.PI * 2); g.fill()
      break
    }
    case 'glue':
      for (const [dx, dy] of cells) {
        box(g, px + dx * U, py + dy * U, '#8ce99a', '#2f9e44')
        g.fillStyle = '#2f9e44'
        g.beginPath(); g.arc(px + dx * U + 8, py + dy * U + U, 3, 0, Math.PI); g.fill()
      }
      break
    case 'bomb': {
      if (o.ghost) {
        g.fillStyle = o.ghost === 'ok' ? 'rgba(255,80,80,0.18)' : 'rgba(0,0,0,0.15)'
        g.fillRect(px - U, py - U, 3 * U, 3 * U)
      }
      g.fillStyle = '#212529'
      g.beginPath(); g.arc(px + U / 2, py + U / 2 + 2, 9, 0, Math.PI * 2); g.fill()
      g.strokeStyle = '#ff922b'
      g.lineWidth = 2
      g.beginPath(); g.moveTo(px + U / 2 + 4, py + 6); g.lineTo(px + U / 2 + 8, py + 1); g.stroke()
      break
    }
  }
  g.restore()
  if (o.ghost === 'bad' && item !== 'bomb') {
    g.save()
    g.strokeStyle = '#e03131'
    g.lineWidth = 2
    for (const [dx, dy] of cells) g.strokeRect(px + dx * U + 1, py + dy * U + 1, U - 2, U - 2)
    g.restore()
  }
  if (o.owner !== undefined && !o.ghost) {
    const [dx, dy] = cells[0]
    g.fillStyle = JELLY[o.owner % JELLY.length]
    g.beginPath(); g.arc(px + dx * U + 4, py + dy * U + 4, 2.5, 0, Math.PI * 2); g.fill()
  }
}

function box(g: CanvasRenderingContext2D, x: number, y: number, fill: string, edge: string) {
  g.fillStyle = fill
  g.fillRect(x, y, U, U)
  g.strokeStyle = edge
  g.lineWidth = 2
  g.strokeRect(x + 1, y + 1, U - 2, U - 2)
}

function drawSaw(g: CanvasRenderingContext2D, x: number, y: number, t: number) {
  g.save()
  g.translate(x, y)
  g.rotate(t / 4)
  g.fillStyle = '#ced4da'
  g.beginPath()
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    const r = i % 2 === 0 ? 11 : 8
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  g.closePath()
  g.fill()
  g.fillStyle = '#868e96'
  g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.fill()
  g.restore()
}

/** 놓인 사물 전부 + 대포 탄. crumbleGone: 내 달리기에서 사라진 무너지는 발판 id */
export function drawPlaced(g: CanvasRenderingContext2D, placed: readonly Placed[], t: number, w: World | null, crumbleGone?: (id: number) => boolean) {
  for (const p of placed) drawItem(g, p.item, p.x, p.y, p.rot, { t, owner: p.by, dir: p.dir, gone: p.item === 'crumble' && !!crumbleGone?.(p.id) })
  if (w) {
    g.fillStyle = '#212529'
    for (const c of w.cannons) {
      for (const [bx, by] of bulletsAt(c, t)) {
        g.beginPath(); g.arc(bx / 256, by / 256, 5, 0, Math.PI * 2); g.fill()
      }
    }
  }
}

/** 젤리 캐릭터: 발 위치(sub 좌표 x,y) */
export function drawJelly(g: CanvasRenderingContext2D, seat: number, x: number, y: number, o: { face?: number; name?: string; ghost?: boolean; dead?: boolean; time?: number } = {}) {
  const cx = x / 256
  const bottom = y / 256
  const w = (HW * 2) / 256 + 2
  const h = H / 256
  const wob = Math.sin((o.time ?? 0) / 160 + seat) * 0.8
  g.save()
  if (o.ghost) g.globalAlpha = 0.45
  g.fillStyle = JELLY[seat % JELLY.length]
  g.strokeStyle = JELLY_DARK[seat % JELLY_DARK.length]
  g.lineWidth = 1.5
  const l = cx - w / 2 - wob / 2
  const top = bottom - h + wob
  const r = 7
  g.beginPath()
  g.moveTo(l + r, top)
  g.lineTo(l + w + wob - r, top)
  g.quadraticCurveTo(l + w + wob, top, l + w + wob, top + r)
  g.lineTo(l + w + wob, bottom - 2)
  g.quadraticCurveTo(l + w + wob, bottom, l + w + wob - 3, bottom)
  g.lineTo(l + 3, bottom)
  g.quadraticCurveTo(l, bottom, l, bottom - 2)
  g.lineTo(l, top + r)
  g.quadraticCurveTo(l, top, l + r, top)
  g.fill()
  g.stroke()
  // 눈
  const f = o.face ?? 1
  g.fillStyle = '#fff'
  const ey = top + 7
  for (const ex of [cx - 2 + f * 2, cx + 3 + f * 2]) {
    g.beginPath(); g.ellipse(ex, ey, 2.2, 3, 0, 0, Math.PI * 2); g.fill()
  }
  g.fillStyle = '#111'
  if (o.dead) {
    g.strokeStyle = '#111'
    g.lineWidth = 1
    for (const ex of [cx - 2 + f * 2, cx + 3 + f * 2]) {
      g.beginPath(); g.moveTo(ex - 1.5, ey - 1.5); g.lineTo(ex + 1.5, ey + 1.5); g.moveTo(ex + 1.5, ey - 1.5); g.lineTo(ex - 1.5, ey + 1.5); g.stroke()
    }
  } else {
    for (const ex of [cx - 2 + f * 2, cx + 3 + f * 2]) {
      g.beginPath(); g.arc(ex + f * 0.8, ey + 0.5, 1.1, 0, Math.PI * 2); g.fill()
    }
  }
  if (o.name) {
    g.font = '600 8px system-ui, sans-serif'
    g.textAlign = 'center'
    g.fillStyle = 'rgba(0,0,0,0.55)'
    const tw = g.measureText(o.name).width
    g.fillRect(cx - tw / 2 - 3, top - 13, tw + 6, 10)
    g.fillStyle = '#fff'
    g.fillText(o.name, cx, top - 5)
  }
  g.restore()
}

/** 상자 칸 그림(작은 캔버스): 사물 하나를 가운데에 */
export function drawItemIcon(cv: HTMLCanvasElement, item: ItemId) {
  const g = cv.getContext('2d')
  if (!g) return
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  const size = 64
  cv.width = size * dpr
  cv.height = size * dpr
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, size, size)
  const cells = itemCells(item, 0)
  const cw = item === 'bomb' ? 1 : Math.max(...cells.map((c) => c[0])) + 1
  const ch = item === 'bomb' ? 1 : Math.max(...cells.map((c) => c[1])) + 1
  const s = Math.min(1.8, (size - 8) / (Math.max(cw, ch) * U))
  g.translate(size / 2 - (cw * U * s) / 2, size / 2 - (ch * U * s) / 2)
  g.scale(s, s)
  drawItem(g, item, 0, 0, 0, { t: 20, dir: 0 })
}

export const itemName = (id: ItemId) => ITEMS[id].name
