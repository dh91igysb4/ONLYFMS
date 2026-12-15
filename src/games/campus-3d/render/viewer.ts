// 캠퍼스 3D 장면(three). Game.tsx가 동적 import로만 불러 메인 번들에 넣지 않는다.
// 둘러보기(궤도), 걷기(1인칭: 마우스 잠금 시점·W·A·S·D·점프, 건물·땅에 막힘), 드론 비행(같은 시점 조작으로 자유롭게 날기,
// 스페이스 위·Ctrl(C) 아래, 건물은 뚫고 땅 밑으로만 못 간다), 드론 겹치기(드론 영상에서 푼 카메라 그대로) 네 시점.
// 걷기 마우스 감도·시야각은 에임 훈련장 설정(aim-range sens.ts, 브라우저 저장)을 그대로 쓰고, 잠금도 같은 방식이다
// (Pointer Lock unadjustedMovement + pointerrawupdate).
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { droneToThree, gunzipIfNeeded, heightAt, parseMesh, parseTerrain } from './data.ts'
import type { DetItem, MeshArrays, Scene, Terrain } from './data.ts'
import { buildingMaterials, detailGeometries, imageMeshes } from './materials.ts'
import { leafCards, trees } from './foliage.ts'
import { SUN_DIR, groundMaterial, makePost, setupSky } from './look.ts'
import { World, addDetBoxes, addMeshFaces, type Body } from './collide.ts'
import { hipDegPerCount, hipFov, loadSettings } from '../../aim-range/sens.ts'

export type ViewMode = 'orbit' | 'walk' | 'fly' | 'drone'
/** jump: 걷기에서 점프, 드론 비행에서 위로. down: 드론 비행에서 아래로 */
export type MoveKey = 'f' | 'b' | 'l' | 'r' | 'run' | 'jump' | 'down'

export interface Viewer {
  readonly scene: Scene
  setMode(mode: ViewMode, droneIndex?: number): void
  setMove(key: MoveKey, down: boolean): void
  /** 걷기에서 마우스 잠금을 푼다 */
  unlock(): void
  /** 둘러보기 시점을 직접 놓는다(m, three 좌표) */
  lookFrom(position: [number, number, number], target: [number, number, number]): void
  /** 그리기 고리를 멈추고 한 장만 그린다(화면 찍기용) */
  renderOnce(): void
  dispose(): void
}

