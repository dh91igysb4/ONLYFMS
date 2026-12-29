// 카메라의 위치와 무관한 설산은 코스에 들어올 때 한 번만 그린다.
// 구의 -X축에서 +Z축을 향해 돌고, 지평선 바로 아래에서 위도 43°까지 저장한다.
import {
  BackSide, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  RepeatWrapping, SphereGeometry, SRGBColorSpace,
} from 'three'
import { THEMES } from './themes.ts'

const W = 3072, H = 384, HORIZON = 12
const RAD = W / (2 * Math.PI)
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (t: number) => t * t * (3 - 2 * t)

// 주기적인 값 노이즈. 모든 파장의 가로 주기는 둘레의 약수다.
function field() {
  const values = new Float32Array(256 * 256)
  let seed = 109
  for (let i = 0; i < values.length; i++) {
    seed = seed * 16807 % 2147483647
    values[i] = seed / 1073741824 - 1
  }
  return (x: number, y: number, period = 256) => {
    const i = Math.floor(x), j = Math.floor(y)
    const u = smooth(x - i), v = smooth(y - j)
    const a = (j & 255) << 8, b = ((j + 1) & 255) << 8
    const mask = Math.min(256, period) - 1
    const l = i & mask, r = (i + 1) & mask
    return (values[a + l] * (1 - u) + values[a + r] * u) * (1 - v)
      + (values[b + l] * (1 - u) + values[b + r] * u) * v
  }
}

function panorama() {
  const data = new Uint8ClampedArray(W * H * 4)
  const noise = field()
  const [sx, sy, sz] = THEMES.alpine.sun.dir
  const sun = Math.atan2(sz, -sx)
  const elevation = Math.atan2(sy, Math.hypot(sx, sz)) * RAD
  const paint = (x: number, y: number, r: number, g: number, b: number) => {
    const i = (x + y * W) * 4
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255
  }

  // 삼각함수로 감은 구름층. 해 쪽은 밝고 따뜻하게, 반대쪽은 맑은 푸른빛이 돈다.
  for (let x = 0; x < W; x++) {
    const angle = x / RAD - sun
    const dx = Math.cos(angle), dz = Math.sin(angle)
    const light = (dx + 1) * 0.5
    const dist = 2 * RAD * RAD * (1 - dx)
    for (let y = 0; y < H; y++) {
      const t = y - HORIZON
      const blue = smooth(clamp((t - 36) / 385))
      const radius = 1450 / (t + 80)
      const u = dx * radius, v = dz * radius
      const cover = noise(u, v) + 0.45 * noise(u * 2.6, v * 2.6)
        + 0.22 * noise(u * 6, v * 6) + 0.12 * noise(u * 15, v * 15) + 0.065 * noise(u * 32, v * 32)
      const cloud = smooth(clamp(cover * 1.1 + 0.05)) * clamp((364 - t) / 75)
      const d2 = dist + (elevation - t) ** 2
      const aureole = 1 / (1 + d2 * 0.000058)
      const glare = 1 / (1 + d2 * 0.0052) + Math.max(0, 1 - d2 / 78)
      paint(x, y,
        218 - 141 * blue + cloud * (15 + 120 * blue) + 51 * aureole + 157 * glare + 12 * light,
        228 - 85 * blue + cloud * (2 + 61 * blue) + 22 * aureole + 105 * glare + 8 * light,
        240 - 31 * blue + cloud * (8 * blue - 8) - 9 * aureole + 47 * glare)
    }
  }

  // 가로로 반복되는 능선에서 시선 쪽으로 뻗어 나온 암릉과 눈골을 만든다.
  // 높이장을 가까운 단면부터 투영해 앞쪽에 가려진 사면에는 색을 칠하지 않는다.
  const tops = new Int16Array(W)
  const row = new Float32Array(W), prev = new Float32Array(W)
  const lightX = new Float32Array(W), lightZ = new Float32Array(W)
  const crest = new Float32Array(W)
  const hollow = new Float32Array(W)
  for (let x = 0; x < W; x++) {
    const a = sun - x / RAD
    lightX[x] = Math.sin(a)
    lightZ[x] = Math.cos(a)
    const valley = Math.max(0, 1 - (1 - lightZ[x]) * 16)
    crest[x] = 141 + 42 * noise(x / 192, 72, 16) + 33 * noise(x / 96, 50, 32)
      - 24 * Math.abs(noise(x / 48, 48, 64)) - 71 * valley
    hollow[x] = 25 * noise(x / 192, 55, 16) + 9 * noise(x / 48, 13, 64)
  }
  for (let z = 0; z <= 248; z += 2) {
    for (let x = 0; x < W; x++) {
      const depth = z - 183 + hollow[x]
      const u = x + z * 0.19 + noise(x / 48, z / 63, 64) * 10 + noise(x / 12, z / 17) * 1.8
      const t = depth / 123
      const ridge = 24 * Math.abs(noise(u / 48, z / 66, 64))
        + 9 * Math.abs(noise(u / 12, z / 27)) + 3 * noise(u / 6, z / 15) + 1.65 * noise(u / 3, z / 6)
      row[x] = HORIZON + crest[x] * (1 - Math.abs(t) * (0.88 - Math.min(0.31, 0.18 * Math.abs(t))))
        + (ridge - 14) * clamp(z / 102) - 27 * Math.max(0, -t) + Math.min(0, z - 28)
    }
    for (let x = 0; x < W; x++) {
      const height = Math.round(row[x])
      if (height <= tops[x]) continue
      const dx = (row[(x + 1) % W] - row[(x + W - 1) % W]) * 0.5
      const dz = (row[x] - prev[x]) * 0.5
      const up = 1 / Math.sqrt(1 + dx * dx + dz * dz)
      const facing = clamp((0.39 - lightX[x] * dx - lightZ[x] * dz) * up)
      const snow = smooth(clamp((up - 0.42) * 4.1 + noise(x / 3, z / 3) * 0.19))
      const glow = 1 / (1 + (1 - lightZ[x]) * 7)
      const clear = (0.8 - 0.2 * z / 248) * smooth(clamp((height - HORIZON) / 100))
      const stone = 62 + 97 * snow + (55 + 57 * snow) * facing
      const r = stone + 37 * facing + glow * 73
      const g = stone + 10 + glow * 36
      const b = stone + 27 - 42 * facing + glow * 8
      while (tops[x] < height) {
        paint(x, tops[x]++, 192 + (r - 192) * clear, 199 + (g - 199) * clear, 214 + (b - 214) * clear)
      }
    }
    prev.set(row)
  }
  return new Uint8Array(data.buffer)
}

export function createWinterSky(far: number) {
  const root = new Group()
  const map = new DataTexture(panorama(), W, H)
  map.colorSpace = SRGBColorSpace
  map.wrapS = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.repeat.y = W / (2 * H)
  map.offset.y = HORIZON / H - map.repeat.y / 2
  map.needsUpdate = true
  const geometry = new SphereGeometry(far * 0.92, 80, 48)
  const material = new MeshBasicMaterial({ map, side: BackSide, fog: false, depthWrite: false, toneMapped: false })
  const sky = new Mesh(geometry, material)
  sky.renderOrder = -2
  root.add(sky)
  return { root, map, dispose() { map.dispose(); geometry.dispose(); material.dispose() } }
}
