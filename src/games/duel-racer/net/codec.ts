// 대국 중 두 브라우저가 주고받는 패킷(레이싱 설계 §6.5). 작은 고정 길이 바이트로 보낸다.
// state: 레이스 틱(race elapsed) + 위치·자세·속도·yaw 회전 속도(곡선 외삽용) + 플래그(니트로·부스트, 아이템전 상태).
// hello: 로직 버전·차. finish: 완주 틱(미완주 null). spawn·hit: 아이템전 물체와 맞음(아이템전 설계 §5.2).
import { ITEM_IDS, type ItemId } from '../items/constants.ts'

export type Vec3 = { x: number; y: number; z: number }
export type Quat = { x: number; y: number; z: number; w: number }
/** nitro: 니트로·부스트 불꽃. stun·freeze·shield: 아이템전 상태(없으면 false) */
export type StatePacket = {
  kind: 'state'; tick: number; pos: Vec3; quat: Quat; vel: Vec3; yawRate: number; nitro: boolean
  stun?: boolean; freeze?: boolean; shield?: boolean; cat?: boolean
}
/** hello: 로직 버전, 내 차(CAR_IDS 번호), 차 색(PAINTS 번호, 0 = 기본) */
export type HelloPacket = { kind: 'hello'; version: number; car: number; paint: number }
export type FinishPacket = { kind: 'finish'; ticks: number | null }
/** id: 좌석 << 16 | 순번. target: 표적 좌석(없으면 null) */
export type SpawnPacket = { kind: 'spawn'; id: number; item: ItemId; tick: number; pos: Vec3; yaw: number; target: number | null }
/** id: 맞은 물체(없으면 0), seat: 맞은 좌석 */
export type HitPacket = { kind: 'hit'; id: number; seat: number; effect: 'stun' | 'freeze' }
/** 왕복 지연 재기: ping은 모두에게, pong은 보낸 사람(to)에게 같은 nonce로(2026-11-30 충돌 공평성) */
export type PingPacket = { kind: 'ping'; nonce: number }
export type PongPacket = { kind: 'pong'; to: number; nonce: number }
/** 폭발(손으로 터뜨린 폭탄, 차에 닿은 로켓): 받은 화면은 자기 차가 반경 안이면 기절 */
export type BoomPacket = { kind: 'boom'; id: number; pos: Vec3 }
/** 상자를 먹었다(2026-12-03): 받은 화면도 그 상자를 같은 시간 동안 숨긴다. key: 줄 × 4 + 칸 */
export type PickPacket = { kind: 'pick'; key: number; tick: number }
export type Packet = StatePacket | HelloPacket | FinishPacket | SpawnPacket | HitPacket | PingPacket | PongPacket | BoomPacket | PickPacket

const K_STATE = 1
const K_HELLO = 2
const K_FINISH = 3
// 종류 1 + 틱 4 + 실수 11개 44 + 플래그 1
const FLOATS = 11
const STATE_LEN = 50
const HELLO_LEN = 7
/** 차 색이 없던 옛 hello */
const HELLO_LEN_OLD = 6
const FINISH_LEN = 5
const K_SPAWN = 4
const K_HIT = 5
// 종류 1 + id 4 + 아이템 1 + 틱 4 + 위치 12 + yaw 4 + 표적 1
const SPAWN_LEN = 27
const HIT_LEN = 7
const EFFECTS = ['stun', 'freeze'] as const
const K_PING = 6
const K_PONG = 7
const PING_LEN = 5
const PONG_LEN = 6
const K_BOOM = 8
const BOOM_LEN = 17
const K_PICK = 9
const PICK_LEN = 7

