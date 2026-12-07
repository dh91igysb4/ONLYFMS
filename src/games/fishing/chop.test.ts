import { describe, expect, it } from 'vitest'
import { CHOP_TREES, chopTree, choppedToday, forestMap, isChopTree } from './chop.ts'
import { ALL_AREAS_OPEN, TILE, interactionAt, reachableTiles, tileAt } from './map.ts'
import { FOREST } from './maps/forest.ts'
import { newIsle, type IsleState } from './logic.ts'

const D4 = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const
const T0 = Date.parse('2026-12-08T12:00:00+09:00')
const isle = (o: Partial<IsleState> = {}): IsleState => ({ ...newIsle('crescent'), ...o })

describe('숲 벌목 나무', () => {
  it('28~32그루, id t0…, 모두 숲 나무 칸이고 걸어서 닿는 칸 옆이다', () => {
    expect(CHOP_TREES.length).toBeGreaterThanOrEqual(28)
    expect(CHOP_TREES.length).toBeLessThanOrEqual(32)
    expect(CHOP_TREES.map((t) => t.id)).toEqual(CHOP_TREES.map((_, i) => `t${i}`))
    expect(new Set(CHOP_TREES.map((t) => `${t.tx},${t.ty}`)).size).toBe(CHOP_TREES.length)
    const reach = reachableTiles(FOREST, [{ tx: 46, ty: 18 }], ALL_AREAS_OPEN)
    for (const t of CHOP_TREES) {
      expect(tileAt(FOREST, t.tx, t.ty), t.id).toBe('tree')
      expect(D4.some(([dx, dy]) => reach.has(`${t.tx + dx},${t.ty + dy}`)), t.id).toBe(true)
    }
  })
  it('숲 맵 모양은 그대로이고 안 벤 나무만 nodes, 같은 값이면 같은 객체', () => {
    const m = forestMap([])
    expect(m.rows).toBe(FOREST.rows)
    expect(m.nodes.length).toBe(CHOP_TREES.length)
    expect(m.nodes.every((n) => n.kind === 'tree')).toBe(true)
    expect(forestMap(['t0', 't3']).nodes.map((n) => n.id)).not.toContain('t3')
    expect(forestMap(['t0'])).toBe(forestMap(['t0']))
    expect(forestMap(['t1']).stumps).toEqual([{ tx: CHOP_TREES[1].tx, ty: CHOP_TREES[1].ty }])
    expect(forestMap([]).stumps).toEqual([])
    expect(FOREST.nodes).toEqual([])
  })
  it('나무 옆 칸에서 나무를 보면 node 상호작용(도끼 대상)', () => {
    const reach = reachableTiles(FOREST, [{ tx: 46, ty: 18 }], ALL_AREAS_OPEN)
    const t = CHOP_TREES[0]
    const facing = { '0,1': 'up', '0,-1': 'down', '1,0': 'left', '-1,0': 'right' } as const
    const [dx, dy] = D4.find(([x, y]) => reach.has(`${t.tx + x},${t.ty + y}`))!
    const here = { tx: t.tx + dx, ty: t.ty + dy }
    const i = interactionAt(forestMap([]), { x: here.tx * TILE + TILE / 2, y: here.ty * TILE + TILE / 2 }, facing[`${dx},${dy}` as keyof typeof facing], ALL_AREAS_OPEN)
    expect(i).toEqual({ kind: 'node', id: t.id, res: 'tree' })
  })
})

describe('chopTree', () => {
  it('나무 +도끼 단계, 같은 날 두 번은 안 되고 다음 날(KST) 다시', () => {
    const r = chopTree(isle({ tools: { axe: 3, pick: 1, shovel: 1 } }), 't4', T0)
    if ('error' in r) throw new Error(r.error)
    expect(r.n).toBe(3)
    expect(r.isle.mats.wood).toBe(3)
    expect(r.isle.gathered).toEqual({ day: '2026-12-08', ids: ['t4'] })
    expect(chopTree(r.isle, 't4', T0)).toEqual({ error: 'chopped' })
    expect(choppedToday(r.isle, T0)).toEqual(['t4'])
    const tomorrow = Date.parse('2026-12-09T00:01:00+09:00')
    expect(choppedToday(r.isle, tomorrow)).toEqual([])
    expect('error' in chopTree(r.isle, 't4', tomorrow)).toBe(false)
  })
  it('오류: 섬 없음·모르는 나무·나무 가득', () => {
    expect(chopTree(null, 't0', T0)).toEqual({ error: 'no_isle' })
    for (const id of ['t99', 'c1', 3, null]) expect(chopTree(isle(), id, T0)).toEqual({ error: 'bad_tree' })
    expect(chopTree(isle({ mats: { wood: 999, stone: 0, iron: 0, crystal: 0, goldOre: 0 } }), 't0', T0)).toEqual({ error: 'mats_full' })
    expect(isChopTree('t0')).toBe(true)
  })
  it('하루 공급: 그루 수 × 도끼 단계', () => {
    for (const axe of [1, 2, 3, 4]) {
      let s = isle({ tools: { axe, pick: 1, shovel: 1 } })
      for (const t of CHOP_TREES) {
        const r = chopTree(s, t.id, T0)
        if ('error' in r) throw new Error(r.error)
        s = r.isle
      }
      expect(s.mats.wood).toBe(CHOP_TREES.length * axe)
    }
  })
})
