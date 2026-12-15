import { expect, it } from 'vitest'
import { Raycaster, Vector3 } from 'three'
import { rearMesh } from './rearMesh.ts'
import { rearHeight, flights } from './rearSteps.ts'

it('계단 양쪽 돌판과 중앙의 실제 표면이 걷기 높이와 일치한다', () => {
  const mesh = rearMesh(1)
  const ray = new Raycaster()
  for (const x of [693, 705, 717]) {
    for (let z = 490.07; z < 546; z += .2) {
      ray.set(new Vector3(x, 0, z), new Vector3(0, -1, 0))
      expect(ray.intersectObject(mesh)[0].point.y).toBeCloseTo(rearHeight(x, z), 4)
    }
  }
})

it('본관 뒤 길부터 아래 마당까지 세 곳의 평평한 참을 거친다', () => {
  for (const z of [542, 544, 546]) expect(rearHeight(705, z)).toBe(-28.25)
  expect(rearHeight(705, 490)).toBe(-3)
  expect(flights).toHaveLength(4)
  for (const z of [498, 508, 526]) {
    expect(rearHeight(705, z - 2)).toBe(rearHeight(705, z + 2))
  }
})
