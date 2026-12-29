// 레이스 3D 장면 (레이싱 설계 §5.4·§5.5): 네온 밤 도시 위 고가 도로, 내 차, 추격 카메라.
// 테스트하지 않는 얇은 그리기 계층이다. 계산(카메라·건물 배치)은 camera.ts·city.ts에 있다.
import {
  AdditiveBlending, BackSide, Box3, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial,
  DataTexture, IcosahedronGeometry, MeshLambertMaterial, MeshStandardMaterial, LinearFilter, NearestFilter, Object3D, PerspectiveCamera,
  CanvasTexture, PlaneGeometry, Points, PointsMaterial, Quaternion, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Texture, Vector3,
  PCFShadowMap, SpotLight, WebGLRenderer, type WebGLProgramParametersWithUniforms,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CAR_HALF, CARS, type CarId } from '../constants.ts'
import { buildRoad } from '../course/road.ts'
import type { Course } from '../course/types.ts'
import { quatYPR } from '../physics/world.ts'
import type { Pose, RaceSnapshot } from '../race.ts'
import { bumpTrauma, chaseCamera, frameCar, decayTrauma, shakeOffset, type CamPose } from './camera.ts'
import { cityBlocks } from './city.ts'
import { curbSpots, finishGate, lampSpots, pillarSpots, sceneryOpts, scenerySpots, shouldSkid } from './props.ts'
import { THEMES } from './themes.ts'
import { createFlames, emitFlames, flameColor, flameSize, stepFlames } from './flames.ts'
import { bodyHue, repaint, type Body, type PaintId } from './paint.ts'
import { createItemsLayer, type CarMark, type ItemsDraw } from './items.ts'
import { bridgeDeck, markerTexture, turnMarkers, guardRail } from './trackside.ts'
import { firGeometry, mesaGeometry } from './nature.ts'
import { citySigns, windowShader } from './nightCity.ts'
import { createWinterForest } from './winterForest.ts'
import { createWinterSky } from './winterSky.ts'
import { createWinterSpray } from './winterSpray.ts'
import { winterBanks } from './winterBanks.ts'
import { createRaceLens } from './raceLens.ts'
import { createRoadMirror } from './roadMirror.ts'
import { createHorizon } from './horizon.ts'
import { headlightMist } from './headlightMist.ts'
import { dressCar, restoreLenses } from './carFinish.ts'
import { wheelGeometry } from './carWheel.ts'
import { plateTexture, rearTrim } from './carTrim.ts'
import { dressRoad } from './asphalt.ts'
import { createSkyDecor, floorShader, glowTex, contactMap, exhaustMap } from './env.ts'

/**
 * 상대 차(온라인 대국). prev → pose를 alpha로 보간한다. fresh가 아니면(소식 끊김) 반투명.
 * speed(앞 방향 m/s)·steer(앞바퀴 각, 왼쪽 +)는 바퀴 그리기용 어림값
 */
export type OpponentDraw = { pose: Pose; prev: Pose; fresh: boolean; speed?: number; steer?: number; nitro?: boolean }

/** 한 화면에 그릴 수 있는 상대 차 수(멀티 6명 방: 나 빼고 5) */
export const OPP_MAX = 5

export type Scene3D = {
  draw(snap: RaceSnapshot, alpha: number): void
  /** 상대 차와 부딪힌 세기(m/s)만큼 카메라를 잠깐 흔든다(그리기 전용) */
  bump(dv: number): void
  /** 다음 draw에 그릴 상대 차(칸 i, 0..OPP_MAX-1). null이면 숨김 */
  setOpponent(i: number, o: OpponentDraw | null, alpha: number): void
  /** 내 차 모델과 색 */
  setCarModel(id: CarId, paint?: PaintId): void
  /** 상대 차(칸 i) 모델과 색 */
  setOpponentModel(i: number, id: CarId, paint?: PaintId): void
  /**
   * 이름표 자리: 상대 차(칸 i) 지붕 위가 화면 어디인지(캔버스 가로·세로 0..1)와 카메라까지 거리(m).
   * 숨었거나 카메라 뒤면 null. 마지막 draw의 카메라 기준
   */
  labelAt(i: number): { x: number; y: number; dist: number } | null
  /** 아이템전: 다음 draw에 그릴 상자·물체와 차 상태 표시(0 = 나, 1.. = 상대 칸 순서). null이면 숨김 */
  setItems(d: ItemsDraw | null, marks: CarMark[]): void
  /** 기절 회전 그림: 차 모델만 돌린다(0 = 나, 1.. = 상대 칸). 물리 차체는 그대로 */
  setSpin(i: number, angle: number): void
  resize(w: number, h: number, dpr: number): void
  dispose(): void
}

const MAX_DPR = 2
/** 평지 주행 시 물리 차체 원점은 지면에서 0.995m 위. 모델의 바퀴 바닥은 로컬 y=0이다. */
const GROUND_Y = -0.99
/** 드리프트 시작 점프(그림만): 높이(m)와 시간(s) */
const HOP_HEIGHT = 0.16
const HOP_SEC = 0.25

