// Two player football 화면 좌표·조작·재생 도우미 (설계 §7). 화면 전용이지만 DOM에 기대지 않는 순수 함수.
import type { Last } from './logic.ts'
import { BALL_R, DISC_R, FIELD, PULL_MAX, simulate, type Frame, type Vec, type World } from './physics.ts'

/** rotate: 세로 화면이라 경기장을 90° 돌린다. flip: 180° 돌려 내 골문이 아래(가로면 왼쪽)에 오게 한다 */
export type Orient = { rotate: boolean; flip: boolean }

/** 경기장 바깥 여백(u): 골문 깊이 + 10 */
const PAD_X = FIELD.goalD + 10
const PAD_Y = 10
const BW = FIELD.w + 2 * PAD_X
const BH = FIELD.h + 2 * PAD_Y
const TAP_R = 1.6 * DISC_R
const MIN_PULL = 10
/** 손가락을 움직인 거리의 몇 배를 당긴 거리로 칠지. 가장자리 원판도 화면 안에서 최대 힘까지 당길 수 있게 2.5배 */
export const PULL_GAIN = 2.5

export function orientFor(widthPx: number, heightPx: number, mySeat: 0 | 1 | null, local: boolean): Orient {
  return { rotate: heightPx > widthPx, flip: !local && mySeat === 1 }
}

/** 그릴 판의 논리 크기(u) [가로, 세로] */
export function boardSize(o: Orient): [number, number] {
  return o.rotate ? [BH, BW] : [BW, BH]
}

/** 주어진 화면 크기(px)에 판이 들어가는 배율 */
export function scaleFor(widthPx: number, heightPx: number, o: Orient): number {
  const [w, h] = boardSize(o)
  return Math.min(widthPx / w, heightPx / h)
}

export function fieldToScreen([x, y]: Vec, o: Orient, scale: number): Vec {
  let u = x + PAD_X
  let v = y + PAD_Y
  if (o.flip) {
    u = BW - u
    v = BH - v
  }
  // 세로: 왼쪽 골문이 아래로 가게 90° 돌린다
  const [sx, sy] = o.rotate ? [v, BW - u] : [u, v]
  return [sx * scale, sy * scale]
}

export function screenToField([px, py]: Vec, o: Orient, scale: number): Vec {
  const sx = px / scale
  const sy = py / scale
  let [u, v] = o.rotate ? [BW - sy, sx] : [sx, sy]
  if (o.flip) {
    u = BW - u
    v = BH - v
  }
  return [u - PAD_X, v - PAD_Y]
}

/** 좌석의 원판 중 p에서 1.6·반지름 안의 가장 가까운 것(0~4) */
export function pickDisc(p: Vec, discs: Vec[], seat: 0 | 1): number | null {
  let best: number | null = null
  let bestD = TAP_R * TAP_R
  for (let piece = 0; piece < 5; piece++) {
    const [x, y] = discs[seat * 5 + piece]
    const d = (x - p[0]) * (x - p[0]) + (y - p[1]) * (y - p[1])
    if (d <= bestD) {
      bestD = d
      best = piece
    }
  }
  return best
}

/** 원판에서 손가락까지의 당긴 벡터를 PULL_MAX로 자르고 정수로. 너무 짧으면 취소(null) */
/** 누른 자리 start에서 pointer까지 움직인 만큼(× gain) 당긴다. 원판 중심이 아니라 누른 자리 기준이라 원판 어디를 잡아도 같다 */
export function pullToShot(start: Vec, pointer: Vec, gain = 1, max = PULL_MAX): { dx: number; dy: number } | null {
  let vx = (pointer[0] - start[0]) * gain
  let vy = (pointer[1] - start[1]) * gain
  const len = Math.sqrt(vx * vx + vy * vy)
  if (len < MIN_PULL) return null
  if (len > max) {
    vx = (vx * max) / len
    vy = (vy * max) / len
  }
  let dx = Math.round(vx)
  let dy = Math.round(vy)
  while (dx * dx + dy * dy > max * max) {
    if (Math.abs(dx) >= Math.abs(dy)) dx -= Math.sign(dx)
    else dy -= Math.sign(dy)
  }
  return { dx, dy }
}

/** 직전 슛을 같은 물리로 다시 돌린 걸음별 자리(마지막이 결과 자리) */
export function replayFrames(last: Extract<Last, { kind: 'shot' }>): Frame[] {
  const frames: Frame[] = []
  simulate(last.from, { index: last.seat * 5 + last.piece, dx: last.dx, dy: last.dy }, (f) => frames.push(f))
  return frames
}

/**
 * 조준선(에임 능력치, 화면 전용): 원판 index를 dir(단위 벡터) 쪽으로 len만큼 보낸 직선에서 처음 닿는 것.
 * 다른 원판·공은 원끼리 닿는 거리, 벽은 경기장 직사각형(원판 반지름 안쪽)으로 본다. 닿는 게 없으면 len 끝.
 */
export function aimGuide(world: World, index: number, dir: Vec, len: number): { end: Vec; hit: 'disc' | 'ball' | 'wall' | null } {
  const [ox, oy] = world.discs[index]
  const [ux, uy] = dir
  let best = len
  let hit: 'disc' | 'ball' | 'wall' | null = null
  const ray = (cx: number, cy: number, r: number): number | null => {
    // |o + t·u − c| = r 의 가장 작은 양의 t
    const fx = ox - cx
    const fy = oy - cy
    const b = fx * ux + fy * uy
    const c = fx * fx + fy * fy - r * r
    const d = b * b - c
    if (d < 0) return null
    const t = -b - Math.sqrt(d)
    return t > 0 ? t : null
  }
  world.discs.forEach(([x, y], i) => {
    if (i === index) return
    const t = ray(x, y, 2 * DISC_R)
    if (t !== null && t < best) { best = t; hit = 'disc' }
  })
  const tb = ray(world.ball[0], world.ball[1], DISC_R + BALL_R)
  if (tb !== null && tb < best) { best = tb; hit = 'ball' }
  const walls: number[] = []
  if (ux > 0) walls.push((FIELD.w - DISC_R - ox) / ux)
  if (ux < 0) walls.push((DISC_R - ox) / ux)
  if (uy > 0) walls.push((FIELD.h - DISC_R - oy) / uy)
  if (uy < 0) walls.push((DISC_R - oy) / uy)
  for (const t of walls) if (t >= 0 && t < best) { best = t; hit = 'wall' }
  return { end: [ox + ux * best, oy + uy * best], hit }
}
