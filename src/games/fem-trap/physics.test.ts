import { describe, expect, test } from 'vitest'
import { botRun } from './bot.ts'
import { COLS, MAP_IDS, getMap } from './maps.ts'
import type { Placed } from './items.ts'
import {
  C, CANNON_FIRST, CRUMBLE_DELAY, GRAV, H, HC, HW, InputRecorder, KEY_D, KEY_J, KEY_L, KEY_R, RUN_TICKS, WALLJUMP_VY,
  buildWorld, bulletsAt, heightOf, replay, sawPos, spawn, step, validRle, type World,
} from './physics.ts'

const run = (w: World, bitsAt: (t: number) => number, max = RUN_TICKS) => {
  const b = spawn(w.map)
  while (!b.end && b.t < max) step(w, b, bitsAt(b.t))
  return b
}

describe('기본 맵', () => {
  for (const id of MAP_IDS) {
    test(`${id}: 사물 없이 자동 입력으로 골인하고, 기록을 다시 돌리면 같은 결과`, () => {
      const w = buildWorld(getMap(id), [])
      const { rle, body } = botRun(w)
      expect(body.end?.kind).toBe('goal')
      expect(replay(w, rle)).toEqual({ end: body.end?.kind, t: body.end?.t, by: body.end?.by })
    })
    test(`${id}: 출발·골은 배치 금지`, () => {
      const m = getMap(id)
      expect(m.noPlace[m.start.y * COLS + m.start.x]).toBe(1)
      expect(m.noPlace[m.goal.y * COLS + m.goal.x]).toBe(1)
      expect(m.noPlace[(m.goal.y + 1) * COLS + m.goal.x + 1]).toBe(1)
    })
  }
  test('결정성 고정값: 자동 입력 골인 걸음 수', () => {
    const got = MAP_IDS.map((id) => replay(buildWorld(getMap(id), []), botRun(buildWorld(getMap(id), [])).rle).t)
    expect(got).toMatchInlineSnapshot(`
      [
        335,
        312,
      ]
    `)
  })
})

describe('움직임', () => {
  const w = buildWorld(getMap('quarry'), [])
  test('가만히 서 있으면 그대로', () => {
    const b = run(w, () => 0, 120)
    const s = spawn(w.map)
    expect([b.x, b.y, b.ground]).toEqual([s.x, s.y, true])
  })
  test('점프 높이는 3칸 남짓, 짧게 누르면 낮다', () => {
    const peak = (holdTicks: number) => {
      const b = spawn(w.map)
      let top = b.y
      for (let t = 0; t < 90; t++) { step(w, b, t < holdTicks ? KEY_J : 0); top = Math.min(top, b.y) }
      return (spawn(w.map).y - top) / C
    }
    expect(peak(60)).toBeGreaterThan(3)
    expect(peak(60)).toBeLessThan(3.6)
    expect(peak(3)).toBeLessThan(1.8)
  })
  test('웅크리면 키가 줄고 서서 걷기의 40%로 걷는다, 떼면 일어선다', () => {
    const walk = (bits: number) => { const b = run(w, () => bits, 50); return { dx: b.x - spawn(w.map).x, b } }
    const up = walk(KEY_R)
    const low = walk(KEY_R | KEY_D)
    expect(low.b.crouch).toBe(true)
    expect(heightOf(low.b)).toBe(HC)
    expect(low.dx / up.dx).toBeGreaterThan(0.3)
    expect(low.dx / up.dx).toBeLessThan(0.5)
    step(w, low.b, 0)
    expect(low.b.crouch).toBe(false)
    expect(heightOf(low.b)).toBe(H)
  })
  test('공중에서는 아래 키로 웅크리지 않는다', () => {
    const b = spawn(w.map)
    step(w, b, KEY_J)
    for (let t = 0; t < 5; t++) step(w, b, KEY_J | KEY_D)
    expect(b.ground).toBe(false)
    expect(b.crouch).toBe(false)
  })
  test('벽 점프 높이는 v1(속도 2150)의 80%', () => {
    // 상자 세 개로 세운 벽(7칸, 13~15줄)의 왼쪽 면에 붙어 공중에 있다가 점프
    const wall = buildWorld(w.map, [13, 14, 15].map((y, i) => ({ id: i + 1, item: 'crate' as const, x: 7, y, rot: 0, by: 1 })))
    const rise = () => {
      const b = spawn(w.map)
      b.x = 7 * C - HW
      b.y = 15 * C
      b.ground = false
      step(wall, b, KEY_R)
      expect(b.touch).toBe(1)
      const y0 = b.y
      let top = b.y
      step(wall, b, KEY_J)
      expect(b.vy).toBeLessThan(0)
      for (let t = 0; t < 60; t++) { step(wall, b, KEY_J); top = Math.min(top, b.y) }
      return { cells: (y0 - top) / C }
    }
    // 같은 걸음 규칙(속도에 중력을 더한 뒤 움직인다)으로 v1 속도 2150의 높이를 셈해 비교한다
    const apex = (v: number) => { let vy = -v; let y = 0; let top = 0; while (vy < 0) { vy += GRAV; y += vy; top = Math.min(top, y) } return -top }
    const r = rise()
    expect(r.cells * C).toBe(apex(WALLJUMP_VY))
    const ratio = apex(WALLJUMP_VY) / apex(2150)
    expect(ratio).toBeGreaterThan(0.78)
    expect(ratio).toBeLessThan(0.82)
  })
  test('왼쪽으로 걸으면 바위 턱(0~1칸)에 막힌다', () => {
    const b = run(w, () => KEY_L, 200)
    expect(b.x).toBe(2 * C + HW)
  })
  test('구덩이에 떨어지면 탈락', () => {
    const b = run(w, () => KEY_R)
    expect(b.end?.kind).toBe('dead')
    expect(b.end?.by).toBeNull()
  })
  test('기록기: 같은 비트는 묶는다', () => {
    const r = new InputRecorder()
    for (const x of [2, 2, 2, 6, 6, 0]) r.push(x)
    expect(r.rle).toEqual([2, 3, 6, 2, 0, 1])
    expect(r.length).toBe(6)
    expect(validRle(r.rle)).toBe(true)
    expect(validRle([16, 1])).toBe(false)
    expect(validRle([1, 0])).toBe(false)
    expect(validRle([1, RUN_TICKS + 1])).toBe(false)
  })
})

