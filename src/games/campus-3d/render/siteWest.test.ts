import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { type Group, PerspectiveCamera, Raycaster, Texture, Vector2, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { beforeAll, expect, it } from 'vitest'
import { addDetBoxes, addMeshFaces, HEIGHT, R, World } from './collide.ts'
import { heightAt, parseTerrain, placeTrees, siteDetails, type Scene } from './data.ts'
import { addSiteBoxes, alignSite } from './siteDetail.ts'

const read = (name: string) => readFileSync('public/campus3d/' + name)
const binary = (name: string) => Uint8Array.from(gunzipSync(read(name))).buffer
const scene: Scene = JSON.parse(read('scene.json').toString())
const terrain = parseTerrain(binary('terrain.bin.gz'), scene.step)
const m = scene.voxM
const world = new World(scene.size[0]*m, scene.size[1]*m, (x,z) => heightAt(terrain,x/m,z/m)*m)
let model: Group

beforeAll(async () => {
  const parser = new GLTFLoader().register(() => ({name:'test-textures', loadTexture:async () => new Texture()}))
  model = (await parser.parseAsync(binary('site.glb.gz'), '')).scene
  model.updateMatrixWorld(true)
  placeTrees(scene, terrain)
  const boxes = alignSite(model, terrain, scene)
  if (!boxes) throw new Error('캠퍼스 모델에서 보행 판정을 읽지 못했습니다')
  addSiteBoxes(world, boxes, m)
  // The study shell is fully replaced. Both buildings retain their door hardware.
  for (const b of scene.buildings) {
    if (b.id !== 'study' && b.id !== 'library') continue
    if (b.id === 'library') addMeshFaces(world, binary('b-library.bin.gz'), b, m)
    const details = JSON.parse(read('b-' + b.art + '.det.json').toString())
    addDetBoxes(world, siteDetails(b.art, details, terrain, true, true), b, m)
  }
  for (const [x,z,y,kind] of scene.trees) {
    const height = kind==='shrub' ? 1 : kind==='pine' ? 2.6 : 3.4
    world.addBox(x*m-.2,x*m+.2,y*m-.5,y*m+height,z*m-.2,z*m+.2)
  }
  world.finish()
})

it('학습관 창 앞에서 발코니 아래 통로를 양방향으로 걷는다', () => {
  const body = world.spawn(691*m,480*m,0)!
  expect(body).not.toBeNull()
  for (const dir of [-1,1]) {
    let clearance = Infinity
    for (let i=0; i<205; i++) {
      world.step(body, 0, dir*.2*m, false, 1/60)
      clearance = Math.min(clearance, world.ceilAt(body.x,body.z,body.feet) - body.feet - HEIGHT)
    }
    expect(body.z/m).toBeCloseTo(dir<0 ? 439 : 480, 2)
    expect(clearance).toBeGreaterThan(0)
    expect(clearance).toBeLessThan(.4)
  }
})

it('옛 기둥을 지나 학습관 1층 벽 앞에서 멈춘다', () => {
  const body = world.spawn(710*m,445*m,0)!
  for (let i=0; i<120; i++) world.step(body,-.05,0,false,1/60)
  expect(body.x/m).toBeGreaterThan(688.5)
  expect(body.x/m).toBeLessThan(689)
})

it('학술정보관 북쪽 계단참 아래를 지나되 천장에 닿으면 점프가 멈춘다', () => {
  const body = world.spawn(533*m,590*m,0)!
  for (let i=0; i<65; i++) world.step(body,0,.2*m,false,1/60)
  expect(body.z/m).toBeCloseTo(603,2)
  const ray = new Raycaster(new Vector3(body.x,body.feet+HEIGHT,body.z), new Vector3(0,1,0))
  const stair = model.children.filter(o => o.name.startsWith('LibraryStair'))
  const ceiling = ray.intersectObjects(stair)[0].point.y
  let top = body.feet + HEIGHT
  for (let i=0; i<60; i++) {
    world.step(body,0,0,i===0,1/60)
    top = Math.max(top,body.feet+HEIGHT)
  }
  expect(top).toBeCloseTo(ceiling,3)
  expect(body.grounded).toBe(true)
})

it('학술정보관 외부 계단은 실제 옆면에서 보행을 막는다', () => {
  const body = world.spawn(550*m,611*m,0)!
  const ray = new Raycaster(new Vector3(body.x,body.feet+1.1,body.z), new Vector3(-1,0,0))
  const stair = model.children.filter(o => o.name.startsWith('LibraryStair'))
  const edge = ray.intersectObjects(stair)[0].point.x
  for (let i=0; i<120; i++) world.step(body,-.05,0,false,1/60)
  expect(body.x-edge).toBeGreaterThanOrEqual(R-.01)
  expect(body.x-edge).toBeLessThan(R+.06)
})

it('학술정보관 계단 옆길을 따라 동쪽 현관 앞에 도착한다', () => {
  const visitor = world.spawn(542*m,590*m,0)!
  for (let i=0; i<388; i++) world.step(visitor,0,.2*m,false,1/60)
  expect(visitor.z/m).toBeCloseTo(667.6,2)
  for (let i=0; i<60; i++) world.step(visitor,-.05,0,false,1/60)
  expect(visitor.x/m).toBeGreaterThan(535)
  expect(visitor.x/m).toBeLessThan(537.3)
  expect(visitor.feet/m).toBeCloseTo(-28.25,2)
})

it('학습관 남쪽 보행로에서 식당까지 옛 옹벽을 통과하고 아래쪽 차도도 걷는다', () => {
  for (const prefix of ['Study_landing','Main_north_return']) {
    expect(model.children.some(o => o.name.startsWith(prefix))).toBe(true)
  }
  const upper = world.spawn(630*m,512*m,0)!
  const lower = world.spawn(620*m,540*m,0)!
  for (let i=0; i<160; i++) {
    world.step(upper,-.2*m,0,false,1/60)
    expect(upper.feet/m).toBeCloseTo(-5,2)
  }
  for (let i=0; i<70; i++) {
    world.step(lower,0,-.2*m,false,1/60)
    expect(lower.feet/m).toBeCloseTo(-28.25,2)
  }
  expect(upper.x/m).toBeCloseTo(598,2)
  expect(lower.z/m).toBeCloseTo(526,2)
})

it('상세 모델이 없을 때만 학습관 남서쪽 기존 옹벽을 남긴다', () => {
  const raw = JSON.parse(read('b-study.det.json').toString())
  const walls = (detailed: boolean) => siteDetails('study',raw,terrain,true,detailed)
    .filter(it => it.t==='box' && (it.p[1]===283.7 || it.p[0]===-6.9 && it.p[1]===268.5))
    .map(it => [it.p[0], it.p[1], it.p[3]])
  expect(walls(true)).toEqual([[58.8,283.7,52]])
  expect(walls(false)).toEqual([[38.8,283.7,92],[-11.2,283.7,8],[-6.9,268.5,.6]])
})

it('사진 021 위치에서 본관과 식당 사이로 학술정보관이 보인다', () => {
  const body = world.spawn(635*m,518.6*m,0)!
  expect(body.feet/m).toBeCloseTo(-5,2)
  const camera = new PerspectiveCamera(77.38767,4/3,.01,100)
  camera.position.set(body.x,body.feet+7.45*m,body.z)
  camera.lookAt(535*m,7.95*m,533.1*m)
  camera.updateMatrixWorld()
  function first(x:number, y:number) {
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(x,y),camera)
    return ray.intersectObject(model,true)[0]?.object.name
  }
  expect(first(-.83,.42)).toMatch(/^Main_north_return/)
  expect(first(-.39,-.06)).toMatch(/^Library/)
  expect(first(.12,-.04)).toMatch(/^Dining_Hall/)
  expect(first(.81,.5)).toMatch(/^Study_landing/)
  expect(first(.56,-.8)).toMatch(/^Study_landing/)
})
