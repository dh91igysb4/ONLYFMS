import type { Manifest } from '../types.ts'

/** 골키퍼: 학교 운동장 북쪽 골대에서 리매치식 골키퍼(1인칭)로 슛 20개를 막는다. 숨김으로 먼저 올린다. */
export const manifest: Manifest = {
  id: 'goalkeeper',
  name: '골키퍼',
  description: '학교 운동장에서 날아오는 슛을 막는다',
  hidden: true,
  modes: { daily: false, contest: false, free: true },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [
    {
      key: 'dist',
      label: '슈팅 거리',
      choices: [
        { value: 'mix', label: '섞어서' },
        { value: 'near', label: '가까이(일대일)' },
        { value: 'mid', label: '박스 앞' },
        { value: 'far', label: '멀리' },
      ],
      default: 'mix',
    },
  ],
  freeStats: 'score',
  freeBestOnly: true,
  scoreMax: 1000,
  scoreDecimals: 0,
  gold: { perPoint: 0.5236, playCap: 1200, minPlaySec: 3, optionScale: { option: 'dist', pct: 70 } },
  fame: false,
}
