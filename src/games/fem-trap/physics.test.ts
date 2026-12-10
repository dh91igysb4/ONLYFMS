import { describe, expect, test } from 'vitest'
import { botRun } from './bot.ts'
import { mapPlaced } from './match.ts'
import { COLS, MAP_IDS, getMap } from './maps.ts'
import { ITEMS, ITEM_IDS, isBomb, itemCells, type Placed } from './items.ts'
import {
  crumbleWear,
  ACC_AIR, ACC_GROUND, AIR_MAX, C, CANNON_FIRST, FALL_MAX, GLUE_JUMP_V, SPRING_SIDE_VX, SPRING_SIDE_VY, replayAll, resimulate, CRUMBLE_DELAY, DOOR_PERIOD, DOOR_SHUT, FLAME_OFF, FLAME_ON, FLIP_PERIOD, GRAV, H, HC, HW, InputRecorder,
  JUMP_V, KEY_D, KEY_J, KEY_L, KEY_R, KEY_S, KEY_X, LAUNCH_HOLD, LAUNCH_VX, LAUNCH_VY, RUN_MAX, WALK_MAX, PORTAL_OPEN, PORTAL_PERIOD, RUN_TICKS, SPIN_R, SPRING_V, TRIG_DELAY,
  flameDir, holePull, HOLE_PULL, WALLJUMP_VX, WALLJUMP_VY, WIND_DOWN, WIND_H, WIND_UP, WIND_UP_MAX, WIND_VX_MAX, WRECK_L, HOLE_R, buildWorld, bulletsAt, launcherLoaded, doorShut, flameOn, heightOf, isin, isqrt, replay, sawPos, spawn, spinPos, step,
  validRle, wreckPos, flipRect, flipSide, sawRail, type World, moverAt, stuckIn, MOVER_LEN, MOVER_PERIOD, WHEEL_R, WHEEL_W,
} from './physics.ts'
import { checkPlace } from './items.ts'

const run = (w: World, bitsAt: (t: number) => number, max = 600) => {
  const b = spawn(w.map)
  while (!b.end && b.t < max) step(w, b, bitsAt(b.t))
  return b
}
/** 같은 걸음 규칙(속도에 중력을 더한 뒤 움직인다)으로 v의 최고 높이 */
const apex = (v: number, g: number) => { let vy = -v; let y = 0; let top = 0; while (vy < 0) { vy += g; y += vy; top = Math.min(top, y) } return -top }

describe('기본 맵', () => {
  for (const id of MAP_IDS) {
    test(`${id}: 사물 없이 길 찾기로 골인하고, 기록을 다시 돌리면 같은 결과`, () => {
      const w = buildWorld(getMap(id), mapPlaced(id))
      const { rle, body } = botRun(w)
      expect(body.end?.kind).toBe('goal')
      expect(replay(w, rle)).toEqual({ end: body.end?.kind, t: body.end?.t, by: body.end?.by })
    })
    test(`${id}: 가로 80칸, 출발·골은 배치 금지, 출발 칸 위는 비어 있다`, () => {
      const m = getMap(id)
      expect(COLS).toBe(80)
      expect(m.noPlace[m.start.y * COLS + m.start.x]).toBe(1)
      expect(m.noPlace[m.goal.y * COLS + m.goal.x]).toBe(1)
      expect(m.noPlace[(m.goal.y + 1) * COLS + m.goal.x + 1]).toBe(1)
      expect(m.tiles[(m.start.y + 1) * COLS + m.start.x]).toBe(1)
      expect(m.tiles[m.start.y * COLS + m.start.x]).toBe(0)
      expect(m.tiles[(m.start.y - 1) * COLS + m.start.x]).toBe(0)
    })
  }
  test('결정성 고정값: 길 찾기 골인 걸음 수', () => {
    const got = MAP_IDS.map((id) => replay(buildWorld(getMap(id), mapPlaced(id)), botRun(buildWorld(getMap(id), mapPlaced(id))).rle).t)
    expect(got).toMatchInlineSnapshot(`
      [
        580,
        504,
        636,
        596,
        476,
        584,
        553,
        553,
        549,
      ]
    `)
  })
})

