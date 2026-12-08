// 내 농장 건물 그림(농장 그래픽 개선 2026-12-09). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명). 캔버스 내부 색은 낚시 캔버스 예외.
// 내 섬 집(houseArt.ts)처럼 앞면 벽 + 위가 보이는 지붕(3/4 시점)이고, 그림은 자리(못 걷는 칸)보다 위로 솟는다.
// 그림 아래 끝이 자리 아래 끝, 가로는 자리 가운데에 맞춘다(scene.ts 농장 소품). 맨 아래 줄은 땅 그림자.
// - 설비 5곳: 48×48(자리 2×2칸 = 32×32, 벽은 가운데 32폭 안, 처마·차양만 양옆으로 나온다)
// - 창고: 48×56(자리 2×2칸)
// - 우리 3곳: 64×64(자리 4×3칸 = 64×48, 위 16줄은 우리집 지붕). 앞 울타리는 따로 <id>-front 그림으로 가축 앞에 그린다.
//   우리집·여물통은 뒤쪽(자리 위 16줄 안)에 두어 가축이 걷는 마당(farmArt.ts YARD)과 겹치지 않는다.
import { paint, type Brush } from './brush.ts'
import { door, roofFace, stack, window as houseWindow } from './houseArt.ts'

export type Art = { w: number; h: number; rows: string[]; palette: Record<string, string> }
const art = (palette: Record<string, string>, rows: string[]): Art => ({ w: rows[0].length, h: rows.length, rows, palette })

/** 공용 색(집 그림과 같은 외곽선·창·문 색) */
const BASE: Record<string, string> = {
  k: '#3b2a1e', g: '#00000033', b: '#7fb8d8', B: '#cdeaf7', f: '#f4efe4', F: '#c9bfae',
  d: '#7a5233', D: '#5a3b24', y: '#e8c55a', s: '#b3b7ba', S: '#80868b', c: '#a8503c', C: '#7d3a2c',
  o: '#e2735a', O: '#f2c94c', p: '#5f8f4a',
}

/** 타원 채우기(가운데 cx, cy, 반지름 rx, ry) */
function oval(b: Brush, cx: number, cy: number, rx: number, ry: number, c: string): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    const dy = (y - cy) / ry
    if (Math.abs(dy) > 1) continue
    const half = rx * Math.sqrt(1 - dy * dy)
    const x0 = Math.round(cx - half)
    const x1 = Math.round(cx + half)
    if (x1 >= x0) b.fill(x0, y, x1 - x0 + 1, 1, c)
  }
}

/** 선(브레즌햄): 대각 버팀·X 문 */
function line(b: Brush, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (;;) {
    b.dots([[x0, y0]], c)
    if (x0 === x1 && y0 === y1) return
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
  }
}

/** 흰 테 X 판자 문(x, y = 안쪽 왼쪽 위, w×h, leaves 장): 판자 줄, 테, 문짝마다 X */
function xDoor(b: Brush, x: number, y: number, w: number, h: number, leaves: number): void {
  b.fill(x, y, w, h, 'd')
  for (let i = x + 2; i < x + w - 1; i += 3) b.fill(i, y, 1, h, 'D')
  const lw = Math.floor(w / leaves)
  for (let l = 0; l < leaves; l++) {
    const lx = x + l * lw
    const rx = l === leaves - 1 ? x + w - 1 : lx + lw - 1
    b.box(lx, y, rx - lx + 1, h, 'x')
    line(b, lx + 1, y + 1, rx - 1, y + h - 2, 'x')
    line(b, lx + 1, y + h - 2, rx - 1, y + 1, 'x')
  }
  b.box(x - 1, y - 1, w + 2, h + 1, 'k')
}

/** 판자 벽: x0~x1, y0~y1에 세로 판자(이음 줄 W), 외곽선, 처마 밑 그늘 e 두 줄, 아래 테 */
function planks(b: Brush, x0: number, y0: number, x1: number, y1: number, step = 4): void {
  b.fill(x0, y0, x1 - x0 + 1, y1 - y0 + 1, 'w')
  for (let x = x0 + step - 1; x < x1; x += step) b.fill(x, y0, 1, y1 - y0 + 1, 'W')
  b.fill(x0, y0, x1 - x0 + 1, 2, 'e')
  b.fill(x0 - 1, y0, 1, y1 - y0 + 2, 'k').fill(x1 + 1, y0, 1, y1 - y0 + 2, 'k').fill(x0 - 1, y1 + 1, x1 - x0 + 3, 1, 'k')
}

