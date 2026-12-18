// 캠퍼스 3D 재질(본관 시안부터): 벽돌·유리·골판 금속·금속·방수 지붕·잎·태양광. 무늬는 그림 파일 없이 코드로 만든다.
// 메시의 uv는 면을 따라 잰 m(data.ts parseMesh)라서 무늬 크기는 texture.repeat(1 / 실제 크기)로 정한다.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { DetItem } from './data.ts'
import { grainTexture } from './look.ts'

const BRICK_W = 0.215 // 벽돌 + 줄눈 가로(m)
const BRICK_H = 0.067 // 한 켜(m)
const RIB = 0.2 // 골판 골 간격(m)

function dataTex(w: number, h: number, fill: (x: number, y: number) => [number, number, number, number]): THREE.DataTexture {
  const a = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) a.set(fill(x, y), (y * w + x) * 4)
  }
  const t = new THREE.DataTexture(a, w, h)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

function rnd(n: number): number {
  let x = Math.imul(n ^ 0x2c1b3c6d, 0x297a2d39)
  x ^= x >>> 15
  x = Math.imul(x, 0x85ebca6b)
  x ^= x >>> 13
  return (x >>> 0) / 4294967296
}

/** 벽돌 무늬: 4장 × 8켜, 켜마다 반 장 엇갈림. R = 벽돌마다 밝기, G = 줄눈 */
function brickTex(): THREE.DataTexture {
  const W = 128, H = 128, bw = W / 4, bh = H / 8
  return dataTex(W, H, (x, y) => {
    const row = Math.floor(y / bh)
    const xs = (x + (row % 2) * (bw / 2)) % W
    const col = Math.floor(xs / bw)
    const mortar = y % bh < 2 || xs % bw < 2
    const v = 0.55 + rnd(row * 17 + col * 131) * 0.45 + (rnd(x * 7 + y * 977) - 0.5) * 0.12
    return [Math.max(0, Math.min(255, v * 255)), mortar ? 255 : 0, 0, 255]
  })
}

/** 골판: 골 하나(가로 사인 굴곡) 높이 그림 */
function ribTex(): THREE.DataTexture {
  return dataTex(32, 4, (x) => {
    const v = 0.5 + 0.5 * Math.cos((x / 32) * Math.PI * 2)
    return [v * 255, v * 255, v * 255, 255]
  })
}

/** 태양광 판: 6 × 10 칸, 가는 흰 테두리 선 */
function solarTex(): THREE.DataTexture {
  const W = 240, H = 144
  return dataTex(W, H, (x, y) => {
    const line = x % 40 < 2 || y % 24 < 2 || x % 40 > 38
    const fine = x % 8 === 0 || y % 6 === 0
    const v = line ? [205, 214, 224] : fine ? [58, 84, 130] : [34, 58, 104]
    return [v[0], v[1], v[2], 255]
  })
}

/** 무광 면에 고운 얼룩을 곱한다(그림 한 장 = tile m, 밝기 ±amp/2). 칠·콘크리트가 한 색 판으로 보이지 않게 */
function grained(mat: THREE.MeshStandardMaterial, grain: THREE.Texture, tile: number, amp: number): THREE.MeshStandardMaterial {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: grain }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGrainUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvGrainUv = uv;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nvarying vec2 vGrainUv;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float gr = texture2D( uGrain, vGrainUv / ${tile.toFixed(2)} ).r * 0.65 + texture2D( uGrain, vGrainUv / ${(tile * 0.23).toFixed(3)} + 0.5 ).r * 0.35;
        diffuseColor.rgb *= 1.0 + ( gr - 0.5 ) * ${(amp * 2).toFixed(3)};`,
      )
  }
  mat.customProgramCacheKey = () => `campus-grain-${tile}-${amp}`
  return mat
}

/** 재질 번호(data.ts MATS)마다 three 재질. 0은 예전과 같은 무광 색 */
export function buildingMaterials(): THREE.Material[] {
  const brick = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, map: brickTex() })
  brick.map!.repeat.set(1 / (BRICK_W * 4), 1 / (BRICK_H * 8))
  // 무늬 그림은 색이 아니라 자료(R 밝기·G 줄눈)라서 map_fragment를 빼고, 꼭짓점 색을 곱한 뒤 줄눈 색을 섞는다
  brick.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 bt = texture2D( map, vMapUv );
        float mott = texture2D( map, vMapUv * 0.137 + 0.31 ).r;   // 멀리서도 보이는 벽돌 얼룩(몇 장씩 묶인 밝기 차)
        diffuseColor.rgb *= 0.8 + 0.36 * mott;
        diffuseColor.rgb = mix( diffuseColor.rgb * ( 0.74 + 0.5 * bt.r ), vec3( 0.36, 0.34, 0.31 ), bt.g * 0.85 );`,
      )
  }
  brick.customProgramCacheKey = () => 'campus-brick'
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0, envMapIntensity: 3 })
  const rib = ribTex()
  rib.repeat.set(1 / RIB, 1)
  const corr = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.45, bumpMap: rib, bumpScale: 1.4 })
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 })
  const grain = grainTexture()
  const membrane = grained(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 }), grain, 3, 0.14)
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
  const solar = new THREE.MeshStandardMaterial({ map: solarTex(), roughness: 0.12, metalness: 0.6 })
  solar.map!.colorSpace = THREE.SRGBColorSpace
  const plain = grained(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }), grain, 2.5, 0.12)
  return [plain, brick, glass, corr, metal, membrane, leaf, solar]
}

