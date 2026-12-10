// 내 농장 건물 그림(농장 그래픽 개선 2026-12-09). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명). 캔버스 내부 색은 낚시 캔버스 예외.
// 내 섬 집(houseArt.ts)처럼 앞면 벽 + 위가 보이는 지붕(3/4 시점)이고, 그림은 자리(못 걷는 칸)보다 위로 솟는다.
// 그림 아래 끝이 자리 아래 끝, 가로는 자리 가운데에 맞춘다(scene.ts 농장 소품). 맨 아래 줄은 땅 그림자.
// - 설비 5곳: 72×72(자리 3×2칸 = 48×32, 벽은 가운데 48폭 안, 처마·차양만 양옆으로 나온다)
// - 창고: 72×84(자리 3×3칸)
// - 우리 3곳: 96×96(자리 6×4칸 = 96×64, 위 32줄은 우리집 지붕). 앞 울타리는 따로 <id>-front 그림으로 가축 앞에 그린다.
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
const MW = 72
const MH = 72
/** 설비 벽은 12~59열(자리 3칸 = 48폭), 아래 테는 70줄, 71줄은 땅 그림자. 자리는 아래 32줄(2칸) */
const MX0 = 12
const MX1 = 59
const MBOT = 70

function machineBase(): Brush {
  const b = paint(MW, MH)
  b.fill(MX0 - 3, MH - 1, MX1 - MX0 + 7, 1, 'g')
  return b
}

