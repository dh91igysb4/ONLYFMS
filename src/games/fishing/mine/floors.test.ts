import { describe, expect, it } from 'vitest'
import { ALL_AREAS_OPEN, defineMap, interactionAt, interactionNear, isWalkable, reachableTiles, TILE, type Facing } from '../map.ts'
import { mapFor } from '../maps/index.ts'
import { genFloor } from './gen.ts'
import { mineMapOf, TEMPLATES, type FloorView } from './floors.ts'

let seed = 1
/** 시험용 난수(선형 합동), [0,1) */
const rngOf = (s: number) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296)
const view = (f: number): FloorView => genFloor(f, rngOf(seed++ * 7919 + f))
type T = { tx: number; ty: number }
const key = (t: T) => `${t.tx},${t.ty}`
const D4: readonly (readonly [number, number, Facing])[] = [[0, 1, 'up'], [0, -1, 'down'], [1, 0, 'left'], [-1, 0, 'right']]
const center = (t: T) => ({ x: t.tx * TILE + TILE / 2, y: t.ty * TILE + TILE / 2 })

describe('층 틀', () => {
  it('틀 7개(일반 6 + 호수), 크기 28~40 × 20~30, 바닥 칸이 위 사다리 앞에서 모두 이어진다', () => {
    expect(TEMPLATES.length).toBe(7)
    expect(TEMPLATES.map((t) => t.lake)).toEqual([false, false, false, false, false, false, true])
    TEMPLATES.forEach((t, i) => {
      expect(t.rows[0].length, `틀 ${i} 가로`).toBeGreaterThanOrEqual(28)
      expect(t.rows[0].length, `틀 ${i} 가로`).toBeLessThanOrEqual(40)
      expect(t.rows.length, `틀 ${i} 세로`).toBeGreaterThanOrEqual(20)
      expect(t.rows.length, `틀 ${i} 세로`).toBeLessThanOrEqual(30)
      const reach = reachableTiles(defineMap('mine', t.rows, { indoor: true }), [t.up], ALL_AREAS_OPEN)
      t.rows.forEach((r, ty) => [...r].forEach((ch, tx) => { if (ch === '_') expect(reach.has(`${tx},${ty}`), `틀 ${i} ${tx},${ty}`).toBe(true) }))
      expect(reach.has(key(t.lift)), `틀 ${i} lift`).toBe(true)
    })
  })
})

