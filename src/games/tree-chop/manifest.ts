import type { Manifest } from '../types.ts'

export const manifest: Manifest = {
  id: 'tree-chop',
  name: '나무 베기',
  description: '가지를 피해 좌우로 나무를 벤다. 기력이 떨어지면 끝',
  hidden: true,
  modes: { daily: false, contest: false, free: true },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [],
  freeStats: 'score',
  freeBestOnly: true,
  scoreMax: 2500,
  scoreDecimals: 0,
  gold: { perPoint: 0.5131, playCap: 800, minPlaySec: 3 },
}
