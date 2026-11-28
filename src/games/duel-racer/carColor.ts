// 내 차 색 번호를 이 브라우저에 기억한다(화면 전용). 저장소를 못 쓰면 기본 색(0)
import { CAR_COLORS, COURSE_IDS, type CourseId } from './constants.ts'

const KEY = 'racer.carColor'

export function loadCarColor(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isInteger(n) && n >= 0 && n < CAR_COLORS.length ? n : 0
  } catch {
    return 0
  }
}

export function saveCarColor(i: number): void {
  try {
    localStorage.setItem(KEY, String(i))
  } catch {
    /* 저장 못 하면 이번만 쓴다 */
  }
}

export const colorHex = (i: number | null | undefined, fallback: string): string =>
  i !== null && i !== undefined && i >= 0 && i < CAR_COLORS.length ? CAR_COLORS[i].hex : fallback

const COURSE_KEY = 'racer.course'

/** 연습에서 마지막으로 고른 맵 */
export function loadPracticeCourse(): CourseId {
  try {
    const v = localStorage.getItem(COURSE_KEY)
    return (COURSE_IDS as readonly string[]).includes(v ?? '') ? (v as CourseId) : COURSE_IDS[0]
  } catch {
    return COURSE_IDS[0]
  }
}

export function savePracticeCourse(id: CourseId): void {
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
