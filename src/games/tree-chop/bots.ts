// 기준 봇: 골드 수치를 잡는 "보통 사람" 모형. 테스트 전용(화면·서버는 쓰지 않는다).
// 매 입력 간격 = max(최소 간격, 1000 / 속도 + 흔들림), 확률 miss로 가지 쪽을 잘못 누른다(그러면 0.5초 멈칫).
// 속도는 처음 start번/초에서 판이 길어지면 익숙해지듯 조금씩 빨라져 top번/초에서 멈춘다.
import { branchAt, type Side } from '../fishing/chopGame.ts'
import { logic, type State } from './logic.ts'

export type BotKind = { start: number; top: number; miss: number }
/** 기준(보통) 봇: 초당 4번에서 시작해 7번까지, 실수 3% */
export const REF: BotKind = { start: 4, top: 7, miss: 0.03 }

function mulberry32(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 봇 한 판. 점수와 판 길이(ms) */
export function playBot(kind: BotKind, seed: number): { score: number; ms: number } {
  const rng = mulberry32(seed)
  const puzzle = logic.pickPuzzle(rng, {})
  const ctx = { now: 0, startedAt: 0, deadline: null }
  let st: State = logic.initState(puzzle, ctx)
  let t = 300
  while (!st.over) {
    const right = branchAt(puzzle.seed, st.cuts) === 0 ? 1 : 0
    const side = (rng() < kind.miss ? 1 - right : right) as Side
    if (t < st.stunUntil) t = st.stunUntil
    const r = logic.apply(puzzle, st, { type: 'p', t, s: side }, ctx)
    if ('error' in r) break
    st = r.state
    const rate = Math.min(kind.top, kind.start + (st.t / 1000) * 0.06)
    t += Math.max(80, Math.round(1000 / rate + (rng() - 0.5) * 60))
  }
  return { score: logic.score(st, ctx), ms: st.t }
}

export function botAverage(kind: BotKind, n: number): { score: number; ms: number } {
  let s = 0, m = 0
  for (let i = 1; i <= n; i++) {
    const r = playBot(kind, i * 7919)
    s += r.score
    m += r.ms
  }
  return { score: s / n, ms: m / n }
}
