// 아이템전 그림(아이템전 설계 §6): 상자, 바나나, 탄, 차 상태(실드 구·얼음 상자·기절 별).
// 테스트하지 않는 얇은 그리기 계층. 캔버스 안 색이라 theme 토큰 예외.
import {
  BoxGeometry, BufferGeometry, Color, DoubleSide, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  OctahedronGeometry, Quaternion, Scene, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import type { Vec3 } from '../course/types.ts'

export type CarMark = { pos: Vec3; stun: boolean; freeze: boolean; shield: boolean } | null
export type ItemsDraw = {
  boxes: Vec3[]
  objects: { id: number; kind: 'banana' | 'ice' | 'bow'; pos: Vec3; yaw: number }[]
}

const BOX_MAX = 64
const BANANA_MAX = 48
const BOLT_MAX = 48
/** 나 + 상대 5 */
const MARK_MAX = 6
const STARS = 3

export type ItemsLayer = { update(d: ItemsDraw | null, marks: CarMark[], t: number): void }

export function createItemsLayer(
  scene: Scene,
  g: <T extends BufferGeometry>(x: T) => T,
  m: <T extends Material>(x: T) => T,
): ItemsLayer {
  const mat4 = new Matrix4()
  const q = new Quaternion()
  const up = new Vector3(0, 1, 0)
  const v = new Vector3()
  const one = new Vector3(1, 1, 1)
  const inst = (geo: BufferGeometry, mat: Material, n: number) => {
    const x = new InstancedMesh(geo, mat, n)
    x.count = 0
    x.frustumCulled = false
    scene.add(x)
    return x
  }
  const boxMat = m(new MeshBasicMaterial({ color: '#7cf', transparent: true, opacity: 0.6, depthWrite: false }))
  const boxes = inst(g(new BoxGeometry(1.3, 1.3, 1.3)), boxMat, BOX_MAX)
  const bananas = inst(g(new TorusGeometry(0.32, 0.12, 6, 10, Math.PI * 1.2)), m(new MeshLambertMaterial({ color: '#ffd23a' })), BANANA_MAX)
  const iceBolts = inst(g(new BoxGeometry(0.22, 0.22, 1.4)), m(new MeshBasicMaterial({ color: '#9ff3ff' })), BOLT_MAX)
  const arrows = inst(g(new BoxGeometry(0.1, 0.1, 1.5)), m(new MeshBasicMaterial({ color: '#c58a42' })), BOLT_MAX)

  const shieldGeo = g(new SphereGeometry(2.6, 18, 12))
  const iceGeo = g(new BoxGeometry(2.6, 2.0, 5.2))
  const starGeo = g(new OctahedronGeometry(0.28))
  const shieldMat = m(new MeshBasicMaterial({ color: '#6cf3ff', transparent: true, opacity: 0.28, depthWrite: false, side: DoubleSide }))
  const iceMat = m(new MeshBasicMaterial({ color: '#bff6ff', transparent: true, opacity: 0.45, depthWrite: false }))
  const starMat = m(new MeshBasicMaterial({ color: '#ffe44d' }))
  const marks = Array.from({ length: MARK_MAX }, () => {
    const shield = new Mesh(shieldGeo, shieldMat)
    const ice = new Mesh(iceGeo, iceMat)
    const stars = Array.from({ length: STARS }, () => new Mesh(starGeo, starMat))
    for (const x of [shield, ice, ...stars]) { x.visible = false; scene.add(x) }
    return { shield, ice, stars }
  })
  const hue = new Color()

  return {
    update(d, cars, t) {
      // 상자: 돌면서 색이 바뀐다
      const nb = d ? Math.min(BOX_MAX, d.boxes.length) : 0
      q.setFromAxisAngle(v.set(0.4, 1, 0.2).normalize(), t * 1.8)
      for (let i = 0; i < nb; i++) {
        const b = d!.boxes[i]
        mat4.compose(v.set(b.x, b.y + Math.sin(t * 3 + i) * 0.15, b.z), q, one)
        boxes.setMatrixAt(i, mat4)
      }
      boxes.count = nb
      boxes.instanceMatrix.needsUpdate = true
      boxMat.color.copy(hue.setHSL((t * 0.15) % 1, 0.8, 0.65))
      // 물체
      let nn = 0, ni = 0, na = 0
      for (const o of d?.objects ?? []) {
        if (o.kind === 'banana' && nn < BANANA_MAX) {
          q.setFromAxisAngle(up, o.id % 7)
          mat4.compose(v.set(o.pos.x, o.pos.y - 0.3, o.pos.z), q, one)
          bananas.setMatrixAt(nn++, mat4)
        } else if (o.kind !== 'banana') {
          q.setFromAxisAngle(up, o.yaw)
          mat4.compose(v.set(o.pos.x, o.pos.y, o.pos.z), q, one)
          if (o.kind === 'ice' && ni < BOLT_MAX) iceBolts.setMatrixAt(ni++, mat4)
          else if (o.kind === 'bow' && na < BOLT_MAX) arrows.setMatrixAt(na++, mat4)
        }
      }
      bananas.count = nn
      iceBolts.count = ni
      arrows.count = na
      for (const x of [bananas, iceBolts, arrows]) x.instanceMatrix.needsUpdate = true
      // 차 상태
      marks.forEach((mk, i) => {
        const c = cars[i] ?? null
        mk.shield.visible = !!c?.shield
        mk.ice.visible = !!c?.freeze
        for (const s of mk.stars) s.visible = !!c?.stun
        if (!c) return
        mk.shield.position.set(c.pos.x, c.pos.y + 0.3, c.pos.z)
        mk.ice.position.set(c.pos.x, c.pos.y + 0.2, c.pos.z)
        mk.stars.forEach((s, k) => {
          const a = t * 4 + (k * Math.PI * 2) / STARS
          s.position.set(c.pos.x + Math.cos(a) * 0.9, c.pos.y + 1.6, c.pos.z + Math.sin(a) * 0.9)
          s.rotation.y = t * 5
        })
      })
    },
  }
}