/** 자루(burlap): 묶은 목, 그늘 */
function sack(b: Brush, x: number, y: number, w: number, h: number): void {
  b.fill(x, y + 2, w, h - 2, 'n').fill(x + w - 2, y + 3, 2, h - 3, 'N').box(x - 1, y + 2, w + 2, h - 1, 'k')
  b.fill(x + 1, y, w - 2, 2, 'n').dots([[x + 1, y - 1], [x + w - 2, y - 1]], 'k').fill(x + 1, y + 2, w - 2, 1, 'N')
}

// ── 설비 ──
const MW = 48
const MH = 48
/** 설비 벽은 8~39열(자리 32폭), 아래 테는 46줄, 47줄은 땅 그림자 */
const MX0 = 8
const MX1 = 39
const MBOT = 46

function machineBase(): Brush {
  const b = paint(MW, MH)
  b.fill(MX0 - 2, MH - 1, MX1 - MX0 + 5, 1, 'g')
  return b
}

/** 조리대: 줄무늬 차양(위가 보이는 사다리꼴)과 물결 단, 기둥 둘, 돌 조리대(윗면·앞면), 솥과 도마, 매단 국자 */
const STOVE_PAL = { ...BASE, r: '#d8483a', R: '#a8322a', c: '#f2e6cf', C: '#cfc0a2', w: '#b07a44', W: '#8b5a2b', t: '#d6d9dc', m: '#9aa0a6', M: '#6c7278', P: '#2b2b33', e: '#eef2f5', v: '#f0811e', G: '#5aa842' }
function stove(): Art {
  const b = machineBase()
  // 기둥(차양보다 먼저, 뒤 기둥은 조리대에 가린다)
  for (const x of [MX0, MX1 - 2]) b.fill(x, 14, 3, 20, 'w').fill(x + 2, 14, 1, 20, 'W').box(x - 1, 14, 5, 20, 'k')
  // 차양 윗면: 앞으로 넓어지는 사다리꼴, 세로 줄무늬
  const top = 4
  const rh = 11
  for (let j = 0; j < rh; j++) {
    const f = j / (rh - 1)
    const x0 = Math.round(11 + (3 - 11) * f)
    const x1 = Math.round(36 + (44 - 36) * f)
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / (x1 - x0)
      const stripe = Math.floor(u * 7) % 2 === 0
      b.dots([[x, top + j]], stripe ? (j > rh - 4 ? 'R' : 'r') : j > rh - 4 ? 'C' : 'c')
    }
    b.dots([[x0 - 1, top + j], [x1 + 1, top + j]], 'k')
  }
  b.fill(11, top - 1, 26, 1, 'k')
  // 물결 단: 줄무늬와 같은 색의 반원 7개
  const vy = top + rh
  for (let i = 0; i < 7; i++) {
    const x0 = 3 + Math.round((i * 42) / 7)
    const x1 = 3 + Math.round(((i + 1) * 42) / 7) - 1
    const c = i % 2 === 0 ? 'R' : 'C'
    b.fill(x0, vy, x1 - x0 + 1, 2, c).fill(x0 + 1, vy + 2, x1 - x0 - 1, 1, c)
    b.dots([[x0, vy + 2], [x1, vy + 2]], 'k').fill(x0 + 1, vy + 3, x1 - x0 - 1, 1, 'k')
  }
  b.fill(2, vy, 1, 3, 'k').fill(45, vy, 1, 3, 'k')
  // 차양 밑 매단 국자·뒤집개
  b.fill(16, vy + 3, 1, 5, 'M').fill(15, vy + 8, 3, 2, 'M')
  b.fill(31, vy + 3, 1, 5, 'M').fill(30, vy + 8, 3, 3, 'm')
  // 돌 조리대: 윗면(밝은 판)과 앞면(돌 줄눈)
  b.fill(MX0 - 1, 30, MX1 - MX0 + 3, 4, 't').fill(MX0 - 1, 33, MX1 - MX0 + 3, 1, 'm')
  b.fill(MX0 - 1, 34, MX1 - MX0 + 3, MBOT - 34, 'm')
  for (let y = 37; y < MBOT; y += 4) b.fill(MX0 - 1, y, MX1 - MX0 + 3, 1, 'M')
  for (let y = 34, n = 0; y < MBOT; y += 4, n++) for (let x = MX0 + 2 + (n % 2) * 4; x < MX1; x += 8) b.fill(x, y, 1, 3, 'M')
  b.box(MX0 - 2, 29, MX1 - MX0 + 5, MBOT - 29 + 1, 'k')
  // 아궁이 구멍(앞면 왼쪽)과 불빛
  b.fill(12, 39, 8, 6, 'P').box(11, 38, 10, 8, 'k').fill(13, 43, 6, 1, 'v').dots([[14, 42], [17, 42]], 'O')
  // 솥(윗면 위): 검은 솥, 테, 김
  oval(b, 17.5, 27, 6, 4, 'k')
  oval(b, 17.5, 26.5, 5, 3, 'P')
  b.fill(13, 24, 10, 1, 'M').dots([[14, 25], [21, 25]], 'M')
  b.dots([[16, 21], [17, 20], [19, 21], [20, 19], [15, 19]], 'e')
  // 도마와 채소
  b.fill(26, 28, 10, 3, 'w').box(25, 27, 12, 5, 'k').fill(26, 30, 10, 1, 'W')
  b.fill(27, 28, 3, 1, 'v').dots([[30, 28]], 'G').fill(32, 28, 2, 2, 'G')
  return art(STOVE_PAL, b.done())
}

