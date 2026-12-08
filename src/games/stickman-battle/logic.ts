// 스틱맨 배틀 규칙 (설계 docs/superpowers/specs/2026-12-08-stickman-battle-design.md §4·§6). 순수 함수, 외부 의존 없음.
import type { DuelLogic, DuelResult, Seat } from '../types.ts'
import { getMap, MAPS } from './maps.ts'
import { replay, WALK_STEPS_MAX, type TurnAction, type Unit } from './physics.ts'

/** 대국이 끝나지 않는 경우만 막는 안전 상한(원작에 없음). 이 턴 수에 닿으면 남은 체력 합계로 가린다 */
export const TURN_CAP = 80
export const HP_MAX = 100
export const TEAM_CHOICES = ['1', '2', '3', '4', '5']
/** 막대 인간 이름 최대 글자 수 */
export const NAME_MAX = 8

export type Last = { seat: Seat; unit: number; action: TurnAction; from: Unit[][] }

export type SState = {
  v: 1
  map: string
  units: [Unit[], Unit[]]
  /** 좌석마다 다음 차례 막대 인간 번호(죽었으면 그 뒤 살아 있는 사람) */
  next: [number, number]
  turn: Seat
  moves: number
  last: Last | null
  /** 좌석마다 막대 인간 이름. 비어 있거나 없으면 번호로 보인다(v1 상태에는 없다) */
  names?: [string[], string[]]
}

export const alive = (team: Unit[]) => team.filter((u) => u.hp > 0).length
const hpSum = (team: Unit[]) => team.reduce((a, u) => a + u.hp, 0)

/** 이번 차례에 움직일 막대 인간 번호. 팀이 모두 죽었으면 -1 */
export function actorOf(state: SState, seat: Seat): number {
  const team = state.units[seat]
  for (let k = 0; k < team.length; k++) {
    const i = (state.next[seat] + k) % team.length
    if (team[i].hp > 0) return i
  }
  return -1
}

