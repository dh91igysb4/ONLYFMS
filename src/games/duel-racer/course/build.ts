// 코스 만들기 공용 도구 (레이싱 설계 §5.4). 손으로 찍은 제어점을 Catmull-Rom으로 펴서 목표 길이에 맞추고,
// 점프대·체크포인트·출발점·도로 옆 상자(건물·바위)를 붙인다. 순수 함수, 외부 의존 없음.
import type { Course, CourseBox, CourseTheme, Vec3 } from './types.ts'

/** 제어점: [x, z, 높이 y, 도로 폭] */
export type Ctrl = [x: number, z: number, y: number, w: number]

const STEP = 4

/** 4차선 배율(2026-11-29): 모든 운영 코스는 도로 폭과 길이를 이만큼 키운다(코스 모양은 그대로 확대) */
export const MAP_SCALE = 2
/** 제어점 폭에 배율을 곱한다 */
export const widen = (ctrl: Ctrl[]): Ctrl[] => ctrl.map(([x, z, y, w]) => [x, z, y, w * MAP_SCALE])
const CHECKPOINT_EVERY = 300

function cr(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}

export type Sample = { p: Vec3; w: number; ctrl: number }

function sample(ctrl: Ctrl[], scale: number): Sample[] {
  const P = ctrl.map(([x, z, y, w]) => ({ x: x * scale, z: z * scale, y, w }))
  const at = (i: number) => P[Math.max(0, Math.min(P.length - 1, i))]
  const out: Sample[] = []
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const len = Math.hypot(c.x - b.x, c.z - b.z, c.y - b.y)
    const k = Math.max(1, Math.ceil(len / STEP))
    for (let j = 0; j < k; j++) {
      const t = j / k
      out.push({
        p: { x: cr(a.x, b.x, c.x, d.x, t), y: cr(a.y, b.y, c.y, d.y, t), z: cr(a.z, b.z, c.z, d.z, t) },
        w: b.w + (c.w - b.w) * t,
        ctrl: i + t,
      })
    }
  }
  const last = P[P.length - 1]
  out.push({ p: { x: last.x, y: last.y, z: last.z }, w: last.w, ctrl: P.length - 1 })
  return out
}

function lengthOf(s: Sample[]): number {
  let l = 0
  for (let i = 1; i < s.length; i++) l += Math.hypot(s[i].p.x - s[i - 1].p.x, s[i].p.y - s[i - 1].p.y, s[i].p.z - s[i - 1].p.z)
  return l
}

/** 제어점을 펴서 목표 길이에 맞춘 표본(수평 배율 한 번 보정 + 한 번 더 미세 보정) */
export function sampleToLength(ctrl: Ctrl[], targetLength: number): Sample[] {
  let scale = 1
  let s = sample(ctrl, scale)
  for (let k = 0; k < 2; k++) {
    scale *= targetLength / lengthOf(s)
    s = sample(ctrl, scale)
  }
  return s
}

export const idxOfCtrl = (s: Sample[], ci: number) => s.findIndex((q) => q.ctrl >= ci)

/**
 * 표본을 길이 step 간격으로 다시 고른다(꺾임이 급한 곳에서 Catmull-Rom 매개변수 속도가 고르지 않아 점 간격이
 * 벌어지는 것을 편다). 폭·제어점 번호는 사이를 선형으로 잇는다
 */
export function resample(s: Sample[], step = STEP): Sample[] {
  const out: Sample[] = [s[0]]
  let carry = 0
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1]
    const b = s[i]
    const len = Math.hypot(b.p.x - a.p.x, b.p.y - a.p.y, b.p.z - a.p.z)
    let d = step - carry
    while (d <= len) {
      const t = d / len
      out.push({
        p: { x: a.p.x + (b.p.x - a.p.x) * t, y: a.p.y + (b.p.y - a.p.y) * t, z: a.p.z + (b.p.z - a.p.z) * t },
        w: a.w + (b.w - a.w) * t,
        ctrl: a.ctrl + (b.ctrl - a.ctrl) * t,
      })
      d += step
    }
    carry = len - (d - step)
  }
  const last = s[s.length - 1]
  if (carry > step * 0.5) out.push(last)
  else out[out.length - 1] = last
  return out
}

