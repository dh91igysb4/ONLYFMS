import { openLobby } from './lobby.ts'
import { buildLobby } from './lobbyMesh.ts'
import { sitePaving } from './sitePaving.ts'
import { detailedHeight, wallAt } from './siteGrades.ts'
import { siteMesh } from './siteMesh.ts'
import { rearMesh } from './rearMesh.ts'
// 캠퍼스 3D 장면 만들기(자료 받기·렌더러·하늘·땅·건물·나무·걷기 몸 판정). 캠퍼스 보기(viewer.ts)와
// 캠퍼스를 배경으로 쓰는 게임(골키퍼)이 함께 쓴다. 자료는 public/campus3d(생성 파일)를 읽기만 한다.
import * as THREE from 'three'
import { placeTrees, siteDetails, gunzipIfNeeded, heightAt, lowerDiningShell, parseMesh, parseTerrain } from './data.ts'
import type { DetItem, MeshArrays, Scene, Terrain } from './data.ts'
import { buildingMaterials, detailGeometries, imageMeshes } from './materials.ts'
import { leafCards, trees } from './foliage.ts'
import { SUN_DIR, groundMaterial, setupSky } from './look.ts'
import { brickUVs, mainHallDetail } from './mainHall.ts'
import { addSiteBoxes, alignSite, loadSite, refinedBuildings } from './siteDetail.ts'
import { loadWoojung } from './woojung.ts'
import { World, addDetBoxes, addMeshFaces } from './collide.ts'

export type Campus = {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  sceneData: Scene
  terrain: Terrain
  /** 1복셀 길이(m) */
  m: number
  W: number
  H: number
  world: World
  updateDoors: ReturnType<typeof buildLobby>
  coarse: boolean
  /** 장면의 그림·재질·렌더러를 모두 풀고 캔버스를 뗀다 */
  dispose(): void
}

