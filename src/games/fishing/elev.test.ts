import { describe, expect, it } from 'vitest'
import { ELEV_STEP, ELEV_TILE, elevAt, elevIn, elevMid, elevWalls, parseElev, parseElevRle, type Elev } from './elev.ts'
import { TILE, blockedBetween, defineMap } from './map.ts'
import { feetBlocked, stepWalk, type Player } from './walk.ts'
import { ALL_AREAS_OPEN } from './map.ts'

// 3칸 × 2칸: 왼쪽 평지 0, 가운데 경사로(0 → 22), 오른쪽 평지 22. 아랫줄은 모두 0
const E3: Elev = { w: 3, h: 2, base: [0, 0, 22, 0, 0, 0], gx: [0, 22, 0, 0, 0, 0], gy: [0, 0, 0, 0, 0, 0] }

describe('땅 높이 표', () => {
  it('칸 크기는 맵과 같다', () => {
    expect(ELEV_TILE).toBe(TILE)
  })

  it('한 점의 높이는 기준 + 기울기', () => {
    expect(elevIn(E3, 1, 0, 0, 0)).toBe(0)
    expect(elevIn(E3, 1, 0, 0.5, 0.3)).toBe(11)
    expect(elevIn(E3, 1, 0, 1, 1)).toBe(22)
    expect(elevAt(E3, 24, 4)).toBe(11)
    expect(elevAt(E3, 40, 4)).toBe(22)
    expect(elevMid(E3, 2, 0)).toBe(22)
    // 맵 밖은 가장 가까운 칸
    expect(elevAt(E3, 999, 4)).toBe(22)
    expect(elevAt(E3, -5, -5)).toBe(0)
  })

  it('높이가 이어지는 변은 열리고, 끊기는 변만 벽이다', () => {
    const w = elevWalls(E3)
    // 윗줄: 평지 → 경사로 → 평지는 이어진다
    expect(w.has('v:1,0')).toBe(false)
    expect(w.has('v:2,0')).toBe(false)
    // 경사로 가운데(11)·위 평지(22)와 아랫줄(0)은 끊긴다. 왼쪽 평지와 아랫줄은 같은 높이
    expect(w.has('h:0,1')).toBe(false)
    expect(w.has('h:1,1')).toBe(true)
    expect(w.has('h:2,1')).toBe(true)
    expect(w.size).toBe(2)
    expect(ELEV_STEP).toBeGreaterThan(0)
  })

  it('표 읽기: 크기가 다르면 던진다', () => {
    const e = parseElev(2, 1, '0, 5', '5,0', '0 0')
    expect(e.base).toEqual([0, 5])
    expect(e.gx).toEqual([5, 0])
    expect(() => parseElev(2, 2, '0,5', '5,0', '0,0')).toThrow()
    expect(() => parseElev(1, 1, 'a', '0', '0')).toThrow()
  })
})

describe('높이 있는 맵 걷기', () => {
  const map = defineMap('village', [',,,', ',,,'], { elev: E3 })

  it('맵을 만들 때 축대가 칸 사이 벽이 된다', () => {
    expect(map.elev).toBe(E3)
    expect(blockedBetween(map, 2, 0, 0, 1)).toBe(true)
    expect(blockedBetween(map, 2, 1, 0, -1)).toBe(true)
    expect(blockedBetween(map, 0, 0, 1, 0)).toBe(false)
    expect(blockedBetween(map, 0, 0, 0, 1)).toBe(false)
  })

  it('축대는 못 넘고 경사로로는 오른다', () => {
    // 위 평지(오른쪽 위 칸)에서 아래로: 막힌다
    expect(feetBlocked(map, 40, 14, ALL_AREAS_OPEN)).toBe(true)
    let p: Player = { pos: { x: 40, y: 8 }, facing: 'down', moving: false, walkMs: 0 }
    for (let i = 0; i < 60; i++) p = stepWalk(map, p, { x: 0, y: 1 }, 50, ALL_AREAS_OPEN)
    expect(p.pos.y).toBeLessThan(TILE)
    // 왼쪽 평지에서 오른쪽으로: 경사로를 타고 위 평지까지
    let q: Player = { pos: { x: 8, y: 8 }, facing: 'right', moving: false, walkMs: 0 }
    for (let i = 0; i < 60; i++) q = stepWalk(map, q, { x: 1, y: 0 }, 50, ALL_AREAS_OPEN)
    expect(q.pos.x).toBeGreaterThan(2 * TILE)
  })
})

describe('줄인 높이 표(생성 파일)', () => {
  it('"값*개수"를 펴고 scale로 나눈다', () => {
    const e = parseElevRle(3, 2, '0*2 220 0*3', '0 220 0*4', '0*6', 10)
    expect(e.base).toEqual([0, 0, 22, 0, 0, 0])
    expect(e.gx).toEqual([0, 22, 0, 0, 0, 0])
    expect(e.gy).toEqual([0, 0, 0, 0, 0, 0])
  })

  it('크기가 다르거나 잘못된 조각이면 throw', () => {
    expect(() => parseElevRle(3, 2, '0*5', '0*6', '0*6')).toThrow()
    expect(() => parseElevRle(3, 2, '0*x', '0*6', '0*6')).toThrow()
  })
})
