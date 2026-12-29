// 1대1 레이싱 수치 원본 (설계 docs/superpowers/specs/2026-11-28-duel-racer-design.md, 계획 2026-11-28-duel-racer-p1).
// 값은 조율용 시작값이다. 테스트는 이 상수를 import해 비교한다. 외부 의존 없음 (Deno 호환).
// 단위: 미터·초·라디안.

/** 물리 틱 수(초당). 기록은 틱 수로 센다 (설계 §6.3) */
export const TICK_HZ = 60
/** 기준 차(랭크 차)의 니트로 없는 최고 속도 (m/s, 약 185km/h). 가장 빠른 차가 190km/h(2026-11-29 사용자 요청) */
export const TOP_SPEED = 51.5
/** 기준 차 니트로 분사 중 최고 속도 (m/s) */
export const NITRO_SPEED = 63.5
/** 기준 차가 정지에서 0.9·TOP_SPEED까지 걸리는 시간 목표 (s) */
export const ACCEL_TIME = 3.0
/** 기준 차의 조향 최대 yaw 각속도 (rad/s) */
export const TURN_RATE = 1.2
export const CAR_MASS = 1200
/** 차체 반 크기 (m). 폭 2m, 길이 4.4m */
export const CAR_HALF = { x: 1.0, y: 0.6, z: 2.2 } as const
/** 도로 최소 폭 (m). 차 3~4대가 나란히 (설계 §5.4) */
export const ROAD_MIN_WIDTH = 20
/**
 * 코스 모양 번호: 모양이 바뀌면 그 코스만 올린다(타임어택 기록이 이 번호별로 쌓인다, 멀티 설계 §2.4). 4차선·2배 변경이 1, 굽이를 원래대로 되돌린 2배 길이가 2, 방호벽·가드레일이 3, 맵 분위기 장애물이 4.
 * DB `_time_attack_courses`와 같아야 한다(timeAttack.test.ts)
 */
export const COURSE_REV: Record<string, number> = { 'neon-1': 4, 'neon-street': 4, coast: 4, canyon: 4, touge: 4 }
/** 착지 보정이 들어가는 최대 기울기 (도) */
export const LANDING_ASSIST_MAX_DEG = 45
/** 이만큼 못 움직이면 체크포인트로 복귀 (s) */
export const STUCK_SECONDS = 3
/** 이 높이 아래로 떨어지면 복귀 (m) */
export const FALL_Y = -30
/** 니트로를 마지막으로 쓴 뒤(시작 포함) 이만큼 지나면 자동으로 차기 시작 (s) */
export const NITRO_REGEN_DELAY = 3
/** 자동 충전 속도 (게이지/s). 빈 게이지가 12초에 가득 — 다 쓰고 15초면 꽉 찬다(사용자 요청 2026-11-30: 너무 빨리 찬다) */
export const NITRO_REGEN_PER_SEC = 1 / 12
/** 가득 찬 게이지를 4초에 다 쓴다 */
export const NITRO_BURN_PER_SEC = 0.25
/**
 * 레이스 최대 시간 (s) = manifest duel.realtime.raceSeconds. 시간 제한은 두지 않는다(2026-11-29 사용자 요청):
 * 이 값은 아무도 끝내지 않는 대국을 서버가 마감하기 위한 안전 상한일 뿐이다(화면에 보이지 않는다)
 */
export const RACE_SECONDS = 900
export const COURSE_IDS = ['neon-1', 'neon-street', 'coast', 'canyon', 'touge'] as const
export type CourseId = (typeof COURSE_IDS)[number]
/** 연습 메뉴에만 있는 맵(대국 맵이 아니라 로직과 무관): 아무것도 없는 평지 */
export const PRACTICE_COURSE_IDS = [...COURSE_IDS, 'flat'] as const
export type PracticeCourseId = (typeof PRACTICE_COURSE_IDS)[number]
/** 맵 이름(화면·대국 만들기 선택지) */
export const COURSE_NAMES: Record<PracticeCourseId, string> = {
  'neon-1': '네온 고가도로',
  'neon-street': '네온 시가지',
  coast: '해안 산길',
  canyon: '사막 협곡',
  touge: '산악 헤어핀',
  flat: '평지(연습)',
}

