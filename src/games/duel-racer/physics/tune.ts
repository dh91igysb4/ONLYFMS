// 드리프트 손맛 값. 외부 의존 없음. 물리(car.ts)·카메라(camera.ts)가 매 틱 driftTune을 읽는다.
// 연습 화면 슬라이더로 맞춘 값을 DRIFT_DEFAULTS로 굳혔고, 슬라이더 패널은 공개 때 뺐다(2026-11-29). 화면은 늘 기본값으로 되돌린다.
// 다시 조정하려면 TUNE_SPECS·setDriftTune을 쓰는 패널을 잠시 되살린다. 기본값을 바꾸면 logic.version을 올린다.

export type DriftTune = {
  /** 드리프트 회전 = 차 조향 × turn × (1 ± steer) */
  turn: number
  /** 드리프트 중 방향키가 회전을 바꾸는 폭(안쪽 +, 바깥 -) */
  steer: number
  /** 시작 회전·그립에서 드리프트로 넘어가는 시간(s) */
  ease: number
  /** 진행 방향이 머리를 따라가는 세기(1/s). 낮을수록 옆으로 크게 미끄러진다 */
  follow: number
  /** 드리프트 중 바퀴 옆 그립 배율 */
  grip: number
  /** 이보다 빨라야 드리프트가 시작된다(m/s) */
  minSpeed: number
  /** 미니 터보 단계 시간 배율(작을수록 빨리 찬다) */
  levelScale: number
  /** 터보 중 더하는 최고 속도(m/s) */
  turboBonus: number
  /** 터보 중 더하는 가속(m/s²) */
  turboAccel: number
  /** 카메라가 진행 방향을 따르는 비율(나머지는 차 머리) */
  camFollow: number
}

/** 사용자가 평지에서 직접 맞춘 값(2026-11-29): 크게 미끄러지는 드리프트, 강한 미니 터보(최고속 +20m/s), 시속 108km 위에서만 시작 */
export const DRIFT_DEFAULTS: Readonly<DriftTune> = {
  turn: 1.05,
  steer: 0.55,
  ease: 0.19,
  follow: 2,
  grip: 0.56,
  minSpeed: 30,
  levelScale: 1,
  turboBonus: 20,
  turboAccel: 15.5,
  camFollow: 0.6,
}

export type TuneSpec = { key: keyof DriftTune; label: string; hint: string; min: number; max: number; step: number }

/** 슬라이더 목록(화면이 이 순서로 그린다) */
export const TUNE_SPECS: readonly TuneSpec[] = [
  { key: 'turn', label: '회전 세기', hint: '클수록 좁게 돕니다', min: 0.8, max: 2.4, step: 0.05 },
  { key: 'steer', label: '방향 조절 폭', hint: '드리프트 중 안쪽·바깥 방향키가 회전을 바꾸는 정도', min: 0, max: 1, step: 0.05 },
  { key: 'follow', label: '진행 방향 따라오기', hint: '낮을수록 옆으로 크게 미끄러집니다', min: 2, max: 20, step: 0.5 },
  { key: 'grip', label: '바퀴 그립', hint: '높을수록 덜 미끄럽고 바퀴 힘이 섞입니다', min: 0, max: 0.6, step: 0.02 },
  { key: 'ease', label: '넘어가는 시간', hint: '드리프트 회전까지 걸리는 시간(초). 짧을수록 날카롭습니다', min: 0, max: 0.6, step: 0.01 },
  { key: 'minSpeed', label: '시작 최소 속도', hint: '이보다 빨라야 시작(m/s)', min: 4, max: 30, step: 1 },
  { key: 'levelScale', label: '터보 충전 시간', hint: '배율. 작을수록 빨리 찬다(기본 0.7/1.4/2.2초)', min: 0.4, max: 2, step: 0.05 },
  { key: 'turboBonus', label: '터보 최고속', hint: '터보 중 더하는 최고 속도(m/s)', min: 0, max: 20, step: 0.5 },
  { key: 'turboAccel', label: '터보 가속', hint: '터보 중 더하는 가속(m/s²)', min: 0, max: 20, step: 0.5 },
  { key: 'camFollow', label: '카메라 따라가기', hint: '1이면 진행 방향만, 0이면 차 머리만 봅니다', min: 0, max: 1, step: 0.05 },
]

/** 지금 쓰는 값(물리가 매 틱 읽는다) */
export const driftTune: DriftTune = { ...DRIFT_DEFAULTS }

/** 일부만 바꾼다. 모르는 키·숫자가 아닌 값은 버리고, 범위 밖은 슬라이더 범위로 자른다 */
export function setDriftTune(part: Partial<DriftTune>): void {
  for (const t of TUNE_SPECS) {
    const v = (part as Record<string, unknown>)[t.key]
    if (typeof v !== 'number' || !Number.isFinite(v)) continue
    driftTune[t.key] = Math.min(t.max, Math.max(t.min, v))
  }
}

export function resetDriftTune(): void {
  Object.assign(driftTune, DRIFT_DEFAULTS)
}

/** 기본값과 다른가 */
export function tuneChanged(): boolean {
  return TUNE_SPECS.some((t) => driftTune[t.key] !== DRIFT_DEFAULTS[t.key])
}
