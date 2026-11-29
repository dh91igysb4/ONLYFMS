// 도로 위 장애물(2026-11-30 사용자 요청: "좀 다양하고 창의적으로, 맵 테마랑 비슷하게"). 순수 함수, 외부 의존 없음.
// 맵 분위기마다 장애물 모양(look)과 놓는 무늬(pattern)가 다르다. 물리는 모두 상자(CourseBox kind 'barrier'), 그림은 look으로 장면이 그린다.
// 4차선 가운데 적어도 두 차로는 늘 비운다: 무늬 하나는 한쪽 절반(두 차로) 안에 있거나, 앞뒤로 흩어져 한 단면에 한 개만 막는다.
import type { CourseBox, CourseTheme, Vec3 } from './types.ts'

export type ObstacleLook =
  | 'pylon' | 'neonwall' | 'holo' // 네온 고가: 빛나는 기둥, 빛 막대 벽, 떠 있는 홀로그램 상자
  | 'cone' | 'taxi' | 'barricade' // 네온 시가지: 고깔, 서 있는 택시, 공사 가림막
  | 'crate' | 'barrel' | 'rock' // 해안: 나무 상자, 기름통, 굴러 떨어진 바위
  | 'boulder' | 'cactus' // 사막 협곡: 큰 바위, 선인장 (+ 기름통)

/** 상자 반 크기(옆·높이·앞뒤, m) */
export const LOOK_HALF: Record<ObstacleLook, { x: number; y: number; z: number }> = {
  pylon: { x: 0.4, y: 1.3, z: 0.4 },
  neonwall: { x: 1.4, y: 0.45, z: 0.25 },
  holo: { x: 0.9, y: 0.9, z: 0.9 },
  cone: { x: 0.35, y: 0.4, z: 0.35 },
  taxi: { x: 1.0, y: 0.75, z: 2.2 },
  barricade: { x: 1.4, y: 0.55, z: 0.3 },
  crate: { x: 0.8, y: 0.8, z: 0.8 },
  barrel: { x: 0.45, y: 0.6, z: 0.45 },
  rock: { x: 1.1, y: 0.7, z: 1.0 },
  boulder: { x: 1.7, y: 1.3, z: 1.6 },
  cactus: { x: 0.4, y: 1.7, z: 0.4 },
}

/** 맵 분위기마다 쓰는 모양 */
export const THEME_LOOKS: Record<CourseTheme, ObstacleLook[]> = {
  'neon-sky': ['pylon', 'neonwall', 'holo'],
  'neon-street': ['cone', 'taxi', 'barricade'],
  coast: ['crate', 'barrel', 'rock'],
  canyon: ['boulder', 'cactus', 'barrel'],
  alpine: [],
  plain: [],
}

/**
 * 무늬 안 한 조각: along(무늬 시작에서 앞으로 m), lane(차로 단위 옆자리, +가 왼쪽. 차로 가운데 ±0.5·±1.5),
 * stack(쌓은 높이 단, 0 = 바닥), yaw(도로 방향에서 더 돈 각)
 */
type Piece = { look: ObstacleLook; along: number; lane: number; stack?: number; yaw?: number }
type Pattern = (side: 1 | -1, rnd: () => number) => Piece[]

