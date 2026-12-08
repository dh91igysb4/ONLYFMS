// 내 섬 집 그림(내 섬 설계 C §5, 집 디자인 개선 2026-12-08). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명).
// 캔버스 내부 색은 낚시 캔버스 예외.
// 외관 4단계(오두막 → 시골집 → 박공집 → 저택)는 48칸 폭이고 건물 3×2칸 왼쪽 아래에 맞춰 그린다(scene.ts drawStatic).
// 아래 32줄의 불투명 픽셀이 걷기를 막으므로(shore.ts buildingMask) 벽 폭은 옛 그림과 같게 둔다:
// 오두막 6~41, 시골집 4~43, 박공집·저택 2~45열. 문은 둘째 칸(16~31열) 안, 맨 아래 줄은 땅 그림자.
// 단계마다 실루엣이 다르다: 통나무 오두막(초가 박공) → 반목조 시골집(기와·벽돌 굴뚝) →
// 앞 박공과 현관 지붕이 있는 판자벽 집 → 모임지붕·지붕창·2층·기둥 현관의 저택.
// 집 안 타일(16×16): 바닥, 위 벽 두 줄(윗단 벽지+몰딩, 아랫단 벽지+징두리 판자+걸레받이), 옆·아래 벽 윗면과 모서리, 문 앞 깔개,
// 위·왼쪽 벽 밑 바닥 그늘. 어느 칸에 어느 타일을 쓰는지는 homeTiles.ts가 정한다. 침대는 머리판·베개·이불이 칸을 채운다.
import { paint, type Brush } from './farmArt.ts'

type Art = { w: number; h: number; rows: string[]; palette: Record<string, string> }
const art = (palette: Record<string, string>, rows: string[]): Art => ({ w: rows[0].length, h: rows.length, rows, palette })

const W = 48

/** 외관 공용 색(단계마다 지붕·벽 색만 덮어쓴다) */
const BASE: Record<string, string> = {
  k: '#3b2a1e', // 외곽선
  g: '#00000033', // 땅 그림자
  e: '#00000040', // 처마 밑 그늘(벽 위에 겹친다)
  b: '#7fb8d8', // 유리
  B: '#cdeaf7', // 유리 빛
  f: '#f4efe4', // 창틀
  F: '#c9bfae', // 창틀 그늘
  d: '#7a5233', // 문
  D: '#5a3b24', // 문 그늘·판자 줄
  y: '#e8c55a', // 손잡이·등불
  s: '#b3b7ba', // 돌
  S: '#80868b', // 돌 그늘
  c: '#a8503c', // 벽돌
  C: '#7d3a2c', // 벽돌 줄
  p: '#5f8f4a', // 화분 잎
  o: '#e2735a', // 꽃
  O: '#f2c94c', // 꽃 2
}

type Pal = Record<string, string>

/**
 * 박공지붕: 꼭대기 (cx, top)에서 rh줄 내려오며 양쪽으로 1칸씩 넓어진다. 왼쪽 면은 r, 오른쪽 면은 R,
 * 3줄마다 엇갈린 줄눈 q, 바깥 테 k, 맨 아래 줄은 처마 판 t. 마지막 줄 반폭 = w0/2 + rh - 1
 */
function gable(b: Brush, cx: number, top: number, rh: number, w0: number, rowStep = 3): void {
  for (let j = 0; j < rh; j++) {
    const half = Math.floor(w0 / 2) + j
    const y = top + j
    b.fill(cx - half, y, half, 1, 'r').fill(cx, y, half, 1, 'R')
    if (j > 0 && j % rowStep === 0 && j < rh - 1) {
      b.fill(cx - half, y, half * 2, 1, 'q')
      const off = (j / rowStep) % 2 === 0 ? 0 : 2
      for (let x = cx - half + off; x < cx + half; x += 4) b.dots([[x, y + 1]], 'q')
    }
    b.dots([[cx - half - 1, y], [cx + half, y]], 'k')
  }
  const half = Math.floor(w0 / 2) + rh - 1
  b.fill(cx - half - 1, top + rh - 1, half * 2 + 2, 1, 't').dots([[cx - half - 1, top + rh - 1], [cx + half, top + rh - 1]], 'k')
  b.fill(cx - half, top + rh, half * 2, 1, 'k')
}

