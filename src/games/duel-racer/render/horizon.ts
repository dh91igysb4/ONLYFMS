// 지평선 둘레를 코스 시작 때 한 번만 그린다. 달·해는 env.ts에서 같은 방위에 띄운다.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import type { CourseTheme } from '../course/types.ts'
import type { Theme } from './themes.ts'
import { periodicNoise, SKY_WIDTH as W } from './skyNoise.ts'
import { paintMountains } from './mountainRange.ts'
import { paintClouds } from './cloudDeck.ts'

// 주행 중 보이는 위 45°~아래 15°만 저장한다. 나머지는 텍스처 위·아래의 단색으로 채워진다.
const H = 512, Y = 384
const RAD = W / (2 * Math.PI)
type Brush = CanvasRenderingContext2D
type Random = () => number

// 지평선과 7°, 16°, 30° 위의 색. 그 위는 테마의 천정색으로 이어진다.
const AIR: Record<CourseTheme, string[]> = {
  'neon-sky': ['#ff838c', '#d056a5', '#53399a', '#17174c'],
  'neon-street': ['#d96ab5', '#5864b5', '#1e4183', '#111745'],
  coast: ['#ffdf9b', '#ff9b69', '#d76078', '#564580'],
  canyon: ['#ffe2b8', '#f9c799', '#89c3dd', '#2477af'],
  alpine: ['#fff6df', '#cbe5f1', '#70bde9', '#2777c9'],
  plain: ['#ffeccc', '#c4e5f1', '#8fc6ea', '#508cce'],
}

// 경도 0을 걸친 물체는 반대쪽 가장자리에도 그린다.
function wrap(x: number, radius: number, draw: (x: number) => void) {
  draw(x)
  if (x < radius) draw(x + W)
  if (x > W - radius) draw(x - W)
}

function light(g: Brush, x: number, y: number, w: number, h: number, color: string) {
  wrap(x, w, cx => {
    g.save()
    g.translate(cx, y)
    g.scale(w, h)
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    glow.addColorStop(0, color)
    glow.addColorStop(1, color.slice(0, 7) + '00')
    g.fillStyle = glow
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  })
}

function sky(g: Brush, id: CourseTheme, theme: Theme, sun: number, rnd: Random) {
  const air = g.createLinearGradient(0, Y, 0, 0)
  AIR[id].forEach((color, i) => air.addColorStop([0, 0.16, 0.36, 0.67][i], color))
  air.addColorStop(1, theme.sky[0])
  g.fillStyle = air
  g.fillRect(0, 0, W, H)
  const night = theme.stars
  light(g, sun, Y - (night ? 98 : id === 'coast' ? 44 : 147), 350, 194, night ? '#85caff60' : '#fff9bdad')
  if (night) {
    for (let i = 0; i < 12; i++) {
      light(g, i * W / 12, Y - 44, 200, 144 + rnd() * 130, i % 2 ? '#41caff48' : '#ff538b51')
    }
  }

  paintClouds(g, id, sun, W, Y)
}

// 해·달 방향에 하늘이 조금 트이도록 한다.
function opening(x: number, sun: number) {
  const d = Math.abs(x - sun)
  return Math.min(1, Math.min(d, W - d) / 105)
}

function towers(g: Brush, street: boolean, sun: number, rnd: Random) {
  const colors = street ? ['#5462a4', '#314d8a', '#192c60'] : ['#9f539c', '#684089', '#372764']
  const signs = street ? ['#67f2ff', '#a9bcff', '#ff78b1'] : ['#58e5ff', '#ff7ea6', '#ffe2b6']
  for (let layer = 0; layer < 3; layer++) {
    const step = [8, 12, 24][layer]
    for (let x = 0; x < W; x += step) {
      const w = Math.floor(step * (0.55 + rnd() * 0.45))
      const wave = Math.cos(x * 9 / RAD + layer)
      const tall = layer === 1 && rnd() < 0.09
      const h = tall ? 120 + rnd() * 18 : 20 + (2 - layer) * 14 + (43 + wave * 25) * rnd()
      const y = Y - Math.round(h * (0.52 + 0.48 * opening(x, sun)))
      const sign = signs[Math.floor(rnd() * signs.length)]
      g.fillStyle = colors[layer]
      g.fillRect(x, y, w, H - y)
      g.fillRect(x + 2, y - 4, w - 4, 5)
      g.fillStyle = '#11063640'
      g.fillRect(x, y, Math.ceil(w / 3), H - y)
      if (layer === 0) continue
      if (tall) {
        const mid = x + Math.floor(w / 2)
        g.fillStyle = colors[layer]
        g.fillRect(mid, y - 21, 1, 20)
        g.fillStyle = '#ff9baa'
        g.fillRect(mid, y - 21, 1, 2)
        light(g, mid, y - 20, 6, 6, '#ff598390')
      }
      if (tall || rnd() < 0.24) {
        g.fillStyle = sign
        g.fillRect(x, y, w, 1)
        g.fillRect(x, y, 1, tall ? 52 : 7)
        light(g, x + w / 2, y, w, 6, sign + '70')
      }
      g.fillStyle = sign + (layer === 2 ? 'a0' : '66')
      for (let j = y + 5; j < Y; j += 4) {
        for (let k = x + 2; k < x + w - 1; k += 3) {
          if (rnd() < 0.25) g.fillRect(k, j, 1.5, 1)
        }
      }
    }
  }
}