// ---- 온라인 대국(2단계, 설계 §6·§7)
/** 대국 시작(참가) 뒤 출발까지(초): 연결 3초 + 카운트다운 5초 */
export const START_DELAY_SEC = 8
/** 멀티 방 차 고르기 제한 시간(초, 2026-12-08). 지나면 준비한 사람만 출발한다 */
export const PICK_SECONDS = 45
/** 경주 끝 뒤 결과 보고를 기다리는 시간(초) */
export const REPORT_GRACE_SEC = 60
/** 대국 마감(초) = 출발 지연 + 경주 + 보고 유예. manifest turnSeconds의 하나뿐인 선택지 */
export const MATCH_SECONDS = START_DELAY_SEC + RACE_SECONDS + REPORT_GRACE_SEC
/**
 * 내 상태를 보내는 횟수(초당, 설계 §6.5). 매 틱 보낸다: 직접 연결은 46~50바이트×60이라 초당 3KB 남짓이고,
 * 대체 경로는 플랫폼이 초당 10번으로 줄여 최신 것만 보낸다(사용자 요청 2026-11-29, 처음 20)
 */
export const NET_HZ = TICK_HZ
/** 상대 유령 몸체를 키우는 폭(m). 맞는 쪽도 접촉을 느끼게(때린 쪽은 자기 세계에서 먼저 튕겨 나간다) — 시험판 */
export const GHOST_MARGIN = 0.35
/** 상대 상태를 앞으로 외삽하는 최대 시간(ms, 설계 §6.5). 받은 뒤 흐른 시간 + 편도 지연(GHOST_LEAD_MAX_MS까지) */
export const GHOST_EXTRAP_MAX_MS = 400
/** 편도 지연(왕복의 절반)만큼 유령을 더 앞으로 민다. 이보다 크게는 밀지 않는다(ms, 2026-11-30 충돌 공평성) */
export const GHOST_LEAD_MAX_MS = 200
/** 상대 소식이 이보다 오래 없으면 유령을 반투명으로, 충돌 없이(틱 = 1초) */
export const GHOST_STALE_TICKS = TICK_HZ
/** 같은 질량 충돌의 반발 계수 — 시험판 */
export const HIT_RESTITUTION = 0.35
/**
 * 겹친 동안 매 틱 밀어내는 거리 = 겹친 깊이 × HIT_PUSH_RATE, HIT_PUSH_MAX(m)까지(2026-12-08). 예전에는 깊이와 상관없이
 * 0.04m씩 밀어 살짝 닿아도 덜컥거렸다
 */
export const HIT_PUSH_RATE = 0.15
export const HIT_PUSH_MAX = 0.06
/** 한 번 부딪힐 때(HIT_COOLDOWN_SEC 동안 합해서) 내 속도가 바뀌는 최대치(m/s, 2026-12-03: 아주 빠른 유령·순간이동한 유령에 차가 날아갔다) */
export const HIT_MAX_DV = 8
/**
 * 반발(HIT_RESTITUTION)은 같은 상대에게 이 간격(s)마다 한 번. 그 사이 겹쳐 있으면 튕기지 않고 서로 다가가는 속도만 없앤다
 * (2026-12-08: 예전에는 그 사이 아무 충격이 없어 밀고 가는 차가 파고들었다 0.3초마다 툭툭 튕겼다)
 */
export const HIT_COOLDOWN_SEC = 0.3
/** 부딪힐 때 옆으로 미끄러지는 속도를 나누는 마찰 계수(충격의 이만큼까지). 옆으로 긁으며 지나가면 서로 속도가 조금 닮는다 */
export const HIT_FRICTION = 0.3
/** 맞닿아 긁는 동안 매 틱 옆 방향 상대 속도의 절반에 곱해 나누는 몫(2026-12-08) */
export const HIT_SCRAPE = 0.02
/** 차 귀퉁이를 맞을 때 생기는 yaw 회전 속도의 상한(rad/s). 살짝 틀어질 뿐 돌지는 않는다(2026-11-30 스핀 제거 유지) */
export const HIT_MAX_YAW = 0.6
/** 위아래로 이만큼(m) 넘게 떨어진 유령(점프 중)과는 부딪히지 않는다 */
export const HIT_MAX_DY = 1
/** 충돌 세기를 줄이는 기준: 왕복 지연(ms)이 이보다 크면 절반, 그 두 배보다 크면 1/4. 소식이 이만큼(틱) 끊겼으면 다시 절반 */
export const TRUST_RTT_MS = 200
export const TRUST_STALE_TICKS = 9

