import {
  BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, Group, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, RepeatWrapping,
} from 'three'
import { sideAt } from '../course/road.ts'
import type { Course, Vec3 } from '../course/types.ts'
import { THEMES } from './themes.ts'
import { turnMarkers } from './trackside.ts'

type Random = () => number
const random = (seed: number): Random => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const TAU = 2 * Math.PI
const ease = (x: number) => x * x * (3 - 2 * x)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// 하나의 반복 가능한 노이즈에 크기가 다른 결을 저장한다. 멀리서도 잔결이 반짝이지 않게 밉맵을 만든다.
function sandstone() {
  const n = 256, rnd = random(486)
  const pixels = new Uint8Array(n * n * 4)
  const field = new Float32Array(n * n)
  for (let step = 32; step >= 1; step /= 2) {
    const m = n / step, mask = m - 1
    const grid = Float32Array.from({ length: m * m }, rnd)
    const at = (x: number, y: number) => grid[(y & mask) * m + (x & mask)]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = Math.floor(x / step), v = Math.floor(y / step)
      const tx = ease(x / step - u), ty = ease(y / step - v)
      const a = mix(at(u, v), at(u + 1, v), tx)
      const b = mix(at(u, v + 1), at(u + 1, v + 1), tx)
      const i = y * n + x, f = mix(a, b, ty)
      field[i] = step === 32 ? f : mix(field[i], f, 0.30)
      if (step === 8) pixels[i * 4 + 1] = 255 * f
      if (step === 1) {
        pixels[i * 4] = 255 * field[i]
        pixels[i * 4 + 2] = 255 * f
        pixels[i * 4 + 3] = 255
      }
    }
  }
  const map = new DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  const mat = new MeshLambertMaterial({ vertexColors: true, map })
  mat.shadowSide = DoubleSide
  mat.onBeforeCompile = shader => {
    // UV는 암벽을 따라간 거리와 실제 높이(m). 서로 다른 높이의 바위도 퇴적층은 계속 이어진다.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 rock = vMapUv;
      vec3 warp = texture2D(map, rock * vec2(.012, .023)).rgb - .5;
      vec3 grain = texture2D(map, rock * vec2(.14, .23)).rgb - .5;
      rock.y += .58 * sin(rock.x * .072) + warp.r * 1.18 + grain.r * .19;
      vec3 beds = texture2D(map, rock * vec2(.004, .043)).rgb - .5;
      vec3 seams = texture2D(map, rock * vec2(.017, .29)).rgb - .5;
      vec3 cuts = texture2D(map, (rock + warp.rr) * vec2(.059, .008)).rgb - .5;
      float varnish = smoothstep(.08, .28, cuts.r + warp.r * .55 + beds.r);
      float joint = 1. - smoothstep(.005, .074, abs(cuts.r - .13) + .08 * grain.r);
      float lightBed = smoothstep(-.22, .28, beds.r * 1.2 + beds.g * .48 + seams.r * .5);
      vec3 stone = mix(vec3(.54, .115, .062), vec3(1.05, .425, .176), lightBed);
      stone += vec3(.12, .12, .075) * smoothstep(.24, .45, beds.g + seams.r * .56);
      stone *= 1. + seams.r * .72 + seams.g * .21 + grain.r * .78 + grain.b * .25
                     + cuts.g * .28 - .34 * varnish - .31 * joint;
      diffuseColor.rgb *= stone;
      float relief = .21 * grain.r + .028 * grain.b + .12 * seams.r
                   + .078 * beds.g + .27 * cuts.r - .056 * joint;
    `).replace('#include <normal_fragment_maps>', `
      vec3 dxRock = -dFdx(vViewPosition), dyRock = -dFdy(vViewPosition);
      vec3 sxRock = cross(dyRock, normal), syRock = cross(normal, dxRock);
      float areaRock = max(.0001, abs(dot(sxRock, dxRock)));
      normal = normalize(normal - (sxRock * dFdx(relief) + syRock * dFdy(relief)) / areaRock);
    `)
  }
  return mat
}

// 한 구간 안에서 돌과 식물을 합쳐 거리별로 통째로 그리거나 건너뛴다.
class Batch {
  pos: number[] = []
  colors: number[] = []
  uv: number[] = []
  index: number[] = []

  point(x: number, y: number, z: number, shade: number, u = 0, color?: Color) {
    this.pos.push(x, y, z)
    this.uv.push(u, y)
    if (color) this.colors.push(color.r * shade, color.g * shade, color.b * shade)
    else this.colors.push(shade, shade, shade)
    return this.pos.length / 3 - 1
  }

  // xz 평면에서 각도가 증가하는 방향으로 도는 두 고리
  join(a: number, b: number, n: number) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.index.push(a + i, b + i, a + j, b + i, b + j, a + j)
    }
  }

  cap(a: number, n: number, center: number) {
    for (let i = 0; i < n; i++) this.index.push(a + i, center, a + (i + 1) % n)
  }

  mesh(mat: MeshLambertMaterial) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    if (mat.map) g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.index)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const mesh = new Mesh(g, mat)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

// 지면 근처는 회전한 충돌 상자의 안쪽 면을 따른다. 지붕은 이웃 상자들 위로 길게 이어진다.
function rockFace(course: Course) {
  const rocks = course.boxes.filter(b => b.kind === 'rock').map(b => ({
    ...b, cos: Math.cos(b.rot.yaw), sin: Math.sin(b.rot.yaw),
  }))
  return (p: Vec3, sx: number, sz: number, half: number) => {
    let face = Infinity
    for (const b of rocks) {
      const dx = p.x - b.center.x, dz = p.z - b.center.z
      if (Math.abs(dx) > 40 || Math.abs(dz) > 40) continue
      const rx = sx * b.cos - sz * b.sin
      if (Math.abs(rx) < 0.75) continue
      const d = (-Math.sign(rx) * b.half.x - (dx * b.cos - dz * b.sin)) / rx
      if (d < half || d > face) continue
      // 급커브에서 양 끝이 1m 짧아진 상자도 시각적으로 이어 준다.
      if (Math.abs((dx + sx * d) * b.sin + (dz + sz * d) * b.cos) <= b.half.z + 1) face = d
    }
    return Number.isFinite(face) ? face : half + 2
  }
}

function wall(b: Batch, p: Vec3, sx: number, sz: number, face: number, u: number, sign: number, first: boolean) {
  // 퇴적층마다 풍화 속도가 달라 단단한 층은 튀어나오고 연한 층은 안으로 물러난다.
  const wave = Math.sin(.062 * u) + .58 * Math.sin(.147 * u + 2)
  const ridge = Math.sin(.019 * u + 1) + .61 * Math.cos(.044 * u) + .24 * wave
  const finger = Math.sin(2.13 * u - 1) * Math.cos(.61 * u) + .55 * Math.sin(.89 * u + 3)
  const crack = Math.max(0, finger - .72)
  const bench = 2.85 + .45 * wave + .16 * finger
  const h = Math.max(bench + 3.7, 6.8 + 13 * ease(Math.min(1, Math.max(0, .32 + ridge * .62))) + wave + 1.1 * finger)
  const depth = 1.95 + wave * .7 + finger * .68 + crack * 2.1
  const shelf = Math.min(h - 2, 4.4 + .39 * wave + .18 * finger + .35 * (h - 6))
  const ledge = ease(Math.max(0, Math.min(1, .43 + Math.cos(u * .14) * .52 + Math.sin(u * .29) * .23)))
  const shade = 1 - .43 * crack
  const a = b.pos.length / 3
  const layer = (d: number, y: number, value: number) =>
    b.point(p.x + sx * (face + d), p.y + y, p.z + sz * (face + d), shade * value, u + d * .28)
  layer(-.58, -.45, .35)
  layer(-.17 + .12 * finger, .36 + .19 * wave, .82)
  layer(.09 * finger, 1.46 + .26 * wave, 1)
  layer(.1 + finger * .24, bench, .9)
  layer(.53 + finger * .25, bench + .17, 1.17)
  layer(.62 + depth * .32, shelf - .25, .9)
  layer(.58 + depth * .32 + .29 * ledge, shelf, .93 - .24 * ledge)
  layer(.64 + depth * .32 - .26 * ledge, shelf + .28, 1.04)
  layer(.68 + depth * .32 - .16 * ledge, shelf + .58, 1.14)
  layer(depth * 1.1, shelf + (h - shelf) * .38, 1.15)
  layer(depth + .56, h - .92, .8)
  layer(depth, h - .71, 1)
  layer(depth + .28, h - .23, 1.11)
  layer(depth + 1.6, h, 1.2)
  layer(depth + 6.4, h - .85, 1)
  layer(9, -.7, .68)
  if (first) return
  const count = b.pos.length / 3 - a
  for (let i = a; i < a + count - 1; i++) {
    const j = i - count
    if (sign > 0) b.index.push(j, i, j + 1, i, i + 1, j + 1)
    else b.index.push(j, j + 1, i, i, j + 1, i + 1)
  }
}

// 모래가 쌓인 사면 위로 솟은 테이블 모양의 바위. 큰 암봉 옆에 좁은 침식 기둥을 남긴다.
function mesa(b: Batch, rnd: Random, x: number, z: number, r: number, h: number) {
  const n = 22
  const shape = Array.from({ length: n }, (_, i) => {
    const angle = (i + .4 * rnd()) * TAU / n
    const length = .68 + .32 * rnd()
    return { dx: Math.cos(angle) * length, dz: Math.sin(angle) * length, y: rnd() - .5, length }
  })
  const lip = .22 + rnd() * .45, shoulder = .25 + .23 * rnd()
  const levels = [
    [-.08, 1, .55], [.12, .75, 1], [shoulder, lip + .17, 1.1], [shoulder + .04, lip + .12, 1.15],
    [shoulder + .13, lip + .08, .84], [shoulder + .14, lip + .10, 1.11],
    [.79, lip, .88], [.91, lip - .02, .71], [.93, lip + .018, 1], [.99, lip, 1.22], [1, lip * .82, 1.23],
  ]
  let last = -1
  for (const [level, scale, shade] of levels) {
    const start = b.pos.length / 3
    for (const { dx, dz, y, length } of shape) {
      const d = r * scale * (.94 + rnd() * .06)
      const px = x + dx * d, pz = z + dz * d
      b.point(px, h * (level + y * .056), pz, shade * (length * 1.7 - .58), px + pz * .66)
    }
    if (last >= 0) b.join(last, start, n)
    last = start
  }
  b.cap(last, n, b.point(x, h, z, 1, x + z * .66))
}

function mesas(course: Course, rnd: Random, mat: MeshLambertMaterial, root: Group) {
  const chunks = new Map<string, Batch>()
  const add = (x: number, z: number, r: number, h: number) => {
    if (course.centerline.some((p, i) =>
      (p.x - x) ** 2 + (p.z - z) ** 2 < (course.width[i] / 2 + r + 5) ** 2)) return
    const key = Math.floor(x / 480) + ',' + Math.floor(z / 480)
    if (!chunks.has(key)) chunks.set(key, new Batch())
    mesa(chunks.get(key)!, rnd, x, z, r, h)
  }
  // 출발 직선이 끝나는 첫 굽이의 바깥쪽.
  add(-95, 359, 64, 89)
  add(-53, 347, 23, 70)
  add(53, 683, 115, 135)
  for (let i = 0; i < course.centerline.length; i += 32) {
    const p = course.centerline[i], s = sideAt(course, i)
    for (const k of [-1, 1]) {
      const d = k * (80 + rnd() * 285)
      const x = p.x + s.x * d, z = p.z + s.z * d
      const r = 40 + rnd() * Math.abs(d) * .45
      const h = 28 + rnd() * r
      add(x, z, r, h)
      if (rnd() < .65) add(x + s.z * r * .46, z - s.x * r * .46, r * .34, h * (.6 + .5 * rnd()))
    }
  }
  for (const chunk of chunks.values()) {
    const peaks = chunk.mesh(mat)
    peaks.castShadow = false
    peaks.receiveShadow = false
    peaks.name = 'mesa'
    root.add(peaks)
  }
}

const cactus = new Color('#81a353'), sage = new Color('#adac56'), straw = new Color('#eac36d')
const gravel = new Color('#ce7a46'), shale = new Color('#9a4b33')

// 옆 가지의 단면도 굽은 줄기를 따라 회전시킨다. 세로 골, 그늘, 밝은 끝을 정점에 굽는다.
function saguaro(b: Batch, rnd: Random, x: number, y: number, z: number, yaw: number) {
  const h = 2.1 + rnd() * 2.95, cos = Math.cos(yaw), sin = Math.sin(yaw)
  for (const side of [0, 1, -1]) {
    if (side && rnd() < .22) continue
    const bottom = side ? .3 + .29 * rnd() : -.08
    const end = side ? bottom + .23 + .25 * rnd() : 1
    const radius = side ? .043 : .061, arm = side * (.18 + .084 * rnd())
    const rings = side
      ? [[0, bottom, Math.PI / 2, .92], [arm * .67, bottom + .02, .93, 1], [arm, bottom + .103, .13, .87]]
      : [[0, bottom, 0, .8], [0, .38, 0, 1.12]]
    rings.push([arm, end - .041, 0, .87], [arm, end - .012, 0, .58])
    let last = -1
    const n = side ? 8 : 12
    for (const [span, level, tilt, w] of rings) {
      const start = b.pos.length / 3
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n
        const dx = w * radius * Math.cos(a)
        const u = (span + dx * Math.cos(tilt)) * h, v = w * radius * Math.sin(a) * h
        const shade = (.62 + .53 * level) * (i % 2 ? .64 : 1.26)
        b.point(x + u * cos - v * sin, y + (level - side * dx * Math.sin(tilt)) * h, z + v * cos + u * sin, shade, 0, cactus)
      }
      if (last >= 0) b.join(last, start, n)
      last = start
    }
    b.cap(last, n, b.point(x + arm * cos * h, y + end * h, z + arm * sin * h, 1.48, 0, sage))
  }
}

function scrub(b: Batch, rnd: Random, x: number, y: number, z: number, r: number) {
  const color = rnd() < .29 ? straw : sage
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4
    const reach = r * (.22 + .78 * rnd()), rise = r * (.45 + .89 * rnd())
    const dx = Math.cos(a), dz = Math.sin(a)
    const w = r * (.07 + .11 * rnd())
    const v = b.point(x + dz * w, y - .06, z - dx * w, .18, 0, color)
    b.point(x - dz * w, y - .06, z + dx * w, .24, 0, color)
    b.point(x + dx * reach * .39, y + rise * .67, z + dz * reach * .39, 1, 0, color)
    b.point(x + dx * reach, y + rise, z + dz * reach, 1.5, 0, straw)
    b.index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3)
  }
}

function boulder(b: Batch, rnd: Random, x: number, y: number, z: number, r: number) {
  const start = b.pos.length / 3, n = 6
  const tint = rnd() < .5 ? gravel : shale
  const rise = r * (.76 + .95 * rnd())
  for (const level of [0, 1, 2]) {
    for (let i = 0; i < n; i++) {
      const a = (i + rnd() * .4) * TAU / n
      const d = (.66 + .34 * rnd()) * r * (level === 2 ? .65 : 1)
      const height = level === 0 ? -.14 : rise * (.35 * level + .28 * rnd())
      b.point(x + Math.cos(a) * d, y + height, z + Math.sin(a) * d, .37 + .41 * level, 0, tint)
    }
  }
  b.join(start, start + n, n)
  b.join(start + n, start + 2 * n, n)
  b.cap(start + 2 * n, n, b.point(x, y + rise, z, 1.31, 0, tint))
}

export function createCanyonScenery(course: Course) {
  const root = new Group()
  const stone = sandstone(), plants = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  const faceAt = rockFace(course), signs = turnMarkers(course), rnd = random(8621)
  const drop = THEMES[course.theme].floor.drop
  const points = course.centerline
  const span = 72
  for (let from = 0; from < points.length - 1; from += span) {
    const cliff = new Batch(), shoulder = new Batch()
    const end = Math.min(from + span, points.length - 1)
    for (const sign of [1, -1]) {
      for (let j = from * 2; j <= end * 2; j++) {
        const i = Math.floor(j / 2)
        const p = points[i], s = sideAt(course, i)
        const q = j % 2 ? points[i + 1] : p
        const t = j % 2 ? sideAt(course, i + 1) : s
        const mid = { x: (p.x + q.x) / 2, y: p.y, z: (p.z + q.z) / 2 }
        const sx = sign * (s.x + t.x) / 2, sz = sign * (s.z + t.z) / 2
        const half = course.width[i] / 2, face = faceAt(mid, sx, sz, half)
        wall(cliff, mid, sx, sz, face, j * 2 + sign * 421, sign, j === from * 2)
        if (j === end * 2 || rnd() > .24 || face - half < 1.68) continue
        const d = half + 1 + .19 * rnd()
        const x = mid.x + sx * d, y = mid.y - drop, z = mid.z + sz * d
        if (signs.some(m => (x - m.x) ** 2 + (z - m.z) ** 2 < 10)) continue
        if (rnd() < .12) saguaro(shoulder, rnd, x, y, z, Math.atan2(sx, -sz) + (rnd() - .5) * .48)
        else scrub(shoulder, rnd, x, y, z, .41 + rnd() * .50)
        const radius = rnd() * .64 + .19
        boulder(shoulder, rnd, x + sz * .92, y, z - sx * .92, radius)
        boulder(shoulder, rnd, x + sz * 1.52 - .4 * sx, y, z - sx * 1.52 - .4 * sz, radius * .41)
      }
    }
    const walls = cliff.mesh(stone)
    walls.name = 'canyon'
    root.add(walls)
    if (shoulder.pos.length) {
      const scrubland = shoulder.mesh(plants)
      scrubland.name = 'scrub'
      root.add(scrubland)
    }
  }
  mesas(course, rnd, stone, root)
  return {
    root,
    dispose() {
      for (const child of root.children) if (child instanceof Mesh) child.geometry.dispose()
      stone.map?.dispose()
      stone.dispose()
      plants.dispose()
      root.clear()
    },
  }
}