/** 박공지붕(꼭대기 cx, top, w0 = 2) 오른쪽·왼쪽 면에서 열 i의 지붕 윗줄 */
const roofLine = (i: number, cx: number, top: number) => top + (i >= cx ? i - cx : cx - 1 - i)

/** 지붕 면 위의 굴뚝: 지붕을 칠한 뒤 그린다. 열마다 지붕 윗줄까지 내려와 밑이 경사에 묻힌다 */
function chimney(b: Brush, x: number, w: number, top: number, roofCx: number, roofTop: number): void {
  for (let i = x - 1; i <= x + w; i++) {
    const end = roofLine(i, roofCx, roofTop)
    const edge = i === x - 1 || i === x + w
    for (let y = top; y <= end; y++) b.dots([[i, y]], edge ? 'k' : (y - top) % 3 === 2 ? 'C' : 'c')
  }
  b.fill(x - 1, top - 2, w + 2, 2, 'k').fill(x, top - 1, w, 1, 'S')
}

/** 창: 바깥 테 k, 창틀 f, 유리 b와 빛 B, 십자 창살, 아래 창턱 */
function window(b: Brush, x: number, y: number, w: number, h: number, opts: { shutters?: string; box?: boolean; cross?: boolean } = {}): void {
  b.fill(x, y, w, h, 'f').box(x, y, w, h, 'k')
  b.fill(x + 1, y + 1, w - 2, h - 2, 'b')
  b.dots([[x + 1, y + 1], [x + 2, y + 1], [x + 1, y + 2]], 'B')
  if (opts.cross !== false) {
    b.fill(x + Math.floor(w / 2), y + 1, 1, h - 2, 'f')
    if (h >= 6) b.fill(x + 1, y + Math.floor(h / 2), w - 2, 1, 'f')
  }
  b.fill(x - 1, y + h, w + 2, 1, 'F').fill(x - 1, y + h + 1, w + 2, 1, 'k')
  if (opts.shutters) {
    b.fill(x - 3, y, 2, h, opts.shutters).box(x - 3, y, 2, h, 'k')
    b.fill(x + w + 1, y, 2, h, opts.shutters).box(x + w + 1, y, 2, h, 'k')
  }
  if (opts.box) {
    b.fill(x - 1, y + h + 1, w + 2, 2, 'D').box(x - 1, y + h + 1, w + 2, 2, 'k')
    for (let i = x; i < x + w; i += 2) b.dots([[i, y + h]], i % 4 === x % 4 ? 'o' : 'O')
    for (let i = x + 1; i < x + w; i += 2) b.dots([[i, y + h]], 'p')
  }
}

/** 판자 문(x, y = 왼쪽 위, 테 포함): 세로 판자 줄, 손잡이, 문턱 */
function door(b: Brush, x: number, y: number, w: number, h: number, opts: { arch?: boolean; window?: boolean } = {}): void {
  b.fill(x, y, w, h, 'd').box(x, y, w, h + 1, 'k')
  for (let i = x + 2; i < x + w - 1; i += 2) b.fill(i, y + 1, 1, h - 1, 'D')
  if (opts.arch) b.dots([[x, y], [x + w - 1, y], [x + 1, y], [x + w - 2, y]], '_').dots([[x + 1, y + 1], [x + w - 2, y + 1]], 'k').fill(x + 2, y, w - 4, 1, 'k')
  if (opts.window) b.fill(x + 2, y + 2, w - 4, 3, 'b').box(x + 2, y + 2, w - 4, 3, 'k').dots([[x + 3, y + 3]], 'B')
  b.fill(x + w - 3, y + Math.floor(h / 2) + 1, 1, 1, 'y')
}

