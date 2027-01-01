import { describe, expect, test } from 'vitest'
import { checkPlace, type ItemId, type Placed } from './items.ts'
import { getMap, MAP_IDS } from './maps.ts'
import { apply, initMatch } from './match.ts'
import {
  C, HZ, KEY_J, KEY_L, KEY_R, KEY_X, RUN_TICKS, START_GUARD_TICKS,
  buildWorld, replay, replayAll, resimulate, spawn, step,
} from './physics.ts'

const quarry = getMap('quarry')
const item = (item: ItemId, x: number, y: number, rot: number, id = 1): Placed => ({ item, x, y, rot, id, by: 1 })

describe('펨치홀 출발 보호', () => {
  test.each(MAP_IDS)('%s에서 출발 직후 확정 탈락하던 배치를 막는다', id => {
    const m = getMap(id)
    const { x, y } = m.start
    for (const p of [
      item('wrecking', x + 3, y, 1), item('wrecking', x, y - 4, 0),
      item('wheel', x + 3, y, 3), item('hole', x + 3, y, 0),
      item('fan', 0, y - 1, 0), item('mover', x - 2, y - 4, 1), item('copter', x - 1, y - 4, 1),
    ]) expect(checkPlace(m, [], p.item, p.x, p.y, p.rot).ok, p.item).toBe(false)
    // 방장이 이전 규칙의 쇠공 추 위치를 보내도 놓이지 않는다.
    const st = initMatch({ seats: 3, map: id, goal: 50, seed: 1, at: 0 })
    st.phase = 'place'
    st.hand[0] = 'wrecking'
    const r = apply(st, { t: 'place', seq: st.seq + 1, seat: 0, x: x + 3, y, rot: 1 })
    expect(r.ok).toBe(false)
    expect(r.state.placed).toEqual(st.placed)
    expect(checkPlace(m, [], 'bomb', x, y, 0).ok).toBe(true)
  })

  test('발판이 들어오는 방향과 회전 범위, 꿀로 붙는 사물까지 고려한다', () => {
    for (const kind of ['mover', 'copter'] as const) {
      expect(checkPlace(quarry, [], kind, 11, 15, 2)).toEqual({ ok: false, reason: 'noplace' })
      expect(checkPlace(quarry, [], kind, 11, 15, 0).ok).toBe(true)
      expect(checkPlace(quarry, [], kind, 3, 9, 1).ok).toBe(false)
      // 수로 맵에서는 바닥과 같은 높이의 발판이 첫 점프 착지 때 몸을 끌고 갔다.
      expect(checkPlace(getMap('canal'), [], kind, 8, 14, 2)).toEqual({ ok: false, reason: 'noplace' })
    }
    expect(checkPlace(quarry, [], 'wheel', 10, 15, 0).ok).toBe(false)
    // 첫 점프 때 몸이 점선에 걸쳐도 내려오는 판자나 날아오는 나뭇잎에 부딪히지 않는다.
    expect(checkPlace(quarry, [], 'mover', 8, 7, 1).ok).toBe(false)
    expect(checkPlace(quarry, [], 'wheel', 11, 10, 2).ok).toBe(false)
    expect(checkPlace(quarry, [], 'glider', 9, 13, 1).ok).toBe(false)
    expect(checkPlace(quarry, [], 'glider', 9, 13, 0).ok).toBe(true)
    const platform = [item('mover', 13, 15, 2)]
    expect(checkPlace(quarry, [], 'mover', 13, 15, 2).ok).toBe(true)
    expect(checkPlace(quarry, platform, 'honey', 13, 15, 3).ok).toBe(false)
    expect(checkPlace(quarry, [item('mover', 22, 15, 2)], 'honey', 22, 15, 3).ok).toBe(true)
  })

  test.each(['arrow', 'cannon', 'sling'] as const)('%s 탄은 3초 뒤부터 맞고 놓은 사람에게 점수가 간다', kind => {
    const p = item(kind, 11, 15, 2)
    expect(checkPlace(quarry, [], kind, p.x, p.y, p.rot).ok).toBe(true)
    const world = buildWorld(quarry, [p])
    const b = spawn(quarry)
    for (let i = 0; i < 3 * HZ - 1; i++) step(world, b, 0)
    expect(b.end).toBeNull()
    expect(b.startGuard).toBe(true)
    step(world, b, 0)
    expect(b.startGuard).toBe(false)
    const result = replay(world, [])
    expect(result).toMatchObject({ end: 'dead', by: 1 })
    expect(result.t).toBeGreaterThanOrEqual(START_GUARD_TICKS)
  })

  test('선풍기·물줄기·소용돌이 안에서도 첫 점프와 이동이 자유롭다', () => {
    const plain = buildWorld(quarry, [])
    for (const p of [item('fan', 10, 14, 2), item('pump', 9, 15, 2), item('hole', 9, 15, 0)]) {
      expect(checkPlace(quarry, [], p.item, p.x, p.y, p.rot).ok).toBe(true)
      const world = buildWorld(quarry, [p])
      const a = spawn(quarry)
      const b = spawn(quarry)
      // 6번째 칸까지 걸어 들어가 물줄기가 켜진 직후에 점프한다.
      for (let i = 0; i < 120; i++) {
        const bits = i < 9 ? KEY_R : i >= 62 ? KEY_J : 0
        step(plain, a, bits)
        step(world, b, bits)
        expect([b.x, b.y, b.wet, b.end]).toEqual([a.x, a.y, false, null])
      }
    }
  })

  test('처음 경계를 넘자마자 보호가 끝나고 되돌아와도 다시 켜지지 않는다', () => {
    const world = buildWorld(quarry, [item('arrow', 11, 15, 2)])
    const input = [KEY_R, 26, KEY_L, 25]
    const b = resimulate(world, input, {})
    expect(b.startGuard).toBe(false)
    expect(b.x).toBeLessThan(quarry.startZone!.right * C)
    expect(b.end).toMatchObject({ how: 'arrow', by: 1 })
    const [ran, waited] = replayAll(world, [input, []])
    expect(ran).toEqual({ end: 'dead', by: 1, t: b.end!.t })
    expect(ran!.t).toBeLessThan(HZ)
    expect(waited!.t).toBeGreaterThanOrEqual(START_GUARD_TICKS)
  })

  test('기권과 시간 종료는 보호 여부와 무관하다', () => {
    const world = buildWorld(quarry, [])
    expect(replay(world, [KEY_X, 1])).toEqual({ end: 'dead', t: 1, by: null })
    expect(replay(world, [])).toEqual({ end: 'time', t: RUN_TICKS, by: null })
  })
})
