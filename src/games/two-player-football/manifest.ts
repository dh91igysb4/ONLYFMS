import type { Manifest } from '../types.ts'
import { GOAL_CHOICES } from './logic.ts'

export const manifest: Manifest = {
  id: 'two-player-football',
  name: 'Two player football',
  description: '원판을 튕겨 먼저 정한 골 수를 넣으면 이긴다',
  hidden: false,
  topic: 'football',
  category: 'duel',
  modes: { daily: false, contest: false, free: false },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [
    {
      key: 'goals',
      label: '목표 골',
      choices: GOAL_CHOICES.map((n) => ({ value: String(n), label: `${n}골` })),
      default: '3',
    },
  ],
  duel: { turnSeconds: { choices: [15, 30, 45], default: 30 }, sameScreen: true },
}