/** 오븐: 돌 기단 위 벽돌 돔(왼쪽 위 빛·오른쪽 아래 그늘), 아치 아궁이와 불, 뒤 굴뚝, 기단 안 장작 */
const OVEN_PAL = { ...BASE, r: '#c0613f', R: '#8e4330', h: '#de8a62', q: '#6e3324', d: '#2a1a14', v: '#f08a24', m: '#a3a7ab', M: '#767c82', t: '#c8ccd0', n: '#d9b27a', N: '#8b5a2b', e: '#c9ccd0' }
function oven(): Art {
  const b = machineBase()
  // 굴뚝(돔 뒤)
  b.fill(29, 3, 5, 16, 'R').box(28, 3, 7, 16, 'k').fill(27, 1, 9, 3, 'M').box(27, 1, 9, 3, 'k').fill(28, 2, 7, 1, 't')
  b.dots([[30, 0], [32, 0]], 'e')
  // 돌 기단: 윗면 + 앞면
  b.fill(MX0 - 2, 31, MX1 - MX0 + 5, 3, 't').fill(MX0 - 2, 34, MX1 - MX0 + 5, MBOT - 34, 'm')
  for (let y = 38; y < MBOT; y += 4) b.fill(MX0 - 2, y, MX1 - MX0 + 5, 1, 'M')
  for (let y = 34, n = 0; y < MBOT; y += 4, n++) for (let x = MX0 + (n % 2) * 4; x < MX1 + 2; x += 8) b.fill(x, y, 1, 4, 'M')
  b.box(MX0 - 3, 30, MX1 - MX0 + 7, MBOT - 30 + 1, 'k')
  // 기단 안 장작 칸
  b.fill(15, 37, 18, 8, 'd').box(14, 36, 20, 10, 'k')
  for (let i = 0; i < 4; i++) for (let row = 0; row < 2; row++) {
    const cx = 17.5 + i * 4 + (row % 2) * 2
    if (cx < 32) b.disc(cx, 39.5 + row * 3, 1.5, 'n').dots([[Math.floor(cx), 39 + row * 3]], 'N')
  }
  // 돔: 외곽 → 벽돌 → 빛·그늘 → 벽돌 줄
  oval(b, 23.5, 22, 16, 13, 'k')
  oval(b, 23.5, 22, 15, 12, 'r')
  oval(b, 27.5, 25, 12, 9, 'R')
  oval(b, 22.5, 21, 12, 9, 'r')
  oval(b, 18.5, 15, 6, 3, 'h')
  for (const [x, y] of [[13, 18], [19, 12], [27, 11], [33, 16], [12, 25], [35, 23], [17, 27], [31, 28], [24, 15], [29, 20]] as const) b.fill(x, y, 3, 1, 'q')
  b.fill(9, 30, 30, 1, 'k')
  // 아치 아궁이와 불
  oval(b, 23.5, 25, 6, 5, 'k')
  b.fill(17, 25, 14, 6, 'k')
  oval(b, 23.5, 25.5, 5, 4, 'd')
  b.fill(18, 25, 12, 5, 'd')
  b.fill(19, 27, 10, 3, 'v').fill(20, 26, 8, 1, 'O').dots([[21, 25], [25, 24], [27, 25]], 'O')
  return art(OVEN_PAL, b.done())
}

