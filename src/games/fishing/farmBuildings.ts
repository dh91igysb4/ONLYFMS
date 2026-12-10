// 내 농장 건물 그림(농장 그래픽 개선 2026-12-09, 실제 비례로 다시 그림 2026-12-11). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명). 캔버스 내부 색은 낚시 캔버스 예외.
// 내 섬 집(houseArt.ts)처럼 앞면 벽 + 위가 보이는 지붕(3/4 시점)이고, 그림은 자리(못 걷는 칸)보다 위로 솟는다.
// 그림 아래 끝이 자리 아래 끝, 가로는 자리 가운데에 맞춘다(scene.ts 농장 소품). 맨 아래 줄은 땅 그림자.
// - 설비 5곳: 72×72(자리 3×2칸 = 48×32, 벽은 가운데 48폭 안, 처마·차양만 양옆으로 나온다)
// - 창고: 72×84(자리 3×3칸)
// - 우리 3곳: 96×96(자리 6×4칸 = 96×64, 위 32줄은 우리집 지붕). 앞 울타리는 따로 <id>-front 그림으로 가축 앞에 그린다.
//   우리집·여물통은 뒤쪽(자리 위 16줄 안)에 두어 가축이 걷는 마당(farmArt.ts YARD)과 겹치지 않는다.
// 비례: 캐릭터(16×24)가 키 약 1.7 m이므로 1픽셀 ≈ 7 cm로 맞춘다. 문은 높이 28~30(약 2 m), 창은 10 안팎·창턱은 땅에서 13줄 위,
// 조리대·작업대 높이 13(약 0.9 m), 울타리 높이 15(약 1.05 m)·기둥 굵기 3, 판자 폭 3(약 20 cm), 지붕 기와 줄 2, 자루·통·장작은 실제 크기.
// 건물 크기(자리)는 그대로 두고, 남는 자리는 큰 물건 대신 실제 크기의 작은 물건(선반·항아리·장작·건초 뭉치·도구)으로 채운다.
import { paint, type Brush } from './brush.ts'
import { door, roofFace, window as houseWindow } from './houseArt.ts'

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

/** 선(브레즌햄): 대각 버팀·X 문·기댄 도구 */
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

/** 흰 테 X 판자 문(x, y = 안쪽 왼쪽 위, w×h, leaves 장): 판자 줄(3픽셀 폭), 테, 문짝마다 X, 경첩 */
function xDoor(b: Brush, x: number, y: number, w: number, h: number, leaves: number): void {
  b.fill(x, y, w, h, 'd')
  for (let i = x + 2; i < x + w - 1; i += 3) b.fill(i, y, 1, h, 'D')
  const lw = Math.floor(w / leaves)
  for (let l = 0; l < leaves; l++) {
    const lx = x + l * lw
    const rx = l === leaves - 1 ? x + w - 1 : lx + lw - 1
    b.box(lx, y, rx - lx + 1, h, 'x')
    b.fill(lx, y + Math.floor(h / 2), rx - lx + 1, 1, 'x')
    line(b, lx + 1, y + 1, rx - 1, y + Math.floor(h / 2) - 1, 'x')
    line(b, lx + 1, y + h - 2, rx - 1, y + Math.floor(h / 2) + 1, 'x')
  }
  b.box(x - 1, y - 1, w + 2, h + 1, 'k')
}

/** 판자 벽: x0~x1, y0~y1에 세로 판자(3픽셀 폭, 이음 줄 W), 외곽선, 처마 밑 그늘 e 두 줄, 아래 돌 띠(2줄) */
function planks(b: Brush, x0: number, y0: number, x1: number, y1: number, step = 3): void {
  b.fill(x0, y0, x1 - x0 + 1, y1 - y0 + 1, 'w')
  for (let x = x0 + step - 1; x < x1; x += step) b.fill(x, y0, 1, y1 - y0 + 1, 'W')
  // 판자 이음(가로 끊김)을 드문드문
  for (let x = x0 + 1, n = 0; x < x1; x += step, n++) b.fill(x, y0 + 7 + ((n * 11) % 17), step - 1, 1, 'W')
  b.fill(x0, y0, x1 - x0 + 1, 2, 'e')
  b.fill(x0, y1 - 1, x1 - x0 + 1, 2, 's')
  for (let x = x0 + 2; x < x1; x += 5) b.dots([[x, y1 - 1]], 'S')
  b.fill(x0 - 1, y0, 1, y1 - y0 + 2, 'k').fill(x1 + 1, y0, 1, y1 - y0 + 2, 'k').fill(x0 - 1, y1 + 1, x1 - x0 + 3, 1, 'k')
}

/** 자루(약 45×60 cm = 6×8): 묶은 목, 그늘 */
function sack(b: Brush, x: number, y: number, w = 6, h = 8): void {
  b.fill(x, y + 2, w, h - 2, 'n').fill(x + w - 2, y + 3, 2, h - 3, 'N').box(x - 1, y + 2, w + 2, h - 1, 'k')
  b.fill(x + 1, y, w - 2, 2, 'n').dots([[x + 1, y - 1], [x + w - 2, y - 1]], 'k').fill(x + 1, y + 2, w - 2, 1, 'N')
}

/** 나무통(약 60×80 cm = 8×11, 아래 끝 bot): 테 두 줄 */
function barrel(b: Brush, x: number, bot: number, w = 7, h = 10): void {
  const y = bot - h + 1
  b.fill(x, y, w, h, 'n').fill(x + w - 2, y, 2, h, 'N').box(x - 1, y - 1, w + 2, h + 1, 'k')
  b.fill(x, y + 2, w, 1, 'S').fill(x, y + h - 3, w, 1, 'S').fill(x, y, w, 1, 'N')
}

