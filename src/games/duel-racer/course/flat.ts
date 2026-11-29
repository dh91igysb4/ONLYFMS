// 평지(연습 전용, 2026-11-29 사용자 요청): 아무것도 없는 넓은 평면. 폭 400m × 길이 3km 직선이라 어디로 달려도 도로 위다.
// 벽·상자·잔디가 없어 드리프트 조정(physics/tune.ts)을 시험하기 좋다. 대국 맵(COURSE_IDS)에는 넣지 않는다.
import { checkpointsOf, startOf } from './build.ts'
import type { Course, Vec3 } from './types.ts'

const LENGTH = 3000
const WIDTH = 400

function build(): Course {
  const centerline: Vec3[] = []
  for (let z = 0; z <= LENGTH; z += 4) centerline.push({ x: 0, y: 0, z })
  const { checkpoints, finish } = checkpointsOf(centerline)
  return {
    id: 'flat',
    theme: 'plain',
    centerline,
    width: centerline.map(() => WIDTH),
    bank: centerline.map(() => 0),
    boxes: [],
    checkpoints,
    finish,
    start: startOf(centerline),
    walls: false,
  }
}

export const flat: Course = build()
