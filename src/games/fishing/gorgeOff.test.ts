// 신규 지역 기능 플래그가 꺼진 지금(regions.ts): 안개 계곡이 데이터·맵 어디에도 없고 게임이 그대로다.
// 켠 세계는 gorge.test.ts가 본다. 켤 때는 이 파일을 지우고 개수 시험(175종·지역 10곳·해금 7곳 등)을 함께 고친다.
import { describe, expect, it } from 'vitest'
import { REGION_FLAGS, regionOn } from './regions.ts'
import { AREAS, CHALLENGES, GORGE_SPECIES, SPECIES, UNLOCKS } from './data.ts'
import { MAPS } from './maps/index.ts'
import { RIVER, riverMap } from './maps/river.ts'

describe('신규 지역 플래그 꺼짐', () => {
  it('REGION_FLAGS.gorge는 false(3D 지형·어획 모델이 준비되면 켠다)', () => {
    expect(REGION_FLAGS.gorge).toBe(false)
    expect(regionOn('gorge')).toBe(false)
    expect(regionOn('gorge', { gorge: true })).toBe(true)
  })
  it('안개 계곡 지역·어종·해금·도전과제·맵이 없다', () => {
    expect(AREAS.some((a) => a.id === 'gorge')).toBe(false)
    expect(SPECIES).toHaveLength(175)
    for (const s of GORGE_SPECIES) expect(SPECIES.some((x) => x.id === s.id)).toBe(false)
    expect(UNLOCKS).not.toHaveProperty('gorge')
    expect(CHALLENGES.some((c) => c.area === 'gorge')).toBe(false)
    expect(MAPS).not.toHaveProperty('gorge')
  })
  it('강 맵은 지금 칸 그대로(동쪽 출구·낙석 문 없음)', () => {
    expect(RIVER).toEqual(riverMap(false))
    expect(RIVER.exits.map((e) => e.target)).toEqual(['village', 'forest', 'lake'])
    expect(RIVER.gates.map((g) => g.area)).toEqual(['lake'])
  })
})
