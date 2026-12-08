// 네온 라이더 화면 반응(흔들림·착지 눌림·팝). 화면 전용이라 부동소수를 쓰고, 시뮬(sim.ts)은 건드리지 않는다.
// 흔들림은 쌓이고 실제 시간으로 줄어드는 trauma 값의 제곱에 비례한다(가벼운 사건은 거의 안 흔들리고 큰 사건만 친다).

const TRAUMA_DECAY = 1.8 // 초당 줄어드는 trauma
const SHAKE_FREQ = 32 // 흔들림 위상 속도(라디안/초의 기준). 서로 다른 배수의 사인 합이라 매 프레임 무작위 떨림이 아니다
const DIP_MS = 200 // 착지 눌림이 제자리로 돌아오는 시간
const POP_MS = 240 // 점수·보석 숫자 팝 시간
const POP_SCALE = 0.28 // 팝 첫 순간의 확대 비율

export type Feel = { trauma: number; phase: number; dipAmp: number; dipAt: number }

export function newFeel(): Feel {
  return { trauma: 0, phase: 0, dipAmp: 0, dipAt: -Infinity }
}

/** 사건이 trauma를 더한다(덮어쓰지 않는다). 0~1로 자른다. */
export function addTrauma(f: Feel, amount: number): void {
  f.trauma = Math.max(0, Math.min(1, f.trauma + amount))
}

/** 착지 눌림: 화면을 아래로 amp(차 길이 배수)만큼 눌렀다가 DIP_MS 동안 되돌린다. 더 큰 눌림만 덮는다. */
export function addDip(f: Feel, amp: number, nowMs: number): void {
  if (amp >= dipNow(f, nowMs)) {
    f.dipAmp = amp
    f.dipAt = nowMs
  }
}

function dipNow(f: Feel, nowMs: number): number {
  const t = (nowMs - f.dipAt) / DIP_MS
  if (!(t >= 0 && t < 1)) return 0
  return f.dipAmp * (1 - t) * (1 - t)
}

/** 실제 시간 dt(초)만큼 진행하고 이번 프레임의 화면 이동(차 길이 배수, y 아래 +)을 돌려준다. 끝나면 정확히 0이다. */
export function feelOffset(f: Feel, dt: number, nowMs: number, maxShake: number): { x: number; y: number } {
  f.trauma = Math.max(0, f.trauma - TRAUMA_DECAY * dt)
  f.phase += dt * SHAKE_FREQ
  const s = f.trauma * f.trauma * maxShake
  const x = s * Math.sin(f.phase * 1.7)
  const y = s * Math.sin(f.phase * 2.3) + dipNow(f, nowMs)
  return { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y }
}

/** 공중에 머문 틱 수 → 착지 세기. 0: 반응 없음(곡선 마루의 짧은 뜀), 1: 보통, 2: 큰 착지. */
export function landingTier(airTicks: number): 0 | 1 | 2 {
  if (airTicks >= 50) return 2
  if (airTicks >= 18) return 1
  return 0
}

/** 팝 확대 배율: born에 1 + POP_SCALE로 튀었다가 POP_MS 동안 1로 줄어든다(끝나면 정확히 1). */
export function popScale(born: number, nowMs: number): number {
  const t = (nowMs - born) / POP_MS
  if (!(t >= 0 && t < 1)) return 1
  return 1 + POP_SCALE * (1 - t) * (1 - t)
}
