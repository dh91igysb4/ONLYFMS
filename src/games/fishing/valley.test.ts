import { describe, expect, test } from 'vitest'
import { valleySummary } from './valley.ts'
import { kstDay, newIsle } from './logic.ts'
import { newFarm } from './farm/state.ts'
import { newMine } from './mine/state.ts'
import { CHOP_TREES } from './chop.ts'
import { FACILITIES } from './farm/data.ts'
import { MINE_FLOORS, ENERGY_DAY, energyMax } from './mine/data.ts'
import { mineView } from './mine/actions.ts'

const NOW = 1_800_000_000_000

describe('valleySummary (내 밸리 창)', () => {
  test('섬·농장·폐광이 없으면 셋 다 null', () => {
    expect(valleySummary({ isle: null, farm: null, mine: null }, NOW)).toEqual({ isle: null, farm: null, mine: null })
  })

  test('섬: 이름·집·개간·도구, 오늘 벤 나무만 센다(어제 기록은 0)', () => {
    const isle = { ...newIsle('twin'), cleared: 3, house: 1, tools: { axe: 2, pick: 1, shovel: 3 }, gathered: { day: kstDay(NOW), ids: ['t0', 't1'] } }
    const s = valleySummary({ isle, farm: null, mine: null }, NOW).isle!
    expect(s).toMatchObject({ name: '쌍둥이 만 섬', house: '오두막', houseLevel: 1, cleared: 3, tools: { axe: 2, pick: 1, shovel: 3 }, chopped: 2, trees: CHOP_TREES.length })
    const old = { ...isle, gathered: { day: '2000-01-01', ids: ['t0'] } }
    expect(valleySummary({ isle: old, farm: null, mine: null }, NOW).isle!.chopped).toBe(0)
  })

  test('농장: 다 자란 칸·자라는 칸·빈 칸, 끝난 설비 일과 돌아가는 일, 시설 수', () => {
    const farm = newFarm()
    farm.plots = [{ crop: 'radish', readyAt: NOW - 1 }, { crop: 'wheat', readyAt: NOW + 60_000 }, null, null, null, null]
    farm.queues = { stove: [{ recipe: 'x' as never, startAt: NOW - 10, doneAt: NOW - 1 }, { recipe: 'x' as never, startAt: NOW, doneAt: NOW + 5 }] }
    farm.built = ['stove']
    const s = valleySummary({ isle: null, farm, mine: null }, NOW).farm!
    expect(s).toEqual({ ready: 1, growing: 1, empty: 4, plots: 6, animals: 0, animalsReady: 0, jobsDone: 1, jobsRunning: 1, built: 1, facilities: FACILITIES.length })
  })

  test('폐광: 가장 깊은 층, 체력, 폭탄, 보석 합', () => {
    const mine = mineView({ ...newMine(NOW), deepest: 7, bombs: 4, gems: { ruby: 2, diamond: 1 } }, NOW)
    expect(valleySummary({ isle: null, farm: null, mine }, NOW).mine).toEqual({ deepest: 7, floors: MINE_FLOORS, energy: ENERGY_DAY, energyMax: energyMax(), bombs: 4, gems: 3 })
  })
})
