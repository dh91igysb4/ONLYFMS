import { describe, expect, it } from 'vitest'
import { groundShape, groundTurn, TURN_STEP } from '../../../valley-blockout/ground-turn.mjs'

// 3D는 칸 격자를 휘어 그린다. 화면(3D 세상) 기준 입력을 groundTurn으로 바꿔 걸으면
// 3D에서 움직인 방향·길이가 입력과 같아야 한다(옆으로 미끄러지지 않는다).
const IDS = ['forest', 'river', 'swamp', 'lake', 'summit', 'tideflat', 'island', 'farm', 'crescent', 'twin', 'cave', 'mine7']

describe('groundTurn', () => {
  it('휜 3D 세상에서 입력한 방향으로 움직인다', () => {
    for (const id of IDS) {
      const turn = groundTurn(id)!
      const shape = groundShape(id)!
      let worst = 0
      let worstLen = 0
      for (let x = 1.3; x < 48; x += 2.1) {
        for (let z = 1.7; z < 40; z += 1.9) {
          for (let k = 0; k < 16; k++) {
            const a = (k * Math.PI) / 8
            const v = { x: Math.cos(a), y: Math.sin(a) }
            const g = turn(x, z, v)
            const e = TURN_STEP
            const [u0, w0] = shape.point(x, z)
            const [u1, w1] = shape.point(x + g.x * e, z + g.y * e)
            const mx = (u1 - u0) / e
            const my = (w1 - w0) / e
            const err = Math.abs(Math.atan2(v.x * my - v.y * mx, v.x * mx + v.y * my)) * 180 / Math.PI
            worst = Math.max(worst, err)
            worstLen = Math.max(worstLen, Math.abs(Math.hypot(mx, my) - 1))
          }
        }
      }
      expect(worst, id).toBeLessThan(1)
      expect(worstLen, id).toBeLessThan(0.02)
    }
  })

  it('휘지 않는 맵은 그대로 둔다', () => {
    expect(groundTurn('village')).toBeNull()
    expect(groundTurn('home1')).toBeNull()
  })
})
