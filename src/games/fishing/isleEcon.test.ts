import { describe, expect, it } from 'vitest'
import { REF } from '../economy.ts'
import { B_GOLD_TOTAL, ISLE_ZONES, MAT_CAP, TOOL_MAX, clearCost, hasMats, minusMats, newMats, toolCost, zoneNeeds } from './isleEcon.ts'

describe('내 섬 B 가격 (설계 2026-11-26-my-isle-b §5.4)', () => {
  it('개간 구역 골드는 floor10(REF/4 × k^1.7), 재료 나무 8k·돌 6k·철 3(k−2)', () => {
    expect(ISLE_ZONES).toBe(8)
    expect(MAT_CAP).toBe(999)
    expect([1, 2, 3, 8].map((k) => clearCost(k).gold)).toEqual([5120, 16650, 33170, 175770])
    expect(clearCost(1)).toEqual({ gold: 5120, wood: 8, stone: 6, iron: 0 })
    expect(clearCost(3)).toEqual({ gold: 33170, wood: 24, stone: 18, iron: 3 })
    expect(clearCost(8)).toMatchObject({ wood: 64, stone: 48, iron: 18 })
  })
  it('구역 5부터 도끼·곡괭이 2, 7부터 삽 2', () => {
    expect(zoneNeeds(4)).toEqual({ axe: 1, pick: 1, shovel: 1 })
    expect(zoneNeeds(5)).toEqual({ axe: 2, pick: 2, shovel: 1 })
    expect(zoneNeeds(7)).toEqual({ axe: 2, pick: 2, shovel: 2 })
  })
  it('도구 2·3단계 가격, 1단계는 없음', () => {
    expect(toolCost(2)).toEqual({ gold: 4000, wood: 10, stone: 0, iron: 5 })
    expect(toolCost(3)).toEqual({ gold: 16000, wood: 20, stone: 0, iron: 15 })
    expect(toolCost(1)).toBeNull()
    expect(toolCost(5)).toBeNull()
  })
  it('B 골드 총액은 REF × 30 ±15%', () => {
    let sum = 0
    for (let k = 1; k <= ISLE_ZONES; k++) sum += clearCost(k).gold
    sum += 3 * (toolCost(2)!.gold + toolCost(3)!.gold)
    expect(B_GOLD_TOTAL).toBe(sum)
    expect(sum).toBeGreaterThanOrEqual(REF * 30 * 0.85)
    expect(sum).toBeLessThanOrEqual(REF * 30 * 1.15)
  })
})

describe('집 단계 가격 (설계 2026-11-26-my-isle-c §4.2)', () => {
  it('단계 n 골드 floor10(REF×1.7×n^1.8), 나무 30n·돌 20n·철 10(n−1), 개간 조건', async () => {
    const { HOUSE_MAX, houseCost, houseNeedsCleared, HOUSE_GOLD_TOTAL } = await import('./isleEcon.ts')
    expect(HOUSE_MAX).toBe(4)
    expect([1, 2, 3, 4].map((n) => houseCost(n).gold)).toEqual([34850, 121350, 251770, 422580])
    // 첫 집(오두막)만 재료 특례: 나무 20·돌 12·철 0 (농장 설계 §6)
    expect(houseCost(1)).toEqual({ gold: 34850, wood: 20, stone: 12, iron: 0 })
    expect(houseCost(2)).toEqual({ gold: 121350, wood: 60, stone: 40, iron: 10 })
    expect([1, 2, 3, 4].map(houseNeedsCleared)).toEqual([0, 0, 4, 8])
    expect(HOUSE_GOLD_TOTAL).toBe(830550)
    expect(HOUSE_GOLD_TOTAL).toBeGreaterThanOrEqual(REF * 40 * 0.85)
    expect(HOUSE_GOLD_TOTAL).toBeLessThanOrEqual(REF * 40 * 1.15)
  })
})

describe('도구 4단계와 재료 다섯 종', () => {
  it('도구 4단계: 40,000 JWD + 나무 30·철 25·수정 10·금광석 10', () => {
    expect(TOOL_MAX).toBe(4)
    expect(toolCost(4)).toEqual({ gold: 40000, wood: 30, stone: 0, iron: 25, crystal: 10, goldOre: 10 })
    expect(toolCost(5)).toBeNull()
  })
  it('hasMats·minusMats는 비용에 없는 수정·금광석을 0으로 본다', () => {
    const have = { ...newMats(), wood: 5, crystal: 3 }
    expect(hasMats(have, { wood: 5, stone: 0, iron: 0 })).toBe(true)
    expect(hasMats(have, { wood: 0, stone: 0, iron: 0, crystal: 4 })).toBe(false)
    expect(minusMats(have, { wood: 2, stone: 0, iron: 0, crystal: 3 })).toEqual({ ...newMats(), wood: 3 })
  })
})