/** 조리대: 줄무늬 차양(위가 보이는 사다리꼴)과 물결 단, 기둥 둘, 돌 조리대(윗면·앞면), 솥과 도마, 매단 국자 */
const STOVE_PAL = { ...BASE, r: '#d8483a', R: '#a8322a', c: '#f2e6cf', C: '#cfc0a2', w: '#b07a44', W: '#8b5a2b', t: '#d6d9dc', m: '#9aa0a6', M: '#6c7278', P: '#2b2b33', e: '#eef2f5', v: '#f0811e', G: '#5aa842' }
function stove(): Art {
  const b = machineBase()
  // 기둥(차양보다 먼저, 뒤 기둥은 조리대에 가린다)
  for (const x of [MX0, MX1 - 3]) b.fill(x, 21, 4, 30, 'w').fill(x + 3, 21, 1, 30, 'W').box(x - 1, 21, 6, 30, 'k')
  // 차양 윗면: 앞으로 넓어지는 사다리꼴, 세로 줄무늬 9줄
  const top = 6
  const rh = 16
  for (let j = 0; j < rh; j++) {
    const f = j / (rh - 1)
    const x0 = Math.round(17 + (5 - 17) * f)
    const x1 = Math.round(54 + (66 - 54) * f)
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / (x1 - x0 + 1)
      const stripe = Math.floor(u * 9) % 2 === 0
      b.dots([[x, top + j]], stripe ? (j > rh - 5 ? 'R' : 'r') : j > rh - 5 ? 'C' : 'c')
    }
    b.dots([[x0 - 1, top + j], [x1 + 1, top + j]], 'k')
  }
  b.fill(17, top - 1, 38, 1, 'k')
  // 물결 단: 줄무늬와 같은 색의 반원 9개
  const vy = top + rh
  for (let i = 0; i < 9; i++) {
    const x0 = 5 + Math.round((i * 62) / 9)
    const x1 = 5 + Math.round(((i + 1) * 62) / 9) - 1
    const c = i % 2 === 0 ? 'R' : 'C'
    b.fill(x0, vy, x1 - x0 + 1, 3, c).fill(x0 + 1, vy + 3, x1 - x0 - 1, 1, c)
    b.dots([[x0, vy + 3], [x1, vy + 3]], 'k').fill(x0 + 1, vy + 4, x1 - x0 - 1, 1, 'k')
  }
  b.fill(4, vy, 1, 4, 'k').fill(67, vy, 1, 4, 'k')
  // 차양 밑 매단 국자·뒤집개·냄비
  b.fill(24, vy + 4, 1, 7, 'M').fill(22, vy + 11, 5, 3, 'M').fill(23, vy + 11, 3, 1, 'm')
  b.fill(36, vy + 4, 1, 6, 'M').fill(34, vy + 10, 5, 4, 'm').box(33, vy + 10, 7, 5, 'k')
  b.fill(47, vy + 4, 1, 7, 'M').fill(45, vy + 11, 5, 4, 'm').fill(45, vy + 14, 5, 1, 'M')
  // 돌 조리대: 윗면(밝은 판)과 앞면(돌 줄눈)
  b.fill(MX0 - 2, 45, MX1 - MX0 + 5, 5, 't').fill(MX0 - 2, 49, MX1 - MX0 + 5, 1, 'm')
  b.fill(MX0 - 2, 50, MX1 - MX0 + 5, MBOT - 50, 'm')
  for (let y = 55; y < MBOT; y += 5) b.fill(MX0 - 2, y, MX1 - MX0 + 5, 1, 'M')
  for (let y = 50, n = 0; y < MBOT; y += 5, n++) for (let x = MX0 + 3 + (n % 2) * 5; x < MX1 + 1; x += 10) b.fill(x, y, 1, 4, 'M')
  b.box(MX0 - 3, 44, MX1 - MX0 + 7, MBOT - 44 + 1, 'k')
  // 아궁이 구멍 둘(앞면)과 불빛
  for (const x of [18, 42]) {
    b.fill(x, 58, 12, 9, 'P').box(x - 1, 57, 14, 11, 'k').fill(x + 1, 64, 10, 2, 'v').dots([[x + 2, 63], [x + 6, 62], [x + 9, 63]], 'O')
  }
  // 솥(윗면 위): 검은 솥, 테, 김
  oval(b, 25.5, 41, 9, 6, 'k')
  oval(b, 25.5, 40.5, 8, 5, 'P')
  b.fill(18, 36, 16, 1, 'M').dots([[19, 37], [32, 37]], 'M').fill(20, 37, 4, 1, 'S')
  b.dots([[23, 31], [24, 30], [27, 31], [28, 28], [22, 28], [25, 27]], 'e')
  // 도마와 채소, 칼
  b.fill(39, 42, 15, 4, 'w').box(38, 41, 17, 6, 'k').fill(39, 45, 15, 1, 'W')
  b.fill(41, 42, 4, 2, 'v').dots([[45, 42]], 'G').fill(48, 42, 3, 2, 'G').dots([[49, 41]], 'G')
  b.fill(51, 43, 3, 1, 'S')
  return art(STOVE_PAL, b.done())
}