describe('몸과 움직임', () => {
  const w = buildWorld(getMap('quarry'), [])
  test('키 1.8칸, 웅크리면 1칸', () => {
    expect(H).toBe(Math.round(1.8 * 24) * 256)
    expect(HC).toBe(C)
  })
  test('중력은 v5(115)의 0.6배, 점프·끈끈이 점프·벽 점프·옆 스프링 높이는 v5와 같다(±0.5%)', () => {
    expect(GRAV).toBe(Math.round(115 * 0.6))
    for (const [now, v5] of [[JUMP_V, 2167], [GLUE_JUMP_V, 1532], [WALLJUMP_VY, 1819], [SPRING_SIDE_VY, 1418]]) {
      expect(Math.abs(apex(now, GRAV) / apex(v5, 115) - 1)).toBeLessThan(0.005)
    }
    // 같은 높이를 더 천천히: 점프 체공이 v5보다 길다
    const air = (v: number, g: number) => { let vy = -v; let y = 0; let t = 0; do { vy += g; y += vy; t++ } while (y < 0); return t }
    expect(air(JUMP_V, GRAV)).toBeGreaterThan(air(2167, 115) * 1.25)
  })
  test('스프링(위) 높이는 v5(3125)의 60%(±0.5%), 점프보다는 높다. 옆 스프링 가로 속도는 그대로', () => {
    expect(Math.abs(apex(SPRING_V, GRAV) / apex(3125, 115) - 0.6)).toBeLessThan(0.005)
    expect(apex(SPRING_V, GRAV)).toBeGreaterThan(apex(JUMP_V, GRAV))
    expect(SPRING_SIDE_VX).toBe(3125)
  })
  test('낙하 최고 속도는 v6(1536)의 1.3배', () => {
    expect(FALL_MAX).toBe(Math.round(1536 * 1.3))
    const b = spawn(w.map)
    b.y = 0
    b.ground = false
    let top = 0
    for (let t = 0; t < 60 && !b.ground; t++) { step(w, b, 0); top = Math.max(top, b.vy) }
    expect(top).toBe(FALL_MAX)
  })
  test('좌우 가속은 v5(땅 110·공중 60)의 1.5배', () => {
    expect([ACC_GROUND, ACC_AIR]).toEqual([165, 90])
    const b = spawn(w.map)
    step(w, b, KEY_R)
    expect(b.vx).toBe(ACC_GROUND)
    const a = spawn(w.map)
    a.y -= 4 * C
    a.ground = false
    step(w, a, KEY_R)
    expect(a.vx).toBe(ACC_AIR)
  })
  test('가만히 서 있으면 그대로', () => {
    const b = run(w, () => 0, 120)
    const s = spawn(w.map)
    expect([b.x, b.y, b.ground]).toEqual([s.x, s.y, true])
  })
  test('걷기·공중 좌우 최고 속도는 v3(640)의 1.5배', () => {
    expect([WALK_MAX, AIR_MAX]).toEqual([960, 960])
    const b = spawn(w.map)
    for (let t = 0; t < 30; t++) step(w, b, KEY_R)
    expect(b.vx).toBe(WALK_MAX)
    let air = 0
    step(w, b, KEY_R | KEY_J)
    for (let t = 0; t < 40 && !b.ground; t++) { step(w, b, KEY_R | KEY_J); air = Math.max(air, b.vx) }
    expect(air).toBe(AIR_MAX)
    // 땅에 내리면 몇 걸음 안에 걷기 속도로
    const land = spawn(w.map)
    land.vx = RUN_MAX
    for (let t = 0; t < 4; t++) step(w, land, KEY_R)
    expect(land.ground).toBe(true)
    expect(land.vx).toBe(WALK_MAX)
  })
  test('Shift 달리기는 걷기의 1.15배, 떼면 걷기 속도로', () => {
    expect(RUN_MAX).toBe(1104)
    const b = spawn(w.map)
    for (let t = 0; t < 20; t++) step(w, b, KEY_R | KEY_S)
    expect(b.vx).toBe(RUN_MAX)
    // 달리며 뛰면 Shift를 누르는 동안 공중에서도 달리기 속도
    const j = spawn(w.map)
    for (let t = 0; t < 20; t++) step(w, j, KEY_R | KEY_S)
    for (let t = 0; t < 10; t++) step(w, j, KEY_R | KEY_S | KEY_J)
    expect(j.ground).toBe(false)
    expect(j.vx).toBe(RUN_MAX)
    for (let t = 0; t < 4; t++) step(w, b, KEY_R)
    expect(b.vx).toBe(WALK_MAX)
  })
  test('점프 높이는 3칸 남짓, 짧게 누르면 낮다', () => {
    const peak = (holdTicks: number) => {
      const b = spawn(w.map)
      let top = b.y
      for (let t = 0; t < 90; t++) { step(w, b, t < holdTicks ? KEY_J : 0); top = Math.min(top, b.y) }
      return (spawn(w.map).y - top) / C
    }
    expect(peak(60)).toBeGreaterThan(3)
    expect(peak(60)).toBeLessThan(3.3)
    expect(peak(3)).toBeLessThan(1.8)
  })
  test('웅크리면 키가 1칸으로 줄고 움직이지 못한다, 떼면 일어선다', () => {
    const low = run(w, () => KEY_R | KEY_D, 50)
    expect(low.crouch).toBe(true)
    expect(heightOf(low)).toBe(HC)
    expect(low.x).toBe(spawn(w.map).x)
    // 달리다가 웅크리면 곧 멈춘다
    const b = spawn(w.map)
    for (let t = 0; t < 20; t++) step(w, b, KEY_R)
    for (let t = 0; t < 10; t++) step(w, b, KEY_R | KEY_D)
    expect(b.vx).toBe(0)
    step(w, b, 0)
    expect(b.crouch).toBe(false)
    expect(heightOf(b)).toBe(H)
  })
  test('웅크린 채 머리 위가 막히면 기어 나온다(갇히지 않는다)', () => {
    // 출발 칸 바로 위(14줄)에 상자 셋: 선 키로는 들어갈 수 없는 1칸 틈
    const low = buildWorld(w.map, [3, 4, 5].map((x, i) => ({ id: i + 1, item: 'crate' as const, x, y: 14, rot: 0, by: 1 })))
    const b = spawn(w.map)
    b.crouch = true
    for (let t = 0; t < 120 && b.x < 6 * C + HW; t++) step(low, b, KEY_R)
    expect(b.x).toBeGreaterThanOrEqual(6 * C + HW)
    for (let t = 0; t < 5; t++) step(low, b, 0)
    expect(b.crouch).toBe(false)
  })
  test('공중에서는 아래 키로 웅크리지 않는다', () => {
    const b = spawn(w.map)
    step(w, b, KEY_J)
    for (let t = 0; t < 5; t++) step(w, b, KEY_J | KEY_D)
    expect(b.ground).toBe(false)
    expect(b.crouch).toBe(false)
  })
  test('벽 점프: 수평에서 65°(±0.5°)로 튀어나가고 높이는 계산과 같다', () => {
    expect(Math.abs((Math.atan2(WALLJUMP_VY, WALLJUMP_VX) * 180) / Math.PI - 65)).toBeLessThan(0.5)
    // 상자로 세운 벽(7칸, 11~15줄)의 왼쪽 면에 붙어 공중에 있다가 점프
    const wall = buildWorld(w.map, [11, 12, 13, 14, 15].map((y, i) => ({ id: i + 1, item: 'crate' as const, x: 7, y, rot: 0, by: 1 })))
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
    expect(b.vx).toBe(-WALLJUMP_VX)
    for (let t = 0; t < 60; t++) { step(wall, b, KEY_J); top = Math.min(top, b.y) }
    expect(y0 - top).toBe(apex(WALLJUMP_VY, GRAV))
  })
  test('왼쪽으로 걸으면 바위 턱(0~2칸)에 막힌다', () => {
    const b = run(w, () => KEY_L, 200)
    expect(b.x).toBe(3 * C + HW)
  })
  test('구덩이에 떨어지면 탈락', () => {
    const b = run(w, () => KEY_R)
    expect(b.end).toMatchObject({ kind: 'dead', by: null, how: 'fall' })
  })
  test('기권 키: 그 자리에서 탈락', () => {
    const b = run(w, (t) => (t < 30 ? KEY_R : KEY_X))
    expect(b.end).toMatchObject({ kind: 'dead', by: null, how: 'quit', t: 31 })
  })
  test('기록기: 같은 비트는 묶는다', () => {
    const r = new InputRecorder()
    for (const x of [2, 2, 2, 6, 6, 0]) r.push(x)
    expect(r.rle).toEqual([2, 3, 6, 2, 0, 1])
    expect(r.length).toBe(6)
    expect(validRle(r.rle)).toBe(true)
    expect(validRle([KEY_X, 1])).toBe(true)
    expect(validRle([KEY_S | KEY_X, 1])).toBe(true)
    expect(validRle([64, 1])).toBe(false)
    expect(validRle([1, 0])).toBe(false)
    expect(validRle([1, RUN_TICKS + 1])).toBe(false)
  })
  test('정수 사인·제곱근', () => {
    expect([isin(0), isin(64), isin(128), isin(192), isin(256)]).toEqual([0, 1024, 0, -1024, 0])
    expect([isqrt(0), isqrt(15), isqrt(16), isqrt(17), isqrt(2 ** 40)]).toEqual([0, 3, 4, 4, 2 ** 20])
  })
})

