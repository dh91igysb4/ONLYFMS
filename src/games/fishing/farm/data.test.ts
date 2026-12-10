import { describe, expect, it } from 'vitest'
import {
  ANIMALS, BED_SIZE, BEDS_PER_STEP, CROPS, FIELD_PLOTS, FACILITIES, GOODS, MACHINES, QUEUE_SLOTS, RECIPES,
  START_SEEDS, STOCK_CAP, itemLabel, itemSale,
  type CropId, type FacilityId, type GoodsId, type ItemId, type RecipeId,
} from './data.ts'

describe('작물 표 (§4.2)', () => {
  it('행마다 값이 같다', () => {
    const rows: [CropId, string, number, number, number, 12 | 24 | 36][] = [
      ['radish', '무', 20, 150, 350, 12],
      ['wheat', '밀', 120, 210, 560, 12],
      ['potato', '감자', 240, 400, 1280, 12],
      ['pumpkin', '호박', 1200, 800, 2400, 12],
      ['carrot', '당근', 360, 440, 1390, 24],
      ['onion', '양파', 480, 550, 1440, 24],
      ['tomato', '토마토', 600, 650, 1600, 24],
      ['berry', '딸기', 960, 750, 2120, 36],
    ]
    expect(Object.keys(CROPS)).toHaveLength(rows.length)
    for (const [id, label, minutes, seed, sale, plots] of rows) {
      expect(CROPS[id]).toEqual({ label, minutes, seed, sale, plots })
    }
  })
})

describe('시설 표 (§4.4)', () => {
  const f = (id: FacilityId) => FACILITIES.find((x) => x.id === id)!
  it('10개, 순서와 값', () => {
    expect(FACILITIES.map((x) => x.id)).toEqual([
      'stove', 'coop', 'field12', 'mill', 'oven', 'barn', 'dairy', 'field18', 'pen', 'smoker',
    ])
    expect(f('stove')).toEqual({ id: 'stove', label: '조리대', gold: 18000, wood: 8, stone: 6, iron: 0, needs: [], harvestDays: 1 })
    expect(f('field12')).toMatchObject({ gold: 70000, needs: [], harvestDays: 7 })
    expect(f('field18')).toMatchObject({ gold: 280000, needs: ['field12'], harvestDays: 21 })
    expect(f('pen').needs).toEqual(['field18', 'barn'])
    expect(f('smoker').needs).toEqual(['pen', 'oven'])
    expect(f('smoker')).toMatchObject({ gold: 62000, wood: 10, stone: 18, iron: 8, harvestDays: 0 })
    expect(f('dairy')).toMatchObject({ gold: 46000, wood: 10, stone: 12, iron: 6, needs: ['barn'] })
    expect(f('oven')).toMatchObject({ gold: 42000, wood: 8, stone: 16, iron: 4, needs: ['field12'] })
    expect(f('mill')).toMatchObject({ gold: 16000, needs: ['coop'] })
    expect(f('coop')).toMatchObject({ gold: 26000, wood: 14, stone: 9, needs: ['stove'] })
    expect(f('barn')).toMatchObject({ gold: 58000, wood: 20, stone: 14, iron: 4, needs: ['field12'] })
    expect(f('pen')).toMatchObject({ gold: 78000, wood: 26, stone: 19, iron: 8 })
  })
  it('앞 조건은 모두 시설이다', () => {
    const ids = new Set(FACILITIES.map((x) => x.id))
    for (const x of FACILITIES) for (const n of x.needs) expect(ids.has(n)).toBe(true)
  })
})

describe('가축 표 (§4.5)', () => {
  it('값', () => {
    expect(ANIMALS.chicken).toEqual({ facility: 'coop', price: 2000, feedPrice: 160, minutes: 360, cycles: 1, goods: 'egg', qty: 1, limit: 3 })
    expect(ANIMALS.cow).toEqual({ facility: 'barn', price: 10500, feedPrice: 400, minutes: 720, cycles: 1, goods: 'milk', qty: 1, limit: 2 })
    expect(ANIMALS.pig).toEqual({ facility: 'pen', price: 5200, feedPrice: 550, minutes: 1440, cycles: 2, goods: 'pork', qty: 4, limit: 2 })
  })
  it('생산물 표', () => {
    expect(GOODS).toEqual({
      egg: { label: '달걀', sale: 500 },
      milk: { label: '우유', sale: 1100 },
      pork: { label: '돼지고기', sale: 2350 },
    })
  })
})

