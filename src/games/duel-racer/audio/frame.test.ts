import { describe, expect, test } from 'vitest'
import { continuousOf, diffFrames, distGain, engineState, frameOf, panOf, sliderGain, vary, type AudioFrame, type ItemsAudio } from './frame.ts'

const TOP = 52

function frame(over: Partial<AudioFrame> = {}): AudioFrame {
  return {
    t: 10, countdown: null, finished: false, speed: 30, top: TOP, throttle: 1, brake: 0,
    grounded: true, velY: 0, hv: { x: 0, z: 30 }, pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, z: 1 },
    slipDeg: 0, drift: null, boost: false, offroad: false, nitro: false, offCourse: false, respawning: false,
    items: null, opps: [], ...over,
  }
}

function items(over: Partial<ItemsAudio> = {}): ItemsAudio {
  return {
    slots: [], roulette: false, gears: 0, lock: null, shield: false, cat: false, blind: false, invert: false,
    warn: null, slipFired: false, objects: [], blasts: [], ...over,
  }
}

const kinds = (prev: AudioFrame | null, cur: AudioFrame) => diffFrames(prev, cur).map((e) => e.kind)

describe('sliderGain', () => {
  test('제곱해서 gain으로, 0이면 0, 범위 밖은 자른다', () => {
    expect(sliderGain(0)).toBe(0)
    expect(sliderGain(0.5)).toBeCloseTo(0.25)
    expect(sliderGain(1)).toBe(1)
    expect(sliderGain(2)).toBe(1)
    expect(sliderGain(-1)).toBe(0)
    expect(sliderGain(Number.NaN)).toBe(0)
  })
})

describe('engineState', () => {
  test('멈추면 공회전, 빨라질수록 단이 오른다', () => {
    const idle = engineState(0, TOP, 0)
    expect(idle.gear).toBe(1)
    expect(idle.rpm).toBeGreaterThan(0)
    expect(idle.rpm).toBeLessThan(0.3)
    let gear = 1
    for (let v = 0; v <= TOP * 1.3; v += 1) {
      const s = engineState(v, TOP, 1)
      expect(s.gear).toBeGreaterThanOrEqual(gear)
      expect(s.rpm).toBeGreaterThanOrEqual(0)
      expect(s.rpm).toBeLessThanOrEqual(1)
      gear = s.gear
    }
    expect(gear).toBeGreaterThanOrEqual(5)
  })
  test('같은 단 안에서는 빠를수록 회전수가 높고, 단이 오르면 떨어진다', () => {
    const a = engineState(3, TOP, 1)
    const b = engineState(5, TOP, 1)
    expect(a.gear).toBe(b.gear)
    expect(b.rpm).toBeGreaterThan(a.rpm)
    // 단이 바뀌는 자리 앞뒤
    let v = 0
    while (engineState(v + 0.1, TOP, 1).gear === engineState(v, TOP, 1).gear) v += 0.1
    expect(engineState(v + 0.1, TOP, 1).rpm).toBeLessThan(engineState(v, TOP, 1).rpm)
  })
  test('멈춘 채 가속을 밟으면 회전수가 오른다(뒤로 가도 속도 크기로 잰다)', () => {
    expect(engineState(0, TOP, 1).rpm).toBeGreaterThan(engineState(0, TOP, 0).rpm)
    expect(engineState(-10, TOP, 1)).toEqual(engineState(10, TOP, 1))
  })
})

describe('distGain·panOf', () => {
  test('가까우면 1, 멀수록 작아지고 끝에서 0', () => {
    expect(distGain(0)).toBe(1)
    expect(distGain(5)).toBe(1)
    expect(distGain(40)).toBeLessThan(distGain(20))
    expect(distGain(40)).toBeGreaterThan(0)
    expect(distGain(500)).toBe(0)
  })
  test('앞(+z)을 보면 -x가 오른쪽', () => {
    const me = { x: 0, y: 0, z: 0 }
    const fwd = { x: 0, z: 1 }
    expect(panOf(me, fwd, { x: -10, y: 0, z: 0 })).toBeGreaterThan(0.5)
    expect(panOf(me, fwd, { x: 10, y: 0, z: 0 })).toBeLessThan(-0.5)
    expect(panOf(me, fwd, { x: 0, y: 0, z: 10 })).toBeCloseTo(0)
    expect(panOf(me, fwd, me)).toBe(0)
  })
})

describe('vary', () => {
  test('범위 안에서 흔든다', () => {
    expect(vary(1, 0.1, () => 0)).toBeCloseTo(0.9)
    expect(vary(1, 0.1, () => 1)).toBeCloseTo(1.1)
    expect(vary(2, 0, () => 0.3)).toBe(2)
  })
})

