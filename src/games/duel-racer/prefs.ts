// 화면 전용 기억(이 브라우저): 고른 차, 연습 맵. 저장소를 못 쓰면 기본값
import { PAINT_IDS, type PaintId } from './render/paint.ts'
import { CAR_IDS, COURSE_IDS, PRACTICE_COURSE_IDS, RANKED_CAR, type CarId, type CourseId, type PracticeCourseId } from './constants.ts'

const CAR_KEY = 'racer.car'

/** 마지막으로 고른 차(없으면 랭크 차) */
export function loadCar(): CarId {
  try {
    const v = localStorage.getItem(CAR_KEY)
    return (CAR_IDS as readonly string[]).includes(v ?? '') ? (v as CarId) : RANKED_CAR
  } catch {
    return RANKED_CAR
  }
}

export function saveCar(id: CarId): boolean {
  try {
    localStorage.setItem(CAR_KEY, id)
    return true
  } catch {
    return false
  }
}

const PAINT_KEY = 'racer.paint'

/** 저장한 차 색(없거나 모르는 값이면 기본) */
export function loadPaint(): PaintId {
  try {
    const v = localStorage.getItem(PAINT_KEY)
    return (PAINT_IDS as string[]).includes(v ?? '') ? (v as PaintId) : 'stock'
  } catch {
    return 'stock'
  }
}

export function savePaint(id: PaintId): boolean {
  try {
    localStorage.setItem(PAINT_KEY, id)
    return true
  } catch {
    return false
  }
}

const COURSE_KEY = 'racer.course'

/** 연습에서 마지막으로 고른 맵 */
export function loadPracticeCourse(): PracticeCourseId {
  try {
    const v = localStorage.getItem(COURSE_KEY)
    return (PRACTICE_COURSE_IDS as readonly string[]).includes(v ?? '') ? (v as PracticeCourseId) : COURSE_IDS[0]
  } catch {
    return COURSE_IDS[0]
  }
}

export function savePracticeCourse(id: PracticeCourseId): boolean {
  try {
    localStorage.setItem(COURSE_KEY, id)
    return true
  } catch {
    return false
  }
}

/** 대국 상태(로직 view)에서 맵. 모르는 값이면 첫 맵 */
export function courseOfView(view: unknown): CourseId {
  const c = (view as { course?: unknown } | null)?.course
  return typeof c === 'string' && (COURSE_IDS as readonly string[]).includes(c) ? (c as CourseId) : COURSE_IDS[0]
}

/** 방 차 설정(로직 view.car): 고정 차 id, 자유면 null */
export function fixedCarOfView(view: unknown): CarId | null {
  const c = (view as { car?: unknown } | null)?.car
  return typeof c === 'string' && (CAR_IDS as readonly string[]).includes(c) ? (c as CarId) : null
}

/** 좌석별 차(로직 view.cars, v26 고르기 단계에서 정함). 모르는 좌석(옛 판·'free')은 null */
export function carsOfView(view: unknown): (CarId | null)[] {
  const cs = (view as { cars?: unknown } | null)?.cars
  if (!Array.isArray(cs)) return []
  return cs.map((c) => (typeof c === 'string' && (CAR_IDS as readonly string[]).includes(c) ? (c as CarId) : null))
}

/** 방 모드(로직 view.mode): 아이템전이면 'item', 그 밖은 스피드전 */
export function modeOfView(view: unknown): 'speed' | 'item' {
  return (view as { mode?: unknown } | null)?.mode === 'item' ? 'item' : 'speed'
}

/** 아이템 뽑기 씨앗(로직 view.seed). 없으면 0 */
export function seedOfView(view: unknown): number {
  const s = (view as { seed?: unknown } | null)?.seed
  return typeof s === 'number' && Number.isInteger(s) && s >= 0 ? s : 0
}

const TUNE_KEY = 'racer.driftTune'

/** 옛 드리프트 조정값 저장(조정 패널은 공개 때 뺐다). null이면 지운다 */
export function saveDriftTune(v: Record<string, number> | null): void {
  try {
    if (v === null) localStorage.removeItem(TUNE_KEY)
    else localStorage.setItem(TUNE_KEY, JSON.stringify(v))
  } catch {
    /* 저장 못 하면 이번만 쓴다 */
  }
}

const GHOST_KEY = 'racer.ghost'
/** 스피드 개인전 고스트: 끄기·코스 1위·내 기록 */
export type GhostChoice = 'off' | 'top' | 'mine'

export function loadGhostChoice(): GhostChoice {
  try {
    const v = localStorage.getItem(GHOST_KEY)
    return v === 'top' || v === 'mine' ? v : 'off'
  } catch {
    return 'off'
  }
}

export function saveGhostChoice(v: GhostChoice): boolean {
  try {
    localStorage.setItem(GHOST_KEY, v)
    return true
  } catch {
    return false
  }
}

const SOUND_KEY = 'racer.sound'
/** 소리 설정: 켜기, 전체 음량·엔진 음량(0..1 슬라이더 값, gain은 제곱) */
export type SoundPrefs = { on: boolean; volume: number; engine: number }
export const SOUND_DEFAULT: SoundPrefs = { on: true, volume: 0.7, engine: 0.7 }

const unit = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d)

export function loadSound(): SoundPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(SOUND_KEY) ?? 'null') as Partial<SoundPrefs> | null
    if (!v || typeof v !== 'object') return SOUND_DEFAULT
    return { on: typeof v.on === 'boolean' ? v.on : SOUND_DEFAULT.on, volume: unit(v.volume, SOUND_DEFAULT.volume), engine: unit(v.engine, SOUND_DEFAULT.engine) }
  } catch {
    return SOUND_DEFAULT
  }
}

export function saveSound(v: SoundPrefs): boolean {
  try {
    localStorage.setItem(SOUND_KEY, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}

export type GraphicsQuality = 'high' | 'low'
const GRAPHICS_KEY = 'racer.graphicsQuality'
// 저장이 차단된 브라우저에서도 방에서 고른 값을 다음 레이스에 전달한다.
let unsavedQuality: GraphicsQuality | undefined

export function loadGraphicsQuality(): GraphicsQuality {
  if (unsavedQuality) return unsavedQuality
  try {
    return localStorage.getItem(GRAPHICS_KEY) === 'low' ? 'low' : 'high'
  } catch {
    return 'high'
  }
}

export function saveGraphicsQuality(quality: GraphicsQuality): boolean {
  try {
    localStorage.setItem(GRAPHICS_KEY, quality)
    unsavedQuality = undefined
    return true
  } catch {
    unsavedQuality = quality
    return false
  }
}