/** side: 무늬를 둘 쪽(+1 왼쪽 절반, -1 오른쪽 절반) */
const PATTERNS: Record<CourseTheme, Pattern[]> = {
  'neon-sky': [
    // 빛 기둥 관문: 가운데 두 차로 경계마다 기둥 하나(양쪽 바깥 차로와 가운데로 지나간다)
    () => [{ look: 'pylon', along: 0, lane: 1 }, { look: 'pylon', along: 0, lane: -1 }],
    // 지그재그 기둥: 가운데 차로를 번갈아 막는다
    (side) => [0, 1, 2, 3].map((k) => ({ look: 'pylon' as const, along: k * 14, lane: (k % 2 === 0 ? 0.5 : -0.5) * side })),
    // 빛 막대 벽: 한쪽 절반의 바깥 차로를 막고 끝에 기둥
    (side) => [{ look: 'neonwall', along: 0, lane: 1.5 * side }, { look: 'pylon', along: 0, lane: 0.85 * side }],
    // 홀로그램 상자: 한쪽 두 차로에 앞뒤로 엇갈려 떠 있다(바닥에 닿아 있어 밑으로는 못 지나간다)
    (side, rnd) => [{ look: 'holo', along: 0, lane: 1.5 * side, yaw: rnd() }, { look: 'holo', along: 11, lane: 0.5 * side, yaw: rnd() }],
  ],
  'neon-street': [
    // 차로 줄이기: 바깥 차로를 고깔로 비스듬히 막는다
    (side) => [0, 1, 2, 3, 4].map((k) => ({ look: 'cone' as const, along: k * 5, lane: (1.9 - k * 0.22) * side })).concat(
      [5, 6, 7].map((k) => ({ look: 'cone' as const, along: k * 5, lane: 1.0 * side }))),
    // 비상등 켠 택시와 뒤에 고깔 하나
    (side, rnd) => [{ look: 'taxi', along: 8, lane: 1.5 * side, yaw: (rnd() - 0.5) * 0.3 }, { look: 'cone', along: 0, lane: 1.5 * side }],
    // 공사 가림막 두 개(한쪽 두 차로를 앞뒤로 엇갈려)
    (side) => [{ look: 'barricade', along: 0, lane: 1.5 * side }, { look: 'barricade', along: 18, lane: 0.5 * side }, { look: 'cone', along: 9, lane: 1.0 * side }],
  ],
  coast: [
    // 떨어진 화물: 나무 상자 둘과 위에 하나
    (side, rnd) => [
      { look: 'crate', along: 0, lane: 1.5 * side, yaw: rnd() * 0.5 },
      { look: 'crate', along: 2.2, lane: 1.3 * side, yaw: rnd() * 0.5 },
      { look: 'crate', along: 1, lane: 1.4 * side, stack: 1, yaw: rnd() * 0.8 },
    ],
    // 기름통 무리(삼각형)
    (side) => [{ look: 'barrel', along: 0, lane: 0.5 * side }, { look: 'barrel', along: 1.2, lane: 0.75 * side }, { look: 'barrel', along: 1.2, lane: 0.25 * side }],
    // 낙석: 바위 둘이 앞뒤로
    (side, rnd) => [{ look: 'rock', along: 0, lane: 1.5 * side, yaw: rnd() * 3 }, { look: 'rock', along: 16, lane: 0.6 * side, yaw: rnd() * 3 }],
  ],
  canyon: [
    // 큰 바위 하나
    (side, rnd) => [{ look: 'boulder', along: 0, lane: (rnd() < 0.5 ? 0.5 : 1.5) * side, yaw: rnd() * 3 }],
    // 선인장 셋이 흩어져
    (side, rnd) => [0, 1, 2].map((k) => ({ look: 'cactus' as const, along: k * 9, lane: (k === 1 ? -0.5 : 0.5 + k * 0.5) * side, yaw: rnd() * 3 })),
    // 버려진 기름통 줄
    (side) => [0, 1, 2].map((k) => ({ look: 'barrel' as const, along: k * 1.1, lane: 1.6 * side - k * 0.2 * side })),
  ],
  alpine: [],
  plain: [],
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

/**
 * 약 every m마다 그 맵 무늬 하나(같은 무늬가 연달아 나오지 않게 돌아가며). 출발 150m·도착 100m 안, 점프대·지름길 근처(skipNear m),
 * 굽이 앞뒤 약 30m 안(굽이를 돌자마자 막히면 피할 틈이 없다)에는 두지 않는다
 */
export function obstacleBoxes(
  theme: CourseTheme,
  centerline: Vec3[],
  width: number[],
  o: { every: number; seed: number; avoid?: CourseBox[]; skipNear?: number; finish?: number },
): CourseBox[] {
  const patterns = PATTERNS[theme]
  if (patterns.length === 0) return []
  const rnd = mulberry32(o.seed)
  const out: CourseBox[] = []
  const n = centerline.length
  const s: number[] = [0]
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(centerline[i].x - centerline[i - 1].x, centerline[i].z - centerline[i - 1].z))
  const end = s[Math.min(n - 1, o.finish ?? n - 1)]
  const near = o.skipNear ?? 50
  const heading = (a: number, b: number) => Math.atan2(centerline[b].x - centerline[a].x, centerline[b].z - centerline[a].z)
  const straight = (i: number) => {
    if (i < 8 || i > n - 9) return false
    let t = Math.abs(heading(i, i + 8) - heading(i - 8, i))
    if (t > Math.PI) t = 2 * Math.PI - t
    return t <= 0.12
  }
  const indexAt = (dist: number, from: number) => {
    let j = from
    while (j < n - 1 && s[j] < dist) j++
    return j
  }
  let next = 150 + o.every * (0.5 + rnd() * 0.5)
  let turn = Math.floor(rnd() * patterns.length)
  for (let i = 8; i < n - 9; i++) {
    if (s[i] < next) continue
    if (end - s[i] < 140) break
    const p = centerline[i]
    if ((o.avoid ?? []).some((b) => Math.hypot(b.center.x - p.x, b.center.z - p.z) < near)) continue
    const pieces = patterns[turn % patterns.length](rnd() < 0.5 ? 1 : -1, rnd)
    const span = Math.max(...pieces.map((q) => q.along))
    const last = indexAt(s[i] + span, i)
    // 무늬 전체가 곧은 길 위에 있어야 한다
    if (!straight(i) || !straight(last) || end - s[last] < 100) continue
    turn++
    next = s[i] + span + o.every * (0.7 + rnd() * 0.6)
    for (const q of pieces) {
      const j = indexAt(s[i] + q.along, i)
      const c = centerline[j]
      const a = centerline[Math.max(0, j - 1)]
      const b = centerline[Math.min(n - 1, j + 1)]
      const yaw = Math.atan2(b.x - a.x, b.z - a.z)
      const lane = width[j] / 4
      const half = LOOK_HALF[q.look]
      // 옆(+왼쪽) = (cos yaw, -sin yaw)
      const off = q.lane * lane
      out.push({
        kind: 'barrier',
        look: q.look,
        center: { x: c.x + Math.cos(yaw) * off, y: c.y + half.y + (q.stack ?? 0) * half.y * 2, z: c.z - Math.sin(yaw) * off },
        half: { ...half },
        rot: { pitch: 0, yaw: yaw + (q.yaw ?? 0), roll: 0 },
      })
    }
  }
  return out
}
