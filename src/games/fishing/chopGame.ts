// 벌목 미니게임(v51). 순수 모듈(서버·화면 공용): 화면은 같은 함수로 판을 돌리고, 서버는 화면이 보낸 입력 기록을 다시 돌려 벤 횟수를 정한다.
// 규칙: 기둥 마디마다 가지가 왼쪽(0) 또는 오른쪽(1)에 하나. 맨 아래 마디 가지의 반대쪽을 누르면 벤다(횟수 +1, 기력 +GAIN).
// 가지 쪽을 누르면 STUN_MS 동안 멈칫(입력 무시, 판은 계속). 기력은 시간에 따라 점점 빨리 준다(버티는 데 필요한 속도: 처음 초당 2번 → 30초에 초당 5번).
// 기력이 바닥나거나 DURATION_MS가 지나면 끝. 계산은 정수 사칙연산만 쓴다.

export type Side = 0 | 1

export const CHOP_GAME = {
  /** 한 판 최대 길이(ms) */
  durationMs: 30_000,
  /** 제대로 벤 한 번에 차는 기력 */
  gain: 1000,
  /** 기력 최대(= 시작 값). gain의 20배: 약 20번 벨 만큼의 여유 */
  max: 20_000,
  /** 처음 줄어드는 속도(기력/초) = gain × 2 */
  drain0: 2000,
  /** 줄어드는 속도가 1초마다 느는 양(기력/초²). 30초에 drain0 + 3000 = gain × 5 */
  ramp: 100,
  /** 잘못 벴을 때 멈칫(ms) */
  stunMs: 500,
  /** 바로 앞 입력과 이보다 가까운 입력은 무시(ms, 동시에 누른 두 키·매크로) */
  minGapMs: 70,
  /** 받는 기본 나무가 maxWood가 되는 벤 횟수 */
  perfectCuts: 100,
  /** 기본 나무 상한(도끼 단계를 곱하기 전) */
  maxWood: 35,
  /** 입력 기록 최대 개수 */
  maxInputs: 600,
} as const

/** 기력 계산 배율: 기력 × S로 두면 [t1, t2] 동안 준 양이 정수 drain0·S/1000·(t2−t1) + (t2² − t1²)이 된다(S = 2·10⁶ / ramp) */
const S = 2_000_000 / CHOP_GAME.ramp
const DRAIN_LIN = (CHOP_GAME.drain0 * S) / 1000
const E_MAX = CHOP_GAME.max * S
const E_GAIN = CHOP_GAME.gain * S

/** 날짜(KST 'YYYY-MM-DD') → 날짜 번호(1970-01-01 = 0) */
export const dayNumber = (day: string): number => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)

/** k번째 마디(0 = 처음 맨 아래)의 가지 쪽. 같은 씨앗이면 누구나 같다 */
export function branchAt(seed: number, k: number): Side {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b)) | 0
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  h ^= h >>> 16
  return (h & 1) as Side
}

export type ChopSim = {
  /** 마지막으로 계산한 시각(판 시작부터 ms) */
  t: number
  /** 기력 × S */
  e: number
  cuts: number
  misses: number
  /** 이 시각 전 입력은 무시(멈칫) */
  stunUntil: number
  /** 마지막으로 받은 입력 시각(없으면 −∞) */
  last: number
  over: boolean
}

export const newChopSim = (): ChopSim => ({ t: 0, e: E_MAX, cuts: 0, misses: 0, stunUntil: 0, last: -Infinity, over: false })

/** 기력 0..1(화면 막대) */
export const energyOf = (s: ChopSim): number => Math.max(0, s.e) / E_MAX

/**
 * 시각 t까지 기력을 줄인다. 시간(dur)이 다 됐거나 기력이 바닥나면 끝.
 * dur: 판 최대 길이. 밸리는 CHOP_GAME.durationMs, 미니게임 「나무 베기」(tree-chop)는 무한 모드라 안전 상한을 넘긴다.
 */
export function advance(s: ChopSim, t: number, dur: number = CHOP_GAME.durationMs): ChopSim {
  if (s.over) return s
  const to = Math.min(t, dur)
  if (to <= s.t) return s
  const e = s.e - (DRAIN_LIN * (to - s.t) + (to * to - s.t * s.t))
  return { ...s, t: to, e, over: e <= 0 || to >= dur }
}

/** 시각 t에 side를 누른다. 끝났거나 멈칫 중이거나 앞 입력과 너무 가까우면 무시 */
export function press(s0: ChopSim, seed: number, t: number, side: Side, dur: number = CHOP_GAME.durationMs): ChopSim {
  const s = advance(s0, t, dur)
  if (s.over || t < s.t || t < s.stunUntil || t - s.last < CHOP_GAME.minGapMs) return s
  if (side !== branchAt(seed, s.cuts)) return { ...s, last: t, cuts: s.cuts + 1, e: Math.min(E_MAX, s.e + E_GAIN) }
  return { ...s, last: t, misses: s.misses + 1, stunUntil: t + CHOP_GAME.stunMs }
}

/** 벤 횟수 → 기본 나무(도끼 단계를 곱하기 전) */
export const woodFor = (cuts: number): number => Math.min(CHOP_GAME.maxWood, Math.floor((cuts * CHOP_GAME.maxWood) / CHOP_GAME.perfectCuts))

/**
 * 입력 기록 [t0, side0, t1, side1, …](t는 판 시작부터 ms 정수, 줄지 않는다)을 다시 돌린다. 형식이 틀리면 null.
 * 무시되는 입력(멈칫·너무 가까움·끝난 뒤)은 형식만 맞으면 기록에 있어도 된다.
 */
export function replayChop(seed: number, log: unknown): ChopSim | null {
  if (!Array.isArray(log) || log.length % 2 !== 0 || log.length > CHOP_GAME.maxInputs * 2) return null
  let s = newChopSim()
  let prev = 0
  for (let i = 0; i < log.length; i += 2) {
    const t = log[i] as number
    const side = log[i + 1] as unknown
    if (!Number.isInteger(t) || t < prev || t > CHOP_GAME.durationMs * 2 || (side !== 0 && side !== 1)) return null
    prev = t
    s = press(s, seed, t, side)
  }
  return advance(s, CHOP_GAME.durationMs)
}
