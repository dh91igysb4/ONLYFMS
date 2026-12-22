import { Quaternion, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { FACES, floorHeight, place, rest, separateRolls, SIDE, toss } from './diceMotion.ts'
import { trayLayout } from './trayLayout.ts'

const pose = () => ({ position: new Vector3(), rotation: new Quaternion() })

test('six rendered faces land exactly on the scored side and stay upright while picked up', () => {
  const normals = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  for (let face = 1; face <= 6; face++) {
    const normal = new Vector3(...normals[FACES.indexOf(face)])
    const start = rest(7 - face, { x: 30, y: 46, yaw: 0.3 })
    const end = rest(face, { x: 52, y: 78, yaw: -0.65 })
    const slot = rest(face, { x: 10, y: 10, yaw: 0 })
    const path = toss(start, end, 0, () => 0.85)
    const die = pose()
    for (let ms = 0; ms < path.duration; ms += 16) {
      path.at(ms, die)
      expect(die.position.y + 1e-8).toBeGreaterThanOrEqual(floorHeight(die.rotation))
    }
    path.at(path.duration + 300, die)
    expect(die.position).toEqual(end.position)
    expect(die.position.y).toEqual(SIDE / 2)
    expect(normal.clone().applyQuaternion(die.rotation).y).toBeCloseTo(1)
    const pickup = place(end, slot)
    for (const t of [0, 0.5, 1]) {
      pickup.at(t * pickup.duration, die)
      expect(normal.clone().applyQuaternion(die.rotation).y).toBeCloseTo(1)
    }
    expect(die.position).toEqual(slot.position)
  }
})

test('rack fills from the left in selection order and unpinned dice return to non-overlapping spots', () => {
  for (let turn = 0; turn < 26; turn++) {
    const free = trayLayout(turn, 1, '65432', [])
    const held = trayLayout(turn, 1, '65432', [4, 1])
    const again = trayLayout(turn, 2, '25412', [4, 1])
    expect(held[4]).toEqual({ x: 10, y: 10, yaw: 0 })
    expect(held[1]).toEqual({ x: 30, y: 10, yaw: 0 })
    expect(again[4]).toEqual(held[4])
    expect(again[1]).toEqual(held[1])
    expect(held[0]).toEqual(free[0])
    expect(trayLayout(turn, 1, '65432', [4])[1]).toEqual(free[1])
    for (const [i, a] of free.entries()) {
      expect(a.y).toBeGreaterThanOrEqual(36)
      for (const b of free.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(22)
    }
  }
})

test('crossing throws separate in the tray, leaving a held die stationary', () => {
  const a = rest(2, { x: 20, y: 60, yaw: 0 })
  const b = rest(3, { x: 80, y: 60, yaw: 0 })
  const paths = [toss(a, b, 0, () => 0.5), toss(b, a, 1, () => 0.5)]
  const separate = separateRolls([...paths, null])
  const held = rest(4, { x: 10, y: 10, yaw: 0 }).position
  const original = held.clone()
  const positions = [pose(), pose()]
  for (let ms = 0; ms < paths[0].duration; ms += 10) {
    paths.forEach((path, i) => {
      path.at(ms, positions[i])
      separate(ms, i, positions[i].position)
    })
    separate(ms, 2, held)
    expect(positions[0].position.distanceTo(positions[1].position)).toBeGreaterThan(1.34)
  }
  expect(held).toEqual(original)
})
