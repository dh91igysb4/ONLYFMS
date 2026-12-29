// 차도 밖의 시각적 단서. 도로 폭·충돌벽·지름길 데이터는 변경하지 않는다.
import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, RepeatWrapping, SRGBColorSpace } from 'three'
import { sideAt, tangentAt } from '../course/road.ts'
import type { Course } from '../course/types.ts'

/** 고가도로의 양쪽 단면과 하부. 다른 구간에서 다리를 볼 때 교각과 도로 사이를 잇는다. */
export function bridgeDeck(c: Course): BufferGeometry {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const night = c.theme === 'neon-sky'
  const top = new Color(night ? '#853ecc' : '#f9c796')
  const base = new Color(night ? '#29224c' : '#776378')
  const under = new Color(night ? '#171632' : '#413954')
  c.centerline.forEach((p, i) => {
    const s = sideAt(c, i)
    const w = c.width[i] * 0.5
    const offset = positions.length / 3
    for (const k of [1, -1]) {
      const x = p.x + k * w * s.x, y = p.y + k * w * s.y, z = p.z + k * w * s.z
      positions.push(x, y, z, x, y - 0.22, z, x, y - 0.83, z)
      colors.push(top.r, top.g, top.b, base.r, base.g, base.b, under.r, under.g, under.b)
    }
    if (!i) return
    for (const [a, b] of [[0, 1], [1, 2], [2, 5], [5, 4], [4, 3]]) {
      const u = offset + a, v = offset + b
      indices.push(u - 6, v - 6, u, v - 6, v, u)
    }
  })
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  return geo
}

/** 바깥쪽에 굽이 표시. 운전자 왼쪽이 +옆 방향이다. */
export function turnMarkers(c: Course) {
  const out: { i: number; turn: number; yaw: number; x: number; y: number; z: number }[] = []
  let last = -Infinity
  let distance = 0
  for (let i = 3; i < c.centerline.length - 3; i++) {
    const p = c.centerline[i], q = c.centerline[i - 1]
    distance += Math.hypot(p.x - q.x, p.z - q.z)
    const a = tangentAt(c, i - 3), b = tangentAt(c, i + 3)
    const bend = a.z * b.x - a.x * b.z
    const sharp = Math.abs(bend)
    if (sharp < 0.11 || distance - last < (sharp > 0.45 ? 14 : 30)) continue
    if (c.openWalls?.some(([start, end]) => i >= start && i <= end)) continue
    const turn = Math.sign(bend)
    const side = sideAt(c, i)
    const t = tangentAt(c, i)
    const d = -turn * (c.width[i] * 0.5 + 0.82)
    out.push({
      i, turn, x: p.x + side.x * d, y: p.y + side.y * d, z: p.z + side.z * d,
      yaw: Math.atan2(t.x, t.z) + Math.PI - turn * 1.04,
    })
    last = distance
  }
  return out
}

/** 한 장에 기둥과 반사판을 함께 그린다. 방향은 판의 앞뒷면으로 나눈다. */
export function markerTexture(night: boolean): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#414453'
  for (const x of [38, 206]) {
    ctx.fillRect(x, 110, 12, 146)
    ctx.fillStyle = '#8997a6'
    ctx.fillRect(x, 110, 4, 146)
    ctx.fillStyle = '#414453'
  }
  ctx.fillStyle = '#111526'
  ctx.fillRect(0, 0, 256, 116)
  ctx.fillStyle = night ? '#a1faff' : '#ffbd31'
  ctx.fillRect(4, 4, 248, 108)
  ctx.fillStyle = '#121623'
  ctx.fillRect(8, 8, 240, 100)
  ctx.fillStyle = night ? '#98faff' : '#ffc338'
  for (const x of [22, 98, 174]) {
    ctx.beginPath()
    ctx.moveTo(x, 18)
    ctx.lineTo(x + 32, 18)
    ctx.lineTo(x + 65, 58)
    ctx.lineTo(x + 32, 98)
    ctx.lineTo(x, 98)
    ctx.lineTo(x + 32, 58)
    ctx.fill()
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

/** 알프스 가드레일. 벽마다 같은 길이로 재시작하지 않고 실제 주행 거리에 맞춘다. */
export function guardRail(geo: BufferGeometry): CanvasTexture {
  const pos = geo.getAttribute('position')
  const uv: number[] = []
  let length = 0
  for (let i = 0; i < pos.count; i += 4) {
    const end = length + Math.hypot(pos.getX(i) - pos.getX(i + 1), pos.getZ(i) - pos.getZ(i + 1)) / 6
    uv.push(length, 0, end, 0, length, 1, end, 1)
    length = end
  }
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const steel = ctx.createLinearGradient(0, 0, 0, 96)
  for (const [y, color] of [[0, '#ffffff'], [0.13, '#b4c2d4'], [0.28, '#677388'], [0.4, '#e5ebf0'],
    [0.54, '#9ba7ba'], [0.66, '#475069'], [0.68, '#bfc4cc'], [1, '#6c7080']] as const) steel.addColorStop(y, color)
  ctx.fillStyle = steel
  ctx.fillRect(0, 0, 512, 96)
  ctx.fillStyle = '#4c566b'
  ctx.fillRect(0, 0, 3, 96)
  ctx.fillRect(226, 0, 60, 66)
  ctx.fillStyle = '#fbf3d6'
  ctx.fillRect(230, 0, 52, 62)
  ctx.fillStyle = '#fa4929'
  ctx.fillRect(235, 4, 42, 52)
  const map = new CanvasTexture(canvas)
  map.wrapS = RepeatWrapping
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

/** 점프대 강판. BoxGeometry 윗면에서 +Z(진행 방향)는 그림의 아래쪽이다. */
export function rampTexture(night: boolean): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const edge = night ? '#ff49c7' : '#f96a19'
  const ink = night ? '#70fdff' : '#ffc747'
  ctx.fillStyle = night ? '#171736' : '#352e32'
  ctx.fillRect(0, 0, 1024, 512)
  for (let x = 0; x < 1024; x += 64) {
    ctx.fillStyle = night ? '#393367' : '#594f51'
    ctx.fillRect(x + 2, 0, 61, 512)
    ctx.fillStyle = '#ffffff21'
    for (let y = 0; y < 512; y += 10) ctx.fillRect(x + 2, y, 61, 2)
  }
  for (const x of [0, 974]) {
    ctx.fillStyle = edge
    ctx.fillRect(x, 0, 50, 512)
    ctx.fillStyle = '#211b33'
    for (let y = -32; y < 512; y += 64) {
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + 50, y + 29)
      ctx.lineTo(x + 50, y + 60)
      ctx.lineTo(x, y + 31)
      ctx.fill()
    }
  }
  for (const x of [152, 332, 512, 692, 872]) {
    for (const y of [42, 184, 326]) {
      ctx.strokeStyle = y === 184 ? '#fff8dd' : ink
      ctx.lineWidth = 36
      ctx.beginPath()
      ctx.moveTo(x - 62, y)
      ctx.lineTo(x, y + 85)
      ctx.lineTo(x + 62, y)
      ctx.stroke()
    }
  }
  ctx.fillStyle = edge
  for (const y of [4, 462, 490]) ctx.fillRect(50, y, 924, 17)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