/** 땅 그림자(맨 아래 줄)와 벽 밑 테 */
function ground(b: Brush, x0: number, x1: number, bottom: number): void {
  b.fill(x0 - 1, bottom, x1 - x0 + 3, 1, 'g')
}

/** '_'(아치 문 모서리 등 비우는 표시)를 투명으로 */
function finish(rows: string[]): string[] {
  return rows.map((r) => r.replaceAll('_', '.'))
}

// ── 1단계 오두막: 통나무 벽, 볏짚 박공, 작은 창 하나와 판자 문, 문 옆 등불·장작 ──
const HUT_PAL: Pal = { ...BASE, r: '#c9a25a', R: '#a9843f', q: '#8f6d33', t: '#7a5a2e', w: '#a8743f', W: '#7f5428', l: '#c48c52', n: '#d9b27a' }
function hut(): Art {
  const H = 40
  const bottom = H - 1
  const wy = 22 // 벽 윗줄
  const draw = (b: Brush) => {
    ground(b, 6, 41, bottom)
    // 통나무 벽: 3줄마다 통나무 하나(밝은 윗면 l, 몸통 w, 아래 그늘 W)
    b.fill(6, wy, 36, bottom - wy, 'w')
    for (let y = wy; y < bottom - 1; y += 3) b.fill(6, y, 36, 1, 'l').fill(6, y + 2, 36, 1, 'W')
    // 모서리 통나무 끝(나이테)
    for (let y = wy; y < bottom - 1; y += 3) {
      b.fill(5, y, 3, 3, 'n').box(5, y, 3, 3, 'k')
      b.fill(40, y, 3, 3, 'n').box(40, y, 3, 3, 'k')
    }
    b.fill(6, bottom - 1, 36, 1, 'k')
    // 처마 밑 그늘
    b.fill(8, wy, 32, 2, 'e')
    window(b, 10, 26, 7, 6)
    door(b, 20, 27, 8, 11)
    // 문 옆 등불, 오른쪽 장작더미
    b.fill(29, 26, 1, 2, 'k').fill(29, 28, 2, 3, 'y').box(29, 28, 2, 3, 'k')
    b.fill(32, 33, 7, 5, 'n').box(32, 33, 7, 5, 'k')
    b.dots([[34, 35], [36, 35], [33, 34], [37, 36]], 'W')
    // 볏짚 박공: 꼭대기 2줄 꼭지(묶은 짚)
    gable(b, 24, 2, 20, 2, 3)
    b.fill(22, 0, 4, 2, 't').box(22, 0, 4, 2, 'k')
  }
  const b = paint(W, H)
  draw(b)
  return art(HUT_PAL, finish(b.done()))
}

// ── 2단계 시골집: 돌 기단, 반목조 회벽, 붉은 기와 박공, 벽돌 굴뚝, 덧창·꽃상자 창 둘, 아치 문 ──
const COTTAGE_PAL: Pal = { ...BASE, r: '#c4543f', R: '#a03f31', q: '#7e2f25', t: '#5a3b24', w: '#efe3c8', W: '#d8c8a6', m: '#6b4a2b', h: '#4f7a5a' }
function cottage(): Art {
  const H = 46
  const bottom = H - 1
  const wy = 24
  const roofTop = 3
  const rh = 22
  const draw = (b: Brush, withChimney: boolean) => {
    ground(b, 4, 43, bottom)
    b.fill(4, wy, 40, bottom - wy, 'w')
    // 돌 기단(아래 4줄)
    b.fill(4, bottom - 5, 40, 4, 's')
    for (let x = 4; x < 44; x += 5) b.fill(x, bottom - 5, 1, 2, 'S').fill(x + 2, bottom - 3, 1, 2, 'S')
    b.fill(4, bottom - 3, 40, 1, 'S')
    b.fill(4, bottom - 1, 40, 1, 'k').fill(4, bottom - 6, 40, 1, 'k')
    // 반목조: 기둥·보(m)
    b.fill(4, wy, 2, bottom - 6 - wy, 'm').fill(42, wy, 2, bottom - 6 - wy, 'm')
    b.fill(17, wy, 2, bottom - 6 - wy, 'm').fill(29, wy, 2, bottom - 6 - wy, 'm')
    b.fill(4, wy + 9, 40, 1, 'm')
    b.box(3, wy, 42, bottom - wy, 'k')
    b.fill(4, wy, 40, 2, 'e')
    window(b, 8, 27, 6, 6, { shutters: 'h', box: true })
    window(b, 34, 27, 6, 6, { shutters: 'h', box: true })
    door(b, 20, 29, 8, bottom - 30, { arch: true })
    // 문 위 작은 등
    b.fill(23, 26, 2, 2, 'y').box(22, 25, 4, 3, 'k').fill(23, 26, 2, 1, 'y')
    gable(b, 24, roofTop, rh, 2, 3)
    if (withChimney) chimney(b, 33, 4, 6, 24, roofTop)
  }
  const b = paint(W, H)
  draw(b, true)
  return art(COTTAGE_PAL, finish(b.done()))
}

