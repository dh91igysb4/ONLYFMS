// 에임 훈련장 Three.js 장면. React를 쓰지 않는다. 판정은 로직이 하고 여기서는 그리기만 한다.
// 좌표: 로직 mm(+z 앞) → 장면 m, 장면 z = -로직 z(three 카메라 기본 시선이 -z).
// 지연을 줄이려고 후처리·그림자·조명 계산이 없는 단색 재질만 쓴다. 장면 내부 색은 theme 토큰 규칙의 승인된 예외다.
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  WebGLRenderer,
} from 'three'
import type { Vec } from '../aim.ts'
import { BODY, EYE_Y, FLICK, HEAD, LADDER, SPRAY } from '../constants.ts'

const C = {
  sky: 0x14161c,
  floor: 0x20242c,
  grid: 0x39404d,
  wall: 0x2a2f3a,
  target: 0xff6a3d,
  targetHit: 0xfff2a8,
  body: 0x3fc7ff,
  shot: 0xfff2a8,
  barBack: 0x0b0d12,
  barFill: 0xf4f7fb,
}

export type Frame = {
  /** 시점 각(라디안): 오른쪽·위가 양수 */
  yaw: number
  pitch: number
  fov: number
  /** 구 과녁들(로직 mm)과 반지름 */
  spheres: { c: Vec; r: number }[]
  /** 사람 폭 과녁의 발 중심(없으면 null) */
  body: Vec | null
  /** 날아가는 탄(투사체 리드, 로직 mm) */
  shots: Vec[]
  /** 방금 맞힌 뒤 번쩍이는 정도 0~1 */
  flash: number
  /** 레벨 도전: 눈 자리(x, z)와 봇(발 중심 x·z, 남은 체력 0~1, 방금 맞은 정도 0~1) */
  eye?: [number, number]
  bots?: { x: number; z: number; hp: number; flash: number }[]
}

export type SceneHandle = { render(f: Frame): void; resize(): void; dispose(): void }

const M = 1 / 1000

