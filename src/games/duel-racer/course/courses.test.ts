// 모든 운영 코스가 지켜야 할 형식(neon-1 전용 시험은 course.test.ts)
import { expect, test } from 'vitest'
import { COURSE_IDS, COURSE_NAMES, ROAD_MIN_WIDTH, TOP_SPEED } from '../constants.ts'
import { arcLength, COURSE_REV, getCourse } from './index.ts'
import { buildRoad } from './road.ts'
import { THEME_LOOKS } from './obstacles.ts'

test('there are five courses with Korean names and distinct themes', () => {
  expect(COURSE_IDS).toEqual(['neon-1', 'neon-street', 'coast', 'canyon', 'touge'])
  for (const id of COURSE_IDS) expect(COURSE_NAMES[id]).toMatch(/[가-힣]/)
  expect(new Set(COURSE_IDS.map((id) => getCourse(id).theme)).size).toBe(5)
})

/** 점 i의 굽이 반지름(m): 앞뒤 2점 방향 변화로 */
function radiusAt(c: ReturnType<typeof getCourse>, i: number): number {
  const p = c.centerline
  const a = p[Math.max(0, i - 2)], b = p[i], d = p[Math.min(p.length - 1, i + 2)]
  const h1 = Math.atan2(b.x - a.x, b.z - a.z)
  const h2 = Math.atan2(d.x - b.x, d.z - b.z)
  let t = Math.abs(h2 - h1)
  if (t > Math.PI) t = 2 * Math.PI - t
  const len = Math.hypot(d.x - a.x, d.z - a.z) / 2
  return t < 1e-6 ? Infinity : len / t
}

test('touge is the hard map: corners most of the way, no long straight, 4 lanes, never crosses itself', () => {
  const c = getCourse('touge')
  const n = c.centerline.length
  const s = arcLength(c)
  let cornerLen = 0
  let straight = 0
  let longest = 0
  for (let i = 1; i < n; i++) {
    const r = radiusAt(c, i)
    const ds = s[i] - s[i - 1]
    if (r < 60) cornerLen += ds
    straight = r > 300 ? straight + ds : 0
    longest = Math.max(longest, straight)
  }
  expect(cornerLen / s[n - 1]).toBeGreaterThan(0.45)
  expect(longest).toBeLessThan(260)
  for (const w of c.width) expect(w).toBeLessThanOrEqual(22)
  // 급한 헤어핀(반지름 25m 아래)이 6개 넘게
  let pins = 0
  for (let i = 0; i < n; i += 1) {
    if (radiusAt(c, i) < 25) { pins++; i += 15 }
  }
  expect(pins).toBeGreaterThanOrEqual(12)
  for (let i = 0; i < n; i += 2) for (let j = i + 40; j < n; j += 2) {
    const a = c.centerline[i], b = c.centerline[j]
    expect(Math.hypot(a.x - b.x, a.z - b.z), `${i}~${j}`).toBeGreaterThan((c.width[i] + c.width[j]) / 2 + 12)
  }
})

/**
 * 4차선·2배 길이 변경(2026-11-29 사용자 지적: "폭을 넓히랬지 맵 전체를 키우랬냐")은 굽이를 펴지 않는다.
 * 원래 코스(59b711a)의 굽이 비율(반지름 120m 아래 길이 비율)과 가장 긴 직선을 기준으로 둔다
 */
const ORIGINAL: Record<string, { length: number; corner: number; straight: number }> = {
  'neon-1': { length: 3400, corner: 0.145, straight: 572 },
  'neon-street': { length: 2700, corner: 0.16, straight: 392 },
  coast: { length: 3000, corner: 0.139, straight: 204 },
  canyon: { length: 3000, corner: 0.021, straight: 528 },
  touge: { length: 2007, corner: 0.512, straight: 92 },
}

