import { expect, test } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { CARS } from '../constants.ts'
import { quatYPR } from '../physics/world.ts'
import {
  CAM_BACK, CAM_UP, FOV_FAST, FOV_SLOW, SHAKE_DECAY, SHAKE_HARD_DV, SHAKE_HARD_TRAUMA, SHAKE_MAX, bumpTrauma, chaseCamera, decayTrauma, frameCar, shakeOffset, type CamPose,
} from './camera.ts'

const car = (yaw: number, roll = 0, speed = 0) => ({
  pos: { x: 10, y: 1, z: 20 },
  quat: quatYPR(yaw, 0, roll),
  vel: { x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed },
})

function settle(c: ReturnType<typeof car>, seconds = 3): CamPose {
  let p: CamPose | null = null
  for (let k = 0; k < seconds * 60; k++) p = chaseCamera(p, c, 1 / 60)
  return p!
}

test('settles behind and above a still car', () => {
  const p = settle(car(0))
  expect(p.pos.x).toBeCloseTo(10, 3)
  expect(p.pos.z).toBeCloseTo(20 - CAM_BACK, 3)
  expect(p.pos.y).toBeCloseTo(1 + CAM_UP, 3)
})

test('follows the car heading (yaw 90° → behind is -x)', () => {
  const p = settle(car(Math.PI / 2))
  expect(p.pos.x).toBeCloseTo(10 - CAM_BACK, 3)
  expect(p.pos.z).toBeCloseTo(20, 3)
})

test('stays level and above the car when the car rolls upside down', () => {
  const p = settle(car(0, Math.PI))
  expect(p.pos.y).toBeCloseTo(1 + CAM_UP, 3)
  expect(p.pos.z).toBeCloseTo(20 - CAM_BACK, 3)
})

test('field of view widens with speed', () => {
  const fovs = [0, 10, 25, 40, 50].map((v) => settle(car(0, 0, v), 2).fov)
  expect(fovs[0]).toBeCloseTo(FOV_SLOW, 3)
  expect(fovs[4]).toBeCloseTo(FOV_FAST, 3)
  for (let i = 1; i < fovs.length; i++) expect(fovs[i]).toBeGreaterThan(fovs[i - 1])
})

test('first frame snaps to the target', () => {
  const p = chaseCamera(null, car(0), 1 / 60)
  expect(p.pos.z).toBeCloseTo(20 - CAM_BACK, 3)
})

test('the camera sits close and low so the car fills more of the screen, and speed barely widens the view', () => {
  // 2026-11-29 한 번 더 붙였다
  expect(CAM_BACK).toBeLessThanOrEqual(4.5)
  expect(CAM_UP).toBeLessThanOrEqual(1.7)
  expect(FOV_FAST - FOV_SLOW).toBeLessThanOrEqual(5)
})

test('while drifting (nose turned in), the camera follows the travel direction, not the nose', () => {
  // 머리는 0.35rad 오른쪽(yaw -0.35), 진행은 +z로 30m/s
  const c = { pos: { x: 0, y: 1, z: 0 }, quat: quatYPR(-0.35, 0, 0), vel: { x: 0, y: 0, z: 30 } }
  let p: CamPose | null = null
  for (let k = 0; k < 180; k++) p = chaseCamera(p, c, 1 / 60)
  // 카메라가 차 뒤(진행 반대쪽)에서 옆으로 크게 돌지 않는다: 머리를 따라가면 x ≈ +CAM_BACK·sin(0.35) ≈ 1.5
  // 진행 방향을 driftTune.camFollow(기본 0.6)만큼 따르므로 머리만 따라갈 때의 절반 아래
  expect(Math.abs(p!.pos.x)).toBeLessThan(CAM_BACK * Math.sin(0.35) * 0.5)
})

test('bump shake: trauma scales with hit strength, decays to exactly 0 within 1/SHAKE_DECAY s, and rest offset is 0', () => {
  expect(bumpTrauma(0)).toBe(0)
  expect(bumpTrauma(SHAKE_HARD_DV / 2)).toBeCloseTo(SHAKE_HARD_TRAUMA / 2)
  expect(bumpTrauma(100)).toBe(SHAKE_HARD_TRAUMA)
  let t = 1
  for (let i = 0; i <= Math.ceil(60 / SHAKE_DECAY); i++) t = decayTrauma(t, 1 / 60) // 부동소수 오차로 한 프레임 여유
  expect(t).toBe(0)
  expect(shakeOffset(0, 1.234)).toEqual({ x: 0, y: 0, roll: 0 })
  // 한 번 세게 부딪혀도 흔들림은 작다(트라우마²)
  const o = shakeOffset(SHAKE_HARD_TRAUMA, 0.37)
  expect(Math.abs(o.x)).toBeLessThanOrEqual(SHAKE_MAX.x * 0.25 + 1e-9)
  expect(Math.abs(o.roll)).toBeLessThanOrEqual(SHAKE_MAX.roll * 0.25 + 1e-9)
})

test.each([16 / 9, 1, 390 / 844])('keeps the car in frame at rest, in a bend and during a spin (aspect %f)', (aspect) => {
  for (const { exhaust } of Object.values(CARS)) {
    const rear = -exhaust[0][2]
    for (const [speed, slip, spin] of [[0, 0, 0], [34, 0.35, 0], [50, -0.55, 0], [0, 0, Math.PI / 2]]) {
      const c = car(slip, 0, speed)
      c.vel = { x: 0, y: 0, z: speed }
      const pose = chaseCamera(null, c, 1 / 60)
      // 직전 굽이에서 카메라가 아직 차 옆에 있는 경우
      pose.pos.x += slip * 1.8
      const frame = frameCar(pose, { position: c.pos, quaternion: c.quat }, rear, aspect, spin !== 0)
      const camera = new PerspectiveCamera(frame.fov, aspect, 0.1, 100)
      camera.position.copy(frame.pos)
      camera.lookAt(frame.look.x, frame.look.y, frame.look.z)
      camera.updateMatrixWorld()
      for (const x of [-1, 1]) for (const z of [-rear, rear]) {
        const point = new Vector3(x, -0.99, z).applyAxisAngle(new Vector3(0, 1, 0), slip + spin)
        const clip = point.add(c.pos).project(camera)
        expect(Math.max(Math.abs(clip.x), Math.abs(clip.y))).toBeLessThan(1)
      }
    }
  }
})

test('the chase view keeps the width of the 911 without stretching its roof over the road', () => {
  // 실측한 911의 뒤 펜더와 지붕 꼭대기, 범퍼 아래쪽을 16:9 화면에 투영한다.
  for (const speed of [0, 34, 50]) {
    const c = car(0, 0, speed)
    const pose = chaseCamera(null, c, 1 / 60)
    pose.pos.z -= speed * 0.12
    const frame = frameCar(pose, { position: c.pos, quaternion: c.quat }, -CARS.p993.exhaust[0][2], 16 / 9, false)
    const camera = new PerspectiveCamera(frame.fov, 16 / 9, 0.1, 100)
    camera.position.copy(frame.pos)
    camera.lookAt(frame.look.x, frame.look.y, frame.look.z)
    camera.updateMatrixWorld()
    const pixel = (x: number, y: number, z: number) =>
      new Vector3(x, y - 0.99, z).add(c.pos).project(camera).multiply(new Vector3(750, 422, 1))
    const width = Math.abs(pixel(0.81, 0.53, -1.56).x) * 2
    const height = pixel(0, 1.28, -0.1).y - pixel(0, 0.2, -2.08).y
    expect(width).toBeGreaterThan(210)
    expect(height / width).toBeLessThan(0.9)
  }
})
