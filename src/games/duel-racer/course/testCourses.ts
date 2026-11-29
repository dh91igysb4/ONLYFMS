// 테스트 전용 코스: 넓은 평지 직선, 평지 + 점프대. 운영 코스 등록부에 넣지 않는다.
import type { Course, Vec3 } from './types.ts'

function straight(length: number, width: number): Pick<Course, 'centerline' | 'width' | 'bank'> {
  const centerline: Vec3[] = []
  for (let z = 0; z <= length; z += 4) centerline.push({ x: 0, y: 0, z })
  return { centerline, width: centerline.map(() => width), bank: centerline.map(() => 0) }
}

/** 2km 직선, 폭 200m(드리프트·전복 시험용), 벽 없음, 300m마다 체크포인트 */
export function flatCourse(length = 2000): Course {
  const s = straight(length, 200)
  const n = s.centerline.length
  const checkpoints = []
  for (let i = 0; i < n - 1; i += 75) checkpoints.push(i)
  return {
    id: 'test-flat',
    theme: 'neon-sky',
    ...s,
    boxes: [],
    checkpoints,
    finish: n - 1,
    start: { pos: { x: 0, y: 1.2, z: 8 }, yaw: 0 },
    openWalls: [[0, n - 1]],
  }
}

/** 1.2km 직선, 폭 20m, 400m 지점에 점프대(앞이 2m 올라감) */
export function rampCourse(): Course {
  const c = flatCourse(1200)
  const pitch = -0.21
  const half = { x: 10, y: 0.4, z: 5 }
  const lift = -(half.y * Math.cos(pitch) - half.z * Math.abs(Math.sin(pitch)))
  return {
    ...c,
    id: 'test-ramp',
    width: c.width.map(() => 20),
    boxes: [{ kind: 'ramp', center: { x: 0, y: lift, z: 400 }, half, rot: { pitch, yaw: 0, roll: 0 } }],
  }
}

/** 헤어핀 U자: x=0으로 600m 올라가 반지름 30m로 돌아 x=60으로 내려온다. 두 다리가 60m 떨어져 있다(전체 검색 시험용) */
export function hairpinCourse(): Course {
  const centerline: Vec3[] = []
  for (let z = 0; z <= 600; z += 4) centerline.push({ x: 0, y: 0, z })
  for (let a = 0; a <= Math.PI; a += 4 / 30) centerline.push({ x: 30 - 30 * Math.cos(a), y: 0, z: 600 + 30 * Math.sin(a) })
  for (let z = 600; z >= 0; z -= 4) centerline.push({ x: 60, y: 0, z })
  const n = centerline.length
  const checkpoints = []
  for (let i = 0; i < n - 1; i += 50) checkpoints.push(i)
  return {
    id: 'test-hairpin',
    theme: 'neon-sky',
    centerline,
    width: centerline.map(() => 12),
    bank: centerline.map(() => 0),
    boxes: [],
    checkpoints,
    finish: n - 1,
    start: { pos: { x: 0, y: 1.2, z: 8 }, yaw: 0 },
  }
}

/** 폭 14m 직선, 양쪽 벽 있음(벽 충돌 시험용) */
export function walledCourse(): Course {
  const c = flatCourse()
  return { ...c, id: 'test-walled', width: c.width.map(() => 14), openWalls: [] }
}

/** 폭 12m 직선 + 도로 밖 풀밭(땅 상자). 벽 없음(풀밭 감속 시험용) */
export function grassCourse(): Course {
  const c = flatCourse(1200)
  const width = c.width.map(() => 12)
  return {
    ...c,
    id: 'test-grass',
    width,
    walls: false,
    boxes: [{ kind: 'ground', center: { x: 0, y: -1.1, z: 600 }, half: { x: 300, y: 1, z: 800 }, rot: { pitch: 0, yaw: 0, roll: 0 } }],
  }
}

/** 2km 직선 고가(높이 20m, 폭 12m), 벽 없음: 떨어지면 허공(빠른 복귀 시험용) */
export function skyCourse(): Course {
  const c = flatCourse()
  return { ...c, id: 'test-sky', centerline: c.centerline.map((p) => ({ ...p, y: 20 })), width: c.width.map(() => 12), walls: false, start: { pos: { x: 0, y: 21.2, z: 8 }, yaw: 0 } }
}
