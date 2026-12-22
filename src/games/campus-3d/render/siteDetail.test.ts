import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Group, Mesh, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { expect, it, vi } from 'vitest'
import * as campusGLB from './campusGLB.ts'
import { heightAt, parseTerrain, type Scene } from './data.ts'
import { World } from './collide.ts'
import { addSiteBoxes, alignSite, loadSite, refinedBuildings } from './siteDetail.ts'

const root = 'public/campus3d/'
function survey() {
  const scene = JSON.parse(readFileSync(root + 'scene.json', 'utf8')) as Scene
  const terrain = parseTerrain(new Uint8Array(gunzipSync(readFileSync(root + 'terrain.bin.gz'))).buffer,scene.step)
  return {scene,terrain}
}

it('캠퍼스 모델을 외부 이미지 없이 읽고 실제 격자 위에 배치한다', async () => {
  const bytes = gunzipSync(readFileSync(root + 'site.glb.gz'))
  const manifest = JSON.parse(bytes.toString('utf8',20,20 + bytes.readUInt32LE(12)))
  expect(manifest.images.length).toBeGreaterThanOrEqual(12)
  expect(bytes.readUInt32LE(8)).toBe(bytes.length)
  for (const img of manifest.images) {
    expect(img.uri).toBeUndefined()
    expect(manifest.bufferViews[img.bufferView].byteLength).toBeGreaterThan(100)
  }
  const parser = new GLTFLoader().register(() => ({name:'test-textures',loadTexture:async () => new Texture()}))
  const gltf = await parser.parseAsync(new Uint8Array(bytes).buffer,'')
  const fetch = vi.spyOn(campusGLB, 'loadCampusGLB').mockResolvedValue(gltf)
  try {
    const textures = new Set<Texture>()
    const {scene,terrain} = survey()
    const model = await loadSite(root,textures)
    expect(fetch).toHaveBeenCalledWith(root+'site.glb')
    expect(textures.size).toBe(manifest.images.length)
    expect(scene.buildings.filter(b => refinedBuildings.has(b.id)).map(b => b.id).sort()).toEqual(
      ['changjo','dorm2','field','gate','greenclub','pavilion','podium'])
    for (const name of ['LibraryStair','Arcade_canopy','Eco_pond','Science_institute','South_ball_stop']) {
      expect(model.children.some(o => o.name.startsWith(name))).toBe(true)
    }
    expect(model.children.some(o => o.name.includes('Historic'))).toBe(false)
    const field = model.children.filter(o => o.name.startsWith('Pitch') && o instanceof Mesh)
    model.updateMatrixWorld(true)
    const surface = field.filter(o => o instanceof Mesh && /^Site (track|turf2?)$/.test(o.material.name))
    const nets = model.children.filter(o => o instanceof Mesh && o.material.name === 'Site net') as Mesh[]
    expect(nets.length).toBeGreaterThan(0)
    for (const mesh of nets) {
      expect(mesh.material).toMatchObject({ transparent: true, depthWrite: false, alphaTest: 0 })
    }
    // Sample the track, both banks and the interior. Each point
    // must have a surface, and the track must never continue beneath the turf.
    for (let x=792.17; x<996; x+=3.71) {
      for (let z=182.23; z<496; z+=5.37) {
        const ray = new Raycaster(new Vector3(x*scene.voxM,5,z*scene.voxM),new Vector3(0,-1,0))
        const hits = ray.intersectObjects(surface)
        expect(hits.length).toBe(1)
      }
    }
    for (const [x,z] of [[824,321],[896,336],[968,454]]) {
      const ray = new Raycaster(new Vector3(x*scene.voxM,5,z*scene.voxM),new Vector3(0,-1,0))
      const top = ray.intersectObjects(field)[0].point.y
      expect(top).toBeCloseTo(heightAt(terrain,x,z)*scene.voxM,1)
    }
    const surveyHeights = terrain.heights.slice()
    // 옛 상세 모델도 campusSurface=3일 수 있어 추가한 구조가 모두 있는지 확인한다.
    for (const prefix of ['Study_landing','Main_north_return','Gate_forecourt']) {
      const partial = new Group()
      partial.children = model.children.filter(o => !o.name.startsWith(prefix))
      expect(alignSite(partial,terrain,scene)).toBeUndefined()
      expect(terrain.heights.every((h,i) => h === surveyHeights[i])).toBe(true)
      expect(scene.trees.some(([x,y])=>x===744 && y===536)).toBe(true)
    }
    const boxes = alignSite(model,terrain,scene)!
    const m = scene.voxM
    const world = new World(scene.size[0]*m,scene.size[1]*m,(x,z) => heightAt(terrain,x/m,z/m)*m)
    addSiteBoxes(world,boxes,m)
    world.finish()
    // 정문 양쪽 기둥은 막히고, 중앙 통로에서 교육원 앞까지 걸을 수 있다.
    for (const x of [702, 762]) expect(world.spawn(x*m,1102*m,0)).toBeFalsy()
    const gate = world.spawn(731*m,1116*m,0)!
    for (let i=0; i<200; i++) world.step(gate,0,-.2*m,false,1/60)
    expect(gate.z/m).toBeCloseTo(1076,2)
    // 우정1관 쪽 네 레인과 양쪽 출발선을 가로질러 걸을 때 표시와 발이 같은 높이인지 확인한다.
    const lanes = model.children.filter(o => o.name.startsWith('Sprint_lanes'))
    for (const x of [797.6,802.1,806.6,811.1]) {
      const body = world.spawn(x*m,207*m,0)!
      for (let i=0; i<1200; i++) world.step(body,0,.2*m,false,1/60)
      expect(body.z/m).toBeCloseTo(447,2)
      for (const z of [210,214,440]) {
        const hits = new Raycaster(new Vector3(x*m,5,z*m),new Vector3(0,-1,0)).intersectObjects(lanes)
        expect(hits.length).toBeGreaterThan(0)
        expect(hits[0].point.y-body.feet).toBeGreaterThanOrEqual(0)
        expect(hits[0].point.y-body.feet).toBeLessThan(.025)
      }
    }
    // 교육원 계단을 오르내리는 동안 지형 아래로 빠지지 않는다.
    const visitor = world.spawn(712*m,1076*m,0)!
    for (const direction of [-1,1]) {
      for (let i=0; i<130; i++) world.step(visitor,0,direction*.2*m,false,1/60)
      expect(visitor.z/m).toBeCloseTo(direction < 0 ? 1050 : 1076,2)
      expect(visitor.feet/m).toBeCloseTo(direction < 0 ? -63 : -71,2)
    }
    const marker = model.children.find(o => o.userData.campusSurface === 3)!
    for (const bad of [[], [1], [10,10,1,2,1,2], [1,2,3,4,5,NaN], [1,2000,1,2,1,2]]) {
      marker.userData.walkingBoxes = bad
      expect(alignSite(model,terrain,scene)).toBeUndefined()
    }
    expect(scene.trees.some(([x,y])=>x===744 && y===536)).toBe(false)
    expect(terrain.heights.every((h,i) => {
      const x=(i%terrain.w)*terrain.step, y=Math.floor(i/terrain.w)*terrain.step
      if (x>=594 && x<=638 && y>=506 && y<=536) return h === (y<=522 ? -5 : -28.25)
      // 산책로 중앙은 설계 경사를 유지하고, 양끝은 원 지형과 이어진다.
      if (x>544 && x<586 && y>702 && y<758) {
        const grade = Math.min(-24.6, -28.25+Math.max(0,744-y)*.115)
        if (x>=552 && x<=572 && y>=714 && y<=748) return Math.abs(h-grade)<1e-5
        const original = surveyHeights[i]
        return h >= Math.min(original,grade)-1e-5 && h <= Math.max(original,grade)+1e-5
      }
      return h === surveyHeights[i]
    })).toBe(true)
    expect(heightAt(terrain,896,336)).toBe(0)
  } finally {vi.restoreAllMocks()}
})

it('이전 형식의 지형이 들어오면 기존 지면과 보행 데이터를 유지한다', () => {
  const {scene,terrain} = survey()
  const model = new Group()
  const marker = new Group()
  marker.userData.campusSurface = 2
  model.add(marker)
  const original = terrain.heights.slice()
  expect(alignSite(model,terrain,scene)).toBeUndefined()
  expect(terrain.heights.every((h,i) => h === original[i])).toBe(true)
  expect(scene.trees.some(([x,y])=>x===744 && y===536)).toBe(true)
})
