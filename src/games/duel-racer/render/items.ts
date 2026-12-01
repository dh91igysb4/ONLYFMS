// 아이템전 그림(아이템전 설계 §6): 상자, 바나나, 탄, 차 상태(실드 구·얼음 상자·기절 별).
// 테스트하지 않는 얇은 그리기 계층. 캔버스 안 색이라 theme 토큰 예외.
import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, OctahedronGeometry, Quaternion, Scene, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import type { Vec3 } from '../course/types.ts'

export type CarMark = { pos: Vec3; stun: boolean; freeze: boolean; shield: boolean; cat?: boolean } | null
export type ItemsDraw = {
  boxes: Vec3[]
  objects: { id: number; kind: 'banana' | 'ice' | 'bow' | 'bomb' | 'orb' | 'rocket' | 'drone'; pos: Vec3; yaw: number }[]
  blasts?: { pos: Vec3; r: number; age: number }[]
}

const BOX_MAX = 64
const BANANA_MAX = 48
const BOLT_MAX = 48
/** 나 + 상대 5 */
const MARK_MAX = 6
const STARS = 3
const LOB_MAX = 24
const FLY_MAX = 16
const BLAST_MAX = 12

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
  const bombs = inst(g(new SphereGeometry(0.55, 12, 8)), m(new MeshLambertMaterial({ color: '#2b2b33' })), LOB_MAX)
  const orbs = inst(g(new SphereGeometry(0.5, 12, 8)), m(new MeshBasicMaterial({ color: '#b98cff' })), LOB_MAX)
  const rocketGeo = g(new CylinderGeometry(0.22, 0.22, 1.6, 8))
  rocketGeo.rotateX(Math.PI / 2)
  const rockets = inst(rocketGeo, m(new MeshLambertMaterial({ color: '#e5483b' })), FLY_MAX)
  const drones = inst(g(new BoxGeometry(1.4, 0.3, 1.4)), m(new MeshLambertMaterial({ color: '#5d6470' })), FLY_MAX)
  const blastMat = m(new MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.45, depthWrite: false }))
  const blasts = inst(g(new SphereGeometry(1, 16, 10)), blastMat, BLAST_MAX)

  const shieldGeo = g(new SphereGeometry(2.6, 18, 12))
  const iceGeo = g(new BoxGeometry(2.6, 2.0, 5.2))
  const starGeo = g(new OctahedronGeometry(0.28))
  const shieldMat = m(new MeshBasicMaterial({ color: '#6cf3ff', transparent: true, opacity: 0.28, depthWrite: false, side: DoubleSide }))
  const iceMat = m(new MeshBasicMaterial({ color: '#bff6ff', transparent: true, opacity: 0.45, depthWrite: false }))
  const starMat = m(new MeshBasicMaterial({ color: '#ffe44d' }))
  const catGeo = g(new SphereGeometry(2.4, 16, 10))
  const catMat = m(new MeshBasicMaterial({ color: '#ff9f43', transparent: true, opacity: 0.25, depthWrite: false }))
  const earGeo = g(new ConeGeometry(0.35, 0.8, 4))
  const earMat = m(new MeshBasicMaterial({ color: '#ff9f43' }))
  const marks = Array.from({ length: MARK_MAX }, () => {
    const shield = new Mesh(shieldGeo, shieldMat)
    const ice = new Mesh(iceGeo, iceMat)
    const stars = Array.from({ length: STARS }, () => new Mesh(starGeo, starMat))
    const cat = new Mesh(catGeo, catMat)
    const ears = [new Mesh(earGeo, earMat), new Mesh(earGeo, earMat)]
    for (const x of [shield, ice, ...stars, cat, ...ears]) { x.visible = false; scene.add(x) }
    return { shield, ice, stars, cat, ears }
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
      const counts = new Map<InstancedMesh, number>()
      const put = (mesh: InstancedMesh, max: number) => {
        const k = counts.get(mesh) ?? 0
        if (k >= max) return
        mesh.setMatrixAt(k, mat4)
        counts.set(mesh, k + 1)
      }
      for (const o of d?.objects ?? []) {
        if (o.kind === 'banana') {
          q.setFromAxisAngle(up, o.id % 7)
          mat4.compose(v.set(o.pos.x, o.pos.y - 0.3, o.pos.z), q, one)
          put(bananas, BANANA_MAX)
          continue
        }
        q.setFromAxisAngle(up, o.kind === 'drone' ? t * 6 : o.yaw)
        mat4.compose(v.set(o.pos.x, o.pos.y, o.pos.z), q, one)
        if (o.kind === 'ice') put(iceBolts, BOLT_MAX)
        else if (o.kind === 'bow') put(arrows, BOLT_MAX)
        else if (o.kind === 'bomb') put(bombs, LOB_MAX)
        else if (o.kind === 'orb') put(orbs, LOB_MAX)
        else if (o.kind === 'rocket') put(rockets, FLY_MAX)
        else if (o.kind === 'drone') put(drones, FLY_MAX)
      }
      // 폭발: 반경까지 커지며 옅어진다
      q.identity()
      for (const b of d?.blasts ?? []) {
        const sc = Math.max(0.3, b.r * Math.min(1, b.age * 1.6))
        mat4.compose(v.set(b.pos.x, b.pos.y, b.pos.z), q, new Vector3(sc, sc, sc))
        put(blasts, BLAST_MAX)
      }
      blastMat.opacity = 0.45
      for (const x of [bananas, iceBolts, arrows, bombs, orbs, rockets, drones, blasts]) {
        x.count = counts.get(x) ?? 0
        x.instanceMatrix.needsUpdate = true
      }
      // 차 상태
      marks.forEach((mk, i) => {
        const c = cars[i] ?? null
        mk.shield.visible = !!c?.shield
        mk.ice.visible = !!c?.freeze
        for (const s of mk.stars) s.visible = !!c?.stun
        mk.cat.visible = !!c?.cat
        for (const e of mk.ears) e.visible = !!c?.cat
        if (!c) return
        mk.cat.position.set(c.pos.x, c.pos.y + 0.3, c.pos.z)
        mk.ears.forEach((e, k) => e.position.set(c.pos.x + (k ? 0.7 : -0.7), c.pos.y + 1.9, c.pos.z))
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
