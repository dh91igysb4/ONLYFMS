import type { Manifest } from '../types.ts'

export const manifest: Manifest = {
  id: 'fishing',
  name: '펨타듀 밸리',
  shortName: '밸리',
  description: '낚시·내 섬·농장·폐광을 오가는 밸리 생활 게임',
  hidden: false,
  modes: { daily: false, contest: false, free: false },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [],
  category: 'world',
  preview: true,
  avatar: { label: '낚시꾼' },
  records: [
    { key: 'total_earned', label: '누적 수익', unit: 'JWD' },
    { key: 'biggest', label: '최대어', unit: 'cm' },
    { key: 'dex', label: '도감', unit: '종' },
    { key: 'challenges', label: '도전과제', unit: '개' },
    { key: 'isle_cleared', label: '섬 개간', unit: '구역' },
    { key: 'house', label: '집', unit: '단계' },
    { key: 'deco', label: '섬 꾸미기', unit: '개' },
    // 데일리 과제·업적(v31): 받은 업적 단계의 점수 합
    { key: 'achv', label: '업적 점수', unit: '점' },
    // 개인 농장(v34): 지은 시설 수
    { key: 'farm_built', label: '농장 시설', unit: '개' },
  ],
}
