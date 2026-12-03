// 스피드 개인전 고스트(사용자 요청 2026-12-03): 기록을 세운 주행의 자세를 띄엄띄엄 적어 문자열로 묶는다.
// 서버는 내용을 모르고 크기만 본다(그리기 전용, 판정에 쓰지 않는다).
// 형식(base64): 버전 1바이트(1) + 틀마다 [틱 u16, 위치 f32×3, 회전 i16×4(÷32767)] 22바이트, 작은 끝.
import type { Pose } from './race.ts'

/** 이만큼(틱) 지나면 한 틀을 적는다(60Hz의 1/4, 15틀/초) */
export const GHOST_EVERY = 4
/** 서버가 받는 고스트 문자열 길이 상한(마이그레이션 submit_time과 같게) */
export const GHOST_MAX_CHARS = 200_000
const VERSION = 1
const FRAME = 22
const Q = 32767

export type Ghost = {
  ticks: Uint16Array
  pos: Float32Array
  quat: Float32Array
  /** 마지막 틀의 틱(도착) */
  end: number
}

export type GhostRecorder = {
  /** 출발 뒤 틱(음수는 카운트다운이라 버린다)과 그 틱의 자세 */
  push(tick: number, pose: Pose): void
  /** 도착 틱의 자세(띄엄 간격과 상관없이 적는다) */
  finish(tick: number, pose: Pose): void
  /** 적은 틀 수(둘 미만이면 고스트로 쓸 수 없다) */
  size(): number
  encode(): string
}

export function createGhostRecorder(): GhostRecorder {
  const frames: { tick: number; pose: Pose }[] = []
  const add = (tick: number, p: Pose) => {
    frames.push({ tick, pose: { pos: { ...p.pos }, quat: { ...p.quat } } })
  }
  return {
    push(tick, p) {
      if (tick < 0 || tick > 0xffff) return
      const last = frames.at(-1)
      if (last && tick - last.tick < GHOST_EVERY) return
      add(tick, p)
    },
    finish(tick, p) {
      if (tick < 0 || tick > 0xffff) return
      const last = frames.at(-1)
      if (last && last.tick >= tick) return
      add(tick, p)
    },
    size: () => frames.length,
    encode() {
      const buf = new ArrayBuffer(1 + frames.length * FRAME)
      const v = new DataView(buf)
      v.setUint8(0, VERSION)
      frames.forEach((f, i) => {
        const o = 1 + i * FRAME
        v.setUint16(o, f.tick, true)
        v.setFloat32(o + 2, f.pose.pos.x, true)
        v.setFloat32(o + 6, f.pose.pos.y, true)
        v.setFloat32(o + 10, f.pose.pos.z, true)
        const q = f.pose.quat
        v.setInt16(o + 14, Math.round(q.x * Q), true)
        v.setInt16(o + 16, Math.round(q.y * Q), true)
        v.setInt16(o + 18, Math.round(q.z * Q), true)
        v.setInt16(o + 20, Math.round(q.w * Q), true)
      })
      let bin = ''
      const bytes = new Uint8Array(buf)
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return btoa(bin)
    },
  }
}

/** 문자열 → 고스트. 틀이 둘 미만이거나 모양이 틀리면 null */
export function decodeGhost(s: string): Ghost | null {
  let bin: string
  try {
    bin = atob(s)
  } catch {
    return null
  }
  if (bin.length < 1 || (bin.length - 1) % FRAME !== 0 || bin.charCodeAt(0) !== VERSION) return null
  const n = (bin.length - 1) / FRAME
  if (n < 2) return null
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const v = new DataView(bytes.buffer)
  const ticks = new Uint16Array(n)
  const pos = new Float32Array(n * 3)
  const quat = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const o = 1 + i * FRAME
    ticks[i] = v.getUint16(o, true)
    if (i > 0 && ticks[i] <= ticks[i - 1]) return null
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = v.getFloat32(o + 2 + k * 4, true)
    let len = 0
    for (let k = 0; k < 4; k++) {
      const q = v.getInt16(o + 14 + k * 2, true) / Q
      quat[i * 4 + k] = q
      len += q * q
    }
    if (!Number.isFinite(pos[i * 3]) || !Number.isFinite(pos[i * 3 + 1]) || !Number.isFinite(pos[i * 3 + 2]) || len < 0.25) return null
  }
  return { ticks, pos, quat, end: ticks[n - 1] }
}

/** 틱(소수 가능)의 자세: 틀 사이는 위치 직선, 회전 정규화 보간(짧은 쪽). 처음 앞·끝 뒤는 그 틀에 멈춘다 */
export function ghostPose(g: Ghost, tick: number): Pose {
  const n = g.ticks.length
  let i = 0
  if (tick <= g.ticks[0]) i = 0
  else if (tick >= g.ticks[n - 1]) i = n - 2
  else {
    let lo = 0
    let hi = n - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (g.ticks[mid] <= tick) lo = mid
      else hi = mid
    }
    i = lo
  }
  const t0 = g.ticks[i]
  const t1 = g.ticks[i + 1]
  const a = Math.min(1, Math.max(0, (tick - t0) / (t1 - t0)))
  const p = (k: number) => g.pos[i * 3 + k] + (g.pos[(i + 1) * 3 + k] - g.pos[i * 3 + k]) * a
  const q0 = [0, 1, 2, 3].map((k) => g.quat[i * 4 + k])
  let q1 = [0, 1, 2, 3].map((k) => g.quat[(i + 1) * 4 + k])
  if (q0[0] * q1[0] + q0[1] * q1[1] + q0[2] * q1[2] + q0[3] * q1[3] < 0) q1 = q1.map((x) => -x)
  const q = q0.map((x, k) => x + (q1[k] - x) * a)
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  return { pos: { x: p(0), y: p(1), z: p(2) }, quat: { x: q[0] / len, y: q[1] / len, z: q[2] / len, w: q[3] / len } }
}