describe('diffFrames: 레이스', () => {
  test('첫 프레임은 소리를 내지 않는다', () => {
    expect(diffFrames(null, frame({ countdown: 3 }))).toEqual([])
  })
  test('카운트다운 숫자, 출발, 도착', () => {
    expect(diffFrames(frame({ countdown: 4 }), frame({ countdown: 3 }))).toEqual([{ kind: 'count', n: 3 }])
    expect(kinds(frame({ countdown: 1 }), frame({ countdown: null }))).toEqual(['go'])
    expect(kinds(frame(), frame({ finished: true }))).toEqual(['finish'])
    expect(kinds(frame({ finished: true }), frame({ finished: true }))).toEqual([])
  })
  test('드리프트 시작, 터보 단계, 놓으면 미니 터보', () => {
    expect(kinds(frame(), frame({ drift: { level: 0 } }))).toEqual(['driftStart'])
    expect(diffFrames(frame({ drift: { level: 0 } }), frame({ drift: { level: 1 } }))).toEqual([{ kind: 'driftLevel', level: 1 }])
    expect(diffFrames(frame({ drift: { level: 2 } }), frame({ drift: null, boost: true }))).toEqual([{ kind: 'turbo', level: 2 }])
    // 단계 0에서 놓으면(터보 없음) 소리 없음
    expect(kinds(frame({ drift: { level: 0 } }), frame({ drift: null }))).toEqual([])
  })
  test('니트로 점화', () => {
    expect(kinds(frame(), frame({ nitro: true }))).toEqual(['nitroOn'])
    expect(kinds(frame({ nitro: true }), frame({ nitro: true }))).toEqual([])
  })
  test('떨어지다 땅에 닿으면 착지, 세기는 떨어지던 속도', () => {
    const ev = diffFrames(frame({ grounded: false, velY: -12 }), frame({ grounded: true, velY: 0 }))
    expect(ev).toHaveLength(1)
    expect(ev[0].kind).toBe('land')
    const soft = diffFrames(frame({ grounded: false, velY: -6 }), frame({ grounded: true }))[0] as { force: number }
    expect((ev[0] as { force: number }).force).toBeGreaterThan(soft.force)
    // 살짝 튄 것은 착지가 아니다
    expect(kinds(frame({ grounded: false, velY: -1 }), frame({ grounded: true }))).toEqual([])
  })
  test('한 프레임에 속도가 크게 꺾이면 충돌', () => {
    const ev = diffFrames(frame({ hv: { x: 0, z: 50 } }), frame({ t: 10.016, hv: { x: 3, z: 32 } }))
    expect(ev.map((e) => e.kind)).toEqual(['crash'])
    // 보통 감속·드리프트 회전은 충돌이 아니다
    expect(kinds(frame({ hv: { x: 0, z: 50 } }), frame({ t: 10.016, hv: { x: 0.8, z: 49.6 } }))).toEqual([])
    // 복귀 순간이동·긴 프레임·기절 감속은 빼다
    expect(kinds(frame({ hv: { x: 0, z: 50 } }), frame({ t: 10.016, hv: { x: 0, z: 0 }, respawning: true }))).toEqual(['respawn'])
    expect(kinds(frame({ hv: { x: 0, z: 50 } }), frame({ t: 10.3, hv: { x: 0, z: 30 } }))).toEqual([])
    expect(kinds(frame({ hv: { x: 0, z: 50 }, items: items({ lock: 'stun' }) }), frame({ t: 10.016, hv: { x: 0, z: 30 }, items: items({ lock: 'stun' }) }))).toEqual([])
  })
  test('코스 벗어남·복귀', () => {
    expect(kinds(frame(), frame({ offCourse: true }))).toEqual(['offCourse'])
    expect(kinds(frame({ offCourse: true }), frame({ respawning: true, hv: { x: 0, z: 30 } }))).toEqual(['respawn'])
  })
  test('단이 오르면 변속', () => {
    let v = 0
    while (engineState(v + 0.5, TOP, 1).gear === engineState(v, TOP, 1).gear) v += 0.5
    const ev = diffFrames(frame({ speed: v, hv: { x: 0, z: v } }), frame({ speed: v + 0.5, hv: { x: 0, z: v + 0.5 } }))
    expect(ev.map((e) => e.kind)).toEqual(['shift'])
  })
})