// ---- 차(2026-11-29 사용자 요청): 고를 수 있는 7대. 친선은 아무 차, 랭크는 RANKED_CAR 고정.
// 무게는 모두 CAR_MASS(대국 충돌이 같은 질량을 가정한다). 성능은 최고속·가속·조향·니트로 추가 속도로만 조금씩 다르다
// (2026-11-29 평준화: 최고속 ±3%, 가속 차이 0.2초, 조향 ±6%).
export const CAR_IDS = ['bx300', 'aventus', 'charger', 'm5', 'p993', 'rmx', 'aristocrat'] as const
export type CarId = (typeof CAR_IDS)[number]
export type CarSpec = {
  id: CarId
  name: string
  /** 한 줄 성격 */
  blurb: string
  /** 최고 속도 (m/s) */
  top: number
  /** 0 → 0.9·top 시간 (s, 작을수록 빠름) */
  accel: number
  /** 조향 최대 yaw 각속도 (rad/s) */
  turn: number
  /** 니트로 분사 때 더하는 최고 속도 (m/s) */
  nitro: number
  /** 니트로 불꽃이 나오는 배기구(모델 좌표, 차 로컬 +z 앞, 땅 y=0) */
  exhaust: [number, number, number][]
  /** 모델 원작자 표기 */
  credit: string
}
const ANATHLYST = 'anathlyst (Sketchfab, free to use)'
const GT2PSX = 'GT2/PSX Style (Sketchfab, free to use)'
export const CARS: Record<CarId, CarSpec> = {
  bx300: { id: 'bx300', name: '호라이 BX300', blurb: '균형형', top: 51.5, accel: 3.0, turn: 1.2, nitro: 12, exhaust: [[0.5, 0.33, -2.215], [-0.5, 0.33, -2.215]], credit: ANATHLYST },
  aventus: { id: 'aventus', name: '에메리 아벤투스', blurb: '최고 속도', top: 190 / 3.6, accel: 3.1, turn: 1.16, nitro: 12, exhaust: [[0.49, 0.325, -2.32], [-0.49, 0.325, -2.32]], credit: ANATHLYST },
  charger: { id: 'charger', name: '닷지 차저', blurb: '가속·속도', top: 52.25, accel: 2.9, turn: 1.14, nitro: 12, exhaust: [[0.455, 0.37, -2.755], [-0.455, 0.37, -2.755]], credit: GT2PSX },
  m5: { id: 'm5', name: 'BMW M5', blurb: '빠른 세단', top: 52, accel: 2.95, turn: 1.17, nitro: 12, exhaust: [[0.44, 0.293, -2.506], [-0.44, 0.293, -2.506]], credit: GT2PSX },
  p993: { id: 'p993', name: '포르쉐 911', blurb: '가속·핸들링', top: 51, accel: 2.95, turn: 1.23, nitro: 12, exhaust: [[0.47, 0.248, -2.106], [-0.47, 0.248, -2.106]], credit: GT2PSX },
  rmx: { id: 'rmx', name: '키네토 RM-X', blurb: '핸들링', top: 50.5, accel: 3.05, turn: 1.26, nitro: 12, exhaust: [[0.548, 0.258, -2.189], [-0.548, 0.258, -2.189]], credit: ANATHLYST },
  aristocrat: { id: 'aristocrat', name: '데일 아리스토크랫', blurb: '강한 니트로', top: 50.75, accel: 3.1, turn: 1.18, nitro: 14, exhaust: [[0.56, 0.313, -2.721], [-0.56, 0.313, -2.721]], credit: ANATHLYST },
}
/** 랭크 대국에서 두 사람이 모두 타는 차(성능이 기준값인 균형형) */
export const RANKED_CAR: CarId = 'bx300'
/** 성능 합계(기준 차 = 0). 최고속 2.5m/s, 가속 0.33초, 조향 0.1rad/s, 니트로 4m/s를 같은 값으로 본다 */
export function carScore(c: Pick<CarSpec, 'top' | 'accel' | 'turn' | 'nitro'>): number {
  return (c.top - TOP_SPEED) / 2.5 + (ACCEL_TIME - c.accel) / 0.33 + (c.turn - TURN_RATE) / 0.1 + (c.nitro - (NITRO_SPEED - TOP_SPEED)) / 4
}
export const carOf = (id: unknown): CarSpec => (typeof id === 'string' && id in CARS ? CARS[id as CarId] : CARS[RANKED_CAR])
