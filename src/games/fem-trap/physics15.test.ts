// 펨치홀 v15: 모든 면이 단단한 움직이는 판자(밀기·끼임·나뭇잎)와 꿀로 붙이기
import { describe, expect, test } from 'vitest'
import { mapPlaced } from './match.ts'
import { COLS, MAP_IDS, ROWS, T_ROCK, getMap, type MapDef } from './maps.ts'
import { checkPlace, type Placed } from './items.ts'
import {
  C, GLIDER_FIRST, H, KEY_D, KEY_J, KEY_L, KEY_R, KEY_S, MOVER_PERIOD,
  buildWorld, heightOf, moverAt, moverLive, moverRect, replayAll, spawn, step, stuckIn, InputRecorder, type Body, type World,
} from './physics.ts'

const HW = 8 * 256

function flat(): MapDef {
  const tiles = new Uint8Array(COLS * ROWS)
  for (let y = 20; y < ROWS; y++) for (let x = 0; x < COLS; x++) tiles[y * COLS + x] = T_ROCK
  return { id: 'flat', name: '평지', tiles, start: { x: 2, y: 19 }, goal: { x: 76, y: 18 }, noPlace: new Uint8Array(COLS * ROWS), bricks: [] }
}
const P = (item: Placed['item'], x: number, y: number, rot = 0, by = 1, id = 1): Placed => ({ id, item, x, y, rot, by })
const at = (w: World, x: number, y: number, t = 0) => { const b = spawn(w.map); b.x = x; b.y = y; b.t = t; b.wt = t; return b }
/** 살아 있는 몸이 그 몸에게 있는 움직이는 단단한 것과 겹치는가 */
const inSolid = (w: World, b: Body) => w.movers.some((m) => {
  if (!moverLive(m, b.wt, b)) return false
  const r = moverRect(m, b.wt)
  return b.x - HW < r[2] && b.x + HW > r[0] && b.y - heightOf(b) < r[3] && b.y > r[1]
})

describe('판자는 모든 면이 단단하다(v15)', () => {
  test('밑에서 뛰어오르면 판자 밑면에 머리를 박는다', () => {
    const w = buildWorld(flat(), [P('mover', 1, 16, 0)])
    const b = at(w, 2 * C + C / 2, 20 * C)
    let top = b.y
    for (let i = 0; i < 40; i++) { step(w, b, KEY_J); top = Math.min(top, b.y) }
    expect(b.end).toBeNull()
    // 머리(발 - 키)가 판자 밑면(16칸 + 8u)에 닿고 더 오르지 않는다
    expect(top - H).toBe(16 * C + 8 * 256)
  })
  test('회전 발판 판자도 밑에서 막힌다', () => {
    const w = buildWorld(flat(), [P('wheel', 10, 14, 0)])
    const bits = (t: number) => (t % 30 < 20 ? KEY_J : 0) | (t % 90 < 45 ? KEY_R : KEY_L)
    const b = at(w, 10 * C, 20 * C)
    for (let i = 0; i < 600 && !b.end; i++) {
      step(w, b, bits(i))
      expect(inSolid(w, b)).toBe(false)
    }
  })
  test('옆으로 움직이는 판자는 몸을 밀고, 벽 사이에 끼우면 탈락(놓은 사람이 함정 점수)', () => {
    // 판자 끝(4칸)에서 1칸 떨어진 몸: 판자가 오른쪽으로 오며 민다
    const w = buildWorld(flat(), [P('mover', 1, 18, 0, 3)])
    const b = at(w, 5 * C, 20 * C)
    for (let i = 0; i < MOVER_PERIOD / 2; i++) step(w, b, 0)
    expect(b.end).toBeNull()
    expect(b.x - HW).toBe(moverRect(w.movers[0], b.wt)[2])
    expect(b.x - HW).toBe(8 * C)
    // 오른쪽에 나무통이 있으면 끼인다
    const shut = buildWorld(flat(), [P('mover', 1, 18, 0, 3), P('barrel', 7, 18, 0, 2, 2)])
    const c = at(shut, 6 * C, 20 * C)
    for (let i = 0; i < MOVER_PERIOD / 2 && !c.end; i++) step(shut, c, 0)
    expect(c.end).toMatchObject({ kind: 'dead', how: 'crush', by: 3 })
  })
  test('내려오는 판자는 밑에 선 몸을 땅에 끼운다', () => {
    const w = buildWorld(flat(), [P('mover', 1, 15, 1, 4)])
    const b = at(w, 2 * C + C / 2, 20 * C)
    for (let i = 0; i < MOVER_PERIOD / 2 && !b.end; i++) step(w, b, 0)
    expect(b.end).toMatchObject({ kind: 'dead', how: 'crush', by: 4 })
  })
  test('올라오는 판자에 탄 몸을 천장에 끼운다', () => {
    const m = flat()
    for (let x = 0; x < COLS; x++) m.tiles[13 * COLS + x] = T_ROCK
    const w = buildWorld(m, [P('mover', 1, 19, 3, 5)])
    const b = at(w, 2 * C + C / 2, 19 * C)
    for (let i = 0; i < MOVER_PERIOD / 2 && !b.end; i++) step(w, b, 0)
    expect(b.end).toMatchObject({ kind: 'dead', how: 'crush', by: 5 })
  })
  test('위아래로 움직이는 판자 위에서 웅크렸다 일어설 때도 판자를 본다', () => {
    const w = buildWorld(flat(), [P('mover', 1, 18, 0)])
    const b = at(w, 0.6 * C, 20 * C)
    b.crouch = true
    // 판자가 머리 위(키 1칸 반)에 있는 동안은 일어서지 못한다
    step(w, b, KEY_D)
    step(w, b, 0)
    expect(b.crouch).toBe(false)
    const u = at(w, 2 * C + C / 2, 20 * C)
    u.crouch = true
    step(w, u, 0)
    expect(u.crouch).toBe(true)
  })
})

