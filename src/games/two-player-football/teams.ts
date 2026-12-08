// Two player football 국가대표 팀 (설계 docs/superpowers/specs/2026-12-09-two-player-football-teams-time-design.md §3).
// 국가 이름과 유니폼 색만 쓴다(국기·엠블럼 없음). 능력치는 각 1~5, 합 9. 3단계가 v2 수치와 같다.
// 순수 데이터·함수, 외부 의존 없음(서버 공용).

export type Level = 1 | 2 | 3 | 4 | 5
/** 원판 무늬: 단색, 세로 줄, 체크 */
export type Pattern = 'solid' | 'stripes' | 'checks'
/** 유니폼: 바탕색, 테·무늬 색, 등번호 색 (#rrggbb) */
export type Kit = { main: string; trim: string; number: string; pattern: Pattern }
export type Team = { id: string; name: string; aim: Level; power: Level; time: Level; home: Kit; away: Kit }

const kit = (main: string, trim: string, number: string, pattern: Pattern = 'solid'): Kit => ({ main, trim, number, pattern })

export const TEAMS: readonly Team[] = [
  { id: 'bra', name: '브라질', aim: 4, power: 3, time: 2, home: kit('#f7d117', '#009b3a', '#0b3d91'), away: kit('#1f4fa8', '#f7d117', '#ffffff') },
  { id: 'arg', name: '아르헨티나', aim: 5, power: 2, time: 2, home: kit('#75aadb', '#ffffff', '#1b2a4a', 'stripes'), away: kit('#1b2a4a', '#75aadb', '#ffffff') },
  { id: 'fra', name: '프랑스', aim: 3, power: 4, time: 2, home: kit('#1f3a93', '#ffffff', '#ffffff'), away: kit('#f4f4f4', '#1f3a93', '#1f3a93') },
  { id: 'ger', name: '독일', aim: 3, power: 3, time: 3, home: kit('#f4f4f4', '#111111', '#111111'), away: kit('#262626', '#f4f4f4', '#ffffff') },
  { id: 'esp', name: '스페인', aim: 4, power: 2, time: 3, home: kit('#c60b1e', '#ffc400', '#ffc400'), away: kit('#1d2b5c', '#ffc400', '#ffffff') },
  { id: 'eng', name: '잉글랜드', aim: 2, power: 4, time: 3, home: kit('#f4f4f4', '#1d2b5c', '#1d2b5c'), away: kit('#c8102e', '#ffffff', '#ffffff') },
  { id: 'por', name: '포르투갈', aim: 2, power: 5, time: 2, home: kit('#8b1a2b', '#1e7a3c', '#ffffff'), away: kit('#f4f4f4', '#8b1a2b', '#8b1a2b') },
  { id: 'ita', name: '이탈리아', aim: 3, power: 2, time: 4, home: kit('#1f5fbf', '#ffffff', '#ffffff'), away: kit('#f4f4f4', '#1f5fbf', '#1f5fbf') },
  { id: 'ned', name: '네덜란드', aim: 2, power: 3, time: 4, home: kit('#f36c21', '#111111', '#111111'), away: kit('#1d2b5c', '#f36c21', '#ffffff') },
  { id: 'bel', name: '벨기에', aim: 3, power: 5, time: 1, home: kit('#c8102e', '#111111', '#ffd100'), away: kit('#f4f4f4', '#c8102e', '#c8102e') },
  { id: 'kor', name: '대한민국', aim: 2, power: 2, time: 5, home: kit('#cd2e3a', '#0047a0', '#ffffff'), away: kit('#f4f4f4', '#cd2e3a', '#0047a0') },
  { id: 'jpn', name: '일본', aim: 4, power: 1, time: 4, home: kit('#1d2088', '#ffffff', '#ffffff'), away: kit('#f4f4f4', '#1d2088', '#1d2088') },
  { id: 'cro', name: '크로아티아', aim: 4, power: 4, time: 1, home: kit('#e01b22', '#ffffff', '#1d2b5c', 'checks'), away: kit('#1d2b5c', '#e01b22', '#ffffff') },
]

/** 시간 초과로 팀을 못 고르면 넣는 팀(능력치 3·3·3) */
export const DEFAULT_TEAM = 'ger'

export function teamById(id: string | null | undefined): Team | null {
  return TEAMS.find((t) => t.id === id) ?? null
}

export function isTeamId(x: unknown): x is string {
  return typeof x === 'string' && TEAMS.some((t) => t.id === x)
}

// 능력치 단계 → 수치. 2026-12-09 사용자: 차이가 너무 심하지 않게, 다들 기본은 하도록 → 폭을 좁게
/** 파워: 최대 당김(u) */
export const PULL_BY_LEVEL = [145, 152, 160, 168, 175] as const
/** 에임: 조준선 길이(u, 화면 전용) */
export const AIM_BY_LEVEL = [180, 210, 240, 270, 300] as const
/** 시간: 대국 차례 시간에 곱하는 배율 */
export const TIME_BY_LEVEL = [0.8, 0.9, 1.0, 1.1, 1.2] as const

/** 팀이 없으면(고르기 전) 3단계 */
export const pullMaxOf = (t: Team | null): number => PULL_BY_LEVEL[(t?.power ?? 3) - 1]
export const aimLenOf = (t: Team | null): number => AIM_BY_LEVEL[(t?.aim ?? 3) - 1]
export const timeMulOf = (t: Team | null): number => TIME_BY_LEVEL[(t?.time ?? 3) - 1]

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** 두 색이 비슷한가(RGB 거리) */
export function similar(a: string, b: string): boolean {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  const d = Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2)
  return d < 110
}

/** 두 좌석의 유니폼. 같은 팀이거나 홈 색이 비슷하면 좌석 1이 원정 색 */
export function kitsFor(t0: Team | null, t1: Team | null): [Kit | null, Kit | null] {
  const k0 = t0?.home ?? null
  let k1 = t1?.home ?? null
  if (t0 && t1 && k0 && k1 && (t0.id === t1.id || similar(k0.main, k1.main))) k1 = t1.away
  return [k0, k1]
}
