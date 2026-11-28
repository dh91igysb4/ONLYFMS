// 레이스 3D 장면 (레이싱 설계 §5.4·§5.5): 네온 밤 도시 위 고가 도로, 내 차, 추격 카메라.
// 테스트하지 않는 얇은 그리기 계층이다. 계산(카메라·건물 배치)은 camera.ts·city.ts에 있다.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Fog,
  DirectionalLight, Group, HemisphereLight, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CAR_HALF } from '../constants.ts'
import { buildRoad } from '../course/road.ts'
import type { Course } from '../course/types.ts'
import { quatYPR } from '../physics/world.ts'
import type { Pose, RaceSnapshot } from '../race.ts'
import { chaseCamera, type CamPose } from './camera.ts'
import { cityBlocks } from './city.ts'

/**
 * 상대 차(온라인 대국). prev → pose를 alpha로 보간한다. fresh가 아니면(소식 끊김) 반투명.
 * speed(앞 방향 m/s)·steer(앞바퀴 각, 왼쪽 +)는 바퀴 그리기용 어림값
 */
export type OpponentDraw = { pose: Pose; prev: Pose; fresh: boolean; speed?: number; steer?: number }

export type Scene3D = {
  draw(snap: RaceSnapshot, alpha: number): void
  /** 다음 draw에 그릴 상대 차. null이면 숨김 */
  setOpponent(o: OpponentDraw | null, alpha: number): void
  /** 내 차 색(#rrggbb) */
  setCarColor(hex: string): void
  /** 상대 차 색(#rrggbb) */
  setOpponentColor(hex: string): void
  resize(w: number, h: number, dpr: number): void
  dispose(): void
}

const BG = '#07041a'
const MAX_DPR = 2
const FOG_NEAR = 80
const FOG_FAR = 650
/** GT-R 모델(scripts/racer-car/build_car.py가 만든다) */
const CAR_MODEL_URL = '/racer/car.glb'
/** 차 몸체 원점에서 본 땅 높이(m): 바퀴 고정점 -0.3, 늘어진 서스펜션·바퀴 반지름을 뺀 어림값 */
const GROUND_Y = -0.9
/** 모델 바퀴 반지름(m, 굴리는 속도) */
const WHEEL_RADIUS_VIS = 0.325

