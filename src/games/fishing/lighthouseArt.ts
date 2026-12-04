// 마을 등대(마을 금고, 설계 2026-12-05-village-vault)와 후원자 동상 받침대 그림. 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명).
// 캔버스 내부 색은 낚시 캔버스 예외. 등대는 48칸 폭(터 3×3칸)이고 아래 48줄이 터, 그 위로 단계마다 솟는다(최대 터 위 6칸).
// 0 공사 예정지(밧줄·표지판) → 1 터 닦기(돌 바닥·자재 더미) → 2 기단(돌 받침) → 3 몸통(흰·붉은 줄무늬 탑과 비계)
// → 4 등실(회랑·유리 등실·붉은 지붕, 꺼진 유리) → 5 불이 켜짐(등실 불빛과 양옆 빛살).
// 장면(scene.ts)이 터 왼쪽 아래에 맞춰 덧그린다. 받침대(16×22)는 칸 아래에 맞춰 그리고 위에 캐릭터, 앞에 명판을 얹는다.
import { paint, type Brush } from './farmArt.ts'

type Art = { w: number; h: number; rows: string[]; palette: Record<string, string> }
const art = (palette: Record<string, string>, rows: string[]): Art => ({ w: rows[0].length, h: rows.length, rows, palette })

/** 등대 단계 수(0~5) */
export const LIGHTHOUSE_STAGES = 6

const W = 48
/** 그리는 판 높이(터 48줄 + 위로 80줄). 다 그린 뒤 위쪽 빈 줄을 잘라 낸다(터 높이 48줄은 남긴다) */
const H = 128
const BASE = H - 48

const PAL: Record<string, string> = {
  k: '#3b2f2a', // 외곽선
  h: '#00000033', // 땅 그림자
  c: '#8a6a44', // 밧줄
  b: '#a0703f', // 나무
  B: '#6e4a2a', // 나무 그늘
  n: '#d9b77a', // 표지판 판
  D: '#8a6a44', // 파낸 흙
  p: '#cfc7b6', // 돌 바닥
  P: '#a29a8a', // 돌 바닥 그늘
  s: '#a7adb3', // 돌
  S: '#737a81', // 돌 그늘
  t: '#d3d8dc', // 돌 밝은 면
  w: '#f4efe4', // 흰 칠
  W: '#cfc6b5', // 흰 칠 그늘
  r: '#c8443a', // 붉은 칠
  R: '#933029', // 붉은 칠 그늘
  e: '#5a3a22', // 문
  m: '#2f4458', // 창
  i: '#3d3f4a', // 쇠
  I: '#6a6e7d', // 쇠 밝은 면
  g: '#2f4458', // 꺼진 유리
  G: '#56718a', // 유리 빛
  y: '#ffe38a', // 불빛
  Y: '#ffb347', // 불빛 가장자리
  o: '#d8a840', // 금빛 꼭지
  l: '#fff2b077', // 빛살(반투명)
}

/** 땅 그림자와 밧줄 친 공사 예정지 말뚝(0·1단계) */
function plot(b: Brush, sign: boolean): void {
  const x0 = 3
  const x1 = 44
  const y0 = BASE + 8
  const y1 = BASE + 44
  for (let x = x0 + 3; x < x1; x += 5) b.fill(x, y0, 3, 1, 'c').fill(x, y1, 3, 1, 'c')
  for (let y = y0 + 3; y < y1; y += 5) b.fill(x0, y, 1, 3, 'c').fill(x1, y, 1, 3, 'c')
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]] as const) b.fill(x - 1, y - 3, 2, 6, 'b').fill(x - 1, y - 3, 2, 1, 'k')
  if (!sign) return
  // 파낸 흙 몇 점
  b.dots([[12, BASE + 20], [13, BASE + 20], [30, BASE + 30], [31, BASE + 31], [17, BASE + 36], [34, BASE + 18], [9, BASE + 33]], 'D')
  // 표지판: 기둥과 판, 판 안에 작은 등대
  b.fill(19, BASE + 41, 12, 2, 'h')
  b.fill(23, BASE + 26, 2, 16, 'B').fill(23, BASE + 26, 1, 16, 'b')
  b.fill(15, BASE + 16, 18, 11, 'n').box(15, BASE + 16, 18, 11, 'k')
  b.fill(23, BASE + 20, 2, 5, 'w').fill(23, BASE + 22, 2, 1, 'r').fill(23, BASE + 24, 2, 1, 'r').fill(22, BASE + 19, 4, 1, 'r').dots([[23, BASE + 18], [24, BASE + 18]], 'o')
}

