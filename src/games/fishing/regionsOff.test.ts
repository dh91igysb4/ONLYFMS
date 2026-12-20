// 신규 지역 기능 플래그가 꺼진 지금(regions.ts): 안개 계곡·등대 갯바위·유빙 바다가 데이터·맵 어디에도 없고 게임이 그대로다.
// 켠 세계는 gorge.test.ts·cape.test.ts·floe.test.ts가 본다. 켤 때는 그 지역 시험을 이 파일에서 빼고 개수 시험(175종·지역 10곳·해금 7곳 등)을 함께 고친다.
import { describe, expect, it } from 'vitest'
import { REGION_FLAGS, regionOn } from './regions.ts'
import { AREAS, CAPE_SPECIES, CHALLENGES, FLOE_SPECIES, GORGE_SPECIES, SPECIES, UNLOCKS } from './data.ts'
import { MAPS } from './maps/index.ts'
import { RIVER, riverMap } from './maps/river.ts'
import { VILLAGE, villageMap } from './maps/village.ts'
import { capeMap } from './maps/cape.ts'
import { TILE_CHARS } from './map.ts'

describe('신규 지역 플래그 꺼짐', () => {
  it('REGION_FLAGS는 모두 false(3D 지형·어획 모델이 준비되면 켠다)', () => {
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
  it('강 맵은 지금 칸 그대로(동쪽 출구·낙석 문 없음)', () => {
    expect(RIVER).toEqual(riverMap(false))
    expect(RIVER.exits.map((e) => e.target)).toEqual(['village', 'forest', 'lake'])
    expect(RIVER.gates.map((g) => g.area)).toEqual(['lake'])
  })
  it('마을 맵은 지금 칸 그대로(동쪽 출구·바위 문 없음)', () => {
    expect(VILLAGE).toEqual(villageMap(false))
    expect(VILLAGE.exits.map((e) => e.target)).toEqual(['river', 'tideflat', 'hall', 'hall'])
    expect(VILLAGE.gates.map((g) => g.area)).toEqual(['tideflat'])
    for (let ty = 0; ty < VILLAGE.h; ty++) expect(VILLAGE.rows[ty][VILLAGE.w - 1], `ty ${ty}`).not.toBe('.')
  })
  it('유빙 바다가 꺼진 갯바위에는 쇄빙선이 없다', () => {
    expect(capeMap(false).docks).toEqual([])
    expect(capeMap(true).docks.map((d) => d.target)).toEqual(['floe'])
  })
  it('갯바위 바닥 칸(G)은 있지만 지금 맵 어디에도 쓰이지 않는다', () => {
    expect(TILE_CHARS.G).toBe('crag')
    for (const m of Object.values(MAPS)) expect(m!.rows.join('').includes('G'), m!.id).toBe(false)
  })
})
