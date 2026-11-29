// 산악 헤어핀 (고난도 맵, 2026-11-29 사용자 요청): 좁은 산길이 헤어핀 지그재그·시케인·S자로 쉬지 않고 꺾인다.
// 긴 직선이 없어 최고 속도를 내기 어렵다. 4차선(2026-11-29): 폭만 두 배, 길이는 같은 굽이 묶음을 한 번 더 달려 두 배
// (왼쪽 90° 굽이로 이어 붙인다. 굽이 반지름은 그대로, 이어 붙인 뒤쪽이 앞쪽과 겹치지 않는 이음은 찾아서 골랐다).
// 경로는 거북이처럼 '직진 m'·'회전(도, 반지름 m)'을 이어 그리고, 8m마다 제어점을 찍는다. 땅 높이 평지, 양옆 가드레일(2026-11-30 사용자 요청).
import { MAP_SCALE, simpleCourse, type Ctrl } from './build.ts'
import type { Course } from './types.ts'

const W = 10.5 * MAP_SCALE
/** 직진 [m] 또는 회전 [도(+ 왼쪽), 반지름 m] */
type Step = ['S', number] | ['T', number, number]

const LAP: Step[] = [
  ['S', 100],
  ['T', -90, 35], ['S', 50], ['T', 90, 28], ['S', 40],
  // 헤어핀 지그재그(오르막 길처럼 겹겹이)
  ['T', -180, 18], ['S', 85], ['T', 180, 18], ['S', 85], ['T', -180, 18], ['S', 85], ['T', 180, 18], ['S', 60],
  // 시케인
  ['T', -50, 30], ['T', 100, 30], ['T', -50, 30], ['S', 80],
  ['T', -120, 26], ['S', 40], ['T', 70, 40], ['S', 50],
  // S자 연속
  ['T', 90, 24], ['T', -90, 24], ['T', 90, 24], ['T', -90, 24], ['S', 70],
  // 마지막 헤어핀 둘과 짧은 결승 직선
  ['T', -90, 22], ['S', 80], ['T', 180, 17], ['S', 80], ['T', -180, 17], ['S', 60],
  ['T', 75, 30], ['S', 40], ['T', -75, 30], ['S', 100],
]
const PATH: Step[] = [...LAP, ['T', 90, 24], ...LAP]

function trace(): Ctrl[] {
  const out: Ctrl[] = []
  let x = 0
  let z = 0
  let h = 0 // 진행 방향 yaw(라디안), 앞 = (sin h, cos h). 왼쪽 회전 = h 증가 → 왼쪽은 +x 쪽
  const push = () => out.push([x, z, 0, W])
  push()
  const STEP = 8
  for (const st of PATH) {
    if (st[0] === 'S') {
      const len = st[1]
      const n = Math.max(1, Math.round(len / STEP))
      for (let k = 0; k < n; k++) {
        x += Math.sin(h) * (len / n)
        z += Math.cos(h) * (len / n)
        push()
      }
    } else {
      const ang = (st[1] * Math.PI) / 180
      const arc = Math.abs(ang) * st[2]
      const n = Math.max(2, Math.round(arc / STEP))
      for (let k = 0; k < n; k++) {
        h += ang / n
        x += Math.sin(h - ang / n / 2) * (arc / n)
        z += Math.cos(h - ang / n / 2) * (arc / n)
        push()
      }
    }
  }
  return out
}

const CTRL = trace()
function natural(): number {
  let l = 0
  for (let i = 1; i < CTRL.length; i++) l += Math.hypot(CTRL[i][0] - CTRL[i - 1][0], CTRL[i][1] - CTRL[i - 1][1])
  return l
}

export const touge: Course = simpleCourse({ id: 'touge', theme: 'alpine', ctrl: CTRL, targetLength: natural(), walls: true, ground: true })
