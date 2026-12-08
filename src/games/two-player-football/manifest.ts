import type { Manifest } from '../types.ts'
import { GOAL_CHOICES, MINUTE_CHOICES } from './logic.ts'

export const manifest: Manifest = {
  id: 'two-player-football',
  name: 'Two player football',
  description: '국가대표 팀을 골라 원판을 튕겨 골을 넣는다. 정한 골 수를 먼저 넣거나, 정한 시간 동안 더 많이 넣으면 이긴다',
  hidden: false,
  topic: 'football',
  category: 'duel',
  modes: { daily: false, contest: false, free: false },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [
    {
      key: 'goals',
      label: '경기 방식',
      choices: [
        ...GOAL_CHOICES.map((n) => ({ value: String(n), label: `${n}골 먼저` })),
        ...MINUTE_CHOICES.map((m) => ({ value: `t${m}`, label: `${m}분 경기` })),
      ],
      default: '3',
    },
  ],
  duel: { turnSeconds: { choices: [15, 30, 45], default: 30 }, sameScreen: true },
}
