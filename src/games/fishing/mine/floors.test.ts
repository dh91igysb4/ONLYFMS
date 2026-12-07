import { describe, expect, it } from 'vitest'
import { ALL_AREAS_OPEN, defineMap, isWalkable, reachableTiles } from '../map.ts'
import { MINE_FLOORS, isLiftFloor, rockCount, rockMix, type RockKind } from './data.ts'
import { floorRocks, mineMap, templateOf, TEMPLATES } from './floors.ts'

const FLOORS = Array.from({ length: MINE_FLOORS }, (_, i) => i + 1)
type T = { tx: number; ty: number }
const key = (t: T) => `${t.tx},${t.ty}`
const neighbors = (t: T): T[] => [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => ({ tx: t.tx + dx, ty: t.ty + dy }))

describe('광산 층', () => {
  it('바위 개수 8~14, 같은 층은 늘 같은 배치, id는 전 층에서 유일, 층 밖은 빈 배열', () => {
    for (const f of [0, 16, 30, 2.5]) expect(floorRocks(f)).toEqual([])
    const ids = new Set<string>()
    for (const f of FLOORS) {
      const r = floorRocks(f)
      expect(r.length).toBe(rockCount(f))
      expect(r.length).toBeGreaterThanOrEqual(8)
      expect(r.length).toBeLessThanOrEqual(14)
      expect(floorRocks(f)).toEqual(r)
      for (const x of r) {
        expect(x.id).toMatch(new RegExp(`^f${f}r\\d+$`))
        ids.add(x.id)
      }
    }
    expect(ids.size).toBe(FLOORS.reduce((a, f) => a + rockCount(f), 0))
  })

  it('층마다 바위 종류 수가 rockMix와 같고, 나오는 층 범위를 지킨다', () => {
    for (const f of FLOORS) {
      const kinds = floorRocks(f).map((r) => r.kind)
      const n = (k: RockKind) => kinds.filter((x) => x === k).length
      expect({ rock: n('rock'), iron: n('iron'), gem: n('gem'), crystal: n('crystal'), goldOre: n('goldOre') }).toEqual(rockMix(f))
      if (f < 3) expect(n('gem')).toBe(0)
      if (f < 6) expect(n('crystal')).toBe(0)
      if (f < 11) expect(n('goldOre')).toBe(0)
    }
  })

  it('모든 층에서 스폰(위 사다리 앞)으로부터 모든 바위 옆 칸·아래 사다리·엘리베이터 앞에 걸어서 닿는다', () => {
    for (const f of FLOORS) {
      const map = mineMap(f)
      const t = templateOf(f)
      const reach = reachableTiles(map, [t.up], ALL_AREAS_OPEN)
      for (const r of floorRocks(f)) expect(neighbors(r).some((n) => reach.has(key(n))), `${f} ${r.id}`).toBe(true)
      if (f < MINE_FLOORS) expect(reach.has(key(t.down)), `${f} down`).toBe(true)
      if (isLiftFloor(f)) expect(reach.has(key(t.lift)), `${f} lift`).toBe(true)
    }
  })

  it('틀마다 후보 칸 18곳 이상, 바닥이고 고정물 앞과 겹치지 않으며 후보를 모두 바위로 채워도 다 닿는다', () => {
    expect(TEMPLATES.length).toBe(7)
    TEMPLATES.forEach((t, i) => {
      expect(t.rows[0].length, `틀 ${i} 가로`).toBeGreaterThanOrEqual(28)
      expect(t.rows[0].length, `틀 ${i} 가로`).toBeLessThanOrEqual(40)
      expect(t.rows.length, `틀 ${i} 세로`).toBeGreaterThanOrEqual(20)
      expect(t.rows.length, `틀 ${i} 세로`).toBeLessThanOrEqual(30)
      expect(t.rockSpots.length, `틀 ${i}`).toBeGreaterThanOrEqual(18)
      const spots = new Set(t.rockSpots.map(key))
      expect(spots.size).toBe(t.rockSpots.length)
      for (const fx of [t.up, t.down, t.lift]) expect(spots.has(key(fx)), `틀 ${i} 고정물 앞`).toBe(false)
      for (const s of t.rockSpots) expect(t.rows[s.ty][s.tx], `틀 ${i} ${key(s)}`).toBe('_')
      const full = t.rows.map((row, y) => [...row].map((ch, x) => (spots.has(`${x},${y}`) ? 'o' : ch)).join(''))
      const map = defineMap('mine', full, { indoor: true })
      const reach = reachableTiles(map, [t.up], ALL_AREAS_OPEN)
      for (const s of t.rockSpots) expect(neighbors(s).some((n) => reach.has(key(n))), `틀 ${i} ${key(s)}`).toBe(true)
      expect(reach.has(key(t.down)), `틀 ${i} down`).toBe(true)
      expect(reach.has(key(t.lift)), `틀 ${i} lift`).toBe(true)
    })
  })

  it('호수는 5·10·15층에만, 그 층 물은 기존 동굴 낚시 자리로', () => {
    expect(mineMap(5).spots).toEqual({ 'cave-pool': 'cave1' })
    expect(mineMap(10).spots).toEqual({ crystal: 'cave2' })
    expect(mineMap(15).spots).toEqual({ lava: 'cave3' })
    expect(mineMap(10).rows.join('')).toContain('q')
    expect(mineMap(10).rows.join('')).not.toContain('u')
    expect(mineMap(15).rows.join('')).toContain('L')
    for (const f of FLOORS.filter((x) => ![5, 10, 15].includes(x))) {
      expect(mineMap(f).spots).toEqual({})
      expect(templateOf(f).lake).toBe(false)
    }
  })

  it('틀 7개를 모두 쓰고 15층은 아래 사다리가 없다, 엘리베이터는 5·10·15층', () => {
    expect(new Set(FLOORS.map((f) => templateOf(f))).size).toBe(7)
    const kinds = (f: number) => mineMap(f).fixtures.map((x) => x.act)
    expect(kinds(15)).not.toContainEqual({ kind: 'ladder', dir: 'down' })
    expect(kinds(14)).toContainEqual({ kind: 'ladder', dir: 'down' })
    expect(FLOORS.filter(isLiftFloor)).toEqual([5, 10, 15])
    expect(kinds(1)).toContainEqual({ kind: 'ladder', dir: 'up' })
    expect(kinds(5)).toContainEqual({ kind: 'mineLift' })
    expect(kinds(6)).not.toContainEqual({ kind: 'mineLift' })
  })

  it('맵은 광산 실내이고 세계 지도에 없다, 바위는 nodes', () => {
    const m = mineMap(7)
    expect(m.id).toBe('mine')
    expect(m.indoor).toBe(true)
    expect(m.onWorldMap).toBe(false)
    expect(m.nodes.map((n) => n.id)).toEqual(floorRocks(7).map((r) => r.id))
    for (const r of floorRocks(7)) expect(isWalkable(m, r.tx, r.ty, ALL_AREAS_OPEN)).toBe(false)
  })

  it('캔 바위는 맵에서 빠지고 그 칸은 걸을 수 있다', () => {
    const [r] = floorRocks(4)
    const map = mineMap(4, [r.id])
    expect(map.nodes.some((n) => n.id === r.id)).toBe(false)
    expect(isWalkable(map, r.tx, r.ty, ALL_AREAS_OPEN)).toBe(true)
  })
})