describe('diffFrames: 아이템전', () => {
  const at = (it: Partial<ItemsAudio>) => frame({ items: items(it) })
  test('룰렛 시작과 뽑기 끝', () => {
    expect(kinds(at({}), at({ roulette: true }))).toEqual(['roulette'])
    expect(kinds(at({ roulette: true }), at({ slots: [{ item: 'banana', uses: 1, gauge: 0 }] }))).toEqual(['itemGet'])
  })
  test('쓴 아이템: 칸이 줄거나 횟수가 줄면', () => {
    expect(diffFrames(at({ slots: [{ item: 'shield', uses: 1, gauge: 0 }] }), at({}))).toEqual([{ kind: 'itemUse', item: 'shield' }])
    expect(diffFrames(at({ slots: [{ item: 'blue3', uses: 3, gauge: 0 }] }), at({ slots: [{ item: 'blue3', uses: 2, gauge: 0 }] }))).toEqual([{ kind: 'itemUse', item: 'blue3' }])
    // 2번 칸이 1번 칸으로 당겨져도 1번 칸 것을 쓴 것
    expect(diffFrames(
      at({ slots: [{ item: 'cat', uses: 1, gauge: 0 }, { item: 'gull', uses: 1, gauge: 0 }] }),
      at({ slots: [{ item: 'gull', uses: 1, gauge: 0 }] }),
    )).toEqual([{ kind: 'itemUse', item: 'cat' }])
  })
  test('새 물체는 거리·방향을 담아 한 번', () => {
    const a = at({ objects: [] })
    const b = at({ objects: [{ id: 7, kind: 'rocket', pos: { x: -20, y: 0, z: 0 } }] })
    const ev = diffFrames(a, b)
    expect(ev).toHaveLength(1)
    const e = ev[0] as { kind: string; obj: string; gain: number; pan: number }
    expect(e.kind).toBe('spawn')
    expect(e.obj).toBe('rocket')
    expect(e.gain).toBeGreaterThan(0)
    expect(e.pan).toBeGreaterThan(0)
    expect(kinds(b, b)).toEqual([])
  })
  test('새 폭발', () => {
    const b = at({ blasts: [{ pos: { x: 0, y: 0, z: 10 }, age: 0.05 }] })
    expect(kinds(at({}), b)).toEqual(['blast'])
    expect(kinds(b, at({ blasts: [{ pos: { x: 0, y: 0, z: 10 }, age: 0.1 }] }))).toEqual([])
  })
  test('상태: 기절·빙결·실드·고양이·갈매기·리모콘·경고·슬립·기어', () => {
    expect(kinds(at({}), at({ lock: 'stun' }))).toEqual(['stun'])
    expect(kinds(at({}), at({ lock: 'freeze' }))).toEqual(['freeze'])
    expect(kinds(at({}), at({ shield: true }))).toEqual(['shieldOn'])
    expect(kinds(at({ shield: true }), at({}))).toEqual(['shieldOff'])
    expect(kinds(at({}), at({ cat: true }))).toEqual(['cat'])
    expect(kinds(at({}), at({ blind: true }))).toEqual(['gull'])
    expect(kinds(at({}), at({ invert: true }))).toEqual(['jam'])
    expect(kinds(at({}), at({ warn: 80 }))).toEqual(['warn'])
    expect(kinds(at({}), at({ slipFired: true }))).toEqual(['slip'])
    expect(kinds(at({ gears: 2 }), at({ gears: 4 }))).toEqual(['gear'])
    expect(kinds(at({ gears: 4 }), at({ gears: 1 }))).toEqual([])
  })
})

