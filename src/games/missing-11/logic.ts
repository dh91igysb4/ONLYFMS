// Missing 11 규칙 (설계 docs/superpowers/specs/2026-12-01-missing-11-design.md §5). 순수 함수만, 외부 의존 없음 (Deno 호환).
// 라인업은 Puzzle에 스냅샷으로 저장한다 — data.ts가 갱신돼도 이전 버전이 출제한 판을 그대로 풀 수 있다.
import type { Ctx, GameLogic, PlatformAction } from '../types.ts'
import { MATCHES, type Comp, type Hint, type Match, type Player, type SlotCode } from './data.ts'

export const MAX_TRIES = 6
export const HINT_PENALTY = 0.5
const SIZE = 11

export type Color = 'g' | 'y' | 'x'
export type Puzzle = {
  key: string
  match: Omit<Match, 'home' | 'away'> & { homeName: string; awayName: string; homeKit: [string, string]; awayKit: [string, string] }
  side: 'home' | 'away'
  formation: string
  players: Player[]
}
export type Action = { type: 'guess'; slot: number; word: string } | { type: 'hint'; slot: number }
export type Cell = { tries: { word: string; colors: Color[] }[]; status: 'open' | 'solved' | 'failed'; hint: boolean }
export type State = { puzzle: Puzzle; cells: Cell[]; gaveUp: boolean }
export type PublicCell = {
  slot: SlotCode; shirt: number; captain: boolean; goals: number
  /** 글자는 '.', 기호는 그대로 */
  mask: string
  tries: Cell['tries']; status: Cell['status']
  /** solved면 shirtName, 아니면 null */
  name: string | null
  hint: Hint | null
}
export type PublicState = {
  match: Puzzle['match']; side: Puzzle['side']; formation: string
  cells: PublicCell[]; gaveUp: boolean; solved: number; hintsUsed: number
}
export type Reveal = { players: { shirtName: string; nameKo: string }[] }

const COMP_GROUPS: Record<string, Comp[]> = {
  intl: ['월드컵', '유로'],
  europe: ['챔스', 'UEFA컵/유로파'],
  league: ['EPL', '라리가', '세리에A', '분데스리가', '리그1'],
}

const TIERS: readonly string[] = ['easy', 'normal', 'hard']

/** 출제 후보(match, side): 대회로 거르고(비면 전체) 그 안에서 난이도로 거른다(비면 대회만). excluded 팀은 뺀다 */
export function selectPool(matches: Match[], options: Record<string, string>): { m: Match; side: 'home' | 'away' }[] {
  const pairs = (ms: Match[]) => ms.flatMap((m) => (['home', 'away'] as const).filter((side) => m[side].playable).map((side) => ({ m, side })))
  const comps = COMP_GROUPS[options.competition ?? 'all']
  let pool = pairs(comps ? matches.filter((m) => comps.includes(m.comp)) : matches)
  if (pool.length === 0) pool = pairs(matches)
  const tier = options.tier
  if (tier && TIERS.includes(tier)) {
    const byTier = pool.filter(({ m, side }) => m[side].tier === tier)
    if (byTier.length) pool = byTier
  }
  return pool
}

/** 대문자, 악센트 제거, A–Z 밖 문자 제거 */
export function normalizeWord(input: string): string {
  return input.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '')
}

/** 표준 워들 판정: 초록 먼저, 남은 정답 글자 개수만큼만 노랑 */
export function judge(answer: string, guess: string): Color[] {
  const colors: Color[] = Array.from(guess, () => 'x')
  const left: Record<string, number> = {}
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) colors[i] = 'g'
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1
  }
  for (let i = 0; i < guess.length; i++) {
    if (colors[i] === 'g') continue
    if ((left[guess[i]] ?? 0) > 0) {
      colors[i] = 'y'
      left[guess[i]]--
    }
  }
  return colors
}

const answerOf = (p: Player) => normalizeWord(p.shirtName)
const maskOf = (name: string) => name.replace(/[A-Za-z]/g, '.')
const round2 = (n: number) => Math.round(n * 100) / 100

