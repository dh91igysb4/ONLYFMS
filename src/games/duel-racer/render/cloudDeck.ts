import type { CourseTheme } from '../course/types.ts'
import { periodicNoise } from './skyNoise.ts'

// 하늘 구에 굽혀 씌울 구름층을 시작할 때 한 번 굽는다. 경도 양끝에서 모든 주파수가 이어져야 한다.
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => x * x * (3 - 2 * x)
const width = 1536, rows = 192

export function cloudPixels(theme: CourseTheme, sun: number) {
  const dusk = theme === 'coast', night = theme.startsWith('neon')
  const skyway = theme === 'neon-sky'
  const seed = dusk ? 142 : night ? 270 : 29
  const noise = periodicNoise(seed)
  const data = new Uint8ClampedArray(width * rows * 4)
  const previous = new Float32Array(width)
  for (let y = 1; y < rows; y++) {
    const h = y / rows
    const v = 1.7 * Math.log(y + 8) + 8.2 + h
    const fade = smooth(clamp(y / 25)) * smooth(clamp((rows - y) / 46))
    for (let x = 0; x < width; x++) {
      const t = x / width
      const u = 16 * t + noise(t * 8, v * 0.8, 8) * 0.93
      const w = v + noise(t * 32, 15.2, 32) * 0.18
      const n = 0.52 * noise(u, w, 16) + 0.24 * noise(u * 2, w * 2, 32)
        + 0.14 * noise(u * 4, w * 5, 64) + 0.07 * noise(u * 8, w * 11, 128)
        + 0.03 * noise(u * 16, w * 26, 256)
      const a = (t - sun) * 2 * Math.PI
      const sunward = 1 / (1 + 6 * (1 - Math.cos(a)))
      const rim = clamp(0.46 + (n - previous[x]) * (dusk ? 9 : -8) + 2.2 * (0.57 - n))
      previous[x] = n
      const thick = smooth(clamp((n - (dusk ? 0.43 : night ? 0.48 : 0.51)) * 6))
      const p = ((rows - y) * width + x) * 4
      if (dusk) {
        const gold = rim * 0.67 + sunward * 0.47
        data[p] = 107 + 189 * gold
        data[p + 1] = 60 + 109 * gold + 25 * sunward
        data[p + 2] = 114 + 37 * gold
      } else if (night) {
        data[p] = 24 + (skyway ? 113 : 40) * rim
        data[p + 1] = 17 + (skyway ? 42 : 65) * rim
        data[p + 2] = 56 + 102 * rim
      } else {
        data[p] = 145 + rim * 122 + 47 * sunward
        data[p + 1] = 163 + rim * 98 + 25 * sunward
        data[p + 2] = 187 + rim * 62
      }
      data[p + 3] = fade * thick * (night ? 115 : dusk ? 198 : 207)
    }
  }
  return { data, width, rows }
}

export function paintClouds(ctx: CanvasRenderingContext2D, id: CourseTheme, sun: number, w: number, horizon: number) {
  const sheet = document.createElement('canvas')
  const pixels = cloudPixels(id, sun / w)
  sheet.width = width
  sheet.height = rows
  sheet.getContext('2d')!.putImageData(new ImageData(pixels.data, width, rows), 0, 0)
  ctx.drawImage(sheet, 0, horizon - rows * w / width, w, rows * w / width)
}
