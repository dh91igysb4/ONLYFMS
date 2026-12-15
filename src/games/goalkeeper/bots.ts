// 기준 키퍼 봇(균형·JWD 수치용, 화면에서는 쓰지 않는다). 반응 시간과 판단 오차를 흉내 낸다.
// 수치는 실측이 아니라 가정이다: 공개 뒤 운영 기록으로 다시 맞춘다.
import { TICK_HZ } from './constants.ts'
import type { Dist } from './sim.ts'
import { cloneState, crossing, rngOf, step, initState, scoreOf, F_BRACE, F_DIVE } from './sim.ts'
import type { Input, State } from './sim.ts'

export type Skill = { reactS: number; reactSd: number; errM: number }
/** 기준 플레이어: 처음 몇 판 해 본 사람 정도(가정) */
export const REF: Skill = { reactS: 0.3, reactSd: 0.08, errM: 0.45 }

const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())

/** 지금 다이브하면 공에 닿는 다이브(없으면 null). 공의 앞날을 아는 봇이라 오차는 반응 시간·높이 오차로 따로 준다 */
function bestDive(s: State, dir: number): Input | null {
  const cands: Input[] = [{ mx: 0, mz: 0, up: 100, f: F_DIVE }]
  for (const up of [0, 25, 50, 75, 100]) cands.push({ mx: dir * 100, mz: 0, up, f: F_DIVE }, { mx: dir * 90, mz: 40, up, f: F_DIVE })
  const idle: Input = { mx: 0, mz: 0, up: 0, f: 0 }
  // 지금 버티기만 해도 닿으면 다이브하지 않는다
  const still = cloneState(s)
  for (let i = 0; i < 40 && !still.touched && still.phase === 'flight'; i++) step(still, { ...idle, f: F_BRACE })
  if (still.touched) return null
  for (const c of cands) {
    const t = cloneState(s)
    step(t, c)
    for (let i = 0; i < 40 && !t.touched && t.phase === 'flight'; i++) step(t, idle)
    if (t.touched) return c
  }
  return null
}

/** 봇 입력 하나(상태를 바꾸지 않는다) */
export function botInput(s: State, mem: { react: number; err: number; dove: number }, r: () => number, sk: Skill): Input {
  const k = s.keeper
  const b = s.ball
  if (s.phase === 'gap' || s.phase === 'end') {
    mem.react = sk.reactS + sk.reactSd * gauss(r)
    mem.err = sk.errM * gauss(r)
    mem.dove = -1
  }
  const toward = (x: number, z: number, f = 0): Input => {
    const dx = x - k.x, dz = z - k.z
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d < 0.08) return { mx: 0, mz: 0, up: 0, f }
    const g = Math.min(1, d / 0.6)
    return { mx: Math.round((dx / d) * 100 * g), mz: Math.round((dz / d) * 100 * g), up: 0, f }
  }
  if (s.phase === 'flight' && s.held === null && b.vz < -1) {
    const since = (s.tick - s.kickAt) / TICK_HZ
    if (since < mem.react) return { mx: 0, mz: 0, up: 0, f: 0 }
    const c = b.z > k.z + 0.2 ? crossing(b, 3, k.z) : crossing(b, 3)
    if (!c) return { mx: 0, mz: 0, up: 0, f: F_BRACE }
    const cx = c.x + mem.err
    const tHit = (b.z - k.z) / -b.vz
    if (mem.dove < 0 && tHit < 0.55 && !k.dive && k.down === 0) {
      const d = bestDive(s, c.x > k.x ? 1 : -1)
      if (d) {
        mem.dove = s.tick
        const u = Math.max(0, Math.min(100, Math.round(d.up + mem.err * 40)))
        return { ...d, up: u }
      }
    }
    return toward(cx, k.z, F_BRACE)
  }
  // 슛 전: 공과 골 가운데를 잇는 줄 위, 골라인에서 조금 나온 자리
  const bz = Math.max(0.5, b.z)
  const z = Math.min(1.6, 0.6 + 0.06 * bz)
  const x = (b.x * z) / bz
  return toward(x, z, s.phase === 'windup' ? F_BRACE : 0)
}

export function botGame(seed: string, sk: Skill = REF, dist: Dist = 'mix'): State {
  const s = initState(seed, dist)
  const r = rngOf(seed, 9999)
  const mem = { react: 0, err: 0, dove: -1 }
  while (!s.done) step(s, botInput(s, mem, r, sk))
  return s
}

export function botAverage(n: number, sk: Skill = REF, dist: Dist = 'mix'): number {
  let t = 0
  for (let i = 0; i < n; i++) t += scoreOf(botGame(`bot${i}`, sk, dist))
  return t / n
}
