// 캠퍼스 3D 나무: 줄기 + 잎 뭉치 판(투명 잎 그림을 붙인 네모 판 여럿)으로 만든 갓. 잎 그림은 코드로 그린다.
// 판의 법선은 갓 가운데에서 바깥을 보게 두어(판마다 따로 비치지 않고) 갓 전체가 둥근 덩이처럼 빛을 받는다.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { DetItem, Scene } from './data.ts'

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x ^= x >>> 13
  x = Math.imul(x, 0xc2b2ae35)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

/** 잎 뭉치 그림(알파): 'broad' 넓은 잎, 'needle' 바늘잎. 색은 흰빛 회색 단계(나무마다 색을 곱한다) */
function leafTexture(kind: 'broad' | 'needle', S: number): THREE.Texture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = S
  const g = cv.getContext('2d')!
  const r = rng(kind === 'broad' ? 11 : 23)
  g.clearRect(0, 0, S, S)
  // 가운데는 빽빽하게(멀리서 줄어든 그림에서도 덩이로 남게), 가장자리만 잎 모양으로 성기게
  const n = kind === 'broad' ? 420 : 620
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2
    const d = Math.pow(r(), 0.7) * 0.43
    const x = S * (0.5 + Math.cos(a) * d), y = S * (0.5 + Math.sin(a) * d)
    const v = Math.round(150 + r() * 105)
    g.fillStyle = `rgb(${v},${v},${v})`
    g.save()
    g.translate(x, y)
    g.rotate(r() * Math.PI * 2)
    g.beginPath()
    if (kind === 'broad') g.ellipse(0, 0, S * 0.045, S * 0.022, 0, 0, Math.PI * 2)
    else g.ellipse(0, 0, S * 0.055, S * 0.006, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  // 잔가지
  g.strokeStyle = 'rgba(90,80,70,0.9)'
  g.lineWidth = S / 160
  for (let i = 0; i < 5; i++) {
    g.beginPath()
    g.moveTo(S / 2, S / 2)
    const a = r() * Math.PI * 2
    g.lineTo(S * (0.5 + Math.cos(a) * 0.35), S * (0.5 + Math.sin(a) * 0.35))
    g.stroke()
  }
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/**
 * 갓 하나(반지름 1, 가운데 원점): 잎 판 count장. shape 'round'는 둥근 갓, 'cone'은 위로 좁아지는 원뿔(높이 1, 밑이 원점).
 * 꼭짓점 색(회색)은 갓 안쪽·아래일수록 어둡게(그늘)
 */
function crownGeometry(count: number, shape: 'round' | 'cone', seed: number): THREE.BufferGeometry {
  const r = rng(seed)
  const parts: THREE.BufferGeometry[] = []
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < count; i++) {
    let p: THREE.Vector3
    if (shape === 'round') {
      // 공 껍질 가까이(반지름 0.55~1)
      const u = r() * 2 - 1, a = r() * Math.PI * 2, rr = 0.55 + 0.45 * Math.cbrt(r())
      const s = Math.sqrt(1 - u * u)
      p = new THREE.Vector3(Math.cos(a) * s * rr, u * rr, Math.sin(a) * s * rr)
    } else {
      const h = r()
      const rad = (1 - h) * (0.55 + 0.45 * r())
      const a = r() * Math.PI * 2
      p = new THREE.Vector3(Math.cos(a) * rad, h, Math.sin(a) * rad)
    }
    const size = shape === 'round' ? 0.62 + r() * 0.3 : 0.34 + r() * 0.2 * (1 - p.y)
    const q = new THREE.PlaneGeometry(size, size)
    // 판을 아무렇게나 돌리되 너무 옆으로 누운 판은 덜 나오게
    const e = new THREE.Euler(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI)
    q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e))
    q.translate(p.x, p.y, p.z)
    // 법선: 갓 가운데(원뿔은 같은 높이의 축)에서 바깥으로, 위쪽으로 조금 기울여
    const c = shape === 'round' ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(0, p.y, 0)
    const nrm = p.clone().sub(c).normalize().addScaledVector(up, 0.35).normalize()
    const nAttr = q.getAttribute('normal')
    for (let k = 0; k < nAttr.count; k++) nAttr.setXYZ(k, nrm.x, nrm.y, nrm.z)
    // 그늘: 안쪽(가운데에 가까움)·아래쪽일수록 어둡게
    const depth = shape === 'round' ? p.length() : Math.min(1, Math.hypot(p.x, p.z) / Math.max(0.05, 1 - p.y))
    const low = shape === 'round' ? (1 - p.y) / 2 : 0.5 - p.y * 0.5
    const v = Math.max(0.35, Math.min(1, 0.45 + 0.6 * depth - 0.25 * low))
    const cs = new Float32Array(nAttr.count * 3).fill(v)
    q.setAttribute('color', new THREE.BufferAttribute(cs, 3))
    parts.push(q)
  }
  const g = mergeGeometries(parts, false)!
  parts.forEach((x) => x.dispose())
  return g
}

