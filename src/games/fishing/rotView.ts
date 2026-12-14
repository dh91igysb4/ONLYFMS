// 섬·농장 8방향 회전 시점(화면 전용, 서버·세이브와 무관). 순수 함수만.
// 투영은 scripts/rotate-art/voxlib.py와 같다: 땅 좌표를 카메라 각도만큼 돌린 (x', y')에서
// 화면 x = x', 화면 y = y' × ROT_K − 높이 × √(1 − ROT_K²)(8방향 그림에 이미 들어 있다). 각도가 커지면 땅이 화면에서 시계 방향으로 돈다.
import type { Facing } from './map.ts'
import { ROT_FOOT } from './rotArt.ts'

/** 땅 세로 눌림(사용자 결정 2026-12-14, 그림 묶음과 같은 값) */
export const ROT_K = 0.62
/** 돌려 볼 수 있는 맵 */
export const ROT_MAPS: ReadonlySet<string> = new Set(['isle', 'farm', 'village', 'island', 'wreck', 'river', 'forest', 'lake', 'summit', 'tideflat', 'swamp', 'cave', 'mine', 'home', 'hall', 'hall2', 'campus'])
/**
 * 걷기 막음을 칸 대신 8방향 그림의 모델 발밑으로 하는 맵(shore.ts). 나머지 돌려 보는 맵(강·숲·호수·정상·갯벌·늪·동굴·폐광)은
 * 그림만 세우고 막음은 칸 그대로다: 나무 벽·폐광 바위 사이에 틈이 생기면 맵 끝·막힌 길을 빠져나간다
 */
export const ROT_FOOT_MAPS: ReadonlySet<string> = new Set(['isle', 'farm', 'village', 'island', 'wreck'])
/** 컴퓨터 회전 키(e.code). Q·E는 도감·가방이라 Z·X를 쓴다 */
export const ROT_KEYS: Readonly<Record<string, -1 | 1>> = { KeyZ: -1, KeyX: 1 }

export type Vec2 = { x: number; y: number }
/** 투영: 각도(도), 땅 기준점(월드 px), 그 점이 놓일 화면 자리 */
export type Proj = { deg: number; cos: number; sin: number; px: number; py: number; cx: number; cy: number }

export function makeProj(deg: number, pivot: Vec2, center: Vec2): Proj {
  const a = (deg * Math.PI) / 180
  return { deg, cos: Math.cos(a), sin: Math.sin(a), px: pivot.x, py: pivot.y, cx: center.x, cy: center.y }
}

/** 돌려 보는 맵의 투영: 캐릭터 발(pos)을 화면 가운데에서 캐릭터 반 키(12)만큼 아래에 둔다.
 *  bounds(보여도 되는 땅 사각형들, 월드 px: 이 맵과 이웃 맵 neighbours.ts)를 주면 옛 시점의 cameraFor처럼 그 바깥 사각형 밖이
 *  화면에 들어오지 않게 기준점을 당긴다(땅이 화면보다 작은 쪽은 가운데). 대각선 시점은 맵이 마름모라 귀퉁이 밖이 조금 보인다. */
export function rotProj(pos: Vec2, deg: number, w: number, h: number, bounds?: readonly { x: number; y: number; w: number; h: number }[]): Proj {
  const cx = Math.round(w / 2)
  const cy = Math.round(h / 2 + 12)
  if (!bounds || bounds.length === 0) return snapProj(makeProj(deg, { x: Math.round(pos.x), y: Math.round(pos.y) }, { x: cx, y: cy }))
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  const rx = (x: number, y: number) => c * x - s * y
  const ry = (x: number, y: number) => s * x + c * y
  const corners = bounds.flatMap((b) => [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ])
  const xs = corners.map(([x, y]) => rx(x, y))
  const ys = corners.map(([x, y]) => ry(x, y))
  const fit = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(Math.max(v, lo), hi))
  const X = fit(rx(pos.x, pos.y), Math.min(...xs) + cx, Math.max(...xs) + cx - w)
  const Y = fit(ry(pos.x, pos.y), Math.min(...ys) + cy / ROT_K, Math.max(...ys) - (h - cy) / ROT_K)
  return snapProj(makeProj(deg, { x: Math.round(c * X + s * Y), y: Math.round(-s * X + c * Y) }, { x: cx, y: cy }))
}

/** 땅 변환의 옮김(e, f)이 정수가 되게 화면 자리를 반 픽셀 안에서 민다. 땅에 선 그림은 정수 픽셀로 반올림해 그리므로,
 *  옮김에 소수가 남으면 대각선 시점에서 카메라가 움직일 때 땅과 그림이 서로 다르게 반올림되어 흔들린다 */
export function snapProj(p: Proj): Proj {
  const [, , , , e, f] = groundMatrix(p)
  return { ...p, cx: p.cx + Math.round(e) - e, cy: p.cy + Math.round(f) - f }
}

/** 땅 점(월드 px)의 돌린 좌표 (x', y'), 눌리기 전 */
export function turned(p: Proj, x: number, y: number): Vec2 {
  const dx = x - p.px
  const dy = y - p.py
  return { x: p.cos * dx - p.sin * dy, y: p.sin * dx + p.cos * dy }
}

/** 땅 점 → 화면 점(높이 0) */
export function project(p: Proj, x: number, y: number): Vec2 {
  const t = turned(p, x, y)
  return { x: p.cx + t.x, y: p.cy + t.y * ROT_K }
}

/** 화면 점 → 땅 점(높이 0) */
export function unproject(p: Proj, sx: number, sy: number): Vec2 {
  const a = sx - p.cx
  const b = (sy - p.cy) / ROT_K
  return { x: p.px + p.cos * a + p.sin * b, y: p.py - p.sin * a + p.cos * b }
}

