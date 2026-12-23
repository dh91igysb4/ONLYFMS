// 감도·시야각 환산(화면 전용). 게임에서 쓰는 값을 넣으면 같은 cm/360으로 맞춘다.
// 출처: 오버워치는 감도 1에 카운트당 0.0066°, 시즈는 감도 1에 0.00573°(MouseSensitivityMultiplierUnit 기본 0.02일 때).
//   steamdb.com/en/tools/sens-converter (2026-12-10 확인: 시즈 6 / 800DPI = 33.2cm, 오버워치 × 1.152 = 시즈)
// 조준(ADS) 감도: 유비소프트 안내(Y5S3)가 50을 "비조준과 일관된 값"이라고 한다. 배율별 정확한 식은 확인하지 못해
//   화면 위 이동 거리가 같아지는 초점 거리 맞춤(비조준 ÷ 배율)에 조준 감도/50을 곱하는 근사를 쓴다.
import { SCOPE_ZOOM } from './constants.ts'
import { DOT_TYPES, RETICLE_TYPES, X_RANGE } from './reticle.ts'
import type { DotType, ReticleType } from './reticle.ts'

export type SensGame = 'ow' | 'r6' | 'cm'
export type Settings = {
  game: SensGame
  dpi: number
  /** 게임 안 감도(오버워치 0~100, 시즈 1~100) */
  sens: number
  /** 시즈 MouseSensitivityMultiplierUnit */
  r6Mult: number
  /** 직접 넣는 cm/360 */
  cm360: number
  /** 세로 시야각(시즈 설정 값·직접 입력). 오버워치는 가로 103° 고정 */
  fov: number
  /** 시즈 조준 감도(0~200, 50이 중립) */
  ads: number
  /** 조준선(오버워치 조준선 항목, reticle.ts). 숫자는 1080p 화면의 픽셀 */
  crosshair: ReticleType
  color: string
  xThick: number
  xLen: number
  xGap: number
  xRot: number
  xOp: number
  xOutColor: string
  xOutOp: number
  xOutThick: number
  xOutShift: number
  xDotType: DotType
  xDotSize: number
  xDotOp: number
  xScale: boolean
  sound: boolean
  /** 직접 조절 반동 */
  customUp: number
  customSide: number
  customRpm: number
}

export const DEFAULTS: Settings = {
  game: 'r6', dpi: 800, sens: 10, r6Mult: 0.02, cm360: 30, fov: 84, ads: 50,
  crosshair: 'dot', color: '#3dff7a', xThick: 1, xLen: 5, xGap: 3, xRot: 0, xOp: 100,
  xOutColor: '#000000', xOutOp: 100, xOutThick: 1, xOutShift: 1, xDotType: 'circle', xDotSize: 4, xDotOp: 100, xScale: true,
  sound: true, customUp: 100, customSide: 100, customRpm: 856,
}
export const CROSS_COLORS = ['#3dff7a', '#ff4d4d', '#39d0ff', '#ffe14d', '#ffffff'] as const

const OW_DEG = 0.0066
const R6_DEG = 0.00573
const OW_HFOV = 103
const DEG = Math.PI / 180

const num = (v: unknown, lo: number, hi: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d

const hex = (v: unknown, d: string): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)

function reticleOf(r: Record<string, unknown>) {
  const d = DEFAULTS
  const x = (k: keyof typeof X_RANGE, v: number = d[k]): number => num(r[k], X_RANGE[k][0], X_RANGE[k][1], v)
  // 옛 설정의 '십자'(14×2픽셀)는 같은 크기의 십자선으로 옮긴다
  const old = r.crosshair === 'cross'
  return {
    crosshair: old ? ('crosshairs' as const) : (RETICLE_TYPES as readonly unknown[]).includes(r.crosshair) ? (r.crosshair as ReticleType) : d.crosshair,
    color: hex(r.color, d.color),
    xThick: x('xThick', old ? 2 : d.xThick), xLen: x('xLen', old ? 7 : d.xLen), xGap: x('xGap', old ? 0 : d.xGap), xRot: x('xRot'), xOp: x('xOp'),
    xOutColor: hex(r.xOutColor, d.xOutColor), xOutOp: x('xOutOp'), xOutThick: x('xOutThick'), xOutShift: x('xOutShift'),
    xDotType: (DOT_TYPES as readonly unknown[]).includes(r.xDotType) ? (r.xDotType as DotType) : d.xDotType,
    xDotSize: x('xDotSize', old ? 0 : d.xDotSize), xDotOp: x('xDotOp'), xScale: r.xScale !== false,
  }
}

export function sanitize(raw: unknown): Settings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const d = DEFAULTS
  return {
    game: r.game === 'ow' || r.game === 'r6' || r.game === 'cm' ? r.game : d.game,
    dpi: num(r.dpi, 100, 32000, d.dpi),
    sens: num(r.sens, 0.01, 100, d.sens),
    r6Mult: num(r.r6Mult, 0.0001, 1, d.r6Mult),
    cm360: num(r.cm360, 1, 300, d.cm360),
    fov: num(r.fov, 60, 90, d.fov),
    ads: num(r.ads, 1, 200, d.ads),
    ...reticleOf(r),
    sound: r.sound !== false,
    customUp: Math.round(num(r.customUp, 0, 300, d.customUp)),
    customSide: Math.round(num(r.customSide, 0, 300, d.customSide)),
    customRpm: Math.round(num(r.customRpm, 300, 1200, d.customRpm)),
  }
}

/** 비조준에서 마우스 1카운트가 돌리는 각(도) */
export function hipDegPerCount(s: Settings): number {
  if (s.game === 'ow') return OW_DEG * s.sens
  if (s.game === 'r6') return R6_DEG * s.sens * (s.r6Mult / 0.02)
  return 360 / ((s.cm360 / 2.54) * s.dpi)
}

/** 조준경(2.9배)에서 1카운트가 돌리는 각(도) */
export function scopedDegPerCount(s: Settings): number {
  return (hipDegPerCount(s) / SCOPE_ZOOM) * (s.game === 'r6' ? s.ads / 50 : 1)
}

export function cm360(s: Settings): number {
  return (360 / (hipDegPerCount(s) * s.dpi)) * 2.54
}

/** 세로 시야각(도). 오버워치는 가로 103°(16:9)에서 구한다 */
export function hipFov(s: Settings): number {
  if (s.game === 'ow') return (2 * Math.atan((Math.tan((OW_HFOV / 2) * DEG) * 9) / 16)) / DEG
  return s.fov
}

export function scopedFov(s: Settings): number {
  return (2 * Math.atan(Math.tan((hipFov(s) / 2) * DEG) / SCOPE_ZOOM)) / DEG
}

const KEY = 'onlyfms:aim-range'
export function loadSettings(): Settings {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return { ...DEFAULTS }
  }
}
export function saveSettings(s: Settings): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
    return true
  } catch {
    return false
  }
}

const BEST_KEY = 'onlyfms:aim-range:best'
export function loadBest(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as unknown
    return typeof v === 'object' && v !== null ? (v as Record<string, number>) : {}
  } catch {
    return {}
  }
}
/** 최고 점수면 저장하고 true */
export function saveBest(key: string, score: number): boolean {
  const all = loadBest()
  if (!(score > (all[key] ?? 0))) return false
  all[key] = score
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(all))
  } catch {
    // 무시
  }
  return true
}
