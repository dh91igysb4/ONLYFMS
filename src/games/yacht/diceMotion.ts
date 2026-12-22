import { Quaternion, Vector3 } from 'three'
import type { Spot } from './trayLayout.ts'

export const SIDE = 1.04
export const BEVEL = 0.14

export const WIDTH = 7.5
export const TILT = 0.24
const depth = WIDTH * Math.hypot(1, TILT)
// RoundedBoxGeometry 면 순서(+X, -X, +Y, -Y, +Z, -Z). 마주 보는 눈의 합은 7.
export const FACES = [3, 4, 1, 6, 2, 5]
const up = new Vector3(0, 1, 0)
const normals = [
  new Vector3(1, 0, 0), new Vector3(-1, 0, 0),
  up, new Vector3(0, -1, 0),
  new Vector3(0, 0, 1), new Vector3(0, 0, -1),
]

export function rest(face: number, { x, y, yaw }: Spot) {
  return {
    position: new Vector3((x / 100 - 0.5) * WIDTH, SIDE / 2, (y / 100 - 0.5) * depth),
    rotation: new Quaternion().setFromAxisAngle(up, yaw)
      .multiply(new Quaternion().setFromUnitVectors(normals[FACES.indexOf(face)], up)),
  }
}

// 회전한 둥근 정육면체의 가장 낮은 점이 바닥 아래로 내려가지 않게 중심 높이를 구한다.
const localUp = new Vector3()
const inverse = new Quaternion()
export function floorHeight(q: Quaternion) {
  const { x, y, z } = localUp.copy(up).applyQuaternion(inverse.copy(q).invert())
  return BEVEL + (SIDE / 2 - BEVEL) * (Math.abs(x) + Math.abs(y) + Math.abs(z))
}

type Pose = ReturnType<typeof rest>
const spin = new Quaternion()

/** 보관할 때는 눈을 뒤집지 않고 들어 올린 뒤 홈에 내려놓는다. */
export function place(start: Pose, end: Pose) {
  const duration = 235
  const height = start.position.z < -2 && end.position.z < -2 ? 0.35 : 1.1
  return {
    duration,
    at(ms: number, pose: Pose) {
      const t = Math.min(1, ms / duration)
      const u = t * t * (3 - 2 * t)
      const lift = 4 * t * (1 - t) * height
      pose.position.lerpVectors(start.position, end.position, u)
      pose.position.y += lift
      pose.rotation.slerpQuaternions(start.rotation, end.rotation, u)
      return lift
    },
  }
}

/** 첫 비행 후 두 차례 탄성 반발. 프레임 수와 무관하게 같은 시각에 같은 자세를 만든다. */
export function toss(start: Pose, end: Pose, index: number, random = Math.random) {
  const flight = 335 + random() * 84
  const restitution = 0.51
  const second = flight * restitution
  const third = second * restitution
  const delay = random() * 48
  const duration = delay + flight + second + third
  const direction = index % 2 ? -1 : 1
  const dx = end.position.x - start.position.x
  const dz = end.position.z - start.position.z
  const axis = new Vector3(dz + direction * 0.65, random() - 0.5, -dx + random() - 0.5).normalize()
  const turns = random() < 0.7 ? 1 : 2
  const drift = (random() - 0.5) * 1.5
  const travel = direction * (0.42 + random() * 0.2)
  return {
    duration,
    at(ms: number, pose: Pose) {
      if (ms >= duration) {
        pose.position.copy(end.position)
        pose.rotation.copy(end.rotation)
        return 0
      }
      const t = Math.max(0, ms - delay)
      const u = t / (duration - delay)
      const progress = 1 - (1 - u) ** 2.6
      pose.rotation.slerpQuaternions(start.rotation, end.rotation, progress)
        .premultiply(spin.setFromAxisAngle(axis, progress * turns * Math.PI * 2))
      // 같은 중력에서 반발할 때마다 체공 시간과 정점 높이가 줄어든다.
      let phase = t
      let span = flight
      if (phase >= flight + second) { phase -= flight + second; span = third }
      else if (phase >= flight) { phase -= flight; span = second }
      const lift = 0.000018 * phase * (span - phase)
      const sweep = Math.sin(Math.PI * (1 - (1 - u) ** 1.65))
      pose.position.lerpVectors(start.position, end.position, progress)
      pose.position.x = Math.max(-2.9, Math.min(2.9, pose.position.x + drift * sweep))
      pose.position.y = floorHeight(pose.rotation) + lift
      pose.position.z = Math.max(-1.08, Math.min(2.84, pose.position.z + travel * sweep))
      return lift
    },
  }
}

// 도착 지점은 확정되어 있으므로, 굴리기 전에 60Hz 간격으로 옆 주사위와 겹치는 경로만
// 판 안에서 밀어낸다. 보정량은 앞뒤 시각에 나눠 한 프레임 만에 서로를 통과하지 않게 한다.
export function separateRolls(paths: (ReturnType<typeof toss> | null)[]) {
  const dt = 1000 / 60
  const count = Math.ceil(Math.max(...paths.map((p) => p?.duration ?? 0)) / dt)
  const pose = { position: new Vector3(), rotation: new Quaternion() }
  const tracks = paths.map((path) => path && Array.from({ length: count + 1 }, (_, frame) => {
    path.at(frame * dt, pose)
    return pose.position.clone()
  }))
  for (let pass = 0; pass < 10; pass++) {
    for (let f = 1; f < count; f++) {
      for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i]
        if (!track) continue
        const a = track[f]
        for (let j = i + 1; j < tracks.length; j++) {
          const b = tracks[j]?.[f]
          if (!b) continue
          const dx = a.x - b.x
          const dz = a.z - b.z
          const d = Math.hypot(dx, dz)
          if (d >= 1.44) continue
          const push = (1.44 - d) / 2
          const x = d ? push * dx / d : push
          const z = d ? push * dz / d : 0
          a.x += x
          a.z += z
          b.x -= x
          b.z -= z
        }
        const blend = pass < 7 ? 0.4 : 0
        a.x = Math.max(-2.9, Math.min(2.9, a.x + blend * (track[f - 1].x + track[f + 1].x - 2 * a.x)))
        a.z = Math.max(-1.08, Math.min(2.84, a.z + blend * (track[f - 1].z + track[f + 1].z - 2 * a.z)))
      }
    }
  }
  return (ms: number, index: number, p: Vector3) => {
    const track = tracks[index]
    const f = Math.floor(ms / dt)
    if (!track || f >= count) return
    const y = p.y
    p.lerpVectors(track[f], track[f + 1], ms / dt - f)
    p.y = y
  }
}
