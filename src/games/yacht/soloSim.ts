// 자유 플레이 지급 기준을 재현하는 봇. 실제 판과 같은 시드·행동으로 진행하며 다음 눈은 보지 않는다.
import { rngFromSeed } from '../../shared/rng.ts'
import type { YAction, YState } from './logic.ts'
import { allowed, CATEGORIES, scoreFor, type Category } from './scoring.ts'
import { soloLogic } from './solo.ts'

export type Strategy = 'first' | 'quick' | 'regular' | 'upper'
const ctx = { now: 0, startedAt: 0, deadline: null }

function choose({ dice, rolls, sheets: [sheet] }: YState, strategy: Strategy): YAction {
  if (!rolls) return { type: 'roll', keep: [] }
  const open = allowed(dice, sheet)
  if (strategy === 'first') return { type: 'score', category: open[0] }
  // 상단 보너스를 노리는 봇은 같은 눈 3개 이상을 먼저 적고 찬스는 아낀다.
  const value = (c: Category) => {
    const raw = scoreFor(dice, c, sheet)
    if (strategy !== 'upper') return raw
    const face = CATEGORIES.indexOf(c) + 1
    if (face <= 6 && raw >= 3 * face) return raw + 14
    return c === 'choice' ? raw - 11 : raw
  }
  const category = open.reduce((a, b) => value(b) > value(a) ? b : a)
  const score: YAction = { type: 'score', category }
  if (strategy === 'quick' || rolls === 3 || dice.every(d => d === dice[0])) return score
  if (open.includes('largeStraight') && scoreFor(dice, 'largeStraight', sheet)) return score
  if (open.includes('fullHouse') && scoreFor(dice, 'fullHouse', sheet)) return score

  // 스트레이트까지 한 개 남았으면 중복을 빼고, 보통은 가장 많이 모인 눈을 남긴다.
  const indices = dice.map((_, i) => i)
  const unique = indices.filter(i => dice.indexOf(dice[i]) === i)
  if (open.includes('largeStraight') && unique.length === 4 && !(dice.includes(1) && dice.includes(6))) {
    return { type: 'roll', keep: unique }
  }
  if (open.includes('smallStraight') && scoreFor(dice, 'smallStraight', sheet)) return score
  const count = (face: number) => dice.filter(d => d === face).length
  const rank = (face: number) => count(face) * 10 + face
  const best = dice.reduce((a, b) => rank(b) > rank(a) ? b : a)
  const keep = indices.filter(i => dice[i] === best || (open.includes('fullHouse') && count(dice[i]) === 2))
  return { type: 'roll', keep }
}

export function simulateSolo(seed: number, strategy: Strategy) {
  const bytes = new Uint8Array(16)
  new DataView(bytes.buffer).setUint32(12, seed)
  const puzzle = soloLogic.pickPuzzle(rngFromSeed(bytes), {})
  let state = soloLogic.initState(puzzle, ctx)
  let taps = 0
  while (!soloLogic.isFinished(state, ctx)) {
    const action = choose(state.board, strategy)
    if (action.type === 'roll') {
      const prev = state.board.kept ?? []
      taps += prev.filter(i => !action.keep.includes(i)).length + action.keep.filter(i => !prev.includes(i)).length
    }
    const r = soloLogic.apply(puzzle, state, action, ctx)
    if ('error' in r) throw new Error(r.error)
    state = r.state
  }
  return { score: soloLogic.score(state, ctx), rolls: state.rollCount, taps }
}

// 운영 간격 실측 전 가정(초). 굴림 버튼 0.35, 고정/해제 0.3, 재굴림 판단 1, 칸 선택 1.8,
// 3D는 마지막 주사위가 멈출 때까지 약 0.75초(diceMotion.toss), 2D는 대기 없음.
export function intervalSec(game: ReturnType<typeof simulateSolo>, motion: boolean, pause = 10) {
  return game.rolls * (0.35 + (motion ? 0.75 : 0)) + game.taps * 0.3 +
    (game.rolls - CATEGORIES.length) + CATEGORIES.length * 1.8 + pause
}
