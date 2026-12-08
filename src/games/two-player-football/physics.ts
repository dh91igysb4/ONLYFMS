// Two player football 물리 (설계 docs/superpowers/specs/2026-12-08-two-player-football-design.md §5).
// 순수 함수, 외부 의존 없음. 서버(duel 함수)와 브라우저가 같은 결과를 내야 하므로
// 사칙연산·Math.sqrt·Math.round·Math.min·Math.max·Math.abs만 쓰고 처리 순서를 고정한다.

export type Vec = [number, number]

/** 논리 경기장(단위 u). 좌석 0이 왼쪽 골문을 지킨다 */
export const FIELD = { w: 1000, h: 640, goalW: 180, goalD: 40, postR: 4, cornerR: 30, centerR: 80 } as const

export const DISC_R = 26
export const DISC_M = 1
/** 공 반지름 = 원판의 0.66배 (2026-12-08 사용자 결정) */
export const BALL_R = DISC_R * 0.66
export const BALL_M = 0.4
/** 기준(파워 3단계) 당긴 벡터 최대 길이(u). 팀별 값은 teams.ts PULL_BY_LEVEL */
export const PULL_MAX = 160
/** 가장 센 팀(파워 5단계)의 최대 당김(u). teams.ts PULL_BY_LEVEL의 마지막 값과 같다(시험) */
export const PULL_MAX_ALL = 175
/** 당긴 길이 → 속력 (v2와 같은 1400/160) */
export const K = 1400 / PULL_MAX
/** 모든 물체의 최고 속력(u/s) = 가장 센 슛. 한 걸음 이동(VMAX·DT ≈ 12.8u)이 공 반지름(17.16u)보다 작아 터널링이 없다 */
export const VMAX = PULL_MAX_ALL * K
export const DT = 1 / 120
export const MAX_STEPS = 2400
/** 모든 속력이 이 값 아래면 멈춘다(u/s) */
export const REST = 3

const E_BODY = 0.85
const E_WALL = 0.7
/** 구름 마찰(u/s²)과 비례 감쇠(1/s). 손맛으로 맞춘 값 */
const DISC_FRICTION = 600
const DISC_DAMP = 1.0
const BALL_FRICTION = 450
const BALL_DAMP = 0.8

const MOUTH_TOP = FIELD.h / 2 - FIELD.goalW / 2
const MOUTH_BOTTOM = FIELD.h / 2 + FIELD.goalW / 2
const POSTS: Vec[] = [
  [0, MOUTH_TOP],
  [0, MOUTH_BOTTOM],
  [FIELD.w, MOUTH_TOP],
  [FIELD.w, MOUTH_BOTTOM],
]

/** discs: 10개(좌석 0이 0~4, 0이 골키퍼 / 좌석 1이 5~9) */
export type World = { discs: Vec[]; ball: Vec }
/** index: 쏘는 원판(0~9). 원판은 당긴 반대 방향으로 |d|·K 속력을 받는다 */
export type Shot = { index: number; dx: number; dy: number }
export type Frame = World

type Body = { x: number; y: number; vx: number; vy: number; r: number; m: number; f: number; d: number }

export function round2(v: number): number {
  return Math.round(v * 100) / 100
}

function speed(b: Body): number {
  return Math.sqrt(b.vx * b.vx + b.vy * b.vy)
}

/** 원–원 충돌: 겹침을 질량비로 나눠 풀고, 다가오는 중이면 반발 충격량 */
function collide(a: Body, b: Body): void {
  let dx = b.x - a.x
  let dy = b.y - a.y
  const rr = a.r + b.r
  let d2 = dx * dx + dy * dy
  if (d2 >= rr * rr) return
  if (d2 === 0) {
    // 같은 자리: x축 방향으로 정해 밀어낸다(d = 1, 법선은 단위 벡터)
    dx = 1
    dy = 0
    d2 = 1
  }
  const d = Math.sqrt(d2)
  const nx = dx / d
  const ny = dy / d
  const overlap = rr - d
  const mt = a.m + b.m
  a.x -= nx * overlap * (b.m / mt)
  a.y -= ny * overlap * (b.m / mt)
  b.x += nx * overlap * (a.m / mt)
  b.y += ny * overlap * (a.m / mt)
  const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
  if (vn >= 0) return
  const j = (-(1 + E_BODY) * vn) / (1 / a.m + 1 / b.m)
  a.vx -= (j / a.m) * nx
  a.vy -= (j / a.m) * ny
  b.vx += (j / b.m) * nx
  b.vy += (j / b.m) * ny
}

/** 고정 원(골대·모서리 바깥 원)에서 밀어내고 법선 속도를 반사 */
function pushFromPoint(b: Body, px: number, py: number, minDist: number): void {
  const dx = b.x - px
  const dy = b.y - py
  const d2 = dx * dx + dy * dy
  if (d2 >= minDist * minDist || d2 === 0) return
  const d = Math.sqrt(d2)
  const nx = dx / d
  const ny = dy / d
  b.x = px + nx * minDist
  b.y = py + ny * minDist
  const vn = b.vx * nx + b.vy * ny
  if (vn < 0) {
    b.vx -= (1 + E_WALL) * vn * nx
    b.vy -= (1 + E_WALL) * vn * ny
  }
}

