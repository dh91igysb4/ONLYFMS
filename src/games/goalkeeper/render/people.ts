// 사람 모델: 사용자가 직접 만든 선수 모델(public/goalkeeper/player.glb, 뼈대 24개)과 키퍼 장갑(gloves.glb).
// 자세는 조종 막대(hips·armL·foreL… Object3D)의 회전으로 정하고, apply()가 뼈에 옮긴다.
// 조종 막대의 회전 축은 몸 기준(+x 왼쪽 손 쪽, +y 위, +z 앞)이라 뼈마다 다른 기본 방향을 몰라도 된다.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

/** 모델의 엉덩이 뼈 높이(m) */
export const HIP_Y = 0.97
/** 장갑 길이(손목 → 손가락 끝, m) */
const GLOVE_LEN = 0.27

export type Rig = {
  root: THREE.Group
  /** 조종 막대: position.y = 엉덩이 높이, rotation.x = 몸 숙이기 */
  hips: THREE.Object3D
  armL: THREE.Object3D
  armR: THREE.Object3D
  foreL: THREE.Object3D
  foreR: THREE.Object3D
  legL: THREE.Object3D
  legR: THREE.Object3D
  /** 무릎(정강이), 허리 위 몸통 */
  kneeL: THREE.Object3D
  kneeR: THREE.Object3D
  spine: THREE.Object3D
  /** 조종 막대를 뼈에 옮긴다 */
  apply(): void
  /** 눈 자리(세계) */
  eye(out: THREE.Vector3): THREE.Vector3
}

export type People = {
  make(kind: 'keeper' | 'kicker'): Rig
  dispose(): void
}

type Joint = { bone: THREE.Bone; restQ: THREE.Quaternion; restP: THREE.Vector3; parentQ: THREE.Quaternion; parentInv: THREE.Matrix3 }

