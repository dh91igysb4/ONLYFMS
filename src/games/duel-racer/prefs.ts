// 화면 전용 기억(이 브라우저): 고른 차, 연습 맵. 저장소를 못 쓰면 기본값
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

export function saveCar(id: CarId): void {
  try {
    localStorage.setItem(CAR_KEY, id)
  } catch {
    /* 저장 못 하면 이번만 쓴다 */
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

export function savePracticeCourse(id: PracticeCourseId): void {
  try {
    localStorage.setItem(COURSE_KEY, id)
  } catch {
    /* 이번만 쓴다 */
  }
}

/** 대국 상태(로직 view)에서 맵. 모르는 값이면 첫 맵 */
export function courseOfView(view: unknown): CourseId {
  const c = (view as { course?: unknown } | null)?.course
  return typeof c === 'string' && (COURSE_IDS as readonly string[]).includes(c) ? (c as CourseId) : COURSE_IDS[0]
}

const TUNE_KEY = 'racer.driftTune'

/** 연습에서 맞춘 드리프트 조정값(없거나 깨졌으면 빈 값 = 기본값) */
export function loadDriftTune(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(TUNE_KEY) ?? 'null')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

/** null이면 지운다(기본값으로) */
export function saveDriftTune(v: Record<string, number> | null): void {
  try {
    if (v === null) localStorage.removeItem(TUNE_KEY)
    else localStorage.setItem(TUNE_KEY, JSON.stringify(v))
  } catch {
    /* 저장 못 하면 이번만 쓴다 */
  }
}
