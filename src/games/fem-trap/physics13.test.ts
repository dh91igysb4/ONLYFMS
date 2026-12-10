// v13: 원작에 있던 나머지 사물 15개·시체·줍는 것·맵 장치
import { describe, expect, test } from 'vitest'
import { COLS, ROWS, T_ROCK, type MapDef } from './maps.ts'
import { ITEMS, type Placed } from './items.ts'
import {
  ARROW_FIRST, BEE_COUNT, C, CANNON_FIRST, FIRE_WARN, GLIDER_EVERY, PUMP_PERIOD, gliderWarn, pumpWarn, CART_V, CART_W, CORPSE_TICKS, FLING_X, GLIDER_FIRST, GLIDER_V, GLIDER_W, H, HW, ICICLE_FIRST, InputRecorder,
  BOX_DELAY, JET_FUEL, KEY_J, KEY_L, KEY_R, PLANT_DELAY, PLANT_HIT, PUMP_ON, STONE_FIRST, TIRE_PERIOD, WATCH_TICKS,
  buildWorld, crumbleWear, moverAt, moverLive, pickThere, replayAll, resimulate, spawn, step, stoneWarn, stuckIn, tireSolid, type Body, type World,
} from './physics.ts'

/** 시험용 평지: 20줄부터 땅, 출발 (2, 19), 골 (76, 18) */
function flat(o: Partial<MapDef> = {}, rock: [number, number][] = []): MapDef {
  const tiles = new Uint8Array(COLS * ROWS)
  for (let y = 20; y < ROWS; y++) for (let x = 0; x < COLS; x++) tiles[y * COLS + x] = T_ROCK
  for (const [x, y] of rock) tiles[y * COLS + x] = T_ROCK
  return { id: 'flat', name: '평지', tiles, start: { x: 2, y: 19 }, goal: { x: 76, y: 18 }, noPlace: new Uint8Array(COLS * ROWS), bricks: [], ...o }
}
const P = (item: Placed['item'], x: number, y: number, rot = 0, by = 1, id = 1): Placed => ({ id, item, x, y, rot, by })
const run = (w: World, bitsAt: (t: number) => number, max = 900, b: Body = spawn(w.map)) => {
  while (!b.end && b.t < max) step(w, b, bitsAt(b.t))
  return b
}
const at = (w: World, x: number, y: number, t = 0) => { const b = spawn(w.map); b.x = x; b.y = y; b.t = t; b.wt = t; return b }
const rec = (f: (t: number) => number, n: number) => { const r = new InputRecorder(); for (let t = 0; t < n; t++) r.push(f(t)); return r.rle }

describe('쏘는 사물', () => {
  test('쇠뇌: 화살은 대포 탄보다 먼저·빨리 날아와 곧게 맞힌다', () => {
    const arrow = run(buildWorld(flat(), [P('arrow', 20, 19, 2, 3)]), () => 0)
    const ball = run(buildWorld(flat(), [P('cannon', 20, 19, 2, 3)]), () => 0)
    expect(arrow.end).toMatchObject({ kind: 'dead', by: 3, how: 'arrow' })
    expect(ball.end).toMatchObject({ kind: 'dead', by: 3, how: 'bullet' })
    expect(arrow.end!.t - ARROW_FIRST).toBeLessThan((ball.end!.t - CANNON_FIRST) / 1.5)
  })
  test('발사 예고(v14): 돌팔매·나뭇잎 날리개·물 펌프는 쏘기 직전 FIRE_WARN걸음 동안 예고하고, 쏘는 중에는 예고하지 않는다', () => {
    for (const [warn, fireAt] of [[stoneWarn, STONE_FIRST], [gliderWarn, GLIDER_FIRST], [pumpWarn, PUMP_ON]] as const) {
      expect(warn(fireAt - FIRE_WARN - 1)).toBe(false)
      expect(warn(fireAt - FIRE_WARN)).toBe(true)
      expect(warn(fireAt - 1)).toBe(true)
      expect(warn(fireAt)).toBe(false)
    }
    expect(gliderWarn(GLIDER_FIRST + GLIDER_EVERY - 1)).toBe(true)
    expect(pumpWarn(PUMP_ON + PUMP_PERIOD - 1)).toBe(true)
    expect(pumpWarn(PUMP_ON + 10)).toBe(false)
  })
  test('돌팔매: 떨며 알린 뒤 아주 빠른 돌', () => {
    expect(stoneWarn(0)).toBe(false)
    expect(stoneWarn(STONE_FIRST - 1)).toBe(true)
    const b = run(buildWorld(flat(), [P('sling', 10, 19, 2, 2)]), () => 0)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2, how: 'stone' })
    expect(b.end!.t).toBeGreaterThanOrEqual(STONE_FIRST)
    expect(b.end!.t).toBeLessThan(STONE_FIRST + 25)
  })
})