/** 1단계~: 고른 돌 바닥 */
function pad(b: Brush): void {
  b.fill(6, BASE + 42, 38, 3, 'h')
  b.fill(5, BASE + 28, 38, 15, 'p').fill(5, BASE + 39, 38, 4, 'P').box(5, BASE + 28, 38, 15, 'k')
  b.dots([[4, BASE + 29], [43, BASE + 29], [4, BASE + 42], [43, BASE + 42]], '.')
  for (let x = 12; x < 40; x += 9) b.fill(x, BASE + 30, 1, 9, 'P')
  b.fill(6, BASE + 34, 36, 1, 'P')
}

/** 1단계만: 자재 더미(돌 덩이·목재) */
function materials(b: Brush): void {
  b.fill(2, BASE + 20, 10, 9, 's').box(2, BASE + 20, 10, 9, 'k').fill(3, BASE + 21, 8, 2, 't').fill(6, BASE + 20, 1, 9, 'k').fill(2, BASE + 24, 10, 1, 'k')
  b.fill(36, BASE + 22, 10, 7, 'b').box(36, BASE + 22, 10, 7, 'k').fill(37, BASE + 24, 8, 1, 'B').fill(37, BASE + 26, 8, 1, 'B')
  b.dots([[37, BASE + 23], [40, BASE + 25], [43, BASE + 27]], 'n')
}

/** 2단계~: 돌 기단(둥근 받침) */
function foundation(b: Brush): void {
  b.fill(8, BASE + 18, 32, 22, 's').fill(34, BASE + 18, 6, 22, 'S').fill(8, BASE + 18, 3, 22, 't').box(8, BASE + 18, 32, 22, 'k')
  for (let row = 0; row < 3; row++) {
    const y = BASE + 24 + row * 6
    b.fill(9, y, 30, 1, 'S')
    for (let x = 12 + (row % 2) * 4; x < 38; x += 8) b.fill(x, y - 5, 1, 5, 'S')
  }
  b.fill(6, BASE + 14, 36, 4, 't').fill(6, BASE + 17, 36, 1, 'S').box(6, BASE + 14, 36, 4, 'k')
}

/** 몸통 줄의 반폭(위로 갈수록 좁아진다). y는 판 좌표 */
const BODY_TOP = 46
const BODY_BOTTOM = BASE + 13
const bodyHalf = (y: number): number => 9 + Math.floor((y - BODY_TOP) / 16)

/** 3단계~: 흰·붉은 줄무늬 몸통, 문과 창 */
function body(b: Brush): void {
  for (let y = BODY_TOP; y <= BODY_BOTTOM; y++) {
    const half = bodyHalf(y)
    const red = Math.floor((y - BODY_TOP) / 8) % 2 === 1
    b.fill(24 - half, y, half * 2, 1, red ? 'r' : 'w').fill(24 + half - 4, y, 3, 1, red ? 'R' : 'W')
    b.dots([[24 - half - 1, y], [24 + half, y]], 'k')
  }
  b.fill(24 - bodyHalf(BODY_TOP) - 1, BODY_TOP, bodyHalf(BODY_TOP) * 2 + 2, 1, 'k')
  // 문(아치)과 창 둘
  b.fill(21, BASE + 3, 6, 11, 'e').box(21, BASE + 3, 6, 11, 'k').dots([[21, BASE + 3], [26, BASE + 3]], '.').fill(22, BASE + 2, 4, 1, 'k').dots([[25, BASE + 9]], 'o')
  b.fill(23, 70, 2, 4, 'm').box(22, 69, 4, 6, 'k')
  b.fill(23, 54, 2, 4, 'm').box(22, 53, 4, 6, 'k')
}

/** 3단계만: 짓는 중인 꼭대기의 비계(나무 기둥·가로대·밧줄) */
function scaffold(b: Brush): void {
  b.fill(11, 36, 2, 28, 'b').fill(35, 36, 2, 28, 'b').fill(11, 36, 26, 2, 'B').fill(11, 48, 26, 1, 'B')
  b.dots([[13, 38], [14, 39], [15, 40], [16, 41], [33, 38], [32, 39], [31, 40], [30, 41]], 'c')
  b.fill(20, 42, 8, 4, 's').box(20, 42, 8, 4, 'k')
}