function solvedCount(s: State): number {
  return s.cells.filter((c) => c.status === 'solved').length
}
function hintsUsed(s: State): number {
  return s.cells.filter((c) => c.hint).length
}
function finished(s: State): boolean {
  return s.gaveUp || s.cells.every((c) => c.status !== 'open')
}

export const logic: GameLogic<Puzzle, Action, State, PublicState> = {
  version: 3,

  pickPuzzle(rng, options) {
    const pool = selectPool(MATCHES, options)
    const { m, side } = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
    const { home, away, ...rest } = m
    const team = side === 'home' ? home : away
    return {
      key: `${m.id}-${side}`,
      match: { ...rest, homeName: home.name, awayName: away.name, homeKit: [...home.kit], awayKit: [...away.kit] },
      side,
      formation: team.formation,
      players: team.players.map((p) => ({ ...p, hint: { ...p.hint } })),
    }
  },

  puzzleKey(p) {
    return p.key
  },

  initState(puzzle) {
    return {
      puzzle,
      cells: puzzle.players.map(() => ({ tries: [], status: 'open' as const, hint: false })),
      gaveUp: false,
    }
  },

  apply(_puzzle, state, action: Action | PlatformAction, _ctx: Ctx) {
    if (finished(state)) return { error: '이미 끝난 게임입니다' }
    if (action.type === 'give_up') return { state: { ...state, gaveUp: true } }
    if (action.type !== 'guess' && action.type !== 'hint') return { error: '알 수 없는 행동입니다' }
    const slot = action.slot
    if (!Number.isInteger(slot) || slot < 0 || slot >= state.cells.length) return { error: '선수 칸을 골라 주세요' }
    const cell = state.cells[slot]
    if (cell.status === 'solved') return { error: '이미 맞힌 선수입니다' }
    if (cell.status === 'failed') return { error: '이미 기회를 다 쓴 선수입니다' }
    const put = (c: Cell): { state: State } => ({ state: { ...state, cells: state.cells.map((x, i) => (i === slot ? c : x)) } })

    if (action.type === 'hint') {
      if (cell.hint) return { error: '이미 힌트를 열었습니다' }
      return put({ ...cell, hint: true })
    }
    if (typeof action.word !== 'string') return { error: '글자를 입력해 주세요' }
    const answer = answerOf(state.puzzle.players[slot])
    const word = normalizeWord(action.word)
    if (word.length !== answer.length) return { error: `${answer.length}글자를 넣어 주세요` }
    const tries = [...cell.tries, { word, colors: judge(answer, word) }]
    const status = word === answer ? 'solved' : tries.length >= MAX_TRIES ? 'failed' : 'open'
    return put({ ...cell, tries, status })
  },

  isFinished(state) {
    return finished(state)
  },

  // 10 × 맞힌 수 / 11 − 힌트마다 0.5, 최저 0, 소수 둘째 자리
  score(state) {
    return Math.max(0, round2((10 * solvedCount(state)) / SIZE - HINT_PENALTY * hintsUsed(state)))
  },

  actionCount(state) {
    return state.cells.reduce((n, c) => n + c.tries.length, 0)
  },

  publicState(state) {
    const cells: PublicCell[] = state.cells.map((c, i) => {
      const p = state.puzzle.players[i]
      return {
        slot: p.slot, shirt: p.shirt, captain: p.captain, goals: p.goals,
        mask: maskOf(p.shirtName),
        tries: c.tries, status: c.status,
        name: c.status === 'solved' ? p.shirtName : null,
        hint: c.hint ? p.hint : null,
      }
    })
    const { match, side, formation } = state.puzzle
    return { match, side, formation, cells, gaveUp: state.gaveUp, solved: solvedCount(state), hintsUsed: hintsUsed(state) }
  },

  reveal(puzzle): Reveal {
    return { players: puzzle.players.map((p) => ({ shirtName: p.shirtName, nameKo: p.nameKo })) }
  },
}