export function encode(p: Packet): ArrayBuffer {
  if (p.kind === 'state') {
    const b = new ArrayBuffer(STATE_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_STATE)
    v.setUint32(1, Math.max(0, Math.floor(p.tick)) >>> 0)
    const f = [p.pos.x, p.pos.y, p.pos.z, p.quat.x, p.quat.y, p.quat.z, p.quat.w, p.vel.x, p.vel.y, p.vel.z, p.yawRate]
    f.forEach((x, i) => v.setFloat32(5 + i * 4, x))
    v.setUint8(STATE_LEN - 1, (p.nitro ? 1 : 0) | (p.stun ? 2 : 0) | (p.freeze ? 4 : 0) | (p.shield ? 8 : 0) | (p.cat ? 16 : 0))
    return b
  }
  if (p.kind === 'hello') {
    const b = new ArrayBuffer(HELLO_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_HELLO)
    v.setUint32(1, p.version >>> 0)
    v.setUint8(5, p.car & 0xff)
    v.setUint8(6, p.paint & 0xff)
    return b
  }
  if (p.kind === 'spawn') {
    const b = new ArrayBuffer(SPAWN_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_SPAWN)
    v.setUint32(1, p.id >>> 0)
    v.setUint8(5, ITEM_IDS.indexOf(p.item))
    v.setUint32(6, Math.max(0, Math.floor(p.tick)) >>> 0)
    ;[p.pos.x, p.pos.y, p.pos.z, p.yaw].forEach((x, i) => v.setFloat32(10 + i * 4, x))
    v.setUint8(26, p.target === null ? 255 : p.target)
    return b
  }
  if (p.kind === 'pick') {
    const b = new ArrayBuffer(PICK_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_PICK)
    v.setUint16(1, p.key)
    v.setUint32(3, Math.max(0, Math.floor(p.tick)) >>> 0)
    return b
  }
  if (p.kind === 'boom') {
    const b = new ArrayBuffer(BOOM_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_BOOM)
    v.setUint32(1, p.id >>> 0)
    ;[p.pos.x, p.pos.y, p.pos.z].forEach((x, i) => v.setFloat32(5 + i * 4, x))
    return b
  }
  if (p.kind === 'ping') {
    const b = new ArrayBuffer(PING_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_PING)
    v.setUint32(1, p.nonce >>> 0)
    return b
  }
  if (p.kind === 'pong') {
    const b = new ArrayBuffer(PONG_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_PONG)
    v.setUint8(1, p.to)
    v.setUint32(2, p.nonce >>> 0)
    return b
  }
  if (p.kind === 'hit') {
    const b = new ArrayBuffer(HIT_LEN)
    const v = new DataView(b)
    v.setUint8(0, K_HIT)
    v.setUint32(1, p.id >>> 0)
    v.setUint8(5, p.seat)
    v.setUint8(6, EFFECTS.indexOf(p.effect))
    return b
  }
  const b = new ArrayBuffer(FINISH_LEN)
  const v = new DataView(b)
  {
    v.setUint8(0, K_FINISH)
    v.setInt32(1, p.ticks === null ? -1 : p.ticks)
  }
  return b
}

/** 모르는 종류·길이·깨진 값이면 null */
export function decode(b: ArrayBuffer): Packet | null {
  if (b.byteLength < 1) return null
  const v = new DataView(b)
  const k = v.getUint8(0)
  if (k === K_STATE && b.byteLength === STATE_LEN) {
    const f: number[] = []
    for (let i = 0; i < FLOATS; i++) f.push(v.getFloat32(5 + i * 4))
    if (!f.every(Number.isFinite)) return null
    return {
      kind: 'state',
      tick: v.getUint32(1),
      pos: { x: f[0], y: f[1], z: f[2] },
      quat: { x: f[3], y: f[4], z: f[5], w: f[6] },
      vel: { x: f[7], y: f[8], z: f[9] },
      yawRate: f[10],
      nitro: (v.getUint8(STATE_LEN - 1) & 1) !== 0,
      stun: (v.getUint8(STATE_LEN - 1) & 2) !== 0,
      freeze: (v.getUint8(STATE_LEN - 1) & 4) !== 0,
      shield: (v.getUint8(STATE_LEN - 1) & 8) !== 0,
      cat: (v.getUint8(STATE_LEN - 1) & 16) !== 0,
    }
  }
  if (k === K_HELLO && (b.byteLength === HELLO_LEN || b.byteLength === HELLO_LEN_OLD)) {
    return { kind: 'hello', version: v.getUint32(1), car: v.getUint8(5), paint: b.byteLength === HELLO_LEN ? v.getUint8(6) : 0 }
  }
  if (k === K_SPAWN && b.byteLength === SPAWN_LEN) {
    const item = ITEM_IDS[v.getUint8(5)]
    const f = [0, 1, 2, 3].map((i) => v.getFloat32(10 + i * 4))
    if (!item || !f.every(Number.isFinite)) return null
    const t = v.getUint8(26)
    return { kind: 'spawn', id: v.getUint32(1), item, tick: v.getUint32(6), pos: { x: f[0], y: f[1], z: f[2] }, yaw: f[3], target: t === 255 ? null : t }
  }
  if (k === K_PICK && b.byteLength === PICK_LEN) return { kind: 'pick', key: v.getUint16(1), tick: v.getUint32(3) }
  if (k === K_BOOM && b.byteLength === BOOM_LEN) {
    const f = [0, 1, 2].map((i) => v.getFloat32(5 + i * 4))
    if (!f.every(Number.isFinite)) return null
    return { kind: 'boom', id: v.getUint32(1), pos: { x: f[0], y: f[1], z: f[2] } }
  }
  if (k === K_PING && b.byteLength === PING_LEN) return { kind: 'ping', nonce: v.getUint32(1) }
  if (k === K_PONG && b.byteLength === PONG_LEN) return { kind: 'pong', to: v.getUint8(1), nonce: v.getUint32(2) }
  if (k === K_HIT && b.byteLength === HIT_LEN) {
    const effect = EFFECTS[v.getUint8(6)]
    if (!effect) return null
    return { kind: 'hit', id: v.getUint32(1), seat: v.getUint8(5), effect }
  }
  if (k === K_FINISH && b.byteLength === FINISH_LEN) {
    const t = v.getInt32(1)
    return { kind: 'finish', ticks: t < 0 ? null : t }
  }
  return null
}