/** 4단계~: 회랑·등실·지붕·꼭지. lit이면 유리에 불빛 */
function lantern(b: Brush, lit: boolean): void {
  // 등실 유리와 창살
  b.fill(16, 26, 16, 14, lit ? 'y' : 'g')
  if (lit) b.fill(16, 26, 16, 1, 'Y').fill(16, 39, 16, 1, 'Y').fill(16, 26, 2, 14, 'Y').fill(30, 26, 2, 14, 'Y')
  else b.dots([[18, 28], [19, 29], [20, 30], [24, 28], [25, 29], [26, 30]], 'G')
  for (const x of [16, 21, 26, 31]) b.fill(x, 26, 1, 14, 'i')
  b.fill(16, 25, 16, 1, 'k').fill(15, 26, 1, 14, 'k').fill(32, 26, 1, 14, 'k')
  // 회랑 바닥과 난간
  b.fill(9, 40, 30, 5, 'i').fill(9, 40, 30, 1, 'I').box(9, 40, 30, 5, 'k')
  b.fill(10, 34, 28, 1, 'i')
  for (let x = 10; x < 38; x += 3) b.fill(x, 34, 1, 6, 'i')
  // 지붕(둥근 돔)과 꼭지
  for (let j = 0; j < 9; j++) {
    const half = 3 + j
    b.fill(24 - half, 16 + j, half * 2, 1, 'r').fill(24 + half - 3, 16 + j, 2, 1, 'R').dots([[24 - half - 1, 16 + j], [24 + half, 16 + j]], 'k')
  }
  b.fill(20, 15, 8, 1, 'k').fill(12, 24, 24, 1, 'k')
  b.fill(23, 9, 2, 6, 'o').fill(22, 10, 4, 3, 'o').dots([[23, 8], [24, 8]], 'k').dots([[22, 10], [25, 12]], 'k')
}

/** 5단계: 등실 양옆으로 퍼지는 빛살(빈 칸에만) */
function beams(rows: string[]): string[] {
  const g = rows.map((r) => r.split(''))
  const cy = 32
  for (let x = 0; x < W; x++) {
    const d = x < 16 ? 16 - x : x > 31 ? x - 31 : 0
    if (d === 0) continue
    const half = 1 + Math.floor(d / 3)
    for (let y = cy - half; y <= cy + half; y++) if (g[y]?.[x] === '.') g[y][x] = 'l'
  }
  return g.map((r) => r.join(''))
}

/** 위쪽 빈 줄을 잘라 낸다(터 높이 48줄은 남긴다) */
function trimTop(rows: string[]): string[] {
  let top = 0
  while (top < BASE && !/[^.]/.test(rows[top])) top++
  return rows.slice(top)
}

function lighthouse(stage: number): string[] {
  const b = paint(W, H)
  if (stage <= 1) plot(b, stage === 0)
  if (stage >= 1) pad(b)
  if (stage === 1) materials(b)
  if (stage >= 2) foundation(b)
  if (stage >= 3) body(b)
  if (stage === 3) scaffold(b)
  if (stage >= 4) lantern(b, stage >= 5)
  const rows = b.done()
  return trimTop(stage >= 5 ? beams(rows) : rows)
}

/** 동상 받침대(16×22): 위 판돌, 몸통, 아래 받침. 칸 아래 끝에 맞춰 그리고 위로 6줄 솟는다 */
const PLINTH_ROWS = paint(16, 22)
  .fill(2, 4, 12, 15, 's').fill(11, 4, 3, 15, 'S').fill(2, 4, 2, 15, 't').fill(2, 4, 1, 15, 'k').fill(13, 4, 1, 15, 'k')
  .fill(0, 0, 16, 4, 't').fill(0, 3, 16, 1, 'S').box(0, 0, 16, 4, 'k')
  .fill(0, 18, 16, 4, 's').fill(0, 18, 16, 1, 't').fill(12, 19, 4, 2, 'S').box(0, 18, 16, 4, 'k')
  .fill(5, 9, 6, 4, 'o').box(5, 9, 6, 4, 'B')
  .done()

/** 동상 받침대가 칸 위로 솟는 줄 수(그림 높이 - 칸) */
export const PLINTH_RISE = 6
/** 받침대 윗면(캐릭터 발이 닿는 줄)의 그림 안 y */
export const PLINTH_TOP = 2

export const LIGHTHOUSE_ART: Readonly<Record<string, Art>> = {
  ...Object.fromEntries(Array.from({ length: LIGHTHOUSE_STAGES }, (_, s) => [`lighthouse-${s}`, art(PAL, lighthouse(s))])),
  'statue-plinth': art(PAL, PLINTH_ROWS),
}
