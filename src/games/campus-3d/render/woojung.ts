import { Mesh, MeshStandardMaterial, type Texture } from 'three'
import { loadCampusGLB } from './campusGLB.ts'
import type { Building } from './data.ts'

/** The GLB contains the visual shell, not collision or the surrounding terrain grid. */
export async function loadWoojung(base: string, b: Building, m: number, textures: Set<Texture>) {
  const { scene } = await loadCampusGLB(base + 'dorm1.glb')
  scene.position.set(b.x * m, b.z * m, b.y * m)
  scene.name = b.id
  scene.traverse(o => {
    if (!(o instanceof Mesh)) return
    o.receiveShadow = true
    o.castShadow = true
    const material = o.material
    if (!(material instanceof MeshStandardMaterial)) return
    if (material.map) {
      textures.add(material.map)
      material.map.anisotropy = 4
    }
    if (material.name === 'sign') {
      material.alphaTest = .42
      material.transparent = false
      o.castShadow = false
    }
    if (material.name === 'rose') {
      material.bumpMap = material.map
      material.bumpScale = -.004
    }
  })
  return scene
}
