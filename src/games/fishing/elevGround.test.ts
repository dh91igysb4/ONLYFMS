import { describe, expect, it } from 'vitest'
import { ELEV_HH, ElevGround, elevProj, liftAt } from './elevGround.ts'
import { ROT_K, project, rotProj } from './rotView.ts'
import type { Elev } from './elev.ts'

// 4칸 × 4칸 땅: 아랫줄 두 칸(ty 2·3)은 높이 0, 윗줄 두 칸(ty 0·1)은 높이 40(축대). 그림은 한 색
const E: Elev = { w: 4, h: 4, base: [40, 40, 40, 40, 40, 40, 40, 40, 0, 0, 0, 0, 0, 0, 0, 0], gx: Array(16).fill(0), gy: Array(16).fill(0) }
const GREEN = 0xff00ff00
const tex = { px: new Uint32Array(64 * 64).fill(GREEN), w: 64, h: 64 }

describe('높이 있는 땅 그리기', () => {
  it('높이만큼 올려 그린다: 0° 시점에서 높은 칸 윗면은 K·y − 40·HH 줄에 보인다', () => {
    const g = new ElevGround(E, tex)
    const top = g.pixelAt(0, 20, ROT_K * 8 - 40 * ELEV_HH)
    expect(top.col).toBe(GREEN)
    expect(Math.abs(top.depth - 8)).toBeLessThan(1)
  })

  it('높이가 끊긴 곳(뒤가 높음)은 축대 면을 칠하고 깊이는 축대 자리', () => {
    const g = new ElevGround(E, tex)
    // 축대는 y = 32. 높은 땅 앞 끝(40 높이)과 낮은 땅 뒤 끝(0) 사이의 화면 줄
    const wall = g.pixelAt(0, 20, ROT_K * 32 - 20 * ELEV_HH)
    expect(wall.col).not.toBe(0)
    expect(wall.col).not.toBe(GREEN)
    expect(wall.depth).toBeCloseTo(32, 0)
  })

  it('맵 밖은 칠하지 않는다', () => {
    const g = new ElevGround(E, tex)
    expect(g.pixelAt(0, 100, 10).col).toBe(0)
  })

  it('180° 시점에서는 높은 땅이 앞이라 낮은 땅을 가린다(깊이가 더 크다)', () => {
    const g = new ElevGround(E, tex)
    // 180°: U = −x, Y' = −y. 낮은 땅 칸 (x 20, y 40)은 V = −40·K, 높은 땅 앞 끝 y = 32 → Y' −32 > −40
    const v = -ROT_K * 40
    const px = g.pixelAt(4, -20, v)
    expect(px.depth).toBeGreaterThan(-40)
  })

  it('투영은 캐릭터가 선 땅 높이만큼 화면을 내려 캐릭터를 가운데 둔다', () => {
    const pos = { x: 20, y: 8 }
    const flat = rotProj(pos, 0, 200, 120)
    const p = elevProj(E, pos, 0, 200, 120)
    const lifted = project(p, pos.x, pos.y).y - liftAt(E, pos.x, pos.y)
    expect(Math.abs(lifted - project(flat, pos.x, pos.y).y)).toBeLessThanOrEqual(1)
  })
})
