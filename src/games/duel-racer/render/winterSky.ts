// 카메라의 위치와 무관한 설산은 코스에 들어올 때 한 번만 그린다.
// 구의 -X축에서 +Z축을 향해 돌고, 지평선 바로 아래에서 위도 43°까지 저장한다.
import {
  BackSide, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  RepeatWrapping, SphereGeometry, SRGBColorSpace,
} from 'three'
import { periodicNoise, SKY_WIDTH as W } from './skyNoise.ts'
import { paintMountains } from './mountainRange.ts'
import { THEMES } from './themes.ts'

const H = 384, HORIZON = 12
const RAD = W / (2 * Math.PI)
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (t: number) => t * t * (3 - 2 * t)

function panorama() {
  const data = new Uint8ClampedArray(W * H * 4)
  const noise = periodicNoise(109, true)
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

  paintMountains(sun, HORIZON, noise, paint, 'alpine')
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
