import { describe, expect, it } from 'vitest'
import { mapHere } from './mapHere.ts'
import { MAPS, mapFor } from './maps/index.ts'
import { TILE, defineMap, type MapDef } from './map.ts'
import { HALL } from './maps/hall.ts'
import { HALL2 } from './maps/hall2.ts'

const at = (tx: number, ty: number) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE })
const resolve = (a: Parameters<typeof mapFor>[0]) => mapFor(a)
// 회관에서 마을로 나가는 출구가 도착하는 마을 문 앞
const VILLAGE_DOOR = { area: 'village', ...HALL.exits.find((x) => x.target === 'village')!.entry }

describe('mapHere', () => {
  it('세계 지도 맵이면 지금 칸을 그대로', () => {
    const v = MAPS.village!
    expect(mapHere(v, { pos: at(10, 10), facing: 'up' }, resolve)?.area).toBe('village')
  })
  it('마을회관 1층에서 마을 문 앞을 돌려준다(계단 출구를 건너뛴다)', () => {
    expect(mapHere(HALL, { pos: at(20, 12), facing: 'down' }, resolve)).toEqual(VILLAGE_DOOR)
  })
  it('마을회관 2층도 1층을 거쳐 마을 문 앞', () => {
    expect(mapHere(HALL2, { pos: at(20, 12), facing: 'down' }, resolve)).toEqual(VILLAGE_DOOR)
  })
  it('세계 지도에 닿지 못하면 null(지도는 위치 표시 없이 연다)', () => {
    const rows = ['YYY', 'YFY', 'YYY']
    const a: MapDef = defineMap('hall', rows, { onWorldMap: false, exits: [{ at: { tx: 1, ty: 1, w: 1, h: 1 }, target: 'hall2', entry: { tx: 1, ty: 1, facing: 'up' } }] })
    const b: MapDef = defineMap('hall2', rows, { onWorldMap: false, exits: [{ at: { tx: 1, ty: 1, w: 1, h: 1 }, target: 'hall', entry: { tx: 1, ty: 1, facing: 'up' } }] })
    expect(mapHere(a, { pos: at(1, 1), facing: 'up' }, (x) => (x === 'hall' ? a : x === 'hall2' ? b : null))).toBeNull()
  })
})