describe('움직이는 사물', () => {
  test('나뭇잎 날리개: 잎이 앞으로 날아가며 올라탄 몸을 싣고, 막히면 사라진다', () => {
    const w = buildWorld(flat({}, [[12, 10]]), [P('glider', 5, 10)])
    const m = w.movers[0]
    expect(m.kind).toBe('glider')
    expect(moverLive(m, GLIDER_FIRST - 1)).toBe(false)
    expect(moverAt(m, GLIDER_FIRST)[0]).toBe(6 * C)
    expect(moverAt(m, GLIDER_FIRST + 10)[0]).toBe(6 * C + 10 * GLIDER_V)
    // 12번 칸이 바위라 잎 2칸이 11번 칸 끝까지 간다
    expect(m.len).toBe(6 * C - GLIDER_W)
    expect(moverLive(m, GLIDER_FIRST + Math.floor(m.len! / GLIDER_V) + 1)).toBe(false)
    const b = at(w, 7 * C, 10 * C, GLIDER_FIRST)
    for (let i = 0; i < 30; i++) step(w, b, 0)
    expect(b.ground).toBe(true)
    expect(b.x - 7 * C).toBeGreaterThan(15 * GLIDER_V)
  })
  test('프로펠러 발판: 밑 날개에 닿으면 탈락, 윗면은 발판', () => {
    const w = buildWorld(flat(), [P('copter', 1, 17, 0, 4)])
    // 밑에서 뛰어오르면 판자 밑면에 머리를 박기 전에 날개에 닿는다
    const b = at(w, 2 * C + C / 2, 20 * C)
    for (let i = 0; i < 60 && !b.end; i++) step(w, b, KEY_J)
    expect(b.end).toMatchObject({ kind: 'dead', by: 4, how: 'prop' })
    const top = at(w, 2 * C + C / 2, 17 * C - 4 * 256)
    for (let i = 0; i < 40; i++) step(w, top, 0)
    expect(top.end).toBeNull()
    expect(top.ground).toBe(true)
  })
  test('도는 판자: 가로·세로가 번갈아 단단하고, 돌아오는 팔은 몸을 밀어 올리거나 끼우면 탈락', () => {
    const w = buildWorld(flat(), [P('tire', 5, 17)])
    expect([tireSolid(w, 1, 5, 18, 0), tireSolid(w, 1, 6, 17, 0), tireSolid(w, 1, 6, 18, 0)]).toEqual([true, false, true])
    expect([tireSolid(w, 1, 5, 18, TIRE_PERIOD), tireSolid(w, 1, 6, 17, TIRE_PERIOD)]).toEqual([false, true])
    const b = at(w, 5 * C + C / 2, 20 * C, TIRE_PERIOD * 2 - 1)
    step(w, b, 0)
    expect(b.end).toBeNull()
    expect(b.y).toBe(18 * C)
    // 위·왼쪽이 막혔으면(오른쪽은 가운데 칸, 아래는 땅) 끼어 탈락
    const shut = buildWorld(flat(), [P('tire', 5, 17), P('barrel', 5, 16, 0, 2, 2), P('barrel', 4, 18, 0, 2, 3)])
    const c = at(shut, 5 * C + C / 2, 20 * C, TIRE_PERIOD * 2 - 1)
    step(shut, c, 0)
    expect(c.end).toMatchObject({ kind: 'dead', how: 'crush' })
  })
  test('톱니 발판: 윗면은 도는 쪽으로 밀고, 옆면에 매달리면 오르거나 내려간다', () => {
    const cw = buildWorld(flat(), [P('gear', 10, 18, 0)])
    const ccw = buildWorld(flat(), [P('gear', 10, 18, 1)])
    const ride = (w: World) => { const b = at(w, 11 * C, 18 * C); for (let i = 0; i < 20; i++) step(w, b, 0); return b.x - 11 * C }
    expect(ride(cw)).toBeGreaterThan(C / 2)
    expect(ride(ccw)).toBeLessThan(-C / 2)
    // 시계 방향 톱니의 왼쪽 면은 올라가고, 반시계는 내려간다
    const climb = (w: World) => { const b = at(w, 10 * C - HW, 19 * C + 12 * 256); b.ground = false; step(w, b, KEY_R); return b.vy }
    expect(climb(cw)).toBeLessThan(0)
    expect(climb(ccw)).toBeGreaterThan(0)
  })
})