/** 캔버스 변환(a, b, c, d, e, f): 월드 땅 좌표를 화면으로 */
export function groundMatrix(p: Proj): [number, number, number, number, number, number] {
  const { cos: c, sin: s } = p
  return [c, s * ROT_K, -s, c * ROT_K, p.cx - (c * p.px - s * p.py), p.cy - ROT_K * (s * p.px + c * p.py)]
}

/** 화면 기준 입력(위 = 화면 위) → 땅 방향. 길이는 그대로 */
export function rotateInput(v: Vec2, deg: number): Vec2 {
  if (v.x === 0 && v.y === 0) return v
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: c * v.x + s * v.y, y: -s * v.x + c * v.y }
}

const FACING_VEC: Readonly<Record<Facing, Vec2>> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }

/** 땅에서 바라보는 쪽 → 화면에서 보이는 쪽(가장 가까운 네 방향, 대각선이면 위·아래) */
export function screenFacing(f: Facing, deg: number): Facing {
  const v = FACING_VEC[f]
  const a = (deg * Math.PI) / 180
  const x = Math.cos(a) * v.x - Math.sin(a) * v.y
  const y = Math.sin(a) * v.x + Math.cos(a) * v.y
  if (Math.abs(y) >= Math.abs(x) - 1e-6) return y > 0 ? 'down' : 'up'
  return x > 0 ? 'right' : 'left'
}

const FACING_STEP: Readonly<Record<Facing, number>> = { right: 0, down: 2, left: 4, up: 6 }

/**
 * 사람이 화면에서 보이는 쪽 0..7(0 = 오른쪽, 2 = 아래, 4 = 왼쪽, 6 = 위, 시계 방향 45°씩).
 * heading(땅 기준 8방향, 걸은 쪽)이 바라보는 쪽과 45° 안이면 그것을, 아니면(그 뒤 자동으로 돌아섰으면) 바라보는 쪽을 쓴다
 */
export function screenDir8(f: Facing, heading: number | undefined, deg: number): number {
  const fs = FACING_STEP[f]
  const d = heading === undefined ? 4 : (((heading - fs) % 8) + 8) % 8
  const world = d <= 1 || d >= 7 ? heading! : fs
  return (((world + viewOf(deg)) % 8) + 8) % 8
}

/** 각도에 가장 가까운 그림 방향 0..7 */
export function viewOf(deg: number): number {
  return ((Math.round(deg / 45) % 8) + 8) % 8
}

export type GroundRect = { x: number; y: number; w: number; h: number }

/**
 * 땅에서 (dx, dy) 쪽을 보는 것(가축처럼 +x를 보는 모델)을 카메라 방향 view에서 볼 때 쓸 그림 번호.
 * 모델을 φ만큼 돌려 세운 것을 각도 θ로 보면 돌리지 않은 모델을 θ + φ로 본 것과 같다. 방향이 없으면 flip이면 −x, 아니면 +x
 */
export function headingView(view: number, dx: number, dy: number, flip = false): number {
  const step = dx === 0 && dy === 0 ? (flip ? 4 : 0) : Math.round(Math.atan2(dy, dx) / (Math.PI / 4))
  return (((view + step) % 8) + 8) % 8
}

/**
 * 8방향 그림 name을 자리 사각형 r 가운데에 세웠을 때 모델 발밑(월드 px). 그림이 없으면 null.
 * turned: 90° 돌려 놓은 꾸미기('-r', 그림은 두 방향 옮긴 것 = 땅에서 (x, y) → (−y, x))
 */
export function rotFootRect(name: string, r: GroundRect, turned = false): GroundRect | null {
  const f = ROT_FOOT[name]
  if (!f) return null
  const [a0, b0, a1, b1] = turned ? [-f[3], f[0], -f[1], f[2]] : f
  return { x: r.x + r.w / 2 + a0, y: r.y + r.h / 2 + b0, w: a1 - a0, h: b1 - b0 }
}

/**
 * 서 있는 사람(땅 점 a)이 자리 사각형 r(월드 px)의 그림보다 앞에 그려지는가.
 * 화면 세로줄 x'(a)에서 사각형이 차지하는 y' 구간의 가운데보다 사람이 앞(카메라 쪽)이면 앞이다.
 * 사람이 사각형 안이면(우리 안 가축) 늘 앞이다. 세로줄이 사각형 밖이면 가장 가까운 모서리 줄로 본다.
 */
export function inFront(p: Proj, a: Vec2, r: GroundRect): boolean {
  if (a.x >= r.x && a.x <= r.x + r.w && a.y >= r.y && a.y <= r.y + r.h) return true
  const pt = turned(p, a.x, a.y)
  const cs = [turned(p, r.x, r.y), turned(p, r.x + r.w, r.y), turned(p, r.x + r.w, r.y + r.h), turned(p, r.x, r.y + r.h)]
  let lo = Infinity
  let hi = -Infinity
  for (const c of cs) {
    lo = Math.min(lo, c.x)
    hi = Math.max(hi, c.x)
  }
  const x = Math.min(hi, Math.max(lo, pt.x))
  let y0 = Infinity
  let y1 = -Infinity
  for (let i = 0; i < 4; i++) {
    const u = cs[i]
    const v = cs[(i + 1) % 4]
    const dx = v.x - u.x
    if (Math.abs(dx) < 1e-9) {
      if (Math.abs(u.x - x) < 1e-6) {
        y0 = Math.min(y0, u.y, v.y)
        y1 = Math.max(y1, u.y, v.y)
      }
      continue
    }
    const t = (x - u.x) / dx
    if (t < -1e-9 || t > 1 + 1e-9) continue
    const y = u.y + t * (v.y - u.y)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  return pt.y > (y0 + y1) / 2
}