/** 장작 더미(아래 끝 bot, 장작 끝 지름 3 = 20 cm) */
function woodpile(b: Brush, x: number, bot: number, cols: number, rows: number): void {
  const h = rows * 3
  b.fill(x, bot - h + 1, cols * 3 + 1, h, 'N').box(x - 1, bot - h, cols * 3 + 3, h + 1, 'k')
  for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
    const cx = x + 1 + i * 3 + (r % 2)
    if (cx > x + cols * 3 - 1) continue
    const cy = bot - 1 - r * 3
    b.fill(cx, cy - 1, 2, 2, 'n').dots([[cx, cy - 1]], 'O')
  }
}

/** 네모 건초 뭉치(약 90×40 cm = 13×6, 왼쪽 위 x, y): 윗면·앞면·끈 두 줄 */
function bale(b: Brush, x: number, y: number, w = 13, h = 6): void {
  b.fill(x, y, w, 2, 'h').fill(x, y + 2, w, h - 2, 'H').box(x - 1, y - 1, w + 2, h + 2, 'k')
  for (const u of [Math.floor(w / 3), Math.floor((2 * w) / 3)]) b.fill(x + u, y, 1, h, 'd')
  b.dots([[x + 2, y + 3], [x + w - 3, y + 4], [x + Math.floor(w / 2), y + 3]], 'h')
}

/** 기둥(세로 각재, 폭 3): 밝은 면·그늘 면·외곽선 */
function pillar(b: Brush, x: number, top: number, bot: number): void {
  b.fill(x, top, 3, bot - top + 1, 'w').fill(x + 2, top, 1, bot - top + 1, 'W').box(x - 1, top, 5, bot - top + 2, 'k')
}

// ── 설비 ──
const MW = 72
const MH = 72
/** 설비 벽은 12~59열(자리 3칸 = 48폭), 땅은 70줄(벽 아래 테), 71줄은 땅 그림자. 자리는 아래 32줄(2칸) */
const MX0 = 12
const MX1 = 59
const MBOT = 70

function machineBase(): Brush {
  const b = paint(MW, MH)
  b.fill(MX0 - 5, MH - 1, MX1 - MX0 + 11, 1, 'g')
  return b
}

/**
 * 조리대(야외 부엌): 기와 외쪽지붕과 앞 기둥 둘, 처마 밑 뒷벽(선반·항아리·접시·매단 약초·국자걸이),
 * 높이 0.9 m 조리대(왼쪽 벽돌 화덕과 쇠 아궁이 문, 오른쪽 찬장), 화덕 위 솥·주전자와 지붕을 뚫는 연통, 도마, 옆 물통·장작
 */
const STOVE_PAL = { ...BASE, r: '#c46a46', R: '#9a4c32', q: '#7a3a26', t: '#e7d7b8', w: '#b07a44', W: '#8b5a2b', e: '#5e3d22', l: '#d9cdb2', L: '#bfae8c', m: '#9aa0a6', M: '#6c7278', P: '#2b2b33', E: '#eef2f5', v: '#f0811e', G: '#5aa842', h: '#c9a24a', n: '#b07a44', N: '#8b5a2b', j: '#5585b6', J: '#d8483a' }
function stove(): Art {
  const b = machineBase()
  // 뒷벽(처마 밑, 회벽에 나무 뼈대)
  b.fill(MX0, 34, MX1 - MX0 + 1, 24, 'l')
  b.fill(MX0, 34, MX1 - MX0 + 1, 3, 'L')
  for (const x of [MX0, 35, MX1 - 1]) b.fill(x, 34, 2, 24, 'W')
  b.fill(MX0, 46, MX1 - MX0 + 1, 1, 'W')
  // 선반 두 칸(벽 왼쪽·오른쪽)과 물건: 항아리 3×4, 접시(세운 원), 병
  for (const [x0, x1] of [[15, 33], [38, 57]] as const) {
    b.fill(x0, 43, x1 - x0 + 1, 1, 'w').fill(x0, 44, x1 - x0 + 1, 1, 'k').dots([[x0 + 1, 45], [x1 - 1, 45]], 'k')
  }
  for (const [x, c] of [[16, 'j'], [20, 'J'], [24, 'h'], [29, 'j']] as const) b.fill(x, 39, 3, 4, c).fill(x, 38, 3, 1, 'k').dots([[x + 1, 38]], 'L')
  for (const x of [40, 44]) b.disc(x + 1.5, 40.5, 2, 'k').disc(x + 1.5, 40.5, 1.2, 'E')
  b.fill(50, 39, 2, 4, 'p').fill(50, 38, 2, 1, 'k').fill(54, 40, 2, 3, 'h').dots([[54, 39], [55, 39]], 'k')
  // 국자걸이(가로 막대)와 국자·뒤집개·거품기
  b.fill(38, 48, 19, 1, 'M')
  for (const [x, h] of [[41, 6], [46, 5], [51, 6]] as const) b.fill(x, 49, 1, h, 'M')
  b.fill(40, 55, 3, 1, 'M').fill(45, 54, 3, 2, 'm').fill(50, 55, 3, 1, 'M')
  // 매단 약초 다발(처마 보에서)
  for (const x of [18, 23, 28]) b.fill(x, 37, 1, 2, 'k').fill(x - 1, 39, 3, 3, 'G').dots([[x, 42]], 'p')
  // 외쪽지붕: 기와 줄 2픽셀, 앞 처마 34줄
  roofFace(b, 9, 25, 12, 59, 5, 66, { step: 2 })
  // 앞 기둥 둘(처마 밑 ~ 땅)
  pillar(b, 7, 35, MBOT - 1)
  pillar(b, 62, 35, MBOT - 1)
  // 조리대: 윗면(밝은 돌판) 57~59줄, 앞면 60~69줄 → 땅에서 13줄(0.9 m)
  b.fill(MX0 - 1, 57, MX1 - MX0 + 3, 3, 't').fill(MX0 - 1, 59, MX1 - MX0 + 3, 1, 'L')
  b.box(MX0 - 2, 56, MX1 - MX0 + 5, 15, 'k')
  // 왼쪽 벽돌 화덕(앞면): 벽돌 3×1과 줄눈
  b.fill(MX0 - 1, 60, 23, MBOT - 60, 'c')
  for (let y = 60, n = 0; y < MBOT; y += 2, n++) {
    b.fill(MX0 - 1, y + 1, 23, 1, 'C')
    for (let x = MX0 + (n % 2) * 2; x < MX0 + 22; x += 4) b.dots([[x, y]], 'C')
  }
  b.fill(MX0 + 4, 62, 8, 5, 'P').box(MX0 + 3, 61, 10, 7, 'k').fill(MX0 + 5, 65, 6, 1, 'v').dots([[MX0 + 6, 64], [MX0 + 9, 64]], 'O').fill(MX0 + 11, 63, 1, 2, 'm')
  // 오른쪽 찬장: 문 두 짝과 손잡이
  b.fill(MX0 + 22, 60, MX1 - MX0 - 21, MBOT - 60, 'w')
  b.fill(MX0 + 22, 60, 1, MBOT - 60, 'k')
  for (const x of [MX0 + 24, MX0 + 36]) {
    b.box(x, 61, 11, 8, 'W').dots([[x + (x === MX0 + 24 ? 9 : 1), 64]], 'y')
  }
  // 화덕 위: 쇠솥(56 cm) — 테·몸통, 주전자, 김
  b.fill(15, 52, 9, 5, 'P').fill(14, 51, 11, 1, 'M').box(13, 50, 13, 7, 'k').fill(15, 53, 1, 3, 'M')
  b.dots([[17, 47], [18, 46], [20, 48], [21, 45], [19, 44]], 'E')
  b.fill(27, 53, 5, 4, 'm').fill(28, 52, 3, 1, 'm').box(26, 51, 7, 6, 'k').dots([[33, 53], [34, 52]], 'k').fill(28, 50, 3, 1, 'k')
  // 연통: 화덕 뒤에서 지붕 위로(3픽셀), 갓
  b.fill(30, 4, 3, 46, 'M').fill(30, 4, 1, 46, 'm').fill(29, 4, 1, 46, 'k').fill(33, 4, 1, 46, 'k')
  b.fill(28, 2, 7, 2, 'M').box(27, 1, 9, 4, 'k')
  // 도마와 채소, 칼
  b.fill(41, 55, 11, 2, 'w').box(40, 54, 13, 4, 'k').fill(43, 55, 3, 1, 'v').fill(47, 55, 2, 1, 'G').fill(49, 54, 3, 1, 'S')
  // 물통(오른쪽 기둥 옆)과 장작(왼쪽)
  barrel(b, 66, MBOT - 1, 5, 9)
  woodpile(b, 1, MBOT - 1, 2, 3)
  return art(STOVE_PAL, b.done())
}

