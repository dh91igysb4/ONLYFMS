import { describe, expect, it } from 'vitest'
import { BED_SIZE, START_SEEDS } from './data.ts'
import { cropMargin, itemMargin, migrateFarm, newFarm } from './state.ts'

describe('newFarm', () => {
  it('밭 6칸 빈 칸, 씨앗 무 6', () => {
    const f = newFarm()
    expect(f.plots).toHaveLength(BED_SIZE)
    expect(f.plots.every((p) => p === null)).toBe(true)
    expect(f.seeds).toEqual(START_SEEDS)
    expect(f.seeds.radish).toBe(6)
    expect(f.margin).toEqual({ day: '', used: 0 })
  })
})

describe('migrateFarm', () => {
  it('없는 값은 null', () => {
    expect(migrateFarm(undefined)).toBeNull()
    expect(migrateFarm(null)).toBeNull()
    expect(migrateFarm(7)).toBeNull()
  })
  it('깨진 값에서 던지지 않는다', () => {
    for (const raw of [{}, { plots: 'x' }, { plots: [1, { crop: 'zzz' }], seeds: { radish: 'a', zzz: 3 } }, { stock: { zzz: 1, potato: -5 } }, { built: ['stove', 'nope'], animals: [1, {}], queues: { stove: 'x' } }]) {
      expect(() => migrateFarm(raw)).not.toThrow()
    }
  })
  it('정상 저장은 그대로 읽고 모르는 값은 버린다', () => {
    const f = newFarm()
    f.plots[0] = { crop: 'potato', readyAt: 5 }
    f.stock = { potato: 3 }
    f.built = ['stove']
    f.harvestDays = 2
    f.lastHarvestDay = '2026-12-03'
    f.margin = { day: '2026-12-04', used: 10 }
    f.animals = [{ id: 1, kind: 'chicken', fedAt: null, cycles: 0, ready: 0 }]
    f.queues = { stove: [{ recipe: 'soup', startAt: 1, doneAt: 2 }] }
    expect(migrateFarm(JSON.parse(JSON.stringify(f)))).toEqual(f)
    const m = migrateFarm({ ...f, plots: [{ crop: 'zzz', readyAt: 1 }], stock: { potato: 2, zzz: 9 }, built: ['stove', 'nope'] })!
    expect(m.plots).toHaveLength(BED_SIZE)
    expect(m.plots[0]).toBeNull()
    expect(m.stock).toEqual({ potato: 2 })
    expect(m.built).toEqual(['stove'])
  })
  it('재고는 상한 999로 자른다', () => {
    expect(migrateFarm({ stock: { potato: 5000 } })!.stock.potato).toBe(999)
  })
})

describe('migrateFarm 밭 크기', () => {
  it.each([
    [12, ['field12']],
    [18, ['field12', 'field18']],
  ] as const)('%i칸 밭은 그대로 왕복한다', (n, built) => {
    const f = newFarm()
    f.built = [...built]
    f.plots = Array.from({ length: n }, () => null)
    f.plots[n === 18 ? 16 : 11] = { crop: 'berry', readyAt: 9 }
    const m = migrateFarm(JSON.parse(JSON.stringify(f)))!
    expect(m.plots).toHaveLength(n)
    expect(m).toEqual(f)
  })
  it('짧으면 null로 채우고 길면 허용 길이로 자른다', () => {
    const short = migrateFarm({ built: ['field12'], plots: [] })!
    expect(short.plots).toHaveLength(12)
    const long = migrateFarm({ plots: Array.from({ length: 18 }, () => ({ crop: 'radish', readyAt: 1 })) })!
    expect(long.plots).toHaveLength(6)
  })
})

describe('margin', () => {
  it('작물 margin = 판매가 − 씨앗값', () => {
    expect(cropMargin('potato')).toBe(880)
    expect(itemMargin('potato')).toBe(880)
  })
  it('요리는 재료 작물 margin × 개수 합', () => {
    expect(itemMargin('soup')).toBe(2640)
    expect(itemMargin('stew')).toBe(cropMargin('carrot') + cropMargin('onion'))
  })
  it('축산물과 축산물 재료 요리의 축산물 몫은 0', () => {
    expect(itemMargin('egg')).toBe(0)
    expect(itemMargin('milk')).toBe(0)
    expect(itemMargin('pork')).toBe(0)
    expect(itemMargin('pie')).toBe(cropMargin('pumpkin'))
  })
})
