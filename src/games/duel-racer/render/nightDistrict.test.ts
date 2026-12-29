import { InstancedMesh, Matrix4, Vector3, type BufferGeometry, type MeshBasicMaterial } from 'three'
import { expect, test, vi } from 'vitest'
import { getCourse } from '../course/index.ts'
import { tangentAt } from '../course/road.ts'
import { bridgeSites, createNightDistrict } from './nightDistrict.ts'

const highway = getCourse('neon-1')

test('bridge cable anchors stay outside both shoulders and away from ramps and shortcuts', () => {
  const sites = bridgeSites(highway)
  expect(sites.length).toBeGreaterThanOrEqual(2)
  for (const i of sites) {
    const t = tangentAt(highway, i)
    const p = highway.centerline[i]
    expect(highway.skips?.some(([a, b]) => i >= a - 21 && i <= b + 21)).toBeFalsy()
    for (const b of highway.boxes.filter(b => b.kind === 'ramp')) {
      expect(Math.hypot(b.center.x - p.x, b.center.z - p.z)).toBeGreaterThan(90)
    }
    for (const side of [-1, 1]) {
      for (let j = -18; j <= 18; j++) {
        const q = highway.centerline[i + j]
        const x = p.x + (highway.width[i] / 2 + 1.65) * side * t.z
        const z = p.z - (highway.width[i] / 2 + 1.65) * side * t.x
        expect(Math.abs((q.x - x) * t.z - (q.z - z) * t.x)).toBeGreaterThan(highway.width[i + j] / 2 + 1)
      }
    }
  }
})

test.each(['neon-1', 'neon-street'])('%s batches structures, lights and signs, then releases all resources', id => {
  const noop = () => {}
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
  canvas.mockReturnValue({
    createLinearGradient: () => ({ addColorStop: noop }),
    save: noop, restore: noop, fillRect: noop, translate: noop, scale: noop, strokeRect: noop, fillText: noop,
  } as unknown as CanvasRenderingContext2D)
  try {
    const district = createNightDistrict(getCourse(id))
    const meshes = district.root.children as InstancedMesh<BufferGeometry, MeshBasicMaterial>[]
    const releases = []
    expect(meshes.length).toBe(id === 'neon-1' ? 2 : 3)
    for (const mesh of meshes) {
      expect(mesh.count).toBeGreaterThan(0)
      expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true)
      for (const resource of [mesh, mesh.geometry, mesh.material, mesh.material.map]) {
        if (resource) releases.push(vi.spyOn(resource, 'dispose'))
      }
    }
    if (id === 'neon-street') {
      const panels = meshes.find(m => m.geometry.hasAttribute('tile'))!
      const m = new Matrix4()
      const n = new Vector3()
      let seen = 0
      for (let i = 0; i < panels.count; i++) {
        panels.getMatrixAt(i, m)
        n.setFromMatrixPosition(m)
        if (n.z < 0 || n.z > 200 || n.y < 4 || Math.abs(n.x) > 20) continue
        // 첫 직선에서 돌출 간판이 접근하는 차 쪽으로 보이고 차 위로 지나간다.
        expect(n.y - m.elements[5] * 0.5).toBeGreaterThan(4.5)
        expect(n.setFromMatrixColumn(m, 2).z).toBeLessThan(-0.99)
        seen++
      }
      expect(seen).toBeGreaterThan(5)
    }
    district.dispose()
    expect(district.root.children).toHaveLength(0)
    for (const release of releases) expect(release).toHaveBeenCalledOnce()
  } finally {
    canvas.mockRestore()
  }
})
