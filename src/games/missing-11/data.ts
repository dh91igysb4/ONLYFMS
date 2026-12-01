// 자동 생성: npm run football:missing-11 (scripts/football/build-missing-11.ts). 직접 고치지 않는다.
// 출처: data/missing-11/ (손으로 모은 라인업) + data/football/ (위키데이터, CC0). 바뀌면 logic.version을 올리고 play 함수를 다시 배포한다.

export type Comp = '월드컵' | '유로' | '챔스' | 'UEFA컵/유로파' | 'EPL' | '라리가' | '세리에A' | '분데스리가' | '리그1'
export type SlotCode = 'GK' | 'RB' | 'RWB' | 'RCB' | 'CB' | 'LCB' | 'LB' | 'LWB' | 'RDM' | 'CDM' | 'LDM' | 'RM' | 'RCM' | 'CM' | 'LCM' | 'LM' | 'RAM' | 'CAM' | 'LAM' | 'RW' | 'LW' | 'RF' | 'CF' | 'LF' | 'ST'
export type Hint = { kind: 'nation'; iso: string; name: string } | { kind: 'club'; name: string }
export type Player = { slot: SlotCode; shirt: number; shirtName: string; nameKo: string; captain: boolean; goals: number; hint: Hint }
/** players 11명, GK 먼저 그 뒤 데이터 순서 */
export type Team = { name: string; formation: string; kit: [shirt: string, number: string]; players: Player[] }
export type Match = { id: string; date: string; comp: Comp; stage: string; homeGoals: number; awayGoals: number; note: string; home: Team; away: Team }

export const MATCHES: Match[] = [
]
