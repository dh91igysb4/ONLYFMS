// 하늘 구의 경도와 같은 주기로 산맥을 만들고, 눈이 쌓인 경사면과 숲을 구분한다.
import { periodicNoise, SKY_WIDTH as W } from './skyNoise.ts'
const RAD = W / (2 * Math.PI)
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (t: number) => t * t * (3 - 2 * t)

type Paint = (x: number, y: number, r: number, g: number, b: number) => void

export function paintMountains(
  sun: number, horizon: number, noise: ReturnType<typeof periodicNoise>, paint: Paint, season: 'alpine' | 'plain',
) {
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
      row[x] = horizon + crest[x] * (1 - Math.abs(t) * (0.88 - Math.min(0.31, 0.18 * Math.abs(t))))
        + (ridge - 14) * clamp(z / 102) - 27 * Math.max(0, -t) + Math.min(0, z - 28)
    }
    for (let x = 0; x < W; x++) {
      const height = Math.round(row[x])
      if (height <= tops[x]) continue
      const dx = (row[(x + 1) % W] - row[(x + W - 1) % W]) * 0.5
      const dz = (row[x] - prev[x]) * 0.5
      const up = 1 / Math.sqrt(1 + dx * dx + dz * dz)
      const facing = clamp((0.39 - lightX[x] * dx - lightZ[x] * dz) * up)
      let snow = smooth(clamp((up - 0.42) * 4.1 + noise(x / 3, z / 3) * 0.19))
      const glow = 1 / (1 + (1 - lightZ[x]) * 7)
      const clear = (0.8 - 0.2 * z / 248) * smooth(clamp((height - horizon) / 100))
      if (season === 'plain') {
        snow *= smooth(clamp((height - horizon - 92 + 20 * noise(x / 48, z / 32, 64)) / 34))
        const forest = clamp((112 - height + horizon) / 59) * (1 - snow)
        const shade = 57 + 83 * facing + snow * (94 + 32 * facing) + 12 * noise(x / 3, z / 4)
        const r = shade - 31 * forest + 39 * glow
        const g = shade + 9 + 12 * forest + 23 * glow
        const b = shade + 31 - 13 * forest - 28 * facing
        while (tops[x] < height) {
          paint(x, tops[x]++, 160 + (r - 160) * clear, 191 + (g - 191) * clear, 207 + (b - 207) * clear)
        }
        continue
      }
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
}
