import { Box3, type InstancedMesh, Matrix4, Vector3 } from 'three'
import { expect, test, vi } from 'vitest'
import { flat } from '../course/flat.ts'
import { createAirfield } from './airfield.ts'

test('every airfield object stays outside the full 400 m × 3 km practice area, including the finish runout', () => {
  const scene = createAirfield(flat)
  const start = flat.centerline[0].z, end = flat.centerline.at(-1)!.z
  const edge = flat.width[0] / 2
  expect([edge, start, end]).toEqual([200, 0, 3000])
  const box = new Box3(), transform = new Matrix4()
  let left = false, right = false, beyond = false, minimumGap = Infinity
  scene.root.updateMatrixWorld(true)
  for (const seconds of [0, 0.6, 1.35, 2.1]) {
    scene.update(seconds)
    for (const batch of scene.root.children as InstancedMesh[]) {
      batch.geometry.computeBoundingBox()
      for (let i = 0; i < batch.count; i++) {
        batch.getMatrixAt(i, transform)
        box.copy(batch.geometry.boundingBox!).applyMatrix4(transform.premultiply(batch.matrixWorld))
        const lateral = Math.max(-edge - box.max.x, box.min.x - edge)
        const longitudinal = Math.max(start - box.max.z, box.min.z - end)
        minimumGap = Math.min(minimumGap, Math.max(lateral, longitudinal))
        if (box.max.x < -edge) left = true
        else if (box.min.x > edge) right = true
        else if (box.min.z > end) beyond = true
      }
    }
  }
  expect(minimumGap).toBeGreaterThan(0)
  expect(left && right && beyond).toBe(true)
  scene.dispose()
})

test('only the rotor batch turns, keeping the three blades equally spaced around each fixed hub', () => {
  const scene = createAirfield(flat)
  const batches = scene.root.children as InstancedMesh[]
  const original = batches.map(batch => batch.instanceMatrix.clone())
  const versions = batches.map(batch => batch.instanceMatrix.version)
  scene.update(1)
  const moving = batches.filter((batch, i) => batch.instanceMatrix.version !== versions[i])
  expect(moving).toHaveLength(1)
  const rotor = moving[0]
  const initial = original[batches.indexOf(rotor)].array
  expect(rotor.count).toBeGreaterThan(0)
  expect(rotor.count % 3).toBe(0)
  const matrix = new Matrix4()
  const hub = new Vector3()
  for (let i = 0; i < rotor.count; i += 3) {
    const oldHub = new Vector3()
    const axes: Vector3[] = []
    hub.set(0, 0, 0)
    for (let j = i; j < i + 3; j++) {
      matrix.fromArray(initial, j * 16)
      oldHub.add(new Vector3().setFromMatrixPosition(matrix))
      const before = new Vector3().setFromMatrixColumn(matrix, 1).normalize()
      rotor.getMatrixAt(j, matrix)
      hub.add(new Vector3().setFromMatrixPosition(matrix))
      const axis = new Vector3().setFromMatrixColumn(matrix, 1).normalize()
      expect(axis.dot(before)).toBeCloseTo(Math.cos(.83), 5)
      axes.push(axis)
    }
    expect(hub.distanceTo(oldHub) / 3).toBeLessThan(.001)
    for (let j = 0; j < 3; j++) expect(axes[j].dot(axes[(j + 1) % 3])).toBeCloseTo(-.5, 5)
  }
  scene.update(0)
  batches.forEach((batch, i) => expect(batch.instanceMatrix.array).toEqual(original[i].array))
  scene.dispose()
})

test('airfield cleanup releases each instance buffer, shared geometry and material once', () => {
  const scene = createAirfield(flat)
  const batches = scene.root.children as InstancedMesh[]
  const resources = new Set<{ dispose(): void }>(batches.flatMap(batch => [batch, batch.geometry, ...[batch.material].flat()]))
  const listeners = Array.from(resources, resource => vi.spyOn(resource, 'dispose'))
  scene.dispose()
  expect(scene.root.children).toHaveLength(0)
  for (const listener of listeners) expect(listener).toHaveBeenCalledOnce()
})
