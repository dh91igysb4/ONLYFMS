import { describe, expect, it } from 'vitest'
import { ALL_AREAS_OPEN, blockedBetween, isWalkable, tileAt } from '../map.ts'
import { elevMid } from '../elev.ts'
import { CAMPUS, CAMPUS_ENTRY, CAMPUS_PROPS, CAMPUS_TREES } from './campus.ts'
import { VILLAGE } from './village.ts'

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** 높이 벽(elevWalls)까지 본 걷기 BFS */
function reach(from: { tx: number; ty: number }): Set<string> {
  const seen = new Set([`${from.tx},${from.ty}`])
  const q = [from]
  for (let i = 0; i < q.length; i++) {
    const { tx, ty } = q[i]
    for (const [dx, dy] of DIRS) {
      const nx = tx + dx
      const ny = ty + dy
      const k = `${nx},${ny}`
      if (seen.has(k) || !isWalkable(CAMPUS, nx, ny, ALL_AREAS_OPEN) || blockedBetween(CAMPUS, tx, ty, dx, dy)) continue
      seen.add(k)
      q.push({ tx: nx, ty: ny })
    }
  }
  return seen
}

describe('학교 맵(높이 있는 맵)', () => {
  it('3배 축척 252×210칸, 높이 표가 맵 크기와 같다', () => {
    expect([CAMPUS.w, CAMPUS.h]).toEqual([252, 210])
    expect(CAMPUS.elev?.w).toBe(252)
    expect(CAMPUS.elev?.h).toBe(210)
    expect(CAMPUS.onWorldMap).toBe(false)
  })

  it('교문 아래 길(아래 끝 출구)로 마을에 가고, 마을 동쪽 끝 출구로 들어와 교문 안쪽에 선다', () => {
    expect(CAMPUS.exits).toHaveLength(1)
    const ex = CAMPUS.exits[0]
    expect('edge' in ex && ex.edge).toBe('s')
    expect(ex.target).toBe('village')
    expect(isWalkable(VILLAGE, ex.entry.tx, ex.entry.ty, ALL_AREAS_OPEN)).toBe(true)
    const back = VILLAGE.exits.find((e) => e.target === 'campus')!
    expect(back.entry).toEqual(CAMPUS_ENTRY)
    expect(isWalkable(CAMPUS, CAMPUS_ENTRY.tx, CAMPUS_ENTRY.ty, ALL_AREAS_OPEN)).toBe(true)
  })

  it('걷는 칸은 모두 교문에서 높이 벽을 넘지 않고 닿는다', () => {
    const seen = reach(CAMPUS_ENTRY)
    let walk = 0
    for (let ty = 0; ty < CAMPUS.h; ty++) for (let tx = 0; tx < CAMPUS.w; tx++) if (isWalkable(CAMPUS, tx, ty, ALL_AREAS_OPEN)) walk++
    expect(seen.size).toBe(walk)
    // 운동장(6단, 높이 0 근처)과 기숙사 줄(7단, +75)·본관 앞 광장(4단)·연구센터 앞(0단)에 모두 닿는다
    const at = (X: number, Y: number) => ({ tx: Math.floor((X - 4) * 3), ty: Math.floor((Y - 4) * 3) })
    for (const p of [at(60, 25), at(62, 14.8), at(45, 47), at(20, 52.8)]) expect(seen.has(`${p.tx},${p.ty}`)).toBe(true)
    expect(elevMid(CAMPUS.elev!, at(60, 25).tx, at(60, 25).ty)).toBeCloseTo(0, 0)
  })

  it('높이가 크게 끊긴 변(축대)은 벽이라 걸어 넘지 못한다', () => {
    expect(CAMPUS.walls.size).toBeGreaterThan(100)
  })

  it('건물·소품 16곳과 나무 자리는 못 걷는 칸 위에 선다(교문·달문은 가운데로 지나간다)', () => {
    expect(CAMPUS_PROPS.map((p) => p[0])).toHaveLength(16)
    for (const [id, , cx, cy] of CAMPUS_PROPS) if (id !== 'gate' && id !== 'moongate') expect(tileAt(CAMPUS, Math.floor(cx / 16), Math.floor(cy / 16))).toBe('wall')
    for (const [x, y] of CAMPUS_TREES.slice(0, 200)) expect(tileAt(CAMPUS, Math.floor(x / 16), Math.floor(y / 16))).toBe('wall')
  })
})
