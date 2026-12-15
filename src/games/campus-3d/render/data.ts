// 캠퍼스 3D 자료 읽기(three 없이, 시험 가능). 자료는 scripts/rotate-art/campus3d.py가 public/campus3d/에 만든다.
// 자료 좌표: 복셀(1복셀 = scene.voxM m), x 동·y 남·z 위, 운동장 높이 z 0.
// three 좌표: X = x·m(동), Y = z·m(위), Z = y·m(남). 오른손 좌표계 그대로(동 × 위 = 남).

export type Building = { id: string; art: string; x: number; y: number; z: number; size: [number, number, number]; det?: boolean }
export type DroneCam = { name: string; rvec: number[]; tvec: number[]; f: number; w: number; h: number }
export type Scene = {
  voxM: number
  size: [number, number]
  step: number
  buildings: Building[]
  trees: [number, number, number, string][]
  drone: DroneCam[]
}

/** groups: 재질 번호마다 index 구간(start, count). uvs: 면을 따라 잰 m(벽돌·골판 무늬용) */
export type MeshArrays = {
  positions: Float32Array
  normals: Float32Array
  colors: Float32Array
  uvs: Float32Array
  index: Uint32Array
  groups: { start: number; count: number; mat: number }[]
}

/**
 * 재질 번호(scripts/rotate-art/campus_models.py MAT와 같음): 0 무광 1 벽돌 2 유리 3 골판 금속 4 금속 5 방수 지붕 6 잎 7 태양광
 */
export const MATS = 8

/** 진짜 도형(b-<이름>.det.json): 좌표는 모델 안 복셀(높이는 실제), 색 0xRRGGBB, m 재질 번호 */
export type DetItem =
  | { t: 'box'; p: [number, number, number, number, number, number, number, number]; c: number; m: number }
  | { t: 'cyl'; p: [number, number, number, number, number, number, number, number, number?, number?]; c: number; m: number }
  | { t: 'bar'; p: [number, number, number, number, number, number, number]; c: number; m: number }
  | { t: 'ring'; p: [number, number, number, number, number]; c: number; m: number }
  | { t: 'sph'; p: [number, number, number, number, number, number, number, number, number]; c: number; m: number }
  | { t: 'vault'; p: [number, number, number, number, number, number, number]; c: number; m: number }
  | { t: 'roof'; p: [number, number, number, number, number, number, number, number]; c: number; m: number }
  | { t: 'fan'; p: [number, number, number, number, number, number, number, number, number?, number?, number?]; c: number; m: number }
  /** 그림 판(둥근 문장·벽 글자): 앞면 가운데 (cx, cy), 높이 z0~z1, 가로 폭 w, 앞면이 보는 쪽 rz°(동 0 → 남 90), 그림 public/campus3d/<src>.
   *  sh 'rect' = 네모 판(투명한 곳은 버림), dp = 앞면에서 벽 쪽 두께(복셀, 겹겹이 깐다) */
  | { t: 'img'; p: [number, number, number, number, number, number]; src: string; sh?: 'rect'; dp?: number; c: number; m: number }
  /** 잎 칸(담쟁이·관목): p = [x, y, z, nx, ny, nz]…(칸 가운데·덩이 바깥 쪽), cs = 칸마다 색 */
  | { t: 'leaf'; p: number[]; cs: number[]; c: number; m: number }
export type Terrain = { w: number; h: number; step: number; heights: Float32Array }

/** gzip이면 풀고(서버가 이미 풀어 보냈으면 그대로) 돌려준다 */
export async function gunzipIfNeeded(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength))
  if (b.length < 2 || b[0] !== 0x1f || b[1] !== 0x8b) return buf
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

