// 레이스 3D 장면 (레이싱 설계 §5.4·§5.5): 네온 밤 도시 위 고가 도로, 내 차, 추격 카메라.
// 테스트하지 않는 얇은 그리기 계층이다. 계산(카메라·건물 배치)은 camera.ts·city.ts에 있다.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Quaternion,
  Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CAR_HALF } from '../constants.ts'
import { buildRoad, sideAt } from '../course/road.ts'
import type { Course } from '../course/types.ts'
import { quatYPR } from '../physics/world.ts'
import type { Pose, RaceSnapshot } from '../race.ts'
import { chaseCamera, type CamPose } from './camera.ts'
import { cityBlocks } from './city.ts'
import { lampSpots, shouldSkid, signSpots } from './props.ts'
import { THEMES } from './themes.ts'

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

const MAX_DPR = 2
/** 니트로 중 더 넓히는 시야각(도) */
const NITRO_FOV = 8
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
  const theme = THEMES[course.theme] ?? THEMES['neon-sky']
  const far = theme.fog[1]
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

  const geometries: BufferGeometry[] = []
  const materials: Material[] = []
  const instanced: InstancedMesh[] = []
  const g = <T extends BufferGeometry>(x: T) => (geometries.push(x), x)
  const m = <T extends Material>(x: T) => (materials.push(x), x)
  const inst = (geo: BufferGeometry, mat: Material, n: number) => {
    const x = new InstancedMesh(geo, mat, Math.max(1, n))
    instanced.push(x)
    x.count = n
    return x
  }
  const tmp = new Object3D()
  const mat4 = new Matrix4()
  const rnd = mulberry32(17)

  // ---- 하늘: 위→지평선 그라데이션 구(카메라를 따라간다), 밤 맵은 별
  const skyGeo = g(new SphereGeometry(far * 0.92, 24, 12))
  {
    const top = new Color(theme.sky[0])
    const hor = new Color(theme.sky[1])
    const pos = skyGeo.getAttribute('position')
    const col = new Float32Array(pos.count * 3)
    const c = new Color()
    for (let i = 0; i < pos.count; i++) {
      const k = Math.max(0, Math.min(1, pos.getY(i) / (far * 0.92) * 1.6))
      c.copy(hor).lerp(top, k)
      col.set([c.r, c.g, c.b], i * 3)
    }
    skyGeo.setAttribute('color', new BufferAttribute(col, 3))
  }
  const sky = new Mesh(skyGeo, m(new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false })))
  sky.renderOrder = -1
  scene.add(sky)
  let stars: Points | null = null
  if (theme.stars) {
    const n = 700
    const sp = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const az = rnd() * Math.PI * 2
      const el = 0.12 + rnd() * 1.3
      const r = far * 0.85
      sp.set([Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r], i * 3)
    }
    const sg = g(new BufferGeometry())
    sg.setAttribute('position', new BufferAttribute(sp, 3))
    stars = new Points(sg, m(new PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })))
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
  const floor = new Mesh(g(new PlaneGeometry(4000, 4000)), m(new MeshLambertMaterial({ color: theme.floor.color })))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(cx, minY - theme.floor.drop, cz)
  scene.add(floor)

  // ---- 도로·벽·차선
  const road = buildRoad(course)
  const roadGeo = g(new BufferGeometry())
  roadGeo.setAttribute('position', new BufferAttribute(road.positions, 3))
  roadGeo.setIndex(new BufferAttribute(road.indices, 1))
  roadGeo.computeVertexNormals()
  scene.add(new Mesh(roadGeo, m(new MeshLambertMaterial({ color: theme.road }))))
  if (road.walls.indices.length > 0) {
    const wallGeo = g(new BufferGeometry())
    wallGeo.setAttribute('position', new BufferAttribute(road.walls.positions, 3))
    wallGeo.setIndex(new BufferAttribute(road.walls.indices, 1))
    wallGeo.computeVertexNormals()
    const wallMat = theme.wall.glow
      ? new MeshBasicMaterial({ color: theme.wall.color, side: DoubleSide })
      : new MeshLambertMaterial({ color: theme.wall.color, side: DoubleSide })
    scene.add(new Mesh(wallGeo, m(wallMat)))
  }
  // 가장자리 실선: 도로 양쪽 안쪽 0.5m에 얇은 띠
  scene.add(new Mesh(edgeStrips(course, g), m(new MeshBasicMaterial({ color: theme.edge, side: DoubleSide }))))
  // 중심선 점선
  const dash = g(new PlaneGeometry(0.25, 3))
  const dashes = inst(dash, m(new MeshBasicMaterial({ color: theme.lane })), Math.ceil(course.centerline.length / 3))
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
  const rampMat = m(new MeshLambertMaterial({ color: theme.stars ? '#ff2bd6' : '#e8642c', emissive: theme.stars ? '#5a0a4c' : '#3a1206' }))
  const platMat = m(new MeshLambertMaterial({ color: '#3a3d52' }))
  for (const b of course.boxes) {
    if (b.kind === 'building' || b.kind === 'rock' || b.kind === 'ground') continue
    const mesh = new Mesh(g(new BoxGeometry(b.half.x * 2, b.half.y * 2, b.half.z * 2)), b.kind === 'platform' || (b.kind === 'shortcut' && b.half.z > 10) ? platMat : rampMat)
    const q = quatYPR(b.rot.yaw, b.rot.pitch, b.rot.roll)
    mesh.position.set(b.center.x, b.center.y, b.center.z)
    mesh.quaternion.set(q.x, q.y, q.z, q.w)
    scene.add(mesh)
  }

  // ---- 도로 옆 건물·바위(코스 상자, 부딪힌다): 몸통 + 띠(창문 줄·지층)
  const sideBoxes = course.boxes.filter((b) => b.kind === 'building' || b.kind === 'rock')
  const unit = g(new BoxGeometry(1, 1, 1))
  if (sideBoxes.length > 0) {
    const body = inst(unit, m(new MeshLambertMaterial({ color: '#ffffff' })), sideBoxes.length)
    const bandMat = theme.block.bandsGlow ? new MeshBasicMaterial({ color: '#ffffff' }) : new MeshLambertMaterial({ color: '#ffffff' })
    const bandsPer = theme.block.bandsGlow ? 3 : 2
    const bands = inst(unit, m(bandMat), sideBoxes.length * bandsPer)
    const base = new Color(theme.block.color)
    const c = new Color()
    let bi = 0
    sideBoxes.forEach((b, i) => {
      const q = quatYPR(b.rot.yaw, 0, 0)
      tmp.quaternion.set(q.x, q.y, q.z, q.w)
      tmp.position.set(b.center.x, b.center.y, b.center.z)
      tmp.scale.set(b.half.x * 2, b.half.y * 2, b.half.z * 2)
      tmp.updateMatrix()
      body.setMatrixAt(i, tmp.matrix)
      body.setColorAt(i, c.copy(base).offsetHSL(0, 0, (rnd() - 0.5) * 0.08))
      for (let k = 0; k < bandsPer; k++) {
        const y = b.center.y - b.half.y + 4 + rnd() * Math.max(1, b.half.y * 2 - 6)
        tmp.position.set(b.center.x, y, b.center.z)
        tmp.scale.set(b.half.x * 2 + 0.2, theme.block.bandsGlow ? 0.5 : 1.6, b.half.z * 2 + 0.2)
        tmp.updateMatrix()
        bands.setMatrixAt(bi, tmp.matrix)
        bands.setColorAt(bi, c.set(theme.block.bands[Math.floor(rnd() * theme.block.bands.length)]))
        bi++
      }
    })
    scene.add(body, bands)
  }
  // 시가지 네온 간판(건물 앞면)
  if (course.theme === 'neon-street') {
    const signs = signSpots(course, 4)
    const sm = inst(g(new PlaneGeometry(1, 1)), m(new MeshBasicMaterial({ color: '#ffffff', side: DoubleSide })), signs.length)
    const c = new Color()
    signs.forEach((sg, i) => {
      tmp.position.set(sg.pos.x, sg.pos.y, sg.pos.z)
      tmp.rotation.set(0, sg.yaw, 0)
      tmp.scale.set(sg.size.w, sg.size.h, 1)
      tmp.updateMatrix()
      sm.setMatrixAt(i, tmp.matrix)
      sm.setColorAt(i, c.set(theme.block.bands[sg.color % theme.block.bands.length]))
    })
    scene.add(sm)
  }

  // ---- 먼 배경: 고가 도시는 아래 도시, 해안은 먼 산, 협곡은 먼 메사
  if (course.theme === 'neon-sky') {
    const blocks = cityBlocks(course, 1)
    const towers = inst(unit, m(new MeshLambertMaterial({ color: '#141228' })), blocks.length)
    const bands = inst(unit, m(new MeshBasicMaterial({ color: '#ffffff' })), blocks.length * 2)
    blocks.forEach((b, i) => {
      mat4.makeScale(b.half.x * 2, b.half.y * 2, b.half.z * 2).setPosition(b.center.x, b.center.y, b.center.z)
      towers.setMatrixAt(i, mat4)
      for (let k = 0; k < 2; k++) {
        mat4.makeScale(b.half.x * 2 + 0.3, k === 0 ? 1.2 : 0.4, b.half.z * 2 + 0.3).setPosition(b.center.x, b.center.y + b.half.y - 3 - k * (6 + rnd() * 20), b.center.z)
        bands.setMatrixAt(i * 2 + k, mat4)
        bands.setColorAt(i * 2 + k, new Color(b.glow))
      }
    })
    scene.add(towers, bands)
  } else if (course.theme === 'coast' || course.theme === 'canyon') {
    const n = 46
    const hills = inst(course.theme === 'coast' ? g(new ConeGeometry(1, 1, 7)) : unit, m(new MeshLambertMaterial({ color: '#ffffff' })), n)
    const span = Math.max(x1 - x0, z1 - z0) / 2 + 350
    const c = new Color()
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.1
      const r = span + rnd() * 250
      const h = course.theme === 'coast' ? 90 + rnd() * 160 : 40 + rnd() * 90
      const w = course.theme === 'coast' ? 120 + rnd() * 160 : 80 + rnd() * 140
      tmp.position.set(cx + Math.cos(a) * r, minY - theme.floor.drop + h / 2, cz + Math.sin(a) * r)
      tmp.rotation.set(0, rnd() * Math.PI, 0)
      tmp.scale.set(w, h, w * (0.6 + rnd() * 0.6))
      tmp.updateMatrix()
      hills.setMatrixAt(i, tmp.matrix)
      hills.setColorAt(i, c.set(course.theme === 'coast' ? '#3e4a6e' : '#c0784a').offsetHSL(0, 0, (rnd() - 0.5) * 0.1))
    }
    scene.add(hills)
  }

  // ---- 가로등: 기둥 + 등(스스로 빛남) + 도로에 비친 빛 웅덩이
  if (theme.lamps) {
    const spots = lampSpots(course, theme.lamps.every, 1.2)
    const poles = inst(g(new CylinderGeometry(0.12, 0.16, 1, 6)), m(new MeshLambertMaterial({ color: '#2a2c36' })), spots.length)
    const heads = inst(g(new BoxGeometry(1.4, 0.25, 0.5)), m(new MeshBasicMaterial({ color: theme.lamps.color })), spots.length)
    const pools = inst(g(new CircleGeometry(4.5, 16)), m(new MeshBasicMaterial({ color: theme.lamps.color, transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false })), spots.length)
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
      tmp.position.set(sp.pos.x + sp.arm.x * 3.5, sp.pos.y + 0.05, sp.pos.z + sp.arm.z * 3.5)
      tmp.rotation.set(-Math.PI / 2, 0, 0)
      tmp.updateMatrix()
      pools.setMatrixAt(i, tmp.matrix)
    })
    scene.add(poles, heads, pools)
  }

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
  /** 상대 자국 판정용 어림: 크게 꺾으면 미끄러지는 것으로 본다(옆 미끄럼은 받지 않는다) */
  const oppSkid = { grounded: true, slipDeg: 0, speed: 0 }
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
    oppSkid.speed = o.speed ?? 0
    oppSkid.slipDeg = Math.abs(o.steer ?? 0) > 0.35 ? 20 : 0
    oppSkid.grounded = o.fresh
    if (oppFresh !== o.fresh) {
      oppFresh = o.fresh
      applyFade()
    }
  }

  // ---- 타이어 자국: 뒷바퀴 두 개 자리에 짧은 띠를 이어 붙인다(고리 버퍼, 오래된 것부터 덮어쓴다)
  const SKID_MAX = 900
  const skidPos = new Float32Array(SKID_MAX * 4 * 3)
  const skidIdx = new Uint32Array(SKID_MAX * 6)
  for (let i = 0; i < SKID_MAX; i++) skidIdx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6)
  const skidGeo = g(new BufferGeometry())
  skidGeo.setAttribute('position', new BufferAttribute(skidPos, 3))
  skidGeo.setIndex(new BufferAttribute(skidIdx, 1))
  skidGeo.setDrawRange(0, 0)
  const skidMesh = new Mesh(skidGeo, m(new MeshBasicMaterial({ color: '#0b0b0e', transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide })))
  skidMesh.frustumCulled = false
  skidMesh.renderOrder = 1
  scene.add(skidMesh)
  let skidHead = 0
  let skidCount = 0
  type SkidTrack = { last: [Vector3, Vector3] | null; prevSpeed: number }
  const myTrack: SkidTrack = { last: null, prevSpeed: 0 }
  const oppTrack: SkidTrack = { last: null, prevSpeed: 0 }
  const rearL = new Vector3()
  const rearR = new Vector3()
  const SKID_HALF_W = 0.13
  /** 차 자세(root)와 상태로 이번 프레임 자국을 더한다 */
  const skid = (t: SkidTrack, root: Object3D, st: { grounded: boolean; slipDeg: number; speed: number }, dt: number) => {
    const decel = dt > 0 ? (t.prevSpeed - Math.abs(st.speed)) / dt : 0
    t.prevSpeed = Math.abs(st.speed)
    if (!shouldSkid({ ...st, decel })) {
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
  let lastNow = 0
  let nitroFx = 0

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
    car.updateMatrixWorld()
    skid(myTrack, car, s, dt)
    if (opp.visible) {
      opp.updateMatrixWorld()
      skid(oppTrack, opp, oppSkid, dt)
    }
    cam = chaseCamera(cam, { pos: car.position, quat: car.quaternion, vel: s.vel }, dt)
    camera.position.set(cam.pos.x, cam.pos.y, cam.pos.z)
    camera.lookAt(cam.look.x, cam.look.y, cam.look.z)
    // 니트로: 시야각을 넓히고 화면을 살짝 흔든다
    const boost = snap.nitro.burning ? 1 : 0
    nitroFx += (boost - nitroFx) * Math.min(1, dt * 6)
    if (nitroFx > 0.02) {
      const k = 0.06 * nitroFx
      camera.position.x += (Math.random() - 0.5) * k
      camera.position.y += (Math.random() - 0.5) * k
    }
    const fov = cam.fov + NITRO_FOV * nitroFx
    sky.position.copy(camera.position)
    if (stars) stars.position.copy(camera.position)
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov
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
    for (const x of instanced) x.dispose()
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

/** 도로 양쪽 가장자리 안쪽 EDGE_IN m에 폭 EDGE_W m의 띠 두 줄 */
const EDGE_IN = 0.5
const EDGE_W = 0.22
function edgeStrips(c: Course, g: <T extends BufferGeometry>(x: T) => T): BufferGeometry {
  const n = c.centerline.length
  const pos = new Float32Array(n * 4 * 3)
  const idx: number[] = []
  for (let i = 0; i < n; i++) {
    const p = c.centerline[i]
    const sd = sideAt(c, i)
    const h = c.width[i] / 2
    const ds = [h - EDGE_IN, h - EDGE_IN - EDGE_W, -(h - EDGE_IN - EDGE_W), -(h - EDGE_IN)]
    ds.forEach((d, k) => pos.set([p.x + sd.x * d, p.y + sd.y * d + 0.035, p.z + sd.z * d], (i * 4 + k) * 3))
    if (i < n - 1) {
      for (const k of [0, 2]) {
        const a = i * 4 + k
        const b = a + 1
        const a2 = a + 4
        const b2 = b + 4
        idx.push(a, b, a2, b, b2, a2)
      }
    }
  }
  const geo = g(new BufferGeometry())
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setIndex(idx)
  return geo
}
