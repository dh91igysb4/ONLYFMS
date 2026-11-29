// 니트로 배기구 불꽃 입자(2026-11-29 사용자 요청). 순수 계산만 있다(그리기는 scene.ts).
// 입자는 월드 좌표에 남아 차 뒤로 흘러 사라진다. 프레임 사이 배기구가 지나간 선을 따라 고르게 뿌려 빠를 때도 끊기지 않는다.
type V = { x: number; y: number; z: number }

/** 입자 수명 범위(s) */
export const FLAME_LIFE: [number, number] = [0.14, 0.3]
/** 뒤로 뿜는 속도 범위(m/s, 차 기준) */
const EJECT: [number, number] = [14, 24]
/** 차 속도를 이만큼 물려받는다(나머지는 공기에 밀려 뒤처진다) */
const INHERIT = 0.55
const JITTER = 2.2

export type Flames = {
  max: number
  alive: number
  /** 다음에 덮어쓸 칸(가득 차면 가장 오래된 것부터) */
  head: number
  pos: Float32Array
  vel: Float32Array
  age: Float32Array
  life: Float32Array
}

export function createFlames(max: number): Flames {
  return { max, alive: 0, head: 0, pos: new Float32Array(max * 3), vel: new Float32Array(max * 3), age: new Float32Array(max), life: new Float32Array(max) }
}

/**
 * from → to(지난 프레임과 이번 프레임의 배기구 자리) 사이에 n개를 뿌린다.
 * back: 차 뒤쪽 단위 벡터, carVel: 차 속도(m/s)
 */
export function emitFlames(f: Flames, from: V, to: V, back: V, carVel: V, n: number, rnd: () => number): void {
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 1 : k / (n - 1)
    const i = f.head
    f.head = (f.head + 1) % f.max
    if (f.alive < f.max) f.alive++
    const e = EJECT[0] + (EJECT[1] - EJECT[0]) * rnd()
    f.pos.set([from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t], i * 3)
    f.vel.set([
      carVel.x * INHERIT + back.x * e + (rnd() - 0.5) * JITTER,
      carVel.y * INHERIT + back.y * e + (rnd() - 0.5) * JITTER + 0.6,
      carVel.z * INHERIT + back.z * e + (rnd() - 0.5) * JITTER,
    ], i * 3)
    // 늦게 뿌린 입자일수록 이미 조금 나이를 먹은 것으로(같은 프레임 안 시간차)
    f.age[i] = (1 - t) * 0.016
    f.life[i] = FLAME_LIFE[0] + (FLAME_LIFE[1] - FLAME_LIFE[0]) * rnd()
  }
}

/** dt만큼 움직이고 늙힌다. 수명이 다한 입자는 alive에서 뺀다(칸은 그대로, age ≥ life로 표시) */
export function stepFlames(f: Flames, dt: number): void {
  let alive = 0
  for (let i = 0; i < f.max; i++) {
    if (f.age[i] >= f.life[i]) continue
    f.age[i] += dt
    f.pos[i * 3] += f.vel[i * 3] * dt
    f.pos[i * 3 + 1] += f.vel[i * 3 + 1] * dt
    f.pos[i * 3 + 2] += f.vel[i * 3 + 2] * dt
    if (f.age[i] < f.life[i]) alive++
  }
  f.alive = alive
}

/** 나이 비율 t(0..1) → [r, g, b, a]: 희푸른 심 → 노랑·주황 → 빨강으로 사라짐 */
export function flameColor(t: number): [number, number, number, number] {
  const k = Math.min(1, Math.max(0, t))
  const stops: [number, [number, number, number, number]][] = [
    [0, [0.6, 0.8, 1, 1]],
    [0.12, [1, 0.8, 0.4, 1]],
    [0.4, [1, 0.45, 0.08, 0.85]],
    [0.75, [0.95, 0.22, 0.05, 0.45]],
    [1, [0.6, 0.08, 0.02, 0]],
  ]
  for (let s = 1; s < stops.length; s++) {
    const [t1, c1] = stops[s]
    const [t0, c0] = stops[s - 1]
    if (k <= t1) {
      const u = (k - t0) / (t1 - t0)
      return [c0[0] + (c1[0] - c0[0]) * u, c0[1] + (c1[1] - c0[1]) * u, c0[2] + (c1[2] - c0[2]) * u, c0[3] + (c1[3] - c0[3]) * u]
    }
  }
  return stops[stops.length - 1][1]
}

/** 나이 비율 → 크기 배율: 금방 커졌다가 끝에서 줄어든다 */
export function flameSize(t: number): number {
  const k = Math.min(1, Math.max(0, t))
  return k < 0.25 ? 0.5 + 2 * k : 1 - (k - 0.25) * 0.6
}
