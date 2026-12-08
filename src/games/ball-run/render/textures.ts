// 볼 런 장면 텍스처(설계 §6.2, v2 §4). 색은 원작 녹화 프레임에서 뽑았다. 장면 내부 색은 theme 토큰 규칙의 승인된 예외다.
import { CanvasTexture, EquirectangularReflectionMapping, RepeatWrapping, SRGBColorSpace } from 'three'

export const FLOOR_COLOR = '#333877'
export const FLOOR_LINE = '#959dfa'
export const BUILDING_COLOR = '#1f2050'
export const BUILDING_LINE = '#5f78f0'
export const BLOCK_COLOR = '#ab24fb'
export const BLOCK_EDGE = '#ea6cff'
export const BALL_COLOR = '#c0109a'
export const BALL_SPOT = '#ffc4f4' // 공 둥근 무늬(흰빛 분홍)
export const BALL_PANEL = '#ff6fe2' // 공 무늬(밝은 분홍 반쪽 경도 띠). 바탕은 BALL_COLOR 그대로라 전체 색은 녹화의 마젠타 공과 같다.
export const WALL_COLOR = '#8818d0'
export const WALL_LINE = '#c45cff'
export const WALL_TOP = '#ff7cf4'
export const CHEVRON_COLOR = '#00f0f8'

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('2D 캔버스를 만들 수 없습니다')
  return [c, ctx]
}

function finish(c: HTMLCanvasElement, repeat = false): CanvasTexture {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  if (repeat) {
    t.wrapS = RepeatWrapping
    t.wrapT = RepeatWrapping
  }
  return t
}

// 바닥 한 칸(1 m) = 텍스처 한 장. 테두리 선은 칸 가장자리에 반씩 걸쳐 이웃 칸과 합쳐 칸 폭의 약 10% 굵기 한 줄이 된다.
// 터널 아치 판에도 같은 텍스처를 쓴다(반복).
export function gridTexture(): CanvasTexture {
  const S = 256
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = FLOOR_COLOR
  ctx.fillRect(0, 0, S, S)
  ctx.strokeStyle = FLOOR_LINE
  ctx.lineWidth = 26
  ctx.strokeRect(0, 0, S, S)
  return finish(c, true)
}

// 건물 옆면: 짙은 남색 바탕에 하늘빛 창 격자. 텍스처 한 장 = CELL_W × CELL_H(m) 창 하나(반복).
export const WINDOW_W = 1.5
export const WINDOW_H = 1.2
export function buildingTexture(): CanvasTexture {
  const S = 64
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = BUILDING_COLOR
  ctx.fillRect(0, 0, S, S)
  ctx.strokeStyle = BUILDING_LINE
  ctx.lineWidth = 6
  ctx.strokeRect(0, 0, S, S)
  return finish(c, true)
}

// 블록 면: 마젠타 바탕 + 밝은 테두리. 1 m 정육면체 하나 = 한 장(기둥은 세로로 반복).
export function blockTexture(): CanvasTexture {
  const S = 128
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = BLOCK_COLOR
  ctx.fillRect(0, 0, S, S)
  ctx.strokeStyle = BLOCK_EDGE
  ctx.lineWidth = 8
  ctx.strokeRect(0, 0, S, S)
  return finish(c, true)
}

// 터널 옆 발광 벽: 마젠타 바탕, 1 m마다 세로 갈빗대, 위 가장자리 밝은 선. u는 z 1 m, v는 바닥 → 위.
export function wallTexture(): CanvasTexture {
  const W = 128
  const H = 128
  const [c, ctx] = canvas(W, H)
  ctx.fillStyle = WALL_COLOR
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = WALL_LINE
  ctx.fillRect(0, 0, 5, H)
  ctx.fillRect(W - 5, 0, 5, H)
  ctx.fillRect(0, Math.round(H * 0.5) - 2, W, 4)
  ctx.fillStyle = WALL_TOP
  ctx.fillRect(0, 0, W, 9)
  return finish(c, true)
}

// 터널 바닥 가속 화살표: 투명 바탕에 앞(캔버스 위쪽)을 가리키는 하늘색 갈매기 하나. 한 장 = 폭 CHEVRON_W × 길이 CHEVRON_P(m).
// 녹화(f_009, f_090)처럼 공 깊이에서 화살표 하나가 통째로 보인다(3칸 터널이라 폭 2.4 m), 팔은 가로에서 CHEVRON_DEG만큼 올라간다.
export const CHEVRON_W = 2.4 // v3: 3칸 터널(벽 ±1.5 m) 안에 들어가게
export const CHEVRON_P = 2.6
const CHEVRON_DEG = 27
export function chevronTexture(): CanvasTexture {
  const PX = 160 // m당 픽셀
  const W = Math.round(CHEVRON_W * PX)
  const H = Math.round(CHEVRON_P * PX)
  const [c, ctx] = canvas(W, H)
  ctx.strokeStyle = CHEVRON_COLOR
  ctx.lineWidth = 0.5 * PX
  ctx.lineCap = 'round'
  ctx.lineJoin = 'miter'
  ctx.miterLimit = 10
  const pad = 0.25 * PX
  const tip = 0.45 * PX
  const foot = tip + (W / 2 - pad) * Math.tan((CHEVRON_DEG * Math.PI) / 180)
  ctx.beginPath()
  ctx.moveTo(pad, foot)
  ctx.lineTo(W / 2, tip)
  ctx.lineTo(W - pad, foot)
  ctx.stroke()
  const t = finish(c)
  t.wrapT = RepeatWrapping
  return t
}

