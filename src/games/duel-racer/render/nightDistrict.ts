import {
  AdditiveBlending, BoxGeometry, Color, DataTexture, DoubleSide, Group, InstancedBufferAttribute,
  InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, Object3D, PlaneGeometry,
} from 'three'
import { tangentAt } from '../course/road.ts'
import type { Course, Vec3 } from '../course/types.ts'
import { cityBlocks } from './city.ts'
import { lampSpots, signSpots } from './props.ts'
import { THEMES } from './themes.ts'
import { shopAtlas, STORES } from './nightShops.ts'

type Part = { matrix: Matrix4; color: string }
type District = { structure: Part[]; light: Part[]; panels: Matrix4[]; tiles: number[] }

// 각 건물 정면이나 교각을 기준으로 배치하고 마지막에 재질별로 합친다.
function local(d: District, p: Vec3, yaw = 0) {
  const m = new Matrix4().makeRotationY(yaw).setPosition(p.x, p.y, p.z)
  const o = new Object3D()
  function matrix(x: number, y: number, z: number, w: number, h: number, depth: number, pitch = 0, roll = 0, turn = 0) {
    o.position.set(x, y, z)
    o.scale.set(w, h, depth)
    o.rotation.set(pitch, turn, roll)
    o.updateMatrix()
    return o.matrix.clone().premultiply(m)
  }
  return {
    box(color: string, x: number, y: number, z: number, w: number, h: number, depth: number, pitch = 0, roll = 0) {
      d.structure.push({ color, matrix: matrix(x, y, z, w, h, depth, pitch, roll) })
    },
    glow(color: string, x: number, y: number, z: number, w: number, h: number, turn = 0) {
      d.light.push({ color, matrix: matrix(x, y, z, w, h, 1, 0, 0, turn) })
    },
    shop(tile: number, x: number, y: number, z: number, w: number, h: number, turn = 0) {
      d.panels.push(matrix(x, y, z, w, h, 1, 0, 0, turn))
      d.tiles.push(tile)
    },
  }
}

/** 점프대와 지름길을 피해 곧은 구간에만 주탑을 세운다. 끝 케이블까지 도로 양옆이 평행해야 한다. */
export function bridgeSites(course: Course): number[] {
  const sites: number[] = []
  const road = course.centerline
  for (let i = 26; i < course.finish - 29; i++) {
    const p = road[i], t = tangentAt(course, i)
    if (course.skips?.some(([a, b]) => i >= a - 35 && i <= b + 35)) continue
    if (course.boxes.some(b => b.kind === 'ramp' && Math.hypot(b.center.x - p.x, b.center.z - p.z) < 120)) continue
    let straight = true
    for (let j = i - 21; j <= i + 21; j++) {
      const q = road[j]
      const side = (q.x - p.x) * t.z - (q.z - p.z) * t.x
      if (Math.abs(side) + (course.width[j] - course.width[i]) / 2 > 0.56 || Math.abs(q.y - p.y) > 0.65) {
        straight = false
        break
      }
    }
    if (straight) {
      sites.push(i)
      i += 128
    }
  }
  return sites
}

function viaduct(c: Course, d: District) {
  bridgeSites(c).forEach((i, k) => {
    const t = tangentAt(c, i)
    const { box, glow } = local(d, c.centerline[i], Math.atan2(t.x, t.z))
    const span = c.width[i] / 2 + 1.65
    const steel = '#373963'
    const trim = k % 2 ? '#ffc096' : '#b0efff'
    // 가로보와 그 아래에 비치는 간접 조명.
    box(steel, 0, 22.7, 0, 2 * span, 1.28, 2.9)
    box('#1d2144', 0, 22.1, 0, 2 * span, 0.25, 3.2)
    box(trim, 0, 22.24, -1.49, 2 * span, 0.13, 0.12)
    glow(trim, 0, 22.25, -1.69, 2 * span, 3)
    for (const side of [-1, 1]) {
      const x = side * span
      const neon = side > 0 ? '#32e6ff' : '#ff529c'
      box('#242347', x, -5, 0, 2, 74, 3)
      box(steel, x, 16, -1.5, 1.76, 32, 0.33)
      box(neon, x - side * 0.73, 16, -1.71, 0.17, 32, 0.12)
      box(neon, x - side, 16, 0, 0.1, 32, 0.36)
      glow(neon, x, 16, -1.85, 5, 46)
      box('#ffa894', x, 32.2, 0, 0.42, 0.42, 0.42)
      glow('#ff383d', x, 32.4, -0.32, 5, 5)
      box(steel, x, -0.87, 0, 3.45, 1.1, 152)
      box(neon, x - side * 1.52, -0.32, 0, 0.2, 0.09, 152)
      for (const dir of [-1, 1]) {
        for (let n = 0; n < 9; n++) {
          const y = 15.5 + n * 1.95, z = dir * (14 + 7.5 * n)
          const len = Math.hypot(y, z)
          box(n % 3 === 0 ? neon : '#aaa8da', x, y / 2, z / 2, 0.135, len, 0.135, -Math.atan2(z, y))
          box(steel, x, 0.12, z, 1.15, 0.9, 2.6)
          box(trim, x, 0.55, z, 1.2, 0.12, 2.6)
          glow(neon, x, 0.7, z - 1.35, 4, 3)
        }
      }
    }
  })
}