const SRGB_TO_LINEAR = new Float32Array(256)
for (let i = 0; i < 256; i++) {
  const c = i / 255
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

// 법선 번호 0 +x 1 -x 2 +y 3 -y 4 +z 5 -z (자료 좌표) → three 법선
const NORMALS: [number, number, number][] = [
  [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0],
]

/**
 * 건물 메시: [u32 사각형 수] + 사각형마다 Int16 x0,y0,z0,x1,y1,z1 + u8 (법선 | 재질 << 3), r, g, b (16바이트).
 * at: 모델 왼쪽 위 바닥 자리(복셀). 색은 sRGB → 선형으로 바꾼다. 삼각형은 재질 순서로 모아 groups에 구간을 적는다.
 */
export function parseMesh(buf: ArrayBuffer, at: { x: number; y: number; z: number }, voxM: number): MeshArrays {
  const dv = new DataView(buf)
  const n = dv.getUint32(0, true)
  const positions = new Float32Array(n * 12)
  const normals = new Float32Array(n * 12)
  const colors = new Float32Array(n * 12)
  const uvs = new Float32Array(n * 8)
  const quadIdx = new Uint32Array(n * 6)
  const quadMat = new Uint8Array(n)
  const c = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  for (let q = 0; q < n; q++) {
    const o = 4 + q * 16
    const x0 = dv.getInt16(o, true), y0 = dv.getInt16(o + 2, true), z0 = dv.getInt16(o + 4, true)
    const x1 = dv.getInt16(o + 6, true), y1 = dv.getInt16(o + 8, true), z1 = dv.getInt16(o + 10, true)
    const nm = dv.getUint8(o + 12)
    const nid = nm & 7
    quadMat[q] = nm >> 3
    const r = SRGB_TO_LINEAR[dv.getUint8(o + 13)], g = SRGB_TO_LINEAR[dv.getUint8(o + 14)], bl = SRGB_TO_LINEAR[dv.getUint8(o + 15)]
    // 네 모서리(자료 좌표). 평평한 축은 lo = hi
    let k = 0
    const put = (x: number, y: number, z: number) => {
      c[k++] = (at.x + x) * voxM
      c[k++] = (at.z + z) * voxM
      c[k++] = (at.y + y) * voxM
    }
    if (nid < 2) { put(x0, y0, z0); put(x0, y1, z0); put(x0, y1, z1); put(x0, y0, z1) }
    else if (nid < 4) { put(x0, y0, z0); put(x1, y0, z0); put(x1, y0, z1); put(x0, y0, z1) }
    else { put(x0, y0, z0); put(x1, y0, z0); put(x1, y1, z0); put(x0, y1, z0) }
    const nv = NORMALS[nid] ?? NORMALS[4]
    // 감기 방향: (v1 − v0) × (v2 − v0)이 법선 쪽이면 0,1,2,3, 아니면 뒤집는다
    const ax = c[3] - c[0], ay = c[4] - c[1], az = c[5] - c[2]
    const bx = c[6] - c[0], by = c[7] - c[1], bz = c[8] - c[2]
    const dot = (ay * bz - az * by) * nv[0] + (az * bx - ax * bz) * nv[1] + (ax * by - ay * bx) * nv[2]
    const base = q * 4
    positions.set(c, q * 12)
    for (let v = 0; v < 4; v++) {
      // 면을 따라 잰 m: x면 (남북, 위), y면 (동서, 위), z면 (동서, 남북)
      const X = c[v * 3], Y = c[v * 3 + 1], Z = c[v * 3 + 2]
      uvs[q * 8 + v * 2] = nid < 2 ? Z : X
      uvs[q * 8 + v * 2 + 1] = nid < 4 ? Y : Z
      normals.set(nv, q * 12 + v * 3)
      colors[q * 12 + v * 3] = r
      colors[q * 12 + v * 3 + 1] = g
      colors[q * 12 + v * 3 + 2] = bl
    }
    const ix = dot >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    for (let i = 0; i < 6; i++) quadIdx[q * 6 + i] = base + ix[i]
  }
  // 재질 순서로 삼각형 모으기
  const counts = new Array<number>(256).fill(0)
  for (let q = 0; q < n; q++) counts[quadMat[q]]++
  const starts = new Array<number>(256).fill(0)
  const groups: MeshArrays['groups'] = []
  let acc = 0
  for (let mt = 0; mt < 256; mt++) {
    starts[mt] = acc
    if (counts[mt]) groups.push({ start: acc * 6, count: counts[mt] * 6, mat: mt })
    acc += counts[mt]
  }
  const index = new Uint32Array(n * 6)
  for (let q = 0; q < n; q++) index.set(quadIdx.subarray(q * 6, q * 6 + 6), starts[quadMat[q]]++ * 6)
  return { positions, normals, colors, uvs, index, groups }
}

/** 땅 높이: [u32 w, u32 h] + Int16(복셀 × 4) w×h, 격자 간격 step 복셀 */
export function parseTerrain(buf: ArrayBuffer, step: number): Terrain {
  const dv = new DataView(buf)
  const w = dv.getUint32(0, true), h = dv.getUint32(4, true)
  const heights = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) heights[i] = dv.getInt16(8 + i * 2, true) / 4
  return { w, h, step, heights }
}