describe('사물', () => {
  const m = getMap('quarry')
  const P = (item: Placed['item'], x: number, y: number, rot = 0, by = 1, id = 1): Placed => ({ id, item, x, y, rot, by })
  // 출발 칸 (4,15), 땅 윗면 16줄. 오른쪽으로 걸으면 x 6~7칸을 지난다
  test('가시: 닿으면 놓은 사람이 범인', () => {
    const w = buildWorld(m, [P('spikes', 7, 15, 0, 2)])
    const b = run(w, () => KEY_R)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2 })
  })
  test('나무 상자는 벽, 점프로 올라선다', () => {
    const w = buildWorld(m, [P('crate', 7, 15)])
    const b = run(w, () => KEY_R, 120)
    expect(b.x).toBe(7 * C - HW)
    const b2 = run(w, (t) => KEY_R | (t < 20 ? KEY_J : 0), 40)
    expect(b2.y).toBeLessThanOrEqual(15 * C)
  })
  test('긴 판(가로)은 아래에서 통과하고 위에 서며, 아래만 누르면 웅크리고 아래 + 점프로 내려간다', () => {
    const w = buildWorld(m, [P('plank', 3, 13)])
    // 위로 점프: 판을 지나 올라가 판 위(13줄 윗면)에 선다
    const b = run(w, (t) => (t < 30 ? KEY_J : 0), 120)
    expect(b.y).toBe(13 * C)
    expect(b.ground).toBe(true)
    for (let t = 0; t < 60; t++) step(w, b, KEY_D)
    expect(b.y).toBe(13 * C)
    expect(b.crouch).toBe(true)
    step(w, b, KEY_D | KEY_J)
    for (let t = 0; t < 60; t++) step(w, b, 0)
    expect(b.y).toBe(16 * C)
    expect(b.crouch).toBe(false)
  })
  test('땅 위 아래 + 점프는 그냥 점프(내려가지 않는다)', () => {
    const w = buildWorld(m, [])
    const b = spawn(m)
    for (let t = 0; t < 5; t++) step(w, b, KEY_D)
    step(w, b, KEY_D | KEY_J)
    expect(b.vy).toBeLessThan(0)
    expect(b.y).toBeLessThan(16 * C)
  })
  test('스프링(위): 밟으면 높이 튄다', () => {
    const w = buildWorld(m, [P('spring', 6, 15)])
    const b = spawn(m)
    b.x = 6 * C + C / 2
    b.y = 13 * C
    b.ground = false
    let top = b.y
    for (let t = 0; t < 120; t++) { step(w, b, 0); top = Math.min(top, b.y) }
    expect((16 * C - top) / C).toBeGreaterThan(5)
  })
  test('무너지는 발판: 밟고 잠시 뒤 사라진다(그 좌석 안에서)', () => {
    const w = buildWorld(m, [P('crumble', 9, 16, 0, 1, 7), P('crumble', 9, 17, 0, 1, 8)])
    // 구덩이 가장자리(9~10칸 16줄)에 놓인 발판 위로 걸어간다
    const b = spawn(m)
    for (let t = 0; t < 50; t++) step(w, b, KEY_R)
    expect(b.crumble[7]).toBeDefined()
    expect(b.end).toBeNull()
    for (let t = 0; t < CRUMBLE_DELAY + 60; t++) step(w, b, 0)
    expect(b.y).toBeGreaterThan(16 * C)
  })
  test('톱: 레일을 왕복한다', () => {
    const w = buildWorld(m, [P('sawrail', 10, 10)])
    const s = w.saws[0]
    expect(sawPos(s, 0)).toEqual([10 * C + C / 2, 10 * C + C / 2])
    expect(sawPos(s, 75)).toEqual([13 * C + C / 2, 10 * C + C / 2])
    expect(sawPos(s, 150)).toEqual(sawPos(s, 0))
  })
  test('대포: 1초 뒤 첫 발, 벽에서 사라짐, 맞으면 범인', () => {
    const w = buildWorld(m, [P('cannon', 7, 12, 1, 3)]) // 아래로
    expect(bulletsAt(w.cannons[0], CANNON_FIRST - 1)).toEqual([])
    expect(bulletsAt(w.cannons[0], CANNON_FIRST).length).toBe(1)
    // 12줄에서 아래로 16줄 땅까지 3칸
    expect(w.cannons[0].max).toBe(3 * C)
    const b = run(w, (t) => (t < 30 ? KEY_R : 0), 400)
    expect(b.end).toMatchObject({ kind: 'dead', by: 3 })
  })
  test('가로 대포 탄은 칸 윗부분으로 날아가 선 사람은 맞고 웅크리면 피한다', () => {
    // 출발(4,15)과 같은 줄 오른쪽에서 왼쪽으로 쏜다
    const w = buildWorld(m, [P('cannon', 12, 15, 2, 3)])
    expect(w.cannons[0].my).toBe(15 * C + 3 * 256)
    const stand = run(w, () => 0, 400)
    expect(stand.end).toMatchObject({ kind: 'dead', by: 3 })
    const duck = run(w, () => KEY_D, 400)
    expect(duck.end).toBeNull()
    expect(duck.crouch).toBe(true)
  })
  test('얼음: 손을 떼면 오래 미끄러진다, 끈끈이는 느리다', () => {
    const slide = (placed: Placed[]) => {
      const w = buildWorld(m, placed)
      const b = spawn(m)
      b.x = 12 * C
      b.y = 12 * C
      for (let t = 0; t < 30; t++) step(w, b, KEY_R)
      const x0 = b.x
      for (let t = 0; t < 20; t++) step(w, b, 0)
      return { run: x0 - 12 * C, coast: b.x - x0 }
    }
    const rock = slide([P('crate', 10, 12, 0, 1, 1), P('crate', 11, 12, 0, 1, 2), P('crate', 12, 12, 0, 1, 3), P('crate', 13, 12, 0, 1, 4), P('crate', 14, 12, 0, 1, 5), P('crate', 15, 12, 0, 1, 6)])
    const ice = slide([P('ice', 10, 12, 0, 1, 1), P('ice', 13, 12, 0, 1, 2)])
    const glue = slide([P('glue', 10, 12, 0, 1, 1), P('glue', 12, 12, 0, 1, 2), P('glue', 14, 12, 0, 1, 3)])
    expect(ice.coast).toBeGreaterThan(rock.coast * 3)
    expect(glue.run).toBeLessThan(rock.run * 0.6)
  })
  test('결정성: 같은 입력 기록이면 여러 번 돌려도 같다', () => {
    const w = buildWorld(m, [P('sawrail', 6, 13), P('cannon', 12, 10, 2), P('spring', 8, 15)])
    const rec = new InputRecorder()
    for (let t = 0; t < 600; t++) rec.push(t % 37 < 20 ? KEY_R : KEY_R | KEY_J)
    expect(replay(w, rec.rle)).toEqual(replay(buildWorld(m, [P('sawrail', 6, 13), P('cannon', 12, 10, 2), P('spring', 8, 15)]), rec.rle))
    expect(H).toBe(20 * 256)
  })
})
