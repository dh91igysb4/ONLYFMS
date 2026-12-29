import {
  BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, SRGBColorSpace,
} from 'three'
import { sideAt } from '../course/road.ts'
import type { Course } from '../course/types.ts'
import { THEMES } from './themes.ts'

const random = (seed: number) => () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}

type Spot = { x: number; z: number; radius: number; height: number; yaw: number; rock: boolean }

/** 모든 굽이에서 눈둑과 나뭇가지 사이를 비워 둔다. 바깥 숲은 듬성듬성 무리로 배치한다. */
export function forestSpots(course: Course): Spot[] {
  const rnd = random(2026)
  const points = course.centerline
  const result: Spot[] = []
  const forbidden = course.boxes.filter(b => b.kind !== 'ground')
  // 코스를 가로로 나눠 다른 헤어핀의 후보 중 같은 구간만 검사한다.
  const corridor = new Map<number, number[]>()
  for (let i = 0; i < points.length; i++) {
    const margin = course.width[i] / 2 + 3.3 + 3.7
    const lo = Math.floor((points[i].x - margin) / 32)
    const hi = Math.floor((points[i].x + margin) / 32)
    for (let j = lo; j <= hi; j++) {
      if (!corridor.has(j)) corridor.set(j, [])
      corridor.get(j)!.push(i)
    }
  }
  const occupied = new Set<string>()
  for (let i = 0; i < points.length; i += 2) {
    const p = points[i]
    const s = sideAt(course, i)
    for (const sign of [-1, 1]) {
      const clearing = Math.cos(i * 0.113 + sign) + 0.6 * Math.sin(i * 0.059) > 0.95
      for (let k = 0; k < 6; k++) {
        const rock = k === 0 && rnd() < (clearing ? 0.68 : 0.23)
        if (!rock && clearing && k < 3 && rnd() < 0.8) continue
        const height = rock ? 0.65 + rnd() * 1.7 : 5 + 13 * rnd() + 1.1 * k
        const radius = rock ? height * 1.2 : Math.min(3.7, height * (0.135 + 0.061 * rnd()))
        const d = sign * (course.width[i] / 2 + 3.3 + radius + 2.4 * k * k + (6 + k * 3) * rnd())
        const shift = (rnd() - 0.5) * (7 + k * 7)
        const x = p.x + s.x * d - s.z * shift
        const z = p.z + s.z * d + s.x * shift
        const key = Math.floor(x / 4.8) + ',' + Math.floor(z / 4.8)
        if (occupied.has(key)) continue
        // 이웃한 헤어핀이나 맞은편 도로도 검사한다. 중심선 샘플 간격은 약 4m.
        const blocked = corridor.get(Math.floor(x / 32))?.some(j =>
          (points[j].x - x) ** 2 + (points[j].z - z) ** 2 < (course.width[j] / 2 + 3.3 + radius) ** 2)
        if (blocked || forbidden.some(b => Math.hypot(x - b.center.x, z - b.center.z) < Math.hypot(b.half.x, b.half.z) + radius)) continue
        occupied.add(key)
        result.push({ x, z, radius, height, yaw: rnd() * Math.PI * 2, rock })
      }
    }
  }
  return result
}

/** 두 방향의 가문비나무를 한 장에 그린다. 짙은 속가지 위에 잔가지와 눈을 겹친다. */
function needles(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const g = canvas.getContext('2d')!
  const rnd = random(412)
  g.lineCap = 'round'
  const line = (x: number, y: number, x2: number, y2: number, width: number, color: string) => {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x2, y2)
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke()
  }
  for (const center of [128, 384]) {
    g.save()
    g.translate(center, 0)
    for (let i = 0; i < 20; i++) {
      const w = 1 + i * 0.68
      line(0, i * 51 + 8, 0, i * 51 + 61, w, '#443d3e')
      line(w * 0.26, i * 51 + 8, w * 0.26, i * 51 + 61, w * 0.27, '#766560')
    }
    // 맨 위 새 가지를 가늘게 두고, 수관은 방향마다 층과 간격이 다르다.
    for (let h = 12; h <= 86; h += 4) {
      const tip = (rnd() < 0.5 ? 1 : -1) * h * (0.06 + 0.13 * rnd())
      line(0, h, tip, h + 7, 1.5 + h / 27, '#51645e')
      line(0, h - 2, tip, h + 5, 1.2 + h / 57, '#d1d5db')
    }
    const tiers = center === 128 ? 34 : 27
    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / tiers
      const span = 8 + Math.pow(t, 0.77) * 104
      const y = 68 + t * 830
      for (const side of [-1, 1]) {
        if (rnd() < 0.11) continue
        const len = span * (0.34 + rnd() * 0.66)
        const drop = (0.18 + rnd() * 0.77) * len
        const y0 = y + rnd() * 17
        line(0, y0, side * len, y0 + drop, 1 + 4 * t, '#303232')
        // 눈이 얹힌 곳과 사이사이 드러난 솔잎의 밀도 차이.
        const frost = 0.28 + rnd() * 0.74
        for (let j = 0; j < 5 + len * 0.29; j++) {
          const u = rnd()
          const x = side * len * u
          const by = y0 + (u + 0.38 * u * (1 - u)) * drop + (rnd() - 0.5) * 11
          const tail = (4 + 22 * rnd()) * (0.23 + t)
          const tint = rnd() < 0.36 ? '#365051' : '#233336'
          line(x, by, x + side * 5, by + tail, 1.8 + (2 + 5 * t) * rnd(), tint)
          for (let n = 0; n < 5; n++) {
            line(x, by + n, x + side * (2 + 13 * rnd()), by + tail * rnd() + n * 2, 1.2, '#485a59')
          }
          if (rnd() > frost) continue
          const w = 2 + rnd() * (4 + t * 10)
          line(x, by, x + side * 7, by + w * 0.6, w, '#95a7bc')
          line(x, by - w * 0.3, x + side * 6, by, w * 0.73, rnd() < 0.5 ? '#d3d8e0' : '#f5f3f0')
        }
      }
      // 줄기 앞쪽의 짧은 가지가 중앙의 대칭선을 끊는다.
      for (let j = 0; j < 7; j++) {
        const x = (rnd() - 0.5) * span * 0.66
        const by = y + rnd() * 32
        line(x, by, x + rnd() * 8 - 4, by + 13 + rnd() * 12, 2 + 12 * t, '#374b4f')
        if (rnd() < 0.63) line(x, by, x + rnd() * 6 - 3, by + 5, 3 + 6 * t, '#b8c6d4')
      }
    }
    g.restore()
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