export function createScene(canvas: HTMLCanvasElement): SceneHandle {
  // desynchronized: 브라우저 합성을 덜 기다리는 저지연 힌트(지원하는 환경에서만 듣는다)
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    ...({ desynchronized: true } as object),
  })
  renderer.setClearColor(new Color(C.sky))
  const scene = new Scene()
  const camera = new PerspectiveCamera(84, 16 / 9, 0.1, 200)
  camera.rotation.order = 'YXZ'

  const floorY = -EYE_Y * M
  const floor = new Mesh(new PlaneGeometry(120, 120), new MeshBasicMaterial({ color: C.floor }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = floorY - 0.01
  scene.add(floor)
  const grid = new GridHelper(120, 60, C.grid, C.grid)
  grid.position.y = floorY
  scene.add(grid)
  // 뒷벽과 옆벽: 거리감을 주는 격자 상자
  const wallMat = new MeshBasicMaterial({ color: C.wall })
  const back = new Mesh(new BoxGeometry(80, 16, 0.5), wallMat)
  back.position.set(0, floorY + 8, -26)
  scene.add(back)
  const backGrid = new GridHelper(80, 40, C.grid, C.grid)
  backGrid.rotation.x = Math.PI / 2
  backGrid.position.set(0, floorY + 8, -25.7)
  scene.add(backGrid)

  const targetMat = new MeshBasicMaterial({ color: C.target })
  const bodyMat = new MeshBasicMaterial({ color: C.body })
  const unit = new SphereGeometry(1, 24, 16)
  const spheres: Mesh[] = []
  for (let i = 0; i < FLICK.count; i++) {
    const m = new Mesh(unit, targetMat)
    m.visible = false
    scene.add(m)
    spheres.push(m)
  }
  const bodyMesh = new Mesh(new CapsuleGeometry(BODY.r * M, (BODY.h - 2 * BODY.r) * M, 6, 16), bodyMat)
  bodyMesh.visible = false
  scene.add(bodyMesh)
  // 레벨 도전 봇: 머리(구) + 몸(캡슐) + 체력 막대. 크기는 판정과 같다
  const botHead = new SphereGeometry(LADDER.headR * M, 20, 14)
  const botH = LADDER.h - 2 * LADDER.headR
  const botBody = new CapsuleGeometry(LADDER.bodyR * M, (botH - 2 * LADDER.bodyR) * M, 6, 16)
  const barGeo = new PlaneGeometry(1, 1)
  const barBack = new MeshBasicMaterial({ color: C.barBack })
  const barFill = new MeshBasicMaterial({ color: C.barFill })
  const bots = Array.from({ length: LADDER.count }, () => {
    const g = new Group()
    const headMat = new MeshBasicMaterial({ color: C.target })
    const mat = new MeshBasicMaterial({ color: C.body })
    const head = new Mesh(botHead, headMat)
    head.position.y = (LADDER.h - LADDER.headR) * M
    const body = new Mesh(botBody, mat)
    body.position.y = (botH / 2) * M
    const bar = new Group()
    bar.position.y = LADDER.h * M + 0.25
    const back = new Mesh(barGeo, barBack)
    back.scale.set(0.84, 0.12, 1)
    const fill = new Mesh(barGeo, barFill)
    fill.position.z = 0.01
    bar.add(back, fill)
    g.add(head, body, bar)
    g.visible = false
    scene.add(g)
    return { g, headMat, mat, bar, fill }
  })
  const shotMat = new MeshBasicMaterial({ color: C.shot })
  const shots: Mesh[] = []
  for (let i = 0; i < 8; i++) {
    const m = new Mesh(unit, shotMat)
    m.scale.setScalar(0.06)
    m.visible = false
    scene.add(m)
    shots.push(m)
  }
  const base = new Color(C.target)
  const baseBody = new Color(C.body)
  const hot = new Color(C.targetHit)

  function resize(): void {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (w === 0 || h === 0) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()

  return {
    render(f) {
      if (camera.fov !== f.fov) {
        camera.fov = f.fov
        camera.updateProjectionMatrix()
      }
      camera.rotation.y = -f.yaw
      camera.rotation.x = f.pitch
      camera.position.set((f.eye?.[0] ?? 0) * M, 0, -(f.eye?.[1] ?? 0) * M)
      bots.forEach((b, i) => {
        const s = f.bots?.[i]
        b.g.visible = !!s
        if (!s) return
        b.g.position.set(s.x * M, floorY, -s.z * M)
        b.headMat.color.copy(base).lerp(hot, s.flash)
        b.mat.color.copy(baseBody).lerp(hot, s.flash)
        b.bar.quaternion.copy(camera.quaternion)
        b.bar.visible = s.hp < 1
        b.fill.scale.set(0.8 * s.hp, 0.08, 1)
        b.fill.position.x = -0.4 * (1 - s.hp)
      })
      for (let i = 0; i < spheres.length; i++) {
        const s = f.spheres[i]
        spheres[i].visible = !!s
        if (s) {
          spheres[i].position.set(s.c[0] * M, s.c[1] * M, -s.c[2] * M)
          spheres[i].scale.setScalar(s.r * M)
        }
      }
      bodyMesh.visible = f.body !== null
      if (f.body) bodyMesh.position.set(f.body[0] * M, (f.body[1] + BODY.h / 2) * M, -f.body[2] * M)
      for (let i = 0; i < shots.length; i++) {
        const p = f.shots[i]
        shots[i].visible = !!p
        if (p) shots[i].position.set(p[0] * M, p[1] * M, -p[2] * M)
      }
      targetMat.color.copy(base).lerp(hot, f.flash)
      bodyMat.color.copy(baseBody).lerp(hot, f.flash)
      renderer.render(scene, camera)
    },
    resize,
    dispose() {
      renderer.dispose()
      unit.dispose()
      botHead.dispose()
      botBody.dispose()
      barGeo.dispose()
    },
  }
}

export const RADII = { flick: FLICK.r, head: HEAD.r, spray: SPRAY.r }
