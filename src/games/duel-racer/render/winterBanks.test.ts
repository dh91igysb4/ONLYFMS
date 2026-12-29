import { expect, test } from 'vitest'
import { buildRoad } from '../course/road.ts'
import { touge } from '../course/touge.ts'
import { winterBanks } from './winterBanks.ts'

test('the snowbanks meet both collision walls throughout the turns, with crests facing up', () => {
  const banks = winterBanks(touge)
  const pos = banks.getAttribute('position'), normal = banks.getAttribute('normal')
  const edges = buildRoad(touge).positions
  const count = touge.centerline.length
  expect(pos.count).toBe(count * 16)
  expect(banks.index?.count).toBe((count - 1) * 84)
  let error = 0, up = 1
  for (let i = 0; i < count; i++) {
    for (const side of [0, 1]) {
      const inner = (side * count + i) * 8 + 2
      const edge = (i * 2 + 1 - side) * 3
      error = Math.max(error, Math.hypot(pos.getX(inner) - edges[edge], pos.getZ(inner) - edges[edge + 2]))
      up = Math.min(up, normal.getY(inner + 2))
    }
  }
  expect(error).toBeLessThan(0.001)
  expect(up).toBeGreaterThan(0.5)
  banks.dispose()
})