// 고가도로의 도심은 저층을 가로지르는 불빛, 계단식 상부와 송신탑으로 층을 나눈다.
function crowns(c: Course, d: District) {
  cityBlocks(c, 1).forEach(({ center, half, glow: neon }, i) => {
    const { box, glow } = local(d, { ...center, y: center.y + half.y })
    const w = half.x * 1.54, h = 2.8 + (i * 17 % 9), depth = half.z * 1.54
    const dark = '#1b1c41'
    box(dark, 0, h * 0.5, 0, w, h, depth)
    box('#4b4873', 0, h, 0, w + 0.16, 0.22, depth + 0.16)
    // 상층 기계실의 환기구와 비상등. 큰 옥탑에서는 창 사이 폭을 다르게 둔다.
    if (h > 5) {
      for (let k = 0; k < 3; k++) {
        box(k === 1 ? '#464972' : '#35355b', 0, 1.15 + k * 0.62, 0, w + 0.09, 0.25, depth + 0.09)
      }
      for (const side of [-1, 1]) {
        box('#ff667c', side * w / 2, h + 0.23, side * depth / 2, 0.31, 0.31, 0.31)
      }
    }
    if (i % 3 !== 0) {
      for (let n = 0; n < 3; n++) box(n ? '#5a6993' : neon, 0, h - 0.5 - n * 0.63, 0, w + 0.21, 0.19, depth + 0.21)
      const x = (i % 2 ? 1 : -1) * (half.x - 0.09)
      const z = (i % 5 ? 1 : -1) * (half.z - 0.09)
      for (const side of [-1, 1]) {
        box('#27294e', x * side, -half.y, z * side, 0.99, half.y * 2, 0.99)
        box(neon, x * side, -half.y, z * side, 1.04, half.y * 2, 0.28)
        box(neon, x * side, -half.y, z * side, 0.28, half.y * 2, 1.04)
      }
    } else {
      const height = 6 + i * 11 % 16
      box('#333761', 0, h + 1.7, 0, w * 0.65, 3.4, depth * 0.6)
      box(dark, 0, h + height / 2, 0, 0.52, height, 0.52)
      box('#ff6573', 0, h + height, 0, 0.58, 0.63, 0.58)
      for (const turn of [0, Math.PI / 2]) glow('#ff325b', 0, h + height + 0.18, 0, 8, 8, turn)
    }
  })
}

