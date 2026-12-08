// Two player football 캔버스 그리기. 캔버스 내부 색은 CLAUDE.md 색 예외(Two player football 캔버스 내부 색).
import { fieldToScreen, type Orient } from './board.ts'
import { BALL_R, DISC_R, FIELD, PULL_MAX, type Frame, type Vec } from './physics.ts'

const GRASS_A = '#2e8b45'
const GRASS_B = '#28803e'
const LINE = 'rgba(255,255,255,0.85)'
const NET = 'rgba(255,255,255,0.35)'
/** 둥근 모서리 바깥(경기장 밖) */
const OUTSIDE = '#1f5e2f'
const SEAT_FILL = ['#e4572e', '#2d7dd2'] as const
const SEAT_EDGE = ['#9e2f12', '#164f8c'] as const
const NUMBER = '#ffffff'
const SELECT = '#ffe066'
const AIM = 'rgba(255,255,255,0.9)'
const POWER = 'rgba(255,255,255,0.14)'
const BALL = '#f7f7f7'
const BALL_EDGE = '#222222'

/** 원판 등번호: 골키퍼 1, 나머지 2~5 */
const NUMBERS = ['1', '2', '3', '4', '5']

export type DrawOpts = {
  /** 조준 중: 원판 자리와 손가락 자리(경기장 좌표) */
  aim: { from: Vec; to: Vec } | null
  /** 테두리를 강조할 원판 index(0~9) */
  selectable: number[] | null
}

export function drawScene(ctx: CanvasRenderingContext2D, frame: Frame, o: Orient, scale: number, opts: DrawOpts): void {
  const P = (p: Vec) => fieldToScreen(p, o, scale)
  const { w, h, goalW, goalD, centerR, cornerR } = FIELD
  const top = h / 2 - goalW / 2
  const bottom = h / 2 + goalW / 2
  const cw = ctx.canvas.width
  const ch = ctx.canvas.height
  ctx.clearRect(0, 0, cw, ch)

  const poly = (pts: Vec[], fill: string | null, stroke: string | null, lw = 2) => {
    ctx.beginPath()
    pts.forEach((p, i) => {
      const [x, y] = P(p)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.closePath()
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = lw * scale
      ctx.stroke()
    }
  }
  const circle = (c: Vec, r: number, fill: string | null, stroke: string | null, lw = 2) => {
    const [x, y] = P(c)
    ctx.beginPath()
    ctx.arc(x, y, r * scale, 0, Math.PI * 2)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = lw * scale
      ctx.stroke()
    }
  }

  // 잔디 줄무늬
  const stripes = 10
  for (let i = 0; i < stripes; i++) {
    const x0 = (w / stripes) * i
    poly([[x0, 0], [x0 + w / stripes, 0], [x0 + w / stripes, h], [x0, h]], i % 2 ? GRASS_B : GRASS_A, null)
  }
  // 골문
  for (const side of [0, 1]) {
    const x0 = side === 0 ? -goalD : w
    poly([[x0, top], [x0 + goalD, top], [x0 + goalD, bottom], [x0, bottom]], NET, LINE)
  }
  // 선
  const c = cornerR
  ctx.lineCap = 'round'
  // 둥근 모서리(물리의 모서리 원호와 같은 반지름). 원호 바깥 잔디는 바탕색으로 덮는다
  const outline: Vec[] = []
  const arc = (cx: number, cy: number, a0: number) => {
    for (let k = 0; k <= 8; k++) {
      const t = a0 + (k / 8) * (Math.PI / 2)
      outline.push([cx + Math.cos(t) * c, cy + Math.sin(t) * c])
    }
  }
  arc(w - c, c, -Math.PI / 2)
  arc(w - c, h - c, 0)
  arc(c, h - c, Math.PI / 2)
  arc(c, c, Math.PI)
  for (const [cx, cy, a0, ox, oy] of [[w - c, c, -Math.PI / 2, w, 0], [w - c, h - c, 0, w, h], [c, h - c, Math.PI / 2, 0, h], [c, c, Math.PI, 0, 0]] as const) {
    const pts: Vec[] = [[ox, oy]]
    for (let k = 0; k <= 8; k++) {
      const t = a0 + (k / 8) * (Math.PI / 2)
      pts.push([cx + Math.cos(t) * c, cy + Math.sin(t) * c])
    }
    poly(pts, OUTSIDE, null)
  }
  poly(outline, null, LINE, 3)
  poly([[w / 2, 0], [w / 2, h]], null, LINE)
  circle([w / 2, h / 2], centerR, null, LINE)
  circle([w / 2, h / 2], 4, LINE, null)
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : w
    const d = side === 0 ? 1 : -1
    poly([[x0, h / 2 - 150], [x0 + d * 130, h / 2 - 150], [x0 + d * 130, h / 2 + 150], [x0, h / 2 + 150]], null, LINE)
  }

  // 조준: 최대 힘 원과 방향 선
  if (opts.aim) {
    circle(opts.aim.from, PULL_MAX, POWER, null)
    const [fx, fy] = opts.aim.from
    const [tx, ty] = opts.aim.to
    poly([[fx, fy], [fx - (tx - fx), fy - (ty - fy)]], null, AIM, 3)
  }

  // 원판
  frame.discs.forEach((p, i) => {
    const seat = i < 5 ? 0 : 1
    if (opts.selectable?.includes(i)) circle(p, DISC_R + 5, null, SELECT, 4)
    circle(p, DISC_R, SEAT_FILL[seat], SEAT_EDGE[seat], 3)
    const [x, y] = P(p)
    ctx.fillStyle = NUMBER
    ctx.font = `bold ${Math.round(24 * scale)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(NUMBERS[i % 5], x, y + 1 * scale)
  })
  // 공
  circle(frame.ball, BALL_R, BALL, BALL_EDGE, 2)
  circle(frame.ball, BALL_R * 0.35, BALL_EDGE, null)
}
