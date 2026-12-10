// 농장 수치 표 (설계 2026-12-04-personal-farm-design.md §4.2·4.4·4.5·4.6). 순수 데이터, 화면 import 금지.

export type CropId = 'radish' | 'wheat' | 'potato' | 'pumpkin' | 'carrot' | 'onion' | 'tomato' | 'berry'
export type FacilityId =
  | 'stove' | 'coop' | 'field12' | 'mill' | 'oven' | 'barn' | 'dairy' | 'field18' | 'pen' | 'smoker'
export type AnimalId = 'chicken' | 'cow' | 'pig'
export type GoodsId = 'egg' | 'milk' | 'pork'
export type RecipeId =
  | 'pickle' | 'soup' | 'stew' | 'sauce' | 'bread' | 'pie' | 'tart' | 'gratin'
  | 'cheese' | 'yogurt' | 'smoked' | 'porkStew' | 'chickenFeed' | 'cowFeed' | 'pigFeed'
type FeedRecipeId = 'chickenFeed' | 'cowFeed' | 'pigFeed'
/** 창고에 쌓이는 품목. 사료는 창고 품목이 아니다(따로 센다). */
export type ItemId = CropId | GoodsId | Exclude<RecipeId, FeedRecipeId>

/** §4.2 작물. minutes는 실제 시간(분). plots: 밭이 이만큼(12 처음·24 밭 확장1·36 밭 확장2) 넓어야 심는다(v49부터 이랑 2줄씩) */
export const CROPS: Record<CropId, { label: string; minutes: number; seed: number; sale: number; plots: 12 | 24 | 36 }> = {
  radish: { label: '무', minutes: 20, seed: 150, sale: 350, plots: 12 },
  wheat: { label: '밀', minutes: 120, seed: 210, sale: 560, plots: 12 },
  potato: { label: '감자', minutes: 240, seed: 400, sale: 1280, plots: 12 },
  pumpkin: { label: '호박', minutes: 1200, seed: 800, sale: 2400, plots: 12 },
  carrot: { label: '당근', minutes: 360, seed: 440, sale: 1390, plots: 24 },
  onion: { label: '양파', minutes: 480, seed: 550, sale: 1440, plots: 24 },
  tomato: { label: '토마토', minutes: 600, seed: 650, sale: 1600, plots: 24 },
  berry: { label: '딸기', minutes: 960, seed: 750, sale: 2120, plots: 36 },
}

/** §4.4 시설(표 순서). harvestDays: 수확한 날 조건, 없으면 0. */
export const FACILITIES: readonly {
  id: FacilityId; label: string; gold: number; wood: number; stone: number; iron: number
  needs: FacilityId[]; harvestDays: number
}[] = [
  { id: 'stove', label: '조리대', gold: 18000, wood: 8, stone: 6, iron: 0, needs: [], harvestDays: 1 },
  { id: 'coop', label: '닭장', gold: 26000, wood: 14, stone: 9, iron: 0, needs: ['stove'], harvestDays: 0 },
  { id: 'field12', label: '밭 24칸', gold: 70000, wood: 0, stone: 0, iron: 0, needs: [], harvestDays: 7 },
  { id: 'mill', label: '사료 분쇄기', gold: 16000, wood: 10, stone: 8, iron: 0, needs: ['coop'], harvestDays: 0 },
  { id: 'oven', label: '오븐', gold: 42000, wood: 8, stone: 16, iron: 4, needs: ['field12'], harvestDays: 0 },
  { id: 'barn', label: '외양간', gold: 58000, wood: 20, stone: 14, iron: 4, needs: ['field12'], harvestDays: 0 },
  { id: 'dairy', label: '유제품 가공기', gold: 46000, wood: 10, stone: 12, iron: 6, needs: ['barn'], harvestDays: 0 },
  { id: 'field18', label: '밭 36칸', gold: 280000, wood: 0, stone: 0, iron: 0, needs: ['field12'], harvestDays: 21 },
  { id: 'pen', label: '돼지우리', gold: 78000, wood: 26, stone: 19, iron: 8, needs: ['field18', 'barn'], harvestDays: 0 },
  { id: 'smoker', label: '훈제기', gold: 62000, wood: 10, stone: 18, iron: 8, needs: ['pen', 'oven'], harvestDays: 0 },
]

/** §4.5 생산물. */
export const GOODS: Record<GoodsId, { label: string; sale: number }> = {
  egg: { label: '달걀', sale: 500 },
  milk: { label: '우유', sale: 1100 },
  pork: { label: '돼지고기', sale: 2350 },
}