/** 오븐: 돌 기단 위 벽돌 돔(왼쪽 위 빛·오른쪽 아래 그늘), 아치 아궁이와 불, 뒤 굴뚝, 기단 안 장작, 옆 빵 판 */
const OVEN_PAL = { ...BASE, r: '#c0613f', R: '#8e4330', h: '#de8a62', q: '#6e3324', d: '#2a1a14', v: '#f08a24', m: '#a3a7ab', M: '#767c82', t: '#c8ccd0', n: '#d9b27a', N: '#8b5a2b', e: '#c9ccd0', w: '#b07a44', W: '#8b5a2b' }
function oven(): Art {
  const b = machineBase()
  // 굴뚝(돔 뒤)
  b.fill(44, 5, 7, 24, 'R').fill(44, 5, 2, 24, 'r').box(43, 5, 9, 24, 'k').fill(41, 2, 13, 4, 'M').box(41, 2, 13, 4, 'k').fill(42, 3, 11, 1, 't')
  for (let y = 9; y < 28; y += 4) b.fill(44, y, 7, 1, 'q')
  b.dots([[45, 0], [48, 1], [47, 0], [50, 0]], 'e')
  // 돌 기단: 윗면 + 앞면
  b.fill(MX0 - 3, 46, MX1 - MX0 + 7, 4, 't').fill(MX0 - 3, 50, MX1 - MX0 + 7, MBOT - 50, 'm')
  for (let y = 56; y < MBOT; y += 5) b.fill(MX0 - 3, y, MX1 - MX0 + 7, 1, 'M')
  for (let y = 50, n = 0; y < MBOT; y += 5, n++) for (let x = MX0 + (n % 2) * 5; x < MX1 + 3; x += 10) b.fill(x, y, 1, 5, 'M')
  b.box(MX0 - 4, 45, MX1 - MX0 + 9, MBOT - 45 + 1, 'k')
  // 기단 안 장작 칸
  b.fill(22, 55, 28, 12, 'd').box(21, 54, 30, 14, 'k')
  for (let i = 0; i < 5; i++) for (let row = 0; row < 3; row++) {
    const cx = 25.5 + i * 5 + (row % 2) * 2
    if (cx < 48) b.disc(cx, 58 + row * 3.5, 1.8, 'n').dots([[Math.floor(cx), Math.floor(58 + row * 3.5)]], 'N')
  }
  // 돔: 외곽 → 벽돌 → 빛·그늘 → 벽돌 줄
  oval(b, 35.5, 33, 24, 19.5, 'k')
  oval(b, 35.5, 33, 23, 18.5, 'r')
  oval(b, 41.5, 37.5, 18, 13.5, 'R')
  oval(b, 34, 31.5, 18, 13.5, 'r')
  oval(b, 27.5, 22.5, 9, 4.5, 'h')
  for (const [x, y] of [[19, 27], [28, 18], [40, 16], [49, 24], [17, 37], [52, 34], [25, 40], [46, 42], [36, 22], [43, 30], [21, 32], [32, 27], [55, 29], [38, 43]] as const) b.fill(x, y, 4, 1, 'q')
  b.fill(13, 45, 46, 1, 'k')
  // 아치 아궁이와 불
  oval(b, 35.5, 37.5, 9, 7.5, 'k')
  b.fill(26, 37, 20, 9, 'k')
  oval(b, 35.5, 38, 8, 6.5, 'd')
  b.fill(27, 37, 18, 8, 'd')
  b.fill(29, 40, 14, 5, 'v').fill(30, 39, 12, 1, 'O').dots([[31, 38], [35, 36], [39, 37], [33, 37]], 'O')
  // 오른쪽 기단 위 빵 판과 빵
  b.fill(53, 42, 12, 3, 'w').box(52, 41, 14, 5, 'k').fill(53, 44, 12, 1, 'W')
  for (const x of [54, 59]) oval(b, x + 2, 40.5, 2.5, 1.5, 'n')
  b.dots([[55, 40], [60, 40]], 'O')
  return art(OVEN_PAL, b.done())
}

/** 사료 분쇄기: 초록 지붕 판자 헛간, 왼쪽 앞에 세운 맷돌, 오른쪽 벽의 깔때기와 사료 자루 */
const MILL_PAL = { ...BASE, r: '#7f9a45', R: '#5f7834', q: '#455926', t: '#c8b27a', w: '#b07a44', W: '#8b5a2b', e: '#7a5230', m: '#a8adb2', M: '#767c82', n: '#e2cf9a', N: '#b89c5e', l: '#d8dbde' }
function mill(): Art {
  const b = machineBase()
  roofFace(b, 6, 21, 17, 54, 3, 68, { step: 3 })
  planks(b, MX0, 28, MX1, MBOT - 1)
  houseWindow(b, 17, 35, 10, 9)
  door(b, 31, 42, 16, 27)
  for (const y of [48, 61]) b.fill(32, y, 14, 1, 'k')
  // 깔때기(오른쪽 벽 위)와 아래 홈통
  for (let j = 0; j < 9; j++) {
    const k = Math.floor(j / 2)
    b.fill(51 + k, 31 + j, 15 - k * 2, 1, j === 0 ? 'l' : 'm').dots([[50 + k, 31 + j], [66 - k, 31 + j]], 'k')
  }
  b.fill(55, 40, 7, 6, 'M').box(54, 40, 9, 6, 'k')
  // 사료 자루 둘
  sack(b, 52, 54, 11, 15)
  sack(b, 63, 58, 7, 11)
  // 맷돌(앞에 세운 둥근 돌)
  b.disc(15.5, 59, 10.5, 'k').disc(15.5, 59, 9.5, 'm').disc(14, 57.5, 4.5, 'l').disc(15.5, 59, 2, 'M')
  b.dots([[9, 62], [21, 55], [12, 66], [20, 64], [8, 57]], 'M')
  return art(MILL_PAL, b.done())
}

