import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace, type Material,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { tangentAt } from '../course/road.ts'
import type { Course } from '../course/types.ts'
import { glowTex } from './env.ts'
import { THEMES } from './themes.ts'

const TAU = Math.PI * 2
const random = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}

type Point = [x: number, y: number, z: number]

/** 바닷물에 젖은 밑동, 침식된 암벽과 풀밭을 잇는다. 윗면의 가운데는 나무와 집이 서는 평지다. */
function headland(small = false) {
  const rnd = random(627)
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const n = small ? 10 : 38
  const profile = Array.from({ length: n }, (_, i) => ({
    angle: TAU * (i + rnd() * 0.44) / n, width: 0.74 + rnd() * 0.26,
    crack: rnd() ** 2, dip: rnd() * 0.19, shade: 0.62 + rnd() * 0.46,
  }))
  function layer(y: number, width: number, tint: string, erosion: number) {
    const base = positions.length / 3
    profile.forEach(({ angle, width: w, crack, dip, shade }, i) => {
      const r = width * w * (1 - erosion * (0.22 * crack + 0.075 * rnd()))
      const c = new Color(tint).multiplyScalar(shade * (1 - 0.54 * crack))
      positions.push(r * Math.cos(angle), y - erosion * dip, r * Math.sin(angle))
      colors.push(c.r, c.g, c.b)
      if (!base) return
      const a = base + i, b = base + (i + 1) % n
      indices.push(a - n, a, b - n, b - n, a, b)
    })
  }
  layer(-0.18, 1, '#253143', 0)
  layer(0.12, 0.97, '#685758', 0.6)
  if (!small) layer(0.34, 0.86, '#e0b79a', 1)
  layer(0.39, 0.79, '#907166', 1)
  if (!small) layer(0.8, 0.74, '#bd9281', 1)
  layer(0.89, 0.78, '#f4cea4', 1)
  layer(0.95, 0.69, '#d1ad6b', 0.7)
  layer(1, small ? 0.29 : 0.57, small ? '#a18256' : '#86804b', 0)
  const center = positions.length / 3
  positions.push(0, 1, 0)
  colors.push(0.062, 0.076, 0.038)
  for (let i = 0; i < n; i++) indices.push(center, center - n + (i + 1) % n, center - n + i)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/** 밝은 가루와 어두운 결이 지층을 따라 끊어진다. 먼 섬에서는 미세한 무늬를 줄인다. */
function limestone() {
  const mat = new MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 reef;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      reef = (instanceMatrix * vec4(transformed, 1.)).xyz;`)
    sh.fragmentShader = `
      varying vec3 reef;
      float grain(vec2 p) {
        vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float stoneNoise(vec2 p) {
        vec2 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
        return mix(mix(grain(i), grain(i + vec2(1., 0.)), f.x),
                   mix(grain(i + vec2(0., 1.)), grain(i + 1.), f.x), f.y);
      }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 stone = vec2(reef.x + reef.z * 0.78, reef.y);
      float detail = 1.0 - smoothstep(0.2, 1.2, length(fwidth(stone)));
      float bend = stoneNoise(reef.xz * 0.29 + reef.y * 0.18);
      float fold = stoneNoise(stone * vec2(0.85, 0.21) + bend * 1.7);
      float layer = stoneNoise(stone * vec2(0.27, 2.8) + fold + bend);
      float flakes = stoneNoise(stone * 4.7 + 3.5 * bend);
      diffuseColor.rgb *= 0.48 + 0.61 * fold + 0.37 * layer
        + detail * (0.76 * (flakes - 0.5) - 0.28 * smoothstep(0.72, 0.92, layer));
      diffuseColor.rgb *= mix(vec3(0.42, 0.6, 0.74), vec3(1.), smoothstep(0.1, 1.8, reef.y + bend));
    `)
  }
  return mat
}

/** 우산소나무의 수평 가지 끝마다 잎 다발을 겹쳐 놓고 윗부분에만 노을빛을 칠한다. */
function stonePine() {
  const rnd = random(379)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  g.lineCap = 'round'
  function line(x: number, y: number, u: number, v: number, w: number, tint: string) {
    g.strokeStyle = tint
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(u, v)
    g.stroke()
  }
  line(246, 518, 257, 382, 18, '#382a2a')
  line(257, 382, 236, 241, 14, '#39292a')
  line(236, 241, 269, 103, 8, '#39292a')
  line(240, 512, 252, 376, 3, '#af6944')
  const clusters: Point[] = []
  for (let i = 0; i < 15; i++) {
    const offset = (i - 7) / 7
    const x = 256 + offset * 180
    const y = 60 + offset ** 2 * 97 + 57 * rnd()
    const joint = 218 + 90 * rnd(), elbow = 240 + offset * 114
    line(238 + (joint - 241) * 0.14, joint, elbow, y + 65, 5 + 6 * rnd(), '#402f2b')
    for (let j = -1; j <= 1; j++) {
      line(elbow, y + 65, x + j * 31, y + 4, 4, '#382a2a')
      clusters.push([x + j * 31, y + 23 * rnd(), 27 + 16 * rnd()])
    }
  }
  for (const [cx, cy, r] of clusters.sort((a, b) => a[1] - b[1])) {
    for (let i = 0; i < 160; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd())
      const x = cx + Math.cos(a) * d * r, y = cy + Math.sin(a) * d * r * 0.74
      const light = (cy - y) / r + rnd() * 0.68 - cy / 420
      const tint = light > 0.85 ? '#aea459' : light > 0.54 ? '#777e43' : light > 0.12 ? '#425532' : '#24372e'
      line(x, y, x + 5 * rnd() - 2.5, y - 4 - rnd() * 5, 2.5 + rnd() * 6, tint)
    }
  }
  // 뿌리 주변의 낮은 관목과 마른 풀.
  for (let i = 0; i < 13; i++) {
    const cx = 135 + 240 * rnd(), h = 12 + 67 * rnd()
    for (let j = 0; j < 62; j++) {
      const dx = (rnd() - 0.5) * h * 1.6
      const x = cx + dx, y = 512 - h * (0.79 + 0.4 * rnd()) + Math.abs(dx) * 0.64
      line(x, 512, x + dx * 0.35, y, 7, '#3b4126')
      line(x + dx * 0.35, y + 6, x + dx * 0.4, y - 6 * rnd(), 3 + 6 * rnd(), rnd() < 0.18 ? '#c79545' : '#69703b')
    }
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const a = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const b = a.clone().rotateY(Math.PI / 2)
  const geometry = mergeGeometries([a, b])
  a.dispose()
  b.dispose()
  const material = new MeshBasicMaterial({ map, alphaTest: 0.37, side: DoubleSide })
  return { map, geometry, material }
}

// 건물과 범선을 작은 부품별로 그리지 않고 모형 하나로 합친다.
function model() {
  const parts: BufferGeometry[] = []
  function add(g: BufferGeometry, tint: string) {
    const c = new Color(tint)
    const color = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < color.length; i += 3) c.toArray(color, i)
    g.setAttribute('color', new Float32BufferAttribute(color, 3))
    parts.push(g)
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, tilt = 0) {
    add(new BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), tint)
  }
  function finish() {
    const result = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    return result
  }
  return { add, box, finish }
}

function villa() {
  const { box, finish } = model()
  box(0, 2.9, 0, 8, 8, 6, '#fff2d5')
  box(0, 7.2, 0, 7.95, 0.86, 3.7, '#e3bea4')
  box(-2.3, 7.9, 1, 0.69, 2.4, 0.7, '#f0cfb4')
  for (const side of [-1, 1]) {
    box(0, 7.32, 1.67 * side, 8.75, 0.32, 3.74, '#c55337', side * 0.36)
    for (const y of [1.65, 4.9]) {
      for (const x of [-2.42, 0, 2.42]) {
        box(x, y, side * 3, 1.4, 1.88, 0.15, '#324550')
        if (x === 0 || side * x < 0 && y > 2) box(x, y, side * 3.1, 0.85, 1.59, 0.08, '#ffd895')
      }
      for (const z of [-1.44, 1.44]) box(side * 4, y, z, 0.18, 1.9, 1.4, '#40505b')
    }
  }
  return finish()
}

function beacon() {
  const { add, finish } = model()
  const red = '#e4432c', ivory = '#fff6df', iron = '#332d36'
  function drum(bottom: number, top: number, r: number, R: number, tint: string) {
    add(new CylinderGeometry(R, r, top - bottom, 24).translate(0, (bottom + top) / 2, 0), tint)
  }
  drum(-1, 1.5, 5.85, 5.35, '#ad8979')
  drum(1.5, 27, 5, 3, ivory)
  for (const y of [7, 18]) {
    const r = 5.04 - 2 * (y - 1.5) / 25.5
    drum(y, y + 5.1, r, r - 0.4, red)
  }
  for (const y of [4.4, 15.3, 25]) for (let j = 0; j < 5; j++) {
    add(new BoxGeometry(0.88, 1.79, 0.42).translate(0, y, 5 - 2 * (y - 1.5) / 25.5).rotateY(TAU * j / 5), iron)
  }
  drum(27, 28.4, 3, 4.1, ivory)
  drum(28.4, 28.92, 4.25, 4.25, iron)
  drum(28.92, 30.15, 2.74, 2.74, red)
  for (let i = 0; i < 20; i++) {
    const angle = TAU * i / 20
    add(new BoxGeometry(0.1, 1.38, 0.1).translate(0, 29.52, 4).rotateY(angle), iron)
    add(new BoxGeometry(1.34, 0.12, 0.12).translate(0, 30.2, 3.96).rotateY(angle + TAU / 40), iron)
    if (i % 2 === 0) add(new BoxGeometry(0.16, 3.5, 0.18).translate(0, 31.87, 2.24).rotateY(angle), iron)
  }
  drum(33.5, 34.05, 2.78, 2.78, iron)
  drum(34, 36.4, 2.85, 0.42, red)
  drum(36.35, 38.5, 0.27, 0.08, iron)
  return finish()
}

function yacht() {
  const { add, box, finish } = model()
  const hull = new CylinderGeometry(1, 0.74, 2.3, 12).scale(8, 1, 2.16)
  const p = hull.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + p.getX(i) ** 2 * 0.012)
  hull.computeVertexNormals()
  add(hull, '#314457')
  box(-0.6, 1.56, 0, 8, 0.9, 2.9, '#fff3d7')
  box(-0.15, 10.25, 0, 0.17, 19, 0.17, '#492d2e')
  box(-3.64, 3, 0, 7.3, 0.18, 0.17, '#492d2e')
  // 바람을 받은 돛의 가운데가 앞으로 볼록해진다.
  for (const side of [1, -1]) {
    const sail = new PlaneGeometry(1, 1, 6, 3)
    const pos = sail.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) + 0.5, u = pos.getX(i) + 0.5
      const span = 0.07 + (1 - t) * 7
      pos.setXYZ(i, (u * span + 0.33) * side, 3.1 + t * (side === 1 ? 13 : 16), Math.sin(u * Math.PI) * span * 0.21)
    }
    sail.computeVertexNormals()
    add(sail, side === 1 ? '#ffcb85' : '#fff7e9')
  }
  return finish()
}

type Spot = { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; tint: number }

/** 첫 굽이 바깥과 마지막 만에 등대를 놓는다. 나머지 섬은 가까운 다른 다리까지의 간격도 확인한다. */
function archipelago(course: Course) {
  const rnd = random(6484)
  const cliffs: Spot[] = [], rocks: Spot[] = [], trees: Spot[] = [], houses: Spot[] = [], boats: Spot[] = [], towers: Spot[] = []
  const points = course.centerline
  const occupied: { x: number; z: number; radius: number }[] = []
  function vacant(x: number, z: number, radius: number) {
    return occupied.every(p => (x - p.x) ** 2 + (z - p.z) ** 2 > (radius + p.radius) ** 2) &&
      points.every((p, i) => (x - p.x) ** 2 + (z - p.z) ** 2 > (course.width[i] / 2 + radius + 5) ** 2)
  }
  function spot(x: number, y: number, z: number, w: number, h: number, d: number, yaw = TAU * rnd()): Spot {
    return { x, y, z, w, h, d, yaw, tint: 0.78 + 0.39 * rnd() }
  }
  function island(x: number, z: number, radius: number, height: number, kind: 'tower' | 'town' | 'grove') {
    if (!vacant(x, z, radius)) return
    occupied.push({ x, z, radius })
    cliffs.push(spot(x, 0, z, radius, height, radius * 0.92))
    if (kind === 'tower') towers.push(spot(x, height, z, 1, 1, 1))
    if (kind === 'town') {
      const count = Math.floor(radius * 0.022)
      for (let i = -count; i <= count; i++) for (let j = -count; j <= count; j++) {
        if (i * i + j * j > count * count + 1 || rnd() < 0.19) continue
        houses.push(spot(x + i * 10.4, height, z + j * 9.6, 1, 0.75 + rnd() * 1.43, 1, rnd() * 0.3))
      }
    }
    for (let i = 0; i < 15; i++) {
      const a = TAU * (i + rnd()) / 15, dx = Math.cos(a), dz = Math.sin(a)
      const r = radius * (0.13 + 0.18 * rnd()), dist = radius - r
      const h = height * (0.07 + 0.63 * rnd() ** 2)
      rocks.push(spot(x + dist * dx, 0, z + dist * dz, r, h, r * (0.56 + rnd() * 0.44)))
      if (i % 2 && r > 5) {
        const size = 4 + 0.72 * r
        trees.push(spot(x + dist * dx, h - 0.3, z + dist * dz, size, size * 1.15, size))
      }
      if ((kind === 'tower' && i > 2) || (kind === 'grove' && i > 8)) continue
      const d = radius * (kind === 'grove' ? 0.32 * rnd() : 0.35)
      const size = Math.min(radius * 0.58, 7 + rnd() * 9)
      trees.push(spot(x + dx * d, height - 0.3, z + dz * d, size, size * (0.91 + rnd() * 0.59), size))
    }
  }
  island(-63, 211, 37, 12, 'tower')
  island(1714, 1184, 65, 19, 'tower')
  for (const [x, z, r, h] of [
    [156, 264, 83, 22], [338, 551, 117, 42], [671, -144, 143, 51], [974, 407, 80, 18],
    [1194, 40, 100, 26], [1479, 360, 109, 38], [1117, 753, 124, 56], [1810, 824, 102, 32],
    [1443, 1319, 74, 26], [1899, 1471, 142, 41],
  ]) island(x, z, r, h, 'town')
  for (let i = 14; i < points.length; i += 17 + Math.floor(24 * rnd())) {
    const p = points[i], t = tangentAt(course, i)
    const side = rnd() < 0.5 ? 1 : -1
    const r = 19 + rnd() * 32
    const d = side * (course.width[i] / 2 + r + 5.5 + 20 * rnd())
    island(p.x + d * t.z, p.z - d * t.x, r, p.y * (0.33 + 0.6 * rnd()) + 6 + rnd() * 14, 'grove')
  }
  for (let i = 23; i < points.length; i += 25) {
    const p = points[i], t = tangentAt(course, i)
    const d = (rnd() < 0.5 ? 1 : -1) * (76 + rnd() * 159)
    for (let j = 0; j < 3; j++) {
      const x = p.x + d * t.z + j * (rnd() - 0.5) * 89
      const z = p.z - d * t.x + j * (rnd() - 0.5) * 89
      const scale = 0.59 + rnd() * 0.94
      if (!vacant(x, z, 15)) continue
      occupied.push({ x, z, radius: 15 })
      boats.push(spot(x, 0, z, scale, scale, scale, 0.1 + rnd() * 1.1))
    }
  }
  for (const p of towers) houses.push(spot(p.x - 9.4, p.y, p.z, 0.95, 0.72, 1, -0.25))
  return { cliffs, rocks, trees, houses, boats, towers }
}

export function createCoastScenery(course: Course) {
  const root = new Group()
  root.position.y = Math.min(...course.centerline.map(p => p.y)) - THEMES.coast.floor.drop
  const { cliffs, rocks, trees, houses, boats, towers } = archipelago(course)
  const pine = stonePine(), stone = limestone(), plaster = new MeshLambertMaterial({ vertexColors: true })
  const sail = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const glow = glowTex()
  const halo = new SpriteMaterial({ map: glow, color: '#ff9139', depthWrite: false, blending: AdditiveBlending, opacity: 0.87 })
  const lamp = new MeshBasicMaterial({ color: '#fff4a9' })
  const prism = new CylinderGeometry(2.19, 2.19, 3.4, 16)
  const geometries: BufferGeometry[] = [prism]
  const batches: InstancedMesh[] = []
  const dummy = new Object3D(), tint = new Color()
  function add(geometry: BufferGeometry, material: Material, spots: Spot[]) {
    geometries.push(geometry)
    const chunks = new Map<string, Spot[]>()
    for (const spot of spots) {
      const key = Math.floor(spot.x / 420) + ',' + Math.floor(spot.z / 420)
      if (!chunks.has(key)) chunks.set(key, [])
      chunks.get(key)!.push(spot)
    }
    for (const list of chunks.values()) {
      const mesh = new InstancedMesh(geometry, material, list.length)
      mesh.castShadow = mesh.receiveShadow = true
      list.forEach((s, i) => {
        dummy.position.set(s.x, s.y, s.z)
        dummy.rotation.y = s.yaw
        dummy.scale.set(s.w, s.h, s.d)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        mesh.setColorAt(i, tint.setScalar(s.tint))
      })
      mesh.computeBoundingSphere()
      batches.push(mesh)
      root.add(mesh)
    }
  }
  add(headland(), stone, cliffs)
  add(headland(true), stone, rocks)
  add(pine.geometry, pine.material, trees)
  add(villa(), plaster, houses)
  add(beacon(), plaster, towers)
  add(yacht(), sail, boats)
  for (const p of towers) {
    const light = new Mesh(prism, lamp)
    light.position.set(p.x, p.y + 31.8, p.z)
    root.add(light)
    if (glow) {
      const sprite = new Sprite(halo)
      sprite.position.copy(light.position)
      sprite.scale.set(24, 24, 1)
      root.add(sprite)
    }
  }
  return {
    root,
    dispose() {
      for (const m of batches) m.dispose()
      for (const g of geometries) g.dispose()
      for (const m of [pine.material, pine.map, stone, plaster, halo, lamp, sail]) m.dispose()
      glow?.dispose()
      root.clear()
    },
  }
}