function isOver(state: SState): boolean {
  return alive(state.units[0]) === 0 || alive(state.units[1]) === 0 || state.moves >= TURN_CAP
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** 이름 정리: 앞뒤 공백·제어 문자를 빼고 NAME_MAX 글자로 자른다 */
export function cleanName(v: string): string {
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
  return Array.from(t).slice(0, NAME_MAX).join('')
}

/** 화면에 보일 이름 */
export function unitName(state: SState, seat: Seat, i: number): string {
  const n = state.names?.[seat]?.[i]
  return n ? n : `${i + 1}번`
}

/** 행동 모양 검사. 맞으면 null, 아니면 오류 코드 */
export function checkAction(a: unknown): string | null {
  if (typeof a !== 'object' || a === null) return 'invalid_action'
  const o = a as Record<string, unknown>
  if (!Array.isArray(o.walk) || o.walk.length > WALK_STEPS_MAX) return 'invalid_walk'
  let total = 0
  for (const e of o.walk) {
    if (!Array.isArray(e) || e.length !== 2 || !isInt(e[0]) || !isInt(e[1])) return 'invalid_walk'
    if (e[0] < 0 || e[0] > 7 || e[1] < 1) return 'invalid_walk'
    total += e[1]
  }
  if (total > WALK_STEPS_MAX) return 'invalid_walk'
  if (o.names !== undefined) {
    if (!Array.isArray(o.names) || o.names.length > 5) return 'invalid_names'
    for (const n of o.names) {
      if (typeof n !== 'string' || cleanName(n) !== n || Array.from(n).length > NAME_MAX) return 'invalid_names'
    }
  }
  const w = o.weapon
  if (w !== 'grenade' && w !== 'rifle' && w !== 'kick' && w !== 'stay') return 'invalid_weapon'
  if (w === 'stay') return null
  const aim = o.aim
  if (!Array.isArray(aim) || aim.length !== 2 || !isInt(aim[0]) || !isInt(aim[1])) return 'invalid_aim'
  if (Math.abs(aim[0]) > 1000 || Math.abs(aim[1]) > 1000 || (aim[0] === 0 && aim[1] === 0)) return 'invalid_aim'
  if (w === 'kick' && aim[0] === 0) return 'invalid_aim'
  if ((w === 'grenade' || w === 'kick') && (!isInt(o.power) || o.power < 1 || o.power > 100)) return 'invalid_power'
  return null
}

/** 저장할 행동(모르는 키를 버린다) */
function clean(a: TurnAction): TurnAction {
  const out: TurnAction = { walk: a.walk.map(([b, n]) => [b, n] as [number, number]), weapon: a.weapon }
  if (a.weapon !== 'stay') out.aim = [a.aim![0], a.aim![1]]
  if (a.weapon === 'grenade' || a.weapon === 'kick') out.power = a.power
  if (a.names !== undefined) out.names = [...a.names]
  return out
}

function apply(state: SState, seat: Seat, action: TurnAction): { state: SState } | { error: string } {
  if (isOver(state)) return { error: 'game_over' }
  if (seat !== state.turn) return { error: 'not_your_turn' }
  const bad = checkAction(action)
  if (bad) return { error: bad }
  const act = clean(action)
  const idx = actorOf(state, seat)
  if (idx < 0) return { error: 'game_over' }
  const sim = replay(getMap(state.map), state.units, seat, idx, act)
  const units = sim.units as [Unit[], Unit[]]
  const next: [number, number] = [state.next[0], state.next[1]]
  next[seat] = (idx + 1) % units[seat].length
  let names = state.names
  if (act.names !== undefined) {
    const team = units[seat].length
    const mine = Array.from({ length: team }, (_, i) => act.names?.[i] ?? '')
    names = seat === 0 ? [mine, state.names?.[1] ?? []] : [state.names?.[0] ?? [], mine]
  }
  return {
    state: {
      ...state,
      units,
      next,
      ...(names ? { names } : {}),
      turn: seat === 0 ? 1 : 0,
      moves: state.moves + 1,
      last: { seat, unit: idx, action: act, from: state.units },
    },
  }
}

function init(rng: () => number, options: Record<string, string>): SState {
  const team = TEAM_CHOICES.includes(options.team) ? Number(options.team) : 3
  let mapId = options.map
  if (!MAPS.some((m) => m.id === mapId)) mapId = MAPS[Math.floor(rng() * MAPS.length) % MAPS.length].id
  const map = getMap(mapId)
  const units = [0, 1].map((s) =>
    map.spawns[s].slice(0, team).map(([x, y]) => ({ x, y, hp: HP_MAX, f: (s === 0 ? 1 : -1) as 1 | -1 })),
  ) as [Unit[], Unit[]]
  const turn: Seat = rng() < 0.5 ? 0 : 1
  return { v: 1, map: mapId, units, next: [0, 0], turn, moves: 0, last: null }
}

export const logic: DuelLogic<SState, TurnAction, SState> = {
  version: 3,
  init,
  toMove: (state) => state.turn,
  apply: (state, seat, action) => apply(state, seat, action),
  timeoutAction: () => ({ walk: [], weapon: 'stay' }),
  turnNo: (state) => state.moves,
  result(state): DuelResult {
    if (!isOver(state)) return { over: false }
    const a = alive(state.units[0])
    const b = alive(state.units[1])
    const scores: [number, number] = [a, b]
    if (a === 0 && b === 0) return { over: true, winner: null, scores }
    if (b === 0) return { over: true, winner: 0, scores }
    if (a === 0) return { over: true, winner: 1, scores }
    const ha = hpSum(state.units[0])
    const hb = hpSum(state.units[1])
    return { over: true, winner: ha > hb ? 0 : hb > ha ? 1 : null, scores }
  },
  view: (state) => state,
}
