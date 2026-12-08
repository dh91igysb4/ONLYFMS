// 레이싱 멀티 판정(로직 v9~, v26 좌석별 차 cars, 멀티 설계 §4). 레이스는 브라우저에서 실시간으로 돌고, 서버는 2~6명 결과 보고만 맞춘다.
// 순수 함수만, 외부 의존 없음 (Deno 호환). three·rapier·physics/·render/·net/를 import하지 않는다.
import type { MultiLogic, MultiResult } from '../types.ts'
import { CAR_IDS, COURSE_IDS, RACE_SECONDS, TICK_HZ } from './constants.ts'

/**
 * 한 좌석의 보고. my: 내 완주 틱(미완주 null). seen[좌석]: 그 좌석이 알려 준 그 좌석 완주 틱(모르면 null·없음).
 * cars[좌석]: 경주 동안 본 그 좌석의 차(내 차 포함, 고정 차 방에서 맞춰 본다). met: 누구든 한 번이라도 소식을 받았다.
 * abort: 출발 전 화면 버전이 달라 달리지 않았다.
 */
export type RacerReport = {
  my: number | null
  seen: Record<string, number | null>
  cars?: Record<string, string>
  met?: boolean
  abort?: boolean
}
export type RacerMode = 'speed' | 'item'
/**
 * car: 'free'(각자 고름) 또는 모두가 탈 차 id. mode: 스피드전·아이템전(아이템전 설계 §3). seed: 아이템 뽑기 씨앗(u32).
 * cars: 좌석별 차(고르기 단계에서 정함, v26). 'free'는 모르는 좌석(옛 판)
 */
export type RacerState = { course: string; car: string; mode: RacerMode; seed: number; cars?: string[]; reports: (RacerReport | null)[] }
export type RacerView = { course: string; car: string; mode: RacerMode; seed: number; seats: number; cars: string[] }

const MAX_TICKS = RACE_SECONDS * TICK_HZ
const validTicks = (v: unknown): v is number | null =>
  v === null || (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MAX_TICKS)
const isCar = (v: unknown): v is string => typeof v === 'string' && (CAR_IDS as readonly string[]).includes(v)

export const logic: MultiLogic<RacerState, RacerView> = {
  version: 26,
  init(rng, options, seats, picks) {
    // 방장이 고른 맵, 무작위(또는 모르는 값)면 서버 난수로
    const chosen = (COURSE_IDS as readonly string[]).includes(options.course) ? options.course : null
    const course = chosen ?? COURSE_IDS[Math.min(COURSE_IDS.length - 1, Math.floor(rng() * COURSE_IDS.length))]
    const car = isCar(options.car) ? options.car : 'free'
    const mode: RacerMode = options.mode === 'item' ? 'item' : 'speed'
    const seed = Math.min(2 ** 32 - 1, Math.floor(rng() * 2 ** 32))
    // 좌석별 차: 고정 차 방이면 모두 그 차, 아니면 고르기 단계에서 고른 차(없거나 틀리면 'free' = 모름)
    const cars = Array.from({ length: seats }, (_, i) => (car !== 'free' ? car : isCar(picks?.[i]) ? picks![i] : 'free'))
    return { course, car, mode, seed, cars, reports: Array.from({ length: seats }, () => null) }
  },
  report(state, seat, payload) {
    const n = state.reports.length
    if (!Number.isInteger(seat) || seat < 0 || seat >= n) return { error: 'bad_seat' }
    if (state.reports[seat] !== null) return { error: 'already_reported' }
    if (typeof payload !== 'object' || payload === null) return { error: 'bad_report' }
    const q = payload as { my?: unknown; seen?: unknown; cars?: unknown; met?: unknown; abort?: unknown }
    const flag = (v: unknown) => v === undefined || typeof v === 'boolean'
    const seatKey = (k: string) => /^\d$/.test(k) && Number(k) < n
    if (!validTicks(q.my) || !flag(q.met) || !flag(q.abort)) return { error: 'bad_report' }
    if (typeof q.seen !== 'object' || q.seen === null || Array.isArray(q.seen)) return { error: 'bad_report' }
    const seen: Record<string, number | null> = {}
    for (const [k, v] of Object.entries(q.seen)) {
      if (!seatKey(k) || !validTicks(v)) return { error: 'bad_report' }
      seen[k] = v
    }
    const r: RacerReport = { my: q.my, seen }
    if (q.cars !== undefined) {
      if (typeof q.cars !== 'object' || q.cars === null || Array.isArray(q.cars)) return { error: 'bad_report' }
      const cars: Record<string, string> = {}
      for (const [k, v] of Object.entries(q.cars)) {
        if (!seatKey(k) || !isCar(v)) return { error: 'bad_report' }
        cars[k] = v
      }
      r.cars = cars
    }
    if (q.met === true) r.met = true
    if (q.abort === true) r.abort = true
    const reports = [...state.reports]
    reports[seat] = r
    return { state: { ...state, reports } }
  },
  reportTimeout() {
    return { my: null, seen: {} }
  },
  result(state): MultiResult {
    if (state.reports.some((r) => r === null)) return { over: false }
    const rs = state.reports as RacerReport[]
    const VOID = { over: true, void: true } as const
    // 출발 전 버전이 달라 멈춘 판, 아무도 서로 소식을 듣지 못한 판(출발 전 연결 실패)은 무효
    if (rs.some((r) => r.abort) || !rs.some((r) => r.met)) return VOID
    // 누군가 알려 준 기록이 그 사람 보고와 다르면 판정할 수 없다. 모르는 값(null·없음)은 건너뛴다
    for (let i = 0; i < rs.length; i++) {
      for (const [k, v] of Object.entries(rs[i].seen)) {
        const j = Number(k)
        if (j !== i && v !== null && v !== rs[j].my) return VOID
      }
    }
    // 정해진 차(고정 차 방·고르기 단계)와 다른 차로 보인 좌석이 있으면 무효
    const expected = (k: string) => state.cars?.[Number(k)] ?? state.car
    if (rs.some((r) => Object.entries(r.cars ?? {}).some(([k, c]) => expected(k) !== 'free' && c !== expected(k)))) return VOID
    if (rs.every((r) => r.my === null)) return VOID
    return { over: true, ticks: rs.map((r) => r.my) }
  },
  view(state) {
    const cars = state.cars ?? state.reports.map(() => state.car)
    return { course: state.course, car: state.car, mode: state.mode ?? 'speed', seed: state.seed ?? 0, seats: state.reports.length, cars }
  },
}
