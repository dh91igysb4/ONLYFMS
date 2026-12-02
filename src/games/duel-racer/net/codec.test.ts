import { expect, test } from 'vitest'
import { decode, encode, type StatePacket } from './codec.ts'

const st: StatePacket = {
  kind: 'state', tick: 12345,
  pos: { x: 1.25, y: -3.5, z: 1234.567 },
  quat: { x: 0.1, y: -0.2, z: 0.3, w: 0.927 },
  vel: { x: -12.3, y: 0.01, z: 49.9 },
  yawRate: -1.75,
  nitro: true,
}

test('state packet round-trips within float32 precision and is ≤ 57 bytes', () => {
  const b = encode(st)
  expect(b.byteLength).toBeLessThanOrEqual(57)
  const d = decode(b) as StatePacket
  expect(d.kind).toBe('state')
  expect(d.tick).toBe(12345)
  expect(d.nitro).toBe(true)
  expect(d.yawRate).toBeCloseTo(-1.75, 5)
  for (const k of ['x', 'y', 'z'] as const) {
    expect(d.pos[k]).toBeCloseTo(st.pos[k], 3)
    expect(d.vel[k]).toBeCloseTo(st.vel[k], 4)
  }
  for (const k of ['x', 'y', 'z', 'w'] as const) expect(d.quat[k]).toBeCloseTo(st.quat[k], 6)
  expect((decode(encode({ ...st, nitro: false })) as StatePacket).nitro).toBe(false)
})

test('hello and finish round-trip; finish null means DNF', () => {
  expect(decode(encode({ kind: 'hello', version: 2, car: 5, paint: 3 }))).toEqual({ kind: 'hello', version: 2, car: 5, paint: 3 })
  // 옛 화면의 6바이트 hello도 읽는다(색 없음 = 기본)
  expect(decode(encode({ kind: 'hello', version: 2, car: 5, paint: 0 }).slice(0, 6))).toEqual({ kind: 'hello', version: 2, car: 5, paint: 0 })
  expect(decode(encode({ kind: 'finish', ticks: 4321 }))).toEqual({ kind: 'finish', ticks: 4321 })
  expect(decode(encode({ kind: 'finish', ticks: null }))).toEqual({ kind: 'finish', ticks: null })
})

test('garbage or short buffers decode to null', () => {
  expect(decode(new ArrayBuffer(0))).toBeNull()
  expect(decode(new Uint8Array([99, 1, 2, 3, 4]).buffer)).toBeNull()
  expect(decode(encode(st).slice(0, 20))).toBeNull()
  expect(decode(encode({ kind: 'hello', version: 2, car: 0, paint: 0 }).slice(0, 3))).toBeNull()
  // 길이가 더 길어도 받지 않는다(다른 버전의 형식)
  const long = new Uint8Array(encode({ kind: 'finish', ticks: 1 }).byteLength + 1)
  long[0] = new Uint8Array(encode({ kind: 'finish', ticks: 1 }))[0]
  expect(decode(long.buffer)).toBeNull()
  // NaN이 든 상태는 버린다
  const bad = encode({ ...st, pos: { x: NaN, y: 0, z: 0 } })
  expect(decode(bad)).toBeNull()
})

test('state flags: boost, stun, freeze, shield bits round-trip; old packets read as no status', () => {
  const d = decode(encode({ ...st, nitro: false, stun: true, shield: true })) as StatePacket
  expect(d).toMatchObject({ nitro: false, stun: true, freeze: false, shield: true })
  const e = decode(encode({ ...st, freeze: true })) as StatePacket
  expect(e).toMatchObject({ nitro: true, stun: false, freeze: true, shield: false })
  expect(decode(encode(st))).toMatchObject({ stun: false, freeze: false, shield: false })
})

test('spawn and hit packets round-trip', () => {
  const sp = { kind: 'spawn' as const, id: (3 << 16) | 7, item: 'bow' as const, tick: 9876, pos: { x: 1.5, y: 2.25, z: -3 }, yaw: 1.25, target: null }
  expect(decode(encode(sp))).toEqual(sp)
  expect(decode(encode({ ...sp, item: 'banana', target: 4 }))).toEqual({ ...sp, item: 'banana', target: 4 })
  expect(decode(encode({ kind: 'hit', id: 0x30007, seat: 2, effect: 'freeze' }))).toEqual({ kind: 'hit', id: 0x30007, seat: 2, effect: 'freeze' })
  expect(decode(encode({ kind: 'hit', id: 0, seat: 5, effect: 'stun' }))).toEqual({ kind: 'hit', id: 0, seat: 5, effect: 'stun' })
  const bad = new Uint8Array(encode(sp))
  bad[5] = 200 // 없는 아이템 번호
  expect(decode(bad.buffer)).toBeNull()
})

test('ping and pong round-trip', () => {
  expect(decode(encode({ kind: 'ping', nonce: 0xfedcba98 }))).toEqual({ kind: 'ping', nonce: 0xfedcba98 })
  expect(decode(encode({ kind: 'pong', to: 4, nonce: 12345 }))).toEqual({ kind: 'pong', to: 4, nonce: 12345 })
})

test('boom packet and the cat state bit round-trip', () => {
  expect(decode(encode({ kind: 'boom', id: 0x20003, pos: { x: 1.5, y: -2, z: 3.25 } }))).toEqual({ kind: 'boom', id: 0x20003, pos: { x: 1.5, y: -2, z: 3.25 } })
  expect(decode(encode({ ...st, cat: true }))).toMatchObject({ cat: true, shield: false })
  expect(decode(encode(st))).toMatchObject({ cat: false })
})

test('pick packet round-trips (a box someone took)', () => {
  expect(decode(encode({ kind: 'pick', key: 37, tick: 123456 }))).toEqual({ kind: 'pick', key: 37, tick: 123456 })
})
