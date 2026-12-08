// 내 밸리 한눈에 보기(밸리 UI 2026-12-08): 섬·농장·폐광·벌목 진행을 화면 값(View)만으로 요약한다.
// 순수 함수(시각은 인자로). 서버 판정에 쓰지 않는다.
import { ISLE_LAYOUTS } from './data.ts'
import { kstDay, type View } from './logic.ts'
import { ISLE_ZONES, HOUSE_MAX } from './isleEcon.ts'
import { CHOP_TREES } from './chop.ts'
import { FACILITIES } from './farm/data.ts'
import { animalReady } from './farm/animals.ts'
import { MINE_FLOORS, GEM_IDS } from './mine/data.ts'

export const HOUSE_NAMES = ['텐트', '오두막', '작은 집', '집', '큰 집'] as const

export type IsleSummary = {
  name: string
  house: string
  houseLevel: number
  houseMax: number
  cleared: number
  zones: number
  tools: { axe: number; pick: number; shovel: number }
  /** 오늘(KST) 벤 숲 나무 수 / 전체 */
  chopped: number
  trees: number
}
export type FarmSummary = {
  /** 다 자란 칸 · 자라는 칸 · 빈 칸 · 전체 칸 */
  ready: number
  growing: number
  empty: number
  plots: number
  animals: number
  /** 거둘 생산물이 있는 마리 */
  animalsReady: number
  /** 끝난 설비 일 · 돌아가는 설비 일 */
  jobsDone: number
  jobsRunning: number
  built: number
  facilities: number
}
export type MineSummary = { deepest: number; floors: number; energy: number; energyMax: number; bombs: number; gems: number }
export type ValleySummary = { isle: IsleSummary | null; farm: FarmSummary | null; mine: MineSummary | null }

export function valleySummary(view: Pick<View, 'isle' | 'farm' | 'mine'>, now: number): ValleySummary {
  const today = kstDay(now)
  const i = view.isle ?? null
  const isle: IsleSummary | null = i && {
    name: ISLE_LAYOUTS.find((l) => l.id === i.layout)?.name ?? '내 섬',
    house: HOUSE_NAMES[Math.max(0, Math.min(HOUSE_MAX, i.house ?? 0))],
    houseLevel: i.house ?? 0,
    houseMax: HOUSE_MAX,
    cleared: i.cleared,
    zones: ISLE_ZONES,
    tools: { axe: i.tools?.axe ?? 1, pick: i.tools?.pick ?? 1, shovel: i.tools?.shovel ?? 1 },
    chopped: i.gathered?.day === today ? i.gathered.ids.length : 0,
    trees: CHOP_TREES.length,
  }
  const f = view.farm ?? null
  let farm: FarmSummary | null = null
  if (f) {
    const ready = f.plots.filter((p) => p && p.readyAt <= now).length
    const growing = f.plots.filter((p) => p && p.readyAt > now).length
    const jobs = Object.values(f.queues).flatMap((q) => q ?? [])
    farm = {
      ready,
      growing,
      empty: f.plots.length - ready - growing,
      plots: f.plots.length,
      animals: f.animals.length,
      animalsReady: f.animals.filter((a) => animalReady(a, now) > 0).length,
      jobsDone: jobs.filter((j) => j.doneAt <= now).length,
      jobsRunning: jobs.filter((j) => j.doneAt > now).length,
      built: f.built.length,
      facilities: FACILITIES.length,
    }
  }
  const m = view.mine ?? null
  const mine: MineSummary | null = m && {
    deepest: m.deepest,
    floors: MINE_FLOORS,
    energy: m.energy,
    energyMax: m.energyMax,
    bombs: m.bombs,
    gems: GEM_IDS.reduce((a, id) => a + (m.gems?.[id] ?? 0), 0),
  }
  return { isle, farm, mine }
}
