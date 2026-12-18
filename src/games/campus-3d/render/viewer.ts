// 캠퍼스 3D 장면(three). Game.tsx가 동적 import로만 불러 메인 번들에 넣지 않는다.
// 둘러보기(궤도), 걷기(1인칭: 마우스 잠금 시점·W·A·S·D·점프, 건물·땅에 막힘), 드론 비행(같은 시점 조작으로 자유롭게 날기,
// 스페이스 위·Ctrl(C) 아래, 건물은 뚫고 땅 밑으로만 못 간다), 드론 겹치기(드론 영상에서 푼 카메라 그대로) 네 시점.
// 걷기 마우스 감도·시야각은 에임 훈련장 설정(aim-range sens.ts, 브라우저 저장)을 그대로 쓰고, 잠금도 같은 방식이다
// (Pointer Lock unadjustedMovement + pointerrawupdate).
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { droneToThree, heightAt } from './data.ts'
import type { Scene } from './data.ts'
import { fitCampusDepth, makePost } from './look.ts'
import type { Body } from './collide.ts'
import { buildCampus } from './campusScene.ts'
import { PITCH_MAX, dragTurn, mouseTurn, orient, turnLook } from './fpsLook.ts'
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
/** 드론 비행 빠르기(m/초)와 땅 위 최저 높이 */
const FLY = 15
const FLY_RUN = 45
const FLY_MIN = 1
const FLY_MAX = 600
/** 걷기 시야각(세로°)을 에임 훈련장 설정에서 읽지 못할 때 */
const WALK_FOV = 50
const ORBIT_FOV = 50

export async function createViewer(
  host: HTMLElement,
  opts: {
    base: string
    onProgress?: (done: number, total: number) => void
    /** 걷기 마우스 잠금이 걸리거나 풀릴 때 */
    onLock?: (locked: boolean) => void
  },
): Promise<Viewer> {
  const campus = await buildCampus(host, { ...opts, detailed: true })
  const { renderer, scene, sceneData, terrain, m, W, H, world, coarse } = campus
  // 나무와 건물은 고정이다. 문이 움직일 때만 그림자를 갱신한다.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const camera = new THREE.PerspectiveCamera(ORBIT_FOV, 1, 0.1, 3000)
  const post = makePost(renderer, scene, camera, coarse)
  const fitDepth = fitCampusDepth(scene, camera)
  function render() {
    fitDepth()
    post.render()
  }
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.12
  controls.maxPolarAngle = Math.PI * 0.49
  controls.minDistance = 3
  controls.maxDistance = 900
  camera.position.set(W / 2 + 40, 170, H + 120)
  controls.target.set(W / 2, 0, H / 2)
  controls.update()
  const overview = camera.position.clone()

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
    orient(camera, look)
    dirty = true
  }
  function turn(d: { dyaw: number; dpitch: number }) {
    turnLook(look, d.dyaw, d.dpitch)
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
    turn(dragTurn(e.clientX - drag.x, e.clientY - drag.y, LOOK_RAD_PER_PX))
    drag.x = e.clientX
    drag.y = e.clientY
  }
  const onUp = (e: PointerEvent) => {
    if (drag?.id === e.pointerId) drag = null
  }
  const onLockedMove = (e: PointerEvent | MouseEvent) => {
    if (!firstPerson() || !locked()) return
    turn(mouseTurn(e.movementX, e.movementY, radPerCount))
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
      if (campus.updateDoors(body, dt)) {
        renderer.shadowMap.needsUpdate = true
        dirty = true
      }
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
      render()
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
        // 전체 보기의 중심은 본관 벽 바로 옆이다. 기본 시점에서만 본관 출입구 앞 보행로에 내린다.
        const fromOverview = prev === 'orbit' && terrain.refined && camera.position.distanceTo(overview) < .01
        const entrance = fromOverview ? world.spawn(702.5 * m, 659 * m, 0) : null
        body = entrance ?? world.spawn(Math.max(0, Math.min(W, p.x)), Math.max(0, Math.min(H, p.z))) ?? body
        eyeY = body.feet + EYE
        look.yaw = entrance ? 0 : Math.atan2(dir.x, -dir.z)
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
      render()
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
      campus.dispose()
    },
  }
  return viewer
}