/** 사료 분쇄기: 초록 지붕 판자 헛간, 왼쪽 앞에 세운 맷돌, 오른쪽 벽의 깔때기와 사료 자루 */
const MILL_PAL = { ...BASE, r: '#7f9a45', R: '#5f7834', q: '#455926', t: '#c8b27a', w: '#b07a44', W: '#8b5a2b', e: '#7a5230', m: '#a8adb2', M: '#767c82', n: '#e2cf9a', N: '#b89c5e', l: '#d8dbde' }
function mill(): Art {
  const b = machineBase()
  roofFace(b, 4, 14, 11, 36, 2, 45, { step: 3 })
  planks(b, MX0, 19, MX1, MBOT - 1)
  houseWindow(b, 12, 24, 7, 6)
  door(b, 21, 28, 12, 18)
  for (const y of [32, 41]) b.fill(22, y, 10, 1, 'k')
  // 깔때기(오른쪽 벽 위)와 아래 홈통
  for (let j = 0; j < 6; j++) b.fill(34 + Math.floor(j / 2), 21 + j, 10 - Math.floor(j / 2) * 2, 1, j === 0 ? 'l' : 'm').dots([[33 + Math.floor(j / 2), 21 + j], [44 - Math.floor(j / 2), 21 + j]], 'k')
  b.fill(37, 27, 4, 4, 'M').box(36, 27, 6, 4, 'k')
  // 사료 자루
  sack(b, 35, 36, 8, 10)
  // 맷돌(앞에 세운 둥근 돌)
  b.disc(10.5, 39.5, 7, 'k').disc(10.5, 39.5, 6, 'm').disc(9.5, 38.5, 3, 'l').disc(10.5, 39.5, 1.5, 'M')
  b.dots([[6, 41], [14, 37], [8, 44], [13, 43]], 'M')
  return art(MILL_PAL, b.done())
}

/** 유제품 가공기: 흰 판자벽, 앞 박공의 파란 지붕(둥근 창), 문과 창, 문 옆 우유 통 둘 */
const DAIRY_PAL = { ...BASE, r: '#5585b6', R: '#3f6a98', q: '#2c4c70', t: '#f4efe4', w: '#f2ead8', W: '#d9cdb2', e: '#c2b69b', m: '#c3c8cc', M: '#868c92', l: '#eef2f5' }
function dairy(): Art {
  const b = machineBase()
  planks(b, MX0, 19, MX1, MBOT - 1, 3)
  // 앞 박공 지붕: 꼭대기 (23.5, 2)에서 처마(2~45열)까지, 띠 4칸, 안쪽은 판자 박공벽
  const top = 2
  const n = 16
  for (let j = 0; j < n; j++) {
    const half = Math.min(22, Math.floor((j + 1) * 1.4))
    const y = top + j
    b.fill(24 - half, y, half, 1, 'r').fill(24, y, half, 1, 'R')
    const inner = half - 4
    if (inner > 0) b.fill(24 - inner, y, inner * 2, 1, (y % 3 === 2 ? 'W' : 'w'))
    if (inner > 0) b.dots([[24 - inner - 1, y], [24 + inner, y]], 'q')
    b.dots([[24 - half - 1, y], [24 + half, y]], 'k')
  }
  b.fill(23, top - 1, 2, 1, 'k')
  b.fill(1, top + n, 13, 1, 'k').fill(34, top + n, 13, 1, 'k')
  b.disc(23.5, 11.5, 3.5, 'k').disc(23.5, 11.5, 2.5, 'b').fill(23, 9, 1, 6, 'f').fill(21, 11, 6, 1, 'f').dots([[22, 10]], 'B')
  door(b, 12, 28, 12, 18, { window: true })
  houseWindow(b, 28, 23, 8, 7)
  // 우유 통 둘: 몸통·테·뚜껑
  for (const x of [27, 33]) {
    b.fill(x, 37, 6, 9, 'm').fill(x + 4, 37, 2, 9, 'M').box(x - 1, 37, 8, 10, 'k')
    b.fill(x, 40, 6, 1, 'M').fill(x + 1, 35, 4, 2, 'l').box(x, 34, 6, 3, 'k')
  }
  return art(DAIRY_PAL, b.done())
}