/** 유제품 가공기: 흰 판자벽, 앞 박공의 파란 지붕(둥근 창), 문과 창, 문 옆 우유 통 둘 */
const DAIRY_PAL = { ...BASE, r: '#5585b6', R: '#3f6a98', q: '#2c4c70', t: '#f4efe4', w: '#f2ead8', W: '#d9cdb2', e: '#c2b69b', m: '#c3c8cc', M: '#868c92', l: '#eef2f5' }
function dairy(): Art {
  const b = machineBase()
  planks(b, MX0, 28, MX1, MBOT - 1, 4)
  // 앞 박공 지붕: 꼭대기 (35.5, 3)에서 처마(3~68열)까지, 띠 6칸, 안쪽은 판자 박공벽
  const top = 3
  const n = 24
  for (let j = 0; j < n; j++) {
    const half = Math.min(33, Math.floor((j + 1) * 1.4))
    const y = top + j
    b.fill(36 - half, y, half, 1, 'r').fill(36, y, half, 1, 'R')
    if (j % 4 === 3) b.fill(36 - half, y, half * 2, 1, 'q')
    const inner = half - 6
    if (inner > 0) b.fill(36 - inner, y, inner * 2, 1, (y % 4 === 3 ? 'W' : 'w'))
    if (inner > 0) b.dots([[36 - inner - 1, y], [36 + inner, y]], 'q')
    b.dots([[36 - half - 1, y], [36 + half, y]], 'k')
  }
  b.fill(35, top - 1, 2, 1, 'k')
  b.fill(2, top + n, 20, 1, 'k').fill(50, top + n, 20, 1, 'k')
  b.disc(35.5, 17.5, 5.5, 'k').disc(35.5, 17.5, 4.5, 'b').fill(35, 13, 1, 10, 'f').fill(31, 17, 10, 1, 'f').dots([[33, 15], [34, 14]], 'B')
  door(b, 17, 42, 16, 27, { window: true })
  houseWindow(b, 41, 34, 12, 10)
  // 우유 통 둘: 몸통·테·뚜껑
  for (const x of [39, 49]) {
    b.fill(x, 56, 8, 13, 'm').fill(x + 6, 56, 2, 13, 'M').box(x - 1, 56, 10, 14, 'k')
    b.fill(x, 60, 8, 1, 'M').fill(x, 65, 8, 1, 'M').fill(x + 1, 53, 6, 3, 'l').box(x, 52, 8, 4, 'k')
  }
  return art(DAIRY_PAL, b.done())
}

