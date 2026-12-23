// 에임 훈련장 로직 (설계 2026-12-10-aim-range-design.md §5·§6). 순수 함수만, 외부 의존 없음(Deno 호환), 삼각함수 금지.
// 과녁은 씨앗·번호의 함수이고, 화면은 쏜 기록(한 발씩 쏘는 모드)이나 60Hz 걸음 기록(추적·반동 제어)만 넘긴다.
import type { Ctx, GameLogic, PlatformAction } from '../types.ts'
import { addKick, inCapsule, planeHit, raySphere, validAim } from './aim.ts'
import type { Vec } from './aim.ts'
import {
  BODY, DURATION_MS, FLICK, HEAD, LEAD, MAX_SHOTS_PER_ACTION, MODES, PAR, RECOILS, SCORE_MAX, SPRAY, SPRAY_PAR, STRAFE, TICKS, TICK_HZ,
  LADDER_PAR, WEAPON_IDS,
} from './constants.ts'
import type { Mode, Recoil, Weapon } from './constants.ts'
import { initLadder, ladderRaw, runEvents } from './ladder.ts'
import type { Ladder } from './ladder.ts'
import { kickDelta, shotIntervalUs, validCustom } from './recoil.ts'
import type { Custom } from './recoil.ts'
import { bodyAt, flickSpot, headSpot, motionFor, spraySpot } from './targets.ts'

/** weapon은 2판부터. 옛 문제에는 없다 */
export type Puzzle = { seed: string; mode: Mode; recoil: Recoil; weapon?: Weapon }
export type State = {
  seed: string
  mode: Mode
  recoil: Recoil
  weapon: Weapon
  custom: Custom | null
  done: boolean
  /** 마지막으로 처리한 시각(ms) */
  t: number
  shots: number
  hits: number
  lastShot: number
  /** 지금까지 쓴 과녁 번호 */
  n: number
  spots: Vec[]
  /** 머리 높이: 지금 과녁이 뜬 시각 */
  born: number
  /** 맞힌 과녁의 반응 시간 합(ms): 머리 높이는 뜬 뒤, 플릭은 앞 명중 뒤 */
  rtSum: number
  /** 추적·반동 제어: 처리한 걸음 수 */
  tick: number
  /** 추적: 누른 채 과녁 위에 있던 걸음 수 */
  on: number
  /** 반동 제어: 지금 반동(tan × AIM_UNIT), 연사 중 발 번호, 남은 탄, 다음 발 시각(us), 재장전 끝(ms), 과녁 남은 체력 */
  kr: number
  ku: number
  burst: number
  mag: number
  nextUs: number
  reloadUntil: number
  hp: number
  /** 레벨 도전 */
  lad: Ladder | null
}
export type Action =
  | { type: 's'; d: number[] }
  | { type: 'a'; d: number[] }
  | { type: 'l'; d: number[] }
  | { type: 'c'; v: Custom }
  | { type: 'end' }
export type PublicState = State

const ERR_INPUT = 'invalid_input'
const ERR_DONE = 'finished'

const hex8 = (n: number): string => (n >>> 0).toString(16).padStart(8, '0')
const pick = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d)

export const isShotMode = (m: Mode): boolean => m === 'flick' || m === 'strafe' || m === 'lead' || m === 'head'
export const tickMs = (k: number): number => Math.floor((k * 1000) / TICK_HZ)
const minGap = (m: Mode): number => (m === 'flick' ? FLICK.minGap : m === 'head' ? HEAD.minGap : m === 'strafe' ? STRAFE.minGap : LEAD.minGap)

/** 머리 높이: 시각 t까지 사라진 과녁을 넘긴 상태 */
export function headAdvance(s: State, t: number): State {
  if (t < s.born + HEAD.life) return s
  let { n, born } = s
  while (t >= born + HEAD.life) {
    n++
    born += HEAD.life + HEAD.gap
  }
  return { ...s, n, born, spots: [headSpot(s.seed, n)] }
}

/** 투사체 리드: t에 쏜 탄이 과녁 깊이에 닿는 시각의 과녁에 맞는가 */
function leadHit(s: State, t: number, a: number, b: number): boolean {
  const segs = motionFor(s.seed, s.mode)
  const z = BODY.z
  const [px, py] = planeHit(a, b, z)
  const dist = Math.sqrt(px * px + py * py + z * z)
  const foot = bodyAt(segs, t + (dist / LEAD.speed) * 1000)
  return inCapsule(px, py, foot, BODY.h, BODY.r)
}