describe('사물', () => {
  const m = getMap('quarry')
  const P = (item: Placed['item'], x: number, y: number, rot = 0, by = 1, id = 1): Placed => ({ id, item, x, y, rot, by })
  // 출발 칸 (4,15), 땅 윗면 16줄(0~11칸), 12~14칸은 바닥까지 구덩이
  test('가시: 닿으면 놓은 사람이 범인', () => {
    const b = run(buildWorld(m, [P('spikes', 7, 15, 0, 2)]), () => KEY_R)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2, how: 'spike' })
  })
  test('나무 상자는 벽, 점프로 올라선다', () => {
    const w = buildWorld(m, [P('crate', 7, 15)])
    expect(run(w, () => KEY_R, 120).x).toBe(7 * C - HW)
    // 공중이 빠르고 오래 떠 있어서(v6) 오른쪽을 일찍 떼야 상자 위에 내린다
    expect(run(w, (t) => (t < 8 ? KEY_R : 0) | (t < 30 ? KEY_J : 0), 60).y).toBeLessThanOrEqual(15 * C)
  })
  test('긴 판은 가로로 놓아도 단단하다(아래에서 머리를 박고, 옆에서 막힌다)', () => {
    const above = buildWorld(m, [P('plank', 3, 12)])
    let top = Infinity
    const b = spawn(m)
    for (let t = 0; t < 60; t++) { step(above, b, KEY_J); top = Math.min(top, b.y) }
    expect(top).toBe(13 * C + H)
    expect(run(buildWorld(m, [P('plank', 7, 15)]), () => KEY_R, 120).x).toBe(7 * C - HW)
  })
  test('스프링(위): 밟으면 약 4칸 튄다(점프를 눌러도 같다)', () => {
    const w = buildWorld(m, [P('spring', 6, 15)])
    for (const keys of [0, KEY_J]) {
      const b = spawn(m)
      b.x = 6 * C + C / 2
      b.y = 13 * C
      b.ground = false
      let top = b.y
      for (let t = 0; t < 120; t++) { step(w, b, keys); top = Math.min(top, b.y) }
      expect(15 * C - top).toBe(apex(SPRING_V, GRAV))
      expect(Math.round((15 * C - top) / C)).toBe(4)
    }
  })
  test('무너지는 발판은 세 번 밟혀야 무너진다(v12)', () => {
    const w = buildWorld(m, [P('crumble', 12, 16, 0, 1, 7)])
    const b = spawn(m)
    while (b.x < 12 * C + C / 2 + 4 * 256) step(w, b, KEY_R)
    // 올라선 채로 있으면 한 번으로만 센다
    for (let t = 0; t < 120; t++) step(w, b, 0)
    expect(b.hitAt[7]?.length).toBe(1)
    expect(b.crumble[7]).toBeUndefined()
    expect(b.ground).toBe(true)
    // 제자리에서 뛰어 다시 디딜 때마다 한 번씩
    const hop = () => { step(w, b, KEY_J); for (let t = 0; t < 120; t++) step(w, b, 0) }
    hop()
    expect(b.hitAt[7]?.length).toBe(2)
    expect(b.crumble[7]).toBeUndefined()
    expect(b.y).toBe(16 * C)
    step(w, b, KEY_J)
    for (let t = 0; t < 200 && b.crumble[7] === undefined; t++) step(w, b, 0)
    expect(b.hitAt[7]?.length).toBe(3)
    expect(b.crumble[7]).toBe(b.hitAt[7][2])
    for (let t = 0; t < CRUMBLE_DELAY + 60 && !b.end; t++) step(w, b, 0)
    expect(b.y).toBeGreaterThan(16 * C)
  })
  test('지난 라운드까지 밟힌 수(hits)만큼 덜 버틴다(v12)', () => {
    const w = buildWorld(m, [{ ...P('crumble', 12, 16, 0, 1, 7), hits: 1 }, P('crumble', 20, 16, 0, 1, 8)])
    expect(w.hp).toEqual({ 7: 2, 8: 3 })
    const rec = (f: (t: number) => number, n: number) => { const r = new InputRecorder(); for (let t = 0; t < n; t++) r.push(f(t)); return r.rle }
    const a = rec((t) => (t < 50 ? KEY_R : 0), 200)
    expect(crumbleWear(w, [a, null])).toEqual({ broken: new Set(), taken: new Set(), hits: new Map([[7, 1]]) })
    // 둘이 한 번씩 밟으면 남은 두 번이 차서 부서진다
    const b = rec((t) => (t >= 90 && t < 140 ? KEY_R : 0), 300)
    expect(crumbleWear(w, [a, b])).toEqual({ broken: new Set([7]), taken: new Set(), hits: new Map() })
  })
  test('무너지는 발판: 마지막으로 밟히고 잠시 뒤 사라진다(그 좌석 안에서)', () => {
    const w = buildWorld(m, [{ ...P('crumble', 12, 16, 0, 1, 7), hits: 2 }])
    const b = spawn(m)
    while (b.x < 12 * C + C / 2 + 4 * 256) step(w, b, KEY_R)
    expect(b.crumble[7]).toBeDefined()
    expect(b.end).toBeNull()
    for (let t = 0; t < CRUMBLE_DELAY + 60 && !b.end; t++) step(w, b, 0)
    expect(b.y).toBeGreaterThan(16 * C)
  })
  test('톱: 레일을 왕복한다', () => {
    const s = buildWorld(m, [P('sawrail', 10, 10)]).saws[0]
    expect(sawPos(s, 0)).toEqual([10 * C + C / 2, 10 * C + C / 2])
    expect(sawPos(s, 75)).toEqual([13 * C + C / 2, 10 * C + C / 2])
    expect(sawPos(s, 150)).toEqual(sawPos(s, 0))
  })
  test('대포: 1초 뒤 첫 발, 땅에서 사라짐, 맞으면 범인', () => {
    const w = buildWorld(m, [P('cannon', 7, 12, 1, 3)]) // 아래로
    expect(bulletsAt(w.cannons[0], CANNON_FIRST - 1)).toEqual([])
    expect(bulletsAt(w.cannons[0], CANNON_FIRST).length).toBe(1)
    expect(w.cannons[0].max).toBe(3 * C)
    expect(run(w, (t) => (t < 21 ? KEY_R : 0), 400).end).toMatchObject({ kind: 'dead', by: 3, how: 'bullet' })
  })
  test('대포 탄은 소용돌이 쪽으로 휘고, 가운데에 닿으면 사라진다', () => {
    const straight = buildWorld(m, [P('cannon', 2, 8, 0, 3)]).cannons[0]
    const at = (c: { path: Int32Array }, k: number) => [c.path[2 * k], c.path[2 * k + 1]]
    // 곧장 가운데로: 소용돌이 가운데에서 사라진다
    const hit = buildWorld(m, [P('cannon', 2, 8, 0, 3), P('hole', 8, 8, 0, 2, 2)]).cannons[0]
    const n = hit.path.length / 2
    expect(n).toBeLessThan(straight.path.length / 2)
    const [ex, ey] = at(hit, n - 1)
    expect(Math.hypot(ex - (8 * C + C / 2), ey - (8 * C + C / 2))).toBeLessThan(C)
    // 두 칸 아래를 지나면: 소용돌이 쪽(아래)으로 크게 휜다
    const bent = buildWorld(m, [P('cannon', 2, 8, 0, 3), P('hole', 8, 10, 0, 2, 2)]).cannons[0]
    expect(at(bent, 45)[1]).toBeGreaterThan(straight.my + C)
    // 끌어당김 거리 밖이면 곧게 난다
    const far = buildWorld(m, [P('cannon', 2, 8, 0, 3), P('hole', 8, 8 + 1 + HOLE_R / C, 0, 2, 2)]).cannons[0]
    expect(Array.from(far.path)).toEqual(Array.from(straight.path))
  })
  test('대포 탄은 캐논에 닿으면 기다리지 않고 캐논 방향으로 다시 날아간다(v12)', () => {
    const w = buildWorld(m, [P('cannon', 2, 9, 0, 3), P('launcher', 7, 8, 0, 1, 2)])
    const c = w.cannons[0]
    expect(c.caps.length).toBe(1)
    const [lid, k0, k1] = c.caps[0]
    expect(lid).toBe(2)
    expect(k1 - k0).toBe(1)
    // 들어가기 직전에는 오른쪽으로 곧게, 바로 다음 걸음부터 캐논 위에서 오른쪽 위로
    const [[x0, y0]] = bulletsAt(c, CANNON_FIRST + k0 - 1)
    expect(y0).toBe(c.my)
    expect(x0).toBeLessThan(7 * C)
    const [[x1, y1]] = bulletsAt(c, CANNON_FIRST + k1)
    expect(y1).toBeLessThan(8 * C)
    const [[x2, y2]] = bulletsAt(c, CANNON_FIRST + k1 + 2)
    expect(x2).toBeGreaterThan(x1)
    expect(y2).toBeLessThan(y1)
    expect(launcherLoaded(w, 2, CANNON_FIRST + k1 + 1)).toBe(false)
  })
  test('땅에서 둘째 칸으로 나는 가로 대포 탄은 선 사람은 맞고 웅크리면 피한다', () => {
    const w = buildWorld(m, [P('cannon', 12, 14, 2, 3)])
    expect(w.cannons[0].my).toBe(14 * C + C / 2)
    expect(run(w, () => 0, 400).end).toMatchObject({ kind: 'dead', by: 3 })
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
      for (let t = 0; t < 40; t++) step(w, b, 0)
      return { run: x0 - 12 * C, coast: b.x - x0 }
    }
    const rock = slide([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map((x, i) => P('crate', x, 12, 0, 1, i + 1)))
    const ice = slide([10, 13, 16, 19].map((x, i) => P('ice', x, 12, 0, 1, i + 1)))
    const glue = slide([10, 12, 14, 16, 18, 20].map((x, i) => P('glue', x, 12, 0, 1, i + 1)))
    expect(ice.coast).toBeGreaterThan(rock.coast * 3)
    expect(glue.run).toBeLessThan(rock.run * 0.6)
  })
  test('가시 공: 공중에 떠 있어도 닿으면 탈락', () => {
    expect(run(buildWorld(m, [P('spikeball', 7, 14, 0, 2)]), () => KEY_R).end).toMatchObject({ kind: 'dead', by: 2, how: 'ball' })
  })
  test('뒤집개 가시: 가시가 위일 때 올라서면 탈락, 아래로 뒤집힌 동안은 발판', () => {
    const w = buildWorld(m, [P('flipper', 7, 15, 0, 2)])
    const on = (t0: number) => { const b = spawn(m); b.x = 7 * C + C / 2; b.y = 15 * C; b.t = t0; b.wt = t0; step(w, b, 0); return b }
    expect(on(0).end).toMatchObject({ kind: 'dead', by: 2, how: 'flip' })
    expect(on(FLIP_PERIOD).end).toBeNull()
    expect(run(w, () => KEY_R, 120).x).toBe(7 * C - HW)
  })
  test('화염 분사기: 켜진 동안 3칸 안에 닿으면 탈락', () => {
    expect([flameOn(0), flameOn(FLAME_ON), flameOn(FLAME_OFF - 1), flameOn(FLAME_OFF)]).toEqual([false, true, true, false])
    const w = buildWorld(m, [P('flame', 9, 15, 4, 2)]) // 왼쪽으로 6~8칸
    expect(w.flames[0].len).toBe(3)
    const b = run(w, (t) => (t < 25 ? KEY_R : 0), 300)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2, how: 'flame' })
    expect(b.end!.t).toBeGreaterThanOrEqual(FLAME_ON)
  })
  test('화염 분사기: 45° 단위 8방향, 대각선 불꽃도 3칸까지 닿고 단단한 칸에서 멈춘다', () => {
    expect(ITEMS.flame.rots).toBe(8)
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(flameDir)).toEqual([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]])
    // 오른쪽 아래로(5,12) → (6,13)(7,14)(8,15)
    const w = buildWorld(m, [P('flame', 5, 12, 1, 2)])
    expect(w.flames[0].len).toBe(3)
    const stand = (x: number) => { const b = spawn(m); b.x = x; for (let t = 0; t < FLAME_ON + 5 && !b.end; t++) step(w, b, 0); return b }
    expect(stand(8 * C + C / 2).end).toMatchObject({ kind: 'dead', by: 2, how: 'flame' })
    expect(stand(10 * C + C / 2).end).toBeNull()
    // 둘째 칸에 상자가 있으면 한 칸만
    expect(buildWorld(m, [P('flame', 5, 12, 1, 2), P('crate', 7, 14, 0, 1, 2)]).flames[0].len).toBe(1)
  })
  test('회전 톱: 가운데에서 2칸 떨어진 날이 돈다, 가운데 위에 웅크리면 맞지 않는다', () => {
    const s = buildWorld(m, [P('spinsaw', 20, 10)]).spins[0]
    expect(spinPos(s, 0)).toEqual([20 * C + C / 2 + SPIN_R, 10 * C + C / 2])
    const w = buildWorld(m, [P('spinsaw', 7, 15, 0, 2)])
    const hub = (bits: number) => { const b = spawn(m); b.x = 7 * C + C / 2; b.y = 15 * C; for (let t = 0; t < 400 && !b.end; t++) step(w, b, bits); return b }
    expect(hub(0).end).toMatchObject({ kind: 'dead', by: 2, how: 'spin' })
    expect(hub(KEY_D).end).toBeNull()
  })
  test('소용돌이 끌어당김(v14): 가운데 힘은 그대로, 거리에 따라 덜 줄고(1 − (d/R)²), 끝에서 0', () => {
    expect(holePull(0)).toBe(HOLE_PULL)
    expect(HOLE_PULL).toBe(170)
    expect(holePull(HOLE_R)).toBe(0)
    // 칸마다(반지름 4칸): 170 → 159 → 127 → 74 → 0 (v13 곧은 감소: 170 → 127 → 85 → 42 → 0)
    expect([0, 1, 2, 3, 4].map((k) => holePull(k * C))).toEqual([170, 159, 127, 74, 0])
    for (let d = 0; d < HOLE_R; d += 256) expect(holePull(d)).toBeGreaterThanOrEqual(Math.trunc((HOLE_PULL * (HOLE_R - d)) / HOLE_R))
  })
  test('소용돌이: 위에서 떨어지면 빨려 들어가 탈락', () => {
    const w = buildWorld(m, [P('hole', 20, 10, 0, 2)])
    const b = spawn(m)
    b.x = 21 * C
    b.y = 8 * C
    b.ground = false
    for (let t = 0; t < 120 && !b.end; t++) step(w, b, 0)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2, how: 'hole' })
  })
  test('선풍기: 맞바람이면 느리게 걷고, 위로 부는 바람은 떠받친다', () => {
    expect([WIND_H, WIND_VX_MAX, WIND_UP, WIND_UP_MAX]).toEqual([100, 1100, 200, 1200].map((v) => v * 2))
    expect(WIND_DOWN).toBe(WIND_UP)
    const plain = run(buildWorld(m, []), () => KEY_R, 40).x
    const windy = run(buildWorld(m, [P('fan', 11, 14, 2)]), () => KEY_R, 40).x
    expect(windy).toBeLessThan(plain - 4 * 256)
    const w = buildWorld(m, [P('fan', 13, 21, 3)])
    expect(w.fans[0].len).toBe(6)
    const b = spawn(m)
    b.x = 13 * C + C / 2
    b.y = 18 * C
    b.ground = false
    let minVy = 0
    for (let t = 0; t < 60 && !b.end; t++) { step(w, b, 0); minVy = Math.min(minVy, b.vy) }
    expect(minVy).toBeLessThan(0)
  })
  test('선풍기는 2칸(v6): 칸마다 바람 줄, 두 줄에 걸쳐도 한 번만 민다', () => {
    expect(itemCells('fan', 0)).toEqual([[0, 0], [0, 1]])
    expect(itemCells('fan', 3)).toEqual([[0, 0], [1, 0]])
    // 오른쪽으로 부는 선풍기(9, 13~14줄), 아래 줄 앞(11, 14)은 상자로 막는다
    const w = buildWorld(m, [P('fan', 9, 13, 0, 1, 1), P('crate', 11, 14, 0, 1, 2)])
    expect(w.fans.map((f) => [f.x, f.y, f.len])).toEqual([[9, 13, 6], [9, 14, 1]])
    // 두 줄 사이에 떠 있는 몸: 한 걸음에 WIND_H만큼만 밀린다
    const b = spawn(m)
    b.x = 10 * C + C / 2
    b.y = 14 * C + C / 2
    b.ground = false
    step(w, b, 0)
    expect(b.vx).toBe(WIND_H)
  })
  test('아래로 부는 선풍기 밑에서는 한 칸도 뛰어오르지 못한다(v12)', () => {
    const b0 = spawn(m)
    const cx = Math.floor(b0.x / C)
    const cy = Math.floor(b0.y / C)
    const w = buildWorld(m, [P('fan', cx - 1, cy - 6, 1, 1)])
    const b = spawn(m)
    let top = b.y
    for (let t = 0; t < 30; t++) step(w, b, 0)
    for (let t = 0; t < 120; t++) { step(w, b, t < 40 ? KEY_J : 0); top = Math.min(top, b.y) }
    expect(b0.y - top).toBeGreaterThan(0)
    expect(b0.y - top).toBeLessThan(C / 2)
  })
  test('ㄱ자 철골은 3×3(v6)', () => {
    expect(itemCells('beam', 0)).toEqual([[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]])
    expect(itemCells('beam', 1)).toEqual([[2, 0], [2, 1], [2, 2], [1, 2], [0, 2]])
  })
  test('무너지는 발판은 함께 쓴다(v6): 앞사람이 밟아 무너지면 뒷사람도 떨어진다', () => {
    const w = buildWorld(m, [{ ...P('crumble', 12, 16, 0, 1, 7), hits: 2 }, P('crate', 14, 16, 0, 1, 8)])
    const rec = (f: (t: number) => number, n: number) => { const r = new InputRecorder(); for (let t = 0; t < n; t++) r.push(f(t)); return r.rle }
    // 앞사람: 발판 위에 서 있다가 함께 떨어진다. 뒷사람: 한참 뒤에 지나가 건너편에 선다
    const a = rec((t) => (t < 50 ? KEY_R : 0), 200)
    const b = rec((t) => (t >= 90 && t < 150 ? KEY_R : 0), 400)
    expect(replay(w, b).end).toBe('time')
    const both = replayAll(w, [a, b])
    expect(both[0]).toEqual(replay(w, a))
    expect(both[1]?.end).toBe('dead')
    // 달리지 않은 좌석은 null, 순서를 바꿔도 같은 결과
    expect(replayAll(w, [null, b, a])).toEqual([null, both[1], both[0]])
    // 내 화면: 앞사람이 밟은 걸음을 알면 혼자 다시 돌려도 같다
    const body = spawn(m)
    for (let t = 0; t < 200 && !body.end; t++) step(w, body, t < 50 ? KEY_R : 0)
    const tA = body.crumble[7]
    expect(tA).toBeGreaterThan(0)
    const mine = resimulate(w, b, { 7: [tA] })
    expect(mine.end).toMatchObject({ kind: 'dead', t: both[1]?.t })
  })
  test('순간이동 문: 짝 문 바닥으로 옮겨진다, 닫혀 있거나 짝이 없으면 그냥 지나간다', () => {
    const two = [P('portal', 7, 14, 0, 1, 1), P('portal', 33, 8, 0, 2, 2)]
    const b = run(buildWorld(m, two), () => KEY_R, 40)
    expect(Math.abs(b.x - (33 * C + C / 2))).toBeLessThan(2 * C)
    expect(b.y).toBeLessThanOrEqual(10 * C)
    const one = run(buildWorld(m, [two[0]]), () => KEY_R, 40)
    expect(one.x).toBeGreaterThan(7 * C)
    expect(one.y).toBe(16 * C)
    const shut = spawn(m)
    shut.t = PORTAL_OPEN
    shut.wt = PORTAL_OPEN
    const w = buildWorld(m, two)
    for (let i = 0; i < 40; i++) step(w, shut, KEY_R)
    expect(shut.t).toBeLessThan(PORTAL_PERIOD)
    expect(shut.y).toBe(16 * C)
  })
  test('여닫이 문: 닫힌 동안 막고, 열리면 지나간다, 닫히는 문에 끼면 탈락', () => {
    expect([doorShut(0), doorShut(DOOR_SHUT - 1), doorShut(DOOR_SHUT), doorShut(DOOR_PERIOD)]).toEqual([true, true, false, true])
    const w = buildWorld(m, [P('door', 7, 14, 0, 2)])
    expect(run(w, () => KEY_R, 60).x).toBe(7 * C - HW)
    const b = spawn(m)
    b.x = 7 * C + C / 2
    b.t = DOOR_SHUT
    for (let t = 0; t < DOOR_PERIOD && !b.end; t++) step(w, b, 0)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2, how: 'door' })
  })
  test('캐논(2×2칸): 닿으면 들어갔다가 오른쪽 위로 45°로 튀어나간다. 속력은 v6(1332, 2895)와 같다(v14)', () => {
    expect(LAUNCH_VX).toBe(LAUNCH_VY)
    expect(Math.abs(Math.hypot(LAUNCH_VX, LAUNCH_VY) / Math.hypot(1332, 2895) - 1)).toBeLessThan(0.001)
    const w = buildWorld(m, [P('launcher', 8, 14)])
    const b = spawn(m)
    let t0 = -1
    for (let t = 0; t < 200 && !b.end; t++) { step(w, b, KEY_R); if (b.inside && t0 < 0) t0 = b.t }
    expect(t0).toBeGreaterThan(0)
    const c = spawn(m)
    for (let t = 0; t < t0 + LAUNCH_HOLD + 1; t++) step(w, c, KEY_R)
    expect(c.inside).toBeNull()
    expect(c.vx).toBeGreaterThan(0)
    expect(c.vy).toBeLessThan(0)
    // 2×2칸 가운데에서 나간다
    expect(c.x - c.vx).toBe(9 * C)
  })
  test('숨은 가시: 밟고 서 있으면 잠시 뒤 솟아 탈락, 지나가면 산다', () => {
    const w = buildWorld(m, [P('trigger', 6, 16, 0, 2), P('trigger', 7, 16, 0, 2, 2)])
    const stop = spawn(m)
    while (stop.x < 6 * C + C / 2) step(w, stop, KEY_R)
    for (let t = 0; t < TRIG_DELAY + 10 && !stop.end; t++) step(w, stop, 0)
    expect(stop.end).toMatchObject({ kind: 'dead', by: 2, how: 'trig' })
    const pass = spawn(m)
    for (let t = 0; t < 40 && !pass.end; t++) step(w, pass, KEY_R)
    expect(pass.end).toBeNull()
  })
  test('한쪽 문은 대포 탄도 정한 쪽으로만 지나간다(v12)', () => {
    // 오른쪽으로 쏘는 대포 앞에 → 문과 ← 문
    const far = (rot: number) => {
      const c = buildWorld(m, [P('cannon', 2, 9, 0, 3), P('gate', 8, 8, rot, 1, 2)]).cannons[0]
      let mx = 0
      for (let i = 0; i < c.path.length; i += 2) mx = Math.max(mx, c.path[i])
      return mx
    }
    expect(far(0)).toBeGreaterThan(12 * C)
    expect(far(2)).toBeLessThan(9 * C)
  })
  test('한쪽 문: 정한 쪽으로만 지나간다', () => {
    const right = buildWorld(m, [P('gate', 7, 14, 0)])
    expect(run(right, () => KEY_R, 60).x).toBeGreaterThan(8 * C)
    const left = buildWorld(m, [P('gate', 7, 14, 2)])
    expect(run(left, () => KEY_R, 60).x).toBe(7 * C - HW)
  })
  test('계단: 걸어서 한 칸씩 올라간다', () => {
    const w = buildWorld(m, [P('stairs', 6, 13)]) // 6~8칸, 13~15줄
    const b = spawn(m)
    for (let t = 0; t < 120 && b.x < 8 * C + C / 2; t++) step(w, b, KEY_R)
    expect(b.x).toBeGreaterThanOrEqual(8 * C + C / 2)
    expect(b.y).toBe(13 * C)
    expect(b.ground).toBe(true)
    const back = buildWorld(m, [P('stairs', 6, 13, 1)]) // 왼쪽으로 오르는 계단은 오른쪽으로 걸으면 벽
    expect(run(back, () => KEY_R, 90).x).toBe(6 * C - HW)
  })
  test('쇠공 추: 받침 아래 3칸에서 흔들린다, 닿으면 탈락', () => {
    const k = buildWorld(m, [P('wrecking', 20, 5)]).wrecks[0]
    expect(wreckPos(k, 0)).toEqual([20 * C + C / 2, 5 * C + C / 2 + WRECK_L])
    expect(wreckPos(k, 40)[0]).toBeGreaterThan(22 * C)
    const w = buildWorld(m, [P('wrecking', 5, 12, 0, 2)])
    expect(run(w, () => 0, 400).end).toMatchObject({ kind: 'dead', by: 2, how: 'wreck' })
  })
  test('결정성: 같은 입력 기록이면 여러 번 돌려도 같다', () => {
    const mk = () => buildWorld(m, [P('sawrail', 6, 13, 0, 1, 1), P('cannon', 12, 10, 2, 1, 2), P('spring', 8, 15, 0, 1, 3), P('hole', 9, 11, 0, 1, 4), P('spinsaw', 10, 12, 0, 1, 5)])
    const rec = new InputRecorder()
    for (let t = 0; t < 600; t++) rec.push(t % 37 < 20 ? KEY_R : KEY_R | KEY_J)
    expect(replay(mk(), rec.rle)).toEqual(replay(mk(), rec.rle))
  })
})