// ── 3단계 박공집: 판자벽, 파란 지붕 + 앞 박공(둥근 다락창), 현관 지붕과 기둥, 돌계단, 창 넷, 굴뚝 ──
const HOUSE_PAL: Pal = { ...BASE, r: '#4f7fb0', R: '#3c6592', q: '#2c4c70', t: '#f4efe4', w: '#f2ead8', W: '#d9cdb2', h: '#3c6592', P: '#e9e2d2' }
function house(): Art {
  const H = 52
  const bottom = H - 1
  const wy = 26
  const roofTop = 6
  const rh = 21
  const draw = (b: Brush, withChimney: boolean) => {
    ground(b, 2, 45, bottom)
    // 판자벽: 3줄마다 그늘 줄
    b.fill(2, wy, 44, bottom - wy, 'w')
    for (let y = wy + 2; y < bottom - 2; y += 3) b.fill(2, y, 44, 1, 'W')
    // 돌 기단
    b.fill(2, bottom - 3, 44, 2, 's').fill(2, bottom - 2, 44, 1, 'S').fill(2, bottom - 1, 44, 1, 'k')
    for (let x = 4; x < 46; x += 6) b.dots([[x, bottom - 3]], 'S')
    b.box(1, wy, 46, bottom - wy, 'k')
    b.fill(2, wy, 44, 2, 'e')
    // 아래 창 둘, 위(벽 윗단) 창 둘
    window(b, 6, 31, 6, 7, { shutters: 'h' })
    window(b, 36, 31, 6, 7, { shutters: 'h' })
    // 현관: 문, 지붕(작은 박공), 기둥, 돌계단
    door(b, 20, 34, 8, bottom - 36, { window: true })
    b.fill(17, bottom - 3, 14, 2, 's').box(17, bottom - 3, 14, 3, 'k').fill(18, bottom - 2, 12, 1, 'S')
    b.fill(17, 31, 2, bottom - 34, 'P').box(17, 31, 2, bottom - 34, 'k')
    b.fill(29, 31, 2, bottom - 34, 'P').box(29, 31, 2, bottom - 34, 'k')
    b.fill(15, 30, 18, 2, 'R').box(15, 29, 18, 3, 'k').fill(16, 30, 16, 1, 'r')
    b.fill(16, 32, 16, 1, 'e')
    // 큰 지붕
    gable(b, 24, roofTop, rh, 2, 3)
    if (withChimney) chimney(b, 11, 4, 6, 24, roofTop)
    // 앞 박공: 큰 지붕 앞에 솟은 작은 삼각(판자 박공면 + 둥근 다락창)
    for (let j = 0; j < 9; j++) {
      const half = 1 + j
      b.fill(24 - half, 17 + j, half * 2, 1, 'w').dots([[24 - half - 1, 17 + j], [24 + half, 17 + j]], 'k')
    }
    for (let j = 0; j < 10; j++) {
      const half = 1 + j
      b.dots([[24 - half - 2, 16 + j], [24 + half + 1, 16 + j]], 't')
    }
    b.fill(13, 26, 22, 1, 'k')
    b.disc(23.5, 22.5, 2.6, 'k').disc(23.5, 22.5, 1.6, 'b').dots([[23, 22]], 'B')
  }
  const b = paint(W, H)
  draw(b, true)
  return art(HOUSE_PAL, finish(b.done()))
}