const EYE = 1.6
const WALK = 3
const RUN = 9
/** 끌어서 둘러볼 때(손가락·잠금 없는 마우스) 화면 1픽셀이 돌리는 각 */
const LOOK_RAD_PER_PX = 0.004
const PITCH_MAX = 1.5
/** 드론 비행 빠르기(m/초)와 땅 위 최저 높이 */
const FLY = 15
const FLY_RUN = 45
const FLY_MIN = 1
const FLY_MAX = 600
/** 걷기 시야각(세로°)을 에임 훈련장 설정에서 읽지 못할 때 */
const WALK_FOV = 50
const ORBIT_FOV = 50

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
  opts: {
    base: string
    onProgress?: (done: number, total: number) => void
    /** 걷기 마우스 잠금이 걸리거나 풀릴 때 */
    onLock?: (locked: boolean) => void
  },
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

  // 걷기 몸 판정: 건물 면 + 축에 나란한 진짜 도형 상자 + 나무 줄기(네모 기둥)
  const world = new World(W, H, (x, z) => heightAt(terrain, x / m, z / m) * m)
  for (const b of sceneData.buildings) {
    const buf = artBuf.get(b.art)
    if (buf) addMeshFaces(world, buf, b, m)
    const det = detOf.get(b.art)
    if (det) addDetBoxes(world, det, b, m)
  }
  for (const [x, y, z, k] of sceneData.trees) {
    const X = x * m, Z = y * m, Y = z * m
    world.addBox(X - 0.2, X + 0.2, Y - 0.5, Y + (k === 'pine' ? 2.6 : 3.4), Z - 0.2, Z + 0.2)
  }
  world.finish()
  scene.add(trees(sceneData, m, coarse))

  const camera = new THREE.PerspectiveCamera(ORBIT_FOV, 1, 0.1, 3000)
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

  // 걷기: 몸(발 자리 m), 방향(yaw: 0 = 북쪽(−Z), 오른쪽으로 +), 고개(pitch), 눈 높이(계단을 오를 때 부드럽게 따라간다)
  const look = { yaw: 0, pitch: 0 }
  let body: Body = world.spawn(W / 2, H / 2) ?? { x: W / 2, z: H / 2, feet: 0, vy: 0, grounded: true }
  let eyeY = body.feet + EYE
  const keys: Record<MoveKey, boolean> = { f: false, b: false, l: false, r: false, run: false, jump: false, down: false }
  // 드론 비행: 눈 자리(m)
  const flyer = { x: W / 2, y: 60, z: H / 2 }
  const firstPerson = () => mode === 'walk' || mode === 'fly'
  let jumpQueued = false

  function placeWalker() {
    if (mode === 'fly') camera.position.set(flyer.x, flyer.y, flyer.z)
    else camera.position.set(body.x, eyeY, body.z)
    camera.rotation.set(look.pitch, -look.yaw, 0, 'YXZ')
    dirty = true
  }
  function turn(dyaw: number, dpitch: number) {
    look.yaw += dyaw
    look.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, look.pitch + dpitch))
    placeWalker()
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

  // 걷기 시점 돌리기: 마우스는 화면을 누르면 잠그고(에임 훈련장과 같이 OS 가속을 끈 원시 이동) 손가락은 끌기
  let drag: { id: number; x: number; y: number } | null = null
  const el = renderer.domElement
  let radPerCount = (hipDegPerCount(loadSettings()) * Math.PI) / 180
  const locked = () => document.pointerLockElement === el
  async function lock() {
    radPerCount = (hipDegPerCount(loadSettings()) * Math.PI) / 180
    try {
      await (el.requestPointerLock as (o?: object) => Promise<void> | void).call(el, { unadjustedMovement: true })
    } catch {
      try {
        await el.requestPointerLock()
      } catch {
        // 잠그지 못하면 끌어서 둘러본다
      }
    }
  }
  const onDown = (e: PointerEvent) => {
    if (!firstPerson() || locked()) return
    if (e.pointerType === 'mouse' && !coarse && typeof el.requestPointerLock === 'function') {
      if (e.button === 0) void lock()
      return
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    el.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (!firstPerson() || !drag || drag.id !== e.pointerId) return
    turn(-(e.clientX - drag.x) * LOOK_RAD_PER_PX, -(e.clientY - drag.y) * LOOK_RAD_PER_PX)
    drag.x = e.clientX
    drag.y = e.clientY
  }
  const onUp = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) drag = null
  }
  const onLockedMove = (e: PointerEvent | MouseEvent) => {
    if (!firstPerson() || !locked()) return
    turn(-e.movementX * radPerCount, -e.movementY * radPerCount)
  }
  const onLockChange = () => {
    if (!locked()) for (const k of Object.keys(keys) as MoveKey[]) keys[k] = false
    opts.onLock?.(locked())
  }
  const rawMove = 'onpointerrawupdate' in document ? 'pointerrawupdate' : 'mousemove'
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)
  document.addEventListener(rawMove, onLockedMove as EventListener)
  document.addEventListener('pointerlockchange', onLockChange)

  const KEYMAP: Record<string, MoveKey> = {
    KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
    ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', ControlLeft: 'down', ControlRight: 'down', KeyC: 'down',
  }
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    const k = KEYMAP[e.code]
    if (!k || !firstPerson()) return
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return
    if (k === 'jump' && down && !e.repeat) jumpQueued = true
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
    if (mode === 'fly') {
      const fwd = (keys.f ? 1 : 0) - (keys.b ? 1 : 0)
      const side = (keys.r ? 1 : 0) - (keys.l ? 1 : 0)
      const up = (keys.jump ? 1 : 0) - (keys.down ? 1 : 0)
      jumpQueued = false
      if (fwd || side || up) {
        const sp = (keys.run ? FLY_RUN : FLY) * dt / Math.hypot(fwd, side, up)
        const sy = Math.sin(look.yaw), cy = Math.cos(look.yaw)
        flyer.x = Math.max(-200, Math.min(W + 200, flyer.x + (fwd * sy + side * cy) * sp))
        flyer.z = Math.max(-200, Math.min(H + 200, flyer.z + (-fwd * cy + side * sy) * sp))
        const floor = heightAt(terrain, flyer.x / m, flyer.z / m) * m + FLY_MIN
        flyer.y = Math.max(floor, Math.min(FLY_MAX, flyer.y + up * sp))
        placeWalker()
      }
    }
    if (mode === 'walk') {
      const fwd = (keys.f ? 1 : 0) - (keys.b ? 1 : 0)
      const side = (keys.r ? 1 : 0) - (keys.l ? 1 : 0)
      let dx = 0, dz = 0
      if (fwd || side) {
        const sp = (keys.run ? RUN : WALK) * dt / Math.hypot(fwd, side)
        const sy = Math.sin(look.yaw), cy = Math.cos(look.yaw)
        dx = (fwd * sy + side * cy) * sp
        dz = (-fwd * cy + side * sy) * sp
      }
      const before = `${body.x},${body.z},${body.feet}`
      world.step(body, dx, dz, jumpQueued, dt)
      jumpQueued = false
      // 땅에서 계단·턱을 오르내릴 때만 눈이 부드럽게 따라가고, 뛰거나 떨어질 때는 그대로 붙는다
      const target = body.feet + EYE
      const gap = target - eyeY
      eyeY = body.grounded && Math.abs(gap) < 0.6 ? eyeY + gap * Math.min(1, dt * 18) : target
      if (Math.abs(target - eyeY) < 1e-3) eyeY = target
      if (before !== `${body.x},${body.z},${body.feet}` || gap !== 0) placeWalker()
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
      camera.fov = ORBIT_FOV
      if (next !== 'walk' && next !== 'fly' && locked()) document.exitPointerLock()
      if (next === 'fly') {
        // 지금 카메라 자리에서 그 방향을 보고 뜬다(걷기에서는 눈높이에서)
        const dir = new THREE.Vector3()
        camera.getWorldDirection(dir)
        flyer.x = camera.position.x
        flyer.z = camera.position.z
        flyer.y = Math.max(heightAt(terrain, flyer.x / m, flyer.z / m) * m + FLY_MIN, Math.min(FLY_MAX, camera.position.y))
        look.yaw = Math.atan2(dir.x, -dir.z)
        look.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, Math.asin(Math.max(-1, Math.min(1, dir.y)))))
        const s = loadSettings()
        radPerCount = (hipDegPerCount(s) * Math.PI) / 180
        camera.fov = Number.isFinite(hipFov(s)) ? hipFov(s) : WALK_FOV
        placeWalker()
      } else if (next === 'walk') {
        // 지금 보는 곳 가까이, 건물 밖 땅(또는 바닥)으로 내려선다
        const dir = new THREE.Vector3()
        camera.getWorldDirection(dir)
        const p = prev === 'orbit' ? controls.target : camera.position
        body = world.spawn(Math.max(0, Math.min(W, p.x)), Math.max(0, Math.min(H, p.z))) ?? body
        eyeY = body.feet + EYE
        look.yaw = Math.atan2(dir.x, -dir.z)
        look.pitch = 0
        const s = loadSettings()
        radPerCount = (hipDegPerCount(s) * Math.PI) / 180
        camera.fov = Number.isFinite(hipFov(s)) ? hipFov(s) : WALK_FOV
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
      if (key === 'jump' && down && !keys.jump) jumpQueued = true
      keys[key] = down
    },
    unlock() {
      if (locked()) document.exitPointerLock()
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
      document.removeEventListener(rawMove, onLockedMove as EventListener)
      document.removeEventListener('pointerlockchange', onLockChange)
      if (locked()) document.exitPointerLock()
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
