// 아이템전 그림(아이템전 설계 §6, 2026-12-01 개선, 2026-12-08 멀리서도 읽히게): 상자("?" 무늬·바닥 빛·빛기둥),
// 물체(부품 여러 개 + 위험 빛무리), 폭발(흰 심·불덩이·퍼지는 고리, 하나씩 옅어진다), 차 상태 표시.
// 물체마다 부품(모양·재질·자기 좌표 변환)을 두고, 부품마다 InstancedMesh 하나로 한 번에 그린다.
// 테스트하지 않는 얇은 그리기 계층. 캔버스 안 색이라 theme 토큰 예외.
import {
  AdditiveBlending, BoxGeometry, CircleGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, FrontSide, IcosahedronGeometry, InstancedMesh,
  Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, RingGeometry, Scene, SphereGeometry,
  TorusGeometry, Vector3,
} from 'three'
import type { Vec3 } from '../course/types.ts'
import { BOX_HEIGHT } from '../items/constants.ts'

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
/** 상자 한 변(m, 그림만. 줍는 거리는 BOX_PICK_R 2.2m) */
const BOX_SIZE = 1.8
/** 상자 빛기둥 높이(m) */
const BEAM_H = 9
/** 바나나 그림 배율(맞는 거리 BANANA_HIT_R 1.8m에 가깝게) */
const BANANA_S = 1.6
/** 나 + 상대 5 */
const MARK_MAX = 6
const STARS = 3

/** camQ: 카메라 방향(빛무리 판을 카메라 쪽으로 돌린다) */
export type ItemsLayer = {
  update(d: ItemsDraw | null, marks: CarMark[], t: number, camQ?: Quaternion): void
  dispose(): void
}

type Part = { mesh: InstancedMesh; local: Matrix4; spin?: number }

const local = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(s, s, s))

/** 상자 면 무늬: 밝은 무지개 테두리와 가운데 굵은 "?"(어두운 테두리로 어떤 하늘에서도 읽힌다) */
function boxTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  if (!g) return null
  const bg = g.createLinearGradient(0, 0, 128, 128)
  bg.addColorStop(0, 'rgba(255,255,255,0.55)')
  bg.addColorStop(1, 'rgba(255,255,255,0.2)')
  g.fillStyle = bg
  g.fillRect(0, 0, 128, 128)
  const rim = g.createLinearGradient(0, 0, 128, 128)
  for (const [k, col] of [[0, '#ff5e7e'], [0.25, '#ffd23a'], [0.5, '#4dffa6'], [0.75, '#4dc3ff'], [1, '#b26bff']] as const) rim.addColorStop(k, col)
  g.strokeStyle = rim
  g.lineWidth = 12
  g.strokeRect(8, 8, 112, 112)
  g.strokeStyle = 'rgba(255,255,255,0.95)'
  g.lineWidth = 3
  g.strokeRect(16, 16, 96, 96)
  g.font = '900 84px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 10
  g.strokeStyle = 'rgba(20,16,40,0.9)'
  g.strokeText('?', 64, 70)
  g.fillStyle = '#ffffff'
  g.fillText('?', 64, 70)
  return new CanvasTexture(c)
}

/** 아래가 밝고 위로 사라지는 세로 띠(빛기둥) */
function beamTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 64
  const g = c.getContext('2d')
  if (!g) return null
  const r = g.createLinearGradient(0, 64, 0, 0)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.35, 'rgba(255,255,255,0.35)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 4, 64)
  return new CanvasTexture(c)
}