// ── 4단계 저택: 회색 모임지붕(용마루 평평), 지붕창 둘, 굴뚝 둘, 2층 창 셋, 처마 돌림띠, 모서리 돌, 기둥·삼각 현관, 쌍문, 넓은 계단 ──
const MANOR_PAL: Pal = { ...BASE, r: '#5d5f72', R: '#4a4c5d', q: '#3a3b48', t: '#e9e2d2', w: '#f1ebe0', W: '#d8cfbf', P: '#e3dccd', h: '#2f4f43' }
function manor(): Art {
  const H = 64
  const bottom = H - 1
  const wy = 24
  const draw = (b: Brush, withChimney: boolean) => {
    ground(b, 2, 45, bottom)
    b.fill(2, wy, 44, bottom - wy, 'w')
    // 층 사이 돌림띠, 모서리 돌(엇갈린 블록)
    b.fill(2, 41, 44, 2, 't').fill(2, 43, 44, 1, 'W')
    for (let y = wy + 2; y < bottom - 3; y += 4) {
      const wide = (y / 4) % 2 === 0
      b.fill(2, y, wide ? 4 : 3, 2, 'P').fill(wide ? 42 : 43, y, wide ? 4 : 3, 2, 'P')
      b.fill(2, y + 2, wide ? 4 : 3, 1, 'W').fill(wide ? 42 : 43, y + 2, wide ? 4 : 3, 1, 'W')
    }
    // 돌 기단
    b.fill(2, bottom - 3, 44, 2, 's').fill(2, bottom - 2, 44, 1, 'S').fill(2, bottom - 1, 44, 1, 'k')
    b.box(1, wy, 46, bottom - wy, 'k')
    b.fill(2, wy, 44, 2, 'e')
    // 2층 창 셋, 1층 창 둘
    window(b, 8, 29, 6, 8, { shutters: 'h' })
    window(b, 21, 29, 6, 8, { shutters: 'h' })
    window(b, 34, 29, 6, 8, { shutters: 'h' })
    window(b, 8, 46, 6, 8, { shutters: 'h', box: true })
    window(b, 34, 46, 6, 8, { shutters: 'h', box: true })
    // 현관: 삼각 박공, 기둥 둘, 쌍문, 넓은 계단
    b.fill(19, 48, 10, bottom - 50, 'd').box(19, 48, 10, bottom - 49, 'k').fill(24, 49, 1, bottom - 51, 'k')
    for (const x of [21, 26]) b.fill(x, 50, 2, bottom - 54, 'D')
    b.dots([[23, 54], [25, 54]], 'y')
    b.fill(19, 45, 10, 3, 'b').box(19, 45, 10, 3, 'k').fill(24, 45, 1, 3, 'k').dots([[20, 46]], 'B')
    b.fill(15, 44, 2, bottom - 47, 'P').box(15, 44, 2, bottom - 47, 'k').fill(31, 44, 2, bottom - 47, 'P').box(31, 44, 2, bottom - 47, 'k')
    for (let j = 0; j < 5; j++) b.fill(24 - 2 - j * 2, 39 + j, 4 + j * 4, 1, 't').dots([[24 - 3 - j * 2, 39 + j], [24 + 2 + j * 2, 39 + j]], 'k')
    b.fill(13, 44, 22, 1, 'k')
    b.fill(15, bottom - 3, 18, 1, 's').fill(13, bottom - 2, 22, 1, 's').box(13, bottom - 3, 22, 3, 'k').fill(15, bottom - 3, 18, 1, 's').dots([[13, bottom - 3], [14, bottom - 3], [33, bottom - 3], [34, bottom - 3]], '.')
    // 모임지붕: 용마루(평평, 10~37열) → 처마(0~47열), 경사 두 면 + 앞면
    const top = 6
    const rh = 17
    for (let j = 0; j < rh; j++) {
      const x0 = 12 - Math.floor(j * 12 / (rh - 1))
      const x1 = 35 + Math.floor(j * 12 / (rh - 1))
      b.fill(x0, top + j, x1 - x0 + 1, 1, 'r')
      b.fill(x1 - Math.floor(j * 12 / (rh - 1)), top + j, Math.floor(j * 12 / (rh - 1)) + 1, 1, 'R')
      if (j > 0 && j % 3 === 0 && j < rh - 1) {
        b.fill(x0, top + j, x1 - x0 + 1, 1, 'q')
        for (let x = x0 + (j % 2 === 0 ? 1 : 3); x < x1; x += 4) b.dots([[x, top + j + 1]], 'q')
      }
      b.dots([[x0 - 1, top + j], [x1 + 1, top + j]], 'k')
    }
    b.fill(12, top - 1, 24, 1, 'k')
    b.fill(0, top + rh - 1, 48, 1, 't').dots([[0, top + rh - 1], [47, top + rh - 1]], 'k')
    b.fill(0, top + rh, 48, 1, 'k').fill(0, top + rh + 1, 1, 1, '.').fill(47, top + rh + 1, 1, 1, '.')
    // 지붕창 둘
    for (const x of [13, 29]) {
      b.fill(x, 12, 6, 7, 'w').box(x, 12, 6, 7, 'k')
      b.fill(x + 1, 14, 4, 4, 'b').dots([[x + 1, 14]], 'B').fill(x + 3, 14, 1, 4, 'f')
      for (let j = 0; j < 4; j++) b.fill(x + 2 - j, 8 + j, 2 + j * 2, 1, 'R').dots([[x + 1 - j, 8 + j], [x + 4 + j, 8 + j]], 'k')
      b.fill(x - 2, 12, 10, 1, 'k')
    }
    if (withChimney) {
      for (const x of [9, 35]) {
        b.fill(x, 1, 4, top + 2, 'c').fill(x, 4, 4, 1, 'C').fill(x, 7, 4, 1, 'C')
        b.fill(x - 1, 0, 6, 2, 'k').fill(x, 1, 4, 1, 'S').box(x - 1, 0, 6, top + 3, 'k')
      }
    }
  }
  const b = paint(W, H)
  draw(b, true)
  return art(MANOR_PAL, finish(b.done()))
}