/** 수관 중심을 향해 휘는 법선으로 빛을 받는다. 양면 모두 윗면에 하늘빛이 닿게 한다. */
function spruce(): BufferGeometry {
  const pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  for (const axis of [0, 1]) for (const face of [1, -1]) {
    const start = pos.length / 3
    for (const y of [0, 1]) for (const u of [-1, 0, 1]) {
      const a = axis ? u : face * 0.42
      const b = axis ? -face * 0.42 : u
      // 세로 길이가 반경의 약 6배인 인스턴스의 역변환을 보정한다.
      const len = Math.hypot(a, b, 4.2)
      normal.push(a / len, 4.2 / len, b / len)
      pos.push(axis * u, y, (1 - axis) * u)
      uv.push(axis * 0.5 + 0.25 + u * 0.248, y)
    }
    for (let i = start; i < start + 2; i++) {
      if (face > 0) index.push(i, i + 3, i + 1, i + 1, i + 3, i + 4)
      else index.push(i, i + 1, i + 3, i + 1, i + 4, i + 3)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return geometry
}

function boulder(): BufferGeometry {
  const geo = new IcosahedronGeometry(1, 1)
  const p = geo.getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const r = 0.86 + 0.13 * Math.sin(x * 17 + y * 3 + z * 4)
    p.setXYZ(i, x * r, y * r + 0.16 * x - 0.05 * z, z * r)
    const snow = y + Math.sin(x * 5 - z * 8) * 0.14 > 0.34
    const c = new Color(snow ? '#e4e8f1' : '#5d6171').multiplyScalar(0.86 + 0.14 * y)
    colors.push(c.r, c.g, c.b)
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}

function contactMap(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')!
  const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(30,38,53,0.68)')
  gradient.addColorStop(0.4, 'rgba(47,65,90,0.32)')
  gradient.addColorStop(1, 'rgba(59,74,99,0)')
  g.fillStyle = gradient
  g.fillRect(0, 0, 64, 64)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

export function createWinterForest(course: Course) {
  const root = new Group()
  const tree = spruce(), rock = boulder(), contact = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const atlas = needles(), shade = contactMap()
  const branches = new MeshLambertMaterial({ map: atlas, alphaTest: 0.37 })
  const stone = new MeshLambertMaterial({ vertexColors: true })
  const shadow = new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })
  const meshes: InstancedMesh[] = []
  const dummy = new Object3D()
  const tint = new Color()
  const rnd = random(5111)
  const chunks = new Map<string, Spot[]>()
  const y = Math.min(...course.centerline.map(p => p.y)) - THEMES[course.theme].floor.drop
  for (const spot of forestSpots(course)) {
    const key = Math.floor(spot.x / 180) + ',' + Math.floor(spot.z / 180)
    if (!chunks.has(key)) chunks.set(key, [])
    chunks.get(key)!.push(spot)
  }
  for (const all of chunks.values()) {
    const add = (geo: BufferGeometry, mat: MeshLambertMaterial | MeshBasicMaterial, spots: Spot[]) => {
      if (!spots.length) return
      const batch = new InstancedMesh(geo, mat, spots.length)
      batch.castShadow = batch.receiveShadow = geo !== contact
      spots.forEach(({ x, z, height, radius, yaw }, i) => {
        dummy.position.set(x, y + (geo === contact ? 0.022 : -0.05), z)
        dummy.rotation.set(0, yaw, 0)
        if (geo === contact) dummy.scale.set(radius * 2.6, 1, radius * 2.6)
        else if (geo === rock) {
          dummy.rotation.z = (rnd() - 0.5) * 0.58
          dummy.scale.set(radius, height * (0.51 + rnd() * 0.82), radius * (0.49 + rnd() * 0.48))
          batch.setColorAt(i, tint.setScalar(0.8 + 0.31 * rnd()))
        } else {
          dummy.rotation.z = (rnd() - 0.5) * 0.075
          dummy.scale.set(radius * (0.61 + 0.39 * rnd()), height, radius)
          const sun = rnd()
          batch.setColorAt(i, tint.setRGB(0.87 + sun * 0.58, 0.86 + sun * 0.47, 0.88 + sun * 0.38))
        }
        dummy.updateMatrix()
        batch.setMatrixAt(i, dummy.matrix)
      })
      batch.computeBoundingSphere()
      root.add(batch)
      meshes.push(batch)
    }
    add(tree, branches, all.filter(p => !p.rock))
    add(rock, stone, all.filter(p => p.rock))
    add(contact, shadow, all)
  }
  return {
    root,
    dispose() {
      for (const x of meshes) x.dispose()
      for (const x of [tree, rock, contact, atlas, shade, branches, stone, shadow]) x.dispose()
      root.clear()
    },
  }
}