describe('나뭇잎은 몸에 막히면 그 몸에게서 사라진다(v15, 원작 종이비행기)', () => {
  test('앞에 선 몸을 밀지 않고 사라지고, 다른 몸에게는 그대로 날아간다', () => {
    const w = buildWorld(flat(), [P('glider', 5, 19, 0)])
    const leaf = w.movers.find((m) => m.kind === 'glider')!
    const b = at(w, 8 * C, 20 * C)
    for (let i = 0; i < GLIDER_FIRST + 20; i++) step(w, b, 0)
    expect(b.end).toBeNull()
    expect(b.x).toBe(8 * C)
    expect(moverLive(leaf, b.wt)).toBe(true)
    expect(moverLive(leaf, b.wt, b)).toBe(false)
    // 다음 나뭇잎은 다시 나온다
    expect(moverLive(leaf, GLIDER_FIRST + 150 + 1, b)).toBe(true)
  })
  test('윗면에 올라타면 싣고 간다', () => {
    const w = buildWorld(flat(), [P('glider', 5, 17, 0)])
    const leaf = w.movers.find((m) => m.kind === 'glider')!
    const b = at(w, 7 * C, 17 * C, GLIDER_FIRST + 2)
    b.y = moverAt(leaf, GLIDER_FIRST + 3)[1] - 32
    b.ground = false
    step(w, b, 0)
    expect(b.ride).toBe(leaf.key)
    const x0 = b.x
    for (let i = 0; i < 10; i++) step(w, b, 0)
    expect(b.ride).toBe(leaf.key)
    expect(b.x).toBeGreaterThan(x0)
  })
})