/** 훈제기: 검은 판자 훈제실, 돌 굴뚝과 연기, 문틈 불빛, 왼쪽 장작더미와 매단 고기 */
const SMOKER_PAL = { ...BASE, r: '#4a4440', R: '#34302d', q: '#24211f', t: '#6a625b', w: '#55453a', W: '#3a2f27', e: '#2e251f', c: '#8f949a', C: '#6c7278', v: '#f08a24', n: '#d9b27a', N: '#8b5a2b', l: '#c9ccd0', L: '#9ea3a8', h: '#b5523b', H: '#7d3a2c' }
function smoker(): Art {
  const b = machineBase()
  stack(b, 44, 8, 3, 18)
  b.dots([[45, 0], [48, 0], [50, 1], [43, 1], [47, 1]], 'l').dots([[46, 1], [51, 0]], 'L')
  roofFace(b, 9, 18, 18, 53, 6, 65, { step: 3 })
  planks(b, MX0 + 3, 28, MX1 - 3, MBOT - 1, 4)
  door(b, 27, 39, 18, 30)
  b.fill(28, 68, 16, 1, 'v').fill(43, 52, 1, 5, 'v')
  b.fill(36, 31, 1, 5, 'k').fill(33, 33, 7, 1, 'k')
  // 처마 밑 매단 고기 둘(오른쪽)
  for (const x of [50, 54]) b.fill(x, 30, 1, 3, 'k').fill(x - 1, 33, 3, 6, 'h').fill(x + 1, 34, 1, 5, 'H').box(x - 2, 33, 5, 7, 'k')
  // 장작더미(왼쪽 앞)
  b.fill(MX0 - 3, 54, 16, 15, 'N').box(MX0 - 4, 54, 18, 16, 'k')
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
    const cx = MX0 - 0.5 + i * 4 + (row % 2) * 1.5
    if (cx < MX0 + 12) b.disc(cx, 57 + row * 3.5, 1.7, 'n').dots([[Math.floor(cx), Math.floor(57 + row * 3.5)]], 'N')
  }
  return art(SMOKER_PAL, b.done())
}

/** 창고: 빨간 판자 헛간(자리 3×3칸), 앞 박공(흰 테두리·건초 다락문), 흰 X 쌍문, 문 옆 창과 건초·통 */
const STORAGE_PAL = { ...BASE, r: '#c4473a', R: '#9a3329', q: '#6e231c', t: '#efe6cc', w: '#b8433a', W: '#93342c', e: '#7d2a23', x: '#efe6cc', X: '#cfc3a2', h: '#e8c55a', H: '#b8932f', d: '#6b4a2b', n: '#a8743f', N: '#7a5230' }
function storage(): Art {
  const W = 72
  const H = 84
  const bot = H - 2
  const b = paint(W, H)
  b.fill(MX0 - 3, H - 1, MX1 - MX0 + 7, 1, 'g')
  planks(b, MX0, 31, MX1, bot - 1, 4)
  // 앞 박공 지붕(흰 테), 처마 3~68열
  const top = 3
  const n = 27
  for (let j = 0; j < n; j++) {
    const half = Math.min(33, Math.floor((j + 1) * 1.25))
    const y = top + j
    b.fill(36 - half, y, half, 1, 'r').fill(36, y, half, 1, 'R')
    for (let x = 36 - half + 2; x < 36 + half - 2; x += 3) if ((y + x) % 4 === 0) b.dots([[x, y]], 'q')
    const inner = half - 6
    if (inner > 0) {
      b.fill(36 - inner, y, inner * 2, 1, y % 4 === 3 ? 'W' : 'w')
      b.dots([[36 - inner - 1, y], [36 + inner, y]], 'x')
    }
    b.dots([[36 - half - 1, y], [36 + half, y]], 'k')
  }
  b.fill(35, top - 1, 2, 1, 'k')
  b.fill(2, top + n, 21, 1, 'k').fill(49, top + n, 21, 1, 'k')
  // 건초 다락문
  b.fill(30, 16, 12, 11, 'd').box(29, 15, 14, 13, 'x').box(28, 14, 16, 15, 'k')
  b.fill(30, 22, 12, 5, 'h').dots([[31, 21], [35, 20], [39, 21], [33, 21]], 'H').dots([[32, 23], [37, 24], [40, 23]], 'H')
  // 흰 테 X 쌍문
  xDoor(b, 22, 47, 28, bot - 47, 2)
  // 문 옆 작은 창
  houseWindow(b, 15, 38, 5, 8, { cross: false })
  houseWindow(b, 52, 38, 5, 8, { cross: false })
  // 문 왼쪽 건초 더미, 오른쪽 나무통
  b.fill(MX0 - 2, 67, 9, 4, 'h').fill(MX0 - 2, 71, 9, 10, 'H').box(MX0 - 3, 66, 11, 16, 'k').fill(MX0 + 2, 67, 1, 14, 'd')
  b.fill(53, 68, 8, 13, 'n').fill(59, 68, 2, 13, 'N').box(52, 67, 10, 15, 'k').fill(53, 71, 8, 1, 'S').fill(53, 77, 8, 1, 'S')
  return art(STORAGE_PAL, b.done())
}

