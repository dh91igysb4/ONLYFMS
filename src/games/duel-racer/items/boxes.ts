// 아이템 상자 줄(아이템전 설계 §4.3). 코스만으로 정해지는 순수 함수: 모든 화면에서 같다.
import { arcLength } from '../course/index.ts'
import { sideAt } from '../course/road.ts'
import type { Course, Vec3 } from '../course/types.ts'
import { BOX_AVOID, BOX_END_SKIP, BOX_GAP, BOX_HEIGHT, BOX_PER_ROW, BOX_START_SKIP } from './constants.ts'

/** 한 줄: 중심선 인덱스와 상자 자리들(옆으로 고르게) */
export type BoxRow = { index: number; boxes: Vec3[] }

const cache = new WeakMap<Course, BoxRow[]>()
const AVOID_KINDS = new Set(['ramp', 'shortcut', 'barrier', 'platform'])
/** 피할 것에 걸리면 이만큼(m)씩 앞으로 옮겨 본다, 최대 횟수 */
const NUDGE = 10
const NUDGE_TRIES = 12
/** 도로 가장자리에서 남길 여유 (m) */
const EDGE = 2.5

function rowAt(c: Course, i: number): Vec3[] {
  const p = c.centerline[i]
  const sd = sideAt(c, i)
  const usable = Math.max(4, c.width[i] - 2 * EDGE)
  const out: Vec3[] = []
  for (let k = 0; k < BOX_PER_ROW; k++) {
    const off = ((k + 0.5) / BOX_PER_ROW - 0.5) * usable
    out.push({ x: p.x + sd.x * off, y: p.y + sd.y * off + BOX_HEIGHT, z: p.z + sd.z * off })
  }
  return out
}

function clearOf(c: Course, boxes: Vec3[]): boolean {
  for (const o of c.boxes) {
    if (!AVOID_KINDS.has(o.kind)) continue
    const r = Math.max(o.half.x, o.half.z) + BOX_AVOID
    for (const b of boxes) if (Math.hypot(b.x - o.center.x, b.z - o.center.z) < r) return false
  }
  return true
}

export function itemBoxes(c: Course): BoxRow[] {
  const hit = cache.get(c)
  if (hit) return hit
  const arc = arcLength(c)
  const end = arc[c.finish] - BOX_END_SKIP
  const rows: BoxRow[] = []
  const indexAt = (d: number) => {
    let i = 0
    while (i < c.finish && arc[i] < d) i++
    return i
  }
  for (let d = BOX_START_SKIP; d <= end; d += BOX_GAP) {
    for (let t = 0; t < NUDGE_TRIES; t++) {
      const dd = d + t * NUDGE
      if (dd > end) break
      const i = indexAt(dd)
      const boxes = rowAt(c, i)
      if (clearOf(c, boxes)) {
        rows.push({ index: i, boxes })
        break
      }
    }
  }
  cache.set(c, rows)
  return rows
}