describe('꿀(v15)', () => {
  test('꿀은 칸을 차지하지 않고 붙는 블록·움직이는 발판 위에만 덧칠한다', () => {
    const map = flat()
    const base = [P('crate', 10, 19, 0, 1, 1), P('mover', 20, 12, 0, 1, 2)]
    expect(checkPlace(map, base, 'honey', 10, 19, 0).ok).toBe(true)
    expect(checkPlace(map, base, 'honey', 21, 12, 0).ok).toBe(true)
    // 빈 곳·바닥 돌·함정 위에는 못 칠한다
    expect(checkPlace(map, base, 'honey', 12, 19, 0)).toEqual({ ok: false, reason: 'float' })
    expect(checkPlace(map, base, 'honey', 12, 21, 0)).toEqual({ ok: false, reason: 'float' })
    expect(checkPlace(map, [P('spring', 12, 19)], 'honey', 12, 19, 0)).toEqual({ ok: false, reason: 'float' })
    // 한 칸에 꿀은 하나
    const honeyed = [...base, P('honey', 10, 19, 0, 1, 3)]
    expect(checkPlace(map, honeyed, 'honey', 10, 19, 0)).toEqual({ ok: false, reason: 'overlap' })
    // 꿀 칸은 비어 있지 않다(블록이 그대로 있다): 블록은 못 겹치고, 꿀 옆 칸은 그대로 쓸 수 있다
    expect(checkPlace(map, honeyed, 'crate', 10, 19, 0)).toEqual({ ok: false, reason: 'overlap' })
    expect(checkPlace(map, honeyed, 'crate', 11, 19, 0).ok).toBe(true)
    // 물리도 꿀 칸에 따로 칸을 만들지 않는다(밑 블록 그대로)
    const w0 = buildWorld(map, [P('crate', 10, 19, 0, 1, 1)])
    const w1 = buildWorld(map, honeyed)
    expect(w1.kind[19 * COLS + 10]).toBe(w0.kind[19 * COLS + 10])
    expect(w1.carry.size).toBe(0)
  })
  test('꿀을 칠한 칸과 그 상하좌우 칸의 것이 붙고, 발판에 이어지면 함께 움직인다', () => {
    const placed = [
      P('mover', 5, 12, 0, 1, 1), P('crate', 8, 12, 0, 2, 2), P('crate', 9, 12, 0, 2, 3), P('crate', 10, 12, 0, 2, 4), P('crate', 4, 12, 0, 2, 5),
      P('honey', 8, 12, 0, 1, 6),
    ]
    const w = buildWorld(flat(), placed)
    // 꿀 칸의 상자(2)와 그 옆 상자(3)·발판이 붙는다. 꿀에서 두 칸 떨어진 상자(4)와 꿀 없이 발판에 닿은 상자(5)는 붙지 않는다
    expect([...w.carry.keys()].sort()).toEqual([2, 3, 6])
    expect(w.kind[12 * COLS + 8]).toBe(w.kind[11 * COLS + 8])
    expect(w.kind[12 * COLS + 10]).not.toBe(w.kind[11 * COLS + 10])
    const host = w.movers.find((m) => m.kind === 'line')!
    const crate = w.movers.find((m) => m.kind === 'cell' && m.id === 3)!
    for (const t of [0, 40, 75, 150, 220]) {
      expect(moverAt(crate, t)[0] - moverAt(host, t)[0]).toBe(4 * C)
      expect(moverAt(crate, t)[1]).toBe(12 * C)
    }
  })
  test('판자 칸에 칠하면 판자 밑 블록이 매달리고, 꿀끼리 이어지면 덩어리도 이어진다', () => {
    const w = buildWorld(flat(), [
      P('mover', 5, 12, 0, 1, 1), P('crate', 6, 13, 0, 1, 2), P('crate', 6, 14, 0, 1, 3), P('crate', 6, 15, 0, 1, 4),
      P('honey', 6, 12, 0, 1, 5), P('honey', 6, 14, 0, 1, 6),
    ])
    // 꿀 5: 판자·상자 2, 꿀 6: 상자 2·3·4 → 모두 한 덩어리
    expect([...w.carry.keys()].sort()).toEqual([2, 3, 4, 5, 6])
    expect(w.strands).toHaveLength(1)
    // 꿀이 없으면 판자 밑 상자는 그대로
    const w2 = buildWorld(flat(), [P('mover', 5, 12, 0, 1, 1), P('crate', 6, 13, 0, 1, 2)])
    expect(w2.carry.size).toBe(0)
  })
  test('꿀로 붙은 블록에 올라탄 몸도 함께 옮겨지고, 꿀은 미끄러짐·느려짐이 없다', () => {
    const w = buildWorld(flat(), [P('mover', 5, 12, 0, 1, 1), P('crate', 6, 11, 0, 1, 2), P('honey', 6, 11, 0, 1, 3)])
    const crate = w.movers.find((m) => m.kind === 'cell' && m.id === 2)!
    const b = at(w, 6 * C + C / 2, 11 * C - 32)
    b.ground = false
    step(w, b, 0)
    expect(b.ride).toBe(crate.key)
    const off = b.x - moverAt(crate, b.wt)[0]
    for (let i = 0; i < 100; i++) step(w, b, 0)
    expect(b.ride).toBe(crate.key)
    expect(b.x - moverAt(crate, b.wt)[0]).toBe(off)
    // 꿀을 칠한 상자 위를 걸어도 보통 상자처럼 빠르다
    const w2 = buildWorld(flat(), [P('crate', 10, 19, 0, 1, 1), P('crate', 11, 19, 0, 1, 2), P('crate', 12, 19, 0, 1, 3), P('honey', 11, 19, 0, 1, 4)])
    const g2 = at(w2, 10 * C + C / 2, 19 * C)
    g2.ground = true
    let top = 0
    for (let i = 0; i < 20; i++) { step(w2, g2, KEY_R); top = Math.max(top, g2.vx) }
    expect(top).toBeGreaterThan(960 / 2)
  })
  test('붙은 블록에 끼여도 탈락하고, 점수는 그 블록을 놓은 사람', () => {
    const w = buildWorld(flat(), [P('mover', 1, 13, 1, 1, 1), P('crate', 2, 14, 0, 3, 2), P('honey', 2, 14, 0, 1, 3)])
    const b = at(w, 2 * C + C / 2, 20 * C)
    for (let i = 0; i < MOVER_PERIOD / 2 && !b.end; i++) step(w, b, 0)
    expect(b.end).toMatchObject({ kind: 'dead', how: 'crush', by: 3 })
  })
})