// ── 우리 ──
const PW = 96
const PH = 96
/** 자리 위 끝(그림 32줄 = 자리 0줄). 자리는 6×4칸 = 96×64 */
const SITE_Y = 32

/** 울타리 기둥: 밝은 윗면 P, 몸통 p, 오른쪽 그늘 a, 외곽선 */
function post(b: Brush, x: number, top: number, h: number): void {
  b.fill(x, top, 4, h, 'p').fill(x + 3, top + 1, 1, h - 1, 'a').fill(x, top, 4, 1, 'P').box(x - 1, top - 1, 6, h + 2, 'k')
}
/** 가로대 한 줄: 밝은 윗면, 몸통, 아래 그늘 */
function rail(b: Brush, x0: number, x1: number, y: number): void {
  b.fill(x0, y, x1 - x0 + 1, 1, 'P').fill(x0, y + 1, x1 - x0 + 1, 1, 'p').fill(x0, y + 2, x1 - x0 + 1, 1, 'a')
}

/** 바닥(f 바탕·F 얼룩·G 가장자리 그늘), 뒤 울타리, 옆 울타리 */
function penBack(b: Brush): Brush {
  // 바닥: 뒤 울타리 밑부터 앞 울타리 밑까지
  b.fill(3, 30, PW - 6, 63, 'f')
  for (let y = 33; y < 92; y += 5) for (let x = 6 + ((y / 5) % 3) * 4; x < PW - 6; x += 12) b.dots([[x, y], [x + 1, y], [x + 1, y + 1]], 'F')
  b.fill(3, 30, PW - 6, 4, 'G').fill(3, 30, 3, 63, 'G').fill(PW - 6, 30, 3, 63, 'G')
  // 뒤 울타리: 기둥 7개, 가로대 두 줄
  rail(b, 1, PW - 2, 19)
  rail(b, 1, PW - 2, 25)
  for (let x = 1; x < PW; x += 15) post(b, Math.min(x, PW - 5), 16, 15)
  // 옆 울타리: 위에서 본 가로대(세로 줄)와 짧은 기둥
  for (const x of [0, PW - 4]) {
    b.fill(x + 1, 30, 1, 60, 'P').fill(x + 2, 30, 1, 60, 'p').fill(x + 3, 30, 1, 60, 'a')
    for (let y = 42; y < 84; y += 13) post(b, x, y, 8)
  }
  return b
}

/** 앞 울타리(가축 앞에 그린다): 기둥·가로대 두 줄, 자리 왼쪽 셋째 칸(고정물 앞 칸)에 대각 버팀 문 */
function penFront(): string[] {
  const b = paint(PW, PH)
  b.fill(1, PH - 1, PW - 2, 1, 'g')
  rail(b, 1, PW - 2, 81)
  rail(b, 1, PW - 2, 87)
  for (const x of [1, 14, 72, PW - 5]) post(b, x, 77, 17)
  // 문(32~55열): 세로 판자, 위·아래 가로대, 왼쪽 아래 → 오른쪽 위 버팀대, 양옆 굵은 기둥
  b.fill(34, 80, 20, 12, 'p')
  for (let x = 37; x < 53; x += 4) b.fill(x, 80, 1, 12, 'a')
  b.fill(34, 80, 20, 1, 'P').fill(34, 89, 20, 1, 'P').fill(34, 90, 20, 1, 'a')
  line(b, 34, 89, 53, 80, 'P')
  line(b, 34, 90, 53, 81, 'a')
  b.box(33, 79, 22, 14, 'k')
  post(b, 29, 74, 20)
  post(b, 55, 74, 20)
  return b.done()
}

