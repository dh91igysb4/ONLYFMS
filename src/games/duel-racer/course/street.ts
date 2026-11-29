// 네온 시가지 (그래픽 개선 2026-11-29): 땅 높이 도로가 격자 도시를 꺾어 돈다. 도로 양옆에 건물이 빈틈 없이 붙어
// 건물 벽이 곧 코스 벽이다(부딪힌다). 모서리는 직각 대신 반지름 약 18m로 둥글린다.
import { doubled, edgeBoxes, simpleCourse, widen, type Ctrl } from './build.ts'
import type { Course } from './types.ts'

const W = 13
/** 격자 꺾임점(모서리를 둥글릴 점) */
const ROUTE: [number, number][] = [
  [0, 0], [0, 500], [250, 500], [250, 300], [500, 300], [500, 750], [150, 750], [150, 1000], [650, 1000], [650, 600],
]
/** 모서리 앞뒤로 이만큼 떨어진 점만 두고 모서리 점은 빼서 Catmull-Rom이 둥글게 돌게 한다(배율 전 m) */
const FILLET = 25
/** 곧은 길에 이 간격(배율 전 m)마다 점을 더한다(곡선이 늘어지지 않게) */
const LEG_STEP = 100

function routeCtrl(): Ctrl[] {
  const out: Ctrl[] = []
  for (let k = 0; k < ROUTE.length - 1; k++) {
    const [ax, az] = ROUTE[k]
    const [bx, bz] = ROUTE[k + 1]
    const len = Math.hypot(bx - ax, bz - az)
    const ux = (bx - ax) / len
    const uz = (bz - az) / len
    const from = k === 0 ? 0 : FILLET
    const to = k === ROUTE.length - 2 ? len : len - FILLET
    for (let d = from; d < to; d += LEG_STEP) out.push([ax + ux * d, az + uz * d, 0, W])
    out.push([ax + ux * to, az + uz * to, 0, W])
  }
  return out
}

function build(): Course {
  const c = simpleCourse({
    id: 'neon-street',
    theme: 'neon-street',
    ctrl: doubled(widen(routeCtrl()), 5400),
    targetLength: 5400,
    barriers: { every: 340, seed: 23 },
    walls: false,
    ground: true,
  })
  c.boxes.push(...edgeBoxes(c.centerline, c.width, { kind: 'building', gap: 2, depth: [10, 22], height: [12, 55], every: 2, seed: 7 }))
  return c
}

export const street: Course = build()