/** 갓 속을 채우는 어두운 덩이(판 사이로 하늘이 비치지 않게) */
function coreGeometry(shape: 'round' | 'cone'): THREE.BufferGeometry {
  const g = shape === 'round' ? new THREE.IcosahedronGeometry(0.62, 2) : new THREE.ConeGeometry(0.5, 0.9, 10).translate(0, 0.45, 0)
  const n = g.getAttribute('position').count
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.42), 3))
  return g
}

/** 나무: 줄기 하나 + 종류별 갓(활엽 둥근 갓, 벚나무 넓은 갓, 소나무 원뿔), 크기는 자리마다 조금씩 다르게 */
export function trees(scene: Scene, m: number, coarse: boolean): THREE.Object3D {
  const group = new THREE.Group()
  const list = scene.trees
  const bark = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.95 })
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.26, 1, 9).translate(0, 0.5, 0)
  const trunk = new THREE.InstancedMesh(trunkGeo, bark, list.length)
  const broad = leafTexture('broad', coarse ? 128 : 256)
  const needle = leafTexture('needle', coarse ? 128 : 256)
  const N = coarse ? 28 : 70
  type Kind = { shape: 'round' | 'cone'; tex: THREE.Texture; color: number; items: number[] }
  const kinds: Record<string, Kind> = {
    tree: { shape: 'round', tex: broad, color: 0x4f7d3c, items: [] },
    court: { shape: 'round', tex: broad, color: 0x517838, items: [] },
    cherry: { shape: 'round', tex: broad, color: 0x8a7563, items: [] },
    shrub: { shape: 'round', tex: broad, color: 0x49642c, items: [] },
    pine: { shape: 'cone', tex: needle, color: 0x355c33, items: [] },
  }
  const mat = new THREE.Matrix4()
  const col = new THREE.Color()
  list.forEach(([x, y, z, kind], i) => {
    const s = (list[i][3] === 'shrub' ? .31 : 1) * (0.8 + hash(i * 3 + 1) * 0.45)
    const k = kinds[kind] ? kind : 'tree'
    const trunkH = k === 'court' ? 6.7 : (k === 'pine' ? 2.6 : 3.4) * s
    mat.compose(new THREE.Vector3(x * m, z * m, y * m), new THREE.Quaternion(), new THREE.Vector3(1, trunkH, 1))
    trunk.setMatrixAt(i, mat)
    kinds[k].items.push(i)
  })
  trunk.castShadow = true
  trunk.receiveShadow = true
  group.add(trunk)
  for (const [k, def] of Object.entries(kinds)) {
    if (def.items.length === 0) continue
    // 같은 종류도 갓 모양 셋을 돌려 쓴다(모두 같아 보이지 않게)
    const VAR = 3
    for (let v = 0; v < VAR; v++) {
      const items = def.items.filter((_, n) => n % VAR === v)
      if (items.length === 0) continue
      const leafMat = new THREE.MeshStandardMaterial({ map: def.tex, alphaTest: 0.4, alphaToCoverage: !coarse, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82 })
      const coreMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
      const leaves = new THREE.InstancedMesh(crownGeometry(N, def.shape, 101 + v * 17 + k.length * 5), leafMat, items.length)
      const core = new THREE.InstancedMesh(coreGeometry(def.shape), coreMat, items.length)
      items.forEach((i, n) => {
        const [x, y, z] = list[i]
        const s = (list[i][3] === 'shrub' ? .31 : 1) * (0.8 + hash(i * 3 + 1) * 0.45)
        const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(i * 3 + 2) * Math.PI * 2)
        if (k === 'court') mat.compose(new THREE.Vector3(x * m, z * m + 8.5, y * m), rot, new THREE.Vector3(4.1, 3.2, 4.1))
        else if (k === 'shrub') mat.compose(new THREE.Vector3(x * m, z * m + 3.1 * s, y * m), rot, new THREE.Vector3(3.2 * s, 3.8 * s, 3.2 * s))
        else if (k === 'pine') mat.compose(new THREE.Vector3(x * m, z * m + 1.4 * s, y * m), rot, new THREE.Vector3(2.3 * s, 7.8 * s, 2.3 * s))
        else if (k === 'cherry') mat.compose(new THREE.Vector3(x * m, z * m + 4.6 * s, y * m), rot, new THREE.Vector3(3.4 * s, 2.5 * s, 3.4 * s))
        else mat.compose(new THREE.Vector3(x * m, z * m + 5.0 * s, y * m), rot, new THREE.Vector3(2.8 * s, 3.0 * s, 2.8 * s))
        leaves.setMatrixAt(n, mat)
        core.setMatrixAt(n, mat)
        col.setHex(def.color).offsetHSL((hash(i * 7) - 0.5) * 0.04, (hash(i * 5) - 0.5) * 0.1, (hash(i * 11) - 0.5) * 0.08)
        leaves.setColorAt(n, col)
        core.setColorAt(n, col)
      })
      leaves.castShadow = true
      leaves.receiveShadow = true
      core.receiveShadow = true
      group.add(core, leaves)
    }
  }
  return group
}