/** 울타리 색. G(바닥 그늘)는 우리마다 바닥보다 어두운 불투명 색(글자 칠은 겹치지 않고 바꿔 칠하므로 반투명이면 풀이 비친다) */
const FENCE = { k: '#3b2a1e', p: '#a8743f', P: '#d39a5a', a: '#7a5230', g: '#00000033' }

/** 닭장: 짚 바닥, 기둥 위 닭집(빨간 지붕, 둥근 출입구, 둥지 창)과 경사로, 뒤 모이통, 물그릇 */
const COOP_PAL = { ...FENCE, ...BASE, ...{ k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g }, f: '#d9c27a', F: '#b89c52', G: '#c2a965', r: '#c4473a', R: '#9a3329', q: '#6e231c', t: '#5a3b24', w: '#efe3c8', W: '#cdbb94', e: '#b5a37e', n: '#e8c55a', N: '#b8932f', h: '#e8c55a', l: '#5a8fc7', L: '#8fbbe5', m: '#7a8288' }
function coop(): Art {
  const b = penBack(paint(PW, PH))
  // 닭집 그늘과 기둥
  b.fill(9, 45, 39, 4, 'G')
  for (const x of [12, 41]) b.fill(x, 36, 3, 10, 'a').box(x - 1, 36, 5, 11, 'k')
  // 경사로(문에서 오른쪽 아래 땅으로)
  for (let i = 0; i < 15; i++) b.fill(33 + i, 35 + Math.floor(i * 0.8), 4, 3, i % 3 === 0 ? 'a' : 'p').dots([[33 + i, 38 + Math.floor(i * 0.8)]], 'k')
  // 벽과 지붕
  planks(b, 9, 16, 44, 35, 4)
  roofFace(b, 2, 15, 15, 38, 4, 49, { step: 3 })
  // 둥근 출입구, 둥지 창(짚)
  b.fill(28, 24, 9, 11, 'k').fill(29, 23, 7, 1, 'k').fill(29, 25, 7, 10, 'D').fill(30, 24, 5, 1, 'D')
  b.fill(13, 22, 11, 6, 'D').box(12, 21, 13, 8, 'k').fill(13, 25, 11, 3, 'n').dots([[14, 24], [18, 24], [21, 24]], 'N').dots([[16, 25]], 'w')
  // 뒤 모이통: 윗면(모이)·앞면
  b.fill(60, 33, 27, 4, 'n').dots([[62, 33], [68, 34], [74, 33], [80, 34], [84, 33]], 'N')
  b.fill(60, 37, 27, 6, 'p').fill(60, 42, 27, 1, 'a').box(59, 32, 29, 12, 'k')
  b.fill(59, 44, 29, 2, 'G')
  // 물그릇(마당 오른쪽 앞)
  oval(b, 82, 62, 6, 3, 'k')
  oval(b, 82, 61.5, 5, 2, 'l')
  b.dots([[80, 61]], 'L')
  return art(COOP_PAL, b.done())
}

