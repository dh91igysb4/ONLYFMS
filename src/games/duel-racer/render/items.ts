// 아이템전 그림(아이템전 설계 §6, 2026-12-01 개선): 상자("?" 무늬), 물체(부품 여러 개), 폭발(불덩이 + 퍼지는 고리), 차 상태 표시.
// 물체마다 부품(모양·재질·자기 좌표 변환)을 두고, 부품마다 InstancedMesh 하나로 한 번에 그린다.
// 테스트하지 않는 얇은 그리기 계층. 캔버스 안 색이라 theme 토큰 예외.
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, IcosahedronGeometry, InstancedMesh,
  Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, Quaternion, RingGeometry, Scene, SphereGeometry,
  TorusGeometry, Vector3,
} from 'three'
import type { Vec3 } from '../course/types.ts'

export type CarMark = { pos: Vec3; stun: boolean; freeze: boolean; shield: boolean; cat?: boolean } | null
type Kind = 'banana' | 'ice' | 'bow' | 'bomb' | 'orb' | 'rocket' | 'drone'
export type ItemsDraw = {
  boxes: Vec3[]
  objects: { id: number; kind: Kind; pos: Vec3; yaw: number }[]
  blasts?: { pos: Vec3; r: number; age: number }[]
}

const BOX_MAX = 64
/** 종류마다 한 번에 그리는 최대 수 */
const OBJ_MAX: Record<Kind, number> = { banana: 48, ice: 48, bow: 48, bomb: 24, orb: 24, rocket: 16, drone: 16 }
const BLAST_MAX = 12
/** 나 + 상대 5 */
const MARK_MAX = 6
const STARS = 3

export type ItemsLayer = { update(d: ItemsDraw | null, marks: CarMark[], t: number): void }

type Part = { mesh: InstancedMesh; local: Matrix4; spin?: number }

const local = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(s, s, s))

/** 상자 면 무늬: 둥근 테두리와 가운데 "?" */
function boxTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  if (!g) return null
  g.fillStyle = 'rgba(255,255,255,0.18)'
  g.fillRect(0, 0, 64, 64)
  g.strokeStyle = 'rgba(255,255,255,0.9)'
  g.lineWidth = 5
  g.strokeRect(4, 4, 56, 56)
  g.fillStyle = '#ffffff'
  g.font = 'bold 44px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('?', 32, 35)
  return new CanvasTexture(c)
}

