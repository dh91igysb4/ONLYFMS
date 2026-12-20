// 출시 후에도 세 지역을 비활성화한 구성에서 이전 데이터와 지도 경계를 유지한다.
import { describe, expect, it, vi } from 'vitest'

vi.mock('./regions.ts', async (importOriginal) => {
  const { regionOn } = await importOriginal<typeof import('./regions.ts')>()
  const disabled = { gorge: false, cape: false, floe: false }
  return { REGION_FLAGS: disabled, regionOn: (id: keyof typeof disabled, flags = disabled) => regionOn(id, flags) }
})

import { REGION_FLAGS, regionOn } from './regions.ts'
import { AREAS, CAPE_SPECIES, CHALLENGES, FLOE_SPECIES, GORGE_SPECIES, SPECIES, UNLOCKS } from './data.ts'
import { MAPS } from './maps/index.ts'
import { RIVER, riverMap } from './maps/river.ts'
import { VILLAGE, villageMap } from './maps/village.ts'
import { capeMap } from './maps/cape.ts'
import { TILE_CHARS } from './map.ts'

describe('신규 지역 플래그 꺼짐', () => {
  it('모두 끄면 세 지역이 비활성화되고 별도 설정값도 적용된다', () => {
    expect(REGION_FLAGS).toEqual({ gorge: false, cape: false, floe: false })
    expect(regionOn('gorge')).toBe(false)
    expect(regionOn('cape')).toBe(false)
    expect(regionOn('floe')).toBe(false)
    expect(regionOn('gorge', { gorge: true, cape: false, floe: false })).toBe(true)
  })
  it('신규 지역 세 곳의 지역·어종·해금·도전과제·맵이 없다', () => {
    for (const id of ['gorge', 'cape', 'floe'] as const) {
      expect(AREAS.some((a) => a.id === id)).toBe(false)
      expect(UNLOCKS).not.toHaveProperty(id)
      expect(CHALLENGES.some((c) => c.area === id)).toBe(false)
      expect(MAPS).not.toHaveProperty(id)
    }
    expect(SPECIES).toHaveLength(175)
    for (const s of [...GORGE_SPECIES, ...CAPE_SPECIES, ...FLOE_SPECIES]) expect(SPECIES.some((x) => x.id === s.id)).toBe(false)
  })
  it('강 맵은 기존 칸 그대로(동쪽 출구·낙석 문 없음)', () => {
    expect(RIVER).toEqual(riverMap(false))
    expect(RIVER.exits.map((e) => e.target)).toEqual(['village', 'forest', 'lake'])
    expect(RIVER.gates.map((g) => g.area)).toEqual(['lake'])
  })
  it('마을 맵은 기존 칸 그대로(동쪽 출구·바위 문 없음)', () => {
    expect(VILLAGE).toEqual(villageMap(false))
    expect(VILLAGE.exits.map((e) => e.target)).toEqual(['river', 'tideflat', 'hall', 'hall'])
    expect(VILLAGE.gates.map((g) => g.area)).toEqual(['tideflat'])
    for (let ty = 0; ty < VILLAGE.h; ty++) expect(VILLAGE.rows[ty][VILLAGE.w - 1], `ty ${ty}`).not.toBe('.')
  })
  it('유빙 바다가 꺼진 갯바위에는 쇄빙선이 없다', () => {
    expect(capeMap(false).docks).toEqual([])
    expect(capeMap(true).docks.map((d) => d.target)).toEqual(['floe'])
  })
  it('갯바위 바닥 칸(G)은 있지만 비활성 맵 어디에도 쓰이지 않는다', () => {
    expect(TILE_CHARS.G).toBe('crag')
    for (const m of Object.values(MAPS)) expect(m!.rows.join('').includes('G'), m!.id).toBe(false)
  })
})
