import type { Manifest } from '../types.ts'

export const manifest: Manifest = {
  id: 'aim-range',
  name: '에임 훈련장',
  description: '1인칭 에임 연습. 플릭·무빙·리드·추적·머리 높이·반동 제어',
  hidden: false,
  modes: { daily: false, contest: false, free: true },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [
    {
      key: 'mode',
      label: '모드',
      choices: [
        { value: 'flick', label: '플릭' },
        { value: 'strafe', label: '무빙 한 발' },
        { value: 'lead', label: '투사체 리드' },
        { value: 'track', label: '추적' },
        { value: 'head', label: '머리 높이' },
        { value: 'spray', label: '반동 제어' },
      ],
      default: 'flick',
    },
    {
      key: 'recoil',
      label: '반동(반동 제어 모드)',
      choices: [
        { value: 'low', label: '약' },
        { value: 'mid', label: '중' },
        { value: 'high', label: '강' },
        { value: 'custom', label: '직접 조절(기록 없음)' },
      ],
      default: 'mid',
    },
  ],
  freeStats: 'score',
  freeBestOnly: true,
  scoreMax: 1000,
  scoreDecimals: 0,
  gold: { perPoint: 0.3181, playCap: 800, minPlaySec: 3 },
}
