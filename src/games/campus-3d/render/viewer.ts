// 캠퍼스 3D 장면(three). Game.tsx가 동적 import로만 불러 메인 번들에 넣지 않는다.
// 둘러보기(궤도), 걷기(땅을 따라 눈높이 1.6 m), 드론 겹치기(드론 영상에서 푼 카메라 그대로) 세 시점.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { droneToThree, gunzipIfNeeded, heightAt, parseMesh, parseTerrain } from './data.ts'
import type { DetItem, MeshArrays, Scene, Terrain } from './data.ts'
import { buildingMaterials, detailGeometries, imageMeshes } from './materials.ts'
import { leafCards, trees } from './foliage.ts'
import { SUN_DIR, groundMaterial, makePost, setupSky } from './look.ts'

export type ViewMode = 'orbit' | 'walk' | 'drone'
export type MoveKey = 'f' | 'b' | 'l' | 'r' | 'run'

export interface Viewer {
  readonly scene: Scene
  setMode(mode: ViewMode, droneIndex?: number): void
  setMove(key: MoveKey, down: boolean): void
  /** 둘러보기 시점을 직접 놓는다(m, three 좌표) */
  lookFrom(position: [number, number, number], target: [number, number, number]): void
  /** 그리기 고리를 멈추고 한 장만 그린다(화면 찍기용) */
  renderOnce(): void
  dispose(): void
}

const EYE = 1.6
const WALK = 3
const RUN = 9
const LOOK_RAD_PER_PX = 0.004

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

