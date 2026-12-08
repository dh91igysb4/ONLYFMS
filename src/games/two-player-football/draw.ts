// Two player football 캔버스 그리기. 캔버스 내부 색은 CLAUDE.md 색 예외(Two player football 캔버스 내부 색).
import { fieldToScreen, type Orient } from './board.ts'
import { BALL_R, DISC_R, FIELD, PULL_MAX, type Frame, type Vec } from './physics.ts'
import type { Kit } from './teams.ts'

const GRASS_A = '#2f8f47'
const GRASS_B = '#2a843f'
const SPECK_LIGHT = 'rgba(255,255,255,0.05)'
const SPECK_DARK = 'rgba(0,0,0,0.06)'
const LINE = 'rgba(255,255,255,0.88)'
const NET_BG = 'rgba(10,30,15,0.45)'
const NET_LINE = 'rgba(255,255,255,0.32)'
const POST = '#ffffff'
const POST_EDGE = '#9aa3a8'
/** 경기장 밖 둘레 */
const OUTSIDE = '#1d5a2c'
const OUTSIDE_EDGE = '#174a24'
const SHADOW = 'rgba(0,0,0,0.32)'
const SEAT_LIGHT = ['#ff8a63', '#66a8ef'] as const
const SEAT_FILL = ['#e4572e', '#2d7dd2'] as const
const SEAT_DARK = ['#8f2a10', '#153f74'] as const
const SEAT_RIM = ['#f7b8a3', '#b5d4f6'] as const
const NUMBER = '#ffffff'
const NUMBER_SHADOW = 'rgba(0,0,0,0.45)'
const SELECT = 'rgba(255,224,102,0.95)'
const SELECT_GLOW = 'rgba(255,224,102,0.28)'
const POWER_RING = 'rgba(255,255,255,0.18)'
const BAND = 'rgba(255,255,255,0.55)'
const GUIDE = 'rgba(255,255,255,0.85)'
const GHOST_FILL = 'rgba(255,255,255,0.18)'
const GHOST_EDGE = 'rgba(255,255,255,0.75)'
const BALL_LIGHT = '#ffffff'
const BALL_MID = '#ececec'
const BALL_DARK = '#9c9c9c'
const PATCH = '#262626'
const BALL_EDGE = '#3a3a3a'

/** 원판 등번호: 골키퍼 1, 나머지 2~5 */
const NUMBERS = ['1', '2', '3', '4', '5']

export type DrawOpts = {
  /** 조준 중: 원판 자리, 지금 당긴 슛(없으면 너무 짧게 당김), 조준선(board.ts aimGuide) */
  aim: { from: Vec; shot: { dx: number; dy: number } | null; guide?: { end: Vec; hit: string | null } | null } | null
  /** 좌석별 유니폼(없으면 기본 빨강·파랑) */
  kits?: [Kit | null, Kit | null]
  /** 내 팀 최대 당김(힘 호 비율) */
  pullMax?: number
  /** 테두리를 강조할 원판 index(0~9) */
  selectable: number[] | null
}

/** 힘(0~1)에 따라 초록 → 노랑 → 빨강 */
export function powerColor(t: number): string {
  const k = Math.max(0, Math.min(1, t))
  const r = k < 0.5 ? Math.round(80 + 350 * k) : 255
  const g = k < 0.5 ? 220 : Math.round(220 - 300 * (k - 0.5))
  return `rgb(${r},${g},70)`
}

/** 두 #rrggbb 색을 t(0~1)만큼 섞는다 */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t)
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}

/** 잔디 얼룩 자리(고정 난수, 경기장 좌표) */
const SPECKS: [number, number, number][] = (() => {
  let seed = 12345
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const out: [number, number, number][] = []
  for (let i = 0; i < 260; i++) out.push([rnd() * FIELD.w, rnd() * FIELD.h, 3 + rnd() * 9])
  return out
})()