for (const id of COURSE_IDS) {
  const c = getCourse(id)

  test(`${id}: twice the original length without straightening the corners`, () => {
    const s = arcLength(c)
    const o = ORIGINAL[id]
    let corner = 0
    let straight = 0
    let longest = 0
    for (let i = 1; i < c.centerline.length; i++) {
      const r = radiusAt(c, i)
      const ds = s[i] - s[i - 1]
      if (r < 120) corner += ds
      straight = r > 300 ? straight + ds : 0
      longest = Math.max(longest, straight)
    }
    expect(s.at(-1)! / o.length).toBeGreaterThan(1.85)
    expect(s.at(-1)! / o.length).toBeLessThan(2.15)
    expect(corner / s.at(-1)!).toBeGreaterThanOrEqual(o.corner * 0.85)
    expect(longest).toBeLessThanOrEqual(o.straight * 1.15)
  })

  test(`${id}: the road never runs into itself (two parts of the course stay apart)`, () => {
    const s = arcLength(c)
    const p = c.centerline
    for (let i = 0; i < p.length; i += 3) for (let j = i + 1; j < p.length; j += 3) {
      if (s[j] - s[i] < 150) continue
      const gap = Math.hypot(p[i].x - p[j].x, p[i].z - p[j].z)
      // 높이가 많이 다르면(고가 위·아래) 겹쳐도 된다
      if (Math.abs(p[i].y - p[j].y) > 8) continue
      expect(gap, `${id} ${i}~${j}`).toBeGreaterThan((c.width[i] + c.width[j]) / 2 + 10)
    }
  })

  test(`${id}: 4 lanes (≥ 20 m) and has a course rev`, () => {
    for (const w of c.width) expect(w).toBeGreaterThanOrEqual(20)
    expect(COURSE_REV[id]).toBeGreaterThanOrEqual(1)
  })

  test(`${id}: id, widths, spacing`, () => {
    expect(c.id).toBe(id)
    expect(c.width.length).toBe(c.centerline.length)
    for (const w of c.width) expect(w).toBeGreaterThanOrEqual(ROAD_MIN_WIDTH)
    const s = arcLength(c)
    for (let i = 1; i < s.length; i++) {
      expect(s[i] - s[i - 1]).toBeGreaterThanOrEqual(2)
      expect(s[i] - s[i - 1]).toBeLessThanOrEqual(6)
    }
  })

  // 고난도 맵(touge)은 굽이가 기록을 정한다: 길이 대신 자동 운전 기록(drive.test.ts)으로 본다
  test.skipIf(id === 'touge')(`${id}: race length is 110–190 s at 85% of top speed (2x maps)`, () => {
    const t = arcLength(c).at(-1)! / (TOP_SPEED * 0.85)
    expect(t).toBeGreaterThanOrEqual(110)
    expect(t).toBeLessThanOrEqual(190)
  })

  test(`${id}: checkpoints every ≤400 m and before the finish`, () => {
    const s = arcLength(c)
    expect(c.checkpoints[0]).toBe(0)
    for (let i = 1; i < c.checkpoints.length; i++) expect(s[c.checkpoints[i]] - s[c.checkpoints[i - 1]]).toBeLessThanOrEqual(400)
    expect(s[c.finish] - s[c.checkpoints.at(-1)!]).toBeLessThanOrEqual(400)
  })

  test(`${id}: road is finite and faces up`, () => {
    const r = buildRoad(c)
    for (const v of r.positions) expect(Number.isFinite(v)).toBe(true)
    const p = (k: number) => [r.positions[k * 3], r.positions[k * 3 + 1], r.positions[k * 3 + 2]]
    for (let t = 0; t < r.indices.length; t += 6 * 25) {
      const [a, b, d] = [p(r.indices[t]), p(r.indices[t + 1]), p(r.indices[t + 2])]
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
      expect(u[2] * v[0] - u[0] * v[2]).toBeGreaterThan(0)
    }
  })

  test(`${id}: side buildings/rocks never cut into the road`, () => {
    for (const b of c.boxes) {
      if (b.kind !== 'building' && b.kind !== 'rock') continue
      const cy = Math.cos(b.rot.yaw)
      const sy = Math.sin(b.rot.yaw)
      for (let i = 0; i < c.centerline.length; i++) {
        const p = c.centerline[i]
        if (Math.abs(p.x - b.center.x) > 80 || Math.abs(p.z - b.center.z) > 80) continue
        // 상자 로컬(yaw만): x' = 옆, z' = 앞
        const dx = p.x - b.center.x
        const dz = p.z - b.center.z
        const lx = dx * cy - dz * sy
        const lz = dx * sy + dz * cy
        const ox = Math.max(0, Math.abs(lx) - b.half.x)
        const oz = Math.max(0, Math.abs(lz) - b.half.z)
        expect(Math.hypot(ox, oz), `${id} box near point ${i}`).toBeGreaterThanOrEqual(c.width[i] / 2 + 0.3)
      }
    }
  })
}

