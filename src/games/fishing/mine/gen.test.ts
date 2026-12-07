import { describe, expect, it } from 'vitest'
import { ALL_AREAS_OPEN, defineMap, reachableTiles } from '../map.ts'
import { LAKE_FLOORS, OBJ_HP, isLiftFloor, objKindsAt, type ObjKind } from './data.ts'
import { EXIT_BASE, EXIT_LEFT_K, genFloor, rollExit } from './gen.ts'
import { mineMapOf, TEMPLATES } from './floors.ts'
import type { MineFloor } from './state.ts'

/** 시드 난수(mulberry32), [0,1) */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FLOORS = [1, 5, 10, 11, 25, 26, 40]
const SEEDS = Array.from({ length: 12 }, (_, i) => 101 + i * 7)
type T = { tx: number; ty: number }
const key = (t: T) => `${t.tx},${t.ty}`
const around = (t: T): T[] => [t, ...[[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => ({ tx: t.tx + dx, ty: t.ty + dy }))]
const floorCells = (rows: readonly string[]): T[] => rows.flatMap((r, ty) => [...r].flatMap((ch, tx) => (ch === '_' ? [{ tx, ty }] : [])))
const each = (fn: (mf: MineFloor, f: number, seed: number) => void) => {
  for (const f of FLOORS) for (const s of SEEDS) fn(genFloor(f, mulberry32(s * 1000 + f)), f, s)
}

describe('genFloor', () => {
  it('빈 바닥 칸 중 물체 비율이 0.45~0.60, 물체는 바닥 칸에 하나씩, hp는 OBJ_HP, exit은 null', () => {
    each((mf, f, s) => {
      const cells = floorCells(mf.rows)
      const ratio = mf.objs.length / cells.length
      expect(ratio, `${f}/${s}`).toBeGreaterThanOrEqual(0.45)
      expect(ratio, `${f}/${s}`).toBeLessThanOrEqual(0.6)
      expect(new Set(mf.objs.map(([tx, ty]) => `${tx},${ty}`)).size).toBe(mf.objs.length)
      for (const [tx, ty, kind, hp] of mf.objs) {
        expect(mf.rows[ty][tx], `${f}/${s} ${tx},${ty}`).toBe('_')
        expect(hp).toBe(OBJ_HP[kind])
      }
      expect(mf.floor).toBe(f)
      expect(mf.exit).toBeNull()
    })
  })

  it('도착 칸과 4이웃, 엘리베이터 층의 lift 칸과 4이웃에는 물체가 없다', () => {
    each((mf, f) => {
      const at = new Set(mf.objs.map(([tx, ty]) => `${tx},${ty}`))
      for (const t of around(mf.up)) expect(at.has(key(t)), `${f} up ${key(t)}`).toBe(false)
      expect(mf.lift !== null).toBe(isLiftFloor(f))
      if (mf.lift) for (const t of around(mf.lift)) expect(at.has(key(t)), `${f} lift ${key(t)}`).toBe(false)
    })
  })

  it('물체를 길로 보면 모든 바닥 칸이 도착 칸에서 이어진다', () => {
    each((mf, f, s) => {
      const bare = defineMap('mine', mf.rows, { indoor: true })
      const reach = reachableTiles(bare, [mf.up], ALL_AREAS_OPEN)
      for (const c of floorCells(mf.rows)) expect(reach.has(key(c)), `${f}/${s} ${key(c)}`).toBe(true)
      if (mf.lift) expect(reach.has(key(mf.lift))).toBe(true)
    })
  })

  it('방은 작다: 걷는 바닥 칸(물 제외)이 120~200, 틀의 나머지 바닥은 벽', () => {
    for (let f = 1; f <= 40; f++) for (const s of SEEDS.slice(0, 4)) {
      const mf = genFloor(f, mulberry32(s * 31 + f))
      const n = floorCells(mf.rows).length
      expect(n, `${f}/${s}`).toBeGreaterThanOrEqual(120)
      expect(n, `${f}/${s}`).toBeLessThanOrEqual(200)
      expect(mf.rows.length).toBe(TEMPLATES[mf.tpl].rows.length)
      mf.rows.forEach((r, ty) => [...r].forEach((ch, tx) => {
        // 남은 바닥은 틀에서도 바닥, 틀의 벽은 그대로 벽
        if (ch === '_') expect(TEMPLATES[mf.tpl].rows[ty][tx]).toBe('_')
        if (TEMPLATES[mf.tpl].rows[ty][tx] === 'W') expect(ch).toBe('W')
      }))
    }
  })

  it('엘리베이터 층: 엘리베이터는 도착 자리 옆 벽(맨해튼 6 이내), 앞 칸은 바닥이고 도착 칸과 다르다', () => {
    for (const f of [5, 10, 15, 20, 25, 30, 35, 40]) for (const s of SEEDS) {
      const mf = genFloor(f, mulberry32(s + f))
      const lf = mf.lift!
      expect(Math.abs(lf.tx - mf.up.tx) + Math.abs(lf.ty - mf.up.ty), `${f}/${s}`).toBeLessThanOrEqual(6)
      expect(mf.rows[lf.ty][lf.tx]).toBe('_')
      expect(key(lf)).not.toBe(key(mf.up))
      const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[lf.facing]
      const upD = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[mf.up.facing]
      expect(mf.rows[lf.ty + d[1]][lf.tx + d[0]], `${f}/${s}`).toBe('W')
      expect(`${lf.tx + d[0]},${lf.ty + d[1]}`).not.toBe(`${mf.up.tx + upD[0]},${mf.up.ty + upD[1]}`)
    }
  })

  it('숨은 칸은 물체 칸 중 하나(잡초가 아닌), 40층은 null', () => {
    each((mf, f) => {
      if (f === 40) return expect(mf.hidden).toBeNull()
      expect(mf.hidden).not.toBeNull()
      const o = mf.objs.find(([tx, ty]) => tx === mf.hidden![0] && ty === mf.hidden![1])
      expect(o, `${f}`).toBeDefined()
      expect(o![2]).not.toBe('weed')
    })
  })

  it('층의 종류 규칙: 10층에 hard·crystal·goldOre 없음, 11층에 goldOre 없음, 5층에 gem 없음, 가중치 밖 종류 없음', () => {
    const kindsOn = (f: number) => {
      const s = new Set<ObjKind>()
      for (const seed of SEEDS) for (const o of genFloor(f, mulberry32(seed)).objs) s.add(o[2])
      return s
    }
    for (const k of ['hard', 'crystal', 'goldOre'] as const) expect(kindsOn(10).has(k)).toBe(false)
    expect(kindsOn(11).has('goldOre')).toBe(false)
    expect(kindsOn(11).has('hard')).toBe(true)
    expect(kindsOn(5).has('gem')).toBe(false)
    expect(kindsOn(30).has('goldOre')).toBe(true)
    for (const f of FLOORS) for (const k of kindsOn(f)) expect(objKindsAt(f)[k] ?? 0, `${f} ${k}`).toBeGreaterThan(0)
  })

  it('호수 층: 물 글자가 층에 맞고, 물에 붙은 칸에 물체 없음, 낚시 자리(spots)가 잡힌다', () => {
    const want = { 10: { 'cave-pool': 'cave1' }, 25: { crystal: 'cave2' }, 40: { lava: 'cave3' } } as const
    for (const f of [10, 25, 40] as const) for (const s of SEEDS) {
      const mf = genFloor(f, mulberry32(s))
      const water = LAKE_FLOORS[f]
      const all = mf.rows.join('')
      expect(all).toContain(water)
      for (const other of ['u', 'q', 'L'].filter((c) => c !== water)) expect(all).not.toContain(other)
      for (const [tx, ty] of mf.objs) {
        for (const n of around({ tx, ty }).slice(1)) expect(mf.rows[n.ty][n.tx], `${f} ${tx},${ty}`).not.toBe(water)
      }
      expect(mineMapOf(mf).spots).toEqual(want[f])
      // 물은 자르지 않는다(틀의 물 칸 수 그대로), 물에 붙은 바닥 칸이 하나 이상 남는다(모든 바닥은 도착 칸에서 이어진다: 위 시험)
      expect(all.split(water).length - 1).toBe(TEMPLATES[6].rows.join('').split('u').length - 1)
      const shore = floorCells(mf.rows).filter((c) => around(c).slice(1).some((n) => mf.rows[n.ty]?.[n.tx] === water))
      expect(shore.length, `${f}/${s}`).toBeGreaterThanOrEqual(1)
    }
    for (const f of [1, 11, 26, 39]) {
      const mf = genFloor(f, mulberry32(3))
      expect(mf.rows.join('')).not.toMatch(/[uqL]/)
      expect(mineMapOf(mf).spots).toEqual({})
    }
  })

  it('틀은 호수 층이면 호수 틀, 아니면 일반 틀 6개를 rng로 고른다', () => {
    const plain = new Set<number>()
    for (let s = 0; s < 60; s++) plain.add(genFloor(7, mulberry32(s)).tpl)
    expect([...plain].sort()).toEqual([0, 1, 2, 3, 4, 5])
    for (const f of [10, 25, 40]) expect(genFloor(f, mulberry32(1)).tpl).toBe(6)
  })

  it('같은 시드면 같은 층', () => {
    expect(genFloor(17, mulberry32(9))).toEqual(genFloor(17, mulberry32(9)))
  })
})

describe('rollExit', () => {
  const at = (mf: MineFloor, i: number) => ({ tx: mf.objs[i][0], ty: mf.objs[i][1] })

  it('숨은 칸이면 ladder(to = floor+1)', () => {
    for (const f of [1, 9, 10, 24, 25, 39]) {
      const mf = genFloor(f, mulberry32(f))
      const [tx, ty] = mf.hidden!
      // rng가 무엇이든(구멍 쪽 값이어도) 숨은 칸은 사다리
      expect(rollExit(mf, { tx, ty }, () => 0)).toEqual({ tx, ty, kind: 'ladder', to: f + 1 })
      expect(rollExit(mf, { tx, ty }, () => 0.999)).toEqual({ tx, ty, kind: 'ladder', to: f + 1 })
    }
  })

  it('숨은 칸이 아니면 확률: rng가 크면 null, 0이면 나온다. 마지막 물체면 EXIT_BASE + EXIT_LEFT_K', () => {
    const mf = genFloor(3, mulberry32(77))
    const i = mf.objs.findIndex(([tx, ty]) => tx !== mf.hidden![0] || ty !== mf.hidden![1])
    expect(rollExit(mf, at(mf, i), () => 0.999)).toBeNull()
    expect(rollExit(mf, at(mf, i), () => 0)).not.toBeNull()
    const last: MineFloor = { ...mf, objs: [mf.objs[i]], hidden: null }
    const pLast = Math.min(1, EXIT_BASE + EXIT_LEFT_K)
    expect(rollExit(last, at(mf, i), () => pLast - 0.01)).not.toBeNull()
    if (pLast < 1) expect(rollExit(last, at(mf, i), () => pLast + 0.01)).toBeNull()
  })

  it('구멍은 2~4층, 곡괭이 구간 끝(10·25·40)을 넘지 않고, 줄여서 1층이면 사다리. 10층에서는 사다리 to 11', () => {
    const seen = new Set<string>()
    for (const f of [1, 5, 8, 9, 10, 20, 24, 25, 26, 37, 39]) {
      const mf = genFloor(f, mulberry32(f + 500))
      const band = f <= 10 ? 10 : f <= 25 ? 25 : 40
      for (let s = 0; s < 400; s++) {
        const r = mulberry32(s)
        const i = mf.objs.findIndex(([tx, ty]) => tx !== mf.hidden![0] || ty !== mf.hidden![1])
        // 첫 값 0 → 나오기 확정, 그다음은 시드 난수
        let first = true
        const e = rollExit(mf, at(mf, i), () => (first ? ((first = false), 0) : r()))
        expect(e).not.toBeNull()
        if (e!.kind === 'ladder') expect(e!.to).toBe(f + 1)
        else {
          expect(e!.to - f, `${f}`).toBeGreaterThanOrEqual(2)
          expect(e!.to - f, `${f}`).toBeLessThanOrEqual(4)
          expect(e!.to, `${f}`).toBeLessThanOrEqual(band)
        }
        seen.add(`${f}:${e!.kind}`)
      }
    }
    expect(seen.has('10:hole')).toBe(false)
    expect(seen.has('25:hole')).toBe(false)
    expect(seen.has('9:hole')).toBe(false)
    expect(seen.has('1:hole')).toBe(true)
    expect(seen.has('8:hole')).toBe(true)
    expect(seen.has('20:hole')).toBe(true)
  })

  it('40층은 null, 이미 exit이 있으면 null', () => {
    const mf40 = genFloor(40, mulberry32(1))
    expect(rollExit(mf40, at(mf40, 0), () => 0)).toBeNull()
    const mf = genFloor(4, mulberry32(4))
    const [tx, ty] = mf.hidden!
    const withExit: MineFloor = { ...mf, exit: { tx: 1, ty: 1, kind: 'ladder', to: 5 } }
    expect(rollExit(withExit, { tx, ty }, () => 0)).toBeNull()
  })
})