export function createScene(canvas: HTMLCanvasElement, course: Course): Scene3D {
  let renderer: WebGLRenderer
  try {
    // 장면의 가장자리 보정은 렌즈의 다중 샘플 렌더 타깃에서 한 번만 한다.
    renderer = new WebGLRenderer({ canvas, antialias: false })
  } catch {
    throw new Error('webgl')
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR))
  const theme = THEMES[course.theme] ?? THEMES['neon-sky']
  const winter = course.theme === 'alpine'
  const far = theme.fog[1]
  const lens = createRaceLens(course.theme)
  renderer.setClearColor(theme.bg)
  const scene = new Scene()
  scene.background = new Color(theme.bg)
  scene.fog = new Fog(theme.bg, theme.fog[0], far)
  const camera = new PerspectiveCamera(65, 1, 0.1, far + 50)
  scene.add(new HemisphereLight(theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity))
  // 해·달 한 줄기: 차·건물 면에 음영이 생겨 모양이 읽힌다
  const sun = new DirectionalLight(theme.sun.color, theme.sun.intensity)
  sun.position.set(...theme.sun.dir)
  scene.add(sun)
  const sunOffset = sun.position.clone().normalize().multiplyScalar(124)
  if (winter) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.type = PCFShadowMap
    sun.castShadow = true
    const shadow = sun.shadow
    shadow.mapSize.set(1536, 1536)
    Object.assign(shadow.camera, { left: -62, right: 62, top: 48, bottom: -48, near: 3, far: 240 })
    shadow.camera.updateProjectionMatrix()
    shadow.bias = -0.00032
    shadow.normalBias = 0.035
    shadow.radius = 2
    scene.add(sun.target)
  }

  const geometries: BufferGeometry[] = []
  const materials: Material[] = []
  const instanced: InstancedMesh[] = []
  const textures: Texture[] = []
  const tex = (x: Texture) => (textures.push(x), x)
  const g = <T extends BufferGeometry>(x: T) => (geometries.push(x), x)
  const m = <T extends Material>(x: T) => (materials.push(x), x)
  const inst = <T extends Material>(geo: BufferGeometry, mat: T, n: number) => {
    const x = new InstancedMesh(geo, mat, Math.max(1, n))
    instanced.push(x)
    x.count = n
    return x
  }
  const tmp = new Object3D()
  const mat4 = new Matrix4()
  const rnd = mulberry32(17)

  // ---- 카메라를 따라가는 하늘과 원경
  const mountains = winter ? createWinterSky(far) : null
  const sky = mountains?.root ?? new Mesh(g(new SphereGeometry(far * 0.92, 64, 32)), m(new MeshBasicMaterial({
    map: tex(createHorizon(theme, course.theme)), side: BackSide, fog: false, depthWrite: false, toneMapped: false,
  })))
  sky.renderOrder = -2
  scene.add(sky)
  let stars: Points | null = null
  // 해·달 원반과 낮 맵 구름(2026-12-08)
  const skyDecor = winter ? null : createSkyDecor(scene, theme, course.theme, far, m)
  if (theme.stars) {
    const n = 700
    const sp = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const az = rnd() * Math.PI * 2
      const el = 0.33 + rnd() * 1.18
      const r = far * 0.85
      sp.set([Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r], i * 3)
    }
    const sg = g(new BufferGeometry())
    sg.setAttribute('position', new BufferAttribute(sp, 3))
    stars = new Points(sg, m(new PointsMaterial({ color: '#ffffff', size: 1.45, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.68 })))
    scene.add(stars)
  }

  // ---- 땅·바다: 코스 가장 낮은 점 아래
  let minY = Infinity
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (const p of course.centerline) {
    minY = Math.min(minY, p.y); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z)
  }
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  const floorMat = m(new MeshLambertMaterial({ color: theme.floor.color }))
  // 땅 무늬(2026-12-08): 맵마다 격자·보도·바다·모래·풀밭
  const floorTime = floorShader(floorMat, course.theme, course.theme === 'neon-sky' ? '#a23bff' : theme.edge)
  const floor = new Mesh(g(new PlaneGeometry(4000, 4000)), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(cx, minY - theme.floor.drop, cz)
  floor.receiveShadow = winter
  scene.add(floor)

  // ---- 도로·벽·차선
  const road = buildRoad(course)
  const roadGeo = g(new BufferGeometry())
  roadGeo.setAttribute('position', new BufferAttribute(road.positions, 3))
  roadGeo.setIndex(new BufferAttribute(road.indices, 1))
  roadGeo.computeVertexNormals()
  const roadMat = m(new MeshLambertMaterial({ color: theme.road }))
  dressRoad(roadGeo, roadMat, course, theme)
  const mirror = winter || course.theme === 'neon-street' ? createRoadMirror(roadMat, winter) : null
  const pavement = new Mesh(roadGeo, roadMat)
  pavement.receiveShadow = winter
  scene.add(pavement)
  if (winter) {
    const snow = m(new MeshLambertMaterial({ color: theme.floor.color, vertexColors: true }))
    floorShader(snow, course.theme, theme.edge)
    const banks = new Mesh(g(winterBanks(course)), snow)
    banks.castShadow = banks.receiveShadow = true
    scene.add(banks)
  } else if (road.walls.indices.length > 0) {
    const wallGeo = g(new BufferGeometry())
    wallGeo.setAttribute('position', new BufferAttribute(road.walls.positions, 3))
    wallGeo.setIndex(new BufferAttribute(road.walls.indices, 1))
    wallGeo.computeVertexNormals()
    const rail = tex(guardRail(wallGeo))
    const wallMat = m(new MeshBasicMaterial({ map: rail, side: DoubleSide }))
    scene.add(new Mesh(wallGeo, wallMat))
  }
  if (course.theme === 'neon-sky' || course.theme === 'coast') {
    scene.add(new Mesh(g(bridgeDeck(course)), m(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))))
  }
  const markers = turnMarkers(course)
  if (markers.length) {
    const map = tex(markerTexture(theme.stars))
    const mat = m(new MeshBasicMaterial({ map, side: DoubleSide, alphaTest: 0.45 }))
    const boards = inst(g(new PlaneGeometry(2.9, 2.9)), mat, markers.length)
    markers.forEach((k, i) => {
      tmp.position.set(k.x, k.y + 1.44, k.z)
      // 뒷면에서 보면 오른쪽 화살표가 왼쪽을 가리킨다.
      tmp.rotation.set(0, k.yaw + (k.turn > 0 ? Math.PI : 0), 0)
      tmp.updateMatrix()
      boards.setMatrixAt(i, tmp.matrix)
    })
    scene.add(boards)
  }

  // ---- 평지(연습): 속도·미끄러짐이 보이게 바닥에 20m 격자(옅은 선)
  if (course.theme === 'plain') {
    const GRID = 20
    const len = course.centerline[course.centerline.length - 1].z
    const half = course.width[0] / 2
    const nx = Math.floor((half * 2) / GRID) + 1
    const nz = Math.floor(len / GRID) + 1
    const line = g(new PlaneGeometry(1, 1))
    const gm = inst(line, m(new MeshBasicMaterial({ color: '#7b808a', polygonOffset: true, polygonOffsetFactor: -1 })), nx + nz)
    let gi = 0
    for (let k = 0; k < nx; k++) {
      tmp.position.set(-half + k * GRID, 0.02, len / 2)
      tmp.rotation.set(-Math.PI / 2, 0, 0)
      tmp.scale.set(0.12, len, 1)
      tmp.updateMatrix()
      gm.setMatrixAt(gi++, tmp.matrix)
    }
    for (let k = 0; k < nz; k++) {
      tmp.position.set(0, 0.02, k * GRID)
      tmp.rotation.set(-Math.PI / 2, 0, 0)
      tmp.scale.set(half * 2, 0.12, 1)
      tmp.updateMatrix()
      gm.setMatrixAt(gi++, tmp.matrix)
    }
    gm.count = gi
    scene.add(gm)
  }

  // ---- 굽은 곳 연석(빨강·흰 번갈아, 가장자리에 살짝 솟은 띠)
  if (!winter) {
    const curbs = curbSpots(course, 2)
    if (curbs.length > 0) {
      const cm = inst(g(new BoxGeometry(0.9, 0.12, 2.3)), m(new MeshLambertMaterial({ color: '#ffffff' })), curbs.length)
      const red = new Color(theme.stars ? '#ff2bd6' : '#d8262c')
      const white = new Color('#f2f2f2')
      curbs.forEach((k, i) => {
        tmp.position.set(k.pos.x, k.pos.y + 0.04, k.pos.z)
        tmp.rotation.set(0, k.yaw, 0)
        tmp.scale.set(1, 1, 1)
        tmp.updateMatrix()
        cm.setMatrixAt(i, tmp.matrix)
        cm.setColorAt(i, k.color ? white : red)
      })
      scene.add(cm)
    }
  }

  // ---- 출발·도착 체커 줄과 도착 아치(기둥 둘 + 체커 현수막)
  const checker = checkerTexture()
  materials.push(checker.mat)
  const lineAt = (i: number) => {
    const p = course.centerline[i]
    const q = course.centerline[Math.min(course.centerline.length - 1, i + 1)]
    const w = course.width[i]
    const line = new Mesh(g(new PlaneGeometry(w, 1.6)), m(checker.lineMat(w / 1.6)))
    line.position.set(p.x, p.y + 0.04, p.z)
    line.rotation.set(0, Math.atan2(q.x - p.x, q.z - p.z), 0)
    line.rotateX(-Math.PI / 2)
    scene.add(line)
  }
  lineAt(Math.max(0, course.checkpoints[0] ?? 0))
  lineAt(course.finish)
  {
    const gate = finishGate(course)
    const H = 6.5
    const postMat = m(new MeshLambertMaterial({ color: '#2a2c36' }))
    const postGeo = g(new BoxGeometry(0.6, H, 0.6))
    const sx = Math.cos(gate.yaw)
    const sz = -Math.sin(gate.yaw)
    for (const k of [1, -1]) {
      const post = new Mesh(postGeo, postMat)
      post.position.set(gate.pos.x + sx * (gate.span / 2) * k, gate.pos.y + H / 2, gate.pos.z + sz * (gate.span / 2) * k)
      scene.add(post)
    }
    const banner = new Mesh(g(new BoxGeometry(gate.span + 0.6, 1.4, 0.3)), checker.mat)
    banner.position.set(gate.pos.x, gate.pos.y + H - 0.3, gate.pos.z)
    banner.rotation.y = gate.yaw
    scene.add(banner)
    const glow = new Mesh(g(new BoxGeometry(gate.span + 0.6, 0.12, 0.34)), m(new MeshBasicMaterial({ color: theme.edge })))
    glow.position.set(gate.pos.x, gate.pos.y + H - 1.06, gate.pos.z)
    glow.rotation.y = gate.yaw
    scene.add(glow)
  }

  // ---- 다리 기둥: 고가 도시·해안 산길에서 도로 밑 땅(바다)까지
  if (course.theme === 'neon-sky' || course.theme === 'coast') {
    const pillars = pillarSpots(course, course.theme === 'neon-sky' ? 34 : 26, minY - theme.floor.drop)
    if (pillars.length > 0) {
      const pm = m(new MeshLambertMaterial({ color: course.theme === 'coast' ? '#9a958c' : '#24223a' }))
      const shaft = inst(g(new BoxGeometry(1, 1, 1)), pm, pillars.length)
      const cap = inst(g(new BoxGeometry(1, 1, 1)), pm, pillars.length)
      pillars.forEach((pl, i) => {
        tmp.rotation.set(0, pl.yaw, 0)
        tmp.position.set(pl.pos.x, pl.pos.y + pl.height / 2, pl.pos.z)
        tmp.scale.set(2.2, pl.height, 1.6)
        tmp.updateMatrix()
        shaft.setMatrixAt(i, tmp.matrix)
        // 기둥 머리: 도로 밑을 가로지르는 들보
        tmp.position.set(pl.pos.x, pl.pos.y + pl.height - 0.5, pl.pos.z)
        tmp.scale.set(course.width[0] * 0.9, 1, 2.2)
        tmp.updateMatrix()
        cap.setMatrixAt(i, tmp.matrix)
      })
      scene.add(shaft, cap)
      if (course.theme === 'neon-sky') {
        // 기둥 옆 네온 띠
        const strip = inst(g(new BoxGeometry(2.3, 0.3, 1.7)), m(new MeshBasicMaterial({ color: theme.edge })), pillars.length)
        pillars.forEach((pl, i) => {
          tmp.rotation.set(0, pl.yaw, 0)
          tmp.position.set(pl.pos.x, pl.pos.y + pl.height - 3, pl.pos.z)
          tmp.scale.set(1, 1, 1)
          tmp.updateMatrix()
          strip.setMatrixAt(i, tmp.matrix)
        })
        scene.add(strip)
      }
    }
  }

  // ---- 점프대·착지대
  const rampMat = m(new MeshLambertMaterial({ color: theme.stars ? '#ff2bd6' : '#e8642c', emissive: theme.stars ? '#5a0a4c' : '#3a1206' }))
  const platMat = m(new MeshLambertMaterial({ color: '#3a3d52' }))
  for (const b of course.boxes) {
    if (b.kind === 'building' || b.kind === 'rock' || b.kind === 'ground' || b.kind === 'barrier') continue
    const mesh = new Mesh(g(new BoxGeometry(b.half.x * 2, b.half.y * 2, b.half.z * 2)), b.kind === 'platform' || (b.kind === 'shortcut' && b.half.z > 10) ? platMat : rampMat)
    const q = quatYPR(b.rot.yaw, b.rot.pitch, b.rot.roll)
    mesh.position.set(b.center.x, b.center.y, b.center.z)
    mesh.quaternion.set(q.x, q.y, q.z, q.w)
    scene.add(mesh)
  }

  // ---- 도로 위 장애물(2026-11-30): 맵 분위기 모양. 물리는 상자, 그림은 look마다(장면 안 색이라 토큰 예외)
  const glow = (c: string, k = 0.9) => m(new MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: k }))
  const lam = (c: string) => m(new MeshLambertMaterial({ color: c }))
  const OB = {
    pylonBody: lam('#3a3560'), pylonGlow: glow(theme.edge), holo: m(new MeshBasicMaterial({ color: theme.edge, transparent: true, opacity: 0.45 })),
    holoEdge: glow(theme.edge, 1.2), cone: lam('#ff6a13'), coneBand: lam('#f4f4f4'), taxiBody: lam('#f2c318'), taxiDark: lam('#20222a'),
    taxiSign: glow('#ffe36b', 0.8), hazard: glow('#ff9a1a', 1), barrierStripe: lam('#e63b2e'), barrierWhite: lam('#f1efe8'), leg: lam('#2b2b2b'),
    crate: lam('#9a6a3a'), crateEdge: lam('#6b4523'), barrel: lam('#b3261e'), barrelBand: lam('#3a3a3a'), rock: lam('#8a8278'),
    boulder: lam('#b7835a'), cactus: lam('#3f7d3a'),
    // 잘 보이게(2026-12-03): 바닥 테두리와 위에서 깜빡이는 경고등
    outline: glow('#ffd23a', 1.1), beacon: glow('#ff3b30', 1.2),
  }
  const part = (geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0, ry = 0) => {
    const mesh = new Mesh(g(geo), mat)
    mesh.position.set(x, y, z)
    mesh.rotation.y = ry
    return mesh
  }
  const obstacle = (b: (typeof course.boxes)[number]): Group => {
    const { x: hx, y: hy, z: hz } = b.half
    const gr = new Group()
    switch (b.look) {
      case 'pylon':
        gr.add(part(new BoxGeometry(hx * 2, hy * 2, hz * 2), OB.pylonBody))
        for (const y of [-0.6, 0.1, 0.8]) gr.add(part(new BoxGeometry(hx * 2.05, 0.12, hz * 2.05), OB.pylonGlow, 0, y * hy))
        gr.add(part(new BoxGeometry(hx * 1.3, 0.25, hz * 1.3), OB.pylonGlow, 0, hy + 0.12))
        break
      case 'neonwall':
        gr.add(part(new BoxGeometry(hx * 2, hy * 1.2, hz * 2), OB.pylonBody, 0, -hy * 0.4))
        gr.add(part(new BoxGeometry(hx * 2, 0.16, hz * 2.2), OB.pylonGlow, 0, hy * 0.35))
        gr.add(part(new BoxGeometry(hx * 2, 0.08, hz * 2.2), OB.pylonGlow, 0, hy * 0.9))
        break
      case 'holo':
        gr.add(part(new BoxGeometry(hx * 2, hy * 2, hz * 2), OB.holo))
        gr.add(part(new BoxGeometry(hx * 1.1, hy * 1.1, hz * 1.1), OB.holoEdge))
        break
      case 'cone':
        gr.add(part(new ConeGeometry(hx, hy * 2, 10), OB.cone))
        gr.add(part(new CylinderGeometry(hx * 0.48, hx * 0.62, hy * 0.35, 10), OB.coneBand, 0, hy * 0.05))
        gr.add(part(new BoxGeometry(hx * 2.4, 0.08, hz * 2.4), OB.cone, 0, -hy + 0.04))
        break
      case 'taxi':
        gr.add(part(new BoxGeometry(hx * 2, hy * 1.1, hz * 2), OB.taxiBody, 0, -hy * 0.35))
        gr.add(part(new BoxGeometry(hx * 1.8, hy * 0.75, hz * 1.1), OB.taxiDark, 0, hy * 0.55, -hz * 0.05))
        gr.add(part(new BoxGeometry(hx * 0.7, hy * 0.25, hz * 0.25), OB.taxiSign, 0, hy * 1.05))
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) gr.add(part(new BoxGeometry(0.22, 0.14, 0.1), OB.hazard, sx * hx * 0.75, -hy * 0.2, sz * hz))
        for (const sx of [-1, 1]) for (const sz of [-0.62, 0.62]) gr.add(part(new CylinderGeometry(0.36, 0.36, 0.26, 10).rotateZ(Math.PI / 2), OB.leg, sx * hx, -hy + 0.36, sz * hz))
        break
      case 'barricade':
        for (const sx of [-0.85, 0.85]) gr.add(part(new BoxGeometry(0.1, hy * 2, hz * 1.6), OB.leg, sx * hx))
        for (let k = 0; k < 6; k++) gr.add(part(new BoxGeometry(hx * 2 / 6, hy * 0.7, hz * 0.6), k % 2 === 0 ? OB.barrierStripe : OB.barrierWhite, -hx + hx / 6 + (k * hx * 2) / 6, hy * 0.4))
        gr.add(part(new BoxGeometry(0.2, 0.2, 0.2), OB.hazard, hx * 0.85, hy + 0.1))
        break
      case 'crate':
        gr.add(part(new BoxGeometry(hx * 2, hy * 2, hz * 2), OB.crate))
        for (const y of [-1, 1]) for (const z of [-1, 1]) gr.add(part(new BoxGeometry(hx * 2.04, 0.12, 0.12), OB.crateEdge, 0, y * (hy - 0.06), z * (hz - 0.06)))
        for (const y of [-1, 1]) for (const xx of [-1, 1]) gr.add(part(new BoxGeometry(0.12, 0.12, hz * 2.04), OB.crateEdge, xx * (hx - 0.06), y * (hy - 0.06)))
        gr.add(part(new BoxGeometry(hx * 2.02, 0.1, hz * 2.02).rotateX(Math.PI / 4), OB.crateEdge))
        break
      case 'barrel':
        gr.add(part(new CylinderGeometry(hx, hx, hy * 2, 14), OB.barrel))
        for (const y of [-0.55, 0.55]) gr.add(part(new CylinderGeometry(hx * 1.03, hx * 1.03, 0.08, 14), OB.barrelBand, 0, y * hy))
        break
      case 'rock':
      case 'boulder': {
        const geo = new IcosahedronGeometry(1, 1)
        const pos = geo.getAttribute('position')
        // 바위답게 꼭짓점을 조금씩 흔든다(같은 상자면 같은 모양)
        let seed = Math.abs(Math.round(b.center.x * 7 + b.center.z * 13))
        for (let i = 0; i < pos.count; i++) {
          seed = (seed * 1103515245 + 12345) % 2147483648
          const k = 0.82 + (seed / 2147483648) * 0.3
          pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k)
        }
        geo.computeVertexNormals()
        const mesh = part(geo, b.look === 'rock' ? OB.rock : OB.boulder)
        mesh.scale.set(hx * 1.05, hy * 1.1, hz * 1.05)
        gr.add(mesh)
        break
      }
      case 'cactus':
        gr.add(part(new CylinderGeometry(hx * 0.85, hx, hy * 2, 8), OB.cactus))
        gr.add(part(new CylinderGeometry(hx * 0.5, hx * 0.5, hy * 0.7, 8), OB.cactus, hx * 1.1, hy * 0.15))
        gr.add(part(new CylinderGeometry(hx * 0.45, hx * 0.5, hy * 0.25, 8).rotateZ(Math.PI / 2), OB.cactus, hx * 0.7, -hy * 0.2))
        gr.add(part(new CylinderGeometry(hx * 0.45, hx * 0.45, hy * 0.55, 8), OB.cactus, -hx * 1.05, hy * 0.35))
        gr.add(part(new CylinderGeometry(hx * 0.4, hx * 0.45, hy * 0.22, 8).rotateZ(Math.PI / 2), OB.cactus, -hx * 0.65, hy * 0.1))
        break
      default:
        gr.add(part(new BoxGeometry(hx * 2, hy * 2, hz * 2), OB.barrierStripe))
    }
    // 모든 장애물: 바닥에 노란 테두리(조금 크게), 위에 깜빡이는 빨간 경고등
    const ox = hx + 0.5
    const oz = hz + 0.5
    const y0 = -hy + 0.06
    gr.add(part(new BoxGeometry(ox * 2, 0.1, 0.25), OB.outline, 0, y0, oz))
    gr.add(part(new BoxGeometry(ox * 2, 0.1, 0.25), OB.outline, 0, y0, -oz))
    gr.add(part(new BoxGeometry(0.25, 0.1, oz * 2), OB.outline, ox, y0))
    gr.add(part(new BoxGeometry(0.25, 0.1, oz * 2), OB.outline, -ox, y0))
    gr.add(part(new CylinderGeometry(0.05, 0.05, 1.2, 6), OB.leg, 0, hy + 0.6))
    gr.add(part(new SphereGeometry(0.28, 10, 8), OB.beacon, 0, hy + 1.3))
    return gr
  }
  for (const b of course.boxes) {
    if (b.kind !== 'barrier') continue
    const o = obstacle(b)
    const q = quatYPR(b.rot.yaw, b.rot.pitch, b.rot.roll)
    o.position.set(b.center.x, b.center.y, b.center.z)
    o.quaternion.set(q.x, q.y, q.z, q.w)
    scene.add(o)
  }

  // ---- 도로 옆 건물·바위(코스 상자, 부딪힌다): 몸통 + 띠(창문 줄·지층)
  const sideBoxes = course.boxes.filter((b) => b.kind === 'building' || b.kind === 'rock')
  const unit = g(new BoxGeometry(1, 1, 1))
  if (sideBoxes.length > 0) {
    const rocks = course.theme === 'canyon'
    const bodyMat = m(new MeshLambertMaterial({ color: '#ffffff', vertexColors: rocks }))
    if (theme.block.bandsGlow) windowShader(bodyMat, 0.4)
    else strataShader(bodyMat)
    // 굴곡이 많은 암벽은 코스를 따라 나눠서 시야 밖 구간을 통째로 생략한다.
    const bodyGeo = rocks ? g(mesaGeometry()) : unit
    const batch = rocks ? 80 : sideBoxes.length
    const bodies = Array.from({ length: Math.ceil(sideBoxes.length / batch) }, (_, i) =>
      inst(bodyGeo, bodyMat, Math.min(batch, sideBoxes.length - batch * i)))
    const bands = rocks ? null : inst(unit, m(new MeshBasicMaterial()), sideBoxes.length)
    const base = new Color(theme.block.color)
    const c = new Color()
    sideBoxes.forEach((b, i) => {
      const q = quatYPR(b.rot.yaw + (rocks && (i & 2) ? Math.PI : 0), 0, 0)
      tmp.quaternion.set(q.x, q.y, q.z, q.w)
      tmp.position.set(b.center.x, b.center.y, b.center.z)
      tmp.scale.set(b.half.x * 2, b.half.y * 2, b.half.z * 2)
      tmp.updateMatrix()
      const body = bodies[Math.floor(i / batch)]
      body.setMatrixAt(i % batch, tmp.matrix)
      body.setColorAt(i % batch, c.copy(base).offsetHSL(0, 0, (rnd() - 0.5) * 0.08))
      if (bands) {
        const y = b.center.y - b.half.y + 4 + rnd() * Math.max(1, b.half.y * 2 - 6)
        tmp.position.set(b.center.x, y, b.center.z)
        tmp.scale.set(b.half.x * 2 + 0.2, 0.18, b.half.z * 2 + 0.2)
        tmp.updateMatrix()
        bands.setMatrixAt(i, tmp.matrix)
        bands.setColorAt(i, c.set(theme.block.bands[Math.floor(rnd() * theme.block.bands.length)]))
      }
    })
    scene.add(...bodies)
    if (bands) scene.add(bands)
    // 옥상(시가지): 실외기·물탱크, 몇몇은 안테나 + 빨간 경고등
    if (course.theme === 'neon-street') {
      const per = 2
      const units = inst(unit, m(new MeshLambertMaterial({ color: '#3a3850' })), sideBoxes.length * per)
      const ants = inst(g(new CylinderGeometry(0.08, 0.12, 1, 5)), m(new MeshLambertMaterial({ color: '#4a4860' })), sideBoxes.length)
      const tips = inst(g(new SphereGeometry(0.35, 8, 6)), m(new MeshBasicMaterial({ color: '#ff2a3a' })), sideBoxes.length)
      let ui = 0
      let ai = 0
      sideBoxes.forEach((b) => {
        const q = quatYPR(b.rot.yaw, 0, 0)
        tmp.quaternion.set(q.x, q.y, q.z, q.w)
        const top = b.center.y + b.half.y
        const ax = Math.cos(b.rot.yaw)
        const az = -Math.sin(b.rot.yaw)
        const fx = Math.sin(b.rot.yaw)
        const fz = Math.cos(b.rot.yaw)
        for (let k = 0; k < per; k++) {
          const ox = (rnd() - 0.5) * b.half.x * 1.2
          const oz = (rnd() - 0.5) * b.half.z * 1.2
          const w = 1.5 + rnd() * 2.5
          const h = 1 + rnd() * 2
          tmp.position.set(b.center.x + ax * ox + fx * oz, top + h / 2, b.center.z + az * ox + fz * oz)
          tmp.scale.set(w, h, w * (0.6 + rnd() * 0.8))
          tmp.updateMatrix()
          units.setMatrixAt(ui++, tmp.matrix)
        }
        if (rnd() < 0.35) {
          const h = 5 + rnd() * 9
          tmp.quaternion.identity()
          tmp.position.set(b.center.x, top + h / 2, b.center.z)
          tmp.scale.set(1, h, 1)
          tmp.updateMatrix()
          ants.setMatrixAt(ai, tmp.matrix)
          tmp.position.set(b.center.x, top + h, b.center.z)
          tmp.scale.set(1, 1, 1)
          tmp.updateMatrix()
          tips.setMatrixAt(ai, tmp.matrix)
          ai++
        }
      })
      units.count = ui
      ants.count = ai
      tips.count = ai
      scene.add(units, ants, tips)
    }
  }

  // ---- 길가 소품: 해안 소나무(모래 둔덕 위), 협곡 선인장·바위
  const forest = winter ? createWinterForest(course) : null
  if (forest) scene.add(forest.root)
  else {
    const so = sceneryOpts(course)
    if (so) {
      const spots = scenerySpots(course, so)
      if (course.theme === 'coast') {
        const trees = inst(g(firGeometry(true)), m(new MeshLambertMaterial({ vertexColors: true })), spots.length)
        spots.forEach((sp, i) => {
          tmp.position.set(sp.pos.x, sp.pos.y, sp.pos.z)
          tmp.rotation.set(0, sp.yaw, 0)
          tmp.scale.set(sp.scale, sp.scale * (0.86 + sp.kind * 0.14), sp.scale)
          tmp.updateMatrix()
          trees.setMatrixAt(i, tmp.matrix)
        })
        scene.add(trees)
      } else {
        const cactusMat = m(new MeshLambertMaterial({ color: '#4f7a3a' }))
        const stemGeo = g(new CylinderGeometry(0.45, 0.5, 1, 8))
        const cacti = spots.filter((sp) => sp.kind !== 0)
        const rocks = spots.filter((sp) => sp.kind === 0)
        const stems = inst(stemGeo, cactusMat, cacti.length)
        const arms = inst(stemGeo, cactusMat, cacti.length * 2)
        const elbows = inst(stemGeo, cactusMat, cacti.length * 2)
        let ai = 0
        cacti.forEach((sp, i) => {
          const h = 4 + sp.scale * 3
          tmp.rotation.set(0, sp.yaw, 0)
          tmp.position.set(sp.pos.x, sp.pos.y + h / 2, sp.pos.z)
          tmp.scale.set(sp.scale, h, sp.scale)
          tmp.updateMatrix()
          stems.setMatrixAt(i, tmp.matrix)
          for (const k of sp.kind === 2 ? [1, -1] : [1]) {
            const ax = Math.cos(sp.yaw) * k
            const az = -Math.sin(sp.yaw) * k
            const y = h * (0.4 + 0.15 * (k > 0 ? 0 : 1))
            // 옆으로 나온 팔
            tmp.rotation.set(0, sp.yaw, Math.PI / 2)
            tmp.position.set(sp.pos.x + ax * 0.9 * sp.scale, sp.pos.y + y, sp.pos.z + az * 0.9 * sp.scale)
            tmp.scale.set(sp.scale * 0.7, 1.4 * sp.scale, sp.scale * 0.7)
            tmp.updateMatrix()
            arms.setMatrixAt(ai, tmp.matrix)
            // 위로 꺾인 팔끝
            tmp.rotation.set(0, sp.yaw, 0)
            tmp.position.set(sp.pos.x + ax * 1.6 * sp.scale, sp.pos.y + y + 1.1 * sp.scale, sp.pos.z + az * 1.6 * sp.scale)
            tmp.scale.set(sp.scale * 0.65, 2.2 * sp.scale, sp.scale * 0.65)
            tmp.updateMatrix()
            elbows.setMatrixAt(ai, tmp.matrix)
            ai++
          }
        })
        arms.count = ai
        elbows.count = ai
        const boulders = inst(g(new IcosahedronGeometry(1, 0)), m(new MeshLambertMaterial({ color: '#ffffff' })), rocks.length)
        const c = new Color()
        rocks.forEach((sp, i) => {
          const r = 1.5 + sp.scale * 3
          tmp.rotation.set(rnd(), sp.yaw, rnd())
          tmp.position.set(sp.pos.x, sp.pos.y + r * 0.35, sp.pos.z)
          tmp.scale.set(r * 1.3, r * 0.8, r)
          tmp.updateMatrix()
          boulders.setMatrixAt(i, tmp.matrix)
          boulders.setColorAt(i, c.set(theme.block.color).offsetHSL(0, 0, (rnd() - 0.5) * 0.12))
        })
        scene.add(stems, arms, elbows, boulders)
      }
    }
  }
  // 시가지 네온 간판(건물 앞면)
  if (course.theme === 'neon-street') {
    const signs = citySigns(course)
    instanced.push(signs)
    scene.add(signs)
  }

  // ---- 고가도로 아래 도시
  if (course.theme === 'neon-sky') {
    const blocks = cityBlocks(course, 1)
    const towerMat = m(new MeshLambertMaterial({ color: '#141228' }))
    windowShader(towerMat, 0.35)
    const towers = inst(unit, towerMat, blocks.length)
    const bands = inst(unit, m(new MeshBasicMaterial({ color: '#ffffff' })), blocks.length * 2)
    blocks.forEach((b, i) => {
      mat4.makeScale(b.half.x * 2, b.half.y * 2, b.half.z * 2).setPosition(b.center.x, b.center.y, b.center.z)
      towers.setMatrixAt(i, mat4)
      for (let k = 0; k < 2; k++) {
        mat4.makeScale(b.half.x * 2 + 0.3, k === 0 ? 0.5 : 0.18, b.half.z * 2 + 0.3).setPosition(b.center.x, b.center.y + b.half.y - 3 - k * (6 + rnd() * 20), b.center.z)
        bands.setMatrixAt(i * 2 + k, mat4)
        bands.setColorAt(i * 2 + k, new Color(b.glow).multiplyScalar(0.65))
      }
    })
    scene.add(towers, bands)
  }

  // ---- 가로등. 전구 주변에만 작은 빛무리를 더한다.
  if (theme.lamps) {
    const spots = lampSpots(course, theme.lamps.every, 1.2)
    const poles = inst(g(new CylinderGeometry(0.12, 0.16, 1, 6)), m(new MeshLambertMaterial({ color: '#2a2c36' })), spots.length)
    const heads = inst(g(new BoxGeometry(1.4, 0.25, 0.5)), m(new MeshBasicMaterial({ color: theme.lamps.color })), spots.length)
    const armsL = inst(g(new BoxGeometry(0.1, 0.1, 1.6)), m(new MeshLambertMaterial({ color: '#2a2c36' })), spots.length)
    const bases = inst(g(new BoxGeometry(0.7, 0.64, 1.95)), m(new MeshLambertMaterial({ color: '#3a3c46' })), spots.length)
    const glowMap = glowTex()
    const halos = glowMap && inst(g(new PlaneGeometry(6.4, 4.8)), m(new MeshBasicMaterial({
      map: tex(glowMap), color: theme.lamps.color, side: DoubleSide, transparent: true, blending: AdditiveBlending,
      opacity: theme.stars ? 0.54 : 0.24, depthWrite: false,
    })), spots.length)
    if (halos) {
      halos.material.forceSinglePass = true
      scene.add(halos)
    }
    const H = 7
    spots.forEach((sp, i) => {
      tmp.rotation.set(0, 0, 0)
      tmp.position.set(sp.pos.x, sp.pos.y + H / 2 - 0.5, sp.pos.z)
      tmp.scale.set(1, H, 1)
      tmp.updateMatrix()
      poles.setMatrixAt(i, tmp.matrix)
      tmp.position.set(sp.pos.x + sp.arm.x * 1.2, sp.pos.y + H - 0.4, sp.pos.z + sp.arm.z * 1.2)
      tmp.rotation.set(0, sp.yaw + Math.PI / 2, 0)
      tmp.scale.set(1, 1, 1)
      tmp.updateMatrix()
      heads.setMatrixAt(i, tmp.matrix)
      if (halos) {
        tmp.rotation.set(0, sp.yaw, 0)
        tmp.updateMatrix()
        halos.setMatrixAt(i, tmp.matrix)
      }
      tmp.position.set(sp.pos.x + sp.arm.x * 0.6, sp.pos.y + H - 0.35, sp.pos.z + sp.arm.z * 0.6)
      tmp.rotation.set(0, Math.atan2(sp.arm.x, sp.arm.z), 0)
      tmp.updateMatrix()
      armsL.setMatrixAt(i, tmp.matrix)
      // 등 받침을 다리 옆면까지 잇는다.
      tmp.position.set(sp.pos.x + sp.arm.x * 0.65, sp.pos.y - 0.33, sp.pos.z + sp.arm.z * 0.65)
      tmp.updateMatrix()
      bases.setMatrixAt(i, tmp.matrix)
    })
    scene.add(poles, heads, armsL, bases)
  }

  // ---- 차: 고른 차 모델(public/racer/cars/<id>.glb, 2026-11-29). 받기 전에는 상자 차, 못 받으면 상자 차 그대로
  type Rig = {
    root: Group
    placeholder: Group
    contact: Mesh
    mist: Mesh | null
    rear: number
    model: Object3D | null
    /** 지금 보이는(또는 받는 중인) 차와 색 */
    id: CarId | null
    paint: PaintId
    /** 반투명용(상대 차): 이 차의 재질 전부 */
    mats: Material[]
    wheels: { fl: Object3D | null; fr: Object3D | null; rl: Object3D | null; rr: Object3D | null }
    /** 배기구(차 로컬, 차 몸체 원점 기준)와 지난 프레임 월드 자리(불꽃을 프레임 사이에 고르게 뿌린다) */
    pipes: Vector3[]
    lastPipes: Vector3[] | null
    /** 배기구 끝 푸른 불꽃 심 */
    cores: Mesh[]
  }
  const placeholderBody = () => {
    const grp = new Group()
    const body = new Mesh(g(new BoxGeometry(CAR_HALF.x * 2, CAR_HALF.y * 1.2, CAR_HALF.z * 2)), m(new MeshLambertMaterial({ color: '#8a93a6' })))
    body.position.y = -0.1
    const cabin = new Mesh(g(new BoxGeometry(CAR_HALF.x * 1.6, CAR_HALF.y * 0.9, CAR_HALF.z * 0.9)), m(new MeshLambertMaterial({ color: '#1a1030' })))
    cabin.position.set(0, CAR_HALF.y * 0.5, -0.2)
    grp.add(body, cabin)
    return grp
  }
  const shadowGeo = g(new PlaneGeometry(3.5, 1))
  const shadowMat = m(new MeshBasicMaterial({ map: tex(contactMap(theme.stars)), transparent: true, depthWrite: false }))
  const coreGeo = g(new PlaneGeometry(0.85, 1.35).translate(0, 0.53, 0))
  const coreMat = m(new MeshBasicMaterial({ map: tex(exhaustMap()), transparent: true, blending: AdditiveBlending, depthWrite: false }))
  const lights = winter || theme.stars ? headlightMist(winter) : null
  if (lights) { g(lights.geo); m(lights.mat) }
  const makeRig = (): Rig => {
    const mist = lights && new Mesh(lights.geo, lights.mat)
    const root = new Group()
    const placeholder = placeholderBody()
    const contact = new Mesh(shadowGeo, shadowMat)
    contact.rotation.x = -Math.PI / 2
    contact.position.y = GROUND_Y + 0.035
    contact.scale.y = CAR_HALF.z * 3.4
    contact.renderOrder = 1
    root.add(placeholder, contact)
    scene.add(root)
    return { root, placeholder, contact, mist, rear: CAR_HALF.z, model: null, id: null, paint: 'stock', mats: [], wheels: { fl: null, fr: null, rl: null, rr: null }, pipes: [], lastPipes: null, cores: [] }
  }
  /** 배기구 자리와 푸른 심을 차에 맞춘다 */
  const placePipes = (r: Rig, id: CarId) => {
    for (const c of r.cores) r.root.remove(c)
    r.pipes = CARS[id].exhaust.map(([x, y, z]) => new Vector3(x, y + GROUND_Y, z))
    r.rear = -r.pipes[0].z
    r.contact.scale.y = r.rear * 3.4
    r.cores = r.pipes.map((p) => {
      const c = new Mesh(coreGeo, coreMat)
      c.rotation.x = -Math.PI / 2
      c.position.copy(p)
      c.renderOrder = 2
      c.visible = false
      r.root.add(c)
      return c
    })
    r.lastPipes = null
  }
  const mine = makeRig()
  const car = mine.root
  // 실제 노면 조명은 내 차 하나만 사용한다. 상대 차량 수가 바뀌어도 조명 프로그램이 유지된다.
  if (mine.mist) {
    const lamp = new SpotLight(winter ? '#ffedce' : '#deedff', winter ? 16 : 52, 32, 0.42, 0.72, 1.2)
    lamp.position.set(0, 0.62, -0.32)
    lamp.target.position.set(0, -0.19, 13)
    mine.mist.add(lamp, lamp.target)
  }

  /** 모델 재질을 장면과 같은 램버트로(가볍고 조명이 통일된다). 차에 가까이 붙는 카메라에서도 픽셀 경계를 부드럽게 */
  const lambertOf = (src: Material): MeshLambertMaterial => {
    const std = src as MeshStandardMaterial
    const mat = new MeshLambertMaterial({
      color: std.color ? std.color.clone() : new Color('#888888'),
      map: std.map ?? null,
      alphaTest: std.alphaTest || (std.map ? 0.5 : 0),
      side: DoubleSide,
    })
    if (mat.map) {
      mat.map.magFilter = LinearFilter
      mat.map.needsUpdate = true
    }
    mat.name = src.name
    return mat
  }
  // 차마다 한 번만 받는다(내 차·상대 차가 같은 원본을 복제해 쓴다)
  const trimMap = tex(plateTexture())
  const parts = new Map<CarId, { rear: BufferGeometry; wheel: BufferGeometry }>()
  const templates = new Map<CarId, Promise<Object3D>>()
  const modelGeos: BufferGeometry[] = []
  const modelTex: Texture[] = []
  const loadTemplate = (id: CarId): Promise<Object3D> => {
    let t = templates.get(id)
    if (!t) {
      t = new GLTFLoader().loadAsync(`/racer/cars/${id}.glb`).then((gltf) => {
        gltf.scene.traverse((o) => {
          const mesh = o as Mesh
          if (!mesh.isMesh) return
          modelGeos.push(mesh.geometry)
          for (const mt of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            const map = (mt as MeshStandardMaterial).map
            if (map) modelTex.push(map)
          }
        })
        // 한 메시로 된 휠과 타이어·림이 분리된 그룹이 섞여 있다. 원래 축과 치수를
        // 가벼운 빈 노드에 남기고, 차체 재도색이 끝난 뒤 공용 휠을 붙인다.
        for (const name of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
          const source = gltf.scene.getObjectByName(name)
          if (!source?.parent) continue
          const size = new Box3().setFromObject(source).getSize(new Vector3())
          const axle = new Group()
          axle.name = name
          axle.position.copy(source.position)
          const radius = size.y / 2
          axle.scale.set(Math.sign(source.position.x) * size.x / 2, radius, radius)
          source.parent.add(axle)
          source.removeFromParent()
        }
        return gltf.scene
      })
      templates.set(id, t)
    }
    return t
  }
  let disposedEarly = false
  // 칠한 텍스처: (원본 텍스처, 색)마다 한 번. 캔버스가 없으면(시험) 원본 그대로
  const painted = new Map<string, Texture>()
  const hueOf = new Map<Texture, Body | null>()
  const paintTex = (map: Texture, paint: PaintId, id: CarId): Texture => {
    if (paint === 'stock') return map
    const key = `${map.uuid}:${paint}`
    const hit = painted.get(key)
    if (hit) return hit
    const img = map.image as CanvasImageSource & { width: number; height: number } | undefined
    if (!img || typeof document === 'undefined' || !img.width) return map
    try {
      const cv = document.createElement('canvas')
      cv.width = img.width
      cv.height = img.height
      const ctx = cv.getContext('2d', { willReadFrequently: true })
      if (!ctx) return map
      ctx.drawImage(img, 0, 0)
      const data = ctx.getImageData(0, 0, cv.width, cv.height)
      if (!hueOf.has(map)) hueOf.set(map, bodyHue(data.data, id))
      const original = data.data.slice()
      repaint(data.data, paint, hueOf.get(map) ?? null)
      restoreLenses(id, data.data, original)
      ctx.putImageData(data, 0, 0)
      const t = new CanvasTexture(cv)
      t.flipY = map.flipY
      t.colorSpace = map.colorSpace
      t.wrapS = map.wrapS
      t.wrapT = map.wrapT
      t.magFilter = LinearFilter
      t.minFilter = map.minFilter
      painted.set(key, t)
      modelTex.push(t)
      return t
    } catch (e) {
      console.warn('racer: repaint failed', e)
      return map
    }
  }
  const setModel = (r: Rig, id: CarId, paint: PaintId = 'stock') => {
    if (r.id === id && r.paint === paint) return
    r.id = id
    r.paint = paint
    placePipes(r, id)
    loadTemplate(id)
      .then((template) => {
        if (disposedEarly || r.id !== id || r.paint !== paint) return
        const model = template.clone(true)
        const mats: Material[] = []
        model.traverse((o) => {
          const mesh = o as Mesh
          if (!mesh.isMesh) return
          const conv = Array.isArray(mesh.material) ? mesh.material.map(lambertOf) : lambertOf(mesh.material)
          for (const mt of Array.isArray(conv) ? conv : [conv]) {
            if (mt.map) {
              mt.map = paintTex(mt.map, paint, id)
              dressCar(mt, theme, course.theme, id, mountains?.map)
            }
            mats.push(mt)
          }
          mesh.material = conv
        })
        let kit = parts.get(id)
        if (!kit) {
          kit = { rear: g(rearTrim(id)), wheel: g(wheelGeometry(id)) }
          parts.set(id, kit)
        }
        const tyre = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
        const trim = new MeshBasicMaterial({ map: trimMap, vertexColors: true, side: DoubleSide })
        model.add(new Mesh(kit.rear, trim))
        mats.push(trim, tyre)
        model.position.y = GROUND_Y
        if (r.model) r.root.remove(r.model)
        for (const mat of r.mats) mat.dispose()
        r.root.remove(r.placeholder)
        r.root.add(model)
        r.model = model
        r.mats = mats
        const w = (n: string) => {
          const x = model.getObjectByName(n) ?? null
          if (x) {
            x.rotation.order = 'YXZ'
            x.add(new Mesh(kit.wheel, tyre))
          }
          return x
        }
        r.wheels = { fl: w('wheel_FL'), fr: w('wheel_FR'), rl: w('wheel_RL'), rr: w('wheel_RR') }
        if (winter) model.traverse((part) => { part.castShadow = part.receiveShadow = true })
        if (r.mist) {
          r.mist.position.z = r.rear - 0.12
          model.add(r.mist)
        }
        slots.find((x) => x.rig === r)?.applyFade()
      })
      .catch((e) => console.warn('racer: car model failed, using the box car', id, e))
  }

  /** 바퀴: 속도로 굴리고 앞바퀴는 조향각만큼 꺾는다 */
  const turnWheels = (r: Rig, speed: number, steer: number, dt: number) => {
    const { fl, fr, rl, rr } = r.wheels
    for (const x of [fl, fr, rl, rr]) {
      if (x) x.rotation.x = (x.rotation.x + speed * dt / x.scale.y) % (Math.PI * 2)
    }
    if (fl) fl.rotation.y = steer
    if (fr) fr.rotation.y = steer
  }

  // ---- 입자 겹: 니트로·터보 배기 불꽃(flames.ts)과 드리프트 스파크. 같은 셰이더(부드러운 점, 더하기 섞기)
  type Layer = {
    pool: ReturnType<typeof createFlames>
    geo: BufferGeometry
    mat: ShaderMaterial
    pos: Float32Array
    col: Float32Array
    size: Float32Array
    /** 입자마다 색 고르기(0~3, 스파크 단계) */
    tag: Uint8Array
  }
  const makeLayer = (max: number): Layer => {
    const geo = g(new BufferGeometry())
    const pos = new Float32Array(max * 3)
    const col = new Float32Array(max * 4)
    const size = new Float32Array(max)
    geo.setAttribute('position', new BufferAttribute(pos, 3))
    geo.setAttribute('color4', new BufferAttribute(col, 4))
    geo.setAttribute('size', new BufferAttribute(size, 1))
    const mat = m(new ShaderMaterial({
      uniforms: { scale: { value: 400 } },
      vertexShader: `attribute vec4 color4; attribute float size; uniform float scale; varying vec4 vC;
        void main() { vC = color4; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC;
        void main() { float d = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.0, 0.5, d)) * vC.a * 0.85; if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * a, a); }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }))
    const pts = new Points(geo, mat)
    pts.frustumCulled = false
    pts.renderOrder = 2
    scene.add(pts)
    return { pool: createFlames(max), geo, mat, pos, col, size, tag: new Uint8Array(max) }
  }
  const flames = makeLayer(700)
  const sparks = makeLayer(500)
  const spray = winter ? createWinterSpray() : null
  if (spray) scene.add(spray.root)
  /** 스파크 색: 단계 0 희미한 노랑, 1 파랑, 2 주황, 3 보라 */
  const SPARK_RGB: [number, number, number][] = [[1, 0.92, 0.65], [0.35, 0.72, 1], [1, 0.58, 0.12], [0.78, 0.42, 1]]
  const drawLayer = (L: Layer, dt: number, color: (t: number, tag: number) => [number, number, number, number], sizeOf: (t: number) => number) => {
    const f = L.pool
    stepFlames(f, dt)
    for (let i = 0; i < f.max; i++) {
      const life = f.life[i]
      const t = life > 0 ? f.age[i] / life : 1
      if (t >= 1) {
        L.col[i * 4 + 3] = 0
        L.size[i] = 0
        continue
      }
      L.pos[i * 3] = f.pos[i * 3]
      L.pos[i * 3 + 1] = f.pos[i * 3 + 1]
      L.pos[i * 3 + 2] = f.pos[i * 3 + 2]
      L.col.set(color(t, L.tag[i]), i * 4)
      L.size[i] = sizeOf(t)
    }
    L.geo.getAttribute('position').needsUpdate = true
    L.geo.getAttribute('color4').needsUpdate = true
    L.geo.getAttribute('size').needsUpdate = true
  }
  const emitTagged = (L: Layer, from: Vector3, to: Vector3, back: Vector3, vel: Vector3, n: number, tag: number) => {
    const h0 = L.pool.head
    emitFlames(L.pool, from, to, back, vel, n, Math.random)
    for (let k = 0; k < n; k++) L.tag[(h0 + k) % L.pool.max] = tag
  }
  const backW = new Vector3()
  const carVelW = new Vector3()
  /** 이번 프레임 배기 불꽃: 분사(니트로·터보) 중이면 배기구가 지나간 선을 따라 뿌린다 */
  const flameRig = (r: Rig, burning: boolean, vel: { x: number; y: number; z: number }) => {
    const flick = 0.75 + Math.random() * 0.5
    for (const c of r.cores) {
      c.visible = burning
      c.scale.set(1, flick, 1)
    }
    if (!burning || !r.root.visible) {
      r.lastPipes = null
      return
    }
    backW.set(0, 0, -1).applyQuaternion(r.root.quaternion)
    carVelW.set(vel.x, vel.y, vel.z)
    const now = r.pipes.map((p) => p.clone().applyMatrix4(r.root.matrixWorld))
    now.forEach((to, k) => {
      const from = r.lastPipes?.[k] ?? to
      const n = Math.min(12, 3 + Math.ceil(from.distanceTo(to) / 0.35))
      emitTagged(flames, from, to, backW, carVelW, n, 0)
    })
    r.lastPipes = now
  }
  // 드리프트 스파크: 뒷바퀴 두 자리에서 바깥·뒤로 튄다
  const REAR = [new Vector3(0.78, GROUND_Y + 0.12, -1.35), new Vector3(-0.78, GROUND_Y + 0.12, -1.35)]
  let lastRear: Vector3[] | null = null
  const sparkRig = (drift: { level: number } | null, vel: { x: number; y: number; z: number }) => {
    if (!drift) {
      lastRear = null
      return
    }
    backW.set(0, 0.25, -1).applyQuaternion(car.quaternion).normalize()
    carVelW.set(vel.x, vel.y, vel.z)
    const now = REAR.map((p) => p.clone().applyMatrix4(car.matrixWorld))
    now.forEach((to, k) => {
      const from = lastRear?.[k] ?? to
      emitTagged(sparks, from, to, backW, carVelW, drift.level > 0 ? 4 : 1, drift.level)
    })
    lastRear = now
  }
  /** 상대 차 한 칸: 모양·보간·자국·불꽃 상태 */
  const makeOppSlot = () => {
    const rig = makeRig()
    const opp = rig.root
    opp.visible = false
    const vel = { x: 0, y: 0, z: 0 }
    let nitro = false
    const lastPos = new Vector3()
    const prev = new Vector3()
    const cur = new Vector3()
    const prevQ = new Quaternion()
    const curQ = new Quaternion()
    let fresh = true
    let lastNow = 0
    /** 자국 판정용 어림: 크게 꺾으면 미끄러지는 것으로 본다(옆 미끄럼은 받지 않는다) */
    const skidState = { grounded: true, slipDeg: 0, speed: 0 }
    const track = { last: null as [Vector3, Vector3] | null, prevSpeed: 0 }
    const applyFade = () => {
      rig.contact.visible = fresh
      if (rig.mist) rig.mist.visible = fresh
      if (winter) rig.model?.traverse((part) => { part.castShadow = fresh && part !== rig.mist })
      for (const mat of rig.mats) {
        mat.transparent = !fresh
        mat.opacity = fresh ? 1 : 0.35
        mat.needsUpdate = true
      }
    }
    const set = (o: OpponentDraw | null, alpha: number) => {
      if (!o) {
        opp.visible = false
        return
      }
      opp.visible = true
      const a = Math.min(1, Math.max(0, alpha))
      prev.set(o.prev.pos.x, o.prev.pos.y, o.prev.pos.z)
      cur.set(o.pose.pos.x, o.pose.pos.y, o.pose.pos.z)
      prevQ.set(o.prev.quat.x, o.prev.quat.y, o.prev.quat.z, o.prev.quat.w)
      curQ.set(o.pose.quat.x, o.pose.quat.y, o.pose.quat.z, o.pose.quat.w)
      lastPos.copy(opp.position)
      opp.position.lerpVectors(prev, cur, a)
      opp.quaternion.slerpQuaternions(prevQ, curQ, a)
      const now = performance.now()
      const dt = lastNow === 0 ? 1 / 60 : Math.min(0.1, (now - lastNow) / 1000)
      lastNow = now
      vel.x = (opp.position.x - lastPos.x) / dt
      vel.y = (opp.position.y - lastPos.y) / dt
      vel.z = (opp.position.z - lastPos.z) / dt
      nitro = o.nitro === true
      turnWheels(rig, o.speed ?? 0, o.steer ?? 0, dt)
      skidState.speed = o.speed ?? 0
      skidState.slipDeg = Math.abs(o.steer ?? 0) > 0.35 ? 20 : 0
      skidState.grounded = o.fresh
      if (fresh !== o.fresh) {
        fresh = o.fresh
        applyFade()
      }
    }
    return { rig, opp, vel, skidState, track, applyFade, set, nitro: () => nitro }
  }
  const slots = Array.from({ length: OPP_MAX }, makeOppSlot)
  const itemsLayer = createItemsLayer(scene, g, m)
  let itemsDraw: ItemsDraw | null = null
  let itemMarks: CarMark[] = []
  const spins = Array.from({ length: OPP_MAX + 1 }, () => 0)

  // ---- 타이어 자국: 뒷바퀴 두 개 자리에 짧은 띠를 이어 붙인다(고리 버퍼, 오래된 것부터 덮어쓴다)
  const SKID_MAX = 900
  const skidPos = new Float32Array(SKID_MAX * 4 * 3)
  const skidIdx = new Uint32Array(SKID_MAX * 6)
  for (let i = 0; i < SKID_MAX; i++) skidIdx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6)
  const skidGeo = g(new BufferGeometry())
  skidGeo.setAttribute('position', new BufferAttribute(skidPos, 3))
  skidGeo.setIndex(new BufferAttribute(skidIdx, 1))
  skidGeo.setDrawRange(0, 0)
  const skidMesh = new Mesh(skidGeo, m(new MeshBasicMaterial({ color: winter ? '#425072' : '#0b0b0e', transparent: true, opacity: winter ? 0.30 : 0.55, depthWrite: false, side: DoubleSide })))
  skidMesh.frustumCulled = false
  skidMesh.renderOrder = 1
  scene.add(skidMesh)
  let skidHead = 0
  let skidCount = 0
  type SkidTrack = { last: [Vector3, Vector3] | null; prevSpeed: number }
  const myTrack: SkidTrack = { last: null, prevSpeed: 0 }
  const rearL = new Vector3()
  const rearR = new Vector3()
  const SKID_HALF_W = 0.13
  /** 차 자세(root)와 상태로 이번 프레임 자국을 더한다 */
  const skid = (t: SkidTrack, root: Object3D, st: { grounded: boolean; slipDeg: number; speed: number }, dt: number) => {
    const decel = dt > 0 ? (t.prevSpeed - Math.abs(st.speed)) / dt : 0
    t.prevSpeed = Math.abs(st.speed)
    if (winter ? !st.grounded || Math.abs(st.speed) < 1.5 : !shouldSkid({ ...st, decel })) {
      t.last = null
      return
    }
    rearL.set(0.74, GROUND_Y + 0.04, -1.3).applyMatrix4(root.matrixWorld)
    rearR.set(-0.74, GROUND_Y + 0.04, -1.3).applyMatrix4(root.matrixWorld)
    if (t.last && t.last[0].distanceToSquared(rearL) < 9) {
      for (const [a, b] of [[t.last[0], rearL], [t.last[1], rearR]] as const) {
        const dx = b.x - a.x
        const dz = b.z - a.z
        const l = Math.hypot(dx, dz) || 1
        const ox = (-dz / l) * SKID_HALF_W
        const oz = (dx / l) * SKID_HALF_W
        skidPos.set([a.x + ox, a.y, a.z + oz, a.x - ox, a.y, a.z - oz, b.x + ox, b.y, b.z + oz, b.x - ox, b.y, b.z - oz], skidHead * 12)
        skidHead = (skidHead + 1) % SKID_MAX
        skidCount = Math.min(SKID_MAX, skidCount + 1)
      }
      skidGeo.getAttribute('position').needsUpdate = true
      skidGeo.setDrawRange(0, skidCount * 6)
    }
    t.last = [rearL.clone(), rearR.clone()]
  }

  // ---- 그리기: 직전 '틱' 자세(snap.prev)와 지금 틱 사이를 보간한다.
  // 직전 '프레임' 자세와 섞으면 한 프레임에 0틱·2틱이 번갈아 돌 때 차가 멈췄다 튀어 끊겨 보인다.
  const prevPos = new Vector3()
  const curPos = new Vector3()
  const prevQ = new Quaternion()
  const curQ = new Quaternion()
  let cam: CamPose | null = null
  const lastCarPos = new Vector3()
  let lastNow = 0
  /** 부딪힘 흔들림 트라우마(0..1, 그리기 전용) */
  let trauma = 0

  function draw(snap: RaceSnapshot, alpha: number): void {
    const s = snap.car
    const p = snap.prev ?? { pos: s.pos, quat: s.quat }
    prevPos.set(p.pos.x, p.pos.y, p.pos.z)
    prevQ.set(p.quat.x, p.quat.y, p.quat.z, p.quat.w)
    curPos.set(s.pos.x, s.pos.y, s.pos.z)
    curQ.set(s.quat.x, s.quat.y, s.quat.z, s.quat.w)
    const a = Math.min(1, Math.max(0, alpha))
    car.position.lerpVectors(prevPos, curPos, a)
    car.quaternion.slerpQuaternions(prevQ, curQ, a)
    const now = performance.now()
    const dt = lastNow === 0 ? 1 / 60 : Math.min(0.1, (now - lastNow) / 1000)
    lastNow = now
    mine.contact.visible = s.grounded
    turnWheels(mine, s.speed, s.steer ?? 0, dt)
    // 드리프트 시작 점프는 그림만(물리 차체는 땅에 붙어 있다): 처음 0.25초 동안 모델만 살짝 떴다 내려앉는다. 그림자는 땅에 남는다
    const hopT = s.drift?.t ?? Infinity
    const hop = hopT < HOP_SEC ? HOP_HEIGHT * Math.sin((Math.PI * hopT) / HOP_SEC) : 0
    mine.contact.rotation.z = spins[0]
    if (mine.model) { mine.model.position.y = GROUND_Y + hop; mine.model.rotation.y = spins[0] }
    else mine.placeholder.position.y = hop
    car.updateMatrixWorld()
    skid(myTrack, car, s, dt)
    if (s.grounded) spray?.emit(car, s.speed, s.slipDeg ?? 0, dt, 0)
    flameRig(mine, snap.nitro.burning || s.boost === true, s.vel)
    sparkRig(s.drift ?? null, s.vel)
    slots.forEach(({ rig }, i) => {
      rig.contact.rotation.z = spins[i + 1]
      if (rig.model) rig.model.rotation.y = spins[i + 1]
      const st = slots[i].skidState
      if (rig.root.visible && st.grounded) spray?.emit(rig.root, st.speed, st.slipDeg, dt, i + 1)
    })
    for (const x of slots) {
      if (x.opp.visible) {
        x.opp.updateMatrixWorld()
        skid(x.track, x.opp, x.skidState, dt)
      }
      flameRig(x.rig, x.opp.visible && x.nitro(), x.vel)
    }
    itemsLayer.update(itemsDraw, itemMarks, now / 1000, camera.quaternion)
    OB.beacon.emissiveIntensity = 0.3 + 1.4 * (Math.sin(now / 160) > 0 ? 1 : 0)
    drawLayer(flames, dt, (t) => flameColor(t), (t) => 0.8 * flameSize(t))
    drawLayer(sparks, dt, (t, tag) => {
      const c = SPARK_RGB[tag] ?? SPARK_RGB[0]
      return [c[0], c[1], c[2], (1 - t) * (tag > 0 ? 1 : 0.5)]
    }, (t) => (0.32 - 0.2 * t))
    // 복귀(순간이동)면 카메라를 끌고 오지 않고 바로 뒤에 둔다. 최고속 120m/s × 프레임 0.1초 = 12m라 25m면 순간이동이다
    if (lastCarPos.distanceTo(car.position) > 25) cam = null
    lastCarPos.copy(car.position)
    cam = chaseCamera(cam, { pos: car.position, quat: car.quaternion, vel: s.vel }, dt)
    const view = frameCar(cam, car, mine.rear, camera.aspect, spins[0] !== 0)
    camera.position.set(view.pos.x, view.pos.y, view.pos.z)
    camera.lookAt(view.look.x, view.look.y, view.look.z)
    // 부딪힘 흔들림: 카메라 기준으로만 옮기고 기울인다(cam 상태·차는 그대로라 다음 프레임에 제자리)
    trauma = decayTrauma(trauma, dt)
    if (trauma > 0) {
      const sh = shakeOffset(trauma, now / 1000)
      camera.translateX(sh.x)
      camera.translateY(sh.y)
      camera.rotateZ(sh.roll)
    }
    const fov = cam.fov
    sky.position.copy(camera.position)
    if (winter) {
      // 고정된 빛의 방향을 유지하면서 그림자 범위만 앞쪽으로 옮긴다.
      camera.getWorldDirection(sun.target.position).multiplyScalar(24).add(car.position)
      sun.target.position.y = 0
      sun.position.copy(sun.target.position).add(sunOffset)
    }
    skyDecor?.update(camera.position, now / 1000)
    floorTime.value = (now / 1000) % 1000
    if (stars) stars.position.copy(camera.position)
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    // 고해상도 기기에서 축소된 렌더 타깃과 속도에 따라 달라지는 시야각을 함께 반영한다.
    const px = lens.height * 0.5 / Math.tan(camera.fov * Math.PI / 360)
    flames.mat.uniforms.scale.value = px
    sparks.mat.uniforms.scale.value = px
    spray?.update(dt, px)
    if (winter) renderer.shadowMap.needsUpdate = true
    mirror?.render(renderer, scene, camera, sky, floor, pavement)
    lens.render(renderer, scene, camera, car.position, s.speed)
  }

  function resize(w: number, h: number, dpr: number): void {
    renderer.setPixelRatio(Math.min(dpr || 1, MAX_DPR))
    renderer.setSize(w, h, false)
    camera.aspect = w / Math.max(1, h)
    lens.resize(canvas.width, canvas.height)
    mirror?.resize(camera.aspect)
    camera.updateProjectionMatrix()
  }

  let disposed = false
  function dispose(): void {
    if (disposed) return
    disposed = true
    disposedEarly = true
    for (const mat of mine.mats) mat.dispose()
    for (const slot of slots) for (const mat of slot.rig.mats) mat.dispose()
    for (const x of modelGeos) x.dispose()
    for (const x of modelTex) x.dispose()
    for (const x of instanced) x.dispose()
    for (const x of geometries) x.dispose()
    for (const x of materials) x.dispose()
    for (const x of textures) x.dispose()
    checker.tex.dispose()
    skyDecor?.dispose()
    mountains?.dispose()
    forest?.dispose()
    spray?.dispose()
    sun.shadow.dispose()
    mirror?.dispose()
    lens.dispose()
    renderer.dispose()
  }

  return {
    draw,
    bump: (dv) => { trauma = Math.min(1, trauma + bumpTrauma(dv)) },
    setOpponent: (i, o, alpha) => slots[i]?.set(o, alpha),
    labelAt: (i) => {
      const x = slots[i]
      if (!x || !x.opp.visible) return null
      const p = new Vector3(x.opp.position.x, x.opp.position.y + 2.1, x.opp.position.z)
      const dist = p.distanceTo(camera.position)
      p.project(camera)
      if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1) return null
      return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, dist }
    },
    setItems: (d, marks) => { itemsDraw = d; itemMarks = marks },
    setSpin: (i, angle) => { if (i >= 0 && i < spins.length) spins[i] = angle },
    setCarModel: (id, paint) => setModel(mine, id, paint),
    setOpponentModel: (i, id, paint) => { const x = slots[i]; if (x) setModel(x.rig, id, paint) },
    resize,
    dispose,
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 셰이더에 월드 위치·월드 법선을 넘긴다(인스턴스 행렬 포함) */
function worldVaryings(sh: WebGLProgramParametersWithUniforms): void {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nvarying vec3 vWn;\nvarying float vAoH;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
  vec4 wpX = vec4(transformed, 1.0);
  vec3 wnX = objectNormal;
  vAoH = 100.0;
  #ifdef USE_INSTANCING
    wpX = instanceMatrix * wpX;
    wnX = mat3(instanceMatrix) * wnX;
    vAoH = (position.y + 0.5) * length(instanceMatrix[1].xyz);
  #endif
  vWp = (modelMatrix * wpX).xyz;
  vWn = normalize(mat3(modelMatrix) * wnX);`,
    )
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <common>',
    `#include <common>
varying vec3 vWp;
varying vec3 vWn;
varying float vAoH;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash2(vec2(i, 0.5)), hash2(vec2(i + 1.0, 0.5)), f); }`,
  )
}

/** 바위 지층: 높이에 따른 줄무늬 + 면마다 얼룩 */
function strataShader(mat: MeshLambertMaterial): void {
  mat.customProgramCacheKey = () => 'strata'
  mat.onBeforeCompile = (sh) => {
    worldVaryings(sh)
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  float band = floor(vWp.y * 0.55);
  float k = 0.74 + 0.3 * hash2(vec2(band, 1.3)) + 0.06 * sin(vWp.y * 2.3 + (vWp.x + vWp.z) * 0.15);
  float speck = hash2(floor(vWp.xz * 1.7) + floor(vWp.y * 1.7)) * 0.08;
  diffuseColor.rgb *= k - speck;
  if (vWn.y > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb * 1.08, vec3(0.86, 0.66, 0.45), 0.35);
  else {
    float u = abs(vWn.x) > 0.5 ? vWp.z : vWp.x;
    float groove = vn1(u * 0.45 + floor(vWp.y * 0.12) * 3.7);
    float crack = smoothstep(0.82, 0.95, vn1(u * 1.7 + 11.0));
    diffuseColor.rgb *= (0.78 + 0.34 * groove) * (1.0 - 0.35 * crack);
  }
  diffuseColor.rgb *= 0.6 + 0.4 * smoothstep(0.0, 9.0, vAoH);`,
    )
  }
}

/** 8×2 체커 텍스처(현수막) + 도로 줄용 반복 재질 */
function checkerTexture(): { tex: DataTexture; mat: MeshBasicMaterial; lineMat: (repeatX: number) => MeshBasicMaterial } {
  const W = 8
  const H = 2
  const data = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = (x + y) % 2 ? 240 : 18
    data.set([v, v, v, 255], (y * W + x) * 4)
  }
  const tex = new DataTexture(data, W, H)
  tex.magFilter = NearestFilter
  tex.minFilter = NearestFilter
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.needsUpdate = true
  const mat = new MeshBasicMaterial({ map: tex })
  const lineMat = (rx: number) => {
    const t = tex.clone()
    t.repeat.set(Math.max(1, Math.round(rx)) / 4, 1)
    t.needsUpdate = true
    const lm = new MeshBasicMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2 })
    lm.addEventListener('dispose', () => t.dispose())
    return lm
  }
  return { tex, mat, lineMat }
}