function street(c: Course, d: District) {
  const signs = signSpots(c, 1)
  const lamps = lampSpots(c, THEMES[c.theme].lamps!.every, 1.2)
  const buildings = c.boxes.filter(b => b.kind === 'building')
  signs.forEach(({ pos, size, yaw }, i) => {
    const { box, shop, glow } = local(d, { ...pos, y: 0 }, yaw)
    const w = Math.min(7.94, size.w + 0.21)
    // 양옆 상점마다 다른 순서로 간판을 돌려서 같은 가게가 한 줄에 이웃하지 않게 한다.
    const row = Math.floor(i / 2)
    const tile = (row * (i % 2 ? 3 : 5) + Math.floor(row / 4) + (i % 2) * 5) % STORES.length
    const neon = STORES[tile][0]
    shop(tile, 0, 2.15, 0.058, w, 4.28)
    box('#141533', 0, 4.33, 0.34, w, 0.25, 1.06)
    box(neon, 0, 4.29, 0.88, w * 0.95, 0.085, 0.035)
    if (i % 3 !== 0) glow(neon, 0, 3.8, 0.96, w * 1.5, 6.8)
    // 돌출 간판은 운전자와 마주 보도록 한다. 1층 아래 공간과 가로등은 비운다.
    if (i % 5 === 0 || (i % 5 !== 1 && i % 7 !== 4)) return
    if (lamps.some(l => Math.abs(l.pos.x - pos.x) < 2 && Math.abs(l.pos.z - pos.z) < 2)) return
    const dir = Math.sign(Math.sin(yaw - buildings[i].rot.yaw))
    const turn = dir * Math.PI / 2
    const height = 5.1 + (i * 3 % 7) * 0.36
    const y = 4.83 + height * 0.5
    box('#222345', 0, y, 1.04, 0.34, height + 0.11, 2.04)
    shop(tile + STORES.length, dir * 0.19, y, 1.07, 1.94, height, turn)
    glow(neon, dir * 0.35, y, 1.15, 6.4, height * 1.8, turn)
  })

  for (let i = 29; i < c.finish - 40; i += 83) {
    const t = tangentAt(c, i)
    const f = tangentAt(c, i + 4)
    if (f.x * t.x + f.z * t.z < 0.998) continue
    const { box, glow } = local(d, c.centerline[i], Math.atan2(t.x, t.z))
    const w = c.width[i] + 5
    const tint = i % 2 ? '#4aeaff' : '#ff61b1'
    box('#11162c', 0, 10, 0, w, 3.3, 4)
    for (let j = -7; j <= 7; j++) {
      const x = j * w / 15
      box(j % 4 ? '#3f6895' : '#945f87', x, 10.15, -2.01, w / 15 - 0.17, 2.36, 0.05)
      box(j % 4 ? '#a0d9ff' : '#ffb682', x, 11, -2.05, w / 15 - 0.25, 0.135, 0.05)
      box('#233755', x, 10.15, -2.1, 0.14, 3.1, 0.16, 0, (j % 2 ? -1 : 1) * 0.58)
    }
    box(tint, 0, 8.57, -2.04, w, 0.12, 0.2)
    glow(tint, 0, 8.59, -2.2, w * 1.4, 3.5)
    for (const x of [-10, -5, 0, 5, 10]) box('#ffdcc0', x, 8.33, 0, 1.8, 0.08, 0.46)
  }
}

// 빛무리는 작은 공용 텍스처 한 장으로 그린다. 안개 속에서 더해지는 색은 검게 감쇠시킨다.
function lights() {
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    const r = Math.hypot(i / 4 % 64 - 31.5, Math.floor(i / 256) - 31.5) / 32
    pixels.set([255, 255, 255, Math.round(105 * Math.max(0, 1 - r) ** 2)], i)
  }
  const map = new DataTexture(pixels, 64, 64)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  const mat = new MeshBasicMaterial({ map, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
  mat.forceSinglePass = true
  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        gl_FragColor.a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
      #endif`)
  }
  return mat
}

export function createNightDistrict(course: Course): { root: Group; dispose(): void } {
  const d: District = { structure: [], light: [], panels: [], tiles: [] }
  if (course.theme === 'neon-sky') {
    viaduct(course, d)
    crowns(course, d)
  } else if (course.theme === 'neon-street') street(course, d)
  const root = new Group()
  const meshes: InstancedMesh<BoxGeometry | PlaneGeometry, MeshBasicMaterial>[] = []
  const add = (geo: BoxGeometry | PlaneGeometry, mat: MeshBasicMaterial, transforms: Matrix4[]) => {
    const mesh = new InstancedMesh(geo, mat, transforms.length)
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m))
    meshes.push(mesh)
    root.add(mesh)
    return mesh
  }
  for (const parts of [d.structure, d.light]) {
    if (!parts.length) continue
    const solid = parts === d.structure
    const mesh = add(solid ? new BoxGeometry() : new PlaneGeometry(), solid ? new MeshBasicMaterial() : lights(), parts.map(p => p.matrix))
    const color = new Color()
    parts.forEach((p, i) => mesh.setColorAt(i, color.set(p.color)))
  }
  if (d.tiles.length) {
    const geo = new PlaneGeometry()
    geo.setAttribute('tile', new InstancedBufferAttribute(new Float32Array(d.tiles), 1))
    const mat = new MeshBasicMaterial({ map: shopAtlas(), toneMapped: false })
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float tile;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vec2 st = mix(vec2(.013), vec2(.987), vMapUv);
          vMapUv = tile < 8.0
            ? (st + vec2(mod(tile, 4.0), 3.0 - floor(tile / 4.0))) / 4.0
            : (st + vec2(tile - 8.0, 0.0)) / vec2(8.0, 2.0);`)
    }
    add(geo, mat, d.panels)
  }
  return {
    root,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.material.map?.dispose()
        mesh.material.dispose()
        mesh.dispose()
      }
      meshes.length = 0
      root.clear()
    },
  }
}