let broadCache: THREE.Texture | null = null

/**
 * 잎 칸(det 'leaf': 담쟁이·관목·화단)을 잎 뭉치 판으로 그린다. 칸마다 엇갈린 판 둘(크기 약 2.4칸),
 * 법선은 덩이 바깥 쪽(빛이 덩이째 둥글게 받는다). at: 모델 자리(복셀), m: 1복셀 m
 */
export function leafCards(items: DetItem[], at: { x: number; y: number; z: number }, m: number, coarse: boolean): THREE.Mesh | null {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = []
  const c = new THREE.Color()
  const r = rng(5)
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler()
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]
  for (const it of items) {
    if (it.t !== 'leaf') continue
    const n = it.p.length / 6
    for (let i = 0; i < n; i++) {
      if (coarse && i % 2) continue
      const [x, y, z, nx, ny, nz] = it.p.slice(i * 6, i * 6 + 6)
      // 자료(x 동·y 남·z 위) → three(X, Y 위, Z)
      const N = new THREE.Vector3(nx, nz + 0.35, ny).normalize()
      c.setHex(it.cs[i], THREE.SRGBColorSpace)
      const size = (2.1 + r() * 0.8) * m
      const cx = (at.x + x + nx * 0.25) * m, cy = (at.z + z + nz * 0.25) * m, cz = (at.y + y + ny * 0.25) * m
      for (let k = 0; k < 2; k++) {
        e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI)
        q.setFromEuler(e)
        const base = pos.length / 3
        for (const [a, b] of corners) {
          v.set(a * size, b * size, 0).applyQuaternion(q)
          pos.push(cx + v.x, cy + v.y, cz + v.z)
          nor.push(N.x, N.y, N.z)
          const sh = 0.8 + r() * 0.25
          col.push(c.r * sh, c.g * sh, c.b * sh)
          uv.push(a + 0.5, b + 0.5)
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }
  }
  if (pos.length === 0) return null
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  broadCache ??= leafTexture('broad', coarse ? 128 : 256)
  const mat = new THREE.MeshStandardMaterial({ map: broadCache, alphaTest: 0.4, alphaToCoverage: !coarse, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 })
  const mesh = new THREE.Mesh(g, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}