/** 훈제기: 검은 판자 훈제실, 돌 굴뚝과 연기, 문틈 불빛, 왼쪽 장작더미 */
const SMOKER_PAL = { ...BASE, r: '#4a4440', R: '#34302d', q: '#24211f', t: '#6a625b', w: '#55453a', W: '#3a2f27', e: '#2e251f', c: '#8f949a', C: '#6c7278', v: '#f08a24', n: '#d9b27a', N: '#8b5a2b', l: '#c9ccd0', L: '#9ea3a8' }
function smoker(): Art {
  const b = machineBase()
  stack(b, 29, 6, 2, 12)
  b.dots([[30, 0], [32, 0], [33, 1], [28, 1]], 'l').dots([[31, 1], [34, 0]], 'L')
  roofFace(b, 6, 12, 12, 35, 4, 43, { step: 3 })
  planks(b, MX0 + 2, 19, MX1 - 2, MBOT - 1, 3)
  door(b, 18, 26, 12, 20)
  b.fill(19, 45, 10, 1, 'v').fill(28, 35, 1, 3, 'v')
  b.fill(24, 21, 1, 3, 'k').fill(22, 22, 5, 1, 'k')
  // 장작더미(왼쪽 앞)
  b.fill(MX0 - 2, 36, 11, 10, 'N').box(MX0 - 3, 36, 13, 11, 'k')
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
    const cx = MX0 + 0.5 + i * 3 + (row % 2)
    b.disc(cx, 38.5 + row * 3, 1.3, 'n').dots([[Math.floor(cx), 38 + row * 3]], 'N')
  }
  return art(SMOKER_PAL, b.done())
}

/** 창고: 빨간 판자 헛간, 앞 박공(흰 테두리·건초 다락문), 흰 X 쌍문, 문 옆 건초 */
const STORAGE_PAL = { ...BASE, r: '#c4473a', R: '#9a3329', q: '#6e231c', t: '#efe6cc', w: '#b8433a', W: '#93342c', e: '#7d2a23', x: '#efe6cc', X: '#cfc3a2', h: '#e8c55a', H: '#b8932f', d: '#6b4a2b' }
function storage(): Art {
  const W = 48
  const H = 56
  const bot = H - 2
  const b = paint(W, H)
  b.fill(MX0 - 2, H - 1, MX1 - MX0 + 5, 1, 'g')
  planks(b, MX0, 21, MX1, bot - 1, 3)
  // 앞 박공 지붕(흰 테), 처마 2~45열
  const top = 2
  const n = 18
  for (let j = 0; j < n; j++) {
    const half = Math.min(22, Math.floor((j + 1) * 1.25))
    const y = top + j
    b.fill(24 - half, y, half, 1, 'r').fill(24, y, half, 1, 'R')
    for (let x = 24 - half + 2; x < 24 - half + 2 + half - 2; x += 3) if ((y + x) % 3 === 0) b.dots([[x, y]], 'q')
    const inner = half - 4
    if (inner > 0) {
      b.fill(24 - inner, y, inner * 2, 1, y % 3 === 2 ? 'W' : 'w')
      b.dots([[24 - inner - 1, y], [24 + inner, y]], 'x')
    }
    b.dots([[24 - half - 1, y], [24 + half, y]], 'k')
  }
  b.fill(23, top - 1, 2, 1, 'k')
  b.fill(1, top + n, 14, 1, 'k').fill(33, top + n, 14, 1, 'k')
  // 건초 다락문
  b.fill(20, 11, 8, 7, 'd').box(19, 10, 10, 9, 'x').box(18, 9, 12, 11, 'k')
  b.fill(20, 15, 8, 3, 'h').dots([[21, 14], [24, 14], [26, 15]], 'H').dots([[22, 15], [25, 16]], 'H')
  // 흰 테 X 쌍문
  xDoor(b, 14, 30, 20, bot - 30, 2)
  // 문 옆 작은 창
  houseWindow(b, 10, 26, 3, 5, { cross: false })
  houseWindow(b, 35, 26, 3, 5, { cross: false })
  return art(STORAGE_PAL, b.done())
}