describe('사물 4방향 돌리기(v9)', () => {
  const m = getMap('quarry')
  const P = (item: Placed['item'], x: number, y: number, rot = 0, by = 1, id = 1): Placed => ({ id, item, x, y, rot, by })
  test('상자에서 나오는 모양 있는 사물은 4방향(화염은 8방향), 대칭인 것만 1', () => {
    const one = Object.entries(ITEMS).filter(([, d]) => d.rots === 1).map(([id]) => id).sort()
    expect(one).toEqual(['bomb', 'brick', 'coin', 'crate', 'hay', 'hive', 'hole', 'honey', 'jetpack', 'megabomb', 'spikeball', 'tnt', 'watch'])
    expect(ITEMS.flame.rots).toBe(8)
    expect(itemCells('scaffold', 1)).toEqual([[0, 0], [0, 2]])
    expect(itemCells('portal', 1)).toEqual([[1, 0], [0, 0]])
    expect(itemCells('stairs', 1).sort()).toEqual(itemCells('stairs', 0).map(([x, y]) => [2 - x, y]).sort())
  })
  test('가시 줄: 돌림이 향하는 쪽이고 등 뒤가 붙을 곳이어야 한다', () => {
    expect(checkPlace(m, [], 'spikes', 9, 15, 0)).toEqual({ ok: true, dir: 0 })
    expect(checkPlace(m, [], 'spikes', 9, 15, 2)).toEqual({ ok: false, reason: 'float' })
    expect(checkPlace(m, [P('crate', 9, 13)], 'spikes', 9, 14, 2)).toEqual({ ok: true, dir: 2 })
  })
  test('눕힌 한쪽 문: 위로만이면 밑에서 뚫고 올라가 올라선다, 아래로만이면 밑에서 막힌다', () => {
    const jump = (rot: number) => {
      const w = buildWorld(m, [P('gate', 6, 14, rot)])
      const b = spawn(m)
      b.x = 7 * C
      for (let t = 0; t < 150 && !b.end; t++) step(w, b, t < 12 ? KEY_J : 0)
      return b
    }
    const up = jump(3)
    expect(up.y).toBe(14 * C)
    expect(up.ground).toBe(true)
    expect(jump(1).y).toBe(16 * C)
  })
  test('캐논 아래로: 밑으로 나와 내려가고, 밑이 막혔으면 옆으로, 옆도 막혔으면 위로 나간다', () => {
    const fire = (y: number) => {
      const w = buildWorld(m, [P('launcher', 8, y, 1)])
      const b = spawn(m)
      b.inside = { id: 1, t: 0, dir: 1 }
      b.x = 9 * C
      b.y = y * C
      for (let i = 0; i < LAUNCH_HOLD; i++) step(w, b, 0)
      return b
    }
    const down = fire(10)
    expect(down.inside).toBeNull()
    expect(down.vy).toBeGreaterThan(0)
    expect(down.vx).toBeGreaterThan(0)
    expect(down.y).toBe(12 * C + H)
    // 밑이 막혔으면(v11) 바라보는 옆으로 나와 그대로 아래로 날아간다
    const side = fire(14)
    expect(side.vy).toBeGreaterThan(0)
    expect(side.vx).toBeGreaterThan(0)
    expect(side.x).toBe(10 * C + HW)
    expect(side.y).toBe(16 * C)
    // 밑도 옆도 막혔을 때만 위로
    const w = buildWorld(m, [P('launcher', 8, 14, 1), P('crate', 10, 15, 0, 1, 2)])
    const b = spawn(m)
    b.inside = { id: 1, t: 0, dir: 1 }
    b.x = 9 * C
    b.y = 14 * C
    for (let i = 0; i < LAUNCH_HOLD; i++) step(w, b, 0)
    expect(b.vy).toBeLessThan(0)
    expect(stuckIn(w, b)).toBe(0)
  })
  test('숨은 가시 옆으로: 그 면에 닿아 있으면 잠시 뒤 솟아 탈락', () => {
    const w = buildWorld(m, [P('trigger', 8, 15, 3, 2)])
    const b = run(w, () => KEY_R, 200)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2, how: 'trig' })
  })
  test('톱날 레일·회전 톱·쇠공 추·뒤집개: 돌림 2·3은 반대쪽에서 시작한다', () => {
    expect(sawRail(5, 5, 2)).toEqual({ x0: 8 * C + C / 2, y0: 5 * C + C / 2, dx: -3 * C, dy: 0 })
    expect(sawRail(5, 5, 3)).toEqual({ x0: 5 * C + C / 2, y0: 8 * C + C / 2, dx: 0, dy: -3 * C })
    expect(sawPos({ ...sawRail(5, 5, 2), by: 0 }, 0)).toEqual([8 * C + C / 2, 5 * C + C / 2])
    expect(spinPos({ x: 5, y: 5, dir: 2 }, 0)).toEqual([5 * C + C / 2 - SPIN_R, 5 * C + C / 2])
    expect(wreckPos({ x: 5, y: 5, dir: 2 }, 0)[1]).toBe(5 * C + C / 2 - WRECK_L)
    let t1 = 0
    while (flipSide(t1) === flipSide(0)) t1++
    const f = (dir: number) => ({ id: 1, x: 5, y: 5, by: 0, dir, len: 0 })
    expect(flipRect(f(2), 0)).toEqual(flipRect(f(0), t1))
    expect(flipRect(f(3), 0)).toEqual(flipRect(f(1), t1))
  })
  test('눕힌 순간이동 문: 들어가면 짝 문으로', () => {
    const w = buildWorld(m, [P('portal', 6, 15, 1, 1, 1), P('portal', 33, 8, 0, 2, 2)])
    const b = run(w, () => KEY_R, 40)
    expect(Math.abs(b.x - (33 * C + C / 2))).toBeLessThan(2 * C)
  })
})


