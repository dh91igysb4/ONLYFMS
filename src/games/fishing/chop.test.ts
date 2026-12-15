import { describe, expect, it } from 'vitest'
import { CHOP_TREES, chopSeed, chopTree, choppedToday, forestMap, isChopTree, treeOfDay } from './chop.ts'
import { steadyChopLog } from './testFixtures.ts'
import { ALL_AREAS_OPEN, TILE, interactionAt, reachableTiles, tileAt } from './map.ts'
import { FOREST } from './maps/forest.ts'
import { forestShown } from './forestGaps.ts'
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
    const reach = reachableTiles(FOREST, [{ tx: 46, ty: 7 }], ALL_AREAS_OPEN)
    for (const t of CHOP_TREES) {
      expect(tileAt(FOREST, t.tx, t.ty), t.id).toBe('tree')
      expect(D4.some(([dx, dy]) => reach.has(`${t.tx + dx},${t.ty + dy}`)), t.id).toBe(true)
    }
  })
  it('31그루가 날짜마다 차례로 돌아가며 켜진다', () => {
    const days = Array.from({ length: CHOP_TREES.length }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10))
    expect(new Set(days.map((d) => treeOfDay(d).id)).size).toBe(CHOP_TREES.length)
    expect(treeOfDay('2026-12-02').id).not.toBe(treeOfDay('2026-12-01').id)
    expect(treeOfDay('1970-01-01').id).toBe('t0')
  })
  it('숲 맵 모양은 그대로이고 오늘의 나무만 nodes(벴으면 그루터기), 같은 값이면 같은 객체', () => {
    const day = '2026-12-08'
    const t = treeOfDay(day)
    const m = forestMap(day, [])
    expect(m.rows).toBe(FOREST.rows)
    expect(m.nodes).toEqual([{ ...t, kind: 'tree' }])
    expect(m.stumps).toEqual([])
    const cut = forestMap(day, [t.id])
    expect(cut.nodes).toEqual([])
    expect(cut.stumps).toEqual([{ tx: t.tx, ty: t.ty }])
    expect(forestMap(day, [t.id])).toBe(cut)
    expect(FOREST.nodes).toEqual([])
  })
  it('오늘의 나무만 붙인 숲 맵 사본도 같은 나무를 그린다(벌목 나무가 빈 풀밭으로 사라지지 않는다)', () => {
    const shown = forestShown(FOREST)
    expect(shown).toBeDefined()
    for (const t of CHOP_TREES) {
      expect(shown!.has(t.ty * FOREST.w + t.tx), t.id).toBe(true)
      for (const cut of [[], [t.id]]) {
        const day = new Date(Date.UTC(2026, 11, 1 + Number(t.id.slice(1)))).toISOString().slice(0, 10)
        expect(forestShown(forestMap(day, cut)), t.id).toBe(shown)
      }
    }
  })
  it('나무 옆 칸에서 나무를 보면 node 상호작용(도끼 대상)', () => {
    const reach = reachableTiles(FOREST, [{ tx: 46, ty: 7 }], ALL_AREAS_OPEN)
    const t = CHOP_TREES[0]
    const facing = { '0,1': 'up', '0,-1': 'down', '1,0': 'left', '-1,0': 'right' } as const
    const [dx, dy] = D4.find(([x, y]) => reach.has(`${t.tx + x},${t.ty + y}`))!
    const here = { tx: t.tx + dx, ty: t.ty + dy }
    const i = interactionAt(forestMap('1970-01-01', []), { x: here.tx * TILE + TILE / 2, y: here.ty * TILE + TILE / 2 }, facing[`${dx},${dy}` as keyof typeof facing], ALL_AREAS_OPEN)
    expect(i).toEqual({ kind: 'node', id: t.id, res: 'tree' })
  })
})

describe('chopTree(v51 미니게임)', () => {
  const day = '2026-12-08'
  const id = treeOfDay(day).id
  const full = steadyChopLog(chopSeed(day))
  it('기록을 다시 돌려 min(35, 벤 횟수×35/100) × 도끼 단계, 같은 날 두 번은 안 되고 다음 날(KST)은 그날 나무', () => {
    const r = chopTree(isle({ tools: { axe: 3, pick: 1, shovel: 1 } }), id, full, T0)
    if ('error' in r) throw new Error(r.error)
    expect(r.base).toBe(35)
    expect(r.n).toBe(105)
    expect(r.isle.mats.wood).toBe(105)
    expect(r.isle.gathered).toEqual({ day, ids: [id] })
    expect(chopTree(r.isle, id, full, T0)).toEqual({ error: 'chopped' })
    expect(choppedToday(r.isle, T0)).toEqual([id])
    const tomorrow = Date.parse('2026-12-09T00:05:00+09:00')
    expect(choppedToday(r.isle, tomorrow)).toEqual([])
    expect(chopTree(r.isle, id, full, tomorrow)).toEqual({ error: 'not_today' })
    const id2 = treeOfDay('2026-12-09').id
    expect('error' in chopTree(r.isle, id2, steadyChopLog(chopSeed('2026-12-09')), tomorrow)).toBe(false)
  })
  it('20번만 베면 7개, 빈 기록은 0개(그래도 오늘 벤 것으로 친다)', () => {
    const r = chopTree(isle(), id, steadyChopLog(chopSeed(day), 285, 20), T0)
    if ('error' in r) throw new Error(r.error)
    expect(r).toMatchObject({ cuts: 20, base: 7, n: 7 })
    const z = chopTree(isle(), id, [], T0)
    if ('error' in z) throw new Error(z.error)
    expect(z.n).toBe(0)
    expect(z.isle.gathered.ids).toEqual([id])
  })
  it('다른 날 씨앗으로 친 기록은 덜 벤다(가지 배치가 다르다)', () => {
    const r = chopTree(isle(), id, steadyChopLog(chopSeed('2026-12-07')), T0)
    if ('error' in r) throw new Error(r.error)
    expect(r.base).toBeLessThan(35)
  })
  it('자정 직전 시작한 판은 2분 안에 보내면 어제 나무로 받는다', () => {
    const after = Date.parse('2026-12-09T00:01:00+09:00')
    const r = chopTree(isle(), id, full, after)
    if ('error' in r) throw new Error(r.error)
    expect(r.isle.gathered.day).toBe(day)
    expect(chopTree(isle(), id, full, Date.parse('2026-12-09T00:03:00+09:00'))).toEqual({ error: 'not_today' })
  })
  it('나무 칸이 거의 차 있으면 넘친 몫은 버린다', () => {
    const r = chopTree(isle({ mats: { wood: 990, stone: 0, iron: 0, crystal: 0, goldOre: 0 } }), id, full, T0)
    if ('error' in r) throw new Error(r.error)
    expect(r.n).toBe(9)
    expect(r.isle.mats.wood).toBe(999)
  })
  it('오류: 섬 없음·모르는 나무·오늘 나무 아님·기록 형식', () => {
    expect(chopTree(null, id, full, T0)).toEqual({ error: 'no_isle' })
    for (const x of ['t99', 'c1', 3, null]) expect(chopTree(isle(), x, full, T0)).toEqual({ error: 'bad_tree' })
    const other = CHOP_TREES.find((t) => t.id !== id)!.id
    expect(chopTree(isle(), other, full, T0)).toEqual({ error: 'not_today' })
    expect(chopTree(isle(), id, [1, 2, 3], T0)).toEqual({ error: 'bad_log' })
    expect(chopTree(isle(), id, undefined, T0)).toEqual({ error: 'bad_log' })
    expect(isChopTree('t0')).toBe(true)
  })
})