export function createItemsLayer(
  scene: Scene,
  g: <T extends BufferGeometry>(x: T) => T,
  m: <T extends Material>(x: T) => T,
): ItemsLayer {
  const mat4 = new Matrix4()
  const base = new Matrix4()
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
  const lam = (color: string) => m(new MeshLambertMaterial({ color }))
  const glow = (color: string, opacity = 1) => m(new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }))

  // 상자: 반투명 무지개 큐브 + "?" 무늬 + 안쪽 빛
  const tex = boxTexture()
  const boxMat = m(new MeshBasicMaterial({ color: '#7cf', transparent: true, opacity: 0.75, depthWrite: false, map: tex ?? undefined }))
  const boxes = inst(g(new BoxGeometry(1.4, 1.4, 1.4)), boxMat, BOX_MAX)
  const boxCore = inst(g(new OctahedronGeometry(0.35)), glow('#ffffff', 0.85), BOX_MAX)

  // 물체 부품
  const parts: Record<Kind, Part[]> = {
    banana: [
      { mesh: inst(g(new TorusGeometry(0.34, 0.13, 8, 14, Math.PI * 1.15)), lam('#ffd23a'), OBJ_MAX.banana), local: local(0, 0, 0, Math.PI / 2) },
      { mesh: inst(g(new CylinderGeometry(0.05, 0.07, 0.22, 6)), lam('#6b4a1e'), OBJ_MAX.banana), local: local(0.34, 0, 0.05, 0, 0, 0.6) },
    ],
    ice: [
      { mesh: inst(g(new IcosahedronGeometry(0.45, 0)), glow('#c8f7ff', 0.9), OBJ_MAX.ice), local: local(0, 0, 0, 0, 0, 0, 1), spin: 7 },
      { mesh: inst(g(new ConeGeometry(0.22, 1.2, 6)), glow('#8ae8ff', 0.5), OBJ_MAX.ice), local: local(0, 0, -0.8, -Math.PI / 2) },
    ],
    bow: [
      { mesh: inst(g(new CylinderGeometry(0.05, 0.05, 1.5, 6)), lam('#8a5a2b'), OBJ_MAX.bow), local: local(0, 0, 0, Math.PI / 2) },
      { mesh: inst(g(new ConeGeometry(0.13, 0.32, 6)), lam('#c9ced6'), OBJ_MAX.bow), local: local(0, 0, 0.9, Math.PI / 2) },
      { mesh: inst(g(new BoxGeometry(0.28, 0.02, 0.24)), lam('#e5483b'), OBJ_MAX.bow), local: local(0, 0, -0.65) },
    ],
    bomb: [
      { mesh: inst(g(new SphereGeometry(0.55, 14, 10)), lam('#26262e'), OBJ_MAX.bomb), local: local() },
      { mesh: inst(g(new CylinderGeometry(0.06, 0.06, 0.35, 6)), lam('#c9a46a'), OBJ_MAX.bomb), local: local(0, 0.62, 0, 0, 0, 0.3) },
      { mesh: inst(g(new SphereGeometry(0.14, 8, 6)), glow('#ffd23a'), OBJ_MAX.bomb), local: local(0.1, 0.82, 0) },
    ],
    orb: [
      { mesh: inst(g(new SphereGeometry(0.42, 14, 10)), glow('#e3d2ff'), OBJ_MAX.orb), local: local() },
      { mesh: inst(g(new SphereGeometry(0.8, 14, 10)), glow('#a77bff', 0.35), OBJ_MAX.orb), local: local() },
      { mesh: inst(g(new TorusGeometry(0.75, 0.05, 6, 20)), glow('#ffe44d'), OBJ_MAX.orb), local: local(0, 0, 0, Math.PI / 2), spin: 9 },
    ],
    rocket: [
      { mesh: inst(g(new CylinderGeometry(0.22, 0.22, 1.3, 10)), lam('#e9ecef'), OBJ_MAX.rocket), local: local(0, 0, 0, Math.PI / 2) },
      { mesh: inst(g(new ConeGeometry(0.22, 0.5, 10)), lam('#e5483b'), OBJ_MAX.rocket), local: local(0, 0, 0.9, Math.PI / 2) },
      { mesh: inst(g(new BoxGeometry(0.9, 0.04, 0.35)), lam('#e5483b'), OBJ_MAX.rocket), local: local(0, 0, -0.5) },
      { mesh: inst(g(new BoxGeometry(0.04, 0.9, 0.35)), lam('#e5483b'), OBJ_MAX.rocket), local: local(0, 0, -0.5) },
      { mesh: inst(g(new ConeGeometry(0.2, 0.9, 8)), glow('#ffb347', 0.85), OBJ_MAX.rocket), local: local(0, 0, -1.1, -Math.PI / 2) },
    ],
    drone: [
      { mesh: inst(g(new BoxGeometry(0.9, 0.3, 0.9)), lam('#4a505b'), OBJ_MAX.drone), local: local() },
      { mesh: inst(g(new BoxGeometry(1.9, 0.08, 0.12)), lam('#2b2f36'), OBJ_MAX.drone), local: local(0, 0.1, 0, 0, Math.PI / 4) },
      { mesh: inst(g(new BoxGeometry(1.9, 0.08, 0.12)), lam('#2b2f36'), OBJ_MAX.drone), local: local(0, 0.1, 0, 0, -Math.PI / 4) },
      ...[[0.67, 0.67], [-0.67, 0.67], [0.67, -0.67], [-0.67, -0.67]].map(([x, z]) => ({
        mesh: inst(g(new CylinderGeometry(0.42, 0.42, 0.02, 12)), glow('#c9ced6', 0.5), OBJ_MAX.drone), local: local(x, 0.2, z),
      })),
      { mesh: inst(g(new SphereGeometry(0.1, 8, 6)), glow('#ff4d4d'), OBJ_MAX.drone), local: local(0, -0.2, 0) },
    ],
  }

  // 폭발: 불덩이 + 땅에 퍼지는 고리
  const fireMat = m(new MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.6, depthWrite: false }))
  const ringMat = m(new MeshBasicMaterial({ color: '#fff1a8', transparent: true, opacity: 0.7, depthWrite: false, side: DoubleSide }))
  const fire = inst(g(new SphereGeometry(1, 16, 10)), fireMat, BLAST_MAX)
  const ringGeo = g(new RingGeometry(0.85, 1, 32))
  ringGeo.rotateX(-Math.PI / 2)
  const ring = inst(ringGeo, ringMat, BLAST_MAX)

  // 차 상태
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
  const spinM = new Matrix4()
  const sc = new Vector3()

  return {
    update(d, cars, t) {
      // 상자: 돌며 떠 있고 색이 바뀐다
      const nb = d ? Math.min(BOX_MAX, d.boxes.length) : 0
      q.setFromAxisAngle(v.set(0.4, 1, 0.2).normalize(), t * 1.8)
      for (let i = 0; i < nb; i++) {
        const b = d!.boxes[i]
        mat4.compose(v.set(b.x, b.y + Math.sin(t * 3 + i) * 0.15, b.z), q, one)
        boxes.setMatrixAt(i, mat4)
        boxCore.setMatrixAt(i, mat4)
      }
      boxes.count = boxCore.count = nb
      boxes.instanceMatrix.needsUpdate = boxCore.instanceMatrix.needsUpdate = true
      boxMat.color.copy(hue.setHSL((t * 0.15) % 1, 0.75, 0.7))

      // 물체: 부품마다 기준 변환 × 자기 변환
      const counts = new Map<Kind, number>()
      for (const o of d?.objects ?? []) {
        const k = counts.get(o.kind) ?? 0
        if (k >= OBJ_MAX[o.kind]) continue
        counts.set(o.kind, k + 1)
        const yaw = o.kind === 'banana' ? o.id % 7 : o.kind === 'drone' ? 0 : o.yaw
        q.setFromAxisAngle(up, yaw)
        const lift = o.kind === 'banana' ? -0.3 : 0
        base.compose(v.set(o.pos.x, o.pos.y + lift, o.pos.z), q, one)
        for (const p of parts[o.kind]) {
          mat4.multiplyMatrices(base, p.local)
          if (p.spin) mat4.multiply(spinM.makeRotationZ(t * p.spin))
          p.mesh.setMatrixAt(k, mat4)
        }
      }
      for (const kind of Object.keys(parts) as Kind[]) {
        for (const p of parts[kind]) {
          p.mesh.count = counts.get(kind) ?? 0
          p.mesh.instanceMatrix.needsUpdate = true
        }
      }
      // 폭탄 불꽃은 깜빡인다
      parts.bomb[2].mesh.visible = Math.floor(t * 8) % 2 === 0

      // 폭발: 커지며 옅어진다
      let nbl = 0
      for (const b of d?.blasts ?? []) {
        if (nbl >= BLAST_MAX) break
        const a = Math.min(1, b.age)
        const r = Math.max(0.3, b.r * Math.min(1, a * 1.8))
        q.identity()
        mat4.compose(v.set(b.pos.x, b.pos.y + 0.4, b.pos.z), q, sc.set(r * 0.7, r * 0.7, r * 0.7))
        fire.setMatrixAt(nbl, mat4)
        mat4.compose(v.set(b.pos.x, b.pos.y + 0.1, b.pos.z), q, sc.set(b.r * a, 1, b.r * a))
        ring.setMatrixAt(nbl, mat4)
        nbl++
      }
      const newest = Math.min(...(d?.blasts ?? []).map((b) => b.age), 1)
      fireMat.opacity = 0.65 * (1 - newest)
      ringMat.opacity = 0.75 * (1 - newest)
      fire.count = ring.count = nbl
      fire.instanceMatrix.needsUpdate = ring.instanceMatrix.needsUpdate = true

      // 차 상태
      marks.forEach((mk, i) => {
        const c = cars[i] ?? null
        mk.shield.visible = !!c?.shield
        mk.ice.visible = !!c?.freeze
        for (const s of mk.stars) s.visible = !!c?.stun
        mk.cat.visible = !!c?.cat
        for (const e of mk.ears) e.visible = !!c?.cat
        if (!c) return
        mk.shield.position.set(c.pos.x, c.pos.y + 0.3, c.pos.z)
        mk.shield.scale.setScalar(1 + Math.sin(t * 6) * 0.03)
        mk.ice.position.set(c.pos.x, c.pos.y + 0.2, c.pos.z)
        mk.cat.position.set(c.pos.x, c.pos.y + 0.3, c.pos.z)
        mk.ears.forEach((e, k) => e.position.set(c.pos.x + (k ? 0.7 : -0.7), c.pos.y + 1.9, c.pos.z))
        mk.stars.forEach((s, k) => {
          const a = t * 4 + (k * Math.PI * 2) / STARS
          s.position.set(c.pos.x + Math.cos(a) * 0.9, c.pos.y + 1.6, c.pos.z + Math.sin(a) * 0.9)
          s.rotation.y = t * 5
        })
      })
    },
  }
}
