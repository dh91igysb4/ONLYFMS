// 에임 훈련장 수치 한 곳 (설계 docs/superpowers/specs/2026-12-10-aim-range-design.md).
// 좌표: 눈 = 원점, 앞 = +z, 위 = +y, 오른쪽 = +x, 단위 mm. 시간 ms. 조준 값은 tan × AIM_UNIT.
// Deno가 번들한다: three·화면 코드를 import하지 않는다.

export const MODES = ['flick', 'strafe', 'lead', 'track', 'head', 'spray', 'ladder'] as const
export type Mode = (typeof MODES)[number]
export const RECOILS = ['low', 'mid', 'high', 'custom'] as const
export type Recoil = (typeof RECOILS)[number]

export const WEAPON_IDS = ['revolver', 'rifle', 'knife'] as const
export type Weapon = (typeof WEAPON_IDS)[number]

export const DURATION_MS = 60_000
export const TICK_HZ = 60
export const TICKS = (DURATION_MS / 1000) * TICK_HZ
export const SCORE_MAX = 1000

/** 조준 부호화: round(tan(각) × AIM_UNIT). 한도는 tan(80°) */
export const AIM_UNIT = 10_000
export const AIM_LIMIT = 56_713

export const EYE_Y = 1600 // 바닥은 y = -EYE_Y

// 플릭: 고정 구 3개
export const FLICK = { count: 3, r: 450, z: 20_000, x: 9000, yMin: -1000, yMax: 4500, minGap: 100 }
// 머리 높이: 머리 크기 구가 잠깐 떴다 사라진다
export const HEAD = { r: 150, z: 10_000, x: 7500, yJitter: 200, life: 1100, gap: 250, minGap: 100 }
// 사람 폭 과녁(무빙 한 발·투사체 리드·추적): 선 캡슐
export const BODY = { r: 260, h: 1800, z: 15_000, x: 7000, zMin: 11_000, zMax: 19_000, speed: 4500, turnMin: 300, turnMax: 900 }
export const STRAFE = { minGap: 500 }
export const LEAD = { minGap: 500, speed: 80_000 } // 탄속 mm/s
// 반동 제어: 고정 머리 과녁, 연사
export const SPRAY = {
  r: 300, // 머리보다 큰 가슴 크기: 연사는 한 점이 아니라 묶음을 붙이는 연습이다
  z: 10_000,
  x: 2500,
  y: 800,
  hp: 10, // 이만큼 맞으면 과녁이 옮겨 간다
  mag: 30,
  reloadMs: 2000,
  shotUs: 70_100, // 발 사이 간격(마이크로초). 실측 약 856 RPM (설계 §4.2)
  recoverPct: 85, // 떼고 있을 때 걸음마다 남는 반동 비율(%)
}
/** 조준경 화면의 반쪽 세로 tan × 10000: tan(42°) ÷ 2.9 (설계 §4.2, 세로 시야각 84·실측 배율 2.9) */
export const SCOPE_TAN = 3105
export const SCOPE_ZOOM = 2.9
export const RECOIL_SCALE: Record<Exclude<Recoil, 'custom'>, number> = { low: 60, mid: 100, high: 140 } // %
/** 직접 조절 범위: 수직·좌우 세기(%), 연사 속도(RPM) */
export const CUSTOM = { pctMin: 0, pctMax: 300, rpmMin: 300, rpmMax: 1200 }

/**
 * 레벨 도전 무기. dmg 피해, head 머리 배수, gapMs 발 사이, speed 탄속(mm/s, 0이면 즉시), r 탄 반지름(mm).
 * 출처: Overwatch Wiki(overwatch.weirdgloop.org, 2026-12-23 확인)의 캐서디 피스키퍼·아나 생체 소총(비조준)·키리코 쿠나이.
 * needMax: 한 레벨에 잡을 수의 상한. 소총은 머리 배수가 없어 한 마리에 4발(3.2초)이라 5마리까지만 둔다(7마리는 20초에 다 맞혀도 안 된다).
 * 거리 감쇠(피스키퍼 25m부터)는 봇이 그 안에 있어 넣지 않는다. 생체 소총의 0.59초에 걸친 피해는 한 번에 준다.
 */
