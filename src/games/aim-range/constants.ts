// 에임 훈련장 수치 한 곳 (설계 docs/superpowers/specs/2026-12-10-aim-range-design.md).
// 좌표: 눈 = 원점, 앞 = +z, 위 = +y, 오른쪽 = +x, 단위 mm. 시간 ms. 조준 값은 tan × AIM_UNIT.
// Deno가 번들한다: three·화면 코드를 import하지 않는다.

export const MODES = ['flick', 'strafe', 'lead', 'track', 'head', 'spray'] as const
export type Mode = (typeof MODES)[number]
export const RECOILS = ['low', 'mid', 'high', 'custom'] as const
export type Recoil = (typeof RECOILS)[number]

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

/** 한 행동에 담을 수 있는 쏜 기록 수 */
export const MAX_SHOTS_PER_ACTION = 512

/**
 * 점수 기준값: raw × 1000 ÷ PAR = 점수(상한 1000). raw는 logic.ts `rawOf`.
 * 기준 플레이어(bots.ts)의 평균 점수가 모드마다 비슷하게(±15%) 나오게 맞춘다(balance.test.ts).
 */
export const PAR: Record<Mode, number> = {
  flick: 226,
  strafe: 116,
  lead: 80,
  track: 4980,
  head: 111,
  spray: 531,
}
/** 반동 제어는 단계마다 기준값이 다르다(센 단계가 불리하지 않게). custom은 점수가 없다 */
export const SPRAY_PAR: Record<Exclude<Recoil, 'custom'>, number> = { low: 834, mid: 531, high: 318 }