export function yawAt(centerline: Vec3[], i: number): number {
  const a = centerline[Math.max(0, i - 1)]
  const b = centerline[Math.min(centerline.length - 1, i + 1)]
  return Math.atan2(b.x - a.x, b.z - a.z)
}

/** 도로 폭 전체 점프대: 앞이 올라간다(pitch 음수). 뒤끝 윗면이 노면 높이 */
export function rampBox(centerline: Vec3[], width: number[], i: number, pitch = -0.21, half = { y: 0.4, z: 5 }): CourseBox {
  const yaw = yawAt(centerline, i)
  const p = centerline[i]
  const lift = -(half.y * Math.cos(pitch) - half.z * Math.abs(Math.sin(pitch)))
  return { kind: 'ramp', center: { x: p.x, y: p.y + lift, z: p.z }, half: { x: width[i] / 2, y: half.y, z: half.z }, rot: { pitch, yaw, roll: 0 } }
}

/** 체크포인트 300m마다, 도착은 끝에서 5점 앞 */
export function checkpointsOf(centerline: Vec3[]): { checkpoints: number[]; finish: number } {
  const finish = centerline.length - 6
  const checkpoints = [0]
  let acc = 0
  for (let i = 1; i < finish; i++) {
    const p = centerline[i]
    const q = centerline[i - 1]
    acc += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
    if (acc >= CHECKPOINT_EVERY) {
      checkpoints.push(i)
      acc = 0
    }
  }
  return { checkpoints, finish }
}