// 여러 크기의 굴곡을 합친 능선. 맨 끝 높이는 처음과 같게 맞춘다.
function ridge(g: Brush, color: string, base: number, rise: number, rnd: Random, sun: number) {
  const heights = new Float32Array(W + 1)
  for (let step = 192; step >= 3; step /= 2) {
    const first = rnd() - 0.5
    let a = first
    for (let x = 0; x < W; x += step) {
      const b = x + step === W ? first : rnd() - 0.5
      for (let j = 0; j < step; j++) heights[x + j] += (a + (b - a) * j / step) * rise
      a = b
    }
    rise *= 0.55
  }
  heights[W] = heights[0]
  g.beginPath()
  g.moveTo(0, H)
  let peak = 0
  for (let x = 0; x <= W; x += 2) {
    const h = (base + heights[x]) * opening(x, sun)
    peak = Math.max(peak, h)
    g.lineTo(x, Y - h)
  }
  g.lineTo(W, H)
  g.fillStyle = color
  g.fill()

  // 능선 윤곽 안에서만 골짜기에 옅은 명암을 입힌다.
  const depth = Math.ceil(peak)
  const field = periodicNoise(431 + base)
  const layer = document.createElement('canvas')
  layer.width = W
  layer.height = depth
  const brush = layer.getContext('2d')!
  const pixels = brush.createImageData(W, depth)
  const data = pixels.data
  const rgb = parseInt(color.slice(1), 16)
  const r = rgb >> 16, green = (rgb >> 8) & 255, b = rgb & 255
  for (let y = 0; y < depth; y++) {
    const h = depth - y
    let last = 0
    for (let x = -1; x < W; x++) {
      const fold = field(x / 48, h / 54, 64)
      const u = x + h * (0.2 + 0.47 * Math.sin(12 * x / RAD)) + fold * 27 + field(x / 12, h / 16, 256) * 4
      const rock = field(u / 12, h / 30, 256)
      const detail = field(u / 3, h / 6, 256)
      const bank = heights[(Math.floor(u) + W) % W] * 0.4
        + 42 * Math.abs(field(u / 48, h / 83, 64) - 0.5) + 14 * rock + 3 * detail
      const slope = Math.max(-1, Math.min(1, (bank - last) * 0.61))
      last = bank
      if (x < 0) continue
      const tone = (slope + rock * 0.4 + detail * 0.33 - 0.34 + 0.59 * (fold - 0.5)) * 12
      const i = (y * W + x) * 4
      data[i] = r + tone
      data[i + 1] = green + tone * 0.83
      data[i + 2] = b + tone * 0.55
      data[i + 3] = 255
    }
  }
  brush.putImageData(pixels, 0, 0)
  g.save()
  g.clip()
  g.drawImage(layer, 0, Y - depth)
  g.restore()
}

export function createHorizon(theme: Theme, id: CourseTheme): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d', { alpha: false })
  if (!g) throw new Error('canvas')
  let seed = 193
  const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647)
  // SphereGeometry의 u=0은 -X, u=0.25는 +Z다.
  const [x, , z] = theme.sun.dir
  const sun = (W + RAD * Math.atan2(z, -x)) % W
  sky(g, id, theme, sun, rnd)
  if (theme.stars) {
    towers(g, id === 'neon-street', sun, rnd)
  } else if (id === 'coast') {
    ridge(g, '#e68c84', 54, 86, rnd, sun)
    ridge(g, '#b36981', 30, 82, rnd, sun)
    ridge(g, '#654e75', 8, 61, rnd, sun)
  } else if (id === 'plain') {
    // 연습장에서는 시야가 넓어 산비탈까지 보인다. 지평선 기준으로 위로 그린다.
    const layer = document.createElement('canvas')
    layer.width = W
    layer.height = 256
    const brush = layer.getContext('2d')!
    const pixels = brush.createImageData(W, layer.height)
    const d = pixels.data
    paintMountains(sun / RAD, 0, periodicNoise(397, true), (x, y, r, g, b) => {
      const i = ((layer.height - 1 - y) * W + x) * 4
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255
    }, 'plain')
    brush.putImageData(pixels, 0, 0)
    g.drawImage(layer, 0, Y - 196, W, 196)
  } else {
    ridge(g, '#e2a27e', 52, 64, rnd, sun)
    ridge(g, '#b96558', 29, 66, rnd, sun)
  }
  // 원경 아래쪽을 실제 도로·지면의 안개색에 맞춘다.
  const mist = g.createLinearGradient(0, Y - 90, 0, Y + 8)
  mist.addColorStop(0, theme.bg + '00')
  mist.addColorStop(0.67, theme.bg + '44')
  mist.addColorStop(1, theme.bg)
  g.fillStyle = mist
  g.fillRect(0, Y - 90, W, H)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = RepeatWrapping
  texture.repeat.y = W / (2 * H)
  texture.offset.y = 1 - Y / H - texture.repeat.y / 2
  return texture
}
