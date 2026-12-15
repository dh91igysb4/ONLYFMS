// 골키퍼 3D 장면: 캠퍼스 3D(운동장·건물)를 그대로 깔고 키퍼·키커·공을 더한다. Game.tsx가 동적 import로만 부른다.
// 좌표: 시뮬레이션은 골대 기준(x 동, y 위, z 운동장 쪽), three는 X = GOAL_WORLD.x + x, Y = 땅 + y, Z = GOAL_WORLD.z + z.
// 캔버스 안 색(유니폼·공·살색)은 고정색이다(CLAUDE.md 색 예외).
import * as THREE from 'three'
import { buildCampus } from '../../campus-3d/render/campusScene.ts'
import { heightAt } from '../../campus-3d/render/data.ts'
import { makePost } from '../../campus-3d/render/look.ts'
import { BALL_R, BAR_Y, GOAL_WORLD, KEEPER, POST_X, TICK_HZ } from '../constants.ts'
import { diveHip, keeperBody } from '../sim.ts'
import type { Person, State } from '../sim.ts'
import { facing } from '../control.ts'
import type { Look } from '../control.ts'

const COL = {
  skin: 0xd9a77e,
  hair: 0x2b211b,
  keeper: 0xe5c12a,
  keeperShorts: 0x1d1d22,
  glove: 0xf2f2ee,
  kicker: 0xc23a33,
  kickerShorts: 0xf4f4f0,
  sock: 0xf4f4f0,
  boot: 0x18181a,
  gauge: 0xffd34d,
  gaugeBack: 0x202020,
}

type Rig = {
  root: THREE.Group
  /** 몸통 아래 축(엉덩이) */
  hips: THREE.Group
  armL: THREE.Group
  armR: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
}

function limb(len: number, r: number, mat: THREE.Material, end?: THREE.Material, endR = 0): THREE.Group {
  const g = new THREE.Group()
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len - 2 * r, 4, 10), mat)
  m.position.y = -len / 2
  m.castShadow = true
  g.add(m)
  if (end) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(endR, 12, 8), end)
    e.position.y = -len
    e.castShadow = true
    g.add(e)
  }
  return g
}

/** 사람 하나(발이 원점, 키 약 1.8 m, +z를 본다) */
function person(shirt: number, shorts: number, gloves: boolean): Rig {
  const std = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })
  const mShirt = std(shirt), mShorts = std(shorts), mSkin = std(COL.skin), mSock = std(COL.sock), mBoot = std(COL.boot)
  const root = new THREE.Group()
  const hips = new THREE.Group()
  hips.position.y = 0.92
  root.add(hips)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.36, 4, 12), mShirt)
  torso.position.y = 0.32
  torso.scale.set(1.15, 1, 0.75)
  torso.castShadow = true
  hips.add(torso)
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.06, 4, 10), mShorts)
  pelvis.position.y = 0.04
  pelvis.scale.set(1.2, 1, 0.8)
  pelvis.castShadow = true
  hips.add(pelvis)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), mSkin)
  head.position.y = 0.77
  head.castShadow = true
  hips.add(head)
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), std(COL.hair))
  hair.position.y = 0.785
  hips.add(hair)
  const armL = limb(0.62, 0.055, mShirt, gloves ? std(COL.glove) : mSkin, gloves ? 0.075 : 0.05)
  const armR = limb(0.62, 0.055, mShirt, gloves ? std(COL.glove) : mSkin, gloves ? 0.075 : 0.05)
  armL.position.set(0.23, 0.55, 0)
  armR.position.set(-0.23, 0.55, 0)
  hips.add(armL, armR)
  const legL = limb(0.86, 0.075, mSock, mBoot, 0.07)
  const legR = limb(0.86, 0.075, mSock, mBoot, 0.07)
  for (const [l, x] of [[legL, 0.1], [legR, -0.1]] as const) {
    l.position.set(x, 0, 0)
    const short = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.16, 4, 10), mShorts)
    short.position.y = -0.12
    short.castShadow = true
    l.add(short)
    const thigh = l.children[0] as THREE.Mesh
    void thigh
  }
  hips.add(legL, legR)
  return { root, hips, armL, armR, legL, legR }
}