/** 외양간: 흙바닥, 뒤 왼쪽 빨간 헛간(흰 테 X 문, 건초 다락), 뒤 오른쪽 건초 더미와 물통 */
const BARN_PAL = { ...FENCE, ...BASE, k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g, f: '#a98458', F: '#8a6a42', G: '#8f6d47', r: '#8f4a3a', R: '#6e3528', q: '#4f241b', t: '#efe6cc', w: '#b8433a', W: '#93342c', e: '#7d2a23', x: '#efe6cc', h: '#e8c55a', H: '#b8932f', m: '#7a8288', M: '#5a6066', l: '#5a8fc7', L: '#8fbbe5', d: '#6b4a2b' }
function barn(): Art {
  const b = penBack(paint(PW, PH))
  b.fill(4, 48, 48, 4, 'G')
  planks(b, 6, 16, 50, 47, 4)
  roofFace(b, 0, 16, 13, 43, 1, 55, { step: 3 })
  // 흰 테 X 문
  xDoor(b, 18, 26, 21, 22, 1)
  // 다락 창(건초)
  b.fill(24, 18, 9, 4, 'h').box(23, 17, 11, 7, 'x').dots([[26, 19], [30, 18]], 'H')
  // 옆 작은 창
  houseWindow(b, 9, 30, 5, 6, { cross: false })
  houseWindow(b, 43, 30, 5, 6, { cross: false })
  // 건초 더미: 윗면·앞면·묶은 끈
  b.fill(58, 28, 20, 6, 'h').fill(58, 34, 20, 11, 'H').box(57, 27, 22, 19, 'k')
  for (const x of [63, 72]) b.fill(x, 28, 1, 17, 'd')
  b.dots([[60, 37], [66, 40], [75, 36], [69, 31], [61, 42]], 'h')
  b.fill(57, 46, 22, 1, 'G')
  // 물통
  b.fill(82, 34, 9, 3, 'l').dots([[83, 34], [84, 35]], 'L').fill(82, 37, 9, 6, 'm').fill(82, 42, 9, 1, 'M').box(81, 33, 11, 11, 'k')
  return art(BARN_PAL, b.done())
}

/** 돼지우리: 진흙 바닥과 마당 진흙탕, 뒤 왼쪽 판자 움막(짚), 뒤 오른쪽 여물통 */
const PEN_PAL = { ...FENCE, ...BASE, k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g, f: '#8a6a4a', F: '#76583c', G: '#73573b', m: '#5a4232', M: '#6e523a', r: '#9a6a3a', R: '#7a5230', q: '#5a3b24', t: '#c08a4c', w: '#a8743f', W: '#7a5230', e: '#5a3b24', h: '#d9c27a', H: '#b89c52', d: '#2a1d14', o: '#c9a56a' }
function pen(): Art {
  const b = penBack(paint(PW, PH))
  // 마당 진흙탕(땅바닥이라 가축이 지나간다)
  oval(b, 66, 69, 16, 7, 'm')
  oval(b, 63, 68, 10, 4, 'M')
  b.dots([[54, 68], [75, 71], [69, 66], [58, 72]], 'F')
  // 움막: 그늘, 기둥, 어두운 안(짚 바닥), 한쪽 경사 판자 지붕
  b.fill(4, 48, 42, 4, 'G')
  b.fill(9, 22, 33, 24, 'd').fill(9, 39, 33, 7, 'h').dots([[12, 38], [18, 39], [25, 38], [33, 39], [38, 38]], 'H')
  for (const x of [6, 40]) b.fill(x, 21, 4, 27, 'w').fill(x + 3, 21, 1, 27, 'W').box(x - 1, 21, 6, 27, 'k')
  for (let j = 0; j < 15; j++) {
    const y = 4 + j
    b.fill(3, y, 45, 1, j < 10 ? 'r' : 'R').dots([[2, y], [48, y]], 'k')
    if (j % 4 === 3) b.fill(3, y, 45, 1, 'q')
  }
  for (let x = 9; x < 48; x += 9) b.fill(x, 4, 1, 13, 'q')
  b.fill(2, 3, 47, 1, 'k').fill(2, 19, 47, 1, 'k')
  // 여물통: 윗면(여물)·앞면
  b.fill(58, 33, 27, 4, 'o').dots([[61, 34], [67, 33], [73, 34], [80, 33]], 'H')
  b.fill(58, 37, 27, 6, 'w').fill(58, 42, 27, 1, 'W').box(57, 32, 29, 12, 'k')
  b.fill(57, 44, 29, 2, 'G')
  return art(PEN_PAL, b.done())
}

/** 우리 마당: 가축 그림 왼쪽 위가 움직이는 범위(자리 왼쪽 위 기준, 픽셀). 위는 우리집·여물통 앞, 아래는 앞 울타리 뒤 */
export const PEN_YARD = { left: 6, top: 20, right: 6, bottom: 9 } as const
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
