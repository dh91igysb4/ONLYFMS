import * as THREE from 'three'
import { loadCampusGLB } from './campusGLB.ts'

/** Match the tiling of the campus walls on the separate pier and parapet meshes. */
export function brickUVs(g: THREE.BufferGeometry, drum?: { x: number; z: number; radius: number }) {
  const { position, normal } = g.attributes
  if (!g.hasAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(position.count * 2), 2))
  const uv = g.attributes.uv
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i)
    // Curved brickwork already has a continuous circumferential UV in detailGeometries.
    if (drum && Math.abs(normal.getY(i)) < .01 &&
      Math.abs(Math.hypot(position.getX(i) - drum.x, z - drum.z) - drum.radius) < .001) continue
    uv.setXY(i, Math.abs(normal.getX(i)) > .7 ? z : position.getX(i),
      Math.abs(normal.getY(i)) > .7 ? z : position.getY(i))
  }
}

/** The static facade predates the lobby. Leave the ground-floor bays to lobbyDetails
 * and its sliding panels. Each box in main-hall.py / main_rear.py owns 12 triangles.
 * Shorten whole boxes so the undersides of the surviving lintels stay closed. */
function clearLobby(mesh: THREE.Mesh, m: number) {
  const front = mesh.name === 'Aluminium' || mesh.name === 'Glazing'
  if (!front && !['Rear_brick', 'Rear_frames', 'Rear_glass'].includes(mesh.name)) return
  const { index, attributes: { position } } = mesh.geometry
  if (!index) return
  const kept: number[] = []
  const box = new THREE.Box3(), point = new THREE.Vector3()
  const ceiling = (front ? 12 : 14) * m
  for (let i = 0; i < index.count; i += 36) {
    const ids = index.array.subarray(i, i + 36)
    box.makeEmpty()
    for (const j of ids) box.expandByPoint(point.fromBufferAttribute(position, j))
    const { min, max } = box
    const inBay = front
      ? min.z >= 104*m && max.z <= 105*m && min.x >= 112*m && max.x <= 151*m
      : min.z >= 21*m && max.z <= 33*m && max.x > 113*m && min.x < 145*m
    if (inBay && min.y < ceiling) {
      if (max.y > ceiling) {
        for (const j of ids) position.setY(j, Math.max(ceiling, position.getY(j)))
      } else if (!front && min.x < 113*m) {
        // The westernmost pane and rails extend beyond the opening.
        for (const j of ids) position.setX(j, Math.min(113*m, position.getX(j)))
      } else continue
    }
    kept.push(...ids)
  }
  mesh.geometry.setIndex(kept)
}

/** Blender exports local metres with +Z south. Keep the original hull for collision and fallback. */
export async function mainHallDetail(base: string, origin: THREE.Vector3, lobbyVoxelSize?: number) {
  const textures = new THREE.TextureLoader()
  const [facade, brick, cedar] = await Promise.all([
    loadCampusGLB(base + 'main-facade.glb'),
    textures.loadAsync(base + 'main-brick.jpg'),
    textures.loadAsync(base + 'main-cedar.jpg'),
  ])
  for (const t of [brick, cedar]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
  }
  cedar.flipY = false // glTF UVs have their origin at the top.
  facade.scene.name = 'main-facade'
  facade.scene.position.copy(origin)
  facade.scene.traverse(o => {
    if (o instanceof THREE.Mesh) {
      if (lobbyVoxelSize) clearLobby(o, lobbyVoxelSize)
      o.castShadow = o.receiveShadow = true
      o.material.side = o.name === 'Boxwood' ? THREE.DoubleSide : THREE.FrontSide
      if (o.name === 'Rear_brick') {
        brickUVs(o.geometry)
        o.material.map = brick
      }
      if (o.name === 'Cedar') o.material.map = cedar
    }
  })
  brick.repeat.set(1 / (12 * .215), 1 / (40 * .067))
  const masonry = new THREE.MeshStandardMaterial({
    vertexColors: true, map: brick, roughness: .9, bumpMap: brick, bumpScale: -.004,
  })
  // Linear multipliers used when baking vertex colours in main-hall.py.
  masonry.color.setRGB(4.20, 4.56, 3.80)
  return { facade: facade.scene, masonry, cedar }
}