/**
 * 오븐(빵 굽는 화덕): 나무 외쪽지붕 아래 돌 기단(0.9 m)과 흙 돔 화덕(지름 2 m), 아치 아궁이와 불, 지붕 위로 나간 굴뚝,
 * 기단 안 장작, 오른쪽 빵 작업대(빵·밀가루 자루), 기단에 기댄 빵 삽
 */
const OVEN_PAL = { ...BASE, r: '#8b6a48', R: '#6e5236', q: '#4f3a26', t: '#c8ccd0', T: '#e0e3e6', i: '#c98a5a', I: '#a86c44', u: '#e3a878', d: '#2a1a14', v: '#f08a24', m: '#a3a7ab', M: '#767c82', n: '#d9b27a', N: '#8b5a2b', E: '#c9ccd0', w: '#b07a44', W: '#8b5a2b', l: '#d9cdb2', L: '#bfae8c', h: '#c48a4c' }
function oven(): Art {
  const b = machineBase()
  // 뒷벽(판자)
  b.fill(MX0, 34, MX1 - MX0 + 1, 24, 'W')
  for (let x = MX0 + 2; x < MX1; x += 3) b.fill(x, 34, 1, 24, 'N')
  b.fill(MX0, 34, MX1 - MX0 + 1, 3, 'q')
  // 걸린 도구: 빵 바구니 둘
  for (const x of [48, 54]) b.fill(x, 41, 5, 3, 'h').fill(x + 1, 40, 3, 1, 'k').box(x - 1, 41, 7, 4, 'k')
  // 굴뚝(화덕 뒤 → 지붕 위)
  b.fill(24, 3, 6, 40, 'm').fill(24, 3, 2, 40, 'T')
  for (let y = 6; y < 43; y += 3) b.fill(24, y, 6, 1, 'M')
  b.box(23, 3, 8, 40, 'k').fill(22, 1, 10, 2, 'M').box(21, 0, 12, 4, 'k')
  // 외쪽지붕(나무 널)
  roofFace(b, 9, 25, 12, 59, 5, 66, { step: 2 })
  // 지붕을 뚫은 굴뚝 윗부분(지붕 위에 다시)
  b.fill(24, 4, 6, 9, 'm').fill(24, 4, 2, 9, 'T').fill(24, 7, 6, 1, 'M').fill(24, 10, 6, 1, 'M').box(23, 3, 8, 10, 'k').fill(23, 12, 8, 1, 'q')
  b.fill(22, 1, 10, 2, 'M').box(21, 0, 12, 4, 'k')
  b.dots([[25, 0], [28, 0]], 'E')
  pillar(b, 7, 35, MBOT - 1)
  pillar(b, 62, 35, MBOT - 1)
  // 돌 기단: 윗면 3줄 + 앞면(0.9 m) 돌 줄눈
  b.fill(MX0, 56, 36, 3, 'T').fill(MX0, 59, 36, MBOT - 59, 't')
  for (let y = 62; y < MBOT; y += 3) b.fill(MX0, y, 36, 1, 'M')
  for (let y = 59, n = 0; y < MBOT; y += 3, n++) for (let x = MX0 + 2 + (n % 2) * 3; x < MX0 + 36; x += 6) b.fill(x, y, 1, 3, 'M')
  b.box(MX0 - 1, 55, 38, MBOT - 55 + 1, 'k')
  // 기단 안 장작 칸
  b.fill(MX0 + 9, 61, 18, 8, 'd').box(MX0 + 8, 60, 20, 10, 'k')
  for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
    const cx = MX0 + 10 + i * 3 + (r % 2)
    b.fill(cx, 66 - r * 3, 2, 2, 'n').dots([[cx, 66 - r * 3]], 'O')
  }
  // 흙 돔(지름 30 = 2.1 m, 높이 14 = 1 m): 외곽 → 흙 → 그늘 → 빛 → 흙 결
  oval(b, 29.5, 47, 16, 10, 'k')
  oval(b, 29.5, 47, 15, 9, 'i')
  oval(b, 33, 49.5, 12, 6.5, 'I')
  oval(b, 28.5, 46, 12, 7, 'i')
  oval(b, 24.5, 41.5, 6, 2.5, 'u')
  for (const [x, y] of [[19, 46], [26, 40], [36, 42], [40, 48], [22, 51], [37, 53]] as const) b.fill(x, y, 3, 1, 'I')
  b.fill(MX0 + 1, 55, 34, 1, 'k')
  // 아치 아궁이(폭 9, 높이 7)와 불
  oval(b, 29.5, 50.5, 5, 4.5, 'k')
  b.fill(25, 50, 10, 6, 'k')
  oval(b, 29.5, 51, 4, 3.5, 'd')
  b.fill(26, 51, 8, 4, 'd')
  b.fill(27, 53, 6, 2, 'v').dots([[28, 52], [31, 52], [30, 51]], 'O')
  // 오른쪽 빵 작업대(높이 0.9 m): 상판·다리, 빵 넷, 아래 밀가루 자루 둘
  b.fill(50, 56, 12, 2, 'w').fill(50, 58, 12, 1, 'W').box(49, 55, 14, 4, 'k')
  for (const x of [50, 60]) b.fill(x, 59, 2, MBOT - 59, 'W').box(x - 1, 59, 4, MBOT - 59 + 1, 'k')
  for (const x of [51, 55, 58]) b.fill(x, 54, 3, 2, 'h').dots([[x, 53], [x + 1, 53]], 'k').dots([[x + 1, 54]], 'n')
  sack(b, 52, 62, 5, 7)
  sack(b, 57, 63, 4, 6)
  // 기댄 빵 삽(자루 1픽셀, 날 4×3)
  line(b, 5, 44, 9, 64, 'N')
  b.fill(8, 64, 4, 3, 'n').box(7, 63, 6, 5, 'k')
  return art(OVEN_PAL, b.done())
}