/** 자료 좌표 (x, y)(복셀)의 땅 높이(복셀), 격자 사이는 두 방향 직선 보간, 바깥은 가장자리 값 */
export function heightAt(t: Terrain, x: number, y: number): number {
  const gx = Math.min(Math.max(x / t.step, 0), t.w - 1)
  const gy = Math.min(Math.max(y / t.step, 0), t.h - 1)
  const i = Math.min(Math.floor(gx), t.w - 2), j = Math.min(Math.floor(gy), t.h - 2)
  const fx = gx - i, fy = gy - j
  const a = t.heights[j * t.w + i], b = t.heights[j * t.w + i + 1]
  const c = t.heights[(j + 1) * t.w + i], d = t.heights[(j + 1) * t.w + i + 1]
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
}

type V3 = [number, number, number]

/** 로드리게스 회전 벡터 → 3×3 회전 행렬(행 우선) */
export function rodrigues(r: number[]): number[] {
  const th = Math.hypot(r[0], r[1], r[2])
  if (th < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1]
  const kx = r[0] / th, ky = r[1] / th, kz = r[2] / th
  const c = Math.cos(th), s = Math.sin(th), v = 1 - c
  return [
    c + kx * kx * v, kx * ky * v - kz * s, kx * kz * v + ky * s,
    ky * kx * v + kz * s, c + ky * ky * v, ky * kz * v - kx * s,
    kz * kx * v - ky * s, kz * ky * v + kx * s, c + kz * kz * v,
  ]
}

/**
 * 드론 카메라(OpenCV 핀홀, 세계 점 = (x, y, −z) 복셀)를 three 카메라로: 자리(m), 오른쪽·위·뒤 축, 세로 시야각(도).
 * OpenCV 세계 (a, b, c) → three (a, −c, b). 카메라 축: R의 행 = 오른쪽·아래·앞.
 */
export function droneToThree(d: DroneCam, voxM: number): { position: V3; right: V3; up: V3; back: V3; fovY: number; aspect: number } {
  const R = rodrigues(d.rvec)
  const t = d.tvec
  // 카메라 중심 C = −Rᵀ t (OpenCV 세계)
  const C = [0, 1, 2].map((j) => -(R[j] * t[0] + R[3 + j] * t[1] + R[6 + j] * t[2]))
  const conv = (a: number, b: number, c: number): V3 => [a, -c, b]
  const row = (i: number) => conv(R[i * 3], R[i * 3 + 1], R[i * 3 + 2])
  const [dx, dy, dz] = row(1)
  const [fx, fy, fz] = row(2)
  const p = conv(C[0], C[1], C[2])
  return {
    position: [p[0] * voxM, p[1] * voxM, p[2] * voxM],
    right: row(0),
    up: [-dx, -dy, -dz],
    back: [-fx, -fy, -fz],
    fovY: (2 * Math.atan(d.h / 2 / d.f) * 180) / Math.PI,
    aspect: d.w / d.h,
  }
}
