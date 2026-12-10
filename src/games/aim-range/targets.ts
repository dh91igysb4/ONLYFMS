// 과녁 자리와 움직임. 씨앗과 번호의 순수 함수다(상태에는 번호만 둔다). 삼각함수 금지.
import { BODY, DURATION_MS, EYE_Y, FLICK, HEAD, SPRAY } from './constants.ts'
import type { Mode } from './constants.ts'
import type { Vec } from './aim.ts'

/** 씨앗(32자리 16진수)·갈래·번호 → [0, 1). 번호만으로 뽑으므로 상태에 난수기를 두지 않는다 */
export function randAt(seed: string, stream: number, n: number): number {
  let h = 0x9e3779b9 ^ Math.imul(stream + 1, 0x85ebca6b) ^ Math.imul(n + 1, 0xc2b2ae35)
  for (let i = 0; i < 4; i++) {
    const w = parseInt(seed.slice(i * 8, i * 8 + 8), 16) >>> 0
    h = Math.imul(h ^ w, 0x01000193)
    h ^= h >>> 15
    h = Math.imul(h, 0x2c1b3c6d)
    h ^= h >>> 12
  }
  h = Math.imul(h ^ (h >>> 16), 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

const lerp = (lo: number, hi: number, u: number): number => Math.round(lo + (hi - lo) * u)

/** 플릭 n번째 과녁 자리 */
export function flickSpot(seed: string, n: number): Vec {
  return [lerp(-FLICK.x, FLICK.x, randAt(seed, 1, n)), lerp(FLICK.yMin, FLICK.yMax, randAt(seed, 2, n)), FLICK.z]
}

/** 머리 높이 n번째 과녁 자리. 앞 과녁과 좌우로 충분히 떨어지게 뽑는다 */
export function headSpot(seed: string, n: number): Vec {
  return [lerp(-HEAD.x, HEAD.x, randAt(seed, 3, n)), lerp(-HEAD.yJitter, HEAD.yJitter, randAt(seed, 4, n)), HEAD.z]
}

/** 반동 제어 n번째 과녁 자리 */
export function spraySpot(seed: string, n: number): Vec {
  return [lerp(-SPRAY.x, SPRAY.x, randAt(seed, 5, n)), lerp(-SPRAY.y, SPRAY.y, randAt(seed, 6, n)), SPRAY.z]
}

/** 등속 구간: t0부터 (x, z)에서 (vx, vz) mm/s */
export type Seg = { t0: number; x: number; z: number; vx: number; vz: number }

/**
 * 사람 폭 과녁의 60초 움직임. 300~900ms마다 방향을 바꾸고 범위 끝에서는 안쪽으로 돈다.
 * depth: 앞뒤로도 움직인다(추적). 아니면 좌우만.
 */
export function motionOf(seed: string, depth: boolean): Seg[] {
  const segs: Seg[] = []
  let t = 0
  let x = 0
  let z = BODY.z
  for (let i = 0; t < DURATION_MS; i++) {
    const dur = lerp(BODY.turnMin, BODY.turnMax, randAt(seed, 7, i))
    let sx = randAt(seed, 8, i) < 0.5 ? -1 : 1
    // 끝에 닿을 구간이면 안쪽으로
    if (x + (sx * BODY.speed * dur) / 1000 > BODY.x) sx = -1
    if (x + (sx * BODY.speed * dur) / 1000 < -BODY.x) sx = 1
    let vx = sx * BODY.speed
    let vz = 0
    if (depth) {
      // 여덟 방향 가운데 하나. 대각선은 속력이 같게 성분을 줄인다(1/√2 ≈ 0.7071)
      const k = Math.floor(randAt(seed, 9, i) * 3) - 1 // -1, 0, 1
      let sz = k
      if (z + (sz * BODY.speed * dur) / 1000 > BODY.zMax) sz = -1
      if (z + (sz * BODY.speed * dur) / 1000 < BODY.zMin) sz = 1
      if (sz !== 0) {
        vx = Math.round(vx * 0.7071)
        vz = Math.round(sz * BODY.speed * 0.7071)
      }
    }
    segs.push({ t0: t, x, z, vx, vz })
    x = Math.round(x + (vx * dur) / 1000)
    z = Math.round(z + (vz * dur) / 1000)
    t += dur
  }
  return segs
}

const motionCache = new Map<string, Seg[]>()
export function motionFor(seed: string, mode: Mode): Seg[] {
  const key = `${seed}:${mode === 'track' ? 1 : 0}`
  let m = motionCache.get(key)
  if (!m) {
    if (motionCache.size > 8) motionCache.clear()
    m = motionOf(seed, mode === 'track')
    motionCache.set(key, m)
  }
  return m
}

/** t(ms, 소수 가능)일 때 과녁 발 중심 */
export function bodyAt(segs: Seg[], t: number): Vec {
  let lo = 0
  let hi = segs.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (segs[mid].t0 <= t) lo = mid
    else hi = mid - 1
  }
  const s = segs[lo]
  const dt = (Math.max(t, s.t0) - s.t0) / 1000
  return [s.x + s.vx * dt, -EYE_Y, s.z + s.vz * dt]
}