/** 사료 분쇄기: 초록 널 지붕 판자 헛간(문·창), 오른쪽 손잡이 맷돌 틀(깔때기·손잡이 바퀴·받는 통), 앞에 기댄 맷돌과 사료 자루 */
const MILL_PAL = { ...BASE, r: '#7f9a45', R: '#5f7834', q: '#455926', t: '#c8b27a', w: '#b07a44', W: '#8b5a2b', e: '#7a5230', m: '#a8adb2', M: '#767c82', n: '#e2cf9a', N: '#b89c5e', l: '#d8dbde', h: '#e8c55a' }
function mill(): Art {
  const b = machineBase()
  roofFace(b, 9, 20, 16, 55, 6, 65, { step: 2 })
  planks(b, MX0, 30, MX1, MBOT - 1)
  houseWindow(b, 16, 44, 10, 11)
  door(b, 30, 41, 15, 29)
  // 처마 밑 등(문 위)
  b.fill(37, 33, 1, 3, 'k').fill(36, 36, 3, 3, 'O').box(35, 35, 5, 5, 'k')
  // 문 옆 걸린 낫과 갈퀴
  b.fill(48, 40, 1, 12, 'N').fill(47, 39, 3, 1, 'S').fill(49, 40, 2, 1, 'S')
  // 손잡이 맷돌 틀(오른쪽, 벽 앞): 깔때기 → 맷돌 통 → 받는 통, 네 다리
  for (let j = 0; j < 6; j++) b.fill(54 + Math.floor(j / 2), 45 + j, 11 - Math.floor(j / 2) * 2, 1, j === 0 ? 'l' : 'm').dots([[53 + Math.floor(j / 2), 45 + j], [65 - Math.floor(j / 2), 45 + j]], 'k')
  b.fill(55, 51, 9, 5, 'M').fill(55, 51, 9, 1, 'm').box(54, 50, 11, 7, 'k')
  b.disc(66.5, 53.5, 2.5, 'k').disc(66.5, 53.5, 1.5, 'W').fill(66, 50, 1, 2, 'k')
  for (const x of [55, 62]) b.fill(x, 57, 2, MBOT - 57, 'W').box(x - 1, 57, 4, MBOT - 57 + 1, 'k')
  b.fill(57, 63, 5, 4, 'w').box(56, 62, 7, 6, 'k').fill(57, 63, 5, 1, 'h')
  // 사료 자루 셋(왼쪽 앞)
  sack(b, 3, 61)
  sack(b, 10, 62, 5, 7)
  sack(b, 6, 54, 5, 7)
  // 벽에 기댄 맷돌(지름 13 ≈ 0.9 m)
  b.disc(22.5, 63, 6.5, 'k').disc(22.5, 63, 5.5, 'm').disc(21.5, 62, 2.5, 'l').disc(22.5, 63, 1, 'M')
  b.dots([[19, 65], [25, 60], [20, 67], [26, 66]], 'M')
  return art(MILL_PAL, b.done())
}