describe('건드리면 움직이는 함정', () => {
  test('깜짝 꽃(v14, 원작식): 둘레 2칸에 오면 깜짝 놀랐다가 앞 2칸을 후려친다, 뒤에서 건드리면 앞만 치고 쉬는 동안 지나갈 수 있다', () => {
    expect(PLANT_DELAY).toBeGreaterThanOrEqual(30)
    const w = buildWorld(flat(), [P('plant', 5, 19, 0, 2)])
    // 앞에 서 있으면 놀란 뒤 맞는다
    const near = run(w, () => 0, 200, at(w, 7 * C + C / 2, 20 * C))
    expect(near.end).toMatchObject({ kind: 'dead', by: 2, how: 'bite' })
    expect(near.end!.t).toBe(PLANT_DELAY + 1)
    // 앞 2칸 밖은 맞지 않는다
    const far = run(w, () => 0, 200, at(w, 8 * C + 2 * 256 + 6 * 256, 20 * C))
    expect(far.end).toBeNull()
    // 뒤(왼쪽)에서 다가가도 놀라지만, 앞으로만 치므로 뒤에 있으면 산다
    const behind = run(w, () => 0, 200, at(w, 4 * C - 6 * 256, 20 * C))
    expect(behind.end).toBeNull()
    expect(behind.trig[1]).toBeDefined()
    // 뒤에서 놀라게 한 뒤 치고 난 쉬는 틈에 넘어가면 산다
    const sneak = at(w, 4 * C - 6 * 256, 20 * C)
    run(w, (t) => (t < PLANT_DELAY + PLANT_HIT + 2 ? 0 : t < PLANT_DELAY + PLANT_HIT + 4 ? KEY_J | KEY_R : KEY_R), PLANT_DELAY + PLANT_HIT + 60, sneak)
    expect(sneak.x).toBeGreaterThan(8 * C)
    expect(sneak.end).toBeNull()
  })
  test('펀치 상자(v14, 원작식): 주먹 쪽을 뺀 양옆 두 면의 발판을 건드리면 주먹이 나가 앞 2칸을 치고, 맞으면 탈락한다', () => {
    expect(ITEMS.boxer.trap).toBe(true)
    // 왼쪽을 치는 상자(돌림 2): 발판은 윗면·밑면
    const w = buildWorld(flat(), [P('boxer', 10, 19, 2, 2)])
    const front = () => at(w, 10 * C - HW, 20 * C)
    // 앞에 서 있기만 하면 아무 일도 없다(앞면은 발판이 아니다)
    const alone = run(w, () => 0, 200, front())
    expect(alone.end).toBeNull()
    // 뒷면(오른쪽)을 건드려도 나가지 않는다
    const back = run(w, () => KEY_L, 200, at(w, 11 * C + HW, 20 * C))
    expect(back.end).toBeNull()
    expect(back.hitAt[1] ?? []).toEqual([])
    // 다른 사람이 윗면 발판을 밟으면 앞에 선 사람이 맞는다(발판 기록은 함께 쓴다)
    const a = front()
    const b = at(w, 10 * C + C / 2, 19 * C)
    b.hitAt = a.hitAt
    for (let t = 0; t < BOX_DELAY + 5 && !a.end; t++) { step(w, a, 0); step(w, b, 0) }
    expect(a.end).toMatchObject({ kind: 'dead', by: 2, how: 'punch' })
    expect(a.end!.t).toBe(BOX_DELAY + 1)
    expect(b.end).toBeNull()
    // 시체는 날아간다
    for (let t = 0; t < 6; t++) step(w, a, 0)
    expect(a.vx).toBeLessThan(-FLING_X / 2)
  })
  test('벌집: 건드리면 벌이 쫓아와 쏜다, 걷기보다 느려서 달아날 수 있다', () => {
    const w = buildWorld(flat(), [P('hive', 8, 19, 0, 3)])
    const stay = run(w, (t) => (t < 50 ? KEY_R : 0), 600)
    expect(stay.end).toMatchObject({ kind: 'dead', by: 3, how: 'bee' })
    const away = run(w, (t) => (t < 50 ? KEY_R : KEY_L), 120)
    expect(away.end).toBeNull()
    expect(away.bees.length).toBe(BEE_COUNT)
  })
  test('벌집(v14): 벌 여섯 마리가 나오고, 한 번 나오면 그 라운드 동안 빈 벌집이라 뒤에 온 사람은 괜찮다', () => {
    expect(BEE_COUNT).toBe(6)
    const w = buildWorld(flat(), [P('hive', 8, 19, 0, 3)])
    // 첫 사람이 건드려 벌이 나온다
    const first = run(w, (t) => (t < 50 ? KEY_R : KEY_L), 60)
    expect(first.bees).toHaveLength(6)
    expect(new Set(first.bees.map((e) => `${e.x},${e.y}`)).size).toBe(6)
    // 같은 기록을 함께 쓰는 둘째 사람은 나중에 건드려도 벌이 없다
    const second = spawn(w.map)
    second.hitAt = first.hitAt
    for (let t = 0; t < 70; t++) step(w, second, 0)
    for (let t = 0; t < 400 && !second.end; t++) step(w, second, second.t < 120 ? KEY_R : 0)
    expect(second.bees).toHaveLength(0)
    expect(second.end).toBeNull()
    // 함께 돌리면: 먼저 닿은 좌석만 벌에 쏘이고, 뒤에 지나간 좌석은 산다
    const go = rec((t) => (t < 300 ? KEY_R : 0), 300)
    const late = rec((t) => (t < 30 ? 0 : KEY_R), 330)
    const [a, b] = replayAll(w, [go, late])
    expect(a).toMatchObject({ end: 'dead' })
    expect(b === null || b.end !== 'dead').toBe(true)
    // 다음 라운드에는 다시 벌이 찬다(주운 것처럼 사라지지 않는다)
    expect(crumbleWear(w, [go, late]).taken.has(1)).toBe(false)
  })
  test('물 펌프: 물줄기는 몸을 밀고, 그 안에서는 뛰지 못한다', () => {
    const w = buildWorld(flat(), [P('pump', 5, 19, 0)])
    const b = at(w, 7 * C, 20 * C, PUMP_ON)
    step(w, b, KEY_J)
    expect(b.wet).toBe(true)
    expect(b.ground).toBe(true)
    expect(b.vx).toBeGreaterThan(0)
    const dry = at(w, 7 * C, 20 * C, 0)
    step(w, dry, KEY_J)
    expect(dry.ground).toBe(false)
  })
})

