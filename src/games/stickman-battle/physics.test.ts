import { describe, expect, test } from 'vitest'
import { getMap, MAPS, WORLD_W, type MapDef } from './maps.ts'
import { grounded, KEY_J, KEY_L, KEY_R, rayBox, replay, TurnSim, unitBlocked, VMAX, DT, WALK_BUDGET, type Unit } from './physics.ts'

const flat: MapDef = {
  id: 'flat', name: '평지', water: 800, theme: 'sea',
  rects: [{ x: 0, y: 700, w: 1600, h: 200 }],
  spawns: [[[100, 700]], [[1500, 700]]],
}
const u = (x: number, y = 700, hp = 100): Unit => ({ x, y, hp, f: 1 })

describe('maps', () => {
  test.each(MAPS.map((m) => [m.id, m]))('%s: 대칭·처음 자리가 땅 위·얇은 발판 없음', (_id, m) => {
    for (const r of m.rects) {
      expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(16)
      const mirrored = m.rects.some((o) => o.x === WORLD_W - r.x - r.w && o.y === r.y && o.w === r.w && o.h === r.h)
      expect(mirrored).toBe(true)
    }
    expect(m.spawns[0]).toHaveLength(5)
    for (const s of [0, 1]) {
      for (const [x, y] of m.spawns[s]) {
        expect(unitBlocked(m, x, y)).toBe(false)
        expect(grounded(m, x, y)).toBe(true)
        expect(y).toBeLessThan(m.water)
      }
    }
  })

  test('VMAX 한 걸음 이동이 가장 얇은 상자보다 짧다(터널링 없음)', () => {
    const thin = Math.min(...MAPS.flatMap((m) => m.rects.map((r) => Math.min(r.w, r.h))))
    expect(VMAX * DT).toBeLessThan(thin)
  })
})

describe('walk', () => {
  test('걷기 예산을 넘지 못한다', () => {
    const sim = new TurnSim(flat, [[u(400)], [u(1500)]], 0, 0)
    for (let k = 0; k < 600; k++) sim.stepWalk(KEY_R)
    expect(sim.units[0][0].x).toBeCloseTo(400 + WALK_BUDGET, 6)
    expect(sim.budget).toBe(0)
    // 예산이 다 되면 바깥쪽으로 누른 걸음은 쉬는 걸음이다
    expect(sim.stepWalk(KEY_R)).toBe(false)
    // 출발 쪽으로 돌아오면 게이지가 다시 찬다
    for (let k = 0; k < 600; k++) sim.stepWalk(KEY_L)
    expect(sim.units[0][0].x).toBeCloseTo(400 - WALK_BUDGET, 6)
    for (let k = 0; k < 55; k++) sim.stepWalk(KEY_R)
    expect(sim.budget).toBeCloseTo(110, 6)
  })

  test('공중에서도 누른 쪽으로 움직여 벽을 넘는다', () => {
    const m: MapDef = { ...flat, rects: [...flat.rects, { x: 120, y: 645, w: 60, h: 55 }] }
    const sim = new TurnSim(m, [[u(100)], [u(1500)]], 0, 0)
    for (let k = 0; k < 10; k++) sim.stepWalk(KEY_R)
    sim.stepWalk(KEY_R | KEY_J)
    for (let k = 0; k < 40; k++) sim.stepWalk(KEY_R)
    sim.finishWalk()
    expect(sim.units[0][0].y).toBe(645)
  })

  test('쉬는 걸음은 아무것도 바꾸지 않는다', () => {
    const sim = new TurnSim(flat, [[u(100)], [u(1500)]], 0, 0)
    expect(sim.stepWalk(0)).toBe(false)
    expect(sim.walkSteps).toBe(0)
  })

  test('점프해서 낮은 단을 오른다', () => {
    const m: MapDef = { ...flat, rects: [...flat.rects, { x: 140, y: 650, w: 200, h: 50 }] }
    const sim = new TurnSim(m, [[u(100)], [u(1500)]], 0, 0)
    sim.stepWalk(KEY_R | KEY_J)
    for (let k = 0; k < 60; k++) sim.stepWalk(KEY_R)
    sim.finishWalk()
    expect(sim.units[0][0].y).toBe(650)
  })

  test('물에 빠지면 죽고 무기를 쓰지 않는다', () => {
    const m: MapDef = { ...flat, rects: [{ x: 0, y: 700, w: 200, h: 200 }, { x: 1400, y: 700, w: 200, h: 200 }] }
    const sim = replay(m, [[u(150)], [u(1500)]], 0, 0, { walk: [[KEY_R, 200]], weapon: 'rifle', aim: [1, 0] })
    expect(sim.units[0][0].hp).toBe(0)
    expect(sim.units[1][0].hp).toBe(100)
  })
})