/** 유제품 가공기: 흰 판자벽, 앞 박공의 파란 지붕(작은 둥근 환기창), 창 달린 문과 창(꽃 상자), 문 옆 우유 통 셋과 걸상 */
const DAIRY_PAL = { ...BASE, r: '#5585b6', R: '#3f6a98', q: '#2c4c70', t: '#f4efe4', w: '#f2ead8', W: '#d9cdb2', e: '#c2b69b', m: '#c3c8cc', M: '#868c92', l: '#eef2f5', n: '#b07a44', N: '#8b5a2b' }
function dairy(): Art {
  const b = machineBase()
  planks(b, MX0, 30, MX1, MBOT - 1)
  // 앞 박공 지붕: 꼭대기 (35.5, 6)에서 처마(5~66열)까지, 지붕 띠 4칸(기와 줄 2), 안쪽은 판자 박공벽
  const top = 6
  const n = 24
  for (let j = 0; j < n; j++) {
    const half = Math.min(31, Math.floor((j + 1) * 1.32))
    const y = top + j
    b.fill(36 - half, y, half, 1, 'r').fill(36, y, half, 1, 'R')
    const inner = half - 4
    if (inner > 0) {
      b.fill(36 - inner, y, inner * 2, 1, 'w')
      for (let x = 36 - inner + 2; x < 36 + inner; x += 3) b.dots([[x, y]], 'W')
      b.dots([[36 - inner - 1, y], [36 + inner, y]], 'q')
    }
    if (j % 2 === 1) b.dots([[36 - half + 1, y], [36 - half + 3, y], [36 + half - 2, y], [36 + half - 4, y]], 'q')
    b.dots([[36 - half - 1, y], [36 + half, y]], 'k')
  }
  b.fill(35, top - 1, 2, 1, 'k')
  b.fill(4, top + n, 26, 1, 'k').fill(42, top + n, 26, 1, 'k')
  b.disc(35.5, 20.5, 3.5, 'k').disc(35.5, 20.5, 2.5, 'b').fill(35, 18, 1, 6, 'f').fill(33, 20, 6, 1, 'f')
  door(b, 17, 41, 15, 29, { window: true })
  houseWindow(b, 40, 43, 10, 11, { box: true })
  // 우유 통 셋(지름 6 ≈ 40 cm, 높이 9 ≈ 60 cm)
  for (const x of [41, 48, 55]) {
    b.fill(x, 61, 5, 8, 'm').fill(x + 4, 61, 1, 8, 'M').box(x - 1, 61, 7, 9, 'k')
    b.fill(x, 64, 5, 1, 'M').fill(x + 1, 59, 3, 2, 'l').box(x, 58, 5, 4, 'k')
  }
  // 걸상(문 왼쪽)
  b.fill(4, 61, 7, 2, 'n').box(3, 60, 9, 4, 'k')
  for (const x of [4, 9]) b.fill(x, 64, 1, MBOT - 64, 'N')
  return art(DAIRY_PAL, b.done())
}

/** 훈제기: 검은 판자 훈제실, 돌 굴뚝과 연기, 낮은 문과 문틈 불빛, 처마 밑 매단 고기, 왼쪽 장작더미와 도끼 꽂힌 모탕 */
const SMOKER_PAL = { ...BASE, r: '#4a4440', R: '#34302d', q: '#24211f', t: '#6a625b', w: '#55453a', W: '#3a2f27', e: '#2e251f', c: '#8f949a', C: '#6c7278', v: '#f08a24', n: '#d9b27a', N: '#8b5a2b', l: '#c9ccd0', L: '#9ea3a8', h: '#b5523b', H: '#7d3a2c', s: '#6c7278', S: '#4f555a' }
function smoker(): Art {
  const b = machineBase()
  // 돌 굴뚝(폭 6, 돌 줄눈)
  b.fill(44, 6, 6, 26, 'c')
  for (let y = 8, n = 0; y < 32; y += 2, n++) { b.fill(44, y, 6, 1, 'C'); b.dots([[45 + (n % 2) * 2, y - 1]], 'C') }
  b.box(43, 6, 8, 26, 'k').fill(42, 4, 10, 2, 'C').box(42, 3, 10, 3, 'k')
  b.dots([[45, 1], [48, 0], [50, 2], [44, 0], [47, 2]], 'l').dots([[46, 1], [51, 0]], 'L')
  roofFace(b, 11, 18, 19, 52, 8, 63, { step: 2 })
  planks(b, MX0 + 3, 30, MX1 - 3, MBOT - 1)
  door(b, 28, 44, 14, 26)
  b.fill(29, 69, 12, 1, 'v').fill(41, 54, 1, 4, 'v')
  // 환기 틈 둘(문 위)
  for (const x of [27, 38]) b.fill(x, 36, 5, 2, 'q').box(x - 1, 35, 7, 4, 'k')
  // 처마 밑 매단 고기 둘(오른쪽, 3×5)
  for (const x of [48, 52]) b.fill(x, 32, 1, 3, 'k').fill(x - 1, 35, 3, 5, 'h').fill(x + 1, 36, 1, 4, 'H').box(x - 2, 35, 5, 6, 'k')
  // 장작더미(왼쪽 앞, 장작 지름 3)
  woodpile(b, 1, MBOT - 1, 5, 4)
  // 모탕과 도끼(오른쪽 앞)
  b.fill(55, 65, 7, 4, 'n').fill(55, 64, 7, 1, 'O').box(54, 63, 9, 7, 'k').fill(60, 65, 2, 4, 'N')
  line(b, 57, 63, 61, 55, 'N')
  b.fill(55, 61, 3, 2, 'l').box(54, 60, 5, 4, 'k')
  return art(SMOKER_PAL, b.done())
}

