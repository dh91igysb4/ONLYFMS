import { exterior } from './exterior.ts'
import { lobbyDetails } from './lobby.ts'
import { refine, detailedHeight, wallAt, wallFraction } from './siteGrades.ts'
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
  | { t: 'cyl'; column?: boolean; p: [number, number, number, number, number, number, number, number, number?, number?]; c: number; m: number }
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
export type Terrain = { w: number; h: number; step: number; heights: Float32Array; refined?: boolean }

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
  const refined = step === 2 && w * step === 1344 && h * step === 1120
  const t = { w, h, step, heights, refined }
  if (refined) refine(t)
  return t
}

/** 자료 좌표 (x, y)(복셀)의 땅 높이(복셀), 격자 사이는 두 방향 직선 보간, 바깥은 가장자리 값 */
export function heightAt(t: Terrain, x: number, y: number): number {
  if (t.refined) {
    const h = detailedHeight(x, y)
    if (h !== undefined) return h
  }
  const gx = Math.min(Math.max(x / t.step, 0), t.w - 1)
  const gy = Math.min(Math.max(y / t.step, 0), t.h - 1)
  const i = Math.min(Math.floor(gx), t.w - 2), j = Math.min(Math.floor(gy), t.h - 2)
  let fx = gx - i, fy = gy - j
  const wall = t.refined && wallAt(x, y)
  if (wall) {
    if (wall.east) fy = wallFraction(x-wall.x,y-wall.z,wall.length)
    else fx = wallFraction(y-wall.z,x-wall.x,wall.length)
  }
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

// 지형을 바꾼 뒤 나무의 밑동도 같은 높이에서 시작해야 보행 차단과 줄기가 일치한다.
export function placeTrees(scene:Scene,t:Terrain) {
  if (!t.refined) return
  // 드론 23·33초와 지상 사진 007, 021, 028, 032. 계단 양옆은 낮은 관목, 교문 길은 가로수.
  for (const tree of scene.trees) if(tree[0]===744 && tree[1]===536) tree[3]='cherry'
  for (const [x,z] of [[752,390],[769,402],[740,416],[742,478],[726,501],[786,507],[694,401],[691,452],
    [725,529],[766,533],[810,503],[846,503],[930,506],[956,505],[763,699],[737,714],[713,717],[686,721],
    [616,725],[578,722],[556,730],[824,736],[909,738],[944,717],[900,942],[901,975],[903,1008],[902,1041],[900,1070]]) {
    scene.trees.push([x,z,0,'tree'])
  }
  for(const [x,z] of [[696,330],[696,335],[696,365],[696,370],[696,388],[696,411],[730,406],[732,416],
    [732,426],[732,436],[726,534],[733,534],[740,533],[748,533],[756,533],[764,533],[772,533],[780,533]]) {
    scene.trees.push([x,z,0,'shrub'])
  }
  for(let z=234;z<=482;z+=13) scene.trees.push([998,z,0,'shrub'])
  // 중정 중앙의 큰 나무는 아치보다 위에서 가지가 퍼진다.
  scene.trees.push([879,678,0,'court'])
  for (const tree of scene.trees) tree[2] = heightAt(t,tree[0],tree[1])
}

// 사진 021의 식당 2층 바닥은 학습관 마당과 같은 높이(-5)다.
// 남문 바닥(-18)은 그대로 두고 1층 높이만 21칸에서 13칸으로 줄인다.
function diningZ(z: number) {
  return z <= 0 ? z : z < 21 ? z * 13 / 21 : z - 8
}

/** 렌더링과 보행 판정에서 같은 보정본을 읽도록 사각형의 두 높이만 바꾼다. */
export function lowerDiningShell(buf: ArrayBuffer): ArrayBuffer {
  const out = buf.slice(0)
  const dv = new DataView(out)
  const n = dv.getUint32(0, true)
  for (let q = 0; q < n; q++) {
    const start = 4 + q * 16
    for (const offset of [start + 4, start + 10]) {
      dv.setInt16(offset, Math.round(diningZ(dv.getInt16(offset, true))), true)
    }
  }
  return out
}

function diningDetails(items: DetItem[]): DetItem[] {
  // 남쪽 평지붕 난간은 새 기둥 간격으로 만든 상세 모델에 포함된다.
  return items.filter(it => !(it.t === 'bar' && it.m === 4 &&
    Math.min(it.p[1], it.p[4]) >= 126 && Math.min(it.p[2], it.p[5]) >= 40))
    .map((it): DetItem => {
      if (it.t === 'box') {
        const p: typeof it.p = [...it.p]
        const bottom = p[2] - p[5] / 2, top = p[2] + p[5] / 2
        if (top <= .5) return it // 계단 옆벽과 기초
        p[2] = (diningZ(bottom) + diningZ(top)) / 2
        p[5] = diningZ(top) - diningZ(bottom)
        return { ...it, p }
      }
      if (it.t === 'bar') {
        const [x,y,z,X,Y,Z,r] = it.p
        if (Math.min(y,Y) >= 162) return it // 남문 계단 손잡이
        return { ...it, p: [x,y,diningZ(z),X,Y,diningZ(Z),r] }
      }
      if (it.t === 'cyl') {
        const p: typeof it.p = [...it.p]
        p[2] = diningZ(p[2])
        p[3] = diningZ(p[3])
        return { ...it, p }
      }
      if (it.t === 'roof') {
        const p: typeof it.p = [...it.p]
        p[4] = diningZ(p[4])
        p[5] = diningZ(p[5])
        return { ...it, p }
      }
      return it
    })
}

// 기존 학습관 모델의 계단 옆 상자 한 개는 새 옹벽으로 대체한다.
// 기존 자료 그대로 로딩할 때도 골목을 가로막지 않도록 렌더링과 충돌 양쪽에서 제외.
export function siteDetails(art:string, items:DetItem[], t:Terrain, hasFacade = false, hasSite = false) {
  if (!t.refined) return items
  if (art==='main') return items.concat(rearCourt(hasFacade, hasSite), lobbyDetails(hasFacade))
  items=items.concat(exterior(art))
  if (art==='dining' && hasSite) return diningDetails(items)
  // 실제 통행 공간에 서 있는 기둥만 판정한다. 화분, 장식용 원통은 제외.
  if (art==='study'||art==='research') items=items.map(it=>{
    if(it.t!=='cyl')return it
    const [x,y,lo,hi]=it.p
    const column=art==='study' ? x===94.5 && Math.abs(y-98)===11 : (lo===38 && hi===64)||(lo===42 && hi===60)
    return column ? {...it,column:true} : it
  })
  if (art!=='study') return items
  const entry: DetItem[]=[]
  for(const it of items) {
    // 사진 021. 새 옹벽은 차도 쪽으로 꺾인다. 구름다리 아래 동쪽 구간(x 640~692)은 남긴다.
    if (hasSite && it.t==='box') {
      const [x,y,z,w,d,h,rz,tilt] = it.p
      // 식당 창 앞을 막던 추정 차양 두 장은 학습관 처마와 연결되는 지붕으로 교체.
      if (x===-5.5 && (y===244.5 || y===252.5)) continue
      if ((x===-11.2 && y===283.7) || (x===-6.9 && y===268.5)) continue
      if (x===38.8 && y===283.7 && w===92) {
        entry.push({...it,p:[58.8,y,z,52,d,h,rz,tilt]})
        continue
      }
    }
    if(it.t==='box' && it.p[0]===113.1 && it.p[1]===281 && it.p[4]===42) continue
    if(it.t==='box' && it.p[1]===98 && it.p[4]===28 && it.p[3]===1.4) continue
    entry.push(it)
  }
  // 학습관 현관 사진 17-45-11. 기존의 같은 높이 두 판을 3단으로 분할.
  for(let i=0;i<3;i++) {
    const h=(3-i)*2/3, x=97.7+1.4*i
    entry.push({t:'box',p:[x,98,15+h/2-.01,1.4,28,h,0,0],c:0x99958c,m:0})
    entry.push({t:'box',p:[x+.53,98,15+h,.21,28,.035,0,0],c:0xd4d0c4,m:0})
  }
  entry.push({t:'box',p:[102.3,98,15.02,2,28,.06,0,0],c:0x373934,m:0})
  for(let i=0;i<70;i++) entry.push({t:'bar',p:[101.3,84+i*.4,15.08,103.3,84+i*.4,15.08,.055],c:0x828788,m:0})
  for(const y of [86,110]) {
    entry.push({t:'box',p:[91,y,18.85,9,2.4,.32,0,0],c:0x644630,m:0})
    for(const x of [87.5,94.5]) entry.push({t:'box',p:[x,y,17.85,.65,2.4,1.7,0,0],c:0xafa99e,m:0})
  }
  return entry
}

// 본관 뒤편 사진 007·019·17-44-56. 본관 모델의 로컬 좌표계에서 옹벽 부속과 화단을 추가한다.
function rearCourt(hasFacade: boolean, hasSite: boolean): DetItem[] {
  const detail: DetItem[]=[]
  const bar=(p:Extract<DetItem,{t:'bar'}>['p'],c:number)=>detail.push({t:'bar',p,c,m:0})
  if (!hasFacade) {
    // 원통 벽체와 같은 중심. 화단의 바깥 지름은 골목의 흰 선 안에 둔다.
    for (const [bottom,top,r,c] of [[-2.4,.24,19.6,0x655046],[.24,.6,19.85,0xd4d1bf],[.6,.77,18.95,0x576944]]) {
      detail.push({t:'cyl',p:[175,32.5,bottom,top,r,r,60,1],c,m:0})
    }
    // 원통의 좁고 깊은 세로창과 인방
    for(let row=0;row<4;row++) for(const angle of [-108,-90,-72,-54,-36,-18,0]) {
      const a=angle*Math.PI/180, x=Math.sin(a), y=-Math.cos(a)
      const base=[21,37,54,71][row]
      for(const [r,w,h,c] of [[16.03,2.65,8.5,0x302a26],[16.16,1.9,7.65,0x475b64]]) {
        detail.push({t:'box',p:[175+x*r,32.5+y*r,base,w,.23,h,angle,0],c,m:4})
      }
      for(const z of [base-4.25,base+2,base+4.25]) bar([175+16.27*x-1.4*y,32.5+16.27*y+1.4*x,z,175+16.27*x+1.4*y,32.5+16.27*y-1.4*x,z,.11],0x938775)
    }
  }
  // 사진 020. 기존 개구부보다 작은 반경을 덧씌우지 않고 벽돌 인방의 면만 따라간다.
  if (!hasSite) for(const x of [262,297.5,333]){
    for(const y of [153.91,157.09]){
      const point=(j:number,r:number)=>{
        const a=j*Math.PI/40
        return [x+r*Math.cos(a),y,-3+r*Math.sin(a)] as const
      }
      for(let j=0;j<40;j++) {
        bar([...point(j,10.3),...point(j+1,10.3),.48],j%3?0x74574a:0x816053)
        bar([...point(j,10.83),...point(j+1,10.83),.09],0xb6a796)
      }
      for(const side of [-1,1])bar([x+side*10.3,y,-12,x+side*10.3,y,-3,.48],0x73564a)
    }
  }
  for(const side of [-1,1]){
    const x=298+side*1.4
    bar([298,142.8,5,x,142.8+side*2,12,.68],0x514338)
    bar([x,142.8+side*2,12,x+side*5,142.8+side*4,18,.44],0x594839)
  }
  for(const [bottom,top,r,c] of [[-.6,1.45,6.5,0x69574d],[1.45,1.7,6.7,0xbcb7aa],[1.7,1.78,6.1,0x524735]]) {
    detail.push({t:'cyl',p:[298,142.8,bottom-12,top-12,r,r,36,1],c,m:0})
  }
  const top=(u:number)=>Math.max(7,15-Math.max(0,u-143)*.25)
  for(let u=139;u<219;u+=4) {
    bar([u,1.99,top(u),u+4,1.99,top(u+4),.22],0xc7beab)
    if(u%8===3) bar([u,1.94,-2.23,u,1.94,top(u),.06],0x766f63)
  }
  const ochre=0xbf9030
  bar([141,2.25,-2.25,141,2.25,4,.24],ochre)
  bar([141,2.25,4,218,2.25,4,.24],ochre)
  bar([141,2.24,-2.25,141,2.24,.4,.32],0x973825)
  for(let u=144;u<218;u+=8) bar([u,2.25,4,u+.24,2.25,4,.3],0x665f53)
  bar([140,2.05,2,218,2.05,2,.09],0x756f66)
  return detail
}
