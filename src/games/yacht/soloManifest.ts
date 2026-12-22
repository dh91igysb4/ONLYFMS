import type { Manifest } from '../types.ts'
import { SCORE_MAX } from './solo.ts'

/** 대전의 yacht ID와 분리해 자유 플레이 최고 점수만 집계한다. */
export const soloManifest: Manifest = {
  id: 'yacht-solo',
  name: '요트 다이스',
  description: '주사위 5개로 점수표 13칸을 채우면 최종 점수에 따라 JWD를 받습니다.',
  hidden: false,
  modes: { daily: false, contest: false, free: true },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [],
  freeStats: 'score',
  freeBestOnly: true,
  scoreMax: SCORE_MAX,
  scoreDecimals: 0,
  gold: { perPoint: 1.12, scoreMidpoint: 200, playCap: 1090, minPlaySec: 3 },
  fame: false,
}