/** 창고: 빨간 판자 헛간(자리 3×3칸), 앞 박공(흰 테두리·건초 다락문과 도르래), 흰 X 쌍문(2.4 m), 문 옆 창과 등, 건초 뭉치·통·쇠스랑 */
const STORAGE_PAL = { ...BASE, r: '#8f4a3a', R: '#6e3528', q: '#4f241b', t: '#efe6cc', w: '#b8433a', W: '#93342c', e: '#7d2a23', x: '#efe6cc', X: '#cfc3a2', h: '#e8c55a', H: '#b8932f', d: '#6b4a2b', n: '#a8743f', N: '#7a5230' }
function storage(): Art {
  const W = 72
  const H = 84
  const bot = H - 2
  const b = paint(W, H)
  b.fill(MX0 - 5, H - 1, MX1 - MX0 + 11, 1, 'g')
  planks(b, MX0, 33, MX1, bot - 1)
  // 앞 박공 지붕(흰 테), 처마 4~67열, 기와 줄 2
  const top = 4
  const n = 28
  for (let j = 0; j < n; j++) {
    const half = Math.min(32, Math.floor((j + 1) * 1.2))
    const y = top + j
    b.fill(36 - half, y, half, 1, 'r').fill(36, y, half, 1, 'R')
    if (j % 2 === 1) for (let x = 36 - half + 1; x < 36 + half - 1; x++) if (x < 36 - half + 4 || x > 36 + half - 5) b.dots([[x, y]], 'q')
    const inner = half - 4
    if (inner > 0) {
      b.fill(36 - inner, y, inner * 2, 1, 'w')
      for (let x = 36 - inner + 2; x < 36 + inner; x += 3) b.dots([[x, y]], 'W')
      b.dots([[36 - inner - 1, y], [36 + inner, y]], 'x')
    }
    b.dots([[36 - half - 1, y], [36 + half, y]], 'k')
  }
  b.fill(35, top - 1, 2, 1, 'k')
  b.fill(3, top + n, 21, 1, 'k').fill(48, top + n, 21, 1, 'k')
  // 도르래 보와 건초 다락문(10×10)
  b.fill(35, 9, 2, 5, 'd').fill(33, 9, 6, 1, 'k').fill(36, 14, 1, 4, 'k')
  b.fill(31, 19, 10, 10, 'd').box(30, 18, 12, 12, 'x').box(29, 17, 14, 14, 'k')
  b.fill(31, 25, 10, 4, 'h').dots([[32, 24], [35, 23], [38, 24]], 'H').dots([[33, 26], [37, 27]], 'H')
  // 흰 테 X 쌍문(폭 26, 높이 34 ≈ 2.4 m)
  xDoor(b, 23, bot - 34, 26, 34, 2)
  // 문 옆 창(6×8)과 문 위 등
  houseWindow(b, 15, 46, 6, 8, { cross: false })
  houseWindow(b, 51, 46, 6, 8, { cross: false })
  b.fill(36, bot - 39, 1, 2, 'k').fill(35, bot - 37, 3, 2, 'O').box(34, bot - 38, 5, 4, 'k')
  // 문 왼쪽 건초 뭉치(두 단), 기댄 쇠스랑
  bale(b, 4, bot - 12)
  bale(b, 8, bot - 5, 12, 5)
  bale(b, 6, bot - 19, 11, 5)
  line(b, 21, bot - 24, 19, bot - 1, 'N')
  b.fill(19, bot - 27, 5, 1, 'S').dots([[19, bot - 28], [21, bot - 28], [23, bot - 28]], 'S')
  // 오른쪽 나무통 둘
  barrel(b, 52, bot - 1, 6, 9)
  barrel(b, 60, bot - 1, 6, 9)
  return art(STORAGE_PAL, b.done())
}

// ── 우리 ──
const PW = 96
const PH = 96
/** 자리 위 끝(그림 32줄 = 자리 0줄). 자리는 6×4칸 = 96×64 */
const SITE_Y = 32

/** 울타리 기둥(폭 3 ≈ 20 cm): 밝은 윗면 P, 몸통 p, 오른쪽 그늘 a, 외곽선 */
function post(b: Brush, x: number, top: number, h: number): void {
  b.fill(x, top, 3, h, 'p').fill(x + 2, top + 1, 1, h - 1, 'a').fill(x, top, 3, 1, 'P').box(x - 1, top - 1, 5, h + 2, 'k')
}
/** 가로대 한 줄(두께 2 ≈ 14 cm): 밝은 윗면, 아래 그늘, 위아래 외곽선 */
function rail(b: Brush, x0: number, x1: number, y: number): void {
  b.fill(x0, y - 1, x1 - x0 + 1, 1, 'k').fill(x0, y, x1 - x0 + 1, 1, 'P').fill(x0, y + 1, x1 - x0 + 1, 1, 'a').fill(x0, y + 2, x1 - x0 + 1, 1, 'k')
}

/** 바닥(f 바탕·F 얼룩·G 가장자리 그늘), 뒤 울타리(높이 15, 기둥 16픽셀 간격), 옆 울타리 */
function penBack(b: Brush): Brush {
  b.fill(3, 30, PW - 6, 63, 'f')
  for (let y = 33; y < 92; y += 4) for (let x = 5 + ((y / 4) % 3) * 3; x < PW - 6; x += 9) b.dots([[x, y], [x + 1, y]], 'F')
  b.fill(3, 30, PW - 6, 3, 'G').fill(3, 30, 2, 63, 'G').fill(PW - 5, 30, 2, 63, 'G')
  rail(b, 1, PW - 2, 18)
  rail(b, 1, PW - 2, 24)
  for (let x = 1; x < PW; x += 16) post(b, Math.min(x, PW - 4), 15, 16)
  post(b, PW - 4, 15, 16)
  // 옆 울타리: 위에서 본 가로대(세로 줄 2픽셀)와 짧은 기둥(13픽셀 간격)
  for (const x of [0, PW - 3]) {
    b.fill(x, 30, 1, 60, 'k').fill(x + 1, 30, 1, 60, 'P').fill(x + 2, 30, 1, 60, 'a').fill(x + 3, 30, 1, 60, 'k')
    for (let y = 40; y < 86; y += 13) post(b, x, y, 7)
  }
  return b
}

