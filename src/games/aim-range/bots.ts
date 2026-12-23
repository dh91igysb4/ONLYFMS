// 기준 플레이어 봇(균형·JWD 수치용, 화면·서버에서는 쓰지 않는다). 반응 시간과 조준 오차를 정규 분포로 흉내 낸다.
// 수치는 실측이 아니라 가정이다: 공개 뒤 운영 기록으로 다시 맞춘다(설계 §7).
import type { Ctx } from '../types.ts'
import { addKick } from './aim.ts'
import type { Vec } from './aim.ts'
import { AIM_UNIT, BODY, DURATION_MS, EYE_Y, LADDER, LEAD, TICKS, WEAPONS } from './constants.ts'
import type { Mode, Recoil, Weapon } from './constants.ts'
import { EV, botX, botZ, canShoot } from './ladder.ts'
import { headAdvance, logic, tickMs } from './logic.ts'
import type { Action, State } from './logic.ts'
import { bodyAt, motionFor } from './targets.ts'

const ctx: Ctx = { now: 0, startedAt: 0, deadline: null }
const DEG = Math.PI / 180

export type Skill = { reactMs: number; reactSd: number; errDeg: number; lagMs: number; comp: number }
/** 기준 플레이어: 쉬었다 돌아온 FPS 사용자 정도 */
export const REF: Skill = { reactMs: 520, reactSd: 110, errDeg: 0.55, lagMs: 140, comp: 0.93 }

function mulberry(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const gauss = (r: () => number): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())

/** 점 p를 겨눈 조준 값에 각도 오차(도)를 더한다 */
function aimAt(p: Vec, eYaw: number, ePitch: number): [number, number] {
  const yaw = Math.atan2(p[0], p[2]) + eYaw * DEG
  const pitch = Math.atan2(p[1], Math.sqrt(p[0] * p[0] + p[2] * p[2])) + ePitch * DEG
  return [Math.round(Math.tan(yaw) * AIM_UNIT), Math.round(Math.tan(pitch) * AIM_UNIT)]
}

const act = (s: State, a: Action): State => {
  const r = logic.apply({ seed: s.seed, mode: s.mode, recoil: s.recoil, weapon: s.weapon }, s, a, ctx)
  if ('error' in r) throw new Error(`${r.error} ${JSON.stringify(a).slice(0, 80)}`)
  return r.state
}