// ── 우리 ──
const PW = 64
const PH = 64
/** 자리 위 끝(그림 16줄 = 자리 0줄) */
const SITE_Y = 16

/** 울타리 기둥: 밝은 윗면 P, 몸통 p, 오른쪽 그늘 a, 외곽선 */
function post(b: Brush, x: number, top: number, h: number): void {
  b.fill(x, top, 3, h, 'p').fill(x + 2, top + 1, 1, h - 1, 'a').fill(x, top, 3, 1, 'P').box(x - 1, top - 1, 5, h + 2, 'k')
}
/** 가로대 한 줄: 밝은 윗면과 아래 그늘 */
function rail(b: Brush, x0: number, x1: number, y: number): void {
  b.fill(x0, y, x1 - x0 + 1, 1, 'P').fill(x0, y + 1, x1 - x0 + 1, 1, 'a')
}

/** 바닥(f 바탕·F 얼룩·G 가장자리 그늘), 뒤 울타리, 옆 울타리 */
function penBack(b: Brush): Brush {
  // 바닥: 뒤 울타리 밑부터 앞 울타리 밑까지
  b.fill(2, 20, PW - 4, 42, 'f')
  for (let y = 22; y < 61; y += 4) for (let x = 4 + ((y / 4) % 3) * 3; x < 60; x += 9) b.dots([[x, y], [x + 1, y]], 'F')
  b.fill(2, 20, PW - 4, 3, 'G').fill(2, 20, 2, 42, 'G').fill(PW - 4, 20, 2, 42, 'G')
  // 뒤 울타리: 기둥 7개, 가로대 두 줄
  rail(b, 1, PW - 2, 13)
  rail(b, 1, PW - 2, 17)
  for (let x = 1; x < PW; x += 10) post(b, Math.min(x, PW - 4), 11, 10)
  // 옆 울타리: 위에서 본 가로대(세로 줄)와 짧은 기둥
  for (const x of [0, PW - 3]) {
    b.fill(x + 1, 20, 1, 40, 'P').fill(x + 2, 20, 1, 40, 'a')
    for (let y = 28; y < 56; y += 9) post(b, x, y, 6)
  }
  return b
}

/** 앞 울타리(가축 앞에 그린다): 기둥·가로대 두 줄, 자리 왼쪽 두 번째 칸에 대각 버팀 문 */
function penFront(): string[] {
  const b = paint(PW, PH)
  b.fill(1, PH - 1, PW - 2, 1, 'g')
  rail(b, 1, PW - 2, 54)
  rail(b, 1, PW - 2, 58)
  for (const x of [1, 11, 41, 51, PW - 4]) post(b, x, 51, 11)
  // 문(16~31열): 세로 판자, 위·아래 가로대, 왼쪽 아래 → 오른쪽 위 버팀대, 양옆 굵은 기둥
  b.fill(17, 53, 14, 8, 'p')
  for (let x = 19; x < 31; x += 3) b.fill(x, 53, 1, 8, 'a')
  b.fill(17, 53, 14, 1, 'P').fill(17, 59, 14, 1, 'P').fill(17, 60, 14, 1, 'a')
  line(b, 17, 59, 30, 53, 'P')
  b.box(16, 52, 16, 10, 'k')
  post(b, 14, 49, 13)
  post(b, 31, 49, 13)
  return b.done()
}

