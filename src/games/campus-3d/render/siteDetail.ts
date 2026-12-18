import { Mesh, MeshStandardMaterial, type Group, type Texture } from 'three'
import { loadCampusGLB } from './campusGLB.ts'
import type { Scene, Terrain } from './data.ts'

export const refinedBuildings = new Set(['field', 'podium', 'pavilion', 'changjo', 'greenclub'])

/** Only replace geometry baked for the current stairs and walls. Keep the walking grid authoritative. */
export function alignSite(model: Group, terrain: Terrain, scene: Scene) {
  if (!terrain.refined || !model.children.some(o => o.userData.campusSurface === 2)) return false
  scene.trees = scene.trees.filter(([x,y]) => !(x === 744 && y === 536 || x > 790 && x < 834 && y > 855 && y < 888))
  return true
}

export async function loadSite(base: string, textures: Set<Texture>) {
  const {scene} = await loadCampusGLB(base + 'site.glb')
  scene.name = 'site'
  scene.traverse(child => {
    if (!(child instanceof Mesh)) return
    child.receiveShadow = child.castShadow = true
    const mat = child.material
    if (!(mat instanceof MeshStandardMaterial)) return
    if (mat.map) {
      mat.map.anisotropy = 4
      textures.add(mat.map)
    }
    if (mat.name === 'Site net') {
      // Distant meshes need fractional coverage from texture mipmaps.
      mat.transparent = true
      mat.alphaTest = 0
      mat.depthWrite = false
      child.castShadow = false
    } else if (mat.transparent || mat.alphaTest > 0) {
      mat.alphaTest = .44
      mat.transparent = false
      child.castShadow = false
    }
    if (/^Site (brick|sandbrick|rose)$/.test(mat.name)) {
      mat.bumpMap = mat.map
      mat.bumpScale = -.004
    }
  })
  return scene
}
