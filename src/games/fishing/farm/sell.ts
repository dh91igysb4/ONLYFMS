// 농장 판매 계산: 하루 이익(마진) 한도 안에서만 마진을 쳐 준다. 순수 모듈.
// 날짜는 shared/kst.ts의 kstDate(logic.ts를 import하면 순환이 생긴다).
import { farmMarginCap } from '../../economy.ts'
import { kstDate } from '../../../shared/kst.ts'
import { CROPS, GOODS, RECIPES, itemSale, type ItemId } from './data.ts'
import { itemMargin, type FarmState } from './state.ts'

export type SellQuote = { pay: number; marginUsed: number; capped: boolean }

const isItem = (k: string): k is ItemId =>
  Object.hasOwn(CROPS, k) || Object.hasOwn(GOODS, k) || (Object.hasOwn(RECIPES, k) && !RECIPES[k as keyof typeof RECIPES].feed)

function usedToday(farm: FarmState, now: number): number {
  return farm.margin.day === kstDate(now) ? farm.margin.used : 0
}

export function marginLeft(farm: FarmState, now: number, econRate: number): number {
  return Math.max(0, farmMarginCap(econRate) - usedToday(farm, now))
}

export function sellQuote(
  farm: FarmState,
  items: Partial<Record<ItemId, number>>,
  now: number,
  econRate: number,
): SellQuote {
  let left = marginLeft(farm, now, econRate)
  let pay = 0
  let marginUsed = 0
  let capped = false
  for (const [id, n] of Object.entries(items)) {
    // 모르는 품목·양이 아닌 수는 건너뛴다(거절은 호출하는 쪽 몫).
    if (!isItem(id) || typeof n !== 'number' || !Number.isInteger(n) || n <= 0) continue
    const headline = n * itemSale(id)
    const eligible = n * itemMargin(id)
    const credited = Math.min(left, eligible)
    left -= credited
    marginUsed += credited
    pay += Math.max(0, headline - (eligible - credited))
    if (eligible > credited) capped = true
  }
  return { pay, marginUsed, capped }
}