/** 울타리 색. G(바닥 그늘)는 우리마다 바닥보다 어두운 불투명 색(글자 칠은 겹치지 않고 바꿔 칠하므로 반투명이면 풀이 비친다) */
const FENCE = { k: '#3b2a1e', p: '#a8743f', P: '#d39a5a', a: '#7a5230', g: '#00000033' }

/** 닭장: 짚 바닥, 기둥 위 닭집(빨간 지붕, 둥근 출입구, 둥지 창)과 경사로, 뒤 모이통 */
const COOP_PAL = { ...FENCE, ...BASE, ...{ k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g }, f: '#d9c27a', F: '#b89c52', G: '#c2a965', r: '#c4473a', R: '#9a3329', q: '#6e231c', t: '#5a3b24', w: '#efe3c8', W: '#cdbb94', e: '#b5a37e', n: '#e8c55a', N: '#b8932f', h: '#e8c55a' }
function coop(): Art {
  const b = penBack(paint(PW, PH))
  // 닭집 그늘과 기둥
  b.fill(6, 30, 26, 3, 'G')
  for (const x of [8, 27]) b.fill(x, 24, 2, 7, 'a').box(x - 1, 24, 4, 8, 'k')
  // 경사로(문에서 오른쪽 아래 땅으로)
  for (let i = 0; i < 10; i++) b.fill(22 + i, 23 + Math.floor(i * 0.8), 3, 2, i % 3 === 0 ? 'a' : 'p').dots([[22 + i, 25 + Math.floor(i * 0.8)]], 'k')
  // 벽과 지붕
  planks(b, 6, 11, 29, 23, 3)
  roofFace(b, 1, 10, 10, 25, 3, 32, { step: 3 })
  // 둥근 출입구, 둥지 창(짚)
  b.fill(19, 16, 6, 7, 'k').fill(20, 15, 4, 1, 'k').fill(20, 17, 4, 6, 'D').fill(21, 16, 2, 1, 'D')
  b.fill(9, 15, 7, 4, 'D').box(8, 14, 9, 6, 'k').fill(9, 17, 7, 2, 'n').dots([[10, 16], [13, 16]], 'N')
  // 뒤 모이통: 윗면(모이)·앞면
  b.fill(40, 22, 18, 3, 'n').dots([[42, 22], [47, 23], [52, 22], [55, 23]], 'N')
  b.fill(40, 25, 18, 4, 'p').fill(40, 28, 18, 1, 'a').box(39, 21, 20, 9, 'k')
  b.fill(39, 30, 20, 1, 'G')
  return art(COOP_PAL, b.done())
}

/** 외양간: 흙바닥, 뒤 왼쪽 빨간 헛간(흰 테 X 문, 건초 다락), 뒤 오른쪽 건초 더미와 물통 */
const BARN_PAL = { ...FENCE, ...BASE, k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g, f: '#a98458', F: '#8a6a42', G: '#8f6d47', r: '#8f4a3a', R: '#6e3528', q: '#4f241b', t: '#efe6cc', w: '#b8433a', W: '#93342c', e: '#7d2a23', x: '#efe6cc', h: '#e8c55a', H: '#b8932f', m: '#7a8288', M: '#5a6066', l: '#5a8fc7', L: '#8fbbe5', d: '#6b4a2b' }
function barn(): Art {
  const b = penBack(paint(PW, PH))
  b.fill(3, 32, 32, 3, 'G')
  planks(b, 4, 11, 33, 31, 3)
  roofFace(b, 0, 11, 9, 28, 1, 36, { step: 3 })
  // 흰 테 X 문
  xDoor(b, 12, 17, 14, 15, 1)
  // 다락 창(건초)
  b.fill(16, 12, 6, 3, 'h').box(15, 11, 8, 5, 'x').dots([[17, 13], [20, 12]], 'H')
  // 건초 더미: 윗면·앞면·묶은 끈
  b.fill(39, 19, 13, 4, 'h').fill(39, 23, 13, 7, 'H').box(38, 18, 15, 13, 'k')
  for (const x of [42, 48]) b.fill(x, 19, 1, 11, 'd')
  b.dots([[40, 25], [44, 27], [50, 24], [46, 21]], 'h')
  b.fill(38, 31, 15, 1, 'G')
  // 물통
  b.fill(55, 23, 6, 2, 'l').dots([[56, 23]], 'L').fill(55, 25, 6, 4, 'm').fill(55, 28, 6, 1, 'M').box(54, 22, 8, 8, 'k')
  return art(BARN_PAL, b.done())
}