/** 가운데가 밝고 가장자리로 사라지는 원(바닥 빛·빛무리) */
function softTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  if (!g) return null
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.4, 'rgba(255,255,255,0.55)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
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
  const batches: InstancedMesh[] = []
  const inst = (geo: BufferGeometry, mat: Material, n: number) => {
    const x = new InstancedMesh(geo, mat, n)
    batches.push(x)
    x.count = 0
    x.frustumCulled = false
    scene.add(x)
    return x
  }
  const lam = (color: string) => m(new MeshLambertMaterial({ color }))
  const glow = (color: string, opacity = 1) => m(new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }))

  // 상자: 반투명 무지개 큐브 + "?" 무늬 + 안쪽 빛, 바닥 빛 웅덩이와 옅은 빛기둥(멀리·굽은 길 너머에서도 보이게)
  const tex = boxTexture()
  const soft = softTexture()
  const add = (color: string, opacity: number) =>
    m(new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, map: soft ?? undefined }))
  const boxMat = m(new MeshBasicMaterial({ color: '#7cf', transparent: true, opacity: 0.9, depthWrite: false, map: tex ?? undefined }))
  const boxes = inst(g(new BoxGeometry(BOX_SIZE, BOX_SIZE, BOX_SIZE)), boxMat, BOX_MAX)
  const boxCore = inst(g(new OctahedronGeometry(0.45)), glow('#ffffff', 0.9), BOX_MAX)
  const poolGeo = g(new CircleGeometry(1, 20))
  poolGeo.rotateX(-Math.PI / 2)
  const boxPoolMat = add('#7cf', 0.55)
  const boxPool = inst(poolGeo, boxPoolMat, BOX_MAX)
  const beamGeo = g(new CylinderGeometry(0.35, 0.6, BEAM_H, 8, 1, true))
  const beamTex = beamTexture()
  const boxBeamMat = m(new MeshBasicMaterial({ color: '#7cf', transparent: true, opacity: 0.3, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, map: beamTex ?? undefined }))
  const boxBeam = inst(beamGeo, boxBeamMat, BOX_MAX)
  // 위험 빛무리: 바닥에 놓인 바나나는 붉은 웅덩이, 폭탄은 깜빡이는 붉은 빛, 쏜 탄은 제 색 빛
  const trapPool = inst(poolGeo, add('#ff3b30', 0.6), OBJ_MAX.banana)
  const haloGeo = g(new PlaneGeometry(2, 2))
  const HALO: Partial<Record<Kind, { color: string; r: number }>> = {
    bomb: { color: '#ff3b30', r: 1.6 }, ice: { color: '#6fe8ff', r: 1.3 }, rocket: { color: '#ffb347', r: 1.2 }, bow: { color: '#ffe9b0', r: 0.9 },
  }
  const halos = Object.fromEntries(Object.entries(HALO).map(([k, h]) => [k, inst(haloGeo, add(h.color, 0.7), OBJ_MAX[k as Kind])])) as Partial<Record<Kind, InstancedMesh>>

  // 물체 부품
  const parts: Record<Kind, Part[]> = {
    banana: [
      { mesh: inst(g(new TorusGeometry(0.34, 0.13, 8, 14, Math.PI * 1.15)), lam('#ffd23a'), OBJ_MAX.banana), local: local(0, 0, 0, Math.PI / 2, 0, 0, BANANA_S) },
      { mesh: inst(g(new CylinderGeometry(0.05, 0.07, 0.22, 6)), lam('#6b4a1e'), OBJ_MAX.banana), local: local(0.34 * BANANA_S, 0, 0.05, 0, 0, 0.6, BANANA_S) },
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

  // 폭발: 흰 심 + 불덩이 + 땅에 퍼지는 고리. 더하기 섞기라 인스턴스 색을 검게 하면 그 폭발만 사라진다
  const blastMat = (geo: BufferGeometry, side = false) => inst(geo, m(new MeshBasicMaterial({
    color: '#ffffff', transparent: true, depthWrite: false, blending: AdditiveBlending, side: side ? DoubleSide : FrontSide,
  })), BLAST_MAX)
  const fireGeo = g(new IcosahedronGeometry(1, 2))
  const core = blastMat(fireGeo)
  const fire = blastMat(fireGeo)
  const ringGeo = g(new RingGeometry(0.8, 1, 40))
  ringGeo.rotateX(-Math.PI / 2)
  const ring = blastMat(ringGeo, true)
  const CORE = new Color('#fff6d8')
  const FIRE = new Color('#ff7a1a')
  const RING = new Color('#ffe08a')
  const fade = new Color()
  // 색 버퍼를 미리 만든다(첫 폭발 때 셰이더를 다시 만들며 끊기지 않게)
  for (const x of [core, fire, ring]) x.setColorAt(0, fade.setRGB(0, 0, 0))

  // 차 상태
  const shieldGeo = g(new SphereGeometry(2.6, 18, 12))
  const iceGeo = g(new BoxGeometry(2.6, 2.0, 5.2))
  const starGeo = g(new OctahedronGeometry(0.28))
  const shieldMat = m(new MeshBasicMaterial({ color: '#6cf3ff', transparent: true, opacity: 0.1, depthWrite: false, side: DoubleSide, blending: AdditiveBlending }))
  const shieldWireGeo = g(new IcosahedronGeometry(2.65, 1))
  const shieldWireMat = m(new MeshBasicMaterial({ color: '#9ff8ff', wireframe: true, transparent: true, opacity: 0.16, depthWrite: false, blending: AdditiveBlending }))
  const iceMat = m(new MeshBasicMaterial({ color: '#bff6ff', transparent: true, opacity: 0.45, depthWrite: false }))
  const starMat = m(new MeshBasicMaterial({ color: '#ffe44d' }))
  const catGeo = g(new SphereGeometry(2.4, 16, 10))
  const catMat = m(new MeshBasicMaterial({ color: '#ff9f43', transparent: true, opacity: 0.25, depthWrite: false }))
  const earGeo = g(new ConeGeometry(0.35, 0.8, 4))
  const earMat = m(new MeshBasicMaterial({ color: '#ff9f43' }))
  const marks = Array.from({ length: MARK_MAX }, () => {
    const shield = new Mesh(shieldGeo, shieldMat)
    shield.add(new Mesh(shieldWireGeo, shieldWireMat))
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
  const qi = new Quaternion()

  return {
    dispose() {
      for (const batch of batches) batch.dispose()
      for (const map of [tex, soft, beamTex]) map?.dispose()
    },
    update(d, cars, t, camQ) {
      const face = camQ ?? qi
      // 상자: 돌며 떠 있고 색이 바뀐다
      const nb = d ? Math.min(BOX_MAX, d.boxes.length) : 0
      q.setFromAxisAngle(v.set(0.4, 1, 0.2).normalize(), t * 1.8)
      for (let i = 0; i < nb; i++) {
        const b = d!.boxes[i]
        mat4.compose(v.set(b.x, b.y + Math.sin(t * 3 + i) * 0.15, b.z), q, one)
        boxes.setMatrixAt(i, mat4)
        boxCore.setMatrixAt(i, mat4)
        const gy = b.y - BOX_HEIGHT
        const pr = 1.7 + Math.sin(t * 4 + i) * 0.12
        mat4.compose(v.set(b.x, gy + 0.06, b.z), qi, sc.set(pr, 1, pr))
        boxPool.setMatrixAt(i, mat4)
        mat4.compose(v.set(b.x, gy + BEAM_H / 2, b.z), qi, one)
        boxBeam.setMatrixAt(i, mat4)
      }
      for (const x of [boxes, boxCore, boxPool, boxBeam]) {
        x.count = nb
        x.instanceMatrix.needsUpdate = true
      }
      boxMat.color.copy(hue.setHSL((t * 0.15) % 1, 0.75, 0.7))
      boxPoolMat.color.copy(hue)
      boxBeamMat.color.copy(hue)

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
        const halo = halos[o.kind]
        if (halo) {
          const r = HALO[o.kind]!.r * (o.kind === 'bomb' ? 1 + 0.25 * Math.sin(t * 14) : 1)
          mat4.compose(v.set(o.pos.x, o.pos.y + (o.kind === 'bomb' ? 0.1 : 0), o.pos.z), face, sc.set(r, r, r))
          halo.setMatrixAt(k, mat4)
        }
        if (o.kind === 'banana') {
          const r = 1.5 + 0.15 * Math.sin(t * 5 + o.id)
          mat4.compose(v.set(o.pos.x, o.pos.y + lift - 0.25, o.pos.z), qi, sc.set(r, 1, r))
          trapPool.setMatrixAt(k, mat4)
        }
      }
      for (const [kind, halo] of Object.entries(halos) as [Kind, InstancedMesh][]) {
        halo.count = counts.get(kind) ?? 0
        halo.instanceMatrix.needsUpdate = true
      }
      trapPool.count = counts.get('banana') ?? 0
      trapPool.instanceMatrix.needsUpdate = true
      for (const kind of Object.keys(parts) as Kind[]) {
        for (const p of parts[kind]) {
          p.mesh.count = counts.get(kind) ?? 0
          p.mesh.instanceMatrix.needsUpdate = true
        }
      }
      // 폭탄 불꽃은 깜빡인다
      parts.bomb[2].mesh.visible = Math.floor(t * 8) % 2 === 0

      // 폭발: 커지며 옅어진다(폭발마다 따로). 흰 심은 빨리 사라지고 고리는 멀리 퍼진다
      let nbl = 0
      for (const b of d?.blasts ?? []) {
        if (nbl >= BLAST_MAX) break
        const a = Math.min(1, Math.max(0, b.age))
        const grow = Math.min(1, a * 2.2)
        const left = 1 - a
        const rc = Math.max(0.3, b.r * 0.45 * Math.min(1, a * 4))
        mat4.compose(v.set(b.pos.x, b.pos.y + 0.6, b.pos.z), qi, sc.set(rc, rc, rc))
        core.setMatrixAt(nbl, mat4)
        core.setColorAt(nbl, fade.copy(CORE).multiplyScalar(Math.max(0, 1 - a * 2.2)))
        const rf = Math.max(0.3, b.r * 0.75 * grow)
        mat4.compose(v.set(b.pos.x, b.pos.y + 0.4 + a * 1.2, b.pos.z), qi, sc.set(rf, rf * 0.85, rf))
        fire.setMatrixAt(nbl, mat4)
        fire.setColorAt(nbl, fade.copy(FIRE).multiplyScalar(0.8 * left * left))
        const rr = b.r * (0.2 + 1.1 * a)
        mat4.compose(v.set(b.pos.x, b.pos.y + 0.1, b.pos.z), qi, sc.set(rr, 1, rr))
        ring.setMatrixAt(nbl, mat4)
        ring.setColorAt(nbl, fade.copy(RING).multiplyScalar(0.9 * left))
        nbl++
      }
      for (const x of [core, fire, ring]) {
        x.count = nbl
        x.instanceMatrix.needsUpdate = true
        if (x.instanceColor) x.instanceColor.needsUpdate = true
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
        mk.shield.position.set(c.pos.x, c.pos.y + 0.3, c.pos.z)
        mk.shield.scale.setScalar(1 + Math.sin(t * 6) * 0.03)
        mk.shield.rotation.y = t * 0.8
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