/** §4.5 가축. minutes는 한 주기, cycles는 출하까지 주기 수(돼지 2). */
export const ANIMALS: Record<AnimalId, {
  facility: FacilityId; price: number; feedPrice: number; minutes: number; cycles: number
  goods: GoodsId; qty: number; limit: number
}> = {
  chicken: { facility: 'coop', price: 2000, feedPrice: 160, minutes: 360, cycles: 1, goods: 'egg', qty: 1, limit: 3 },
  cow: { facility: 'barn', price: 10500, feedPrice: 400, minutes: 720, cycles: 1, goods: 'milk', qty: 1, limit: 2 },
  pig: { facility: 'pen', price: 5200, feedPrice: 550, minutes: 1440, cycles: 2, goods: 'pork', qty: 4, limit: 2 },
}

/** 가축 이름(화면) */
export const ANIMAL_LABELS: Record<AnimalId, string> = { chicken: '닭', cow: '소', pig: '돼지' }

/** §4.6 요리·가공. fee는 넣을 때 빠지는 JWD, 사료는 sale 0·feed 지정·qty 3/4/3. */
export const RECIPES: Record<RecipeId, {
  label: string; machine: FacilityId; inputs: Partial<Record<CropId | GoodsId, number>>
  minutes: number; fee: number; sale: number; feed?: AnimalId; qty: number
}> = {
  pickle: { label: '무 피클', machine: 'stove', inputs: { radish: 3 }, minutes: 25, fee: 100, sale: 1400, qty: 1 },
  soup: { label: '감자수프', machine: 'stove', inputs: { potato: 3 }, minutes: 40, fee: 200, sale: 4900, qty: 1 },
  stew: { label: '당근양파스튜', machine: 'stove', inputs: { carrot: 1, onion: 1 }, minutes: 70, fee: 180, sale: 3330, qty: 1 },
  sauce: { label: '토마토소스', machine: 'stove', inputs: { tomato: 2 }, minutes: 55, fee: 180, sale: 4000, qty: 1 },
  bread: { label: '밀빵', machine: 'oven', inputs: { wheat: 2 }, minutes: 50, fee: 100, sale: 1670, qty: 1 },
  pie: { label: '호박파이', machine: 'oven', inputs: { pumpkin: 1, egg: 1 }, minutes: 60, fee: 220, sale: 3750, qty: 1 },
  tart: { label: '딸기 타르트', machine: 'oven', inputs: { berry: 1, wheat: 1, egg: 1 }, minutes: 110, fee: 230, sale: 4410, qty: 1 },
  gratin: { label: '감자 그라탱', machine: 'oven', inputs: { potato: 1, onion: 1, milk: 1 }, minutes: 100, fee: 250, sale: 4920, qty: 1 },
  cheese: { label: '치즈', machine: 'dairy', inputs: { milk: 2 }, minutes: 120, fee: 180, sale: 3150, qty: 1 },
  yogurt: { label: '딸기 요구르트', machine: 'dairy', inputs: { milk: 1, berry: 1 }, minutes: 90, fee: 180, sale: 4200, qty: 1 },
  smoked: { label: '훈제 돼지고기', machine: 'smoker', inputs: { pork: 2 }, minutes: 180, fee: 260, sale: 6050, qty: 1 },
  porkStew: { label: '토마토 돼지고기찜', machine: 'smoker', inputs: { pork: 1, tomato: 1, onion: 1 }, minutes: 150, fee: 260, sale: 6750, qty: 1 },
  chickenFeed: { label: '닭 사료', machine: 'mill', inputs: { radish: 1 }, minutes: 30, fee: 40, sale: 0, feed: 'chicken', qty: 3 },
  cowFeed: { label: '소 사료', machine: 'mill', inputs: { carrot: 1 }, minutes: 40, fee: 60, sale: 0, feed: 'cow', qty: 4 },
  pigFeed: { label: '돼지 사료', machine: 'mill', inputs: { potato: 1 }, minutes: 50, fee: 70, sale: 0, feed: 'pig', qty: 3 },
}

/** 설비(대기열이 있는 시설). */
export const MACHINES: readonly FacilityId[] = ['stove', 'oven', 'dairy', 'smoker', 'mill']
export const QUEUE_SLOTS = 2
export const STOCK_CAP = 999
export const BED_SIZE = 6
/** 처음 갈린 이랑 수와 밭 확장(field12·field18) 하나가 여는 이랑 수(v49: 2줄씩, 모두 6줄 = 36칸) */
export const BEDS_PER_STEP = 2
/** 밭 확장 단계(지은 field12·field18 수)별 밭 칸 수 */
export const FIELD_PLOTS = [12, 24, 36] as const
export const START_SEEDS: Partial<Record<CropId, number>> = { radish: 12 }

function isCrop(id: ItemId): id is CropId {
  return id in CROPS
}
function isGoods(id: ItemId): id is GoodsId {
  return id in GOODS
}

export function itemSale(id: ItemId): number {
  if (isCrop(id)) return CROPS[id].sale
  if (isGoods(id)) return GOODS[id].sale
  return RECIPES[id].sale
}

export function itemLabel(id: ItemId): string {
  if (isCrop(id)) return CROPS[id].label
  if (isGoods(id)) return GOODS[id].label
  return RECIPES[id].label
}
