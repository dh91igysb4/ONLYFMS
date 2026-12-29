// 길가 장식의 원형. 같은 모양을 돌려 크기만 달리하고, 면의 색과 뿌리 쪽 그늘은 정점에 구워 둔다.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'

type Point = [x: number, y: number, z: number, color: Color]

/** 위에서 내려다볼 때 시계 방향으로 나열한 점들. 면마다 법선을 따로 둬 바위 모서리와 잎이 각지게 한다. */
function facets() {
  const positions: number[] = []
  const colors: number[] = []
  function triangle(a: Point, b: Point, c: Point) {
    for (const [x, y, z, color] of [a, b, c]) {
      positions.push(x, y, z)
      colors.push(color.r, color.g, color.b)
    }
  }
  function join(lower: Point[], upper: Point[]) {
    lower.forEach((p, i) => {
      const j = (i + 1) % lower.length
      triangle(p, upper[i], lower[j])
      triangle(upper[i], upper[j], lower[j])
    })
  }
  function cap(edge: Point[], center: Point, underside = false) {
    edge.forEach((p, i) => {
      const next = edge[(i + 1) % edge.length]
      if (underside) triangle(center, p, next)
      else triangle(center, next, p)
    })
  }
  function finish() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    return geometry
  }
  return { join, cap, finish }
}

function ring(n: number, radius: number, y: number, tint: string): Point[] {
  const color = new Color(tint)
  return Array.from({ length: n }, (_, i) => {
    const a = i * Math.PI * 2 / n
    return [Math.cos(a) * radius, y, Math.sin(a) * radius, color]
  })
}

/** 지면이 y=0, 꼭대기가 13m. 둔덕 바깥쪽은 지면 밑에 묻고, 안쪽은 줄기 아래 짙은 그늘로 잇는다. */
export function firGeometry(coast: boolean): BufferGeometry {
  const mesh = facets()
  const foot = coast ? 1.5 : 0.22
  const rim = ring(10, coast ? 4.6 : 3.3, -0.08, coast ? '#e6bf83' : '#567b3d')
  const roots = ring(10, coast ? 2.5 : 1.3, foot, coast ? '#9e794e' : '#334332')
  rim.forEach((p, i) => {
    p[0] *= 1 + 0.19 * Math.sin(i * 14)
    p[2] *= 1 + 0.21 * Math.cos(i * 7)
    roots[i][1] *= 1 + 0.3 * Math.sin(i * 9)
  })
  mesh.join(rim, roots)
  mesh.cap(roots, [0, foot, 0, new Color('#241c18')])
  mesh.join(ring(6, 0.36, 0, '#38261d'), ring(6, 0.1, 9, '#9e6a41'))

  // 한 층씩 엇갈리는 가지 끝과 오목하게 파인 틈. 가장자리는 밝게, 안쪽은 푸른 녹색으로.
  for (let k = 0; k < 5; k++) {
    const base = 2.2 + k * 1.75 + (coast ? (4 - k) * 0.24 : 0)
    const radius = (3.1 - k * 0.46) * (coast ? 1.08 : 1)
    const edge = ring(14, radius, base, '#407450')
    const tips = new Color(coast ? '#86aa58' : '#70a768').multiplyScalar(0.7 + k * 0.09)
    const inner = new Color(coast ? '#456038' : '#235046')
    edge.forEach((p, i) => {
      const a = i * Math.PI / 7 + 0.56 * k
      const tip = i % 2 === 0
      const r = radius * ((tip ? 1 : 0.54) + 0.12 * Math.sin(i * 23 + k * 5))
      p[0] = Math.cos(a) * r
      p[1] += (tip ? 0 : 0.68) + 0.34 * Math.cos(i * 11 + k * 29)
      p[2] = Math.sin(a) * r
      p[3] = tip ? tips : inner
    })
    mesh.cap(edge, [0.12 * Math.sin(k), 6.6 + k * 1.6, 0, k === 4 ? tips : inner])
    mesh.cap(edge, [0, base + 0.46, 0, new Color('#122920')], true)
  }
  return mesh.finish()
}

/** 단위 상자에 맞춘 협곡 암벽. 최저 8m 절벽의 바닥 1m는 땅속이라, 높이 약 40%까지 양옆 충돌 면을 유지한다. */
export function mesaGeometry(): BufferGeometry {
  const mesh = facets()
  // 도로와 나란한 ±X면은 바위 기둥처럼 나누고, 모서리는 정상으로 갈수록 깊게 깎는다.
  const cross = [
    [1, -0.86], [1, -0.24], [1, 0.36], [1, 0.85], [0.64, 1], [-0.71, 1],
    [-1, 0.79], [-1, 0.42], [-1, -0.32], [-1, -0.84], [-0.67, -1], [0.81, -1],
  ]
  function layer(t: number, radius: number, shade: number, rough: number): Point[] {
    return cross.map(([x, z], i) => {
      const groove = Math.sin(i * 41 + 2)
      const scale = (radius + groove * rough) * 0.5
      const y = Math.min(0.5, t - 0.5 + rough * 0.25 * Math.cos(i * 7 + t * 11))
      const color = new Color().multiplyScalar(shade * (1 + groove * 0.11))
      return [x * scale, y, z * scale, color]
    })
  }
  const base = layer(0, 1, 0.78, 0)
  const wall = layer(0.4, 1, 1.08, 0)
  const ledge = layer(0.45, 0.8, 1.25, 0.09)
  const neck = layer(0.87, 0.66, 0.94, 0.14)
  const rim = layer(0.9, 0.74, 1.05, 0.12)
  const top = layer(0.99, 0.61, 1.3, 0.095)
  // 매끈한 수평선 대신, 두께를 유지한 채 지층의 경계가 암벽을 따라 굽이치게 한다.
  wall.forEach((v, i) => {
    const dy = 0.055 * Math.cos(i * 9)
    v[1] += dy
    ledge[i][1] += dy
  })
  mesh.join(base, wall)
  mesh.join(wall, ledge)
  mesh.join(ledge, neck)
  mesh.join(neck, rim)
  mesh.join(rim, top)
  mesh.cap(top, [0, 0.5, 0, new Color('#ffffff')])
  return mesh.finish()
}