function resetPose(r: Rig): void {
  r.root.quaternion.identity()
  r.hips.position.set(0, 0.92, 0)
  r.hips.rotation.set(0, 0, 0)
  for (const p of [r.armL, r.armR, r.legL, r.legR]) p.rotation.set(0, 0, 0)
}

/** 달리기 자세(걸은 거리 d m) */
function runPose(r: Rig, d: number, amt: number): void {
  const ph = d * 3.1
  const s = Math.sin(ph) * 0.7 * amt
  r.legL.rotation.x = s
  r.legR.rotation.x = -s
  r.armL.rotation.x = -s * 0.8
  r.armR.rotation.x = s * 0.8
  r.hips.position.y = 0.92 - Math.abs(Math.cos(ph)) * 0.04 * amt
  r.hips.rotation.x = 0.12 * amt
}

function ballTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#f4f4f0'
  g.fillRect(0, 0, 256, 128)
  g.fillStyle = '#1b1b1d'
  const spots = [[32, 20], [96, 20], [160, 20], [224, 20], [0, 64], [64, 64], [128, 64], [192, 64], [256, 64], [32, 108], [96, 108], [160, 108], [224, 108]]
  for (const [x, y] of spots) {
    g.beginPath()
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2
      g.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 11)
    }
    g.closePath()
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export type GoalScene = {
  /** 이번 화면: prev → cur 사이 alpha(0~1)만큼 섞어 그린다 */
  frame(cur: State, prev: State | null, alpha: number, look: Look): void
  canvas: HTMLCanvasElement
  dispose(): void
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export async function createGoalScene(host: HTMLElement, opts: { base: string; onProgress?: (d: number, t: number) => void }): Promise<GoalScene> {
  const campus = await buildCampus(host, opts)
  const { renderer, scene, terrain, m, coarse } = campus
  const gy = heightAt(terrain, GOAL_WORLD.x / m, GOAL_WORLD.z / m) * m
  const W = (x: number, y: number, z: number) => new THREE.Vector3(GOAL_WORLD.x + x, gy + y, GOAL_WORLD.z + z)

  // 키퍼 뒤 카메라와 공 사이를 가리는 북쪽 골대 그물·뒤 틀(골라인 뒤 골문 부피, 운동장 메시와 det)은 잘라 그리지 않는다(그물벽·운동장은 그대로).
  // 이 상자 안에는 운동장 시설(field) 말고 다른 건물이 없다. 재질은 건물과 함께 쓰지만 잘리는 곳은 이 상자뿐이다.
  renderer.localClippingEnabled = true
  // clipIntersection: 모든 면의 음(-)쪽, 곧 상자 안만 잘린다(면의 법선은 상자 안을 등진다 → 안쪽이 음)
  const clip = [
    new THREE.Plane(new THREE.Vector3(0, 0, 1), -(GOAL_WORLD.z - 0.02)),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), GOAL_WORLD.z - 1.8),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), GOAL_WORLD.x - POST_X - 0.3),
    new THREE.Plane(new THREE.Vector3(1, 0, 0), -(GOAL_WORLD.x + POST_X + 0.3)),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -(gy + BAR_Y + 0.3)),
  ]
  scene.traverse((o) => {
    if (o.name !== 'field' && !o.name.startsWith('field-det-')) return
    const ms = (o as THREE.Mesh).material
    for (const mt of Array.isArray(ms) ? ms : [ms]) {
      mt.clippingPlanes = clip
      mt.clipIntersection = true
    }
  })

  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 3000)
  let camX = 0, camZ = 0, camAt = 0, camInit = false
  const post = makePost(renderer, scene, camera, coarse)

  const keeper = person(COL.keeper, COL.keeperShorts, true)
  const kicker = person(COL.kicker, COL.kickerShorts, false)
  const runner = person(COL.kicker, COL.kickerShorts, false)
  scene.add(keeper.root, kicker.root, runner.root)
  const ballTex = ballTexture()
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.5 }))
  ball.castShadow = true
  scene.add(ball)

  // 힘 모으기 표시: 키커 머리 위 막대(차는 힘이 클수록 오래 찬다)
  const gauge = new THREE.Group()
  const gBack = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.08), new THREE.MeshBasicMaterial({ color: COL.gaugeBack, transparent: true, opacity: 0.6, depthTest: false }))
  const gFill = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.06), new THREE.MeshBasicMaterial({ color: COL.gauge, depthTest: false }))
  gFill.position.z = 0.001
  gauge.add(gBack, gFill)
  gauge.renderOrder = 10
  gBack.renderOrder = 10
  gFill.renderOrder = 11
  scene.add(gauge)

  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight)
    renderer.setSize(w, h)
    post.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(host)
  resize()

  const yawOf = (fx: number, fz: number) => Math.atan2(fx, fz)

  function placePerson(r: Rig, p: Person, q: Person | undefined, a: number, amt: number) {
    resetPose(r)
    const x = q ? lerp(q.x, p.x, a) : p.x, z = q ? lerp(q.z, p.z, a) : p.z
    r.root.position.copy(W(x, 0, z))
    r.root.rotation.y = yawOf(p.fx, p.fz)
    runPose(r, p.run, amt)
  }

  function keeperPose(s: State, look: Look, a: number, prev: State | null) {
    const k = s.keeper
    const r = keeper
    resetPose(r)
    if (k.dive || (k.down > 0 && (k.downDx !== 0 || k.downDz !== 0))) {
      // 몸 판정 캡슐을 그대로 따라 눕힌다: 발 → 손이 축, 팔은 머리 위로
      const c = keeperBody(k)
      const ax = c.bx - c.ax, ay = c.by - c.ay, az = c.bz - c.az
      const n = Math.hypot(ax, ay, az) || 1
      const axis = new THREE.Vector3(ax / n, ay / n, az / n)
      const hip = k.dive ? diveHip(k.dive) : [k.x, 0.25, k.z]
      // 엉덩이 → 발 0.92(그림), 몸 축을 세계 축에 맞춘다. 몸 앞(+z)은 운동장 쪽에 가깝게
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const want = new THREE.Vector3(0, 0, 1).sub(axis.clone().multiplyScalar(axis.z)).normalize()
      if (want.lengthSq() > 1e-6) {
        const ang = Math.atan2(new THREE.Vector3().crossVectors(fwd, want).dot(axis), fwd.dot(want))
        q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang))
      }
      r.root.quaternion.copy(q)
      const pos = W(hip[0], hip[1], hip[2]).sub(axis.clone().multiplyScalar(0.92))
      r.root.position.copy(pos)
      r.armL.rotation.z = Math.PI * 0.92
      r.armR.rotation.z = -Math.PI * 0.92
      r.legL.rotation.x = 0.25
      r.legR.rotation.x = -0.15
      return
    }
    const pk = prev?.keeper
    const x = pk && !pk.dive ? lerp(pk.x, k.x, a) : k.x, z = pk && !pk.dive ? lerp(pk.z, k.z, a) : k.z
    r.root.position.copy(W(x, 0, z))
    r.root.rotation.y = look.yaw
    const sp = Math.hypot(k.vx, k.vz)
    runPose(r, (s.tick / TICK_HZ) * Math.max(sp, 0.01) * 1.0, Math.min(1, sp / KEEPER.speed))
    if (k.brace) {
      // 버티기: 무릎을 굽히고 두 손을 앞으로
      r.hips.position.y = 0.8
      r.legL.rotation.x = -0.35
      r.legR.rotation.x = -0.35
      r.legL.rotation.z = 0.12
      r.legR.rotation.z = -0.12
      r.armL.rotation.x = -1.25
      r.armR.rotation.x = -1.25
      r.armL.rotation.z = -0.25
      r.armR.rotation.z = 0.25
    } else {
      r.armL.rotation.x = -0.55
      r.armR.rotation.x = -0.55
      r.armL.rotation.z = 0.35
      r.armR.rotation.z = -0.35
    }
    if (s.held === 'keeper') {
      r.armL.rotation.set(-1.4, 0, -0.2)
      r.armR.rotation.set(-1.4, 0, 0.2)
    }
  }

  function kickerPose(s: State) {
    const r = kicker
    const since = (s.tick - s.phaseAt) / TICK_HZ
    if (s.phase === 'windup') {
      const t = Math.min(1, since / s.plan.windup)
      r.legR.rotation.x = 1.1 * t
      r.armL.rotation.x = -0.9 * t
      r.armL.rotation.z = 0.6 * t
      r.hips.rotation.x = -0.12 * t
      r.legL.rotation.x = 0
      r.armR.rotation.x = 0.3 * t
    } else if (s.kickAt >= 0 && s.tick - s.kickAt < 0.3 * TICK_HZ && s.phase !== 'gap') {
      const t = (s.tick - s.kickAt) / (0.3 * TICK_HZ)
      r.legR.rotation.x = 1.1 - 2.4 * Math.min(1, t * 2.5)
      r.armL.rotation.x = -0.6
      r.legL.rotation.x = 0
    }
  }

  let disposed = false
  const gp = new THREE.Vector3()
  return {
    canvas: renderer.domElement,
    frame(s, prev, a, look) {
      if (disposed) return
      const pv = prev && prev.attack === s.attack && prev.phase !== 'end' ? prev : null
      keeperPose(s, look, a, pv)
      const kSp = s.phase === 'dribble' ? 1 : 0
      placePerson(kicker, s.kicker, pv?.kicker, a, kSp)
      kickerPose(s)
      placePerson(runner, s.runner, pv?.runner, a, s.runner.on ? 1 : 0)
      const b = s.ball, pb = pv && pv.held === s.held && pv.kickAt === s.kickAt ? pv.ball : null
      ball.position.copy(W(pb ? lerp(pb.x, b.x, a) : b.x, pb ? lerp(pb.y, b.y, a) : b.y, pb ? lerp(pb.z, b.z, a) : b.z))
      const hv = Math.hypot(b.vx, b.vz)
      if (hv > 0.05) ball.rotateOnWorldAxis(new THREE.Vector3(b.vz, 0, -b.vx).normalize(), (hv / BALL_R) / 120)
      // 힘 모으기 표시
      gauge.visible = s.phase === 'windup'
      if (gauge.visible) {
        const t = Math.min(1, (s.tick - s.phaseAt) / TICK_HZ / s.plan.windup) * s.plan.power
        gFill.scale.x = Math.max(0.001, t)
        gFill.position.x = -0.3 * (1 - t)
        gp.copy(W(s.kicker.x, 2.15, s.kicker.z))
        gauge.position.copy(gp)
        gauge.quaternion.copy(camera.quaternion)
        gauge.scale.setScalar(Math.max(1, gp.distanceTo(camera.position) / 8))
      }
      // 3인칭 카메라: 키퍼 어깨 뒤, 골대 뒤 그물벽 앞까지만
      const kx = keeper.root.position.x - GOAL_WORLD.x, kz = keeper.root.position.z - GOAL_WORLD.z
      // 카메라 기준점은 키퍼를 부드럽게 따라간다(다이브로 몸이 확 움직여도 화면이 휘둘리지 않고, 키퍼가 화면 밖으로 나가지 않는다)
      const now = performance.now()
      const cdt = Math.min(0.1, (now - camAt) / 1000)
      camAt = now
      const ca = camInit ? 1 - Math.exp(-cdt * 6) : 1
      camInit = true
      camX += (kx - camX) * ca
      camZ += (kz - camZ) * ca
      const cx0 = camX, cz0 = camZ
      const [fx, fz] = facing(look.yaw)
      const cp = Math.cos(look.pitch), sp = Math.sin(look.pitch)
      const dist = 3.4
      const tx = cx0, ty = 1.6, tz = cz0
      let ex = tx - fx * cp * dist, ey = ty - sp * dist + 0.5, ez = tz - fz * cp * dist
      // 골대 뒤 그물벽(z −1.9) 앞까지만, 골라인 뒤에서는 가로대(2.41 m) 아래 눈높이로 둔다(골문 안 그물·틀은 위에서 잘라 그리지 않는다)
      ez = Math.max(-1.5, ez)
      ey = Math.max(0.35, Math.min(ez < 0.2 ? 2.2 : 6, ey))
      camera.position.copy(W(ex, ey, ez))
      camera.lookAt(W(tx + fx * cp * 12, ty + sp * 12, tz + fz * cp * 12))
      post.render()
    },
    dispose() {
      disposed = true
      ro.disconnect()
      post.dispose()
      ballTex.dispose()
      campus.dispose()
    },
  }
}