// ── 집 안 타일 ──
const ROOM: Pal = {
  w: '#c9a06a', // 바닥 판자
  l: '#cfa671', // 엇갈린 판자(조금 밝게)
  W: '#a07848', // 판자 줄눈
  n: '#8a6440', // 못
  p: '#e9dcbc', // 벽지
  P: '#ddcca5', // 벽지 줄
  m: '#f4ecd8', // 몰딩
  M: '#c8b590', // 몰딩 그늘
  j: '#9a6e46', // 징두리 판자
  J: '#7d5636', // 판자 줄
  r: '#b5885a', // 띠 장식
  a: '#4a3222', // 걸레받이
  c: '#6e4c33', // 벽 윗면
  C: '#8a6446', // 벽 윗면 밝은 테
  k: '#2a1d14', // 테
  v: '#1c140e', // 벽 바깥(어둠)
  s: '#00000038', // 그늘
  S: '#0000001f', // 옅은 그늘
  t: '#8e3f3a', // 깔개
  T: '#c9a24a', // 깔개 무늬
}

const tile = (rows: string[]): Art => art(ROOM, rows)
const blank = () => paint(16, 16)

/** 바닥: 4줄 판자 넷, 이음매가 엇갈리고 판자마다 결이 조금 다르다 */
const HOME_FLOOR = tile(blank()
  .fill(0, 0, 16, 16, 'w')
  .fill(0, 4, 16, 4, 'l').fill(0, 12, 16, 4, 'l')
  .fill(0, 3, 16, 1, 'W').fill(0, 7, 16, 1, 'W').fill(0, 11, 16, 1, 'W').fill(0, 15, 16, 1, 'W')
  .fill(5, 0, 1, 3, 'W').fill(12, 4, 1, 3, 'W').fill(2, 8, 1, 3, 'W').fill(9, 12, 1, 3, 'W')
  .dots([[6, 1], [13, 5], [3, 9], [10, 13]], 'n')
  .done())