export function createScene(canvas: HTMLCanvasElement, course: Course): Scene3D {
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true })
  } catch {
    throw new Error('webgl')
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR))
  renderer.setClearColor(BG)
  const scene = new Scene()
  scene.background = new Color(BG)
  scene.fog = new Fog(BG, FOG_NEAR, FOG_FAR)
  const camera = new PerspectiveCamera(65, 1, 0.1, FOG_FAR + 50)
  scene.add(new HemisphereLight('#b9a8ff', '#120a2a', 1.1))
  // 달빛 한 줄기: 차 면에 음영이 생겨 모양이 읽힌다
  const moon = new DirectionalLight('#d8d2ff', 1.1)
  moon.position.set(-0.4, 1, 0.3)
  scene.add(moon)

  const geometries: BufferGeometry[] = []
  const materials: Material[] = []
  const g = <T extends BufferGeometry>(x: T) => (geometries.push(x), x)
  const m = <T extends Material>(x: T) => (materials.push(x), x)

  // ---- 도로·벽
  const road = buildRoad(course)
  const roadGeo = g(new BufferGeometry())
  roadGeo.setAttribute('position', new BufferAttribute(road.positions, 3))
  roadGeo.setIndex(new BufferAttribute(road.indices, 1))
  roadGeo.computeVertexNormals()
  scene.add(new Mesh(roadGeo, m(new MeshLambertMaterial({ color: '#2b2d3a' }))))
  if (road.walls.indices.length > 0) {
    const wallGeo = g(new BufferGeometry())
    wallGeo.setAttribute('position', new BufferAttribute(road.walls.positions, 3))
    wallGeo.setIndex(new BufferAttribute(road.walls.indices, 1))
    scene.add(new Mesh(wallGeo, m(new MeshBasicMaterial({ color: '#ffd23f', side: DoubleSide }))))
  }
  // 차선: 중심선 점선
  const dash = g(new PlaneGeometry(0.25, 3))
  const dashMat = m(new MeshBasicMaterial({ color: '#d9d9e6' }))
  const dashes = new InstancedMesh(dash, dashMat, Math.ceil(course.centerline.length / 3))
  const tmp = new Object3D()
  let dn = 0
  for (let i = 0; i + 1 < course.centerline.length; i += 3) {
    const p = course.centerline[i]
    const q = course.centerline[i + 1]
    tmp.position.set(p.x, p.y + 0.03, p.z)
    tmp.rotation.set(0, Math.atan2(q.x - p.x, q.z - p.z), 0)
    tmp.rotateX(-Math.PI / 2)
    tmp.updateMatrix()
    dashes.setMatrixAt(dn++, tmp.matrix)
  }
  dashes.count = dn
  scene.add(dashes)

  // ---- 점프대·착지대
  const rampMat = m(new MeshLambertMaterial({ color: '#ff2bd6', emissive: '#5a0a4c' }))
  const platMat = m(new MeshLambertMaterial({ color: '#3a3d52' }))
  for (const b of course.boxes) {
    const mesh = new Mesh(g(new BoxGeometry(b.half.x * 2, b.half.y * 2, b.half.z * 2)), b.kind === 'platform' || (b.kind === 'shortcut' && b.half.z > 10) ? platMat : rampMat)
    const q = quatYPR(b.rot.yaw, b.rot.pitch, b.rot.roll)
    mesh.position.set(b.center.x, b.center.y, b.center.z)
    mesh.quaternion.set(q.x, q.y, q.z, q.w)
    scene.add(mesh)
  }

  // ---- 도시: 어두운 상자 + 위쪽 발광 띠
  const blocks = cityBlocks(course, 1)
  const unit = g(new BoxGeometry(1, 1, 1))
  const towers = new InstancedMesh(unit, m(new MeshLambertMaterial({ color: '#141228' })), blocks.length)
  const bands = new InstancedMesh(unit, m(new MeshBasicMaterial({ color: '#ffffff' })), blocks.length)
  const mat4 = new Matrix4()
  blocks.forEach((b, i) => {
    mat4.makeScale(b.half.x * 2, b.half.y * 2, b.half.z * 2).setPosition(b.center.x, b.center.y, b.center.z)
    towers.setMatrixAt(i, mat4)
    mat4.makeScale(b.half.x * 2 + 0.3, 1.2, b.half.z * 2 + 0.3).setPosition(b.center.x, b.center.y + b.half.y - 3, b.center.z)
    bands.setMatrixAt(i, mat4)
    bands.setColorAt(i, new Color(b.glow))
  })
  scene.add(towers, bands)

  // ---- 차: 처음엔 상자 차로 그리고, GT-R 모델(public/racer/car.glb)을 받으면 바꾼다. 못 받으면 상자 차 그대로
  type Rig = {
    root: Group
    placeholder: Group
    paint: MeshLambertMaterial[]
    /** 반투명용(상대 차): 이 차의 재질 전부 */
    mats: MeshLambertMaterial[]
    wheels: { fl: Object3D | null; fr: Object3D | null; rl: Object3D | null; rr: Object3D | null }
    spin: number
    color: string
  }
  const placeholderBody = (color: string) => {
    const grp = new Group()
    const paint = m(new MeshLambertMaterial({ color }))
    const body = new Mesh(g(new BoxGeometry(CAR_HALF.x * 2, CAR_HALF.y * 1.2, CAR_HALF.z * 2)), paint)
    body.position.y = -0.1
    const cabin = new Mesh(g(new BoxGeometry(CAR_HALF.x * 1.6, CAR_HALF.y * 0.9, CAR_HALF.z * 0.9)), m(new MeshLambertMaterial({ color: '#1a1030' })))
    cabin.position.set(0, CAR_HALF.y * 0.5, -0.2)
    grp.add(body, cabin)
    const wheelGeo = g(new CylinderGeometry(0.35, 0.35, 0.3, 14))
    const wheelMat = m(new MeshLambertMaterial({ color: '#0b0b10' }))
    for (const [x, z] of [[0.95, 1.45], [-0.95, 1.45], [0.95, -1.45], [-0.95, -1.45]]) {
      const w = new Mesh(wheelGeo, wheelMat)
      w.rotation.z = Math.PI / 2
      w.position.set(x, -0.5, z)
      grp.add(w)
    }
    return { grp, paint }
  }
  const makeRig = (color: string): Rig => {
    const root = new Group()
    const ph = placeholderBody(color)
    root.add(ph.grp)
    const glow = new Mesh(g(new PlaneGeometry(CAR_HALF.x * 2.4, CAR_HALF.z * 2.2)), m(new MeshBasicMaterial({ color: '#22e4ff', transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false })))
    glow.rotation.x = -Math.PI / 2
    glow.position.y = GROUND_Y + 0.03
    root.add(glow)
    scene.add(root)
    return { root, placeholder: ph.grp, paint: [ph.paint], mats: [ph.paint], wheels: { fl: null, fr: null, rl: null, rr: null }, spin: 0, color }
  }
  const mine = makeRig('#d7263d')
  const car = mine.root
  const flameMat = m(new MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }))
  const flames: Mesh[] = []
  for (const x of [0.5, -0.5]) {
    const f = new Mesh(g(new ConeGeometry(0.22, 1.4, 10)), flameMat)
    f.rotation.x = -Math.PI / 2
    f.position.set(x, GROUND_Y + 0.45, -CAR_HALF.z - 0.7)
    car.add(f)
    flames.push(f)
  }
  const other = makeRig('#8a93a6')
  const opp = other.root
  opp.visible = false

  const paintRig = (r: Rig, color: string) => {
    r.color = color
    for (const mat of r.paint) mat.color.set(color)
  }

  /** 모델 재질을 장면과 같은 램버트로(가볍고 조명이 통일된다). 꼬리등·전조등은 조금 스스로 빛나게 */
  const lambertOf = (src: Material): MeshLambertMaterial => {
    const std = src as MeshStandardMaterial
    const mat = new MeshLambertMaterial({
      color: std.color ? std.color.clone() : new Color('#888888'),
      transparent: std.transparent,
      opacity: std.opacity,
      side: DoubleSide,
    })
    mat.name = src.name
    if (/^r[lr]33$/.test(src.name)) mat.emissive.set('#5a0008')
    if (/^sig33F/.test(src.name)) mat.emissive.set('#3a3a3a')
    // 금속(크롬) 재질은 환경 반사가 없으면 검게 보이므로 밝은 회색으로
    if (std.metalness > 0.9 && std.color && std.color.getHSL({ h: 0, s: 0, l: 0 }).l > 0.5) mat.color.set('#c9ced8')
    return mat
  }
  const modelGeos: BufferGeometry[] = []
  const attachModel = (r: Rig, template: Object3D) => {
    const model = template.clone(true)
    const paint: MeshLambertMaterial[] = []
    const mats: MeshLambertMaterial[] = []
    model.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const mat = lambertOf(mesh.material as Material)
      materials.push(mat)
      mats.push(mat)
      if (mat.name === 'paint') paint.push(mat)
      mesh.material = mat
    })
    model.position.y = GROUND_Y
    r.root.remove(r.placeholder)
    r.root.add(model)
    r.paint = paint
    r.mats = mats
    const w = (n: string) => {
      const x = model.getObjectByName(n) ?? null
      if (x) x.rotation.order = 'YXZ'
      return x
    }
    r.wheels = { fl: w('wheel_FL'), fr: w('wheel_FR'), rl: w('wheel_RL'), rr: w('wheel_RR') }
    paintRig(r, r.color)
    if (r === other) applyFade()
  }
  let disposedEarly = false
  new GLTFLoader()
    .loadAsync(CAR_MODEL_URL)
    .then((gltf) => {
      if (disposedEarly) return
      gltf.scene.traverse((o) => {
        const mesh = o as Mesh
        if (mesh.isMesh) modelGeos.push(mesh.geometry)
      })
      attachModel(mine, gltf.scene)
      attachModel(other, gltf.scene)
      // 원본 재질은 쓰지 않는다
      gltf.scene.traverse((o) => {
        const mesh = o as Mesh
        if (mesh.isMesh) (mesh.material as Material).dispose()
      })
    })
    .catch((e) => console.warn('racer: car model failed, using the box car', e))

  /** 바퀴: 속도로 굴리고 앞바퀴는 조향각만큼 꺾는다 */
  const turnWheels = (r: Rig, speed: number, steer: number, dt: number) => {
    const { fl, fr, rl, rr } = r.wheels
    if (!fl) return
    r.spin = (r.spin + (speed * dt) / WHEEL_RADIUS_VIS) % (Math.PI * 2)
    for (const x of [fl, fr, rl, rr]) if (x) x.rotation.x = r.spin
    if (fl) fl.rotation.y = steer
    if (fr) fr.rotation.y = steer
  }

  const oppPrev = new Vector3()
  const oppCur = new Vector3()
  const oppPrevQ = new Quaternion()
  const oppCurQ = new Quaternion()
  let oppFresh = true
  let oppLastNow = 0
  const applyFade = () => {
    for (const mat of other.mats) {
      mat.transparent = !oppFresh || mat.opacity < 0.99
      if (!oppFresh) mat.opacity = Math.min(mat.opacity, 0.35)
      else if (mat.name !== 'glass') mat.opacity = 1
      mat.needsUpdate = true
    }
  }

  function setOpponent(o: OpponentDraw | null, alpha: number): void {
    if (!o) {
      opp.visible = false
      return
    }
    opp.visible = true
    const a = Math.min(1, Math.max(0, alpha))
    oppPrev.set(o.prev.pos.x, o.prev.pos.y, o.prev.pos.z)
    oppCur.set(o.pose.pos.x, o.pose.pos.y, o.pose.pos.z)
    oppPrevQ.set(o.prev.quat.x, o.prev.quat.y, o.prev.quat.z, o.prev.quat.w)
    oppCurQ.set(o.pose.quat.x, o.pose.quat.y, o.pose.quat.z, o.pose.quat.w)
    opp.position.lerpVectors(oppPrev, oppCur, a)
    opp.quaternion.slerpQuaternions(oppPrevQ, oppCurQ, a)
    const now = performance.now()
    const dt = oppLastNow === 0 ? 1 / 60 : Math.min(0.1, (now - oppLastNow) / 1000)
    oppLastNow = now
    turnWheels(other, o.speed ?? 0, o.steer ?? 0, dt)
    if (oppFresh !== o.fresh) {
      oppFresh = o.fresh
      applyFade()
    }
  }

  // ---- 그리기: 직전 '틱' 자세(snap.prev)와 지금 틱 사이를 보간한다.
  // 직전 '프레임' 자세와 섞으면 한 프레임에 0틱·2틱이 번갈아 돌 때 차가 멈췄다 튀어 끊겨 보인다.
  const prevPos = new Vector3()
  const curPos = new Vector3()
  const prevQ = new Quaternion()
  const curQ = new Quaternion()
  let cam: CamPose | null = null
  let lastNow = 0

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
    const flick = 0.8 + Math.random() * 0.4
    for (const f of flames) {
      f.visible = snap.nitro.burning
      f.scale.set(1, flick, 1)
    }
    const now = performance.now()
    const dt = lastNow === 0 ? 1 / 60 : Math.min(0.1, (now - lastNow) / 1000)
    lastNow = now
    turnWheels(mine, s.speed, s.steer ?? 0, dt)
    cam = chaseCamera(cam, { pos: car.position, quat: car.quaternion, vel: s.vel }, dt)
    camera.position.set(cam.pos.x, cam.pos.y, cam.pos.z)
    camera.lookAt(cam.look.x, cam.look.y, cam.look.z)
    if (Math.abs(camera.fov - cam.fov) > 0.05) {
      camera.fov = cam.fov
      camera.updateProjectionMatrix()
    }
    renderer.render(scene, camera)
  }

  function resize(w: number, h: number, dpr: number): void {
    renderer.setPixelRatio(Math.min(dpr || 1, MAX_DPR))
    renderer.setSize(w, h, false)
    camera.aspect = w / Math.max(1, h)
    camera.updateProjectionMatrix()
  }

  let disposed = false
  function dispose(): void {
    if (disposed) return
    disposed = true
    disposedEarly = true
    for (const x of modelGeos) x.dispose()
    dashes.dispose()
    towers.dispose()
    bands.dispose()
    for (const x of geometries) x.dispose()
    for (const x of materials) x.dispose()
    renderer.dispose()
  }

  return {
    draw,
    setOpponent,
    setCarColor: (hex) => paintRig(mine, hex),
    setOpponentColor: (hex) => paintRig(other, hex),
    resize,
    dispose,
  }
}
