import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Group, Mesh, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { expect, it, vi } from 'vitest'
import * as campusGLB from './campusGLB.ts'
import { heightAt, parseTerrain, type Scene } from './data.ts'
import { alignSite, loadSite, refinedBuildings } from './siteDetail.ts'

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
    expect(scene.buildings.filter(b => refinedBuildings.has(b.id))).toHaveLength(5)
    expect(model.children.some(o => o.name.includes('Historic'))).toBe(false)
    const field = model.children.filter(o => o.name.startsWith('Pitch') && o instanceof Mesh)
    model.updateMatrixWorld(true)
    const surface = field.filter(o => o instanceof Mesh && /^Site (sand|turf2?)$/.test(o.material.name))
    const nets = model.children.filter(o => o instanceof Mesh && o.material.name === 'Site net') as Mesh[]
    expect(nets.length).toBeGreaterThan(0)
    for (const mesh of nets) {
      expect(mesh.material).toMatchObject({ transparent: true, depthWrite: false, alphaTest: 0 })
    }
    // Sample both banks, the rounded corners, and the interior. Each point
    // must have a surface, and sand must never continue beneath the turf.
    for (let x=804.17; x<996; x+=3.71) {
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
    expect(alignSite(model,terrain,scene)).toBe(true)
    expect(scene.trees.some(([x,y])=>x===744 && y===536)).toBe(false)
    expect(terrain.heights.every((h,i) => h === surveyHeights[i])).toBe(true)
    expect(heightAt(terrain,896,336)).toBe(0)
  } finally {vi.restoreAllMocks()}
})

it('이전 형식의 지형이 들어오면 기존 지면과 보행 데이터를 유지한다', () => {
  const {scene,terrain} = survey()
  const model = new Group()
  const marker = new Group()
  marker.userData.elevationPatch = [0,999,-1,99]
  model.add(marker)
  const first = terrain.heights[0]
  expect(alignSite(model,terrain,scene)).toBe(false)
  expect(terrain.heights[0]).toBe(first)
  expect(scene.trees.some(([x,y])=>x===744 && y===536)).toBe(true)
})