describe('발판', () => {
  test('구름 발판: 한 번 밟으면 사라지고 다음 라운드에 돌아온다', () => {
    const w = buildWorld(flat({ start: { x: 3, y: 18 } }), [P('cloud', 3, 19, 0, 1, 7)])
    expect(w.hp[7]).toBe(1)
    const b = spawn(w.map)
    for (let i = 0; i < 60; i++) step(w, b, 0)
    expect(b.y).toBe(20 * C)
    expect(crumbleWear(w, [rec(() => 0, 60)])).toEqual({ broken: new Set(), hits: new Map(), taken: new Set() })
  })
  test('나무통: 1×2칸 단단한 통', () => {
    const w = buildWorld(flat(), [P('barrel', 6, 18)])
    const b = run(w, () => KEY_R, 120)
    expect(b.x).toBe(6 * C - HW)
  })
})

describe('줍는 것', () => {
  const coin = flat()
  test('금화: 먼저 지나간 사람이 갖고, 골인하면 결과에 남는다', () => {
    const w = buildWorld(coin, [P('coin', 6, 19, 0, 1, 9)])
    const a = rec(() => KEY_R, 900)
    const b = rec((t) => (t < 40 ? 0 : KEY_R), 900)
    const [ra, rb] = replayAll(w, [a, b])
    expect(ra).toMatchObject({ end: 'goal', coins: [9] })
    expect(rb?.coins).toBeUndefined()
    // 혼자면 늦게 가도 갖는다
    expect(replayAll(w, [b])[0]?.coins).toEqual([9])
  })
  test('금화: 가진 채 죽으면 죽은 칸에 떨어뜨린다', () => {
    const w = buildWorld(coin, [P('coin', 6, 19, 0, 1, 9), P('spikes', 12, 19, 0, 2, 10)])
    const [r] = replayAll(w, [rec(() => KEY_R, 900)])
    expect(r).toMatchObject({ end: 'dead', coins: [9] })
    expect(r?.drop?.[1]).toBe(19)
  })
  test('남이 먼저 주운 소식이 오면 내 몸을 다시 돌려 주운 것을 잃는다', () => {
    const w = buildWorld(coin, [P('jetpack', 6, 19, 0, 1, 9)])
    const mine = rec(() => KEY_R, 60)
    const solo = resimulate(w, mine, {})
    expect(solo.got).toEqual([9])
    const late = resimulate(w, mine, { 9: [3] })
    expect(late.got).toEqual([])
    expect(pickThere(late, 9, 50)).toBe(false)
  })
  test('로켓 배낭: 공중에서 점프를 누르는 동안 위로 오른다', () => {
    const w = buildWorld(coin, [P('jetpack', 4, 19, 0, 1, 9)])
    const high = (bits: (t: number) => number) => { const b = spawn(w.map); let top = b.y; while (b.t < 200) { step(w, b, bits(b.t)); top = Math.min(top, b.y) } return { top, b } }
    const jet = high((t) => (t < 20 ? KEY_R : KEY_J))
    const plain = high((t) => (t < 20 ? 0 : KEY_J))
    expect(jet.b.got).toEqual([9])
    expect(jet.b.jet).toBe(0)
    expect(20 * C - jet.top).toBeGreaterThan(2 * (20 * C - plain.top))
    expect(JET_FUEL).toBeGreaterThan(0)
  })
  test('모래시계: 주운 사람의 세계가 5초 동안 반 속도로 간다', () => {
    const w = buildWorld(coin, [P('watch', 4, 19, 0, 1, 9)])
    const b = spawn(w.map)
    while (b.got.length === 0) step(w, b, KEY_R)
    const t0 = b.t - b.wt
    for (let i = 0; i < WATCH_TICKS + 30; i++) step(w, b, 0)
    expect(b.t - b.wt - t0).toBe(WATCH_TICKS / 2)
  })
})