describe('움직이는 발판(v10)', () => {
  const m = getMap('quarry')
  const P = (item: Placed['item'], x: number, y: number, rot = 0, id = 1): Placed => ({ id, item, x, y, rot, by: 1 })
  const drop = (_w: World, x: number, y: number) => {
    const b = spawn(m)
    b.x = x
    b.y = y
    b.ground = false
    return b
  }
  test('칸에 자리를 차지하지 않고 판자는 늘 가로', () => {
    expect(itemCells('mover', 1)).toEqual([[0, 0], [1, 0], [2, 0]])
    const w = buildWorld(m, [P('mover', 6, 12), P('wheel', 20, 8, 0, 2)])
    expect(w.movers.length).toBe(5)
    expect(w.map.tiles[12 * COLS + 6]).toBe(m.tiles[12 * COLS + 6])
  })
  test('위로 내려앉으면 올라타고 가로로 함께 움직인다', () => {
    const w = buildWorld(m, [P('mover', 6, 12, 0)])
    const mv = w.movers[0]
    const b = drop(w, 7 * C + C / 2, 10 * C)
    while (!b.ground) step(w, b, 0)
    expect(b.ride).toBe(mv.key)
    expect(b.y).toBe(moverAt(mv, b.t)[1])
    const off = b.x - moverAt(mv, b.t)[0]
    for (let i = 0; i < 200; i++) step(w, b, 0)
    expect(b.ground).toBe(true)
    expect(b.x - moverAt(mv, b.t)[0]).toBe(off)
    expect(b.y).toBe(12 * C)
  })
  test('위아래로 움직이는 발판도 태워 오르내린다', () => {
    const w = buildWorld(m, [P('mover', 6, 13, 3)])
    const mv = w.movers[0]
    const b = drop(w, 7 * C + C / 2, 11 * C)
    while (!b.ground) step(w, b, 0)
    let top = b.y
    for (let i = 0; i < MOVER_PERIOD; i++) {
      step(w, b, 0)
      expect(b.ride).toBe(mv.key)
      expect(b.y).toBe(moverAt(mv, b.t)[1])
      top = Math.min(top, b.y)
    }
    expect(top).toBe((13 - MOVER_LEN) * C)
  })
  test('올라탄 채로 점프하면 떨어져 나가고, 밑과 옆에서는 막힌다(v15)', () => {
    const w = buildWorld(m, [P('mover', 6, 12, 0)])
    const b = drop(w, 7 * C + C / 2, 10 * C)
    while (!b.ground) step(w, b, 0)
    step(w, b, KEY_J)
    expect(b.vy).toBeLessThan(0)
    expect(b.ride).toBe(-1)
    // 바닥에서 걸어가면 발판 옆면에 막힌다(발판 밑은 키보다 2u 낮다)
    const w2 = buildWorld(m, [P('mover', 6, 14, 0)])
    const g = drop(w2, 4 * C, 16 * C)
    for (let i = 0; i < 60; i++) step(w2, g, KEY_R)
    expect(g.end).toBeNull()
    expect(g.x + 8 * 256).toBe(moverAt(w2.movers[0], g.wt)[0])
    expect(g.y).toBe(16 * C)
  })
  test('회전 발판: 판자 넷이 수평으로 돌고 올라탄 사람을 옮긴다', () => {
    const w = buildWorld(m, [P('wheel', 20, 8, 0)])
    expect(new Set(w.movers.map((q) => q.key)).size).toBe(4)
    const right = w.movers.find((q) => q.k === 0)!
    const [l0, t0] = moverAt(right, 0)
    expect(t0).toBe(8 * C + C / 2)
    expect(l0 + WHEEL_W / 2).toBe(20 * C + C / 2 + WHEEL_R)
    // 맨 위 판자(돌림 1·3 = 반시계, 굴대 위 판자는 k=3)
    const b = drop(w, 20 * C + C / 2, 4 * C)
    while (!b.ground && b.t < 200) step(w, b, 0)
    expect(b.ground).toBe(true)
    const q = w.movers.find((x) => x.key === b.ride)!
    const off = b.x - moverAt(q, b.t)[0]
    for (let i = 0; i < 40; i++) step(w, b, 0)
    expect(b.ride).toBe(q.key)
    expect(b.x - moverAt(q, b.t)[0]).toBe(off)
    expect(b.y).toBe(moverAt(q, b.t)[1])
  })
  test('같은 입력은 같은 결과(결정적)', () => {
    const w = buildWorld(m, [P('mover', 6, 14, 0), P('wheel', 14, 11, 1, 2)])
    const bits = (t: number) => (t % 50 < 30 ? KEY_R : 0) | (t % 40 === 5 ? KEY_J : 0)
    const a = run(w, bits, 500)
    const c = run(w, bits, 500)
    expect([a.x, a.y, a.vx, a.vy]).toEqual([c.x, c.y, c.vx, c.vy])
  })
})

