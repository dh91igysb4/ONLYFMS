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
    for (let k = 0; k < 24; k++) sim.stepWalk(KEY_R | KEY_J)
    for (let k = 0; k < 17; k++) sim.stepWalk(KEY_R)
    sim.finishWalk()
    expect(sim.units[0][0].y).toBe(645)
  })

  test('점프 키를 누른 시간만큼 높이 뛴다', () => {
    const top = (hold: number) => {
      const sim = new TurnSim(flat, [[u(400)], [u(1500)]], 0, 0)
      let min = 700
      for (let k = 0; k < 60; k++) {
        sim.stepWalk(k < hold ? KEY_J : 0)
        min = Math.min(min, sim.units[0][0].y)
      }
      return 700 - min
    }
    const low = top(1)
    const mid = top(10)
    const high = top(30)
    expect(low).toBeGreaterThan(20)
    expect(low).toBeLessThan(30)
    expect(mid).toBeGreaterThan(low + 10)
    expect(high).toBeGreaterThan(mid + 10)
    expect(high).toBeGreaterThan(66)
    expect(high).toBeLessThan(74)
  })

  test('공중에서 이동 한도에 닿아도 그 속도로 날아가다가 착지하면 멈춘다', () => {
    const sim = new TurnSim(flat, [[u(400)], [u(1500)]], 0, 0)
    // 한도 20u 앞에서 높이 뛴다
    while (sim.units[0][0].x < 400 + WALK_BUDGET - 20) sim.stepWalk(KEY_R)
    for (let k = 0; k < 24; k++) sim.stepWalk(KEY_R | KEY_J)
    expect(sim.units[0][0].x).toBeGreaterThan(400 + WALK_BUDGET)
    expect(sim.actor.vx).toBe(120)
    for (let k = 0; k < 40; k++) sim.stepWalk(KEY_R)
    const landed = sim.units[0][0].x
    expect(sim.units[0][0].y).toBe(700)
    expect(sim.actor.vx).toBe(0)
    expect(sim.budget).toBe(0)
    // 착지한 뒤로는 바깥쪽으로 못 가고 출발 쪽으로만 간다
    expect(sim.stepWalk(KEY_R)).toBe(false)
    sim.stepWalk(KEY_L)
    expect(sim.units[0][0].x).toBeLessThan(landed)
  })

  test('쉬는 걸음은 아무것도 바꾸지 않는다', () => {
    const sim = new TurnSim(flat, [[u(100)], [u(1500)]], 0, 0)
    expect(sim.stepWalk(0)).toBe(false)
    expect(sim.walkSteps).toBe(0)
  })

  test('점프해서 낮은 단을 오른다', () => {
    const m: MapDef = { ...flat, rects: [...flat.rects, { x: 140, y: 650, w: 200, h: 50 }] }
    const sim = new TurnSim(m, [[u(100)], [u(1500)]], 0, 0)
    for (let k = 0; k < 24; k++) sim.stepWalk(KEY_R | KEY_J)
    for (let k = 0; k < 37; k++) sim.stepWalk(KEY_R)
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
  test('총은 처음 닿는 막대 인간에게 35, 밀지 않는다', () => {
    const sim = replay(flat, [[u(100)], [u(400), u(600)]], 0, 0, { walk: [], weapon: 'rifle', aim: [1, 0] })
    expect(sim.units[1][0].hp).toBe(65)
    expect(sim.units[1][0].x).toBe(400)
    expect(sim.units[1][0].y).toBe(700)
    expect(sim.units[1][1].hp).toBe(100)
  })

  test('머리에 맞으면 헤드샷 한 방', () => {
    // 손 높이(발 위 30)에서 쏘아 300u 앞 상대의 머리(발 위 32~44)를 맞힌다
    const sim = new TurnSim(flat, [[u(100)], [u(400)]], 0, 0)
    sim.fire({ walk: [], weapon: 'rifle', aim: [1000, -27] })
    const shot = sim.events.find((e) => e.t === 'shot')
    expect(shot && shot.t === 'shot' && shot.head).toBe(true)
    while (sim.phase === 'settle') sim.stepSettle()
    expect(sim.units[1][0].hp).toBe(0)
    // 몸통은 35
    const body = replay(flat, [[u(100)], [u(400)]], 0, 0, { walk: [], weapon: 'rifle', aim: [1000, 20] })
    expect(body.units[1][0].hp).toBe(65)
  })

  test('총알은 벽에 막힌다', () => {
    const m: MapDef = { ...flat, rects: [...flat.rects, { x: 250, y: 600, w: 20, h: 100 }] }
    const sim = replay(m, [[u(100)], [u(400)]], 0, 0, { walk: [], weapon: 'rifle', aim: [1, 0] })
    expect(sim.units[1][0].hp).toBe(100)
  })

  test('발차기는 가까운 사람만 밀어낸다', () => {
    const near = replay(flat, [[u(100)], [u(125)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0], power: 80 })
    expect(near.units[1][0].hp).toBe(85)
    expect(near.units[1][0].x).toBeGreaterThan(160)
    const far = replay(flat, [[u(100)], [u(200)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0], power: 80 })
    expect(far.units[1][0].hp).toBe(100)
    const back = replay(flat, [[u(100)], [u(80)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0], power: 80 })
    expect(back.units[1][0].hp).toBe(100)
  })

  test('발차기 세기에 비례해 밀린다', () => {
    const dist = (power: number) => {
      const m: MapDef = { ...flat, rects: [{ x: 0, y: 700, w: 1600, h: 200 }] }
      const sim = new TurnSim(m, [[u(400)], [u(425)]], 0, 0)
      sim.fire({ walk: [], weapon: 'kick', aim: [1, 0], power })
      const b = sim.bodies.find((x) => x.seat === 1) as { vx: number; vy: number }
      const v = [b.vx, b.vy]
      while (sim.phase === 'settle') sim.stepSettle()
      return { v, x: sim.units[1][0].x - 425 }
    }
    const weak = dist(20)
    const strong = dist(80)
    expect(strong.v[0]).toBeCloseTo(weak.v[0] * 4, 6)
    expect(strong.v[1]).toBeCloseTo(weak.v[1] * 4, 6)
    expect(strong.x).toBeGreaterThan(weak.x * 3)
  })

  test('발차기로 물가에서 떨어뜨리면 죽는다', () => {
    const m: MapDef = { ...flat, rects: [{ x: 0, y: 700, w: 140, h: 200 }] }
    const sim = replay(m, [[u(100)], [u(125)]], 0, 0, { walk: [], weapon: 'kick', aim: [1, 0], power: 80 })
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
