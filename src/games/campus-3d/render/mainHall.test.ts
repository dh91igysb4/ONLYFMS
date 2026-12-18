import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Box3, BoxGeometry, CylinderGeometry, DoubleSide, Mesh, Raycaster, Texture, TextureLoader, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { expect, it, vi } from 'vitest'
import * as campusGLB from './campusGLB.ts'
import { lobbyDetails, portals } from './lobby.ts'
import { brickUVs, mainHallDetail } from './mainHall.ts'

it('본관 외장 GLB가 본관 기준 미터 단위로 배치되고 남쪽 벽과 유리탑에 맞는다', async () => {
  const bytes = gunzipSync(readFileSync('public/campus3d/main-facade.glb.gz'))
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  const { voxM } = JSON.parse(readFileSync('public/campus3d/scene.json', 'utf8'))
  const bounds = new Box3().setFromObject(gltf.scene)
  expect(bounds.min.x).toBeCloseTo(0, 1)
  expect(bounds.min.z).toBeCloseTo(0, 1)
  expect(bounds.max.x).toBeCloseTo(415 * voxM, 1)
  const extents = (name: string) => new Box3().setFromObject(gltf.scene.getObjectByName(name)!)
  expect(extents('Drum_panes').min.z).toBeCloseTo(18.83 * voxM, 2)
  expect(extents('Drum_panes').max.y).toBeCloseTo(64.94 * voxM, 2)
  expect(extents('Rear_glass').min.y).toBeCloseTo(.4 * voxM, 2)
  expect(extents('East_glass').max.x).toBeCloseTo(414.73 * voxM, 2)
  expect(gltf.scene.getObjectByName('Campus_terrain')).toBeUndefined()
  expect(bounds.max.z).toBeCloseTo(125 * voxM, 1)
  const glass = gltf.scene.getObjectByName('Glazing') as Mesh
  expect(new Box3().setFromObject(glass).min.z).toBeCloseTo(98 * voxM, 1)
  expect(new Box3().setFromObject(glass).max.y).toBeCloseTo(72 * voxM, 1)
  const rim = gltf.scene.getObjectByName('Oculus') as Mesh
  expect(new Box3().setFromObject(rim).max.y).toBeCloseTo(85.28 * voxM, 1)
  for (const name of ['Aluminium', 'Glazing', 'Stone', 'Cedar', 'Boxwood', 'Oculus']) {
    const mesh = gltf.scene.getObjectByName(name) as Mesh
    expect(mesh.geometry.hasAttribute('color')).toBe(true)
    if (name === 'Cedar') expect(mesh.geometry.hasAttribute('uv')).toBe(true)
  }
  vi.spyOn(campusGLB, 'loadCampusGLB').mockResolvedValue(gltf)
  vi.spyOn(TextureLoader.prototype, 'loadAsync').mockImplementation(async url => {
    expect(readFileSync(url).subarray(0, 2).toString('hex')).toBe('ffd8')
    return new Texture()
  })
  try {
    const origin = new Vector3(127, -6, 117)
    const { facade, cedar, masonry } = await mainHallDetail('public/campus3d/', origin)
    expect(facade.position.equals(origin)).toBe(true)
    expect((facade.getObjectByName('Cedar') as Mesh).material).toHaveProperty('map', cedar)
    expect((facade.getObjectByName('Boxwood') as Mesh).material).toHaveProperty('side', DoubleSide)
    const rear = facade.getObjectByName('Rear_brick') as Mesh
    expect(rear.material).toHaveProperty('map', masonry.map)
    expect(rear.geometry.hasAttribute('uv')).toBe(true)
    expect(masonry.map?.repeat.x).toBeCloseTo(1 / 2.58)
    expect(masonry.map?.repeat.y).toBeCloseTo(1 / 2.68)
    // A clear path through each animated door, including the brick return at the rear.
    const hits = (x: number, y: number, depth: number) => {
      const side = depth === 104 ? 1 : -1
      const start = new Vector3(x, y, depth + side * 5).multiplyScalar(voxM).add(origin)
      const ray = new Raycaster(start, new Vector3(0, 0, -side), 0, 15 * voxM)
      return ray.intersectObject(facade, true).map(hit => hit.object.name)
    }
    facade.updateMatrixWorld()
    for (const row of portals) expect(hits((row.left + row.right) / 2, 5, row.z).length).toBeGreaterThan(0)
    await mainHallDetail('public/campus3d/', origin, voxM)
    for (const { left, right, z } of portals) {
      for (const f of [.26, .5, .74]) {
        for (const y of [.2, 4, 9.9]) expect(hits(left + f * (right - left), y, z)).toEqual([])
      }
      expect(hits((left + right) / 2, 20, z).length).toBeGreaterThan(0)
    }
    expect(lobbyDetails(true).some(({ p }) => p[1] > 104)).toBe(false)
    expect(lobbyDetails().some(({ p }) => p[1] > 104)).toBe(true)
  } finally {
    vi.restoreAllMocks()
  }
})

it('기둥의 각 면에서 벽돌 텍스처를 실제 미터 단위로 이어 붙인다', () => {
  const g = new BoxGeometry(2, 5, 3).translate(4, 6, 8)
  brickUVs(g)
  const { uv, position, normal } = g.attributes
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = new Vector3().fromBufferAttribute(position, i).toArray()
    expect(uv.getX(i)).toEqual(normal.getX(i) ? z : x)
    expect(uv.getY(i)).toEqual(normal.getY(i) ? z : y)
  }
})

it('후면 원통은 둘레를 따라 이어진 UV 좌표를 유지한다', () => {
  const g = new CylinderGeometry(3.5, 3.5, 14, 72, 1, true).translate(100, 0, 126)
  const before = g.attributes.uv.array.slice()
  brickUVs(g, { x: 100, z: 126, radius: 3.5 })
  expect(g.attributes.uv.array).toEqual(before)
})
