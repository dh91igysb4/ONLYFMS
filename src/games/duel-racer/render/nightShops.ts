import { CanvasTexture, SRGBColorSpace } from 'three'

// 네온 튜브, 실내 조명, 상호, 돌출 간판. 위 두 줄에 512×256 상점 여덟 곳, 아래 줄에 256×512 간판.
export const STORES = [
  ['#ff5488', '#ffbf78', 'NIGHT   DINER', 'DINER'],
  ['#34eaff', '#ffd596', 'MOON   HOTEL', 'HOTEL'],
  ['#ff995a', '#ffbd68', 'RAMEN', 'RAMEN'],
  ['#ab72ff', '#ff69af', 'VINYL   CLUB', 'CLUB'],
  ['#32f4d0', '#87c9ff', 'CITY   MART', 'MART'],
  ['#ff397f', '#9c74ff', 'ARCADE', 'PLAY'],
  ['#ffd374', '#ffb573', 'GOLD   CAFÉ', 'CAFÉ'],
  ['#41acff', '#44ecd5', 'ORBIT   AUDIO', 'AUDIO'],
]

type Brush = CanvasRenderingContext2D

function store(g: Brush, i: number) {
  const [tube, inside, title] = STORES[i]
  const dark = '#101123'
  g.fillStyle = dark
  g.fillRect(0, 0, 512, 256)
  const glass = g.createLinearGradient(0, 72, 0, 240)
  glass.addColorStop(0, inside + 'e0')
  glass.addColorStop(0.45, inside + '67')
  glass.addColorStop(1, tube + '23')
  g.fillStyle = glass
  g.fillRect(14, 75, 484, 163)
  // 가게 안쪽 벽에 진열장, 전등과 바 테이블을 겹친다.
  if (i % 2 === 0) {
    for (let row = 0; row < 3; row++) {
      const y = 145 + row * 31
      g.fillStyle = dark
      g.fillRect(18, y, 476, 6)
      for (let j = 0; j < 32; j++) {
        g.fillStyle = [dark, inside, '#322444', '#f3b779', tube][(j * 19 + i + row) % 5]
        g.fillRect(19 + j * 15, y, 9, -(9 + (j * 13 + row * 7) % 16))
      }
    }
  } else {
    for (let x = 50; x < 490; x += 47) {
      g.fillStyle = dark
      g.fillRect(x - 6, 170, 13, 56)
      g.fillRect(x - 15, 170, 31, 6)
      g.fillStyle = inside
      g.fillRect(x - 14, 171, 29, 2)
    }
  }
  for (let x = 62; x < 490; x += 94) {
    g.fillStyle = dark
    g.fillRect(x - 1, 75, 2, 21)
    g.fillRect(x - 14, 94, 28, 5)
    g.fillStyle = '#fff6dd'
    g.shadowColor = inside
    g.shadowBlur = 18
    g.fillRect(x - 12, 99, 24, 5)
    g.shadowBlur = 0
  }
  g.fillStyle = '#0e142bcc'
  g.fillRect(201, 77, 110, 160)
  g.fillStyle = dark
  for (let x = 16; x < 500; x += 60) g.fillRect(x, 75, 7, 163)
  for (const y of [82, 203, 232]) g.fillRect(16, y, 481, 6)
  g.fillStyle = '#ffffed'
  g.fillRect(246, 154, 4, 26)
  g.fillRect(268, 154, 4, 26)
  g.shadowBlur = 14
  g.shadowColor = tube
  g.strokeStyle = tube
  g.lineWidth = 3
  g.strokeRect(212, 110, 86, 31)
  g.fillStyle = tube
  g.fillRect(14, 66, 484, 5)
  g.fillRect(14, 9, 484, 2)
  g.fillStyle = '#fff9ed'
  g.textAlign = 'center'
  g.font = 'bold 20px Arial, sans-serif'
  g.fillText('OPEN', 255, 133)
  g.font = 'italic 900 52px Arial, sans-serif'
  g.fillText(title, 256, 56, 423)
  g.fillText(title, 256, 56, 423)
}

function blade(g: Brush, i: number) {
  const [tube, , , text] = STORES[i]
  g.fillStyle = '#0f0d22'
  g.fillRect(0, 0, 256, 512)
  const inside = g.createLinearGradient(0, 0, 0, 512)
  inside.addColorStop(0, tube + '86')
  inside.addColorStop(1, tube + '19')
  g.fillStyle = inside
  g.fillRect(18, 16, 220, 480)
  g.strokeStyle = tube
  g.lineWidth = 10
  g.shadowColor = tube
  g.shadowBlur = 19
  g.strokeRect(18, 16, 220, 480)
  g.lineWidth = 3
  g.strokeStyle = '#fffdea'
  g.strokeRect(18, 16, 220, 480)
  g.fillStyle = '#fff8ec'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const step = 414 / text.length
  g.font = '900 ' + Math.floor(step * 1.1) + 'px Arial, sans-serif'
  g.save()
  g.translate(128, 50)
  g.scale(1.42, 1)
  for (let j = 0; j < text.length; j++) g.fillText(text[j], 0, (j + 0.55) * step, 122)
  g.restore()
  for (const y of [35, 476]) for (let x = 51; x <= 205; x += 30) g.fillRect(x, y, 7, 5)
}

export function shopAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const g = canvas.getContext('2d')!
  STORES.forEach((_, i) => {
    g.save()
    g.translate(i % 4 * 512, Math.floor(i / 4) * 256)
    store(g, i)
    g.restore()
    g.save()
    g.translate(i * 256, 512)
    blade(g, i)
    g.restore()
  })
  const atlas = new CanvasTexture(canvas)
  atlas.colorSpace = SRGBColorSpace
  atlas.anisotropy = 4
  return atlas
}
