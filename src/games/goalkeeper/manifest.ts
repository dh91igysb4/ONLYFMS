import type { Manifest } from '../types.ts'

/** 골키퍼: 학교 운동장 북쪽 골대에서 20차례의 공격을 막는 자유 플레이. */
export const manifest: Manifest = {
  id: 'goalkeeper',
  name: 'goalkeeper',
  description: '경기과학고 운동장에서 골문을 지키고 선방을 다시 본다',
  hidden: false,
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