async function fetchBin(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url} ${r.status}`)
  return gunzipIfNeeded(await r.arrayBuffer())
}

function meshGeometry(a: MeshArrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(a.positions, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(a.normals, 3))
  g.setAttribute('color', new THREE.BufferAttribute(a.colors, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(a.uvs, 2))
  g.setIndex(new THREE.BufferAttribute(a.index, 1))
  for (const gr of a.groups) g.addGroup(gr.start, gr.count, gr.mat)
  g.computeBoundingSphere()
  return g
}

export function terrainGeometry(t: Terrain, size: [number, number], m: number, hasSite = false): THREE.BufferGeometry {
  const { w, h, step } = t
  const pos = new Float32Array(w * h * 3)
  const uv = new Float32Array(w * h * 2)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i
      pos[k * 3] = i * step * m
      pos[k * 3 + 1] = t.heights[k] * m
      pos[k * 3 + 2] = j * step * m
      uv[k * 2] = (i * step) / size[0]
      uv[k * 2 + 1] = 1 - (j * step) / size[1]
    }
  }
  const idx = new Uint32Array((w - 1) * (h - 1) * 6)
  let o = 0
  for (let j = 0; j < h - 1; j++) {
    // 상세 운동장 안쪽만 비운다. 경계의 한 칸과 보행용 높이 배열은 남긴다.
    const fieldRow = hasSite && j * step >= 182 && (j + 1) * step <= 496
    for (let i = 0; i < w - 1; i++) {
      if (fieldRow && i * step >= 794 && (i + 1) * step <= 996) continue
      if (t.refined) {
        const x = (i + .5) * step, z = (j + .5) * step
        if (detailedHeight(x,z) !== undefined || wallAt(x,z)) continue
      }
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1
      idx[o++] = a; idx[o++] = c; idx[o++] = b
      idx[o++] = b; idx[o++] = c; idx[o++] = d
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(new THREE.BufferAttribute(idx.subarray(0, o), 1))
  g.computeVertexNormals()
  return g
}

/** 캠퍼스 바깥 넓은 풀밭 색(땅 그림의 풀빛 한 칸) */
function edgeGrass(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([0x5f, 0x80, 0x45, 255]), 1, 1)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

export async function buildCampus(
  host: HTMLElement,
  opts: { base: string; detailed?: boolean; onProgress?: (done: number, total: number) => void },
): Promise<Campus> {
  const base = opts.base.endsWith('/') ? opts.base : `${opts.base}/`
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  const sceneData = (await (await fetch(`${base}scene.json`)).json()) as Scene
  const m = sceneData.voxM
  const arts = [...new Set(sceneData.buildings.map((b) => b.art))]
  // 골키퍼는 자체 경기장과 골대를 배치하므로 둘러보기에서만 교체한다.
  const dorm = sceneData.buildings.find(b => b.id === 'dorm1')
  const main = sceneData.buildings.find(b => b.art === 'main')
  const extraTextures = new Set<THREE.Texture>()
  const total = arts.length + 2 + (opts.detailed ? 1 + Number(!!dorm) + Number(!!main) : 0)
  let done = 0
  const tick = () => opts.onProgress?.(++done, total)
  const detArts = [...new Set(sceneData.buildings.filter((b) => b.det).map((b) => b.art))]
  async function optional<T>(name: string, job: Promise<T>) {
    try { return await job }
    catch (error) {
      console.warn(name + ' 상세 모델을 불러오지 못해 기본 모델을 사용합니다.', error)
      return null
    } finally { tick() }
  }
  const terrainJob = fetchBin(`${base}terrain.bin.gz`).then(buf => parseTerrain(buf, sceneData.step)).finally(tick)
  const siteJob = opts.detailed && optional('지형', loadSite(base, extraTextures))
  const dormJob = opts.detailed && dorm && optional('우정1관', loadWoojung(base, dorm, m, extraTextures))
  const hallJob = opts.detailed && main && optional('본관', terrainJob.then(t =>
    mainHallDetail(base, new THREE.Vector3(main.x * m, main.z * m, main.y * m), t.refined ? m : undefined)))
  const [terrain, site, dormModel, hall, groundTex, ...artBufs] = await Promise.all([
    terrainJob, siteJob, dormJob, hallJob,
    new THREE.TextureLoader().loadAsync(`${base}ground.jpg`).then((t) => (tick(), t)),
    ...arts.map((a) => fetchBin(`${base}b-${a}.bin.gz`).then((b) => (tick(), b))),
  ])
  const artBuf = new Map(arts.map((a, i) => [a, artBufs[i]]))
  const detOf = new Map<string, DetItem[]>(
    await Promise.all(detArts.map(async (a) => [a, (await (await fetch(`${base}b-${a}.det.json`)).json()) as DetItem[]] as const)),
  )

  const shell=artBuf.get('main')
  if(terrain.refined && shell) artBuf.set('main',openLobby(shell))
  placeTrees(sceneData, terrain)
  const boxes = site ? alignSite(site, terrain, sceneData) : undefined
  const hasSite = !!boxes
  const dining = artBuf.get('dining')
  if (hasSite && dining) artBuf.set('dining', lowerDiningShell(dining))
  for (const [art,items] of detOf) detOf.set(art, siteDetails(art, items, terrain, !!hall, hasSite))
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping // 칠한 색(벽돌·유리)을 바래지 않게 두고 밝은 곳만 눌러 준다
  renderer.toneMappingExposure = .84
  host.appendChild(renderer.domElement)
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'

  const scene = new THREE.Scene()
  if (site && hasSite) scene.add(site)
  if (hall) {
    scene.add(hall.facade)
    extraTextures.add(hall.cedar)
    if (hall.masonry.map) extraTextures.add(hall.masonry.map)
  }
  // 하늘(대기 산란)과 같은 하늘에서 받은 반사·주변광, 먼 곳은 지평선 빛 안개
  scene.environment = setupSky(scene, renderer)
  scene.environmentIntensity = 0.55
  scene.fog = new THREE.Fog(0xbfcddb, 300, 1500)

  scene.add(new THREE.HemisphereLight(0xdde8f2, 0x5c5646, 0.55))
  const sun = new THREE.DirectionalLight(0xffefdc, 2.05)
  const W = sceneData.size[0] * m, H = sceneData.size[1] * m
  const centre = new THREE.Vector3(W / 2, 0, H / 2)
  sun.position.copy(centre).addScaledVector(SUN_DIR, 296)
  sun.target.position.copy(centre)
  sun.castShadow = true
  const sm = coarse ? 2048 : 4096
  sun.shadow.mapSize.set(sm, sm)
  const sc = sun.shadow.camera
  sc.left = -200; sc.right = 200; sc.top = 200; sc.bottom = -200; sc.near = 10; sc.far = 700
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.05
  sun.shadow.radius = coarse ? 1 : 2.5
  scene.add(sun, sun.target)

  // 땅: 높이 격자 + 땅 그림, 바깥은 넓은 풀밭
  if (terrain.refined) sitePaving(groundTex)
  groundTex.colorSpace = THREE.SRGBColorSpace
  groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const ground = new THREE.Mesh(terrainGeometry(terrain, sceneData.size, m, hasSite), groundMaterial(groundTex, [W, H], coarse))
  ground.name = 'campus-ground'
  ground.receiveShadow = true
  scene.add(ground)
  if (terrain.refined) scene.add(rearMesh(m), siteMesh(terrain,m))
  let minH = Infinity
  for (const v of terrain.heights) minH = Math.min(minH, v)
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), groundMaterial(edgeGrass(), [4000, 4000], coarse))
  outside.position.set(W / 2, minH * m - 0.5, H / 2)
  scene.add(outside)

  // 건물: 재질 번호마다 그룹(벽돌·유리·골판 등), 유리·금속은 하늘 환경 그림을 비춘다
  const mats = buildingMaterials()
  const imgJobs: Promise<void>[] = []
  for (const b of sceneData.buildings) {
    const buf = artBuf.get(b.art)
    if (!buf) continue
    if (hasSite && refinedBuildings.has(b.id)) continue
    if (b === dorm && dormModel) {
      scene.add(dormModel)
      continue
    }
    const localMats = b === main && hall ? mats.slice() : mats
    if (b === main && hall) localMats[1] = hall.masonry
    // 학습관은 새 벽체에 기존 지붕과 부속물을 함께 사용한다.
    if (!hasSite || b.id !== 'study') {
      const mesh = new THREE.Mesh(meshGeometry(parseMesh(buf, b, m)), localMats)
      mesh.name = b.id
      mesh.castShadow = true
      mesh.receiveShadow = true
      scene.add(mesh)
    }
    const det = detOf.get(b.art)
    if (!det) continue
    for (const [mt, g] of detailGeometries(det, b, m)) {
      if (b === main && hall && mt === 1) {
        brickUVs(g, { x: (b.x + 175) * m, z: (b.y + 32.5) * m, radius: 16 * m })
      }
      const dm = new THREE.Mesh(g, localMats[mt] ?? localMats[0])
      dm.name = `${b.id}-det-${mt}`
      dm.castShadow = true
      dm.receiveShadow = true
      scene.add(dm)
    }
    const lc = leafCards(det, b, m, coarse)
    if (lc) {
      lc.name = `${b.id}-leaves`
      scene.add(lc)
    }
    if (det.some((it) => it.t === 'img')) imgJobs.push(imageMeshes(det, b, m, base).then((ms) => ms.forEach((x) => ((x.name = `${b.id}-img`), scene.add(x)))))
  }
  await Promise.all(imgJobs) // 문장 같은 그림 판(그림을 다 받은 뒤 첫 화면)

  // 걷기 몸 판정: 건물 면 + 축에 나란한 진짜 도형 상자 + 나무 줄기(네모 기둥)
  const world = new World(W, H, (x, z) => heightAt(terrain, x / m, z / m) * m)
  for (const b of sceneData.buildings) {
    // 정문을 옮겼을 때 예전 기둥의 충돌면도 함께 교체한다.
    if (hasSite && b.id === 'gate') continue
    const buf = artBuf.get(b.art)
    if (buf && (!hasSite || b.id !== 'study')) addMeshFaces(world, buf, b, m)
    const det = detOf.get(b.art)
    if (det) addDetBoxes(world, det, b, m)
  }
  if (boxes) addSiteBoxes(world, boxes, m)
  for (const [x, y, z, k] of sceneData.trees) {
    const X = x * m, Z = y * m, Y = z * m
    world.addBox(X - 0.2, X + 0.2, Y - 0.5, Y + (k === 'shrub' ? 1 : k === 'pine' ? 2.6 : 3.4), Z - 0.2, Z + 0.2)
  }
  const updateDoors=terrain.refined && shell ? buildLobby(scene,world,m) : ()=>false
  world.finish()
  scene.add(trees(sceneData, m, coarse))


  return {
    renderer, scene, sceneData, terrain, m, W, H, world, coarse, updateDoors,
    dispose() {
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        mesh.geometry?.dispose()
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose()
      })
      extraTextures.forEach(t => t.dispose())
      groundTex.dispose()
      for (const mt of mats) {
        const t = mt as THREE.MeshStandardMaterial
        t.map?.dispose()
        t.bumpMap?.dispose()
      }
      scene.environment?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
