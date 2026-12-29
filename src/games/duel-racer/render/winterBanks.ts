import { BufferGeometry, Float32BufferAttribute } from 'three'
import { sideAt, WALL_HEIGHT } from '../course/road.ts'
import type { Course } from '../course/types.ts'

/** 충돌벽 안쪽 면은 도로 끝에 두고 눈이 쌓인 둔덕은 도로 바깥으로 넓어진다. */
export function winterBanks(course: Course): BufferGeometry {
  const pos: number[] = [], tint: number[] = [], index: number[] = []
  const profile = [[-0.38, -0.08], [-0.03, 0.12], [0, 0.52], [0.24, 0.88], [0.71, 1], [1.38, 0.92], [2.14, 0.57], [3.8, -0.32]]
  const n = profile.length
  for (const k of [-1, 1]) {
    course.centerline.forEach((p, i) => {
      const s = sideAt(course, i)
      const wave = Math.sin(0.118 * p.x + 0.064 * p.z + 2 * k)
      const h = WALL_HEIGHT * (0.85 + 0.18 * wave + 0.1 * Math.sin(0.46 * i + k))
      for (let j = 0; j < n; j++) {
        const [d, height] = profile[j]
        const noise = 0.055 * Math.cos(i * 7.9 + j * 13) + 0.082 * Math.sin(i * 0.98 + j * 3.6)
        const width = k * (course.width[i] / 2 + d * (1.0 + 0.14 * wave + noise))
        const shade = 0.81 + 0.18 * height + noise * 0.52
        const a = pos.length / 3
        pos.push(p.x + s.x * width, p.y + s.y * width + height * (h + noise), p.z + s.z * width)
        tint.push(shade * 0.94, shade * 0.97, shade)
        if (i && j) {
          const b = a - n
          if (k > 0) index.push(b - 1, a - 1, a, b - 1, a, b)
          else index.push(b - 1, a, a - 1, b - 1, b, a)
        }
      }
    })
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new Float32BufferAttribute(tint, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