const UP = new THREE.Vector3(0, 1, 0)

/**
 * 진짜 도형 목록 → 재질마다 하나로 합친 도형. at: 모델 자리(복셀), m: 1복셀 m.
 * 자료 좌표(x 동·y 남·z 위) → three (X = x·m, Y = z·m, Z = y·m).
 */
export function detailGeometries(items: DetItem[], at: { x: number; y: number; z: number }, m: number): Map<number, THREE.BufferGeometry> {
  const per = new Map<number, THREE.BufferGeometry[]>()
  const W = (x: number, y: number, z: number) => new THREE.Vector3((at.x + x) * m, (at.z + z) * m, (at.y + y) * m)
  const col = new THREE.Color()
  for (const it of items) {
    if (it.t === 'img' || it.t === 'leaf') continue // 그림 판은 imageMeshes, 잎 칸은 foliage.ts leafCards가 따로 그린다
    let g: THREE.BufferGeometry
    if (it.t === 'box') {
      const [cx, cy, cz, sx, sy, sz, rz, tilt] = it.p
      // Height quantization can collapse thin coping onto the roof. Give it
      // thickness above the original plane, keeping the collision data intact.
      const thickness = sz === 0 ? .07 : sz
      g = new THREE.BoxGeometry(sx * m, thickness * m, sy * m)
      if (sz === 0) g.translate(0, thickness * m / 2, 0)
      // 기울임: 자기 남북 축(+y)이 아래로(X축 돌림), 그다음 z축 돌림(동 → 남 쪽으로 rz°)
      const e = new THREE.Euler((tilt * Math.PI) / 180, (-rz * Math.PI) / 180, 0, 'YXZ')
      g.applyMatrix4(new THREE.Matrix4().compose(W(cx, cy, cz), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1)))
    } else if (it.t === 'cyl') {
      const [cx, cy, z0, z1, r0, r1, seg, cap, a0, a1] = it.p
      const h = (z1 === z0 ? .07 : z1 - z0) * m
      // a0~a1°(동 0 → 남 90)이 있으면 그 부채꼴만(three 각 θ: x = sin θ, z = cos θ → θ = 90° − a)
      g = a1 === undefined
        ? new THREE.CylinderGeometry(r1 * m, r0 * m, h, seg, 1, !cap)
        : new THREE.CylinderGeometry(r1 * m, r0 * m, h, seg, 1, !cap, ((90 - a1) * Math.PI) / 180, ((a1 - a0!) * Math.PI) / 180)
      const uv = g.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r0 * m, uv.getY(i) * h)
      g.translate(0, h / 2, 0)
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(W(cx, cy, z0)))
    } else if (it.t === 'bar') {
      const [x0, y0, z0, x1, y1, z1, r] = it.p
      const a = W(x0, y0, z0), b = W(x1, y1, z1)
      const d = b.clone().sub(a)
      const len = d.length()
      if (len < 1e-6) continue
      g = new THREE.CylinderGeometry(r * m, r * m, len, 6, 1, true)
      g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new THREE.Vector3(1, 1, 1)))
    } else if (it.t === 'sph') {
      // 돔·접시: 밑면 가운데 (cx, cy, z0), 반지름 r, 높이 z1 − z0(높이를 줄인 반구), 꼭대기에서 밑까지 트인 틈(gapAz 방향, gap°),
      // tilt°만큼 남쪽(+y)으로 숙인 뒤 rz° 돌린다
      const [cx, cy, z0, z1, r, gapAz, gap, tilt, rz] = it.p
      const a0 = ((gapAz + gap / 2) * Math.PI) / 180
      g = new THREE.SphereGeometry(1, 40, 12, a0, 2 * Math.PI - (gap * Math.PI) / 180, 0, Math.PI / 2)
      g.scale(r * m, (z1 - z0) * m, r * m)
      const e = new THREE.Euler((tilt * Math.PI) / 180, (-rz * Math.PI) / 180, 0, 'YXZ')
      g.applyMatrix4(new THREE.Matrix4().compose(W(cx, cy, z0), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1)))
    } else if (it.t === 'vault') {
      // 둥근 천창(배럴): 밑 가운데 (cx, cy, z0), 위 끝 z1, 길이 len(rz° 돌린 축), 반폭 hw. 양 끝은 막는다
      const [cx, cy, z0, z1, len, hw, rz] = it.p
      g = new THREE.CylinderGeometry(1, 1, len * m, 32, 1, false, 0, Math.PI)
      const uv = g.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * hw * m, uv.getY(i) * len * m)
      g.rotateZ(Math.PI / 2) // 축 → x, 반원은 위(+Y)
      g.scale(1, (z1 - z0) * m, hw * m)
      g.applyMatrix4(new THREE.Matrix4().compose(W(cx, cy, z0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (-rz * Math.PI) / 180, 0)), new THREE.Vector3(1, 1, 1)))
    } else if (it.t === 'fan') {
      // 부채꼴 판(둥근 계단 한 단): 가운데 (cx, cy), 반지름 r0~r1, 각 a0~a1°(동 0 → 남 90), 높이 z0~z1
      // 물결(amp, lobes, phase): 바깥(그리고 안쪽이 0이 아니면 안쪽도) 반지름 += amp·cos(2π·lobes·t + phase), t = 각의 0~1
      const [cx, cy, z0, z1, r0, r1, a0, a1, amp = 0, lobes = 0, phase = 0] = it.p
      const N = 64
      const rad = (base: number, t: number) => (base + amp * Math.cos(2 * Math.PI * lobes * t + phase)) * m
      const pt = (rr: number, t: number): [number, number] => {
        const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180
        return [Math.cos(a) * rr, Math.sin(a) * rr]
      }
      const sh = new THREE.Shape()
      sh.moveTo(...pt(rad(r1, 0), 0))
      for (let i = 1; i <= N; i++) sh.lineTo(...pt(rad(r1, i / N), i / N))
      if (r0 > 0) for (let i = N; i >= 0; i--) sh.lineTo(...pt(rad(r0, i / N), i / N))
      else sh.lineTo(0, 0)
      sh.closePath()
      const h = (z1 - z0) * m
      g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 48 })
      g.rotateX(Math.PI / 2) // 판 (u, v) → 땅 (x, y), 밀어낸 쪽 → 아래
      g.translate(0, h, 0)
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(W(cx, cy, z0)))
    } else if (it.t === 'roof') {
      // 비탈 지붕(우진각·맨사드 둘레): 바깥 사각형 (x0~x1, y0~y1) 높이 z0 → 안쪽으로 ix(동서 변)·iy(남북 변) 들어간 사각형 높이 z1.
      // 안쪽이 0 폭이 되면 용마루(우진각). 윗면(안쪽 사각형)도 덮는다
      const [x0, x1, y0, y1, z0, z1, ix, iy] = it.p
      const hx = (x1 - x0) / 2
      const hy = (y1 - y0) / 2
      const ax = Math.min(ix, hx)
      const ay = Math.min(iy, hy)
      const o = [W(x0, y0, z0), W(x1, y0, z0), W(x1, y1, z0), W(x0, y1, z0)]
      const t = [W(x0 + ax, y0 + ay, z1), W(x1 - ax, y0 + ay, z1), W(x1 - ax, y1 - ay, z1), W(x0 + ax, y1 - ay, z1)]
      const pos: number[] = []
      const uvs: number[] = []
      const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ua: number[], ub: number[], uc: number[]) => {
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
        uvs.push(...ua, ...ub, ...uc)
      }
      for (let k = 0; k < 4; k++) {
        const a = o[k], b = o[(k + 1) % 4], c = t[(k + 1) % 4], d = t[k]
        const L = a.distanceTo(b)
        const sl = a.clone().add(b).multiplyScalar(0.5).distanceTo(c.clone().add(d).multiplyScalar(0.5))
        const proj = (v: THREE.Vector3) => v.clone().sub(a).dot(b.clone().sub(a).normalize())
        // 바깥에서 보이게 감는 방향: 위에서 볼 때 o는 시계 방향(x 동·y 남 → three x·z)이라 (a, d, c), (a, c, b)
        tri(a, d, c, [0, 0], [proj(d), sl], [proj(c), sl])
        tri(a, c, b, [0, 0], [proj(c), sl], [L, 0])
      }
      if (ax < hx && ay < hy) {
        tri(t[0], t[3], t[2], [t[0].x, t[0].z], [t[3].x, t[3].z], [t[2].x, t[2].z])
        tri(t[0], t[2], t[1], [t[0].x, t[0].z], [t[2].x, t[2].z], [t[1].x, t[1].z])
      }
      g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      g.computeVertexNormals()
    } else {
      const [cx, cy, z, r, tube] = it.p
      g = new THREE.TorusGeometry(r * m, tube * m, 6, 64)
      g.rotateX(Math.PI / 2)
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(W(cx, cy, z)))
    }
    g = g.index ? g.toNonIndexed() : g
    col.setHex(it.c, THREE.SRGBColorSpace)
    const n = g.getAttribute('position').count
    const cs = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) cs.set([col.r, col.g, col.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(cs, 3))
    const list = per.get(it.m) ?? []
    list.push(g)
    per.set(it.m, list)
  }
  const out = new Map<number, THREE.BufferGeometry>()
  for (const [mt, list] of per) {
    const merged = mergeGeometries(list, false)
    list.forEach((x) => x.dispose())
    if (merged) out.set(mt, merged)
  }
  return out
}

