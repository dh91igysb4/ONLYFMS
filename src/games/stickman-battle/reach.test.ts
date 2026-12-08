import { describe, expect, test } from 'vitest'
import { MAPS } from './maps.ts'
import { reach } from './reach.ts'

describe('맵 도달', () => {
  test.each(MAPS.map((m) => [m.id, m]))('%s: 모든 발판에 갈 수 있고 어디서든 처음 자리로 돌아올 수 있다', (_id, m) => {
    const r = reach(m, m.spawns[0])
    const summarize = (pts: [number, number][]) => [...new Set(pts.map(([, y]) => y))].sort((a, b) => a - b)
    expect(summarize(r.unreachable), '갈 수 없는 높이').toEqual([])
    expect(summarize(r.stuck), '못 돌아오는 높이').toEqual([])
  })
})
