import type { Manifest } from '../types.ts'
import { MAPS } from './maps.ts'

export const manifest: Manifest = {
  id: 'stickman-battle',
  name: 'stickman wars',
  description: '막대 인간 팀이 번갈아 한 명씩 걷고 수류탄·총·발차기로 상대 팀을 쓰러뜨린다',
  hidden: false,
  category: 'duel',
  modes: { daily: false, contest: false, free: false },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  options: [
    {
      key: 'team',
      label: '팀 인원',
      choices: ['1', '2', '3', '4', '5'].map((v) => ({ value: v, label: `${v}명` })),
      default: '3',
    },
    {
      key: 'map',
      label: '맵',
      choices: [{ value: 'random', label: '무작위' }, ...MAPS.map((m) => ({ value: m.id, label: m.name }))],
      default: 'random',
    },
  ],
  duel: { turnSeconds: { choices: [30, 45, 60], default: 45 }, sameScreen: true },
}
