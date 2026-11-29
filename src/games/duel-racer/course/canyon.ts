// 사막 협곡 (그래픽 개선 2026-11-29): 넓은 땅 높이 도로가 바위 협곡을 굽이쳐 흐른다. 양옆 바위가 벽(부딪힌다),
// 곧은 길마다 큰 점프대.
import { doubled, edgeBoxes, simpleCourse, widen, type Ctrl } from './build.ts'
import type { Course } from './types.ts'

const W = 18
const CTRL: Ctrl[] = [
  [0, 0, 0, W], [0, 300, 0, W], [100, 550, 0, W], [300, 650, 0, W], [550, 600, 0, W], [700, 450, 0, W], [700, 250, 0, W],
  [850, 100, 0, W], [1050, 120, 0, W], [1150, 300, 0, W], [1100, 550, 0, W], [1150, 800, 0, W], [1350, 900, 0, W],
  [1550, 850, 0, W],
]

function build(): Course {
  const c = simpleCourse({
    id: 'canyon',
    theme: 'canyon',
    ctrl: doubled(widen(CTRL), 6000),
    targetLength: 6000,
    barriers: { every: 360, seed: 17 },
    rampAt: [0.5, 5.5, 8.5, 12.5],
    rampPitch: -0.25,
    walls: false,
    ground: true,
  })
  c.boxes.push(...edgeBoxes(c.centerline, c.width, { kind: 'rock', gap: 2, depth: [6, 14], height: [8, 35], every: 3, seed: 11 }))
  return c
}

export const canyon: Course = build()