export function startOf(centerline: Vec3[]): Course['start'] {
  const st = centerline[2]
  return { pos: { x: st.x, y: st.y + 0.8, z: st.z }, yaw: yawAt(centerline, 2) }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type EdgeOpts = {
  kind: 'building' | 'rock'
  /** 도로 가장자리에서 상자 안쪽 면까지(m) */
  gap: number
  /** 상자 두께(도로에서 멀어지는 방향, m) */
  depth: [number, number]
  /** 상자 높이(m) */
  height: [number, number]
  /** 상자 하나가 덮는 중심선 점 수(점 사이 약 4m) */
  every: number
  seed: number
  /** 이 중심선 구간 [from, to]에는 두지 않는다 */
  skip?: [number, number][]
}

/**
 * 도로 양옆에 빈틈 없이 늘어선 상자(시가지 건물·협곡 바위). 이웃 상자와 앞뒤로 겹치게 길게 잡아 바깥 굽이에서도
 * 틈이 벌어지지 않게 하고, 안쪽 굽이에서 상자 끝이 도로로 파고들지 않게 gap을 둔다(현의 처짐 L²/8R).
 * 물리 콜라이더이자 그림이다(벽 대신 이 상자가 코스 벽).
 */
export function edgeBoxes(centerline: Vec3[], width: number[], o: EdgeOpts): CourseBox[] {
  const rnd = mulberry32(o.seed)
  const out: CourseBox[] = []
  const n = centerline.length
  const skipped = (i: number) => (o.skip ?? []).some(([a, b]) => i >= a && i <= b)
  for (let i = 0; i < n - 1; i += o.every) {
    const j = Math.min(n - 1, i + o.every)
    const mid = Math.floor((i + j) / 2)
    if (skipped(mid)) continue
    const a = centerline[i]
    const b = centerline[j]
    const len = Math.hypot(b.x - a.x, b.z - a.z)
    if (len < 1) continue
    const tx = (b.x - a.x) / len
    const tz = (b.z - a.z) / len
    // 왼쪽(+옆) = up × t = (tz, 0, -tx)
    const sx = tz
    const sz = -tx
    const cx = (a.x + b.x) / 2
    const cz = (a.z + b.z) / 2
    const cy = Math.min(a.y, b.y)
    const yaw = Math.atan2(tx, tz)
    // 굽는 방향: 앞뒤 접선의 외적. 왼쪽(+옆)으로 굽으면 +옆이 안쪽
    const pa = centerline[Math.max(0, i - o.every)]
    const pb = centerline[Math.min(n - 1, j + o.every)]
    const l1 = Math.hypot(a.x - pa.x, a.z - pa.z) || 1
    const l2 = Math.hypot(pb.x - b.x, pb.z - b.z) || 1
    const turn = ((a.x - pa.x) * (pb.z - b.z) - (a.z - pa.z) * (pb.x - b.x)) / (l1 * l2)
    // 완만한 굽이(0.15rad 미만)는 안쪽도 겹치게 둔다(줄이면 건물 사이에 틈이 벌어진다)
    const inner = Math.abs(turn) < 0.15 ? 0 : turn < 0 ? 1 : -1
    for (const side of [1, -1]) {
      const depth = o.depth[0] + rnd() * (o.depth[1] - o.depth[0])
      const h = o.height[0] + rnd() * (o.height[1] - o.height[0])
      const w = Math.max(width[i], width[j]) / 2
      const d = w + o.gap + depth / 2
      out.push({
        kind: o.kind,
        center: { x: cx + sx * side * d, y: cy - 1 + h / 2, z: cz + sz * side * d },
        // 바깥쪽은 이웃과 겹치게 늘리고(틈 막기), 안쪽은 줄인다(끝이 도로로 파고들지 않게)
        half: { x: depth / 2, y: h / 2, z: side === inner ? Math.max(1, len / 2 - 1) : len / 2 + 1.5 },
        rot: { pitch: 0, yaw, roll: 0 },
      })
    }
  }
  return out
}

/** 코스 전체 밑에 깔리는 땅(평지 코스: 도로 밖으로 나가도 떨어지지 않게). 윗면이 도로보다 조금 낮다 */
export function groundBox(centerline: Vec3[], margin = 200): CourseBox {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity
  for (const p of centerline) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); y0 = Math.min(y0, p.y)
  }
  return {
    kind: 'ground',
    center: { x: (x0 + x1) / 2, y: y0 - 0.1 - 1, z: (z0 + z1) / 2 },
    half: { x: (x1 - x0) / 2 + margin, y: 1, z: (z1 - z0) / 2 + margin },
    rot: { pitch: 0, yaw: 0, roll: 0 },
  }
}

/** 제어점·점프대만 있는 간단한 코스 */
export function simpleCourse(o: {
  id: string
  theme: CourseTheme
  ctrl: Ctrl[]
  targetLength: number
  rampAt?: number[]
  rampPitch?: number
  walls?: boolean
  edges?: EdgeOpts
  ground?: boolean
}): Course {
  const s = resample(sampleToLength(o.ctrl, o.targetLength))
  const centerline = s.map((q) => q.p)
  const width = s.map((q) => q.w)
  const boxes: CourseBox[] = []
  for (const ci of o.rampAt ?? []) boxes.push(rampBox(centerline, width, idxOfCtrl(s, ci), o.rampPitch))
  const { checkpoints, finish } = checkpointsOf(centerline)
  const start = startOf(centerline)
  // 출발 칸과 점프대 근처에는 옆 상자를 두지 않아도 되지만, 시가지·협곡은 끝까지 막는다
  if (o.edges) boxes.push(...edgeBoxes(centerline, width, o.edges))
  if (o.ground) boxes.push(groundBox(centerline))
  return {
    id: o.id,
    theme: o.theme,
    centerline,
    width,
    bank: s.map(() => 0),
    boxes,
    checkpoints,
    finish,
    start,
    walls: o.walls ?? true,
  }
}