/** 앞 울타리(가축 앞에 그린다): 기둥(16픽셀 간격)·가로대 두 줄, 가운데에 폭 20(1.4 m) 대각 버팀 문과 빗장 */
function penFront(): string[] {
  const b = paint(PW, PH)
  b.fill(1, PH - 1, PW - 2, 1, 'g')
  rail(b, 1, 31, 81)
  rail(b, 1, 31, 87)
  rail(b, 57, PW - 2, 81)
  rail(b, 57, PW - 2, 87)
  for (const x of [1, 17, 61, 77, PW - 4]) post(b, x, 78, 16)
  // 문(35~54열): 가로대 셋, 세로 살 1픽셀(4픽셀 간격), 왼쪽 아래 → 오른쪽 위 버팀대, 빗장
  for (const y of [80, 85, 90]) b.fill(35, y, 20, 1, 'P').fill(35, y + 1, 20, 1, 'a')
  for (let x = 38; x < 54; x += 4) b.fill(x, 80, 1, 12, 'p')
  line(b, 35, 90, 54, 80, 'P')
  line(b, 35, 91, 54, 81, 'a')
  b.box(34, 79, 22, 14, 'k')
  b.fill(53, 84, 4, 2, 'S').box(52, 83, 6, 4, 'k')
  post(b, 31, 76, 18)
  post(b, 57, 76, 18)
  return b.done()
}

/** 울타리 색. G(바닥 그늘)는 우리마다 바닥보다 어두운 불투명 색(글자 칠은 겹치지 않고 바꿔 칠하므로 반투명이면 풀이 비친다) */
const FENCE = { k: '#3b2a1e', p: '#a8743f', P: '#d39a5a', a: '#7a5230', g: '#00000033' }

/** 닭장: 짚 바닥, 다리(40 cm) 위 닭집(폭 2 m, 빨간 지붕), 작은 출입구(35×45 cm)와 살 붙은 경사로, 옆에 붙은 둥지 상자, 망 창, 매단 모이통과 물그릇 */
const COOP_PAL = { ...FENCE, ...BASE, k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g, f: '#d9c27a', F: '#b89c52', G: '#c2a965', r: '#c4473a', R: '#9a3329', q: '#6e231c', t: '#efe6cc', w: '#efe3c8', W: '#cdbb94', e: '#b5a37e', n: '#e8c55a', N: '#b8932f', h: '#e8c55a', l: '#5a8fc7', L: '#8fbbe5', m: '#9aa0a6', M: '#6c7278', s: '#b3b7ba', S: '#80868b' }
function coop(): Art {
  const b = penBack(paint(PW, PH))
  // 닭집 그늘과 다리(6줄 ≈ 40 cm)
  b.fill(10, 45, 36, 3, 'G')
  for (const x of [13, 40]) b.fill(x, 38, 2, 8, 'a').box(x - 1, 38, 4, 9, 'k')
  // 벽(판자)과 지붕
  planks(b, 11, 19, 43, 38)
  roofFace(b, 4, 16, 16, 38, 6, 48, { step: 2 })
  // 둥지 상자(오른쪽 벽에 붙음): 앞면·경첩 뚜껑
  b.fill(44, 26, 7, 9, 'W').fill(44, 26, 7, 1, 'w').box(43, 24, 9, 12, 'k').fill(44, 24, 7, 2, 'R').fill(44, 30, 7, 1, 'e')
  // 망 창(5×4)과 작은 출입구(5×7), 살 붙은 경사로(출입구 → 땅)
  b.fill(16, 25, 6, 5, 'D').box(15, 24, 8, 7, 'k')
  for (let x = 17; x < 22; x += 2) b.fill(x, 25, 1, 5, 'm')
  b.fill(16, 27, 6, 1, 'm')
  b.fill(29, 30, 5, 7, 'D').box(28, 29, 7, 9, 'k').fill(29, 29, 5, 1, 'k')
  for (let i = 0; i < 10; i++) b.fill(29 + i, 37 + Math.floor(i * 0.9), 3, 2, 'p').dots([[29 + i, 39 + Math.floor(i * 0.9)]], 'k')
  for (let i = 1; i < 10; i += 3) b.dots([[30 + i, 36 + Math.floor(i * 0.9)]], 'a')
  // 매단 모이통(뒤 울타리 기둥 앞, 원통 4×7)과 모이 접시
  b.fill(61, 27, 1, 4, 'k').fill(59, 31, 5, 7, 'm').fill(62, 31, 1, 7, 'M').box(58, 30, 7, 9, 'k')
  b.fill(56, 39, 11, 2, 'n').box(55, 38, 13, 4, 'k').dots([[57, 39], [61, 39], [64, 39]], 'N')
  // 물그릇(종 모양, 지름 8)
  b.fill(74, 35, 5, 5, 'l').fill(77, 35, 2, 5, 'L').box(73, 34, 7, 7, 'k')
  oval(b, 76, 41.5, 5, 1.5, 'k')
  b.fill(72, 41, 9, 1, 'm')
  // 짚 흩뿌림
  for (const [x, y] of [[20, 52], [44, 60], [66, 50], [80, 64], [30, 70], [58, 74], [12, 66]] as const) b.fill(x, y, 3, 1, 'N')
  return art(COOP_PAL, b.done())
}