// 공 반사용 환경 맵(등장방형): 위는 밝은 라벤더 띠, 가운데 마젠타, 아래는 남색. 광택 공의 가로 반사 띠를 흉내 낸다.
export function ballEnvTexture(): CanvasTexture {
  const W = 256
  const H = 128
  const [c, ctx] = canvas(W, H)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  // 위쪽 절반 가까이를 밝게 둬 녹화의 넓은 광택 띠(공 윗부분 가로 띠)가 생기게 한다.
  g.addColorStop(0, '#ffe6fc')
  g.addColorStop(0.3, '#ff9cf0')
  g.addColorStop(0.33, '#e23cc8')
  g.addColorStop(0.5, '#a0148a')
  g.addColorStop(0.64, '#2c0c44')
  g.addColorStop(1, '#2a2f68')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const t = finish(c)
  t.mapping = EquirectangularReflectionMapping
  return t
}

// 공 표면(등장방형, 구의 u = 경도, v = 위도). 마젠타 바탕에 밝은 분홍 반쪽 경도 띠 하나(극에서 극까지, 한쪽 면에만)와
// 반대쪽 면의 흰빛 분홍 둥근 무늬 하나. 회전 대칭이 없어 빨리 굴러도 무늬가 거꾸로 도는 듯 보이지 않는다(v3).
// 무늬가 없으면 광택 공이 굴러도 돌아가는 게 보이지 않는다. 가장자리는 살짝 흐리게 해 광택 공처럼 보이게 한다.
export function ballTexture(): CanvasTexture {
  const W = 256
  const H = 128
  const [c, ctx] = canvas(W, H)
  ctx.fillStyle = BALL_COLOR
  ctx.fillRect(0, 0, W, H)
  ctx.filter = 'blur(1.5px)'
  ctx.fillStyle = BALL_PANEL
  ctx.fillRect(W * 0.2, 0, W * 0.1, H)
  ctx.fillStyle = BALL_SPOT
  ctx.beginPath()
  ctx.ellipse(W * 0.68, H * 0.38, W * 0.09, H * 0.16, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.filter = 'none'
  return finish(c)
}

// v4 점프대: 노란 판에 앞(캔버스 위쪽)을 가리키는 주황 갈매기 하나. 한 장 = 1 m × 1 m(판 폭만큼 반복). 터널의 하늘색 화살표·
// 마젠타 블록과 확실히 다른 색이라 멀리서도 읽힌다.
export const PAD_COLOR = '#ffd21f'
export const PAD_CHEVRON = '#ff5a00'
export const PAD_EDGE = '#fff7c2'
export function padTexture(): CanvasTexture {
  const S = 128
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = PAD_COLOR
  ctx.fillRect(0, 0, S, S)
  ctx.strokeStyle = PAD_CHEVRON
  ctx.lineWidth = 22
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  ctx.moveTo(S * 0.16, S * 0.78)
  ctx.lineTo(S * 0.5, S * 0.3)
  ctx.lineTo(S * 0.84, S * 0.78)
  ctx.stroke()
  ctx.strokeStyle = PAD_EDGE
  ctx.lineWidth = 6
  ctx.strokeRect(0, 0, S, S)
  return finish(c, true)
}

// v4 왕복 블록: 주황 큐브에 가운데 노란 가로띠와 밝은 테두리(마젠타 블록과 다른 '움직이는 기계' 색). 1 m 큐브 한 면 = 한 장.
export const MOVER_COLOR = '#ff7a12'
export const MOVER_STRIPE = '#fff04a'
export const MOVER_EDGE = '#ffd7a8'
export const TRACK_COLOR = '#ff9a3c'
export function moverTexture(): CanvasTexture {
  const S = 128
  const [c, ctx] = canvas(S, S)
  ctx.fillStyle = MOVER_COLOR
  ctx.fillRect(0, 0, S, S)
  ctx.fillStyle = MOVER_STRIPE
  ctx.fillRect(0, S * 0.4, S, S * 0.2)
  ctx.strokeStyle = MOVER_EDGE
  ctx.lineWidth = 10
  ctx.strokeRect(0, 0, S, S)
  return finish(c, true)
}
