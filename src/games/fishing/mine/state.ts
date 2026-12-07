// 광산 세이브(광산 설계 docs/superpowers/specs/2026-12-04-mine-design.md). 순수 모듈.
// 보수하기(mineRepair) 전에는 null. 보수하면 newMine().
import { GEMS, GEM_CAP, MINE_FLOORS, type GemId } from './data.ts'

export type MineState = {
  /** 내려가 본 가장 깊은 층 1..MINE_FLOORS */
  deepest: number
  /** 오늘(KST) 캔 바위 id */
  gathered: { day: string; ids: string[] }
  /** 가진 보석(0개인 종류는 키를 지운다) */
  gems: Partial<Record<GemId, number>>
}

export const newMine = (): MineState => ({ deepest: 1, gathered: { day: '', ids: [] }, gems: {} })

const isRec = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)

/** 폐광이 15층이 된 로직 버전(자원 역할 나누기 2026-12-07). 그 전 세이브는 30층 기준 */
export const MINE15_VERSION = 41

/**
 * 저장된 값을 읽는다. 객체가 아니면 null, 모르는 값은 버리고 던지지 않는다.
 * fromVersion이 MINE15_VERSION 아래(30층 세이브)면 deepest를 반으로 올림(최대 15)하고 그날 캔 기록은 비운다(옛 바위 id라 그날 한 번 더 캔다).
 */
export function migrateMine(raw: unknown, fromVersion = MINE15_VERSION): MineState | null {
  if (!isRec(raw)) return null
  const m = newMine()
  const old = fromVersion < MINE15_VERSION
  if (typeof raw.deepest === 'number' && Number.isFinite(raw.deepest)) {
    const d = Math.max(1, Math.floor(raw.deepest))
    m.deepest = Math.min(MINE_FLOORS, old ? Math.ceil(d / 2) : d)
  }
  if (isRec(raw.gathered) && !old) {
    m.gathered = {
      day: typeof raw.gathered.day === 'string' ? raw.gathered.day : '',
      ids: Array.isArray(raw.gathered.ids) ? raw.gathered.ids.filter((x): x is string => typeof x === 'string') : [],
    }
  }
  if (isRec(raw.gems)) {
    for (const id of Object.keys(GEMS) as GemId[]) {
      const n = raw.gems[id]
      if (typeof n === 'number' && Number.isFinite(n) && Math.floor(n) > 0) m.gems[id] = Math.min(GEM_CAP, Math.floor(n))
    }
  }
  return m
}