describe('mineMapOf', () => {
  it('광산 실내 맵, 세계 지도에 없다. nodes 수 = objs 수(id "tx,ty", kind = 물체 종류), 물체 칸은 못 걷는다', () => {
    for (const f of [1, 7, 12, 30]) {
      const fv = view(f)
      const m = mineMapOf(fv)
      expect(m.id).toBe('mine')
      expect(m.indoor).toBe(true)
      expect(m.onWorldMap).toBe(false)
      expect(m.nodes.length).toBe(fv.objs.length)
      for (const [tx, ty, kind, hp] of fv.objs) {
        expect(m.nodes).toContainEqual({ id: `${tx},${ty}`, tx, ty, kind, hp })
        expect(isWalkable(m, tx, ty, ALL_AREAS_OPEN)).toBe(false)
      }
      // 물체 없는 바닥은 걷는다
      expect(isWalkable(m, fv.up.tx, fv.up.ty, ALL_AREAS_OPEN)).toBe(true)
    }
  })

  it('물체를 깨면(objs에서 빠지면) 그 칸은 걷는다', () => {
    const fv = view(3)
    const [tx, ty] = fv.objs[0]
    const m = mineMapOf({ ...fv, objs: fv.objs.slice(1) })
    expect(isWalkable(m, tx, ty, ALL_AREAS_OPEN)).toBe(true)
    expect(m.nodes.some((n) => n.id === `${tx},${ty}`)).toBe(false)
  })

  it('올라가는 사다리는 up 앞 고정물, 엘리베이터 층만 mineLift', () => {
    for (const f of [1, 4, 5, 6, 10, 35, 40]) {
      const fv = view(f)
      const m = mineMapOf(fv)
      expect(m.fixtures).toContainEqual({ front: fv.up, act: { kind: 'ladder', dir: 'up' } })
      const lifts = m.fixtures.filter((x) => x.act.kind === 'mineLift')
      if (f % 5 === 0) expect(lifts).toEqual([{ front: fv.lift, act: { kind: 'mineLift' } }])
      else expect(lifts).toEqual([])
      expect(m.fixtures.some((x) => x.act.kind === 'ladder' && x.act.dir === 'down')).toBe(false)
    }
  })

  it('exit 칸은 못 걷고, 그 칸의 걷는 4이웃마다 그 칸을 보는 down 고정물(구멍이면 hole: true)', () => {
    for (const kind of ['ladder', 'hole'] as const) {
      const fv = view(8)
      // 물체 하나를 깨서 그 자리에 exit, 이웃 물체 하나는 남긴다
      const [tx, ty] = fv.objs[Math.floor(fv.objs.length / 2)]
      const objs = fv.objs.filter(([x, y]) => x !== tx || y !== ty)
      const exit = { tx, ty, kind, to: kind === 'hole' ? 11 : 9 }
      const m = mineMapOf({ ...fv, objs, exit })
      expect(isWalkable(m, tx, ty, ALL_AREAS_OPEN)).toBe(false)
      expect(m.nodes.some((n) => n.tx === tx && n.ty === ty)).toBe(false)
      const downs = m.fixtures.filter((x) => x.act.kind === 'ladder' && x.act.dir === 'down')
      const want = D4.flatMap(([dx, dy, facing]) => {
        const n = { tx: tx + dx, ty: ty + dy }
        return isWalkable(m, n.tx, n.ty, ALL_AREAS_OPEN) ? [{ front: { ...n, facing }, act: kind === 'hole' ? { kind: 'ladder', dir: 'down', hole: true } : { kind: 'ladder', dir: 'down' } }] : []
      })
      expect(downs).toEqual(want)
      expect(m.mineExit).toEqual({ tx, ty, hole: kind === 'hole' })
      for (const d of downs) expect(interactionAt(m, center(d.front), d.front.facing, ALL_AREAS_OPEN)).toEqual(d.act)
    }
  })

  it('자동 방향 전환: 사다리·구멍·위 사다리·엘리베이터 앞 칸에서 다른 쪽을 보고 있어도 그쪽으로 돌아선다(interactionNear)', () => {
    const FACINGS: readonly Facing[] = ['up', 'right', 'down', 'left']
    for (const kind of ['ladder', 'hole'] as const) {
      const fv = view(15) // 엘리베이터 층, 호수 아님
      const [tx, ty] = fv.objs[Math.floor(fv.objs.length / 2)]
      // 물체를 모두 치워 옆 칸 대상이 고정물뿐이게 한다
      const m = mineMapOf({ ...fv, objs: [], exit: { tx, ty, kind, to: 11 } })
      const fronts = m.fixtures.filter((x) => x.act.kind === 'ladder' || x.act.kind === 'mineLift')
      expect(fronts.length).toBeGreaterThanOrEqual(3) // 위 사다리 + 엘리베이터 + 아래 출구 하나 이상
      for (const d of fronts) {
        if (fronts.some((o) => o !== d && key(o.front) === key(d.front))) continue // 앞 칸이 겹치면 건너뛴다
        for (const f of FACINGS) {
          // 앞 칸에 다른 대상(다른 출구 고정물 등)이 있으면 앞이 먼저다
          const ahead = interactionAt(m, center(d.front), f, ALL_AREAS_OPEN)
          const want = ahead ? { at: ahead, facing: f } : { at: d.act, facing: d.front.facing }
          expect(interactionNear(m, center(d.front), f, ALL_AREAS_OPEN), `${JSON.stringify(d)} ${f}`).toEqual(want)
        }
      }
    }
  })

  it('물체로 둘러싸인 exit은 이웃 물체가 깨지면 그쪽에 고정물이 생긴다', () => {
    const fv = view(2)
    const [tx, ty] = fv.objs[0]
    const ring: FloorView = { ...fv, objs: fv.objs.filter(([x, y]) => x !== tx || y !== ty), exit: { tx, ty, kind: 'ladder', to: 3 } }
    const before = mineMapOf(ring).fixtures.filter((x) => x.act.kind === 'ladder' && x.act.dir === 'down').length
    const neighbor = ring.objs.find(([x, y]) => Math.abs(x - tx) + Math.abs(y - ty) === 1)
    if (!neighbor) return
    const after = mineMapOf({ ...ring, objs: ring.objs.filter((o) => o !== neighbor) })
    expect(after.fixtures.filter((x) => x.act.kind === 'ladder' && x.act.dir === 'down').length).toBe(before + 1)
  })

  it('같은 입력이면 같은 객체, 다른 입력이면 다른 맵', () => {
    const fv = view(14)
    const a = mineMapOf(fv)
    expect(mineMapOf(fv)).toBe(a)
    expect(mineMapOf({ ...fv, objs: fv.objs.map((o) => [...o] as typeof o), rows: [...fv.rows] })).toBe(a)
    expect(mineMapOf({ ...fv, objs: fv.objs.slice(1) })).not.toBe(a)
  })

  it('mapFor: 광산은 층(FloorView)이 있어야 맵, 없으면 null', () => {
    const fv = view(6)
    expect(mapFor('mine', null, fv)).toBe(mineMapOf(fv))
    expect(mapFor('mine')).toBeNull()
    expect(mapFor('mine', null, null)).toBeNull()
  })
})