/** 위 벽 윗단: 벽 윗면 3줄, 테, 몰딩 2줄, 그 아래 벽지 */
function wallpaper(b: Brush, y0: number, y1: number): Brush {
  b.fill(0, y0, 16, y1 - y0, 'p')
  for (let x = 3; x < 16; x += 8) b.fill(x, y0, 2, y1 - y0, 'P')
  for (let y = y0 + 2; y < y1; y += 6) b.dots([[7, y], [15, y + 3 < y1 ? y + 3 : y]], 'P')
  return b
}
const HOME_WALL_UPPER = tile(wallpaper(blank(), 6, 16)
  .fill(0, 0, 16, 3, 'c').fill(0, 2, 16, 1, 'C').fill(0, 3, 16, 1, 'k')
  .fill(0, 4, 16, 2, 'm').fill(0, 5, 16, 1, 'M')
  .done())
/** 위 벽 아랫단: 벽지, 띠 장식, 징두리 판자, 걸레받이 */
const HOME_WALL_LOWER = tile(wallpaper(blank(), 0, 6)
  .fill(0, 6, 16, 1, 'm').fill(0, 7, 16, 1, 'r')
  .fill(0, 8, 16, 6, 'j').fill(3, 8, 1, 6, 'J').fill(7, 8, 1, 6, 'J').fill(11, 8, 1, 6, 'J').fill(15, 8, 1, 6, 'J')
  .fill(0, 8, 16, 1, 'J')
  .fill(0, 14, 16, 2, 'a').fill(0, 14, 16, 1, 'k')
  .done())
/** 왼쪽 벽 윗면: 바깥 어둠, 테, 윗면 4칸(안쪽 밝은 테) */
const HOME_WALL_LEFT = tile(blank().fill(0, 0, 16, 16, 'v').fill(10, 0, 1, 16, 'k').fill(11, 0, 5, 16, 'c').fill(15, 0, 1, 16, 'C').done())
const HOME_WALL_RIGHT = tile(blank().fill(0, 0, 16, 16, 'v').fill(5, 0, 1, 16, 'k').fill(0, 0, 5, 16, 'c').fill(0, 0, 1, 16, 'C').done())
/** 아래 벽 윗면: 안쪽 밝은 테, 윗면, 테, 바깥 어둠 */
const HOME_WALL_BOTTOM = tile(blank().fill(0, 0, 16, 16, 'v').fill(0, 0, 16, 6, 'c').fill(0, 0, 16, 1, 'C').fill(0, 6, 16, 1, 'k').done())
const HOME_WALL_BL = tile(blank().fill(0, 0, 16, 16, 'v').fill(11, 0, 5, 6, 'c').fill(10, 0, 1, 7, 'k').fill(10, 6, 6, 1, 'k').fill(15, 0, 1, 1, 'C').done())
const HOME_WALL_BR = tile(blank().fill(0, 0, 16, 16, 'v').fill(0, 0, 5, 6, 'c').fill(5, 0, 1, 7, 'k').fill(0, 6, 6, 1, 'k').fill(0, 0, 1, 1, 'C').done())
/** 위 벽 윗단 양끝 위 모서리(옆 벽 윗면이 위 벽 윗면과 만난다) */
const HOME_WALL_TL = tile(blank().fill(0, 0, 16, 16, 'v').fill(10, 0, 6, 16, 'c').fill(10, 0, 1, 16, 'k').fill(15, 3, 1, 13, 'C').fill(10, 0, 6, 1, 'k').done())
const HOME_WALL_TR = tile(blank().fill(0, 0, 16, 16, 'v').fill(0, 0, 6, 16, 'c').fill(5, 0, 1, 16, 'k').fill(0, 3, 1, 13, 'C').fill(0, 0, 6, 1, 'k').done())
/** 문 칸: 아래 벽이 끊긴 자리 양옆 문설주와 깔개 */
const HOME_DOOR = tile(blank()
  .fill(0, 0, 1, 7, 'k').fill(15, 0, 1, 7, 'k')
  .fill(2, 4, 12, 9, 't').box(2, 4, 12, 9, 'k').fill(4, 6, 8, 1, 'T').fill(4, 10, 8, 1, 'T').dots([[4, 8], [6, 8], [8, 8], [10, 8]], 'T')
  .done())