test('only touge has guardrails (2026-11-30); elsewhere off the road is grass or a drop, and only declared shortcuts skip', () => {
  for (const id of COURSE_IDS) expect(getCourse(id).walls, id).toBe(id === 'touge')
  // 땅 높이 맵은 도로 밖이 잔디(땅 상자)
  for (const id of ['neon-street', 'canyon', 'touge'] as const) expect(getCourse(id).boxes.some((b) => b.kind === 'ground'), id).toBe(true)
  // neon-1 지름길만 건너뛰기를 인정한다
  expect(getCourse('neon-1').skips?.length).toBe(1)
  for (const id of COURSE_IDS.filter((x) => x !== 'neon-1')) expect(getCourse(id).skips ?? [], id).toEqual([])
})

test('street and canyon have side boxes and a ground', () => {
  for (const id of ['neon-street', 'canyon'] as const) {
    const c = getCourse(id)
    expect(c.walls).toBe(false)
    expect(c.boxes.filter((b) => b.kind === 'building' || b.kind === 'rock').length).toBeGreaterThan(100)
    expect(c.boxes.some((b) => b.kind === 'ground')).toBe(true)
  }
  expect(getCourse('canyon').boxes.filter((b) => b.kind === 'ramp').length).toBeGreaterThanOrEqual(4)
})

// 산악 헤어핀은 굽이와 가드레일이 장애물이다(직선이 짧아 방호벽을 피할 틈이 없다)
for (const id of COURSE_IDS.filter((x) => x !== 'touge')) {
  test(`${id}: barriers on the road (2026-11-30) leave at least two lanes open, none near the start or finish`, () => {
    const c = getCourse(id)
    const s = arcLength(c)
    const bars = c.boxes.filter((b) => b.kind === 'barrier')
    expect(bars.length).toBeGreaterThanOrEqual(Math.floor(s.at(-1)! / 600))
    for (const b of bars) {
      // 가장 가까운 중심선 점
      let k = 0
      let best = Infinity
      c.centerline.forEach((p, i) => { const d = Math.hypot(p.x - b.center.x, p.z - b.center.z); if (d < best) { best = d; k = i } })
      expect(s[k]).toBeGreaterThan(150)
      expect(s[c.finish] - s[k]).toBeGreaterThan(100)
      // 막힌 폭(이 자리 장애물들의 옆 폭 합)이 도로 폭의 절반 아래
      const here = bars.filter((o) => Math.hypot(o.center.x - b.center.x, o.center.z - b.center.z) < 4)
      expect(here.reduce((a, o) => a + o.half.x * 2, 0)).toBeLessThanOrEqual(c.width[k] / 2)
      expect(best).toBeLessThan(c.width[k] / 2)
    }
  })

  test(`${id}: obstacles look like the map (2026-11-30) and come in at least three kinds`, () => {
    const c = getCourse(id)
    const looks = new Set(c.boxes.filter((b) => b.kind === 'barrier').map((b) => b.look))
    for (const l of looks) expect(THEME_LOOKS[c.theme], `${id} ${l}`).toContain(l)
    expect(looks.size).toBeGreaterThanOrEqual(3)
  })
}