describe('continuousOf', () => {
  test('멈춘 화면(null)은 모두 0', () => {
    const c = continuousOf(null, null)
    expect(c.engine).toBe(0)
    expect(c.skid).toBe(0)
    expect(c.opps).toEqual([])
  })
  test('드리프트·옆미끄럼은 스키드, 잔디는 스키드 대신 풀', () => {
    expect(continuousOf(null, frame({ drift: { level: 1 } })).skid).toBeGreaterThan(0.5)
    expect(continuousOf(null, frame({ slipDeg: 35 })).skid).toBeGreaterThan(0)
    expect(continuousOf(null, frame({ slipDeg: 3 })).skid).toBe(0)
    const grass = continuousOf(null, frame({ offroad: true, drift: { level: 1 } }))
    expect(grass.skid).toBe(0)
    expect(grass.offroad).toBeGreaterThan(0)
    // 공중이면 바퀴 소리가 없다
    const air = continuousOf(null, frame({ grounded: false, drift: { level: 1 }, offroad: true }))
    expect(air.skid).toBe(0)
    expect(air.offroad).toBe(0)
  })
  test('부스트: 미니 터보·고양이·노란 부스터가 줄어드는 동안', () => {
    expect(continuousOf(null, frame({ boost: true })).boost).toBe(1)
    expect(continuousOf(null, frame({ items: items({ cat: true }) })).boost).toBe(1)
    const y0 = frame({ items: items({ slots: [{ item: 'yellow', uses: 1, gauge: 5 }] }) })
    const y1 = frame({ items: items({ slots: [{ item: 'yellow', uses: 1, gauge: 4.9 }] }) })
    expect(continuousOf(y0, y1).boost).toBe(1)
    expect(continuousOf(y1, y1).boost).toBe(0)
  })
  test('엔진: 회전수·스로틀·니트로, 상대 차는 거리로 줄고 방향을 가진다', () => {
    const c = continuousOf(null, frame({ nitro: true, opps: [{ id: 1, pos: { x: -30, y: 0, z: 0 }, speed: 40, nitro: false }, { id: 2, pos: { x: 0, y: 0, z: 900 }, speed: 40, nitro: false }] }))
    expect(c.engine).toBe(1)
    expect(c.rpm).toBeGreaterThan(0)
    expect(c.throttle).toBe(1)
    expect(c.nitro).toBe(1)
    expect(c.opps).toHaveLength(1)
    expect(c.opps[0].id).toBe(1)
    expect(c.opps[0].pan).toBeGreaterThan(0)
    expect(c.opps[0].gain).toBeGreaterThan(0)
  })
  test('경고 거리, 룰렛', () => {
    expect(continuousOf(null, frame({ items: items({ warn: 40 }) })).warn).toBe(40)
    expect(continuousOf(null, frame({ items: items({ roulette: true }) })).roulette).toBe(true)
  })
})

describe('frameOf', () => {
  test('스냅숏에서 소리 프레임을 만든다(빠진 값은 안전한 기본값)', () => {
    const snap = {
      countdown: null, finishTicks: null, offCourse: false, respawn: null,
      car: { speed: 20, grounded: true, vel: { x: 0, y: -1, z: 20 }, pos: { x: 1, y: 2, z: 3 }, quat: { x: 0, y: 0, z: 0, w: 1 }, slipDeg: 4, drift: null, boost: false, offroad: false },
      nitro: { gauge: 1, burning: true, idle: 0 },
    }
    const f = frameOf({ t: 5, snap: snap as never, throttle: 0.5, brake: 0, top: TOP })
    expect(f.speed).toBe(20)
    expect(f.nitro).toBe(true)
    expect(f.fwd.z).toBeCloseTo(1)
    expect(f.hv).toEqual({ x: 0, z: 20 })
    expect(f.items).toBeNull()
    // 테스트 가짜 스냅숏처럼 값이 빠져도 던지지 않는다
    const thin = frameOf({ t: 5, snap: { countdown: 3, finishTicks: null, car: { speed: 0 }, nitro: { burning: false } } as never, throttle: 0, brake: 0, top: TOP })
    expect(thin.countdown).toBe(3)
    expect(thin.grounded).toBe(true)
  })
  test('아이템 화면과 상대', () => {
    const f = frameOf({
      t: 1, snap: { countdown: null, finishTicks: null, car: { speed: 0 }, nitro: { burning: false } } as never, throttle: 0, brake: 0, top: TOP,
      items: {
        slots: [{ item: 'ice', uses: 5, max: 5, gauge: 0 }], roulette: 0.4, gears: 3, lock: null, lockLeft: 0, shield: 2, boxes: [],
        objects: [{ id: 1, kind: 'bow', pos: { x: 0, y: 0, z: 1 }, yaw: 0 }], blasts: [], blind: 0, invert: 1, cat: 0, warn: { kind: 'rocket', dist: 30 }, slip: 0, slipFired: false,
      },
      opps: [{ seat: 1, view: { pose: { pos: { x: 1, y: 0, z: 0 } }, speed: 30, nitro: true } }, { seat: 2, view: null }] as never,
    })
    expect(f.items?.roulette).toBe(true)
    expect(f.items?.shield).toBe(true)
    expect(f.items?.invert).toBe(true)
    expect(f.items?.warn).toBe(30)
    expect(f.items?.objects).toEqual([{ id: 1, kind: 'bow', pos: { x: 0, y: 0, z: 1 } }])
    expect(f.opps).toEqual([{ id: 1, pos: { x: 1, y: 0, z: 0 }, speed: 30, nitro: true }])
  })
})
