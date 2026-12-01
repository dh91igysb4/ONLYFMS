// 경기장 배치·골키퍼 색 (설계 §6). 화면 전용 순수 함수.
import type { SlotCode } from './data.ts'

type Pt = { x: number; y: number }

/**
 * 자리 코드마다 고정 좌표. 0~1, y=0이 상대 골대 쪽(공격수 위, GK 아래).
 * 아래에서 위로 공격하는 팀을 뒤에서 보므로 R 자리는 오른쪽(x 큼).
 * 줄: GK .92 · 수비 .745–.78 · 윙백 .62 · 수비형 .61 · 중앙 .46 · 공격형 .31 · 윙 .21 · 투톱 .12 · 원톱 .08
 */
const SPOT: Record<SlotCode, Pt> = {
  GK: { x: 0.5, y: 0.92 },
  RB: { x: 0.89, y: 0.745 },
  RCB: { x: 0.7, y: 0.78 },
  CB: { x: 0.5, y: 0.78 },
  LCB: { x: 0.3, y: 0.78 },
  LB: { x: 0.11, y: 0.745 },
  RWB: { x: 0.9, y: 0.62 },
  LWB: { x: 0.1, y: 0.62 },
  RDM: { x: 0.67, y: 0.62 },
  CDM: { x: 0.5, y: 0.62 },
  LDM: { x: 0.33, y: 0.62 },
  RM: { x: 0.89, y: 0.46 },
  RCM: { x: 0.69, y: 0.47 },
  CM: { x: 0.5, y: 0.47 },
  LCM: { x: 0.31, y: 0.47 },
  LM: { x: 0.11, y: 0.46 },
  RAM: { x: 0.7, y: 0.31 },
  CAM: { x: 0.5, y: 0.31 },
  LAM: { x: 0.3, y: 0.31 },
  RW: { x: 0.88, y: 0.21 },
  LW: { x: 0.12, y: 0.21 },
  RF: { x: 0.69, y: 0.12 },
  CF: { x: 0.5, y: 0.1 },
  LF: { x: 0.31, y: 0.12 },
  ST: { x: 0.5, y: 0.08 },
}

/** 거의 같은 자리(같은 코드 두 번, ST+CF 등)로 볼 거리. 이 안이면 좌우로 벌린다 */
const SAME = 0.05
const SPREAD = 0.2

export function layout(slots: SlotCode[]): Pt[] {
  const pts = slots.map((s) => ({ ...(SPOT[s] ?? { x: 0.5, y: 0.5 }) }))
  const done = new Set<number>()
  for (let i = 0; i < pts.length; i++) {
    if (done.has(i)) continue
    const group = [i]
    for (let j = i + 1; j < pts.length; j++)
      if (!done.has(j) && Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < SAME) group.push(j)
    if (group.length === 1) continue
    // 무리 가운데를 기준으로 나란히, 경기장 밖으로 나가면 안쪽으로 민다
    const cx = group.reduce((a, k) => a + pts[k].x, 0) / group.length
    const cy = group.reduce((a, k) => a + pts[k].y, 0) / group.length
    const half = ((group.length - 1) * SPREAD) / 2
    const start = Math.min(Math.max(cx - half, 0.08), 0.92 - 2 * half)
    group.forEach((k, n) => {
      pts[k] = { x: start + n * SPREAD, y: cy }
      done.add(k)
    })
  }
  spreadRows(pts)
  return pts
}

/** 같은 줄 이웃 사이 목표 가로 거리, 줄 양 끝 한계 */
const ROW_GAP = 0.24
const EDGE = 0.1

/**
 * 붐비는 줄(이웃 거리 < ROW_GAP)은 가운데를 지키며 넓혀 고르게 놓는다(최대 EDGE~1−EDGE).
 * 이름 칸이 넓어져 긴 이름(SCHWEINSTEIGER 등)도 읽히는 크기로 들어간다.
 */
function spreadRows(pts: Pt[]): void {
  const order = pts.map((_, i) => i).sort((a, b) => pts[a].y - pts[b].y)
  const bands: number[][] = []
  for (const i of order) {
    const last = bands[bands.length - 1]
    if (last && pts[i].y - pts[last[last.length - 1]].y < ROW_BAND) last.push(i)
    else bands.push([i])
  }
  for (const band of bands) {
    if (band.length < 2) continue
    band.sort((a, b) => pts[a].x - pts[b].x)
    const xs = band.map((i) => pts[i].x)
    let gap = Infinity
    for (let k = 1; k < xs.length; k++) gap = Math.min(gap, xs[k] - xs[k - 1])
    if (gap >= ROW_GAP) continue
    const a = xs[0], b = xs[xs.length - 1]
    const span = Math.min(Math.max(b - a, (band.length - 1) * ROW_GAP), 1 - 2 * EDGE)
    const left = Math.min(Math.max((a + b) / 2 - span / 2, EDGE), 1 - EDGE - span)
    band.forEach((i, k) => { pts[i] = { x: left + (k * span) / (band.length - 1), y: pts[i].y } })
  }
}

/** 이름 칸이 같은 줄에 있다고 볼 세로 거리(두 줄 이름 칸 높이보다 넉넉히) */
export const ROW_BAND = 0.08
/** 이름 칸 사이 최소 틈, 이름 칸 최대 너비 */
const NAME_GAP = 0.01
export const NAME_MAX = 0.24

/**
 * 선수마다 이름 칸 너비(경기장 너비 대비). 같은 줄 이웃과의 가로 거리에서 틈을 뺀 값이라
 * 이웃 둘의 반너비 합이 둘 사이 거리를 넘지 않는다(겹치지 않는다).
 */
export function nameWidths(pts: Pt[]): number[] {
  return pts.map((p, i) => {
    let w = NAME_MAX
    pts.forEach((q, j) => {
      if (j !== i && Math.abs(p.y - q.y) < ROW_BAND) w = Math.min(w, Math.abs(p.x - q.x) - NAME_GAP)
    })
    // 경기장 가장자리 밖으로 나가지 않게
    return Math.max(0.05, Math.min(w, 2 * p.x, 2 * (1 - p.x)))
  })
}

// 골키퍼 셔츠 후보(실제 GK 유니폼에 흔한 색). 팀 셔츠와 가장 먼 색을 고른다.
const GK_SHIRTS = ['#1fb84a', '#f2d400', '#ff7a1a', '#8e3fd6', '#14b8d4', '#e83f8a', '#222222']

function rgb(hex: string): [number, number, number] {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? '808080'
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

// 사람 눈에 가까운 가중 거리("redmean")
function dist(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const rm = (r1 + r2) / 2
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2)
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** 팀 셔츠색과 대비되는 GK [셔츠, 등번호] */
export function gkKit(kit: [string, string]): [string, string] {
  let best = GK_SHIRTS[0]
  for (const c of GK_SHIRTS) if (dist(c, kit[0]) > dist(best, kit[0])) best = c
  return [best, luminance(best) > 0.4 ? '#111111' : '#ffffff']
}

/** 이름 칸에서 한 줄에 들어가야 하는 가장 긴 덩어리 글자 수. 공백에서, 또 `-` 뒤에서 줄이 바뀐다 */
export function longestChunk(name: string): number {
  return Math.max(...name.split(' ').flatMap((w) => w.replace(/-/g, '- ').split(' ')).map((c) => c.length))
}
