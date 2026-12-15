import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { dragTurn, mouseTurn, orient, turnLook, type Look } from './fpsLook.ts'

/** 시점에서 실제 카메라가 보는 방향(three 좌표: X 동, Y 위, −Z 북) */
function facing(look: Look): Vector3 {
  const cam = new PerspectiveCamera()
  orient(cam, look)
  cam.updateMatrixWorld()
  return cam.getWorldDirection(new Vector3())
}

describe('1인칭 시점 방향', () => {
  it('yaw 0은 북쪽(−Z)을 본다', () => {
    const d = facing({ yaw: 0, pitch: 0 })
    expect(d.z).toBeCloseTo(-1)
    expect(d.x).toBeCloseTo(0)
  })

  it('마우스를 오른쪽으로 밀면 오른쪽(북쪽을 볼 때 동쪽 +X)으로 돈다', () => {
    const look = { yaw: 0, pitch: 0 }
    const d = mouseTurn(100, 0, 0.001)
    turnLook(look, d.dyaw, d.dpitch)
    expect(facing(look).x).toBeGreaterThan(0.09)
  })

  it('마우스를 왼쪽으로 밀면 왼쪽(서쪽 −X)으로 돈다', () => {
    const look = { yaw: 0, pitch: 0 }
    const d = mouseTurn(-100, 0, 0.001)
    turnLook(look, d.dyaw, d.dpitch)
    expect(facing(look).x).toBeLessThan(-0.09)
  })

  it('마우스를 앞으로 밀면(movementY < 0) 위를, 당기면 아래를 본다', () => {
    const up = { yaw: 0, pitch: 0 }
    let d = mouseTurn(0, -100, 0.001)
    turnLook(up, d.dyaw, d.dpitch)
    expect(facing(up).y).toBeGreaterThan(0.09)
    const down = { yaw: 0, pitch: 0 }
    d = mouseTurn(0, 100, 0.001)
    turnLook(down, d.dyaw, d.dpitch)
    expect(facing(down).y).toBeLessThan(-0.09)
  })

  it('다른 쪽을 보고 있어도 오른쪽으로 밀면 화면 오른쪽으로 돈다', () => {
    for (const yaw of [0.7, 2, -2.5]) {
      const look = { yaw, pitch: 0.3 }
      const before = facing(look)
      const d = mouseTurn(50, 0, 0.002)
      turnLook(look, d.dyaw, d.dpitch)
      const after = facing(look)
      // 위에서 볼 때 before → after가 시계 방향(오른쪽)이면 before × after의 Y가 음수
      expect(before.clone().cross(after).y).toBeLessThan(0)
    }
  })

  it('손가락 끌기도 마우스와 같은 쪽으로 돈다', () => {
    expect(dragTurn(10, -5, 0.004)).toEqual(mouseTurn(10, -5, 0.004))
  })

  it('고개는 위아래 한도에서 멈춘다', () => {
    const look = { yaw: 0, pitch: 0 }
    turnLook(look, 0, 10)
    expect(look.pitch).toBeCloseTo(1.5)
    turnLook(look, 0, -20)
    expect(look.pitch).toBeCloseTo(-1.5)
  })
})