function terrainGeometry(t: Terrain, size: [number, number], m: number): THREE.BufferGeometry {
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
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1
      idx[o++] = a; idx[o++] = c; idx[o++] = b
      idx[o++] = b; idx[o++] = c; idx[o++] = d
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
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

export async function createViewer(
  host: HTMLElement,
  opts: { base: string; onProgress?: (done: number, total: number) => void },
): Promise<Viewer> {
  const base = opts.base.endsWith('/') ? opts.base : `${opts.base}/`
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  const sceneData = (await (await fetch(`${base}scene.json`)).json()) as Scene
  const m = sceneData.voxM
  const arts = [...new Set(sceneData.buildings.map((b) => b.art))]
  const total = arts.length + 2
  let done = 0
  const tick = () => opts.onProgress?.(++done, total)
  const detArts = [...new Set(sceneData.buildings.filter((b) => b.det).map((b) => b.art))]
  const [terrainBuf, groundTex, ...artBufs] = await Promise.all([
    fetchBin(`${base}terrain.bin.gz`).then((b) => (tick(), b)),
    new THREE.TextureLoader().loadAsync(`${base}ground.jpg`).then((t) => (tick(), t)),
    ...arts.map((a) => fetchBin(`${base}b-${a}.bin.gz`).then((b) => (tick(), b))),
  ])
  const artBuf = new Map(arts.map((a, i) => [a, artBufs[i]]))
  const detOf = new Map<string, DetItem[]>(
    await Promise.all(detArts.map(async (a) => [a, (await (await fetch(`${base}b-${a}.det.json`)).json()) as DetItem[]] as const)),
  )
  const terrain = parseTerrain(terrainBuf, sceneData.step)

  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.NeutralToneMapping // 칠한 색(벽돌·유리)을 바래지 않게 두고 밝은 곳만 눌러 준다
  renderer.toneMappingExposure = 1
  host.appendChild(renderer.domElement)
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'

  const scene = new THREE.Scene()
  // 하늘(대기 산란)과 같은 하늘에서 받은 반사·주변광, 먼 곳은 지평선 빛 안개
  scene.environment = setupSky(scene, renderer)
  scene.environmentIntensity = 0.55
  scene.fog = new THREE.Fog(0xbfcddb, 300, 1500)

  scene.add(new THREE.HemisphereLight(0xdde8f2, 0x5c5646, 0.55))
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.6)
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
  groundTex.colorSpace = THREE.SRGBColorSpace
  groundTex.anisotropy = renderer.capabilities.getMaxAnisotropy()
  const ground = new THREE.Mesh(terrainGeometry(terrain, sceneData.size, m), groundMaterial(groundTex, [W, H], coarse))
  ground.receiveShadow = true
  scene.add(ground)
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
    const mesh = new THREE.Mesh(meshGeometry(parseMesh(buf, b, m)), mats)
    mesh.name = b.id
    mesh.castShadow = true
    mesh.receiveShadow = true
    scene.add(mesh)
    const det = detOf.get(b.art)
    if (!det) continue
    for (const [mt, g] of detailGeometries(det, b, m)) {
      const dm = new THREE.Mesh(g, mats[mt] ?? mats[0])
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
  scene.add(trees(sceneData, m, coarse))

  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 3000)
  const post = makePost(renderer, scene, camera, coarse)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.12
  controls.maxPolarAngle = Math.PI * 0.49
  controls.minDistance = 3
  controls.maxDistance = 900
  camera.position.set(W / 2 + 40, 170, H + 120)
  controls.target.set(W / 2, 0, H / 2)
  controls.update()

  let mode: ViewMode = 'orbit'
  let dirty = true
  let looping = true
  controls.addEventListener('change', () => { dirty = true })

  // 걷기: 자리(m), 방향(yaw: 0 = 북쪽(−Z), 오른쪽으로 +), 고개(pitch)
  const walker = { x: W / 2, z: H / 2, yaw: 0, pitch: 0 }
  const keys: Record<MoveKey, boolean> = { f: false, b: false, l: false, r: false, run: false }
  const groundY = (x: number, z: number) => heightAt(terrain, x / m, z / m) * m

  function placeWalker() {
    camera.position.set(walker.x, groundY(walker.x, walker.z) + EYE, walker.z)
    camera.rotation.set(walker.pitch, -walker.yaw, 0, 'YXZ')
    dirty = true
  }

  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h)
    post.setSize(w, h)
    if (mode !== 'drone') camera.aspect = w / h
    camera.updateProjectionMatrix()
    dirty = true
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host)
  resize()

  // 걷기 시점 돌리기: 끌기(마우스·손가락)
  let drag: { id: number; x: number; y: number } | null = null
  const el = renderer.domElement
  const onDown = (e: PointerEvent) => {
    if (mode !== 'walk') return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    el.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (mode !== 'walk' || !drag || drag.id !== e.pointerId) return
    walker.yaw -= (e.clientX - drag.x) * LOOK_RAD_PER_PX
    walker.pitch = Math.max(-1.3, Math.min(1.3, walker.pitch - (e.clientY - drag.y) * LOOK_RAD_PER_PX))
    drag.x = e.clientX
    drag.y = e.clientY
    placeWalker()
  }
  const onUp = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) drag = null
  }
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)

  const KEYMAP: Record<string, MoveKey> = {
    KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
    ShiftLeft: 'run', ShiftRight: 'run',
  }
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    const k = KEYMAP[e.code]
    if (!k || mode !== 'walk') return
    if (e.target instanceof HTMLInputElement) return
    keys[k] = down
    e.preventDefault()
  }
  const kd = onKey(true), ku = onKey(false)
  window.addEventListener('keydown', kd)
  window.addEventListener('keyup', ku)

  const clock = new THREE.Timer()
  renderer.setAnimationLoop((t) => {
    if (!looping) return
    clock.update(t)
    const dt = Math.min(clock.getDelta(), 0.1)
    if (mode === 'orbit' && controls.update()) dirty = true
    if (mode === 'walk') {
      const fwd = (keys.f ? 1 : 0) - (keys.b ? 1 : 0)
      const side = (keys.r ? 1 : 0) - (keys.l ? 1 : 0)
      if (fwd || side) {
        const sp = (keys.run ? RUN : WALK) * dt / Math.hypot(fwd, side)
        const sy = Math.sin(walker.yaw), cy = Math.cos(walker.yaw)
        walker.x = Math.max(0, Math.min(W, walker.x + (fwd * sy + side * cy) * sp))
        walker.z = Math.max(0, Math.min(H, walker.z + (-fwd * cy + side * sy) * sp))
        placeWalker()
      }
    }
    if (dirty) {
      post.render()
      dirty = false
    }
  })

  const viewer: Viewer = {
    scene: sceneData,
    setMode(next, droneIndex = 0) {
      const prev = mode
      mode = next
      for (const k of Object.keys(keys) as MoveKey[]) keys[k] = false
      controls.enabled = next === 'orbit'
      camera.fov = 50
      if (next === 'walk') {
        // 지금 보는 곳의 땅으로 내려선다
        const dir = new THREE.Vector3()
        camera.getWorldDirection(dir)
        const p = prev === 'orbit' ? controls.target : camera.position
        walker.x = Math.max(0, Math.min(W, p.x))
        walker.z = Math.max(0, Math.min(H, p.z))
        walker.yaw = Math.atan2(dir.x, -dir.z)
        walker.pitch = 0
        placeWalker()
      } else if (next === 'drone') {
        const d = sceneData.drone[droneIndex] ?? sceneData.drone[0]
        if (d) {
          const c = droneToThree(d, m)
          camera.position.set(...c.position)
          const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...c.right), new THREE.Vector3(...c.up), new THREE.Vector3(...c.back))
          camera.quaternion.setFromRotationMatrix(basis)
          camera.fov = c.fovY
          camera.aspect = c.aspect
        }
      } else {
        camera.up.set(0, 1, 0)
        controls.update()
      }
      resize()
    },
    setMove(key, down) {
      keys[key] = down
    },
    lookFrom(position, target) {
      mode = 'orbit'
      controls.enabled = true
      camera.position.set(...position)
      controls.target.set(...target)
      controls.update()
      resize()
    },
    renderOnce() {
      looping = false
      if (mode === 'orbit') controls.update()
      post.render()
    },
    dispose() {
      renderer.setAnimationLoop(null)
      post.dispose()
      ro.disconnect()
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      controls.dispose()
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh
        mesh.geometry?.dispose()
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose()
      })
      groundTex.dispose()
      for (const mt of mats) {
        const t = mt as THREE.MeshStandardMaterial
        t.map?.dispose()
        t.bumpMap?.dispose()
      }
      scene.environment?.dispose()
      renderer.dispose()
      el.remove()
    },
  }
  return viewer
}
