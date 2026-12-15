// 골키퍼 3D 장면: 캠퍼스 3D(운동장·건물)를 그대로 깔고 키퍼·키커·공을 더한다. Game.tsx가 동적 import로만 부른다.
// 좌표: 시뮬레이션은 골대 기준(x 동, y 위, z 운동장 쪽), three는 X = GOAL_WORLD.x + x, Y = 땅 + y, Z = GOAL_WORLD.z + z.
// 캔버스 안 색(유니폼·공·살색)은 고정색이다(CLAUDE.md 색 예외).
import * as THREE from 'three'
import { buildCampus } from '../../campus-3d/render/campusScene.ts'
import { heightAt } from '../../campus-3d/render/data.ts'
import { makePost } from '../../campus-3d/render/look.ts'
import { BALL_R, GOAL_WORLD, KEEPER, TICK_HZ } from '../constants.ts'
import { hipFov, loadSettings } from '../../aim-range/sens.ts'
import { HIP_Y, loadPeople } from './people.ts'
import type { Rig } from './people.ts'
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

function resetPose(r: Rig): void {
  r.root.quaternion.identity()
  r.hips.position.set(0, HIP_Y, 0)
  r.hips.rotation.set(0, 0, 0)
  for (const p of [r.armL, r.armR, r.foreL, r.foreR, r.legL, r.legR, r.kneeL, r.kneeR, r.spine]) p.rotation.set(0, 0, 0)
}

/** 달리기 자세(걸은 거리 d m) */
function runPose(r: Rig, d: number, amt: number): void {
  const ph = d * 3.1
  const s = Math.sin(ph) * 0.7 * amt
  r.legL.rotation.x = s
  r.legR.rotation.x = -s
  r.armL.rotation.x = -s * 0.8
  r.armR.rotation.x = s * 0.8
  r.hips.position.y = HIP_Y - Math.abs(Math.cos(ph)) * 0.04 * amt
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

  // 1인칭 키퍼 눈. 시야각은 에임 훈련장 설정(캠퍼스 걷기와 같다)
  const fov = hipFov(loadSettings())
  const camera = new THREE.PerspectiveCamera(Number.isFinite(fov) ? fov : 75, 1, 0.05, 3000)
  const post = makePost(renderer, scene, camera, coarse)

  // 사람: 사용자가 만든 선수 모델(키커는 원래 옷, 키퍼는 옷 색을 바꾸고 장갑을 낀다)
  const people = await loadPeople('/goalkeeper/')
  const keeper = people.make('keeper')
  const kicker = people.make('kicker')
  const runner = people.make('kicker')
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
      // 엉덩이 → 발 HIP_Y(모델), 몸 축을 세계 축에 맞춘다. 몸 앞(+z)은 운동장 쪽에 가깝게
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const want = new THREE.Vector3(0, 0, 1).sub(axis.clone().multiplyScalar(axis.z)).normalize()
      if (want.lengthSq() > 1e-6) {
        const ang = Math.atan2(new THREE.Vector3().crossVectors(fwd, want).dot(axis), fwd.dot(want))
        q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, ang))
      }
      r.root.quaternion.copy(q)
      const pos = W(hip[0], hip[1], hip[2]).sub(axis.clone().multiplyScalar(HIP_Y))
      r.root.position.copy(pos)
      r.armL.rotation.z = Math.PI * 0.92
      r.armR.rotation.z = -Math.PI * 0.92
      r.legL.rotation.x = 0.25
      r.legR.rotation.x = -0.15
      r.apply()
      return
    }
    const pk = prev?.keeper
    const x = pk && !pk.dive ? lerp(pk.x, k.x, a) : k.x, z = pk && !pk.dive ? lerp(pk.z, k.z, a) : k.z
    r.root.position.copy(W(x, 0, z))
    r.root.rotation.y = look.yaw
    const sp = Math.hypot(k.vx, k.vz)
    runPose(r, (s.tick / TICK_HZ) * Math.max(sp, 0.01) * 1.0, Math.min(1, sp / KEEPER.speed))
    if (k.brace) {
      // 버티기(사용자 그림, 2026-12-16): 발은 어깨너비, 무릎을 굽혀 몸을 앞으로 기울이고(코가 발끝 위),
      // 두 손은 가슴 높이 앞에서 손바닥을 앞으로(W 자)
      r.hips.position.y = HIP_Y - 0.11
      // 이 뼈대에서 rotation.x 음수 = 위가 앞으로(팔·다리는 앞으로 든다)
      r.hips.rotation.x = -0.25
      r.spine.rotation.x = -0.15
      r.legL.rotation.set(-0.95, 0, 0.13)
      r.legR.rotation.set(-0.95, 0, -0.13)
      r.kneeL.rotation.x = 1.05
      r.kneeR.rotation.x = 1.05
      r.armL.rotation.set(-0.2, 0, 0.25)
      r.armR.rotation.set(-0.2, 0, -0.25)
      r.foreL.rotation.set(-0.8, 0, 0)
      r.foreR.rotation.set(-0.8, 0, 0)
    } else {
      // 준비 자세: 팔꿈치를 굽혀 두 손을 가슴 앞에(1인칭 화면 아래에 장갑이 보인다)
      r.armL.rotation.set(-0.75, 0, 0.2)
      r.armR.rotation.set(-0.75, 0, -0.2)
      r.foreL.rotation.x = -1.25
      r.foreR.rotation.x = -1.25
    }
    if (s.held === 'keeper') {
      r.armL.rotation.set(-1.1, 0, -0.15)
      r.armR.rotation.set(-1.1, 0, 0.15)
      r.foreL.rotation.x = -0.9
      r.foreR.rotation.x = -0.9
    }
    r.apply()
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
  const eye = new THREE.Vector3()
  return {
    canvas: renderer.domElement,
    frame(s, prev, a, look) {
      if (disposed) return
      const pv = prev && prev.attack === s.attack && prev.phase !== 'end' ? prev : null
      keeperPose(s, look, a, pv)
      const kSp = s.phase === 'dribble' ? 1 : 0
      placePerson(kicker, s.kicker, pv?.kicker, a, kSp)
      kickerPose(s)
      kicker.apply()
      placePerson(runner, s.runner, pv?.runner, a, s.runner.on ? 1 : 0)
      runner.apply()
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
      // 1인칭: 키퍼 머리(다이브·넘어짐 자세를 따라 움직인다) 조금 앞에서, 마우스로 정한 쪽을 본다(몸이 기울어도 화면은 기울이지 않는다)
      keeper.eye(eye)
      const [fx, fz] = facing(look.yaw)
      const cp = Math.cos(look.pitch), sp = Math.sin(look.pitch)
      eye.x += fx * cp * 0.1
      eye.y = Math.max(gy + 0.2, eye.y)
      eye.z += fz * cp * 0.1
      camera.position.copy(eye)
      camera.lookAt(eye.x + fx * cp * 12, eye.y + sp * 12, eye.z + fz * cp * 12)
      // 시험용(개발 서버만): 키퍼 몸 자세를 옆에서 본다
      const side = import.meta.env.DEV && (window as unknown as { __gkSide?: number[] }).__gkSide
      if (side) {
        const kp = keeper.root.position
        camera.position.set(kp.x + side[0], kp.y + side[1], kp.z + side[2])
        camera.lookAt(kp.x, kp.y + 0.9, kp.z)
      }
      post.render()
    },
    dispose() {
      disposed = true
      ro.disconnect()
      post.dispose()
      ballTex.dispose()
      people.dispose()
      campus.dispose()
    },
  }
}