function bodyHit(s: State, t: number, a: number, b: number): boolean {
  const foot = bodyAt(motionFor(s.seed, s.mode), t)
  const [px, py] = planeHit(a, b, foot[2])
  return inCapsule(px, py, foot, BODY.h, BODY.r)
}

function shoot(s0: State, t: number, a: number, b: number): State {
  let s = s0.mode === 'head' ? headAdvance(s0, t) : s0
  s = { ...s, t, shots: s.shots + 1, lastShot: t }
  switch (s.mode) {
    case 'flick': {
      const i = s.spots.findIndex((c) => raySphere(a, b, c, FLICK.r))
      if (i < 0) return s
      const spots = s.spots.slice()
      spots[i] = flickSpot(s.seed, s.n + 1)
      return { ...s, hits: s.hits + 1, n: s.n + 1, spots, rtSum: s.rtSum + (t - s.born), born: t }
    }
    case 'head': {
      if (t < s.born || !raySphere(a, b, s.spots[0], HEAD.r)) return s
      const n = s.n + 1
      return { ...s, hits: s.hits + 1, n, spots: [headSpot(s.seed, n)], rtSum: s.rtSum + (t - s.born), born: t + HEAD.gap }
    }
    case 'strafe':
      return bodyHit(s, t, a, b) ? { ...s, hits: s.hits + 1 } : s
    case 'lead':
      return leadHit(s, t, a, b) ? { ...s, hits: s.hits + 1 } : s
    default:
      return s
  }
}

/** 걸음 하나(추적·반동 제어). a, b는 마우스만으로 만든 조준, p는 누름 */
export function stepTick(s: State, a: number, b: number, p: boolean): State {
  const t = tickMs(s.tick)
  if (s.mode === 'track') {
    const hit = p && bodyHit(s, t, a, b)
    return { ...s, t, tick: s.tick + 1, on: s.on + (hit ? 1 : 0), shots: s.shots + (p ? 1 : 0), hits: s.hits + (hit ? 1 : 0) }
  }
  // 반동 제어
  let { kr, ku, burst, mag, nextUs, reloadUntil, hp, n, shots, hits } = s
  let spots = s.spots
  if (reloadUntil > 0 && t >= reloadUntil) {
    reloadUntil = 0
    mag = SPRAY.mag
  }
  const firing = p && reloadUntil === 0 && mag > 0
  if (firing) {
    if (t * 1000 >= nextUs) {
      const [ea, eb] = addKick(a, b, kr, ku)
      shots++
      if (raySphere(ea, eb, spots[0], SPRAY.r)) {
        hits++
        hp--
        if (hp <= 0) {
          n++
          hp = SPRAY.hp
          spots = [spraySpot(s.seed, n)]
        }
      }
      const [dr, du] = kickDelta(s.seed, burst, shots, s.recoil, s.custom)
      kr += dr
      ku += du
      burst++
      mag--
      const gap = shotIntervalUs(s.recoil, s.custom, SPRAY.shotUs)
      // 쉬었다 다시 쏘면 지금부터 간격을 센다
      nextUs = (nextUs + gap < t * 1000 ? t * 1000 : nextUs) + gap
      if (mag === 0) reloadUntil = t + SPRAY.reloadMs
    }
  } else {
    // 떼면(또는 재장전 중이면) 반동이 걸음마다 줄고 연사 번호는 처음으로
    burst = 0
    kr = Math.trunc((kr * SPRAY.recoverPct) / 100)
    ku = Math.trunc((ku * SPRAY.recoverPct) / 100)
  }
  return { ...s, t, tick: s.tick + 1, kr, ku, burst, mag, nextUs, reloadUntil, hp, n, shots, hits, spots }
}

/** 점수의 바탕 값(× 1000). 한 발씩·반동: 명중 × (0.5 + 0.5 × 정확도), 추적: 과녁 위 걸음 수 */
export function rawOf(s: State): number {
  if (s.lad) return ladderRaw(s.lad)
  if (s.mode === 'track') return s.on * 1000
  return s.shots > 0 ? Math.floor((s.hits * (s.shots + s.hits) * 500) / s.shots) : 0
}

