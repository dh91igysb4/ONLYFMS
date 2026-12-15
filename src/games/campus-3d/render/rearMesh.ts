import * as THREE from 'three'
import { rear, flights, rearHeight } from './rearSteps.ts'

export function rearMesh(m: number) {
  const pos: number[] = [], colors: number[] = []
  const { left, right, margin } = rear
  const a = left + margin, b = right - margin
  type Point = [number, number, number]
  function face(p: Point, q: Point, r: Point, s: Point | null, color: number) {
    const c = new THREE.Color(color)
    for (const v of (!s ? [p, q, r] : [p, q, r, p, r, s])) {
      pos.push(...v.map(n => n * m))
      colors.push(c.r, c.g, c.b)
    }
  }
  function slab(x: number, X: number, z: number, Z: number, h: number, H: number, color: number) {
    face([x,h,z], [x,H,Z], [X,H,Z], [X,h,z], color)
  }
  for (const [i, f] of flights.entries()) {
    const { start, end, steps, high, low } = f
    const pitch = (end - start) / steps
    if (i) slab(left, right, flights[i-1].end, start, high, high, 0xc3bfb5)
    for (const x of [left, b]) slab(x, x + margin, start, end, high, low, 0xb1ab9e)
    for (let j = 0; j <= steps; j++) {
      const z = Math.max(start, start + (j - .5) * pitch)
      const Z = Math.min(end, start + (j + .5) * pitch)
      const mid = start + j * pitch
      const h = rearHeight(a, mid)
      slab(a, b, z, Z, h, h, 0xd2cec4)
      if (j < steps) {
        const next = rearHeight(a, mid + pitch)
        slab(a, b, Z, Z, h, h - .09, 0xe1ded4)
        slab(a, b, Z, Z, h - .09, next, 0x928e85)
      }
      // 돌판과 디딤판이 만나는 삼각형을 앞뒤로 나눠 메운다.
      for (const x of [a, b]) {
        for (const t of [z, Z]) {
          const tip: Point = [x,h,mid]
          if (t !== mid) face([x,h,t], [x,rearHeight(left,t),t], tip, null, 0x9d998f)
        }
      }
    }
  }
  const last = flights[flights.length - 1]
  slab(left, right, last.end, rear.bottom, last.low, last.low, 0x898883)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  mesh.name = 'rear-steps'
  mesh.receiveShadow = mesh.castShadow = true
  return mesh
}