export function playBot(mode: Mode, seed: string, botSeed: number, recoil: Recoil = 'mid', k: Skill = REF, weapon: Weapon = 'revolver'): State {
  const r = mulberry(botSeed)
  let s = logic.initState({ seed, mode, recoil, weapon }, ctx)
  const err = (): number => gauss(r) * k.errDeg
  const react = (scale = 1): number => Math.max(150, Math.round((k.reactMs + gauss(r) * k.reactSd) * scale))
  if (mode === 'flick') {
    let t = react()
    while (t < DURATION_MS) {
      // 가장 가까운 과녁(조준이 머문 자리 = 앞에 맞힌 자리와 가장 가까운 것)을 고른다
      const c = s.spots[Math.floor(r() * s.spots.length)]
      s = act(s, { type: 's', d: [t, ...aimAt(c, err(), err())] })
      t += react(0.9)
    }
  } else if (mode === 'head') {
    let t = 0
    for (;;) {
      s = headAdvance(s, t)
      const at = Math.max(s.born, t) + react()
      if (at >= DURATION_MS) break
      const before = s.n
      s = headAdvance(s, at)
      if (s.n !== before) {
        t = s.born // 늦어서 놓쳤다: 다음 과녁부터
        continue
      }
      s = act(s, { type: 's', d: [at, ...aimAt(s.spots[0], err() * 0.8, err() * 0.8)] })
      t = at
    }
  } else if (mode === 'strafe' || mode === 'lead') {
    const segs = motionFor(seed, mode)
    let t = react()
    while (t < DURATION_MS) {
      // 보이는 것은 lagMs 전 과녁이다. 리드는 그때 속도로 탄 도달 시간만큼 앞을 겨눈다
      const seen = bodyAt(segs, t - k.lagMs)
      const prev = bodyAt(segs, t - k.lagMs - 50)
      const vx = (seen[0] - prev[0]) / 50
      const ahead = mode === 'lead' ? k.lagMs + (BODY.z / LEAD.speed) * 1000 : k.lagMs
      const p: Vec = [seen[0] + vx * ahead, seen[1] + BODY.h * 0.6, seen[2]]
      s = act(s, { type: 's', d: [t, ...aimAt(p, err() * 1.2, err())] })
      t += Math.max(500, react(1.25))
    }
  } else if (mode === 'track') {
    const segs = motionFor(seed, mode)
    const d: number[] = []
    let ex = 0
    for (let i = 0; i < TICKS; i++) {
      // 눈으로 따라가는 동안은 앞을 내다보므로 늦는 시간이 한 발 쏘기의 3분의 1쯤이다
      const seen = bodyAt(segs, tickMs(i) - k.lagMs * 0.35)
      ex = ex * 0.9 + err() * 0.45 // 천천히 흔들리는 오차
      d.push(...aimAt([seen[0], seen[1] + BODY.h * 0.6, seen[2]], ex, err() * 0.3), 1, 1)
    }
    s = act(s, { type: 'a', d })
  } else if (mode === 'ladder') {
    // 한 봇을 잡을 때까지 겨눈다. 서 있는 채로 목 높이를 노린다(머리와 윗몸 사이)
    let t = 0
    let id = -1
    while (!s.done) {
      s = act(s, { type: 'l', d: [t, EV.tick, 0, 0] })
      const L = s.lad!
      if (s.done) break
      const live = L.bots.filter((b) => b.alive)
      const same = live.find((b) => b.id === id)
      if (live.length === 0 || !canShoot(L, t)) {
        t += 16
        continue
      }
      const b = same ?? live[Math.floor(r() * live.length)]
      if (b.id !== id) {
        id = b.id
        t += react() // 새 과녁으로 옮겨 가는 시간
        continue
      }
      const W = WEAPONS[weapon]
      // lagMs 전 자리를 보고 그때 속도로 지금(투사체는 닿을 때)까지 앞을 겨눈다. 그 사이 방향을 바꾸면 빗나간다
      const z = botZ(b, t)
      const seenAt = Math.max(b.t0, t - k.lagMs)
      const turned = t - k.lagMs < b.t0
      const ahead = (turned ? 0 : t - seenAt) + (W.speed > 0 ? (z / W.speed) * 1000 : 0)
      const x = botX(b, seenAt) + (turned ? 0 : (b.vx * ahead) / 1000)
      s = act(s, { type: 'l', d: [t, EV.shot, ...aimAt([x, -EYE_Y + LADDER.h * 0.8, z], err() * 1.2, err())] })
      t += Math.max(W.gapMs, Math.round((k.reactMs + gauss(r) * k.reactSd) * 1.1))
    }
  } else {
    let ex = 0
    let ey = 0
    for (let i = 0; i < TICKS; i++) {
      // 반동의 comp만큼만 당겨 내리고 나머지는 흔들림으로 남는다
      ex = ex * 0.9 + err() * 0.3
      ey = ey * 0.9 + err() * 0.3
      const [ta, tb] = aimAt(s.spots[0], ex, ey)
      const [a, b] = addKick(ta, tb, -Math.round(s.kr * k.comp), -Math.round(s.ku * k.comp))
      s = act(s, { type: 'a', d: [a, b, 1, 1] })
    }
  }
  if (!s.done) s = act(s, { type: 'end' })
  return s
}

export function botAverage(mode: Mode, runs: number, recoil: Recoil = 'mid', k: Skill = REF, weapon: Weapon = 'revolver'): number {
  let sum = 0
  for (let i = 0; i < runs; i++) {
    const seed = (0x1000000 + i * 7919).toString(16).padStart(8, '0').repeat(4)
    sum += logic.score(playBot(mode, seed, i + 1, recoil, k, weapon), ctx)
  }
  return sum / runs
}
