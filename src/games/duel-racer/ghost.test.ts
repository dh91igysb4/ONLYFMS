// 스피드 개인전 고스트(2026-12-03): 달린 자세를 띄엄띄엄 적어 문자열로 묶고, 다시 풀어 틱마다 보간한다.
import { expect, test } from 'vitest'
import { GHOST_EVERY, GHOST_MAX_CHARS, createGhostRecorder, decodeGhost, ghostPose } from './ghost.ts'
import type { Pose } from './race.ts'

const pose = (x: number, yaw = 0): Pose => ({
  pos: { x, y: 1, z: -x },
  quat: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
})

test('records only every GHOST_EVERY ticks from the start, plus the finish, and round-trips', () => {
  const r = createGhostRecorder()
  r.push(-5, pose(-1)) // 카운트다운: 적지 않는다
  for (let t = 0; t <= 10; t++) r.push(t, pose(t))
  r.push(10, pose(10)) // 같은 틱 두 번: 한 번만
  r.finish(11, pose(11))
  const g = decodeGhost(r.encode())!
  expect(g).not.toBeNull()
  expect(Array.from(g.ticks)).toEqual([0, GHOST_EVERY, 2 * GHOST_EVERY, 11])
  expect(g.end).toBe(11)
})

test('a frame skipped by a slow screen is not lost: the next pushed tick is recorded', () => {
  const r = createGhostRecorder()
  r.push(0, pose(0))
  r.push(3, pose(3))
  r.push(9, pose(9)) // 4·8틱을 건너뜀
  r.push(12, pose(12))
  r.push(13, pose(13))
  const g = decodeGhost(r.encode())!
  expect(Array.from(g.ticks)).toEqual([0, 9, 13])
})

test('ghostPose interpolates position and rotation between frames and holds at the ends', () => {
  const r = createGhostRecorder()
  r.push(0, pose(0, 0))
  r.push(4, pose(8, Math.PI / 2))
  r.finish(8, pose(16, Math.PI / 2))
  const g = decodeGhost(r.encode())!
  const mid = ghostPose(g, 2)
  expect(mid.pos.x).toBeCloseTo(4, 3)
  expect(mid.pos.z).toBeCloseTo(-4, 3)
  const yaw = 2 * Math.atan2(mid.quat.y, mid.quat.w)
  expect(yaw).toBeCloseTo(Math.PI / 4, 2)
  expect(Math.hypot(mid.quat.x, mid.quat.y, mid.quat.z, mid.quat.w)).toBeCloseTo(1, 5)
  expect(ghostPose(g, -30).pos.x).toBeCloseTo(0, 3)
  expect(ghostPose(g, 500).pos.x).toBeCloseTo(16, 3)
  // 틱 사이(소수)도 된다
  expect(ghostPose(g, 1.5).pos.x).toBeCloseTo(3, 3)
})

test('a sign-flipped quaternion takes the short way round', () => {
  const r = createGhostRecorder()
  const a = pose(0, 0)
  const b = pose(4, 0.2)
  r.push(0, a)
  r.push(4, { pos: b.pos, quat: { x: -b.quat.x, y: -b.quat.y, z: -b.quat.z, w: -b.quat.w } })
  const g = decodeGhost(r.encode())!
  const mid = ghostPose(g, 2)
  const yaw = 2 * Math.atan2(mid.quat.y * Math.sign(mid.quat.w), Math.abs(mid.quat.w))
  expect(yaw).toBeCloseTo(0.1, 2)
})

test('an 80 s lap fits well under the size cap', () => {
  const r = createGhostRecorder()
  for (let t = 0; t <= 80 * 60; t++) r.push(t, pose(t / 10, t / 100))
  const s = r.encode()
  expect(s.length).toBeLessThan(GHOST_MAX_CHARS / 3)
})

test('garbage, empty and wrong-version strings decode to null', () => {
  expect(decodeGhost('')).toBeNull()
  expect(decodeGhost('@@@not base64')).toBeNull()
  expect(decodeGhost(btoa('\u0009abc'))).toBeNull()
  expect(decodeGhost(createGhostRecorder().encode())).toBeNull()
})