export async function loadPeople(base: string): Promise<People> {
  const loader = new GLTFLoader()
  const [player, gloves, keeperTex] = await Promise.all([
    loader.loadAsync(`${base}player.glb`),
    loader.loadAsync(`${base}gloves.glb`),
    new THREE.TextureLoader().loadAsync(`${base}keeper.jpg`),
  ])
  keeperTex.flipY = false
  keeperTex.colorSpace = THREE.SRGBColorSpace
  keeperTex.anisotropy = 4

  // 장갑 한 켤레를 왼손(모델 x < 0, 손바닥 −z)·오른손(x > 0, 손바닥 +z)으로 가르고 가운데로 옮긴다. 손가락은 +y, 엄지는 +x
  let gMesh: THREE.Mesh | null = null
  gloves.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) gMesh = o as THREE.Mesh
  })
  if (!gMesh) throw new Error('gloves')
  const gm = gMesh as THREE.Mesh
  gm.updateWorldMatrix(true, false)
  const src = gm.geometry.clone().applyMatrix4(gm.matrixWorld).toNonIndexed()
  const half = (left: boolean) => {
    const pos = src.getAttribute('position')
    const keep: number[] = []
    for (let t = 0; t < pos.count; t += 3) {
      const cx = pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)
      if (cx < 0 === left) keep.push(t, t + 1, t + 2)
    }
    const g = new THREE.BufferGeometry()
    for (const name of Object.keys(src.attributes)) {
      const a = src.getAttribute(name)
      const arr = new Float32Array(keep.length * a.itemSize)
      keep.forEach((v, i) => {
        for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = a.getComponent(v, k)
      })
      g.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize))
    }
    g.computeBoundingBox()
    const bb = g.boundingBox!
    const c = bb.getCenter(new THREE.Vector3())
    g.translate(-c.x, -c.y, -c.z)
    // 장갑 길이(y)를 GLOVE_LEN으로
    const s = GLOVE_LEN / (bb.max.y - bb.min.y)
    g.scale(s, s, s)
    return g
  }
  const gloveL = half(true), gloveR = half(false)
  const gloveMat = gm.material as THREE.Material

  const keeperMats = new Map<THREE.Material, THREE.Material>()

  function make(kind: 'keeper' | 'kicker'): Rig {
    const obj = cloneSkinned(player.scene) as THREE.Group
    const root = new THREE.Group()
    root.add(obj)
    root.updateMatrixWorld(true)
    const bones = new Map<string, THREE.Bone>()
    obj.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone)
      const m = o as THREE.SkinnedMesh
      if (m.isMesh) {
        m.castShadow = true
        m.receiveShadow = true
        m.frustumCulled = false
        if (kind === 'keeper') {
          const old = m.material as THREE.MeshStandardMaterial
          let km = keeperMats.get(old)
          if (!km) {
            const c = old.clone()
            c.map = keeperTex
            km = c
            keeperMats.set(old, km)
          }
          m.material = km
        }
      }
    })
    const bone = (n: string) => {
      const b = bones.get(n)
      if (!b) throw new Error(`bone ${n}`)
      return b
    }
    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert()
    const joint = (n: string): Joint => {
      const b = bone(n)
      const pm = new THREE.Matrix4().multiplyMatrices(rootInv, b.parent!.matrixWorld)
      const parentQ = new THREE.Quaternion()
      pm.decompose(new THREE.Vector3(), parentQ, new THREE.Vector3())
      return { bone: b, restQ: b.quaternion.clone(), restP: b.position.clone(), parentQ, parentInv: new THREE.Matrix3().setFromMatrix4(pm).invert() }
    }
    const J = {
      hips: joint('Hips'),
      armL: joint('LeftArm'),
      armR: joint('RightArm'),
      foreL: joint('LeftForeArm'),
      foreR: joint('RightForeArm'),
      legL: joint('LeftUpLeg'),
      legR: joint('RightUpLeg'),
      kneeL: joint('LeftLeg'),
      kneeR: joint('RightLeg'),
      spine: joint('Spine02'),
    }
    const head = bone('Head')

    if (kind === 'keeper') {
      // 1인칭: 머리는 카메라가 들어앉는 자리라 뼈를 줄여 감춘다. 맨손도 장갑 안으로 감춘다
      head.scale.setScalar(0.001)
      // 장갑: 서 있는 자세에서 팔뚝 → 손 방향으로 손가락을 두고 손바닥은 몸 쪽, 엄지는 앞(장갑 모델 (x, y, z) → 몸 (z, −y, x))
      const r0 = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0))
      for (const [g, fore, hand, hideHand] of [
        [gloveL, 'LeftForeArm', 'LeftHand', 'LeftHand'],
        [gloveR, 'RightForeArm', 'RightHand', 'RightHand'],
      ] as const) {
        const fp = bone(fore).getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv)
        const hp = bone(hand).getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv)
        const dir = hp.clone().sub(fp).normalize()
        const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)
        const q = new THREE.Quaternion().setFromRotationMatrix(r0).premultiply(align)
        const p = hp.clone().addScaledVector(dir, GLOVE_LEN / 2 - 0.03)
        const want = new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1))
        const foreRoot = new THREE.Matrix4().multiplyMatrices(rootInv, bone(fore).matrixWorld)
        const local = foreRoot.invert().multiply(want)
        const mesh = new THREE.Mesh(g, gloveMat)
        mesh.castShadow = true
        mesh.frustumCulled = false
        local.decompose(mesh.position, mesh.quaternion, mesh.scale)
        bone(fore).add(mesh)
        bone(hideHand).scale.setScalar(0.001)
      }
    }

    const hips = new THREE.Object3D()
    hips.position.y = HIP_Y
    const ctl = { armL: new THREE.Object3D(), armR: new THREE.Object3D(), foreL: new THREE.Object3D(), foreR: new THREE.Object3D(), legL: new THREE.Object3D(), legR: new THREE.Object3D(), kneeL: new THREE.Object3D(), kneeR: new THREE.Object3D(), spine: new THREE.Object3D() }
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v = new THREE.Vector3()
    const turn = (j: Joint, e: THREE.Euler) => {
      // 몸 기준 회전 e를 부모 뼈의 처음 방향으로 옮겨 처음 회전 앞에 붙인다
      qa.setFromEuler(e)
      qb.copy(j.parentQ).invert().multiply(qa).multiply(j.parentQ)
      j.bone.quaternion.copy(qb).multiply(j.restQ)
    }
    const up = new THREE.Vector3()
    return {
      root,
      hips,
      ...ctl,
      apply() {
        turn(J.hips, hips.rotation)
        v.set(0, hips.position.y - HIP_Y, 0).applyMatrix3(J.hips.parentInv)
        J.hips.bone.position.copy(J.hips.restP).add(v)
        turn(J.armL, ctl.armL.rotation)
        turn(J.armR, ctl.armR.rotation)
        turn(J.foreL, ctl.foreL.rotation)
        turn(J.foreR, ctl.foreR.rotation)
        turn(J.legL, ctl.legL.rotation)
        turn(J.legR, ctl.legR.rotation)
        turn(J.kneeL, ctl.kneeL.rotation)
        turn(J.kneeR, ctl.kneeR.rotation)
        turn(J.spine, ctl.spine.rotation)
      },
      eye(out) {
        root.updateMatrixWorld(true)
        head.getWorldPosition(out)
        up.set(0, 0.08, 0.02).applyQuaternion(root.quaternion)
        return out.add(up)
      },
    }
  }

  return {
    make,
    dispose() {
      keeperTex.dispose()
      gloveL.dispose()
      gloveR.dispose()
      for (const m of keeperMats.values()) m.dispose()
    },
  }
}