/** 돼지우리: 진흙 바닥과 마당 진흙탕, 뒤 왼쪽 판자 움막(짚), 뒤 오른쪽 여물통 */
const PEN_PAL = { ...FENCE, ...BASE, k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g, f: '#8a6a4a', F: '#76583c', G: '#73573b', m: '#5a4232', M: '#6e523a', r: '#9a6a3a', R: '#7a5230', q: '#5a3b24', t: '#c08a4c', w: '#a8743f', W: '#7a5230', e: '#5a3b24', h: '#d9c27a', H: '#b89c52', d: '#2a1d14', o: '#c9a56a' }
function pen(): Art {
  const b = penBack(paint(PW, PH))
  // 마당 진흙탕(땅바닥이라 가축이 지나간다)
  oval(b, 44, 46, 11, 4.5, 'm')
  oval(b, 42, 45.5, 7, 2.5, 'M')
  b.dots([[36, 45], [50, 47], [46, 44]], 'F')
  // 움막: 그늘, 기둥, 어두운 안(짚 바닥), 한쪽 경사 판자 지붕
  b.fill(3, 32, 28, 3, 'G')
  b.fill(6, 15, 22, 16, 'd').fill(6, 26, 22, 5, 'h').dots([[8, 25], [12, 26], [17, 25], [22, 26], [25, 25]], 'H')
  for (const x of [4, 27]) b.fill(x, 14, 3, 18, 'w').fill(x + 2, 14, 1, 18, 'W').box(x - 1, 14, 5, 18, 'k')
  for (let j = 0; j < 10; j++) {
    const y = 3 + j
    b.fill(2, y, 30, 1, j < 7 ? 'r' : 'R').dots([[1, y], [32, y]], 'k')
    if (j % 3 === 2) b.fill(2, y, 30, 1, 'q')
  }
  for (let x = 6; x < 32; x += 6) b.fill(x, 3, 1, 9, 'q')
  b.fill(1, 2, 32, 1, 'k').fill(1, 13, 32, 1, 'k')
  // 여물통: 윗면(여물)·앞면
  b.fill(39, 22, 18, 3, 'o').dots([[41, 23], [46, 22], [51, 23]], 'H')
  b.fill(39, 25, 18, 4, 'w').fill(39, 28, 18, 1, 'W').box(38, 21, 20, 9, 'k')
  b.fill(38, 30, 20, 1, 'G')
  return art(PEN_PAL, b.done())
}

/** 우리 마당: 가축 그림 왼쪽 위가 움직이는 범위(자리 왼쪽 위 기준, 픽셀). 위는 우리집·여물통 앞, 아래는 앞 울타리 뒤 */
export const PEN_YARD = { left: 4, top: 11, right: 4, bottom: 6 } as const
export const PEN_ART_SITE_Y = SITE_Y

export const FARM_BUILDING_ART: Readonly<Record<string, Art>> = {
  'farm-stove': stove(),
  'farm-oven': oven(),
  'farm-mill': mill(),
  'farm-dairy': dairy(),
  'farm-smoker': smoker(),
  'farm-storage': storage(),
  'farm-coop': coop(),
  'farm-barn': barn(),
  'farm-pen': pen(),
  'farm-coop-front': art(COOP_PAL, penFront()),
  'farm-barn-front': art(BARN_PAL, penFront()),
  'farm-pen-front': art(PEN_PAL, penFront()),
}