/**
 * 그림 판(det 't: img'): 그림(public/campus3d/<src>)을 붙인다. 판 뒤 몸통(두께)은 det의 다른 도형이 맡는다.
 * sh 'rect'는 네모 판(투명한 곳은 버림, 벽에 붙인 글자), 없으면 둥근 판. dp가 있으면 앞면에서 벽 쪽으로 dp복셀만큼
 * 같은 그림을 겹겹이 깔아(뒤 겹일수록 어둡게) 도드라진 글자의 옆면을 낸다.
 * at: 모델 자리(복셀), m: 1복셀 m, base: 자료 주소.
 */
export async function imageMeshes(items: DetItem[], at: { x: number; y: number; z: number }, m: number, base: string): Promise<THREE.Mesh[]> {
  const out: THREE.Mesh[] = []
  const loader = new THREE.TextureLoader()
  for (const it of items) {
    if (it.t !== 'img') continue
    const [cx, cy, z0, z1, w, rz] = it.p
    const tex = await loader.loadAsync(`${base}${it.src}`)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    const rect = it.sh === 'rect'
    const dp = it.dp ?? 0
    const layers = dp > 0 ? Math.max(2, Math.ceil(dp / 0.08)) : 1
    // 앞면이 보는 쪽(three: x = 동, z = 남)
    const a = (rz * Math.PI) / 180
    const nx = Math.cos(a), nz = Math.sin(a)
    for (let k = 0; k < layers; k++) {
      const back = layers === 1 ? 0 : (dp * k) / (layers - 1) // 0 = 앞면
      const g = rect ? new THREE.PlaneGeometry(w * m, (z1 - z0) * m) : new THREE.CircleGeometry((w / 2) * m, 64)
      if (!rect) g.scale(1, (z1 - z0) / w, 1)
      // 판은 three +Z(자료 +y, 남 90°)를 본다 → rz°를 보게 세로축으로 돌린다
      g.rotateY((-(rz - 90) * Math.PI) / 180)
      g.translate((at.x + cx - nx * back) * m, (at.z + (z0 + z1) / 2) * m, (at.y + cy - nz * back) * m)
      const shade = k === 0 ? 1 : 0.72
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0, color: new THREE.Color(shade, shade, shade) })
      if (rect) mat.alphaTest = 0.5
      const mesh = new THREE.Mesh(g, mat)
      mesh.receiveShadow = true
      out.push(mesh)
    }
  }
  return out
}
