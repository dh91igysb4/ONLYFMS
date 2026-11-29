// 첫 코스 neon-1 (레이싱 설계 §5.4): 도시 위 고가 도로. 도로 밖은 허공이라 떨어지면 체크포인트로 복귀한다.
// 손으로 찍은 제어점을 Catmull-Rom으로 펴고, 길이를 목표 3,400m(85% 최고속으로 약 80초)에 맞춰 수평으로 늘린다.
// 점프대 3개(출발 직선, 시케인 뒤 직선, 헤어핀 뒤 넓은 직선), 시케인을 가로지르는 지름길 1개(점프대 + 착지대).
import { checkpointsOf, doubled, idxOfCtrl as idxIn, MAP_SCALE, rampBox, resample, sampleToLength, startOf, widen, type Ctrl } from './build.ts'
import type { Course, CourseBox } from './types.ts'
import { obstacleBoxes } from './obstacles.ts'


// 지름길이 가로지르는 시케인의 들어가는 점·나오는 점(제어점 인덱스)
const CHICANE_IN = 11
const CHICANE_OUT = 14
// 점프대를 둘 제어점: 모두 직선 위(착지할 곳도 직선). 곡선·언덕 정상의 점프대는 코스 밖으로 날아가 버린다
const RAMP_AT = [3, 15, 21]

const CTRL: Ctrl[] = [
  [0, 0, 0, 14], [0, 150, 0, 14], [0, 350, 0, 14], [0, 550, 0, 14], [0, 700, 0, 14],
  [40, 820, 4, 12], [150, 900, 10, 12], [300, 930, 16, 12], [450, 900, 10, 12], [560, 800, 4, 12],
  [600, 650, 0, 12],
  [600, 550, 0, 12], [640, 490, 0, 12], [640, 410, 0, 12], [600, 350, 0, 12],
  [600, 250, 0, 12], [600, 100, 0, 12],
  [570, 10, 0, 11], [500, -30, 0, 11], [430, 10, 0, 11], [400, 100, 0, 11],
  [400, 300, 0, 14], [400, 450, 0, 14], [400, 600, 0, 14],
  [360, 700, 3, 12], [250, 740, 6, 12], [120, 720, 3, 12],
  [80, 600, 0, 12], [100, 400, 0, 14], [100, 250, 0, 14], [100, 150, 0, 14],
]

const TARGET_LENGTH = 3400 * 2

// 길이를 목표에 맞춘다(수평 배율 한 번 보정 + 한 번 더 미세 보정)
function build(): Course {
  const s = resample(sampleToLength(doubled(widen(CTRL), TARGET_LENGTH), TARGET_LENGTH))
  const centerline = s.map((q) => q.p)
  const width = s.map((q) => q.w)
  const bank = s.map(() => 0)
  const idxOfCtrl = (ci: number) => idxIn(s, ci)

  const boxes: CourseBox[] = []
  // 도로 위 점프대: 도로 폭 전체, 앞이 올라간다(pitch 음수 = 앞이 위). 뒤끝 윗면이 노면 높이.
  // 점프대: 앞쪽과 이어 붙인 뒤쪽 같은 자리(뒤쪽은 제어점 번호가 원래 개수만큼 밀린다. 거꾸로 이어 붙였으면 직선 위가 아닐 수 있어 앞쪽만)
  for (const ci of RAMP_AT) boxes.push(rampBox(centerline, width, idxOfCtrl(ci)))

  // 지름길: 시케인 입구의 오른쪽 절반(시케인이 휘는 반대쪽)에 점프대, 입구→출구 직선 위에 긴 착지대.
  const a = idxOfCtrl(CHICANE_IN)
  const b = idxOfCtrl(CHICANE_OUT)
  const A = centerline[a]
  const B = centerline[b]
  const dir = { x: B.x - A.x, z: B.z - A.z }
  const dl = Math.hypot(dir.x, dir.z)
  const ux = dir.x / dl
  const uz = dir.z / dl
  const yawAB = Math.atan2(ux, uz)
  // 옆 방향(up × u) 반대쪽으로 3m: 시케인은 +옆으로 휘므로 반대쪽 절반
  const off = -3 * MAP_SCALE
  const KH = { x: 2.5 * MAP_SCALE, y: 0.3, z: 5 }
  const KP = -0.21
  const klift = -(KH.y * Math.cos(KP) - KH.z * Math.abs(Math.sin(KP)))
  boxes.push({ kind: 'shortcut', center: { x: A.x + uz * off, y: A.y + klift, z: A.z - ux * off }, half: KH, rot: { pitch: KP, yaw: yawAB, roll: 0 } })
  const from = 0.3
  const to = 0.97
  const mid = (from + to) / 2
  const PH = { x: 5 * MAP_SCALE, y: 0.5, z: (dl * (to - from)) / 2 }
  boxes.push({
    kind: 'shortcut',
    center: { x: A.x + ux * dl * mid + uz * off, y: A.y - PH.y, z: A.z + uz * dl * mid - ux * off },
    half: PH,
    rot: { pitch: 0, yaw: yawAB, roll: 0 },
  })

  const { checkpoints, finish } = checkpointsOf(centerline)
  boxes.push(...obstacleBoxes('neon-sky', centerline, width, { every: 360, seed: 13, avoid: [...boxes], finish }))

  return {
    id: 'neon-1',
    theme: 'neon-sky',
    centerline,
    width,
    bank,
    boxes,
    checkpoints,
    finish,
    start: startOf(centerline),
    openWalls: [[a - 3, a + 15], [b - 15, b + 3]],
    // 벽 없음(2026-11-29): 도로 밖은 허공이라 떨어지면 진행한 자리로 돌아온다. 시케인 지름길만 건너뛰기를 인정한다
    walls: false,
    skips: [[a - 3, b + 3]],
  }
}

export const neon1: Course = build()