describe('요리·가공 표 (§4.6)', () => {
  it('15종', () => {
    expect(Object.keys(RECIPES)).toHaveLength(15)
  })
  it('행마다 값이 같다', () => {
    expect(RECIPES.pickle).toEqual({ label: '무 피클', machine: 'stove', inputs: { radish: 3 }, minutes: 25, fee: 100, sale: 1400, qty: 1 })
    expect(RECIPES.stew).toMatchObject({ inputs: { carrot: 1, onion: 1 }, minutes: 70, fee: 180, sale: 3330 })
    expect(RECIPES.pie).toMatchObject({ machine: 'oven', inputs: { pumpkin: 1, egg: 1 }, sale: 3750 })
    expect(RECIPES.tart).toMatchObject({ inputs: { berry: 1, wheat: 1, egg: 1 }, minutes: 110, fee: 230, sale: 4410 })
    expect(RECIPES.gratin).toMatchObject({ inputs: { potato: 1, onion: 1, milk: 1 }, sale: 4920 })
    expect(RECIPES.cheese).toMatchObject({ machine: 'dairy', inputs: { milk: 2 }, minutes: 120, sale: 3150 })
    expect(RECIPES.yogurt).toMatchObject({ inputs: { milk: 1, berry: 1 }, sale: 4200 })
    expect(RECIPES.smoked).toMatchObject({ machine: 'smoker', inputs: { pork: 2 }, minutes: 180, fee: 260, sale: 6050 })
    expect(RECIPES.porkStew).toMatchObject({ inputs: { pork: 1, tomato: 1, onion: 1 }, minutes: 150, sale: 6750 })
    expect(RECIPES.chickenFeed).toEqual({ label: '닭 사료', machine: 'mill', inputs: { radish: 1 }, minutes: 30, fee: 40, sale: 0, feed: 'chicken', qty: 3 })
    expect(RECIPES.cowFeed).toMatchObject({ inputs: { carrot: 1 }, minutes: 40, fee: 60, sale: 0, feed: 'cow', qty: 4 })
    expect(RECIPES.pigFeed).toMatchObject({ inputs: { potato: 1 }, minutes: 50, fee: 70, sale: 0, feed: 'pig', qty: 3 })
    expect(RECIPES.soup).toMatchObject({ inputs: { potato: 3 }, minutes: 40, fee: 200, sale: 4900 })
    expect(RECIPES.sauce).toMatchObject({ inputs: { tomato: 2 }, minutes: 55, fee: 180, sale: 4000 })
    expect(RECIPES.bread).toMatchObject({ machine: 'oven', inputs: { wheat: 2 }, minutes: 50, fee: 100, sale: 1670 })
  })
  it('재료는 작물·생산물이고 설비는 MACHINES에 있다', () => {
    for (const r of Object.values(RECIPES)) {
      for (const k of Object.keys(r.inputs)) expect(k in CROPS || k in GOODS).toBe(true)
      expect(MACHINES).toContain(r.machine)
      expect(r.qty).toBeGreaterThan(0)
    }
  })
  it('요리 qty는 1, 사료만 feed가 있다', () => {
    for (const r of Object.values(RECIPES)) if (!r.feed) expect(r.qty).toBe(1)
  })
})

describe('품목 도우미와 상수', () => {
  it('itemSale·itemLabel', () => {
    const ids: ItemId[] = ['radish', 'egg', 'pork', 'pickle', 'porkStew']
    expect(ids.map(itemSale)).toEqual([350, 500, 2350, 1400, 6750])
    expect(ids.map(itemLabel)).toEqual(['무', '달걀', '돼지고기', '무 피클', '토마토 돼지고기찜'])
    const g: GoodsId = 'milk'
    expect(itemSale(g)).toBe(1100)
    const r: RecipeId = 'cheese'
    expect(itemLabel(r)).toBe('치즈')
  })
  it('상수', () => {
    expect(MACHINES).toEqual(['stove', 'oven', 'dairy', 'smoker', 'mill'])
    expect(QUEUE_SLOTS).toBe(2)
    expect(STOCK_CAP).toBe(999)
    expect(BED_SIZE).toBe(6)
    expect(START_SEEDS).toEqual({ radish: 12 })
    expect(BEDS_PER_STEP).toBe(2)
    expect(FIELD_PLOTS).toEqual([12, 24, 36])
  })
})