/** 위 벽 바로 밑 바닥 그늘, 왼쪽·오른쪽 벽 옆 그늘 */
const HOME_SHADE_N = tile(blank().fill(0, 0, 16, 2, 's').fill(0, 2, 16, 2, 'S').done())
const HOME_SHADE_W = tile(blank().fill(0, 0, 2, 16, 's').fill(2, 0, 1, 16, 'S').done())
/** 가구 밑 그늘(가구 그림 아래에 깐다) */
const HOME_FURN_SHADOW = tile(blank().fill(2, 13, 12, 2, 'S').fill(3, 15, 10, 1, 'S').done())
const HOME_SHADE_E = tile(blank().fill(15, 0, 1, 16, 'S').done())

// 침대(16×16): 머리판·베개 둘·접힌 이불·발판이 칸을 채운다
const BED_PAL: Pal = { k: '#3b2a1e', w: '#b07a45', W: '#8b5a2b', L: '#c99360', l: '#f6f3ea', m: '#d9d3c4', r: '#c94a4a', R: '#a33a3a', c: '#f2e6cf' }
const FURN_BED = art(BED_PAL, paint(16, 16)
  .fill(1, 0, 14, 16, 'w').box(1, 0, 14, 16, 'k')
  .fill(2, 1, 12, 2, 'L').fill(2, 3, 12, 1, 'W')
  .fill(2, 4, 5, 3, 'l').fill(9, 4, 5, 3, 'l').fill(2, 6, 5, 1, 'm').fill(9, 6, 5, 1, 'm').fill(7, 4, 2, 3, 'm')
  .fill(2, 7, 12, 2, 'c').fill(2, 9, 12, 5, 'r').fill(2, 13, 12, 1, 'R').fill(13, 9, 1, 5, 'R')
  .dots([[5, 11], [9, 11]], 'R')
  .fill(2, 14, 12, 1, 'W')
  .done())

/** 집 외관(isle.ts HOUSE_SPRITES의 1~4단계)과 집 안 타일 */
export const HOUSE_ART: Record<string, Art> = {
  hut: hut(),
  cottage: cottage(),
  house: house(),
  manor: manor(),
  'furn-bed': FURN_BED,
  'home-floor': HOME_FLOOR,
  'home-wall-upper': HOME_WALL_UPPER,
  'home-wall-lower': HOME_WALL_LOWER,
  'home-wall-left': HOME_WALL_LEFT,
  'home-wall-right': HOME_WALL_RIGHT,
  'home-wall-bottom': HOME_WALL_BOTTOM,
  'home-wall-bl': HOME_WALL_BL,
  'home-wall-br': HOME_WALL_BR,
  'home-wall-tl': HOME_WALL_TL,
  'home-wall-tr': HOME_WALL_TR,
  'home-door': HOME_DOOR,
  'home-shade-n': HOME_SHADE_N,
  'home-shade-w': HOME_SHADE_W,
  'home-shade-e': HOME_SHADE_E,
  'home-furn-shadow': HOME_FURN_SHADOW,
}
