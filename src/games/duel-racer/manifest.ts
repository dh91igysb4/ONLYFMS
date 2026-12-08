import type { Manifest } from '../types.ts'
import { CAR_IDS, CARS, COURSE_IDS, COURSE_NAMES, MATCH_SECONDS, PICK_SECONDS, RACE_SECONDS, START_DELAY_SEC, TICK_HZ } from './constants.ts'

// 멀티(방, 최대 6명, 멀티 설계 §2·§4): 방장이 맵·차를 고른다. matchSeconds가 판 마감(출발 지연 + 경주 + 보고 유예)이다.
export const manifest: Manifest = {
  id: 'duel-racer',
  // 화면 이름은 사용자가 정한다(설계 머리말). 정해지면 바꾼다.
  name: '레이싱',
  description: '최대 6명이 부딪히며 달린다',
  hidden: false,
  category: 'multi',
  modes: { daily: false, contest: false, free: false },
  puzzleSource: 'generate',
  dailyTimeLimitSec: null,
  // 맵: 방장이 고른다(무작위면 서버가 정한다, logic.init). 차: 자유(각자 고름) 또는 모두 같은 차
  options: [
    {
      key: 'mode',
      label: '모드',
      choices: [{ value: 'speed', label: '스피드전' }, { value: 'item', label: '아이템전' }],
      default: 'speed',
    },
    {
      key: 'course',
      label: '맵',
      choices: [{ value: 'random', label: '무작위' }, ...COURSE_IDS.map((id) => ({ value: id, label: COURSE_NAMES[id] }))],
      default: 'random',
    },
    {
      key: 'car',
      label: '차',
      choices: [{ value: 'free', label: '자유' }, ...CAR_IDS.map((id) => ({ value: id, label: CARS[id].name }))],
      default: 'free',
    },
  ],
  multi: {
    maxPlayers: 6, startDelaySec: START_DELAY_SEC, raceSeconds: RACE_SECONDS, matchSeconds: MATCH_SECONDS,
    // 방장이 시작하면 각자 차를 고르고 준비한다(2026-12-08 사용자 요청). 차가 고정인 방은 준비만
    pick: { option: 'car', free: 'free', seconds: PICK_SECONDS },
    timeAttack: { tickHz: TICK_HZ, courses: COURSE_IDS.map((id) => ({ key: id, label: COURSE_NAMES[id] })) },
  },
}
