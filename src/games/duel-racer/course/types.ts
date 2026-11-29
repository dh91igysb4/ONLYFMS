// 코스 데이터 형식 (레이싱 설계 §5.4). 순수 데이터, 외부 의존 없음.
import type { ObstacleLook } from './obstacles.ts'

// 좌표: y가 위. 차는 로컬 +z가 앞. 방향 yaw는 앞 벡터 (sin yaw, 0, cos yaw).

export type Vec3 = { x: number; y: number; z: number }

/**
 * 정적 상자: 점프대(기울인 상자), 착지대, 지름길(코스를 벗어나 건너뛰는 점프대·착지대),
 * 건물·바위(도로 옆에 늘어서 벽이 되는 상자, 부딪힌다), 땅(평지 코스 밑), 장애물(도로 위 낮은 방호벽, 2026-11-30)
 */
export type CourseBox = {
  kind: 'ramp' | 'platform' | 'shortcut' | 'building' | 'rock' | 'ground' | 'barrier'
  center: Vec3
  half: Vec3
  /** 적용 순서: yaw(y축) → pitch(x축) → roll(z축), 상자 로컬 기준 */
  rot: { pitch: number; yaw: number; roll: number }
  /** 장애물(kind 'barrier')의 그림 모양(obstacles.ts) */
  look?: ObstacleLook
}

/** 그림 분위기(장면이 고른다): 네온 고가 도시, 네온 시가지, 해 질 녘 해안 산길, 낮 사막 협곡 */
export type CourseTheme = 'neon-sky' | 'neon-street' | 'coast' | 'canyon' | 'alpine' | 'plain'

export type Course = {
  id: string
  theme: CourseTheme
  /** 출발 → 도착 중심선, 2~6m 간격 */
  centerline: Vec3[]
  /** 점마다 도로 폭 (m) */
  width: number[]
  /** 점마다 롤(rad). 곡선 기울기 */
  bank: number[]
  boxes: CourseBox[]
  /** 체크포인트 중심선 인덱스, 오름차순, 첫 값은 0(출발) */
  checkpoints: number[]
  /** 도착선 중심선 인덱스 */
  finish: number
  start: { pos: Vec3; yaw: number }
  /** 벽이 없는 중심선 인덱스 구간 [from, to] (지름길 출입구) */
  openWalls?: [number, number][]
  /** 도로 가장자리 낮은 벽. false면 없다(건물·바위 상자가 벽, 또는 벽 없는 맵). 기본 true */
  walls?: boolean
  /** 진행도가 건너뛰어도 되는 구간 [from, to](의도된 지름길). 그 밖에서 멀리 앞 도로에 내려앉으면 진행도로 치지 않는다 */
  skips?: [number, number][]
}