describe('weapons', () => {
  test('총은 처음 닿는 막대 인간에게 35', () => {
    const sim = replay(flat, [[u(100)], [u(400), u(600)]], 0, 0, { walk: [], weapon: 'rifle', aim: [1, 0] })
    expect(sim.units[1][0].hp).toBe(65)
    expect(sim.units[1][1].hp).toBe(100)
  })

  test('총알은 벽에 막힌다', () => {
    const m: MapDef = { ...flat, rects: [...flat.rects, { x: 250, y: 600, w: 20, h: 100 }] }
    const sim = replay(m, [[u(100)], [u(400)]], 0, 0, { walk: [], weapon: 'rifle', aim: [1, 0] })
    expect(sim.units[1][0].hp).toBe(100)
  })

  test('발차기는 가까운 사람만 밀어낸다', () => {
    const near = replay(flat, [[u(100)], [u(125)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0] })
    expect(near.units[1][0].hp).toBe(85)
    expect(near.units[1][0].x).toBeGreaterThan(160)
    const far = replay(flat, [[u(100)], [u(200)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0] })
    expect(far.units[1][0].hp).toBe(100)
    const back = replay(flat, [[u(100)], [u(80)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0] })
    expect(back.units[1][0].hp).toBe(100)
  })

  test('발차기로 물가에서 떨어뜨리면 죽는다', () => {
    const m: MapDef = { ...flat, rects: [{ x: 0, y: 700, w: 140, h: 200 }] }
    const sim = replay(m, [[u(100)], [u(125)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0] })
    expect(sim.units[1][0].hp).toBe(0)
  })

  test('수류탄은 3초 뒤 터지고 자기 팀도 맞는다', () => {
    const sim = new TurnSim(flat, [[u(100), u(110)], [u(1500)]], 0, 0)
    sim.fire({ walk: [], weapon: 'grenade', aim: [0, 1], power: 1 })
    let n = 0
    while (sim.grenade && n < 1000) { sim.stepSettle(); n++ }
    expect(n).toBe(180)
    while (sim.phase === 'settle') sim.stepSettle()
    expect(sim.units[0][0].hp).toBeLessThan(100)
    expect(sim.units[0][1].hp).toBeLessThan(100)
  })

  test('멀리 던진 수류탄이 상대 근처에서 터진다', () => {
    // 45도, 힘 100: 첫 낙하 약 800u, 굴러서 약 990u에서 터진다
    const sim = replay(flat, [[u(100)], [u(990)]], 0, 0, { walk: [], weapon: 'grenade', aim: [1, -1], power: 100 })
    expect(sim.units[1][0].hp).toBeLessThan(100)
  })

  test('rayBox', () => {
    expect(rayBox(0, 0, 1, 0, 10, -5, 20, 5)).toBe(10)
    expect(rayBox(0, 0, -1, 0, 10, -5, 20, 5)).toBeNull()
    expect(rayBox(0, 0, 0, 1, -5, 10, 5, 20)).toBe(10)
  })
})

describe('determinism', () => {
  test('같은 행동은 같은 결과(고정 스냅숏)', () => {
    const m = getMap('cliff')
    const units = [m.spawns[0].slice(0, 3).map(([x, y]) => u(x, y)), m.spawns[1].slice(0, 3).map(([x, y]) => u(x, y))]
    const a = replay(m, units, 0, 2, { walk: [[KEY_R, 40], [KEY_R | KEY_J, 1], [KEY_R, 50], [KEY_L, 5]], weapon: 'grenade', aim: [700, -650], power: 83 })
    const b = replay(m, units, 0, 2, { walk: [[KEY_R, 40], [KEY_R | KEY_J, 1], [KEY_R, 50], [KEY_L, 5]], weapon: 'grenade', aim: [700, -650], power: 83 })
    expect(a.units).toEqual(b.units)
    expect(a.units).toMatchSnapshot()
  })

  test('모든 맵에서 아무 행동이나 상한 안에 끝난다', () => {
    for (const m of MAPS) {
      const units = [m.spawns[0].map(([x, y]) => u(x, y)), m.spawns[1].map(([x, y]) => u(x, y))]
      for (let p = 10; p <= 100; p += 30) {
        for (const aim of [[1, -1], [1, -3], [3, -1], [-1, -2]] as [number, number][]) {
          const sim = replay(m, units, 0, 1, { walk: [[KEY_R, 30]], weapon: 'grenade', aim, power: p })
          expect(sim.phase).toBe('done')
          expect(sim.steps).toBeLessThanOrEqual(600 + 300 + 1800)
        }
      }
    }
  })
})

describe('kill via left key', () => {
  test('KEY_L은 왼쪽으로 걷는다', () => {
    const sim = new TurnSim(flat, [[u(300)], [u(1500)]], 0, 0)
    for (let k = 0; k < 30; k++) sim.stepWalk(KEY_L)
    expect(sim.units[0][0].x).toBeLessThan(300)
    expect(sim.units[0][0].f).toBe(-1)
  })
})