/** 둥근 모서리: 모서리 원 중심(cx, cy)에서 C − r 밖으로 나가지 않게 */
function keepInCorner(b: Body, cx: number, cy: number): void {
  const lim = FIELD.cornerR - b.r
  const dx = b.x - cx
  const dy = b.y - cy
  const d2 = dx * dx + dy * dy
  if (d2 <= lim * lim) return
  const d = Math.sqrt(d2)
  const nx = dx / d
  const ny = dy / d
  b.x = cx + nx * lim
  b.y = cy + ny * lim
  const vn = b.vx * nx + b.vy * ny
  if (vn > 0) {
    b.vx -= (1 + E_WALL) * vn * nx
    b.vy -= (1 + E_WALL) * vn * ny
  }
}

function wallX(b: Body, x: number, sign: 1 | -1): void {
  // sign 1: x보다 작아지면 안 된다, -1: 커지면 안 된다
  if (sign === 1 ? b.x < x : b.x > x) {
    b.x = x
    if (sign === 1 ? b.vx < 0 : b.vx > 0) b.vx = -b.vx * E_WALL
  }
}

function wallY(b: Body, y: number, sign: 1 | -1): void {
  if (sign === 1 ? b.y < y : b.y > y) {
    b.y = y
    if (sign === 1 ? b.vy < 0 : b.vy > 0) b.vy = -b.vy * E_WALL
  }
}

function walls(b: Body): void {
  const { w, h, goalD, cornerR: c } = FIELD
  const inMouth = b.y >= MOUTH_TOP && b.y <= MOUTH_BOTTOM
  if (b.x < 0 || b.x > w) {
    // 골문 상자 안: 뒤·옆 그물
    if (b.x < 0) wallX(b, -goalD + b.r, 1)
    else wallX(b, w + goalD - b.r, -1)
    wallY(b, MOUTH_TOP + b.r, 1)
    wallY(b, MOUTH_BOTTOM - b.r, -1)
  } else if (b.x < c && b.y < c) keepInCorner(b, c, c)
  else if (b.x > w - c && b.y < c) keepInCorner(b, w - c, c)
  else if (b.x < c && b.y > h - c) keepInCorner(b, c, h - c)
  else if (b.x > w - c && b.y > h - c) keepInCorner(b, w - c, h - c)
  else {
    wallY(b, b.r, 1)
    wallY(b, h - b.r, -1)
    if (!inMouth) {
      wallX(b, b.r, 1)
      wallX(b, w - b.r, -1)
    }
  }
  for (const [px, py] of POSTS) pushFromPoint(b, px, py, b.r + FIELD.postR)
}

function capAndFriction(b: Body): void {
  let s = speed(b)
  if (s > VMAX) {
    b.vx = (b.vx * VMAX) / s
    b.vy = (b.vy * VMAX) / s
    s = VMAX
  }
  if (s === 0) return
  const s2 = Math.max(0, s - b.f * DT) * (1 - b.d * DT)
  b.vx = (b.vx * s2) / s
  b.vy = (b.vy * s2) / s
}

function snapshot(bodies: Body[]): Frame {
  const discs: Vec[] = []
  for (let i = 0; i < 10; i++) discs.push([bodies[i].x, bodies[i].y])
  return { discs, ball: [bodies[10].x, bodies[10].y] }
}

/**
 * 슛 하나를 모든 물체가 멈출 때까지(또는 득점, 또는 MAX_STEPS) 돌린다.
 * conceded: 공이 들어간 골문의 주인 좌석(왼쪽 골문 = 0). end는 소수 둘째 자리로 반올림한 자리.
 * onFrame은 걸음마다 반올림 전 자리로 불린다.
 */
export function simulate(
  start: World,
  shot: Shot,
  onFrame?: (f: Frame, step: number) => void,
): { end: World; conceded: 0 | 1 | null; steps: number } {
  const bodies: Body[] = start.discs.map(([x, y]) => ({ x, y, vx: 0, vy: 0, r: DISC_R, m: DISC_M, f: DISC_FRICTION, d: DISC_DAMP }))
  bodies.push({ x: start.ball[0], y: start.ball[1], vx: 0, vy: 0, r: BALL_R, m: BALL_M, f: BALL_FRICTION, d: BALL_DAMP })
  const shooter = bodies[shot.index]
  shooter.vx = -shot.dx * K
  shooter.vy = -shot.dy * K
  // 범위 검사는 규칙이 한다. 여기서는 VMAX만 지킨다
  const s0 = speed(shooter)
  if (s0 > VMAX) {
    shooter.vx = (shooter.vx * VMAX) / s0
    shooter.vy = (shooter.vy * VMAX) / s0
  }

  let conceded: 0 | 1 | null = null
  let steps = 0
  while (steps < MAX_STEPS) {
    steps++
    for (const b of bodies) {
      b.x += b.vx * DT
      b.y += b.vy * DT
    }
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) collide(bodies[i], bodies[j])
    }
    for (const b of bodies) walls(b)
    let moving = false
    for (const b of bodies) {
      capAndFriction(b)
      if (speed(b) >= REST) moving = true
    }
    const ball = bodies[10]
    if (ball.x < 0) conceded = 0
    else if (ball.x > FIELD.w) conceded = 1
    onFrame?.(snapshot(bodies), steps)
    if (conceded !== null || !moving) break
  }

  const f = snapshot(bodies)
  return {
    end: { discs: f.discs.map(([x, y]) => [round2(x), round2(y)]), ball: [round2(f.ball[0]), round2(f.ball[1])] },
    conceded,
    steps,
  }
}