describe('끼임 없음(v15)', () => {
  test('무작위로 놓은 움직이는 사물·꿀 사이를 달려도 산 몸은 칸에도 판자에도 끼지 않는다', () => {
    const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
    const pool: Placed['item'][] = ['mover', 'mover', 'wheel', 'copter', 'glider', 'honey', 'honey', 'honey', 'crate', 'plank', 'barrel', 'ice', 'belt', 'hay']
    for (let seed = 1; seed <= 80; seed++) {
      const r = rng(seed)
      const id = MAP_IDS[seed % MAP_IDS.length]
      const map = getMap(id)
      const placed: Placed[] = [...mapPlaced(id)]
      let nid = 100
      for (let i = 0; i < 400 && placed.length < 40; i++) {
        const it = pool[Math.floor(r() * pool.length)]
        const x = Math.floor(r() * 24)
        const y = Math.floor(r() * 24)
        const rot = Math.floor(r() * 4)
        const c = checkPlace(map, placed, it, x, y, rot)
        if (c.ok) placed.push({ id: nid++, item: it, x, y, rot, by: 0 })
      }
      const w = buildWorld(map, placed)
      for (let k = 0; k < 3; k++) {
        const b = spawn(map)
        let bits = KEY_R
        for (let t = 0; t < 900 && (!b.end || b.corpse > 0); t++) {
          if (r() < 0.08) bits = (r() < 0.6 ? KEY_R : r() < 0.5 ? KEY_L : 0) | (r() < 0.5 ? KEY_J : 0) | (r() < 0.1 ? KEY_D : 0) | (r() < 0.3 ? KEY_S : 0)
          step(w, b, bits)
          if (stuckIn(w, b) !== 0) throw new Error(`칸에 끼임: seed ${seed} t ${t}`)
          if (!b.end && !b.inside && inSolid(w, b)) throw new Error(`판자에 끼임: seed ${seed} t ${t} (${b.x}, ${b.y})`)
        }
      }
    }
  })
  test('같은 입력은 같은 결과(결정적)', () => {
    const w = buildWorld(flat(), [P('mover', 6, 18, 0, 1, 1), P('crate', 9, 18, 0, 1, 2), P('honey', 9, 18, 0, 1, 3), P('wheel', 20, 15, 1, 2, 4), P('glider', 30, 19, 0, 1, 5)])
    const rec = new InputRecorder()
    for (let t = 0; t < 900; t++) rec.push((t % 50 < 35 ? KEY_R : 0) | (t % 40 < 8 ? KEY_J : 0))
    expect(replayAll(w, [rec.rle, rec.rle])).toEqual(replayAll(w, [rec.rle, rec.rle]))
  })
})
