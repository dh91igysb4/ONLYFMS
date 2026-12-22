import { Mesh, MeshStandardMaterial, type Group, type Texture } from 'three'
import { loadCampusGLB } from './campusGLB.ts'
import type { World } from './collide.ts'
import type { Scene, Terrain } from './data.ts'

export const refinedBuildings = new Set(['field', 'podium', 'pavilion', 'changjo', 'greenclub', 'gate', 'dorm2'])

// 학습관 통로, 본관 양쪽 진입로와 캐노피, 정문 기둥 안에 들어가는 옛 수목.
const displaced = new Set(['744,536', '691,452', '578,722', '556,730', '616,725', '824,736',
  '909,738', '944,717', '878.5,727', '841.6,1100.8', '725,529', '766,533'])

// 산책로 바깥쪽에서 튀어 오르던 지형을 완만하게 잇는다. GLB와 보행 판정에 공통 적용.
function gradeGarden(t: Terrain) {
  for (let y=702; y<=758; y+=t.step) {
    for (let x=544; x<=586; x+=t.step) {
      const i=y/t.step*t.w+x/t.step
      const mix=Math.max(0,Math.min(1,(x-544)/8,(586-x)/14,(y-702)/12,(758-y)/10))
      t.heights[i] += mix * (Math.min(-24.6, -28.25+Math.max(0,744-y)*.115) - t.heights[i])
    }
  }
}

// 사진 021의 학습관 남쪽 보행로와 본관 뒤 차도. GLB를 굽는 격자도 이 높이를 쓴다.
export function fitStudyLanding(t: Terrain) {
  if (!t.refined) return
  gradeGarden(t)
  for (let y = 506; y <= 536; y += t.step) {
    const row = y / t.step * t.w
    t.heights.fill(y <= 522 ? -5 : -28.25, row + 594 / t.step, row + 638 / t.step + 1)
  }
}

/** 상세 건물과 그 보행 판정을 함께 교체한다. 다른 버전이면 기본 모델을 그대로 둔다. */
export function alignSite(model: Group, terrain: Terrain, scene: Scene): number[] | undefined {
  if (!terrain.refined) return
  const marker = model.children.find(o => o.userData.campusSurface === 3)
  const boxes = marker?.userData.walkingBoxes
  if (!Array.isArray(boxes) || !boxes.length || boxes.length % 6 || !boxes.every(Number.isFinite)) return
  for (let i = 0; i < boxes.length; i += 6) {
    if (boxes[i] < 0 || boxes[i+1] > scene.size[0] || boxes[i+2] < 0 || boxes[i+3] > scene.size[1]) return
    if (boxes[i] >= boxes[i+1] || boxes[i+2] >= boxes[i+3] || boxes[i+4] >= boxes[i+5]) return
  }
  for (const group of ['Pitch', 'Study_Hall', 'Study_landing', 'Main_north_return', 'Woojung2', 'School_gate', 'Gate_forecourt', 'Changjo', 'Green_Club', 'Garden_hexagon', 'Rostrum']) {
    if (!model.children.some(o => o instanceof Mesh && o.name.startsWith(group))) return
  }
  fitStudyLanding(terrain)
  scene.trees = scene.trees.filter(([x,y,,kind]) =>
    !displaced.has(`${x},${y}`) && !(x > 790 && x < 834 && y > 855 && y < 888) &&
    !(kind === 'shrub' && x >= 724 && x <= 780 && y >= 532 && y <= 534))
  return boxes
}

// Blender 격자의 동·남·높이 순서를 게임의 X·Y(높이)·Z 순서로 바꾼다.
export function addSiteBoxes(world: World, boxes: number[], m: number) {
  for (let i = 0; i < boxes.length; i += 6) {
    world.addBox(boxes[i]*m, boxes[i+1]*m, boxes[i+4]*m, boxes[i+5]*m, boxes[i+2]*m, boxes[i+3]*m, 'site')
  }
}

export async function loadSite(base: string, textures: Set<Texture>) {
  const {scene} = await loadCampusGLB(base + 'site.glb')
  scene.name = 'site'
  scene.traverse(child => {
    if (!(child instanceof Mesh)) return
    child.receiveShadow = true
    child.castShadow = !/^(Sprint_lanes|One_way|Field_markings)/.test(child.name)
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
    if (/^Site (brick|rearbrick|sandbrick|rose)$/.test(mat.name)) {
      mat.bumpMap = mat.map
      mat.bumpScale = -.004
    }
  })
  return scene
}
