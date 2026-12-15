import { describe, expect, it } from 'vitest'
import { facing, moveInput, rightOf, turn, upOf } from './control.ts'

describe('조작 방향', () => {
  it('처음(yaw 0)은 운동장 쪽(+z)을 보고, 오른쪽은 서쪽(−x)이다', () => {
    const [fx, fz] = facing(0)
    expect(fx).toBeCloseTo(0)
    expect(fz).toBeCloseTo(1)
    const [rx, rz] = rightOf(0)
    expect(rx).toBeCloseTo(-1)
    expect(rz).toBeCloseTo(0)
  })
  it('마우스를 오른쪽으로 움직이면 오른쪽으로 돈다(바라보는 쪽이 원래 오른쪽으로 기운다)', () => {
    const l = turn({ yaw: 0, pitch: 0 }, 200, 0, 0.002)
    const [fx] = facing(l.yaw)
    const [rx] = rightOf(0)
    expect(Math.sign(fx)).toBe(Math.sign(rx))
  })
  it('마우스를 위로 움직이면(−dy) 위를 본다', () => {
    expect(turn({ yaw: 0, pitch: 0 }, 0, -100, 0.002).pitch).toBeGreaterThan(0)
  })
  it('W는 바라보는 쪽, D는 오른쪽으로 간다', () => {
    expect(moveInput(0, 1, 0)).toEqual([0, 100])
    expect(moveInput(0, 0, 1)).toEqual([-100, 0])
    expect(moveInput(Math.PI, 1, 0)).toEqual([0, -100])
    const [x, z] = moveInput(0, 1, 1)
    expect(Math.hypot(x, z)).toBeLessThanOrEqual(101)
  })
  it('다이브 높이: 내려다보면 0, 올려다보면 100', () => {
    expect(upOf(-0.4)).toBe(0)
    expect(upOf(0.5)).toBe(100)
    expect(upOf(0.1)).toBeGreaterThan(0)
  })
})