export function drawScene(ctx: CanvasRenderingContext2D, frame: Frame, o: Orient, scale: number, opts: DrawOpts): void {
  const P = (p: Vec) => fieldToScreen(p, o, scale)
  const { w, h, goalW, goalD, centerR, cornerR, postR } = FIELD
  const top = h / 2 - goalW / 2
  const bottom = h / 2 + goalW / 2
  const cw = ctx.canvas.width
  const ch = ctx.canvas.height
  const S = scale
  ctx.clearRect(0, 0, cw, ch)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const path = (pts: Vec[], close = true) => {
    ctx.beginPath()
    pts.forEach((p, i) => {
      const [x, y] = P(p)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    if (close) ctx.closePath()
  }
  const poly = (pts: Vec[], fill: string | null, stroke: string | null, lw = 2, close = true) => {
    path(pts, close)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = lw * S
      ctx.stroke()
    }
  }
  const circle = (c: Vec, r: number, fill: string | CanvasGradient | null, stroke: string | null, lw = 2) => {
    const [x, y] = P(c)
    ctx.beginPath()
    ctx.arc(x, y, r * S, 0, Math.PI * 2)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = lw * S
      ctx.stroke()
    }
  }
  /** 경기장 좌표 원호(c 중심, a0~a1 라디안) 점들 */
  const arcPts = (c: Vec, r: number, a0: number, a1: number, n = 16): Vec[] => {
    const pts: Vec[] = []
    for (let k = 0; k <= n; k++) {
      const t = a0 + ((a1 - a0) * k) / n
      pts.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r])
    }
    return pts
  }

  // 바깥 둘레
  ctx.fillStyle = OUTSIDE
  ctx.fillRect(0, 0, cw, ch)

  // 경기장 모양(둥근 모서리, 물리의 모서리 원호와 같은 반지름)
  const c = cornerR
  const outline: Vec[] = [
    ...arcPts([w - c, c], c, -Math.PI / 2, 0, 8),
    ...arcPts([w - c, h - c], c, 0, Math.PI / 2, 8),
    ...arcPts([c, h - c], c, Math.PI / 2, Math.PI, 8),
    ...arcPts([c, c], c, Math.PI, Math.PI * 1.5, 8),
  ]

  // 잔디: 줄무늬 + 얼룩. 경기장 모양으로 잘라 그린다
  ctx.save()
  path(outline)
  ctx.clip()
  const stripes = 12
  for (let i = 0; i < stripes; i++) {
    const x0 = (w / stripes) * i
    poly([[x0, 0], [x0 + w / stripes, 0], [x0 + w / stripes, h], [x0, h]], i % 2 ? GRASS_B : GRASS_A, null)
  }
  SPECKS.forEach(([x, y, r], i) => circle([x, y], r, i % 2 ? SPECK_LIGHT : SPECK_DARK, null))
  // 가장자리 그늘
  const [gx, gy] = P([w / 2, h / 2])
  const vg = ctx.createRadialGradient(gx, gy, Math.min(cw, ch) * 0.3, gx, gy, Math.max(cw, ch) * 0.65)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(0,0,0,0.22)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, cw, ch)
  ctx.restore()

  // 골문: 그물 바탕 + 그물 눈 + 테두리
  for (const side of [0, 1]) {
    const x0 = side === 0 ? -goalD : w
    const box: Vec[] = [[x0, top], [x0 + goalD, top], [x0 + goalD, bottom], [x0, bottom]]
    poly(box, NET_BG, null)
    ctx.save()
    path(box)
    ctx.clip()
    for (let k = -goalW; k <= goalW + goalD; k += 12) {
      poly([[x0, top + k], [x0 + goalD, top + k + goalD]], null, NET_LINE, 1, false)
      poly([[x0, top + k + goalD], [x0 + goalD, top + k]], null, NET_LINE, 1, false)
    }
    ctx.restore()
    const back = side === 0 ? -goalD : w + goalD
    const front = side === 0 ? 0 : w
    poly([[front, top], [back, top], [back, bottom], [front, bottom]], null, LINE, 3, false)
  }

  // 선
  path(outline)
  ctx.strokeStyle = OUTSIDE_EDGE
  ctx.lineWidth = 8 * S
  ctx.stroke()
  poly(outline, null, LINE, 3)
  poly([[w / 2, 0], [w / 2, h]], null, LINE, 2.5, false)
  circle([w / 2, h / 2], centerR, null, LINE, 2.5)
  circle([w / 2, h / 2], 5, LINE, null)
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : w
    const d = side === 0 ? 1 : -1
    // 페널티 구역·골 구역·페널티 점·반원
    poly([[x0, h / 2 - 150], [x0 + d * 130, h / 2 - 150], [x0 + d * 130, h / 2 + 150], [x0, h / 2 + 150]], null, LINE, 2.5, false)
    poly([[x0, h / 2 - 75], [x0 + d * 50, h / 2 - 75], [x0 + d * 50, h / 2 + 75], [x0, h / 2 + 75]], null, LINE, 2.5, false)
    circle([x0 + d * 95, h / 2], 4, LINE, null)
    const spot: Vec = [x0 + d * 95, h / 2]
    const a = Math.acos(35 / 70)
    const base = side === 0 ? 0 : Math.PI
    poly(arcPts(spot, 70, base - a, base + a), null, LINE, 2.5, false)
  }
  // 모서리 작은 호(둥근 모서리 안쪽)
  for (const [cx, cy, a0] of [[c, c, 0], [w - c, c, Math.PI / 2], [w - c, h - c, Math.PI], [c, h - c, Math.PI * 1.5]] as const) {
    const ox = cx + (cx < w / 2 ? -c : c) * Math.SQRT1_2
    const oy = cy + (cy < h / 2 ? -c : c) * Math.SQRT1_2
    poly(arcPts([ox, oy], 18, a0, a0 + Math.PI / 2, 6), null, LINE, 2, false)
  }

  // 그림자(빛은 화면 왼쪽 위에서)
  const shadowOff = 4 * S
  const shadow = (p: Vec, r: number) => {
    const [x, y] = P(p)
    ctx.beginPath()
    ctx.ellipse(x + shadowOff, y + shadowOff * 1.3, r * S * 1.02, r * S * 0.96, 0, 0, Math.PI * 2)
    ctx.fillStyle = SHADOW
    ctx.fill()
  }

  // 골대 기둥
  for (const px of [0, w]) {
    for (const py of [top, bottom]) {
      shadow([px, py], postR + 2)
      circle([px, py], postR + 2, POST, POST_EDGE, 1.5)
    }
  }

  // 조준: 힘 호, 뒤로 당긴 고무줄, 나갈 방향 조준선(길이는 팀 에임, 처음 닿는 곳에서 멈춤)
  if (opts.aim) {
    const { from, shot, guide } = opts.aim
    const pullMax = opts.pullMax ?? PULL_MAX
    circle(from, DISC_R + 9, null, POWER_RING, 5)
    if (shot) {
      const len = Math.sqrt(shot.dx * shot.dx + shot.dy * shot.dy)
      const t = Math.min(1, len / pullMax)
      const ux = shot.dx / len
      const uy = shot.dy / len
      const col = powerColor(t)
      // 고무줄: 원판 뒤로 당긴 쪽
      const back: Vec = [from[0] + ux * (DISC_R + len * 0.5), from[1] + uy * (DISC_R + len * 0.5)]
      ctx.setLineDash([6 * S, 6 * S])
      poly([from, back], null, BAND, 3, false)
      ctx.setLineDash([])
      circle(back, 6, BAND, null)
      // 조준선
      if (guide) {
        const s0: Vec = [from[0] - ux * (DISC_R + 2), from[1] - uy * (DISC_R + 2)]
        const d = Math.hypot(guide.end[0] - from[0], guide.end[1] - from[1])
        if (d > DISC_R + 2) {
          ctx.setLineDash([10 * S, 7 * S])
          poly([s0, guide.end], null, GUIDE, 3, false)
          ctx.setLineDash([])
        }
        if (guide.hit) circle(guide.end, DISC_R, GHOST_FILL, GHOST_EDGE, 2)
        else {
          const head = 14
          const hb: Vec = [guide.end[0] + ux * head, guide.end[1] + uy * head]
          poly([guide.end, [hb[0] - uy * head * 0.6, hb[1] + ux * head * 0.6], [hb[0] + uy * head * 0.6, hb[1] - ux * head * 0.6]], GUIDE, null)
        }
      }
      // 힘 막대: 원판 둘레 호
      const [x, y] = P(from)
      ctx.beginPath()
      ctx.arc(x, y, (DISC_R + 9) * S, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t)
      ctx.strokeStyle = col
      ctx.lineWidth = 5 * S
      ctx.stroke()
    }
  }

  // 원판: 그림자 + 입체(빛 왼쪽 위) + 유니폼 무늬 + 테 + 등번호
  frame.discs.forEach((p) => shadow(p, DISC_R))
  frame.discs.forEach((p, i) => {
    const seat = i < 5 ? 0 : 1
    const kit = opts.kits?.[seat] ?? null
    const main = kit?.main ?? SEAT_FILL[seat]
    const light = kit ? mix(kit.main, '#ffffff', 0.35) : SEAT_LIGHT[seat]
    const dark = kit ? mix(kit.main, '#000000', 0.5) : SEAT_DARK[seat]
    const rim = kit?.trim ?? SEAT_RIM[seat]
    const num = kit?.number ?? NUMBER
    const [x, y] = P(p)
    const r = DISC_R * S
    if (opts.selectable?.includes(i)) {
      circle(p, DISC_R + 8, SELECT_GLOW, null)
      circle(p, DISC_R + 5, null, SELECT, 3)
    }
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
    g.addColorStop(0, light)
    g.addColorStop(0.6, main)
    g.addColorStop(1, dark)
    circle(p, DISC_R, g, null)
    if (kit && kit.pattern !== 'solid') {
      ctx.save()
      ctx.beginPath()
      ctx.arc(x, y, r * 0.95, 0, Math.PI * 2)
      ctx.clip()
      ctx.globalAlpha = 0.85
      ctx.fillStyle = kit.trim
      if (kit.pattern === 'stripes') {
        for (let k = -2; k <= 2; k += 2) ctx.fillRect(x + (k - 0.5) * r * 0.36, y - r, r * 0.36, 2 * r)
      } else {
        const c = r * 0.5
        for (let gx = -2; gx < 2; gx++) for (let gy = -2; gy < 2; gy++) if ((gx + gy) % 2 === 0) ctx.fillRect(x + gx * c, y + gy * c, c, c)
      }
      ctx.restore()
      // 무늬 위 음영을 다시 얹는다
      const g2 = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.3, x, y, r)
      g2.addColorStop(0, 'rgba(255,255,255,0)')
      g2.addColorStop(1, 'rgba(0,0,0,0.35)')
      circle(p, DISC_R, g2, null)
    }
    circle(p, DISC_R, null, dark, 2.5)
    circle(p, DISC_R * 0.72, null, rim, 2.5)
    // 윗면 반사
    ctx.beginPath()
    ctx.ellipse(x - r * 0.3, y - r * 0.42, r * 0.42, r * 0.2, -0.5, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.fill()
    ctx.font = `bold ${Math.round(22 * S)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = NUMBER_SHADOW
    ctx.fillText(NUMBERS[i % 5], x + 1.2 * S, y + 2.2 * S)
    ctx.fillStyle = num
    ctx.fillText(NUMBERS[i % 5], x, y + 1 * S)
  })

  // 공: 그림자 + 구 음영 + 굴러가는 무늬
  const b = frame.ball
  shadow(b, BALL_R)
  const [bx, by] = P(b)
  const br = BALL_R * S
  const bg = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.4, br * 0.1, bx, by, br)
  bg.addColorStop(0, BALL_LIGHT)
  bg.addColorStop(0.65, BALL_MID)
  bg.addColorStop(1, BALL_DARK)
  ctx.save()
  ctx.beginPath()
  ctx.arc(bx, by, br, 0, Math.PI * 2)
  ctx.fillStyle = bg
  ctx.fill()
  ctx.clip()
  const spin = (b[0] + b[1]) / BALL_R
  const pent = (cx: number, cy: number, rr: number, rot: number) => {
    ctx.beginPath()
    for (let k = 0; k < 5; k++) {
      const t = rot + (k * Math.PI * 2) / 5
      const px = cx + Math.cos(t) * rr
      const py = cy + Math.sin(t) * rr
      if (k === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fillStyle = PATCH
    ctx.fill()
  }
  const ox = Math.cos(spin) * br * 0.25
  const oy = Math.sin(spin * 0.7) * br * 0.25
  pent(bx + ox, by + oy, br * 0.32, spin)
  for (let k = 0; k < 5; k++) {
    const t = spin + (k * Math.PI * 2) / 5 + Math.PI / 5
    pent(bx + ox + Math.cos(t) * br * 0.9, by + oy + Math.sin(t) * br * 0.9, br * 0.3, spin + Math.PI / 5)
  }
  ctx.restore()
  circle(b, BALL_R, null, BALL_EDGE, 1.5)
  ctx.beginPath()
  ctx.ellipse(bx - br * 0.32, by - br * 0.38, br * 0.32, br * 0.17, -0.6, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.fill()
}