/** 외양간: 흙바닥, 뒤 왼쪽 빨간 헛간(위아래로 나뉜 문 2 m, 작은 창, 건초 다락문), 뒤 오른쪽 건초 뭉치 단과 물통(급수조) */
const BARN_PAL = { ...FENCE, ...BASE, k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g, f: '#a98458', F: '#8a6a42', G: '#8f6d47', r: '#8f4a3a', R: '#6e3528', q: '#4f241b', t: '#efe6cc', w: '#b8433a', W: '#93342c', e: '#7d2a23', x: '#efe6cc', X: '#cfc3a2', h: '#e8c55a', H: '#b8932f', m: '#9aa0a6', M: '#6c7278', l: '#5a8fc7', L: '#8fbbe5', d: '#6b4a2b', s: '#9a8a78', S: '#6e6050' }
function barn(): Art {
  const b = penBack(paint(PW, PH))
  b.fill(4, 49, 50, 3, 'G')
  planks(b, 6, 18, 51, 48)
  roofFace(b, 1, 18, 13, 44, 1, 56, { step: 2 })
  // 위아래로 나뉜 문(폭 16, 높이 28): 위 칸 열림(안이 어둡다), 아래 칸 X
  b.fill(22, 21, 16, 13, 'D').fill(23, 22, 14, 3, 'h').box(21, 20, 18, 14, 'k')
  xDoor(b, 22, 34, 16, 14, 1)
  b.box(21, 20, 18, 29, 'k')
  b.fill(20, 21, 1, 3, 'x').fill(20, 26, 1, 3, 'x')
  // 작은 창(5×4) 둘, 다락 환기 판
  houseWindow(b, 10, 27, 6, 5, { cross: false })
  houseWindow(b, 43, 27, 6, 5, { cross: false })
  // 건초 뭉치 단(뒤 오른쪽): 두 단 셋
  bale(b, 58, 35)
  bale(b, 72, 35)
  bale(b, 65, 28)
  // 급수조(돌, 18×6)
  b.fill(80, 43, 12, 2, 'l').dots([[82, 43], [86, 44]], 'L').fill(80, 45, 12, 4, 's').fill(80, 48, 12, 1, 'S').box(79, 42, 14, 8, 'k')
  b.fill(79, 50, 14, 1, 'G')
  // 쇠스랑(헛간 벽에 기댐)
  line(b, 54, 26, 53, 47, 'd')
  b.fill(52, 24, 4, 1, 'S').dots([[52, 23], [55, 23]], 'S')
  return art(BARN_PAL, b.done())
}

/** 돼지우리: 진흙 바닥과 마당 진흙탕, 뒤 왼쪽 판자 움막(짚 바닥, 경사 판자 지붕), 뒤 오른쪽 여물통(1.4 m)과 물통 */
const PEN_PAL = { ...FENCE, ...BASE, k: FENCE.k, p: FENCE.p, P: FENCE.P, g: FENCE.g, f: '#8a6a4a', F: '#76583c', G: '#73573b', m: '#5a4232', M: '#6e523a', r: '#9a6a3a', R: '#7a5230', q: '#5a3b24', t: '#c08a4c', w: '#a8743f', W: '#7a5230', e: '#5a3b24', h: '#d9c27a', H: '#b89c52', d: '#2a1d14', o: '#c9a56a', l: '#5a8fc7', L: '#8fbbe5', s: '#9aa0a6', S: '#6c7278' }
function pen(): Art {
  const b = penBack(paint(PW, PH))
  // 마당 진흙탕(땅바닥이라 가축이 지나간다)
  oval(b, 66, 69, 15, 6, 'm')
  oval(b, 63, 68, 9, 3, 'M')
  b.dots([[54, 68], [75, 71], [69, 66], [58, 72]], 'F')
  // 움막: 그늘, 기둥(폭 3), 어두운 안(짚 바닥), 판자 뒷벽, 한쪽 경사 판자 지붕(널 폭 3)
  b.fill(4, 47, 44, 3, 'G')
  b.fill(9, 24, 33, 22, 'd')
  for (let x = 11; x < 42; x += 3) b.fill(x, 24, 1, 12, 'e')
  b.fill(9, 38, 33, 8, 'h').dots([[12, 38], [18, 39], [25, 38], [33, 39], [38, 38], [15, 41], [29, 42]], 'H')
  pillar(b, 6, 22, 46)
  pillar(b, 41, 22, 46)
  for (let j = 0; j < 16; j++) {
    const y = 5 + j
    b.fill(3, y, 46, 1, j < 12 ? 'r' : 'R').dots([[2, y], [49, y]], 'k')
  }
  for (let x = 6; x < 49; x += 3) b.fill(x, 5, 1, 14, 'q')
  for (const y of [9, 15]) b.fill(3, y, 46, 1, 'q')
  b.fill(2, 4, 48, 1, 'k').fill(2, 21, 48, 1, 'k')
  // 여물통(20×5): 윗면(여물)·앞면
  b.fill(58, 35, 20, 3, 'o').dots([[60, 35], [65, 36], [70, 35], [75, 36]], 'H')
  b.fill(58, 38, 20, 4, 'w').fill(58, 41, 20, 1, 'W').box(57, 34, 22, 9, 'k')
  b.fill(57, 43, 22, 2, 'G')
  // 물통(쇠, 6×6)
  b.fill(83, 36, 6, 2, 'l').fill(83, 38, 6, 4, 's').fill(87, 38, 2, 4, 'S').box(82, 35, 8, 8, 'k')
  return art(PEN_PAL, b.done())
}

/** 우리 마당: 가축 그림 왼쪽 위가 움직이는 범위(자리 왼쪽 위 기준, 픽셀)를 16×16 그림 기준으로 적는다. 위는 우리집·여물통 앞, 아래는 앞 울타리 뒤.
 * 크기가 다른 가축은 발(그림 아래 끝)이 같은 범위(top + 16 ~ 자리 높이 − bottom)에 오게 farmArt.ts가 옮긴다 */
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