describe('시체(v13)', () => {
  test('함정에 죽으면 시체가 남아 밀리고, 골에 밀려 들어가면 사후 골인', () => {
    // 출발부터 골까지 오른쪽으로 미는 컨베이어, 가운데 가시
    const m = flat({ start: { x: 2, y: 18 }, goal: { x: 16, y: 17 } })
    const belts = Array.from({ length: 20 }, (_, i) => P('belt', i, 19, 0, 1, 100 + i))
    const w = buildWorld(m, [...belts, P('spikes', 8, 18, 0, 2, 50)])
    const b = run(w, () => 0, 2000)
    expect(b.end).toMatchObject({ kind: 'dead', by: 2, how: 'spike' })
    while (b.corpse > 0) step(w, b, 0)
    expect(b.end).toMatchObject({ kind: 'goal', by: 2, post: true })
    expect(replayAll(w, [[0, 1]])[0]).toMatchObject({ end: 'goal', by: 2, post: true })
  })
  test('시체는 멈추면 끝나고, 물·떨어짐·불에는 남지 않는다', () => {
    const w = buildWorld(flat(), [P('spikes', 6, 19, 0, 2)])
    const b = run(w, () => KEY_R, 300)
    expect(b.end?.how).toBe('spike')
    let n = 0
    while (b.corpse > 0 && n++ < CORPSE_TICKS + 5) step(w, b, 0)
    expect(n).toBeLessThan(120)
    expect(b.ground).toBe(true)
    expect(stuckIn(w, b)).toBe(0)
    const fire = run(buildWorld(flat(), [P('flame', 4, 19, 4, 2)]), () => 0, 300)
    expect(fire.end?.how).toBe('flame')
    expect(fire.corpse).toBe(0)
  })
  test('시체가 끝날 때까지 다시 돌린 결과가 함께 돌린 결과와 같다', () => {
    const m = flat({ start: { x: 2, y: 18 }, goal: { x: 16, y: 17 } })
    const w = buildWorld(m, [...Array.from({ length: 20 }, (_, i) => P('belt', i, 19, 0, 1, 100 + i)), P('spikes', 8, 18, 0, 2, 50)])
    const rle = rec(() => 0, 150)
    const b = resimulate(w, rle, {})
    expect(b.end).toMatchObject({ kind: 'goal', post: true, t: replayAll(w, [rle])[0]!.t })
    // until까지만 돌리면 시체는 아직 움직이는 중
    const mid = resimulate(w, rle, {}, 120)
    expect(mid.t).toBe(120)
    expect(mid.corpse).toBeGreaterThan(0)
  })
})

