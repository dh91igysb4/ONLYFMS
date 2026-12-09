import type { Manifest } from '../types.ts'
import { DEFAULT_GOAL, GOAL_CHOICES, MAP_CHOICES } from './logic.ts'
import { MAP_NAMES } from './maps.ts'

// 함정 깔고 달리는 파티 플랫포머(설계 docs/superpowers/specs/2026-12-09-trap-party-design.md).
// 멀티 방(2~5명), 판 하나 = 매치 전체. 고르기·배치·달리기는 브라우저끼리 진행하고 끝에 점수표를 대조한다.
export const manifest: Manifest = {
  id: 'fem-trap',
  // 화면에 보이는 이름은 여기 한 곳에서만 정한다(게임 화면·목록·방 모두 이 값을 쓴다).
  name: '펨치홀',
  description: '상자에서 고른 사물로 함정을 깔고, 모두 함께 골까지 달린다',
  hidden: false,
  category: 'multi',
  modes: { daily: false, contest: false, free: false },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [
    {
      key: 'map',
      label: '맵',
      choices: [{ value: 'random', label: '무작위' }, ...MAP_CHOICES.map((id) => ({ value: id, label: MAP_NAMES[id] }))],
      default: 'random',
    },
    {
      key: 'goal',
      label: '목표 점수',
      choices: GOAL_CHOICES.map((g) => ({ value: String(g), label: `${g}점` })),
      default: String(DEFAULT_GOAL),
    },
  ],
  // 판 마감 1시간(20라운드 상한 약 32분 + 여유). raceSeconds는 쓰지 않는다
  multi: { maxPlayers: 5, startDelaySec: 3, raceSeconds: 0, matchSeconds: 3600, practice: true },
}
