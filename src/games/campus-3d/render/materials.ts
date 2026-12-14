// 캠퍼스 3D 재질(본관 시안부터): 벽돌·유리·골판 금속·금속·방수 지붕·잎·태양광. 무늬는 그림 파일 없이 코드로 만든다.
// 메시의 uv는 면을 따라 잰 m(data.ts parseMesh)라서 무늬 크기는 texture.repeat(1 / 실제 크기)로 정한다.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { DetItem } from './data.ts'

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

/** 하늘빛 둥근 배경에서 반사용 환경 그림을 만든다(유리·금속이 하늘과 땅을 비춘다) */
export function skyEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene()
  const g = new THREE.SphereGeometry(100, 32, 16)
  const pos = g.getAttribute('position')
  const col = new Float32Array(pos.count * 3)
  const top = new THREE.Color(0x7fa6cf), hor = new THREE.Color(0xdfe8ef), gnd = new THREE.Color(0x5a5a4c)
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 100
    if (y >= 0) c.copy(hor).lerp(top, Math.pow(y, 0.6))
    else c.copy(hor).lerp(gnd, Math.min(1, -y * 4))
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  const sun = new THREE.Mesh(new THREE.SphereGeometry(6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 5) }))
  sun.position.set(-45, 80, 55)
  s.add(sun)
  const pm = new THREE.PMREMGenerator(renderer)
  const rt = pm.fromScene(s, 0.02)
  pm.dispose()
  g.dispose()
  return rt.texture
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
  const membrane = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 })
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true })
  const solar = new THREE.MeshStandardMaterial({ map: solarTex(), roughness: 0.12, metalness: 0.6 })
  solar.map!.colorSpace = THREE.SRGBColorSpace
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true })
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
    let g: THREE.BufferGeometry
    if (it.t === 'box') {
      const [cx, cy, cz, sx, sy, sz, rz, tilt] = it.p
      g = new THREE.BoxGeometry(sx * m, sz * m, sy * m)
      // 기울임: 자기 남북 축(+y)이 아래로(X축 돌림), 그다음 z축 돌림(동 → 남 쪽으로 rz°)
      const e = new THREE.Euler((tilt * Math.PI) / 180, (-rz * Math.PI) / 180, 0, 'YXZ')
      g.applyMatrix4(new THREE.Matrix4().compose(W(cx, cy, cz), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(1, 1, 1)))
    } else if (it.t === 'cyl') {
      const [cx, cy, z0, z1, r0, r1, seg, cap] = it.p
      const h = (z1 - z0) * m
      g = new THREE.CylinderGeometry(r1 * m, r0 * m, h, seg, 1, !cap)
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
      const [cx, cy, z0, z1, r0, r1, a0, a1] = it.p
      const A0 = (a0 * Math.PI) / 180
      const A1 = (a1 * Math.PI) / 180
      const sh = new THREE.Shape()
      sh.moveTo(Math.cos(A0) * r1 * m, Math.sin(A0) * r1 * m)
      sh.absarc(0, 0, r1 * m, A0, A1, false)
      if (r0 > 0) {
        sh.lineTo(Math.cos(A1) * r0 * m, Math.sin(A1) * r0 * m)
        sh.absarc(0, 0, r0 * m, A1, A0, true)
      } else sh.lineTo(0, 0)
      sh.closePath()
      const h = (z1 - z0) * m
      g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 48 })
      g.rotateX(Math.PI / 2) // 판 (u, v) → 땅 (x, y), 밀어낸 쪽 → 아래
      g.translate(0, h, 0)
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(W(cx, cy, z0)))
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