export const WEAPONS: Record<Weapon, { dmg: number; head: number; gapMs: number; ammo: number; reloadMs: number; speed: number; r: number; needMax: number }> = {
  revolver: { dmg: 70, head: 2, gapMs: 500, ammo: 6, reloadMs: 1500, speed: 0, r: 40, needMax: 7 },
  rifle: { dmg: 75, head: 1, gapMs: 800, ammo: 15, reloadMs: 1500, speed: 125_000, r: 50, needMax: 5 },
  knife: { dmg: 60, head: 2, gapMs: 500, ammo: 15, reloadMs: 1300, speed: 70_000, r: 195, needMax: 7 },
}
/**
 * 레벨 도전. [자료]는 오버워치 워크숍 에임 연습 모드(코드 VAXTA·4GAAD) 설명과 Overwatch Wiki에서 확인한 값,
 * [정함]은 공개된 값이 없어 이 게임에서 정한 값이다(설계 2026-12-23 §2).
 */
export const LADDER = {
  levelMs: 30_000, // [자료] 레벨마다 30초
  cutFrom: 10, // [자료] 11레벨부터 레벨마다 0.5초씩 줄어 30레벨에 20초
  cutMs: 500,
  maxLevel: 30, // [자료]
  needMin: 4, // [자료] 30초에 4~7마리. 어느 레벨에 몇 마리인지와 무기별 상한(WEAPONS.needMax)은 [정함]
  needEvery: 2,
  skipMs: 10_000, // [자료] 10초 넘게 남기고 깨면 다음 레벨을 건너뛴다(원래는 최고 기록보다 3레벨 이상 낮을 때만)
  strafePct: 50, // [자료] 좌우 이동 50%
  turnCap: 13, // [자료] 13레벨까지 방향을 더 자주 바꾼다. 시간은 [정함]
  turnLo: [1000, 250],
  turnHi: [1800, 600],
  projectileTurn: 1.4, // [자료] 투사체는 덜 자주 바꾼다. 배수는 [정함]
  botSpeed: 5500, // [자료] 영웅 기본 이동 속도 5.5m/s
  hp: 250, // [자료] 캐서디·키리코 체력
  speed: 5500, // [자료] 앞·옆 5.5, 뒤 90%, 뒤 대각선 93.333%
  backSpeed: 4950,
  backDiagSpeed: 5133,
  count: 5, // [정함] 함께 떠 있는 봇
  respawnMs: 800, // [정함]
  fails: 2, // [정함] 시간 초과면 한 레벨 내려가고([자료]) 두 번째에 끝
  h: 1800, // [정함] 키·몸 굵기
  bodyR: 260,
  headR: 160, // [자료] 키리코·우양 머리 16(단위는 공개되지 않아 cm로 봤다)
  x: 9000, // [정함] 봇이 다니는 범위
  zMin: 11_000,
  zMax: 19_000,
  px: 4000, // [정함] 플레이어가 다니는 범위(±). 봇과 가장 멀어도 25m 안이다
  pz: 2000,
  stepMs: 8,
  maxMs: 900_000, // 안전 상한 15분
  maxEvents: 512,
} as const

/** 한 행동에 담을 수 있는 쏜 기록 수 */
export const MAX_SHOTS_PER_ACTION = 512

/**
 * 점수 기준값: raw × 1000 ÷ PAR = 점수(상한 1000). raw는 logic.ts `rawOf`.
 * 기준 플레이어(bots.ts)의 평균 점수가 모드마다 비슷하게(±15%) 나오게 맞춘다(balance.test.ts).
 */
export const PAR: Record<Exclude<Mode, 'ladder'>, number> = {
  flick: 226,
  strafe: 116,
  lead: 80,
  track: 4980,
  head: 111,
  spray: 531,
}
/** 반동 제어는 단계마다 기준값이 다르다(센 단계가 불리하지 않게). custom은 점수가 없다 */
export const SPRAY_PAR: Record<Exclude<Recoil, 'custom'>, number> = { low: 834, mid: 531, high: 318 }
/** 레벨 도전은 무기마다 기준값이 다르다 */
export const LADDER_PAR: Record<Weapon, number> = { revolver: 23, rifle: 13, knife: 23 }