describe('끼임 없음(v11)', () => {
  const m = getMap('quarry')
  const P = (item: Placed['item'], x: number, y: number, rot = 0, id = 1): Placed => ({ id, item, x, y, rot, by: 1 })
  test('눕힌 순간이동 문으로 나올 때 위가 막혔으면 밑으로 나오고, 밑도 막혔으면 타지 않는다', () => {
    const go = (extra: Placed[]) => {
      const w = buildWorld(m, [P('portal', 5, 14, 0, 1), P('portal', 20, 6, 1, 2), ...extra])
      const b = spawn(m)
      b.x = 3 * C + C / 2
      b.y = 16 * C
      for (let i = 0; i < 60 && b.x < 15 * C; i++) step(w, b, KEY_R)
      return [w, b] as const
    }
    const [w0, open] = go([])
    expect(open.x).toBeGreaterThan(15 * C)
    expect(stuckIn(w0, open)).toBe(0)
    // 문 위 두 칸을 막으면 머리를 문 윗변에 맞춰 밑으로
    const [w1, low] = go([P('crate', 20, 5, 0, 3), P('crate', 21, 5, 0, 4)])
    expect(low.x).toBeGreaterThan(15 * C)
    expect(stuckIn(w1, low)).toBe(0)
    // 위아래가 다 막혔으면 그대로 지나간다
    const [, none] = go([P('crate', 20, 5, 0, 3), P('crate', 21, 5, 0, 4), P('crate', 20, 7, 0, 5), P('crate', 21, 7, 0, 6)])
    expect(none.x).toBeLessThan(15 * C)
  })
  test('캐논에 벽을 타다 들어가도 미끄러짐 속도 제한이 남지 않는다', () => {
    const w = buildWorld(m, [P('launcher', 8, 6, 1)])
    const b = spawn(m)
    b.inside = { id: 1, t: 0, dir: 1 }
    b.slide = true
    b.x = 9 * C
    b.y = 6 * C
    for (let i = 0; i < LAUNCH_HOLD + 2; i++) step(w, b, KEY_L)
    expect(b.vy).toBe(FALL_MAX)
  })
  test('무작위 사물·입력으로 달려도 단단한 칸에 끼지 않는다(닫히는 문·이어진 캐논 제외)', () => {
    const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
    for (let seed = 1; seed <= 150; seed++) {
      const r = rng(seed)
      const id = MAP_IDS[seed % MAP_IDS.length]
      const map = getMap(id)
      const placed: Placed[] = [...mapPlaced(id)]
      let nid = 100
      for (let i = 0; i < 300 && placed.length < 50; i++) {
        const it = ITEM_IDS[Math.floor(r() * ITEM_IDS.length)]
        if (isBomb(it) || it === 'door' || (it === 'launcher' && placed.some((p) => p.item === 'launcher'))) continue
        const x = Math.floor(r() * 30)
        const y = Math.floor(r() * 24)
        const rot = Math.floor(r() * ITEMS[it].rots)
        const c = checkPlace(map, placed, it, x, y, rot)
        if (c.ok) placed.push({ id: nid++, item: it, x, y, rot, by: 0, ...(c.dir !== undefined ? { dir: c.dir } : {}) })
      }
      const w = buildWorld(map, placed)
      for (let k = 0; k < 3; k++) {
        const b = spawn(map)
        let bits = KEY_R
        // 시체(v13)도 끝날 때까지 본다
        for (let t = 0; t < 900 && (!b.end || b.corpse > 0); t++) {
          if (r() < 0.08) bits = (r() < 0.7 ? KEY_R : r() < 0.5 ? KEY_L : 0) | (r() < 0.5 ? KEY_J : 0) | (r() < 0.1 ? KEY_D : 0) | (r() < 0.3 ? KEY_S : 0)
          step(w, b, bits)
          if (stuckIn(w, b) !== 0) throw new Error(`끼임: seed ${seed} t ${t} (${b.x}, ${b.y}) ${b.end ? 'corpse' : ''}`)
        }
      }
    }
  })
})