export const logic: GameLogic<Puzzle, Action, State, PublicState> = {
  version: 2,

  pickPuzzle(rng, options) {
    let seed = ''
    for (let k = 0; k < 4; k++) seed += hex8(Math.floor(rng() * 4294967296))
    return { seed, mode: pick(MODES, options?.mode, 'flick'), recoil: pick(RECOILS, options?.recoil, 'mid'), weapon: pick(WEAPON_IDS, options?.weapon, 'revolver') }
  },

  puzzleKey(puzzle) {
    return `${puzzle.seed}:${puzzle.mode}:${puzzle.recoil}:${puzzle.weapon ?? 'revolver'}`
  },

  initState(puzzle, _ctx: Ctx) {
    const { seed, mode, recoil } = puzzle
    const weapon = puzzle.weapon ?? 'revolver'
    const spots: Vec[] =
      mode === 'flick'
        ? Array.from({ length: FLICK.count }, (_, i) => flickSpot(seed, i))
        : mode === 'head'
          ? [headSpot(seed, 0)]
          : mode === 'spray'
            ? [spraySpot(seed, 0)]
            : []
    return {
      seed, mode, recoil, weapon, custom: null, done: false, t: 0, shots: 0, hits: 0, lastShot: -100_000,
      n: mode === 'flick' ? FLICK.count - 1 : 0, spots, born: 0, rtSum: 0, tick: 0, on: 0,
      kr: 0, ku: 0, burst: 0, mag: SPRAY.mag, nextUs: 0, reloadUntil: 0, hp: SPRAY.hp,
      lad: mode === 'ladder' ? initLadder(seed, weapon) : null,
    }
  },

  apply(_puzzle, state, action: Action | PlatformAction, _ctx: Ctx) {
    if (state.done) return { error: ERR_DONE }
    switch (action?.type) {
      case 'give_up':
      case 'end':
        return { state: { ...state, done: true } }
      case 'c': {
        if (state.mode !== 'spray' || state.recoil !== 'custom' || state.tick !== 0) return { error: ERR_INPUT }
        if (!validCustom(action.v)) return { error: ERR_INPUT }
        const { up, side, rpm } = action.v
        return { state: { ...state, custom: { up, side, rpm } } }
      }
      case 's': {
        if (!isShotMode(state.mode)) return { error: ERR_INPUT }
        const d = (action as { d: unknown }).d
        if (!Array.isArray(d) || d.length === 0 || d.length % 3 !== 0 || d.length > MAX_SHOTS_PER_ACTION * 3) return { error: ERR_INPUT }
        const gap = minGap(state.mode)
        let s = state
        for (let i = 0; i < d.length; i += 3) {
          const t = d[i]
          if (!Number.isInteger(t) || t < 0 || t >= DURATION_MS || t < s.t || t < s.lastShot + gap) return { error: ERR_INPUT }
          if (!validAim(d[i + 1], d[i + 2])) return { error: ERR_INPUT }
          s = shoot(s, t, d[i + 1], d[i + 2])
        }
        return { state: s }
      }
      case 'l': {
        if (!state.lad) return { error: ERR_INPUT }
        const lad = runEvents(state.lad, state.seed, state.weapon, (action as { d: unknown }).d)
        if (!lad) return { error: ERR_INPUT }
        return { state: { ...state, lad, t: lad.t, shots: lad.shots, hits: lad.hits, done: lad.over } }
      }
      case 'a': {
        if (isShotMode(state.mode) || state.lad) return { error: ERR_INPUT }
        const d = (action as { d: unknown }).d
        if (!Array.isArray(d) || d.length === 0 || d.length % 4 !== 0) return { error: ERR_INPUT }
        let total = 0
        for (let i = 0; i < d.length; i += 4) {
          const p = d[i + 2]
          const n = d[i + 3]
          if (!validAim(d[i], d[i + 1]) || (p !== 0 && p !== 1) || !Number.isInteger(n) || n < 1) return { error: ERR_INPUT }
          total += n
          if (state.tick + total > TICKS) return { error: ERR_INPUT }
        }
        let s = state
        for (let i = 0; i < d.length; i += 4) for (let j = 0; j < d[i + 3]; j++) s = stepTick(s, d[i], d[i + 1], d[i + 2] === 1)
        if (s.tick >= TICKS) s = { ...s, done: true }
        return { state: s }
      }
      default:
        return { error: ERR_INPUT }
    }
  },

  isFinished(state) {
    return state.done
  },

  score(state) {
    // 직접 조절 반동은 연습 판이다: 기록·JWD 없음(설계 §4.1)
    if (state.mode === 'spray' && state.recoil === 'custom') return 0
    const par =
      state.mode === 'spray' ? SPRAY_PAR[state.recoil as 'low' | 'mid' | 'high'] : state.mode === 'ladder' ? LADDER_PAR[state.weapon] : PAR[state.mode]
    return Math.min(SCORE_MAX, Math.floor(rawOf(state) / par))
  },

  actionCount(state) {
    return state.mode === 'track' || state.mode === 'spray' ? state.tick : state.shots
  },

  publicState(state) {
    return state
  },

  reveal() {
    return null
  },
}
