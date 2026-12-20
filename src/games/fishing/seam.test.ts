import { describe, expect, it } from 'vitest'
import { ALL_AREAS_OPEN, TILE, tileAt } from './map.ts'
import { MAPS } from './maps/index.ts'
import { isSeam, neighboursOf, seamAt } from './neighbours.ts'
import { FEET, stepWalk, type Player } from './walk.ts'

const ids = (id: keyof typeof MAPS) => neighboursOf(MAPS[id]!).map((n) => n.map.id).sort()

describe('한 장처럼 이어 걷기', () => {
  it('이웃: 마을·강·숲·늪지·갯벌은 잇대어 그리고, 산 호수·산정 호수는 먼 곳(암전)이라 잇지 않는다', () => {
    expect(ids('village')).toEqual(['cape', 'river', 'tideflat'])
    expect(ids('river')).toEqual(['forest', 'gorge', 'village'])
    expect(ids('cape')).toEqual(['village'])
    expect(ids('gorge')).toEqual(['river'])
    expect(ids('floe')).toEqual([])
    expect(ids('forest')).toEqual(['river', 'swamp', 'tideflat'])
    expect(ids('lake')).toEqual([])
    expect(ids('summit')).toEqual([])
    const lakeExit = MAPS.river!.exits.find((e) => e.target === 'lake')!
    expect(isSeam(MAPS.river!, lakeExit)).toBe(false)
    expect(isSeam(MAPS.village!, MAPS.village!.exits.find((e) => e.target === 'river')!)).toBe(true)
  })

  it('마을 북쪽 길 끝에서 위로 걸으면 강 맵 남쪽 끝 같은 칸으로, 월드 위치는 거의 그대로', () => {
    const v = MAPS.village!
    const pos = { x: 24.5 * TILE, y: FEET.h / 2 }
    expect(seamAt(v, pos, { x: 0, y: 1 }, ALL_AREAS_OPEN)).toBeNull() // 바깥쪽으로 걸을 때만
    const s = seamAt(v, pos, { x: 0, y: -1 }, ALL_AREAS_OPEN)!
    const r = MAPS.river!
    expect(s.target).toBe('river')
    expect(s.pos.x).toBe(pos.x)
    expect(Math.floor(s.pos.y / TILE)).toBe(r.h - 1)
    expect(r.h * TILE - s.pos.y).toBeLessThan(FEET.h)
    // 되돌아가기: 강 남쪽 끝에서 아래로
    const back = seamAt(r, s.pos, { x: 0, y: 1 }, ALL_AREAS_OPEN)!
    expect(back.target).toBe('village')
    expect(back.pos.x).toBe(pos.x)
  })

  it('안 연 지역으로는 넘어가지 않는다, 건너편이 나무면 막힌다', () => {
    const v = MAPS.village!
    expect(seamAt(v, { x: 24.5 * TILE, y: FEET.h / 2 }, { x: 0, y: -1 }, new Set(['village']))).toBeNull()
    const r = MAPS.river!
    // 마을 북쪽 끝 칸 가운데 강 맵 남쪽 끝이 나무인 칸
    const tx = [...Array(v.w).keys()].find((x) => tileAt(r, x, r.h - 1) === 'tree' && tileAt(v, x, 0) !== 'tree')
    if (tx !== undefined) expect(seamAt(v, { x: (tx + 0.5) * TILE, y: FEET.h / 2 }, { x: 0, y: -1 }, ALL_AREAS_OPEN)).toBeNull()
  })

  it('이어진 변의 출구 칸에서 바깥으로 걸으면(실제 걸음 간격으로) 이웃 맵으로 넘어간다', () => {
    for (const id of ['village', 'river', 'forest', 'swamp', 'tideflat', 'cape', 'gorge'] as const) {
      const m = MAPS[id]!
      for (const e of m.exits) {
        if (!('edge' in e) || !isSeam(m, e)) continue
        const dir = { n: { x: 0, y: -1 }, s: { x: 0, y: 1 }, w: { x: -1, y: 0 }, e: { x: 1, y: 0 } }[e.edge]
        for (const dt of [16, 33, 50]) {
          const along = (e.from + 0.5) * TILE
          const depth = 2.5 * TILE
          const start = e.edge === 'n' ? { x: along, y: depth } : e.edge === 's' ? { x: along, y: m.h * TILE - depth } : e.edge === 'w' ? { x: depth, y: along } : { x: m.w * TILE - depth, y: along }
          let p: Player = { pos: start, facing: 'up', moving: false, walkMs: 0 }
          let hit = null
          for (let i = 0; i < 200 && !hit; i++) {
            p = stepWalk(m, p, dir, dt, ALL_AREAS_OPEN)
            hit = seamAt(m, p.pos, dir, ALL_AREAS_OPEN)
          }
          expect(hit?.target, `${id} ${e.edge} → ${e.target} dt ${dt}`).toBe(e.target)
        }
      }
    }
  })
})