describe('맵 장치', () => {
  test('고드름: 떨며 알린 뒤 떨어져 밑에 있는 사람을 맞힌다', () => {
    const w = buildWorld(flat({ icicles: [[2, 3], [30, 3]] }), [])
    const b = run(w, () => 0, 400)
    expect(b.end).toMatchObject({ kind: 'dead', by: null, how: 'icicle' })
    expect(b.end!.t).toBeGreaterThan(ICICLE_FIRST)
    expect(w.icicles[0].path.length).toBeGreaterThan(10)
    const away = run(w, () => 0, 400, at(w, 10 * C, 20 * C))
    expect(away.end).toBeNull()
  })
  test('낮은 중력 구역에서는 더 높이 뛴다', () => {
    const top = (w: World) => { const b = spawn(w.map); let y = b.y; for (let i = 0; i < 150; i++) { step(w, b, KEY_J); y = Math.min(y, b.y) } return 20 * C - y }
    const low = top(buildWorld(flat({ low: [0, 0, 20, 19] }), []))
    const normal = top(buildWorld(flat(), []))
    expect(low).toBeGreaterThan(normal * 2)
    expect(normal).toBeGreaterThan(H)
  })
  test('광차: 바닥 줄을 지나가며 치고 간다', () => {
    const w = buildWorld(flat({ cart: { row: 19, every: 600 } }, [[39, 17], [40, 17], [41, 17]]), [])
    const b = run(w, () => 0, 500, at(w, 40 * C, 20 * C))
    expect(b.end).toMatchObject({ kind: 'dead', by: null, how: 'cart' })
    expect(Math.abs(b.end!.t - Math.ceil((40 * C - HW) / CART_V))).toBeLessThanOrEqual(2)
    expect(CART_W).toBe(3 * C)
    // 위로 피하면 산다
    const hop = run(w, () => 0, 500, at(w, 40 * C, 17 * C))
    expect(hop.end).toBeNull()
  })
})
