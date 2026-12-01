import { FREE_DAILY_CAP } from '../economy.ts'
import type { Manifest } from '../types.ts'

export const manifest: Manifest = {
  id: 'missing-11',
  name: 'Missing 11',
  description: '명경기 선발 라인업의 빈칸 11명을 워들로 맞힌다',
  hidden: false,
  topic: 'football',
  modes: { daily: false, contest: false, free: true },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  freeStats: 'score',
  options: [
    {
      key: 'competition',
      label: '대회',
      choices: [
        { value: 'all', label: '모든 대회' },
        { value: 'intl', label: '월드컵·유로' },
        { value: 'europe', label: '챔스·유로파' },
        { value: 'league', label: '리그' },
      ],
      default: 'all',
    },
    {
      key: 'tier',
      label: '난이도',
      choices: [
        { value: 'all', label: '모든 난이도' },
        { value: 'easy', label: '쉬움' },
        { value: 'normal', label: '보통' },
        { value: 'hard', label: '어려움' },
      ],
      default: 'all',
    },
  ],
  gold: { perPoint: 19, playCap: 200, dailyCap: FREE_DAILY_CAP },
}
