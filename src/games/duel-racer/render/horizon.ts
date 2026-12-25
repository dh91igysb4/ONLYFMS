// 지평선 둘레를 코스 시작 때 한 번만 그린다. 달·해는 env.ts에서 같은 방위에 띄운다.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import type { CourseTheme } from '../course/types.ts'
import type { Theme } from './themes.ts'

// 주행 중 보이는 위 45°~아래 15°만 저장한다. 나머지는 텍스처 위·아래의 단색으로 채워진다.
const W = 3072, H = 512, Y = 384
const RAD = W / (2 * Math.PI)
type Brush = CanvasRenderingContext2D
type Random = () => number

// 지평선과 7°, 16°, 30° 위의 색. 그 위는 테마의 천정색으로 이어진다.
const AIR: Record<CourseTheme, string[]> = {
  'neon-sky': ['#ff838c', '#d056a5', '#53399a', '#17174c'],
  'neon-street': ['#d96ab5', '#5864b5', '#1e4183', '#111745'],
  coast: ['#ffda8a', '#ff956b', '#cb658e', '#5059a3'],
  canyon: ['#ffdfaa', '#ffca99', '#9ecad4', '#328ac3'],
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

  // 햇빛을 받은 얇은 구름띠. 위로 갈수록 길고 성긴 붓질로 겹친다.
  for (let i = 0; i < 44; i++) {
    const center = rnd() * W, level = 36 + rnd() * 228
    const width = (60 + rnd() * 115) * (0.4 + level / 230)
    g.fillStyle = night ? '#cb95ff12' : id === 'coast' ? '#ffcca23d' : '#fff8ee38'
    for (let j = 0; j < 9; j++) {
      const x = center + (rnd() - 0.5) * width
      const y = Y - level + (rnd() - 0.5) * 12 + (center - x) * 0.06
      const r = width * (0.1 + 0.52 * rnd())
      const h = 0.5 + rnd() * 3
      wrap(x, r, cx => {
        g.beginPath()
        g.moveTo(cx - r, y + 3)
        g.quadraticCurveTo(cx, y - h * 2, cx + r, y - 3)
        g.quadraticCurveTo(cx, y + h, cx - r, y + 3)
        g.fill()
      })
    }
  }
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
function ridge(g: Brush, color: string, base: number, rise: number, rnd: Random, sun?: number) {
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
  for (let x = 0; x <= W; x += 2) {
    const h = (base + heights[x]) * (sun == null ? 1 : opening(x, sun))
    g.lineTo(x, Y - h)
  }
  g.lineTo(W, H)
  g.fillStyle = color
  g.fill()
}

function cliffs(g: Brush, alpine: boolean, sun: number, rnd: Random) {
  for (let i = 0; i < 21; i++) {
    const x = (i + rnd()) * W / 21
    const w = 72 + rnd() * 92
    const h = (89 + rnd() * 99) * (0.56 + 0.44 * opening(x, sun))
    const peak = rnd() * 0.4 - 0.2
    const flat = 0.08 + rnd() * 0.36
    const path = new Path2D()
    path.moveTo(-w, 0)
    // 산은 뾰족한 봉우리, 협곡은 평평한 정상 아래 가파른 절벽과 완만한 사면.
    for (let j = -w; j < w; j += 2) {
      const t = j / w
      const d = Math.abs(t - peak) / (t < peak ? 1 + peak : 1 - peak)
      const profile = alpine ? 1 - d : Math.max((1 - d) * 0.56, 1 - Math.max(0, d - flat) * 8)
      const rough = alpine ? 5 * Math.sin(j * 0.17) + rnd() * 6 : rnd() * 3
      path.lineTo(j, -h * profile + rough)
    }
    path.lineTo(w, 0)
    const snow = new Path2D()
    if (alpine) {
      snow.moveTo(-w, -h - 10)
      snow.lineTo(w, -h - 10)
      for (let j = w; j >= -w; j -= 6) snow.lineTo(j, -h * (0.49 + rnd() * 0.29))
    }
    // 봉우리마다 암벽의 갈라진 결을 다르게 낸다. 그림자까지 같은 경로로 양쪽 끝에 복제한다.
    const shadow = new Path2D()
    const p = peak * w
    let split = p + Math.sin(i * 7) * w * (alpine ? 0.04 : flat * 0.65)
    shadow.moveTo(split, -h - 10)
    for (let k = 1; k <= 9; k++) {
      const drift = Math.sin(i * 13 + k * 4.3)
      split += w * (alpine ? -0.04 + 0.11 * drift : 0.018 * drift)
      shadow.lineTo(split, -h * (1 - k / 9))
    }
    shadow.lineTo(w, 0)
    shadow.lineTo(w, -h - 10)
    wrap(x, w, cx => {
      g.save()
      g.translate(cx, Y)
      g.clip(path)
      g.fillStyle = alpine ? '#6a95bb' : '#d98257'
      g.fillRect(-w, -h - 10, w * 2, h + 10)
      if (alpine) {
        g.fillStyle = '#fff9eb'
        g.fill(snow)
      } else {
        g.fillStyle = '#ffca8555'
        for (const f of [0.4, 0.67, 0.72, 0.95]) g.fillRect(-w, -h * f, w * 2, 4)
      }
      g.fillStyle = alpine ? '#3565a372' : '#883f4370'
      g.fill(shadow)
      g.fillStyle = alpine ? '#3565a337' : '#82364636'
      for (let k = -3; k <= 3; k++) {
        const dx = k * w * (alpine ? 0.18 : flat * 0.3)
        const top = -h * (0.86 + Math.sin(i * 23 + k * 7) * 0.16)
        g.beginPath()
        g.moveTo(p + dx, top)
        g.lineTo(p + dx * 1.8, 0)
        g.lineTo(p + dx * 1.8 + w * (alpine ? 0.18 : 0.05), 0)
        g.fill()
      }
      g.restore()
    })
  }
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
    ridge(g, '#91adc2', 42, 50, rnd)
    ridge(g, '#658895', 19, 34, rnd)
  } else {
    const alpine = id === 'alpine'
    ridge(g, alpine ? '#9cbfd2' : '#eba27c', 85, 90, rnd, sun)
    cliffs(g, alpine, sun, rnd)
    ridge(g, alpine ? '#47749a' : '#be6050', 48, 72, rnd)
    ridge(g, alpine ? '#32606e' : '#92494a', 19, 48, rnd)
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
