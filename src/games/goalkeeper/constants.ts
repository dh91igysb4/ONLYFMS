// 골키퍼 수치 한 곳. 길이는 m, 시간은 초, 좌표는 골대 기준(골라인 가운데가 원점, x 동쪽, y 위, z 운동장 쪽 = 남쪽).
// 운동장 자리·골대 크기는 캠퍼스 3D 자료(public/campus3d, 1복셀 = 0.21875 m)에서 읽은 값이다:
//   scene.json 'field' x 816·y 184(복셀), b-field.det.json 북쪽 골대 기둥 x 63.25·96.75(로컬), 골라인 y 14.4, 기둥 높이 11복셀, 굵기 0.3복셀.
//   선(ground.jpg, campus_terrain.py FIELD): 1복셀 = 3픽셀, 둘레 선은 바깥에서 6복셀 안, 페널티 박스 반폭 32·깊이 26복셀, 골 에어리어 반폭 14·깊이 9복셀.

export const VOX = 0.21875
/** 골대 기준 원점의 캠퍼스 3D 세계 자리(three 좌표 m: X = x 복셀 × VOX, Z = y 복셀 × VOX) */
export const GOAL_WORLD = { x: (816 + 80) * VOX, z: (184 + 14.4) * VOX, y: 0 }

export const TICK_HZ = 60
export const DT = 1 / TICK_HZ

/** 골대: 기둥 가운데 x ±3.664, 가로대 높이 2.406, 기둥·가로대 반지름 0.066 */
export const POST_X = 16.75 * VOX
export const BAR_Y = 11 * VOX
export const POST_R = 0.3 * VOX
export const NET_DEPTH = 8 * VOX
/** 골문 안쪽(기둥·가로대 안쪽 면) */
export const MOUTH_X = POST_X - POST_R
export const MOUTH_Y = BAR_Y - POST_R

/** 운동장 선 안(골대 기준) */
export const FIELD_HALF_X = 74 * VOX
export const FIELD_LEN = (474 - 198.4) * VOX
/** 페널티 박스: 이 안에서만 장갑이 있다(리매치처럼 박스를 나가면 손으로 잡지 못한다) */
export const BOX_HALF_X = 32 * VOX
export const BOX_Z = 26 * VOX

/** 공: 지름 22 cm, 공기 저항 k = ½ρC_dA/m ≈ ½ × 1.2 × 0.25 × 0.038 / 0.43 */
export const BALL_R = 0.11
export const GRAV = 9.81
export const DRAG = 0.0133
/** 땅 튕김(수직 반발)·튕길 때 수평 감속·구를 때 감속(m/s²) — 인조잔디 가정 */
export const BOUNCE = 0.55
export const BOUNCE_FRICTION = 0.85
export const ROLL_DECEL = 1.4
export const POST_BOUNCE = 0.6

/** 키퍼 */
export const KEEPER = {
  /** 걷기 최고 속도·가속(리매치 키퍼는 스태미나가 무한이라 달리기 구분이 없다) */
  speed: 6.0,
  braceSpeed: 2.4,
  accel: 38,
  /** 서 있을 때 몸통·팔 판정: 축 y 0.2~1.75, 반지름 */
  standLo: 0.2,
  standHi: 1.75,
  standR: 0.34,
  /** 버티기: 팔을 벌려 넓게 */
  braceLo: 0.08,
  braceHi: 1.8,
  braceR: 0.5,
  /** 다이브: 날아가는 시간, 수평 거리, 엉덩이 높이(시작·착지), 몸 길이(엉덩이 → 발·손), 반지름 */
  diveT: 0.5,
  diveDist: 2.6,
  hip0: 0.95,
  hip1: 0.32,
  toFeet: 0.9,
  toHands: 1.1,
  diveR: 0.27,
  /** 제자리 뛰기(방향 없이 다이브): 엉덩이가 오르는 높이 */
  jumpH: 0.55,
  /** 넘어진 뒤 일어나기까지 */
  recover: 0.45,
  /** 같은 공을 다시 건드리기까지 */
  touchGap: 0.25,
  /** 박스 둘레 여유(손이 박스 선에 걸쳐도 장갑으로 친다) */
  boxSlack: 0.4,
  minZ: 0.15,
  maxZ: 30,
}

/** 잡을 수 있는 공 속도(m/s): 버티기·다이브·그냥 서 있을 때 */
export const CATCH_V = { brace: 26, dive: 21, stand: 11 }
/** 쳐낸 공: 맞은 면 쪽 반발, 속도 남는 비율 */
export const PARRY_E = 0.5
export const PARRY_KEEP = 0.45

/** 한 판 공격 수와 공격 단계 시간 */
export const ATTACKS = 20
export const GAP_T = 1.0
export const END_T = 1.1
export const DRIBBLE_V = 6.5
export const RUNNER_V = 7.2
/** 차고 나서 이 시간이 지나면 공격을 끝낸다(안전 상한) */
export const FLIGHT_MAX = 6
/** 판 전체 걸음 상한(안전) */
export const MAX_TICKS = ATTACKS * 14 * TICK_HZ

/** 잡으면 그 공격 점수에 더하는 몫(%) */
export const CATCH_BONUS_PCT = 25
export const SCORE_MAX = 1000
