import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, SRGBColorSpace } from 'three'
import { CARS, type CarId } from '../constants.ts'

// 모델의 번호판 홈과 하단 범퍼를 실측한 로컬 좌표(m). +Z가 앞, Y=0이 지면.
type Fitting = {
  plate: [y: number, z: number, tilt: number, width: number, height: number]
  lip?: [y: number, z: number, halfWidth: number, sweep: number]
  twin?: boolean
}
const fit: Record<CarId, Fitting> = {
  bx300:      { plate: [0.665, -2.203, 0.096, 0.36, 0.111], lip: [0.32, -2.225, 0.71, 0.115] },
  aventus:    { plate: [0.505, -2.343, -0.086, 0.39, 0.126], lip: [0.35, -2.327, 0.64, 0.125] },
  charger:    { plate: [0.512, -2.775, -0.58, 0.42, 0.144] },
  m5:         { plate: [0.744, -2.445, -0.043, 0.46, 0.126], lip: [0.264, -2.466, 0.69, 0.115], twin: true },
  p993:       { plate: [0.36, -2.102, -0.245, 0.46, 0.125], lip: [0.224, -2.076, 0.625, 0.085] },
  rmx:        { plate: [0.422, -2.264, -0.35, 0.43, 0.125], lip: [0.283, -2.212, 0.69, 0.14], twin: true },
  aristocrat: { plate: [0.711, -2.595, 0.064, 0.42, 0.12] },
}

