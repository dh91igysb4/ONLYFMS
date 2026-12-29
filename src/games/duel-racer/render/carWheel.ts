import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { CarId } from '../constants.ts'

type Wheel = { rim: number; spokes: number; width: number; sweep: number; alloy: number }
const wheels: Record<CarId, Wheel> = {
  bx300:      { rim: 0.75, spokes: 6, width: 0.088, sweep: 0, alloy: 0xb4bed2 },
  aventus:    { rim: 0.78, spokes: 9, width: 0.055, sweep: 0.12, alloy: 0x98a5b9 },
  charger:    { rim: 0.66, spokes: 5, width: 0.117, sweep: 0, alloy: 0x88919e },
  m5:         { rim: 0.74, spokes: 10, width: 0.054, sweep: 0, alloy: 0xe1e6ed },
  p993:       { rim: 0.74, spokes: 5, width: 0.105, sweep: 0.14, alloy: 0xd7dce4 },
  rmx:        { rim: 0.79, spokes: 7, width: 0.076, sweep: 0.10, alloy: 0xcdb99c },
  aristocrat: { rim: 0.69, spokes: 8, width: 0.068, sweep: 0, alloy: 0xd7d0bf },
}

/** X축으로 굴린다. 바깥쪽은 +X, 반폭과 반지름은 각각 1이다. */
export function wheelGeometry(id: CarId): BufferGeometry {
  const { rim, spokes, width, sweep, alloy } = wheels[id]
  const pos: number[] = [], rgb: number[] = [], indices: number[] = []
  const color = new Color()
  const vertex = (x: number, y: number, z: number, tint: number) => {
    pos.push(x, y, z)
    color.setHex(tint)
    rgb.push(color.r, color.g, color.b)
  }
  const tau = 2 * Math.PI
  // 단면을 회전시켜 이웃한 고리를 잇는다. 금속과 고무의 경계는 정점을 나눠 날을 살린다.
  const lathe = (n: number, profile: [x: number, radius: number, tint: number][]) => {
    let last = -1
    for (const [x, radius, tint] of profile) {
      const start = pos.length / 3
      for (let i = 0; i < n; i++) {
        const a = tau * i / n
        vertex(x, radius * Math.cos(a), radius * Math.sin(a), tint)
        if (last < 0) continue
        const j = (i + 1) % n
        indices.push(last + i, last + j, start + i, start + i, last + j, start + j)
      }
      last = start
    }
  }
  const disc = (n: number, x: number, radius: number, tint: number, y = 0, z = 0) => {
    const start = pos.length / 3
    for (let i = 0; i < n; i++) {
      const a = (x < 0 ? -tau : tau) * i / n
      vertex(x, y + radius * Math.cos(a), z + radius * Math.sin(a), tint)
      if (i >= 2) indices.push(start, start + i - 1, start + i)
    }
  }

  const segments = 28
  disc(segments, -1, 0.91, 0x11131a)
  lathe(segments, [
    [-1, 0.91, 0x13151b], [-0.79, 1, 0x22242b], [0.78, 1, 0x272931],
    [0.95, 0.968, 0x343641], [1, 0.895, 0x22242d], [0.96, rim, 0x101117],
  ])
  lathe(segments, [
    [0.96, rim, 0x828b9b], [0.99, rim - 0.016, 0xffffff], [0.99, rim - 0.052, alloy],
  ])
  lathe(segments, [
    [0.99, rim - 0.052, 0x4c5362], [0.57, rim - 0.068, 0x151923], [0.57, rim - 0.135, 0x171b21],
  ])
  // 림 안쪽에 한 단 들어간 브레이크 디스크와 허브.
  lathe(segments, [[0.57, rim - 0.135, 0x929ba9], [0.57, 0.29, 0x4b505c], [0.57, 0.22, 0x21242f]])
  lathe(16, [[0.56, 0.23, 0x3c4350], [0.935, 0.18, alloy], [0.96, 0.087, 0xf1f5ff]])
  disc(16, 0.96, 0.087, 0x182431)
  for (let i = 0; i < 5; i++) {
    const a = tau * i / 5
    disc(6, 0.957, 0.022, 0x313849, 0.133 * Math.cos(a), 0.133 * Math.sin(a))
  }

  // 허브에서 좁아졌다가 림 쪽에서 퍼지는 스포크. 양 모서리를 뒤로 접는다.
  for (let i = 0; i < spokes; i++) {
    const angle = tau * i / spokes
    const section = (r: number, x: number, w: number, twist: number) => {
      const c = Math.cos(angle + twist), s = Math.sin(angle + twist)
      const point = (u: number, depth: number, tint: number) =>
        vertex(x - depth, r * c - u * w * s, r * s + u * w * c, tint)
      point(-1, 0.13, 0x41495b)
      point(-0.65, 0, 0xf1f6ff)
      point(0.63, 0.01, alloy)
      point(1, 0.13, 0x384152)
    }
    const start = pos.length / 3
    section(0.16, 0.91, width * 0.76, 0)
    section(0.4, 0.845, width * 0.72, sweep * 0.3)
    section(rim - 0.036, 0.976, width * 1.18, sweep)
    for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) {
      const a = start + 4 * k + j
      indices.push(a, a + 4, a + 1, a + 1, a + 4, a + 5)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  geometry.computeVertexNormals()
  return geometry
}