/** 앞면은 왼쪽 7/8, 오른쪽 흰 여백은 금속 부분의 정점 색을 그대로 쓴다. */
export function plateTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const g = canvas.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 512, 128)
  g.fillStyle = '#090b12'
  g.fillRect(0, 0, 448, 128)
  const metal = g.createLinearGradient(0, 0, 0, 128)
  metal.addColorStop(0, '#788497')
  metal.addColorStop(0.32, '#f8f9f2')
  metal.addColorStop(1, '#a3abbd')
  g.fillStyle = metal
  g.beginPath()
  if (g.roundRect) g.roundRect(9, 9, 430, 110, 10)
  else g.rect(9, 9, 430, 110)
  g.fill()
  g.save()
  g.transform(1, 0, -0.21, 1, 13, 0)
  for (const [i, colour] of ['#1454e3', '#1d2136', '#ee263c'].entries()) {
    g.fillStyle = colour
    g.fillRect(45 + i * 15, 33, 12, 63)
  }
  g.fillStyle = '#101423'
  g.font = '900 84px Arial, sans-serif'
  g.fillText('ONLYFMS', 99, 95, 300)
  g.restore()
  for (const x of [26, 422]) {
    g.beginPath()
    g.arc(x, 64, 5, 0, Math.PI * 2)
    g.fill()
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

type Point = [number, number, number]

/** 번호판, 배기 팁, 범퍼와 스포일러를 한 메시로 묶는다. 차종별로 한 번만 만든다. */
export function rearTrim(id: CarId): BufferGeometry {
  const { plate, lip, twin } = fit[id]
  const pos: number[] = [], rgb: number[] = [], uv: number[] = [], indices: number[] = []
  const colour = new Color()
  const quad = (a: Point, b: Point, c: Point, d: Point, tint: number, label = false) => {
    const n = pos.length / 3
    pos.push(...a, ...b, ...c, ...d)
    colour.setHex(tint)
    for (let i = 0; i < 4; i++) rgb.push(colour.r, colour.g, colour.b)
    if (label) uv.push(0, 0, 0.875, 0, 0.875, 1, 0, 1)
    else for (let i = 0; i < 4; i++) uv.push(0.95, 0.5)
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const [y, z, tilt, w, h] = plate
  const dy = Math.cos(tilt) * h / 2, dz = Math.sin(tilt) * h / 2
  const edge = (x: number, v: number): Point => [x * w / 2, y + v * dy, z + v * dz]
  quad(edge(1, -1), edge(-1, -1), edge(-1, 1), edge(1, 1), 0xd9dfea, true)

  // 배기구마다 외벽, 가공된 금속 테두리, 어두운 안쪽을 잇는다. 불꽃도 같은 좌표에서 나온다.
  const rim = [0x8492ac, 0xa6bad5, 0xcedee7, 0xabbdd2, 0x727f98, 0x4d5465, 0x40495c, 0x343e50, 0x758197, 0x8d99a7, 0x454f61, 0x545f70]
  for (const [x, cy, cz] of CARS[id].exhaust) for (const offset of twin ? [-0.045, 0.045] : [0]) {
    const r = twin ? 0.042 : id === 'charger' ? 0.047 : 0.058
    const ring = (i: number, scale: number, back = 0): Point => {
      const a = Math.PI * i / 6
      return [x + offset + r * scale * Math.cos(a), cy + r * scale * Math.sin(a), cz + back]
    }
    for (let i = 0; i < 12; i++) {
      const j = i + 1
      quad(ring(i, 1, 0.25), ring(j, 1, 0.25), ring(j, 1), ring(i, 1), i < 6 ? 0x454d5b : 0x1c202c)
      quad(ring(i, 1), ring(j, 1), ring(j, 0.78), ring(i, 0.78), rim[i])
      quad(ring(i, 0.78), ring(j, 0.78), ring(j, 0, 0.015), ring(i, 0, 0.015), 0x08090e)
    }
  }

  // 단면을 차 폭에 맞게 휘어서 쓸어 낸다. 중앙에서 양쪽 휀더로 갈수록 앞쪽으로 붙는다.
  const blade = (half: number, sweep: number, drop: number, profile: [y: number, z: number, tint: number][]) => {
    const pt = (u: number, k: number): Point => [half * u, profile[k][0] - drop * u * u, profile[k][1] + sweep * u * u]
    for (let i = -6; i < 6; i++) {
      const l = i / 6, r = (i + 1) / 6
      for (let k = 0; k < profile.length; k++) {
        const next = (k + 1) % profile.length
        quad(pt(l, k), pt(r, k), pt(r, next), pt(l, next), profile[k][2])
      }
    }
    for (const u of [-1, 1]) quad(pt(u, 0), pt(u, 1), pt(u, 2), pt(u, 3), 0x181c26)
  }
  if (lip) {
    const [base, back, half, sweep] = lip
    blade(half, sweep, -0.008, [
      [base + 0.02, back, 0x10131d], [base - 0.032, back + 0.022, 0x474e60],
      [base - 0.049, back + 0.014, 0x080a0e], [base - 0.02, back + 0.32, 0x191d27],
    ])
    for (const x of [-0.27, -0.12, 0.12, 0.27]) {
      const z0 = back + sweep * (x / half) ** 2
      quad([x, base - 0.032, z0 + 0.035], [x, base - 0.02, z0 + 0.25],
        [x, base - 0.073, z0 + 0.21], [x, base - 0.073, z0 + 0.008], 0x0c0f16)
    }
  }
  if (id === 'p993') {
    // 스포일러의 두 받침은 엔진 덮개 안쪽에서 시작한다.
    for (const x of [-0.395, 0.395]) {
      quad([x, 0.66, -1.79], [x, 0.69, -1.64], [x, 0.979, -1.78], [x, 0.975, -1.91], 0x171d29)
      quad([x - 0.016, 0.66, -1.79], [x + 0.016, 0.66, -1.79], [x + 0.016, 0.975, -1.91], [x - 0.016, 0.975, -1.91], 0x262d3a)
    }
    blade(0.773, 0.092, 0.03, [
      [1.015, -1.99, 0x545d72], [1.005, -2.003, 0x101522],
      [0.945, -1.937, 0x1b2230], [0.96, -1.676, 0x303b4c],
    ])
    for (const x of [-0.773, 0.773]) {
      const s = Math.sign(x) * 0.015
      quad([x, 0.89, -1.873], [x, 0.914, -1.58], [x, 0.966, -1.59], [x, 1.024, -1.94], 0x191e2b)
      quad([x, 0.89, -1.873], [x - s, 0.89, -1.873], [x - s, 1.024, -1.94], [x, 1.024, -1.94], 0x10131a)
    }
  } else if (id === 'm5') {
    blade(0.705, 0.085, 0.046, [
      [1.019, -2.47, 0x525f73], [1.01, -2.473, 0x171b24],
      [0.955, -2.43, 0x0c0e15], [0.974, -2.34, 0x2b3242],
    ])
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  return geo
}
