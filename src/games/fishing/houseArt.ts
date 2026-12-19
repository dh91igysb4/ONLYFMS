// 내 섬 집 그림(내 섬 설계 C §5, 집 디자인 개선 2026-12-08). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명).
// 캔버스 내부 색은 낚시 캔버스 예외.
// 외관 4단계(오두막 → 시골집 → 박공집 → 저택)는 80픽셀 폭이고 건물 5×3칸 왼쪽 아래에 맞춰 그린다(scene.ts drawStatic, v46).
// 캐릭터(16×24)에 맞춘 크기: 문 18×28(가운데 칸 31~48열), 벽은 문보다 높고 지붕은 칸 위로 솟는다(건물 뒤 캐릭터는 지붕에 가린다).
// 아래 48줄의 불투명 픽셀이 걷기를 막는다(shore.ts buildingMask). 맨 아래 줄은 땅 그림자.
// 단계마다 실루엣이 다르다: 통나무 오두막(초가 박공) → 반목조 시골집(기와·벽돌 굴뚝) →
// 앞 박공과 현관 지붕이 있는 판자벽 집 → 모임지붕·지붕창·2층·기둥 현관의 저택.
// 집 안 타일(16×16): 바닥, 위 벽 두 줄(윗단 벽지+몰딩, 아랫단 벽지+징두리 판자+걸레받이), 옆·아래 벽 윗면과 모서리, 문 앞 깔개,
// 위·왼쪽 벽 밑 바닥 그늘. 어느 칸에 어느 타일을 쓰는지는 homeTiles.ts가 정한다. 가구 10종(16×16)은 윗면·앞면이 보이는 입체 그림.
import { paint, type Brush } from './brush.ts'

type Art = { w: number; h: number; rows: string[]; palette: Record<string, string> }
const art = (palette: Record<string, string>, rows: string[]): Art => ({ w: rows[0].length, h: rows.length, rows, palette })

const W = 80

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

/** 창: 바깥 테 k, 창틀 f, 유리 b와 빛 B, 십자 창살, 아래 창턱 */
export function window(b: Brush, x: number, y: number, w: number, h: number, opts: { shutters?: string; box?: boolean; cross?: boolean } = {}): void {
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
export function door(b: Brush, x: number, y: number, w: number, h: number, opts: { arch?: boolean; window?: boolean } = {}): void {
  b.fill(x, y, w, h, 'd').box(x, y, w, h + 1, 'k')
  for (let i = x + 3; i < x + w - 2; i += 3) b.fill(i, y + 1, 1, h - 1, 'D')
  if (opts.arch) b.dots([[x, y], [x + w - 1, y], [x + 1, y], [x + w - 2, y]], '_').dots([[x + 1, y + 1], [x + w - 2, y + 1]], 'k').fill(x + 2, y, w - 4, 1, 'k')
  if (opts.window) b.fill(x + 3, y + 3, w - 6, 7, 'b').box(x + 3, y + 3, w - 6, 7, 'k').fill(x + 3, y + 6, w - 6, 1, 'k').dots([[x + 4, y + 4], [x + 5, y + 4]], 'B')
  b.fill(x + w - 4, y + Math.floor(h / 2) + 1, 2, 2, 'y').dots([[x + w - 4, y + Math.floor(h / 2) + 2]], 'D')
}

/** 땅 그림자(맨 아래 줄)와 벽 밑 테 */
function ground(b: Brush, x0: number, x1: number, bottom: number): void {
  b.fill(x0 - 1, bottom, x1 - x0 + 3, 1, 'g')
}

/** '_'(아치 문 모서리 등 비우는 표시)를 투명으로 */
/**
 * '_'(아치 문 모서리 등 비우는 표시)를 투명으로 하고, 아래 PLOT_ROWS줄(건물 5×3칸)의 빈 곳은 보이지 않는 막는 픽셀 'x'로 채운다:
 * 건물 칸은 걷는 칸이 아니라 그 안(처마 밑 구석·벽 옆)에 서면 안 된다. 문 칸은 shore.ts가 따로 열어 둔다
 */
const PLOT_ROWS = 48
function finish(rows: string[]): string[] {
  return rows.map((r, y) => {
    const open = r.replaceAll('_', '.')
    return y >= rows.length - PLOT_ROWS ? open.replaceAll('.', 'x') : open
  })
}

// ── 크기: 캐릭터는 16×24픽셀이다. 문은 18×28(사람보다 조금 크게), 벽은 문보다 8줄 이상 높게, 집 그림은 80픽셀(5칸) 폭이다.
// 벽은 7~72열(66폭)이고 처마는 1~78열까지 6픽셀씩 벽 밖으로 나온다. 지붕 경사는 45°보다 완만하다(가로 3 : 세로 2). ──
const DOOR_X = 31
const DOOR_W = 18
const DOOR_H = 28
const WALL_X = 7
const WALL_W = 66
const SLOPE = 1.5

/**
 * 지붕 면(용마루가 가로로 누운 지붕을 앞에서 본 모습): 용마루 (r0~r1열, top줄)에서 처마 (e0~e1열)까지 rh줄의 사다리꼴.
 * 기와 줄 q(step줄마다, 엇갈린 이음), 용마루 마감 t, 처마 판 t와 아래 테 k. hip이면 양옆 경사면(모임지붕)을 왼쪽 밝게·오른쪽 어둡게 칠한다
 */
export function roofFace(b: Brush, top: number, rh: number, r0: number, r1: number, e0: number, e1: number, opts: { step?: number; hip?: boolean } = {}): void {
  const step = opts.step ?? 3
  for (let j = 0; j < rh; j++) {
    const f = j / (rh - 1)
    const x0 = Math.round(r0 + (e0 - r0) * f)
    const x1 = Math.round(r1 + (e1 - r1) * f)
    const y = top + j
    b.fill(x0, y, x1 - x0 + 1, 1, 'r')
    if (opts.hip) b.fill(r1 + 1, y, Math.max(0, x1 - r1), 1, 'R')
    else if (j >= rh - 4) b.fill(x0, y, x1 - x0 + 1, 1, 'R')
    if (j > 0 && j % step === 0 && j < rh - 1) {
      b.fill(x0, y, x1 - x0 + 1, 1, 'q')
      const off = (j / step) % 2 === 0 ? 1 : 3
      for (let x = x0 + off; x < x1; x += 5) b.dots([[x, y + 1]], 'q')
    }
    if (opts.hip && j > 0) b.dots([[r0 - 1 - Math.round((r0 - x0) * 0.5), y]], 'q').dots([[r1 + 1, y]], 'q')
    b.dots([[x0 - 1, y], [x1 + 1, y]], 'k')
  }
  b.fill(r0, top - 1, r1 - r0 + 1, 1, 'k').fill(r0, top, r1 - r0 + 1, 1, 't')
  const ey = top + rh - 1
  b.fill(e0, ey, e1 - e0 + 1, 1, 't').dots([[e0 - 1, ey], [e1 + 1, ey]], 'k')
  b.fill(e0, ey + 1, e1 - e0 + 1, 1, 'k')
}

/**
 * 박공 면(지붕 끝을 앞에서 본 삼각형): 꼭대기 (cx, top)에서 SLOPE로 벌어져 처마 반폭 halfEave까지. 바깥 band칸은 지붕 띠(왼쪽 r·오른쪽 R),
 * 그 안쪽은 벽(wall(y)가 주는 색)이라 지붕이 벽 밖으로 band칸 나온다. 띠 안쪽 첫 줄은 그늘 e(단계별 팔레트의 불투명한 벽 그늘 색). 마지막 줄(처마 줄) 번호를 돌려준다
 */
export function gableEnd(b: Brush, cx: number, top: number, halfEave: number, band: number, wall: (y: number) => string): number {
  const n = Math.ceil(halfEave / SLOPE)
  for (let j = 0; j < n; j++) {
    const half = Math.min(halfEave, Math.floor((j + 1) * SLOPE))
    const y = top + j
    b.fill(cx - half, y, half, 1, 'r').fill(cx, y, half, 1, 'R')
    const inner = half - band
    if (inner > 0) {
      b.fill(cx - inner, y, inner * 2, 1, wall(y))
      const prev = Math.max(0, Math.min(halfEave, Math.floor(j * SLOPE)) - band)
      // 띠 바로 아래 벽은 그늘
      b.fill(cx - inner, y, Math.max(1, inner - prev), 1, 'e').fill(cx + prev, y, Math.max(1, inner - prev), 1, 'e')
      b.dots([[cx - inner - 1, y], [cx + inner, y]], 'q')
    }
    b.dots([[cx - half - 1, y], [cx + half, y]], 'k')
  }
  const ey = top + n - 1
  // 처마 끝: 벽 밖으로 나온 띠의 밑면
  b.fill(cx - halfEave - 1, ey + 1, band + 2, 1, 'k').fill(cx + halfEave - band - 1, ey + 1, band + 2, 1, 'k')
  b.fill(cx - 1, top - 1, 2, 1, 'k')
  return ey
}

/** 지붕 뒤에서 솟은 굴뚝(지붕보다 먼저 그려 밑동이 지붕에 가린다): 벽돌 몸통, 돌 갓 */
export function stack(b: Brush, x: number, w: number, top: number, bottom: number): void {
  b.fill(x, top + 2, w, bottom - top - 1, 'c')
  for (let y = top + 4; y <= bottom; y += 3) b.fill(x, y, w, 1, 'C')
  b.fill(x + w - 1, top + 2, 1, bottom - top - 1, 'C')
  b.box(x - 1, top + 1, w + 2, bottom - top + 1, 'k')
  b.fill(x - 1, top, w + 2, 2, 'S').box(x - 2, top - 1, w + 4, 3, 'k').fill(x - 1, top, w + 2, 1, 's')
}

/** 지붕창: 작은 벽과 창, 완만한 박공 */
function dormer(b: Brush, x: number, y: number, w: number, h: number): void {
  b.fill(x, y, w, h, 'w').box(x, y, w, h, 'k')
  b.fill(x + 2, y + 2, w - 4, h - 4, 'b').dots([[x + 2, y + 2], [x + 3, y + 2]], 'B').fill(x + Math.floor(w / 2) - 1, y + 2, 1, h - 4, 'f').box(x + 1, y + 1, w - 2, h - 2, 'f')
  const cx = x + w / 2
  const rows = Math.ceil((w / 2 + 2) / 2)
  for (let j = 0; j < rows; j++) {
    const half = Math.min(w / 2 + 2, (j + 1) * 2)
    b.fill(cx - half, y - rows + j, half, 1, 'r').fill(cx, y - rows + j, half, 1, 'R').dots([[cx - half - 1, y - rows + j], [cx + half, y - rows + j]], 'k')
  }
  b.fill(cx - w / 2 - 3, y, w + 6, 1, 'k')
}

// ── 1단계 오두막: 통나무 벽, 앞을 본 초가 박공(두꺼운 볏짚 띠가 벽 밖으로), 다락 환기창, 창 하나와 띠쇠 판자 문, 문 옆 등불·장작더미 ──
const HUT_PAL: Pal = { ...BASE, r: '#d2ad63', R: '#b08a43', q: '#8f6d33', t: '#7a5a2e', w: '#a8743f', W: '#7f5428', l: '#c48c52', n: '#d9b27a', e: '#6e4722' }
function hut(): Art {
  const top = 2
  const log = (y: number) => (y % 4 === 0 ? 'l' : y % 4 === 3 ? 'W' : 'w')
  const wy = top + Math.ceil(39 / SLOPE) // 벽 사각형 윗줄 = 처마 다음 줄
  const wx = 10 // 볏짚 띠가 두꺼워(9칸) 벽은 10~69열
  const ww = 60
  const bottom = wy + 38
  const b = paint(W, bottom + 1)
  ground(b, wx, wx + ww - 1, bottom)
  for (let y = wy; y < bottom - 1; y++) b.fill(wx, y, ww, 1, log(y))
  b.fill(wx, bottom - 1, ww, 1, 'k').fill(wx, wy, ww, 2, 'e')
  gableEnd(b, 40, top, 39, 9, log)
  // 볏짚 결(띠 위의 짧은 줄)과 꼭대기 묶은 짚
  for (let j = 2; j < 25; j += 2) {
    const half = Math.min(39, Math.floor((j + 1) * SLOPE))
    b.dots([[40 - half + 2, top + j], [40 - half + 5, top + j + 1], [40 + half - 3, top + j], [40 + half - 6, top + j + 1]], 'q')
  }
  b.fill(38, 0, 4, 3, 't').box(37, 0, 6, 3, 'k').fill(38, 1, 4, 1, 'r')
  // 모서리 통나무 끝(나이테)
  for (let y = wy + 1; y < bottom - 3; y += 4) {
    for (const x of [wx - 3, wx + ww - 1]) b.fill(x, y, 4, 4, 'n').box(x, y, 4, 4, 'k').dots([[x + 1, y + 1], [x + 2, y + 2]], 'W')
  }
  // 다락 환기창(박공 벽 가운데)
  b.fill(37, 15, 6, 6, 'D').box(36, 14, 8, 8, 'k').fill(37, 17, 6, 1, 'k').fill(37, 19, 6, 1, 'k')
  window(b, 15, wy + 10, 11, 11)
  door(b, DOOR_X, bottom - 1 - DOOR_H, DOOR_W, DOOR_H)
  for (const y of [bottom - 24, bottom - 9]) b.fill(DOOR_X + 1, y, DOOR_W - 2, 1, 'k')
  // 문 옆 등불(벽에 건 쇠막대 + 등롱)
  b.fill(51, wy + 9, 4, 1, 'k').fill(53, wy + 10, 1, 2, 'k').fill(52, wy + 12, 3, 4, 'y').box(51, wy + 12, 5, 5, 'k')
  // 오른쪽 장작더미: 통나무 끝 원 세 줄
  b.fill(55, bottom - 14, 13, 13, 'W').box(55, bottom - 14, 13, 13, 'k')
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
    const cx = 57.5 + i * 4 + (row % 2) * 2
    if (cx < 67) b.disc(cx, bottom - 11.5 + row * 4, 1.6, 'n').dots([[Math.floor(cx), Math.floor(bottom - 11.5 + row * 4)]], 'W')
  }
  return art({ ...HUT_PAL, x: '#00000000' }, finish(b.done()))
}

// ── 2단계 시골집: 돌 기단, 반목조 회벽, 가로로 누운 붉은 기와지붕(처마가 벽 밖으로), 지붕창, 벽돌 굴뚝, 덧창·꽃상자 창 둘, 아치 문과 문 위 등 ──
const COTTAGE_PAL: Pal = { ...BASE, r: '#c85a44', R: '#a84434', q: '#7e2f25', t: '#5a3b24', w: '#efe3c8', W: '#d8c8a6', m: '#6b4a2b', h: '#4f7a5a', e: '#c4b38d' }
function cottage(): Art {
  const top = 7
  const rh = 24
  const wy = top + rh + 1
  const bottom = wy + 40
  const b = paint(W, bottom + 1)
  const x1 = WALL_X + WALL_W - 1
  ground(b, WALL_X, x1, bottom)
  b.fill(WALL_X, wy, WALL_W, bottom - wy, 'w')
  // 반목조: 기둥·보(m)와 모서리 가새
  const beam = wy + 12
  for (const x of [WALL_X, 27, 51, x1 - 1]) b.fill(x, wy, 2, bottom - 8 - wy, 'm')
  b.fill(WALL_X, beam, WALL_W, 2, 'm')
  for (let i = 0; i < 9; i++) b.dots([[WALL_X + 2 + i, beam - 1 - i], [WALL_X + 3 + i, beam - 1 - i], [x1 - 2 - i, beam - 1 - i], [x1 - 3 - i, beam - 1 - i]], 'm')
  // 돌 기단(아래 7줄)
  b.fill(WALL_X, bottom - 7, WALL_W, 6, 's')
  for (let x = WALL_X; x < x1; x += 7) b.fill(x, bottom - 7, 1, 3, 'S').fill(x + 3, bottom - 4, 1, 3, 'S')
  b.fill(WALL_X, bottom - 4, WALL_W, 1, 'S')
  b.fill(WALL_X, bottom - 1, WALL_W, 1, 'k').fill(WALL_X, bottom - 8, WALL_W, 1, 'k')
  b.box(WALL_X - 1, wy, WALL_W + 2, bottom - wy, 'k')
  b.fill(WALL_X, wy, WALL_W, 3, 'e')
  window(b, 13, beam + 5, 10, 11, { shutters: 'h', box: true })
  window(b, 57, beam + 5, 10, 11, { shutters: 'h', box: true })
  door(b, DOOR_X, bottom - 1 - DOOR_H, DOOR_W, DOOR_H, { arch: true })
  b.box(37, bottom - DOOR_H - 7, 6, 5, 'k').fill(38, bottom - DOOR_H - 6, 4, 3, 'y')
  b.box(DOOR_X - 3, bottom - 3, DOOR_W + 6, 3, 'k').fill(DOOR_X - 2, bottom - 2, DOOR_W + 4, 1, 's')
  stack(b, 56, 6, 1, top + 6)
  roofFace(b, top, rh, 9, 70, 1, 78)
  dormer(b, 35, top + 10, 10, 10)
  return art({ ...COTTAGE_PAL, x: '#00000000' }, finish(b.done()))
}

// ── 3단계 박공집: 판자벽, 가로로 누운 파란 지붕 + 가운데 앞 박공(둥근 다락창), 현관 지붕과 기둥, 돌계단, 덧창 창 둘, 굴뚝 ──
const HOUSE_PAL: Pal = { ...BASE, r: '#5585b6', R: '#3f6a98', q: '#2c4c70', t: '#f4efe4', w: '#f2ead8', W: '#d9cdb2', h: '#3c6592', P: '#e9e2d2', e: '#c2b69b' }
function house(): Art {
  const top = 6
  const rh = 23
  const wy = top + rh + 1
  const bottom = wy + 42
  const b = paint(W, bottom + 1)
  const x1 = WALL_X + WALL_W - 1
  const board = (y: number) => ((y - wy + 300) % 3 === 2 ? 'W' : 'w')
  ground(b, WALL_X, x1, bottom)
  for (let y = wy; y < bottom - 4; y++) b.fill(WALL_X, y, WALL_W, 1, board(y))
  // 돌 기단
  b.fill(WALL_X, bottom - 4, WALL_W, 3, 's').fill(WALL_X, bottom - 2, WALL_W, 1, 'S').fill(WALL_X, bottom - 1, WALL_W, 1, 'k')
  for (let x = WALL_X + 2; x < x1; x += 6) b.dots([[x, bottom - 4], [x + 3, bottom - 3]], 'S')
  b.box(WALL_X - 1, wy, WALL_W + 2, bottom - wy, 'k')
  b.fill(WALL_X, wy, WALL_W, 3, 'e')
  window(b, 12, wy + 10, 10, 14, { shutters: 'h' })
  window(b, 58, wy + 10, 10, 14, { shutters: 'h' })
  // 현관: 유리창 문, 작은 지붕, 기둥 둘, 돌계단
  door(b, DOOR_X, bottom - 1 - DOOR_H, DOOR_W, DOOR_H, { window: true })
  const porch = bottom - DOOR_H - 7
  for (const x of [25, 52]) b.fill(x, porch + 3, 3, bottom - 4 - porch - 3, 'P').box(x, porch + 3, 3, bottom - 4 - porch - 3, 'k')
  b.fill(22, porch, 36, 3, 'R').box(21, porch - 1, 38, 4, 'k').fill(22, porch, 36, 1, 'r')
  b.fill(23, porch + 3, 34, 1, 'e')
  b.fill(23, bottom - 4, 34, 3, 's').box(23, bottom - 4, 34, 4, 'k').fill(24, bottom - 2, 32, 1, 'S')
  stack(b, 15, 6, 0, top + 6)
  roofFace(b, top, rh, 10, 69, 1, 78)
  // 앞 박공: 지붕 앞으로 솟은 삼각 벽(판자 + 둥근 다락창)과 그 위 지붕 띠
  const gt = wy + 2 - Math.ceil(24 / SLOPE)
  const ey = gableEnd(b, 40, gt, 24, 3, board)
  b.fill(19, ey + 1, 42, 1, 'k')
  b.disc(39.5, gt + 10.5, 4, 'k').disc(39.5, gt + 10.5, 3, 'b').fill(39, gt + 8, 1, 6, 'f').fill(37, gt + 10, 6, 1, 'f').dots([[38, gt + 9]], 'B')
  return art({ ...HOUSE_PAL, x: '#00000000' }, finish(b.done()))
}

// ── 4단계 저택: 2층, 회색 모임지붕(완만, 처마가 벽 밖으로), 지붕창 둘, 굴뚝 둘, 2층 창 셋, 층 사이 돌림띠, 모서리 돌, 기둥·삼각 현관, 쌍문, 넓은 계단 ──
const MANOR_PAL: Pal = { ...BASE, r: '#666879', R: '#4f5162', q: '#3a3b48', t: '#e9e2d2', w: '#f1ebe0', W: '#d8cfbf', P: '#e3dccd', h: '#2f4f43', e: '#c3baa9' }
function manor(): Art {
  const top = 9
  const rh = 20
  const wy = top + rh + 1
  const bottom = wy + 70
  const floor2 = wy + 32 // 층 사이 돌림띠
  const b = paint(W, bottom + 1)
  const x1 = WALL_X + WALL_W - 1
  ground(b, WALL_X, x1, bottom)
  b.fill(WALL_X, wy, WALL_W, bottom - wy, 'w')
  b.fill(WALL_X, floor2, WALL_W, 3, 't').fill(WALL_X, floor2 + 3, WALL_W, 1, 'W').fill(WALL_X, floor2 - 1, WALL_W, 1, 'k')
  // 모서리 돌(엇갈린 블록)
  for (let y = wy + 3, n = 0; y < bottom - 6; y += 5, n++) {
    const w = n % 2 === 0 ? 3 : 2
    b.fill(WALL_X, y, w, 3, 'P').fill(x1 - w + 1, y, w, 3, 'P').fill(WALL_X, y + 3, w, 1, 'W').fill(x1 - w + 1, y + 3, w, 1, 'W')
  }
  // 돌 기단
  b.fill(WALL_X, bottom - 4, WALL_W, 3, 's').fill(WALL_X, bottom - 2, WALL_W, 1, 'S').fill(WALL_X, bottom - 1, WALL_W, 1, 'k')
  b.box(WALL_X - 1, wy, WALL_W + 2, bottom - wy, 'k')
  b.fill(WALL_X, wy, WALL_W, 3, 'e')
  // 2층 창 셋, 1층 창 둘
  for (const x of [13, 35, 57]) window(b, x, wy + 8, 10, 16, { shutters: 'h' })
  for (const x of [13, 57]) window(b, x, floor2 + 10, 10, 16, { shutters: 'h', box: true })
  // 현관: 쌍문(20×30)과 위 채광창, 기둥 둘, 삼각 박공, 넓은 계단
  const dy = bottom - 4 - 30
  b.fill(30, dy, 20, 30, 'd').box(30, dy, 20, 31, 'k').fill(40, dy + 1, 1, 29, 'k')
  for (const x of [32, 36, 43, 47]) b.fill(x, dy + 3, 2, 24, 'D')
  b.dots([[38, dy + 16], [42, dy + 16]], 'y')
  b.fill(30, dy - 5, 20, 5, 'b').box(30, dy - 5, 20, 5, 'k').fill(40, dy - 5, 1, 5, 'k').dots([[31, dy - 4], [32, dy - 4]], 'B')
  const ped = dy - 15
  for (let j = 0; j < 8; j++) b.fill(40 - 3 - j * 2, ped + j, 6 + j * 4, 1, 't').dots([[40 - 4 - j * 2, ped + j], [40 + 3 + j * 2, ped + j]], 'k')
  b.fill(23, ped + 8, 34, 2, 't').box(22, ped + 8, 36, 3, 'k')
  for (const x of [26, 51]) b.fill(x, ped + 11, 3, bottom - 4 - ped - 11, 'P').box(x, ped + 11, 3, bottom - 4 - ped - 11, 'k').fill(x - 1, ped + 11, 5, 1, 'k')
  b.fill(24, bottom - 4, 32, 1, 's').fill(22, bottom - 3, 36, 1, 's').fill(20, bottom - 2, 40, 1, 's')
  b.box(24, bottom - 5, 32, 2, 'k').dots([[21, bottom - 3], [22, bottom - 3], [57, bottom - 3], [58, bottom - 3], [19, bottom - 2], [60, bottom - 2]], 'k')
  // 굴뚝 둘(지붕 뒤에서 솟는다), 모임지붕, 지붕창 둘
  stack(b, 16, 5, 1, top + 10)
  stack(b, 59, 5, 1, top + 10)
  roofFace(b, top, rh, 25, 54, 1, 78, { hip: true })
  dormer(b, 24, top + 8, 10, 9)
  dormer(b, 46, top + 8, 10, 9)
  return art({ ...MANOR_PAL, x: '#00000000' }, finish(b.done()))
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

// ── 가구(16×16): 위에서 비스듬히 본 모습. 윗면은 밝게(T·h), 앞면은 중간(w), 옆·아래는 그늘(W·D), 바깥 테 k.
// 집 안 나무 톤(바닥·징두리 판자)과 같은 갈색 계열이고, 장식 색은 침대 이불 붉은색·놋쇠 금색을 함께 쓴다.
// 칸 밑 그늘은 장면이 home-furn-shadow로 따로 깐다.
const FURN: Pal = {
  k: '#3b2a1e', // 테
  h: '#e8c08a', // 나무 빛
  T: '#d2a067', // 나무 윗면
  w: '#b07a45', // 나무 앞면
  W: '#8b5a2b', // 나무 그늘
  D: '#62401f', // 깊은 그늘
  y: '#e8c55a', // 놋쇠
  Y: '#b08a32', // 놋쇠 그늘
  r: '#c94a4a', // 천
  R: '#9c3434', // 천 그늘
  l: '#f6f1e4', // 흰 천·문자판
  L: '#d6cdb9', // 흰 천 그늘
  g: '#5aa04a', // 잎
  G: '#3d7a35', // 잎 그늘
  q: '#86c46a', // 잎 빛
  t: '#c8693f', // 토분
  u: '#97492a', // 토분 그늘
  a: '#3a2c24', // 흙·재
  i: '#55565f', // 무쇠
  I: '#3a3b42', // 무쇠 그늘
  j: '#7b7d88', // 무쇠 윗면
  f: '#f29b38', // 불
  F: '#ffd970', // 불 빛
  b: '#3f5f8f', // 책 파랑
  e: '#4f8a5a', // 책 초록
  m: '#9aa3ad', // 쇠
}
const furn = (b: Brush): Art => art(FURN, b.done())
/**
 * 키 큰 그림: rows[from..to) 줄 묶음을 times번 더 넣어 위아래로 늘린다(기둥·문짝·받침 같은 곧은 부분).
 * 한 칸보다 높은 가구·꾸미기는 장면이 캐릭터와 깊이를 맞춰 칸 아래에 맞춰 그린다(scene.ts isTallProp)
 */
function tallen(a: Art, from: number, to: number, times: number): Art {
  const band = a.rows.slice(from, to)
  const extra = Array.from({ length: times }, () => band).flat()
  return art(a.palette, [...a.rows.slice(0, to), ...extra, ...a.rows.slice(to)])
}

// 침대(1×2칸, 16×32): 머리판·베개·접힌 이불·발판. 머리판이 벽 쪽(위)
const FURN_BED = furn(paint(16, 32)
  .fill(1, 0, 14, 7, 'w').box(1, 0, 14, 7, 'k').fill(2, 1, 12, 1, 'h').fill(2, 2, 12, 3, 'T').fill(2, 5, 12, 1, 'W').dots([[4, 3], [11, 3]], 'y')
  .fill(1, 7, 14, 24, 'W').box(1, 6, 14, 26, 'k')
  .fill(2, 7, 12, 5, 'l').fill(2, 11, 12, 1, 'L').fill(7, 7, 2, 5, 'L').fill(2, 7, 12, 1, 'L')
  .fill(2, 12, 12, 3, 'l').fill(2, 14, 12, 1, 'L')
  .fill(2, 15, 12, 13, 'r').fill(12, 15, 2, 13, 'R').fill(2, 27, 12, 1, 'R').dots([[5, 18], [9, 18], [7, 21], [5, 24], [9, 24]], 'R').fill(2, 15, 12, 1, 'k')
  .fill(2, 28, 12, 2, 'T').fill(2, 29, 12, 1, 'w').fill(1, 31, 14, 1, 'k').fill(2, 30, 12, 1, 'W'))

// 돌린 침대(2×1칸, 32×20, v50): 머리판이 왼쪽, 베개·이불이 오른쪽으로 눕는다. 윗면(매트리스)과 앞 옆판이 보인다
const FURN_BED_R = furn(paint(32, 20)
  // 머리판(왼쪽, 위로 솟음)
  .fill(1, 0, 5, 17, 'w').box(0, 0, 7, 18, 'k').fill(1, 1, 1, 16, 'h').fill(2, 1, 3, 14, 'T').fill(5, 1, 1, 16, 'W').dots([[3, 4], [3, 12]], 'y')
  // 매트리스 윗면: 베개(흰)·접힌 흰 천·이불(붉은), 발 쪽 나무 테
  .box(6, 3, 26, 12, 'k')
  .fill(7, 4, 6, 10, 'l').fill(7, 13, 6, 1, 'L').fill(7, 8, 6, 2, 'L').fill(12, 4, 1, 10, 'L')
  .fill(13, 4, 3, 10, 'l').fill(15, 4, 1, 10, 'L')
  .fill(16, 4, 13, 10, 'r').fill(16, 12, 13, 2, 'R').fill(28, 4, 1, 10, 'R').dots([[19, 6], [23, 6], [21, 9], [19, 11], [25, 9]], 'R').fill(16, 4, 1, 10, 'k')
  .fill(29, 4, 2, 10, 'T').fill(30, 4, 1, 10, 'w')
  // 앞 옆판과 다리
  .fill(6, 15, 26, 2, 'w').fill(7, 16, 24, 1, 'W').fill(6, 17, 26, 1, 'k').box(6, 14, 26, 4, 'k')
  .fill(7, 18, 2, 2, 'D').fill(29, 18, 2, 2, 'D').fill(1, 18, 4, 2, 'D'))

const FURN_CHAIR = furn(paint(16, 16)
  // 등받이: 위 가로대와 살 셋
  .fill(4, 1, 8, 2, 'T').fill(4, 1, 8, 1, 'h').box(3, 0, 10, 4, 'k')
  .fill(4, 4, 1, 5, 'W').fill(11, 4, 1, 5, 'W').fill(6, 4, 1, 4, 'w').fill(9, 4, 1, 4, 'w')
  .dots([[3, 4], [3, 5], [3, 6], [3, 7], [12, 4], [12, 5], [12, 6], [12, 7], [5, 4], [7, 4], [8, 4], [10, 4]], 'k')
  // 방석 앉는 면(윗면), 앞 테
  .fill(3, 8, 10, 3, 'r').fill(3, 8, 10, 1, 'l').fill(4, 9, 8, 1, 'r').box(2, 7, 12, 5, 'k').fill(3, 10, 10, 1, 'R')
  .fill(3, 11, 10, 1, 'w').fill(2, 12, 12, 1, 'k')
  // 다리
  .fill(3, 13, 2, 2, 'W').fill(11, 13, 2, 2, 'W').box(2, 12, 4, 4, 'k').box(10, 12, 4, 4, 'k').fill(3, 13, 1, 2, 'w').fill(11, 13, 1, 2, 'w'))

const FURN_TABLE = furn(paint(32, 18)
  // 2×1칸 식탁: 넓은 윗판(결 무늬)과 식탁보, 찻잔 둘·꽃병, 앞 띠, 다리 넷
  .fill(1, 2, 30, 9, 'T').fill(1, 2, 30, 1, 'h').box(0, 1, 32, 11, 'k')
  .fill(3, 5, 6, 1, 'w').fill(20, 8, 8, 1, 'w').fill(12, 9, 4, 1, 'w')
  .fill(10, 2, 12, 9, 'l').fill(10, 10, 12, 1, 'L').fill(10, 2, 1, 9, 'L').fill(21, 2, 1, 9, 'L')
  .fill(15, 3, 2, 4, 'b').box(14, 2, 4, 6, 'k').dots([[15, 1], [16, 0], [14, 0], [17, 1]], 'r').dots([[15, 0], [16, 1]], 'g')
  .fill(4, 6, 4, 2, 'l').box(3, 5, 6, 4, 'k').dots([[8, 6]], 'k').fill(24, 5, 4, 2, 'l').box(23, 4, 6, 4, 'k').dots([[28, 5]], 'k')
  .fill(1, 12, 30, 2, 'w').fill(1, 13, 30, 1, 'W').fill(0, 14, 32, 1, 'k')
  .fill(2, 15, 2, 2, 'W').fill(28, 15, 2, 2, 'W').box(1, 14, 4, 4, 'k').box(27, 14, 4, 4, 'k').fill(2, 15, 1, 2, 'w').fill(28, 15, 1, 2, 'w')
  .fill(12, 15, 8, 1, 'D'))

// 돌린 식탁(1×2칸, 16×34, v50): 세로로 긴 윗판과 가운데 식탁보, 찻잔 둘·꽃병, 앞 띠, 다리 넷
const FURN_TABLE_R = furn(paint(16, 34)
  .fill(1, 2, 14, 25, 'T').fill(1, 2, 14, 1, 'h').box(0, 1, 16, 27, 'k')
  .fill(3, 6, 1, 5, 'w').fill(11, 20, 1, 5, 'w')
  .fill(4, 2, 8, 25, 'l').fill(4, 26, 8, 1, 'L').fill(4, 2, 1, 25, 'L').fill(11, 2, 1, 25, 'L')
  .fill(7, 12, 2, 4, 'b').box(6, 11, 4, 6, 'k').dots([[7, 10], [8, 9], [6, 9], [9, 10]], 'r').dots([[7, 9], [8, 10]], 'g')
  .fill(6, 5, 4, 2, 'l').box(5, 4, 6, 4, 'k').dots([[10, 5]], 'k').fill(6, 21, 4, 2, 'l').box(5, 20, 6, 4, 'k').dots([[10, 21]], 'k')
  .fill(1, 28, 14, 2, 'w').fill(1, 29, 14, 1, 'W').fill(0, 30, 16, 1, 'k')
  .fill(2, 31, 2, 2, 'W').fill(12, 31, 2, 2, 'W').box(1, 30, 4, 4, 'k').box(11, 30, 4, 4, 'k').fill(2, 31, 1, 2, 'w').fill(12, 31, 1, 2, 'w')
  .fill(5, 31, 6, 1, 'D'))

const FURN_SHELF = (() => {
  const b = paint(16, 16)
  // 틀: 윗면 2줄, 옆널, 안쪽 뒤판 D
  b.fill(1, 0, 14, 16, 'w').box(1, 0, 14, 16, 'k').fill(2, 1, 12, 1, 'h').fill(2, 2, 12, 1, 'T')
  b.fill(13, 3, 1, 12, 'W')
  for (const y0 of [3, 8]) {
    b.fill(3, y0, 10, 4, 'D')
    // 책: 높이와 색이 조금씩 다르다(윗면 빛 한 줄)
    const books: [number, string, number][] = y0 === 3 ? [[3, 'r', 0], [4, 'r', 0], [5, 'b', 1], [6, 'b', 1], [7, 'y', 0], [8, 'e', 1], [9, 'e', 1], [11, 'R', 0]] : [[3, 'b', 0], [4, 'e', 1], [5, 'e', 1], [6, 'r', 0], [7, 'r', 0], [9, 'y', 1], [10, 'b', 0], [11, 'b', 0]]
    for (const [x, c, dy] of books) b.fill(x, y0 + dy, 1, 4 - dy, c)
    b.dots([[10, y0 + 2], [10, y0 + 3], [12, y0 + 3]], 'W')
    b.fill(2, y0 + 4, 12, 1, 'T')
  }
  b.fill(2, 13, 11, 2, 'W').fill(2, 13, 11, 1, 'w').dots([[7, 13], [8, 13]], 'y')
  return furn(b)
})()

const FURN_PLANT = furn(paint(16, 16)
  // 잎 무더기: 그늘 → 몸통 → 빛 순서로 둥글게
  .disc(7.5, 5.5, 5.8, 'k').disc(4.5, 7.2, 3.2, 'k').disc(10.5, 7.2, 3.2, 'k')
  .disc(7.5, 5.5, 5, 'G').disc(7, 5, 4.2, 'g').disc(4.5, 7, 2.5, 'g').disc(10.5, 7, 2.5, 'g')
  .dots([[5, 2], [6, 2], [4, 3], [8, 3], [9, 4], [5, 5], [11, 6], [3, 6], [7, 6]], 'q')
  .dots([[8, 7], [6, 8], [9, 8], [10, 4], [3, 8], [12, 8]], 'G')
  // 토분: 테두리(윗면) → 몸통(아래로 좁아짐)
  .fill(3, 9, 10, 2, 't').fill(3, 9, 10, 1, 'a').fill(4, 9, 8, 1, 'a').box(2, 8, 12, 4, 'k').fill(3, 10, 10, 1, 'u')
  .fill(4, 12, 8, 3, 't').fill(10, 12, 2, 3, 'u').dots([[5, 12]], 'h')
  .dots([[3, 12], [3, 13], [3, 14], [12, 12], [12, 13], [12, 14]], 'k').fill(4, 15, 8, 1, 'k'))

const FURN_LAMP = furn(paint(16, 16)
  // 갓: 위가 좁은 사다리꼴, 불 켜진 천
  .fill(6, 1, 4, 1, 'L').fill(5, 2, 6, 1, 'l').fill(4, 3, 8, 1, 'l').fill(4, 4, 8, 1, 'l').fill(3, 5, 10, 1, 'F')
  .fill(9, 2, 2, 3, 'L').dots([[11, 3], [11, 4]], 'L')
  .dots([[5, 1], [10, 1], [4, 2], [11, 2], [3, 3], [12, 3], [3, 4], [12, 4], [2, 5], [13, 5]], 'k').fill(6, 0, 4, 1, 'k').fill(3, 6, 10, 1, 'k')
  .dots([[6, 2], [5, 3]], 'F')
  // 놋쇠 기둥, 받침
  .fill(7, 7, 2, 6, 'y').fill(8, 7, 1, 6, 'Y').dots([[6, 7], [6, 8], [6, 9], [6, 10], [6, 11], [6, 12], [9, 7], [9, 8], [9, 9], [9, 10], [9, 11], [9, 12]], 'k')
  .fill(4, 13, 8, 2, 'y').fill(4, 14, 8, 1, 'Y').box(3, 12, 10, 4, 'k').fill(5, 13, 2, 1, 'F'))

const FURN_STOVE = furn(paint(16, 16)
  // 연통: 위로 뻗는 쇠 관
  .fill(10, 0, 3, 4, 'i').fill(10, 0, 1, 4, 'j').box(9, 0, 5, 5, 'k').fill(9, 1, 5, 1, 'k')
  // 무쇠 몸통: 윗면(밝음) → 앞면, 불 창
  .fill(2, 4, 12, 3, 'j').fill(2, 4, 12, 1, 'm').box(1, 3, 14, 11, 'k')
  .fill(2, 7, 12, 6, 'i').fill(12, 7, 2, 6, 'I').fill(2, 7, 12, 1, 'k')
  .fill(4, 8, 7, 4, 'a').box(4, 8, 7, 4, 'k').fill(5, 10, 5, 1, 'f').dots([[6, 9], [8, 9]], 'F').dots([[5, 9], [7, 9], [9, 9]], 'f')
  .dots([[11, 9], [11, 10]], 'y')
  // 다리
  .fill(2, 14, 2, 1, 'I').fill(12, 14, 2, 1, 'I').box(1, 13, 4, 3, 'k').box(11, 13, 4, 3, 'k'))

const FURN_WARDROBE = furn(paint(16, 16)
  // 윗장식(윗면) → 문 두 짝(테 안 판넬), 놋쇠 손잡이, 굽
  .fill(1, 0, 14, 16, 'w').box(1, 0, 14, 16, 'k').fill(2, 1, 12, 1, 'h').fill(2, 2, 12, 1, 'T').fill(1, 3, 14, 1, 'k')
  .fill(7, 4, 1, 10, 'k').fill(8, 4, 1, 10, 'W')
  .box(3, 5, 3, 7, 'W').box(10, 5, 3, 7, 'W').fill(4, 6, 1, 5, 'T').fill(11, 6, 1, 5, 'T')
  .dots([[6, 8], [9, 8]], 'y').dots([[6, 9], [9, 9]], 'Y')
  .fill(13, 4, 1, 10, 'W').fill(2, 13, 12, 1, 'W').fill(1, 14, 14, 1, 'k').fill(2, 15, 2, 1, 'D').fill(12, 15, 2, 1, 'D').fill(4, 15, 8, 1, '.'))

const FURN_CLOCK = furn(paint(16, 16)
  // 둥근 머리(문자판), 진자 창, 굽
  .fill(4, 1, 8, 6, 'w').fill(5, 0, 6, 1, 'k').dots([[4, 0], [11, 0]], '.').dots([[4, 1], [11, 1], [3, 2], [12, 2]], 'k')
  .fill(3, 3, 1, 4, 'k').fill(12, 3, 1, 4, 'k').fill(5, 1, 6, 1, 'h')
  .disc(7.5, 4, 2.9, 'k').disc(7.5, 4, 2.1, 'l').dots([[7, 3], [7, 4], [8, 4]], 'k')
  .fill(4, 7, 8, 7, 'w').fill(3, 7, 1, 7, 'k').fill(12, 7, 1, 7, 'k').fill(4, 7, 8, 1, 'k').fill(11, 8, 1, 6, 'W')
  .fill(6, 8, 4, 5, 'D').box(5, 8, 6, 6, 'k').fill(7, 9, 1, 2, 'Y').fill(7, 11, 2, 2, 'y').dots([[8, 9]], 'Y')
  .fill(3, 14, 10, 1, 'W').box(2, 13, 12, 3, 'k').fill(3, 14, 10, 1, 'W'))

const FURN_CHEST = furn(paint(16, 16)
  // 둥근 뚜껑(윗면 빛) → 몸통 판자, 쇠띠, 놋쇠 자물쇠
  .fill(2, 4, 12, 4, 'T').fill(3, 4, 10, 1, 'h').fill(3, 3, 10, 1, 'k').dots([[2, 4], [13, 4]], 'k').dots([[1, 5], [14, 5], [1, 6], [14, 6], [1, 7], [14, 7]], 'k')
  .fill(2, 7, 12, 1, 'w').fill(1, 8, 14, 1, 'k')
  .fill(2, 9, 12, 5, 'w').fill(2, 11, 12, 1, 'W').fill(13, 9, 1, 5, 'W').fill(1, 9, 1, 6, 'k').fill(14, 9, 1, 6, 'k').fill(1, 14, 14, 1, 'k')
  .fill(4, 4, 1, 10, 'm').fill(11, 4, 1, 10, 'm').dots([[4, 4], [11, 4]], 'l')
  .fill(7, 7, 2, 3, 'y').box(6, 7, 4, 4, 'k').fill(7, 8, 2, 2, 'y').dots([[7, 9]], 'Y').dots([[8, 9]], 'k'))

// ── 바깥 꾸미기(16×16, 풀밭 위): 가구와 같은 입체 칠(윗면 밝게, 앞면 중간, 그늘), 바깥 테 k.
// 걷기를 막는 발밑은 그림 아래 8줄의 불투명 범위다(shore.ts decoFootprint). 옛 그림과 같은 범위를 지킨다:
// 울타리·분수 0~15열, 벤치 1~14, 가로등·등불 5~10, 우체통 7~8, 큰 화분 3~12, 깃발 2~4, 석상 4~11.
const DECO: Pal = {
  ...FURN,
  i: '#4a4c56', // 쇠
  I: '#30313a', // 쇠 그늘
  j: '#7d808c', // 쇠 빛
  C: '#fff6d0', // 불빛 가운데
  o: '#ffd970', // 불빛
  O: '#f2a93b', // 불빛 가장자리
  s: '#c9ccd0', // 돌
  S: '#959ba3', // 돌 그늘
  Z: '#6b717a', // 돌 깊은 그늘
  x: '#e6e8ea', // 돌 빛
  c: '#dff6ff', // 물 빛
  n: '#6cc4ec', // 물
  N: '#3d8fc4', // 물 그늘
  v: '#9a78e0', // 수정 보라
  p: '#6fd9ec', // 수정 하늘
  P: '#e2fcff', // 수정 빛
  h: '#00000030', // 땅 그림자
}
const deco = (b: Brush): Art => art(DECO, b.done())

/** 울타리: 기둥 둘(뾰족 머리)과 가로대 둘. 가로대가 칸 끝까지 가서 옆 칸 울타리와 이어진다 */
const DECO_FENCE = deco(paint(16, 16)
  .fill(0, 7, 16, 2, 'T').fill(0, 9, 16, 1, 'W').fill(0, 6, 16, 1, 'k').fill(0, 10, 16, 1, 'k')
  .fill(0, 12, 16, 1, 'T').fill(0, 13, 16, 1, 'W').fill(0, 11, 16, 1, 'k').fill(0, 14, 16, 1, 'k')
  .fill(2, 4, 3, 12, 'w').fill(4, 4, 1, 12, 'W').fill(2, 4, 1, 12, 'T').box(1, 3, 5, 13, 'k').dots([[1, 3], [5, 3]], '.').fill(2, 2, 3, 1, 'k').dots([[3, 3]], 'h')
  .fill(11, 4, 3, 12, 'w').fill(13, 4, 1, 12, 'W').fill(11, 4, 1, 12, 'T').box(10, 3, 5, 13, 'k').dots([[10, 3], [14, 3]], '.').fill(11, 2, 3, 1, 'k').dots([[12, 3]], 'h')
  .fill(1, 15, 5, 1, 'h').fill(10, 15, 5, 1, 'h'))

/** 벤치(2×1칸, 32×20): 등받이 판자 셋, 앉는 판(윗면), 쇠 팔걸이·다리 */
const DECO_BENCH = deco(paint(32, 20)
  .fill(3, 1, 26, 2, 'T').fill(3, 1, 26, 1, 'h').fill(3, 4, 26, 2, 'T').fill(3, 4, 26, 1, 'h').fill(3, 7, 26, 2, 'T').fill(3, 8, 26, 1, 'w')
  .box(2, 0, 28, 4, 'k').box(2, 3, 28, 4, 'k').box(2, 6, 28, 4, 'k')
  .fill(3, 11, 26, 3, 'T').fill(3, 11, 26, 1, 'h').fill(3, 13, 26, 1, 'w').box(2, 10, 28, 5, 'k').fill(3, 14, 26, 1, 'W')
  .fill(1, 0, 2, 17, 'i').fill(29, 0, 2, 17, 'i').fill(1, 0, 1, 17, 'j').fill(29, 0, 1, 17, 'j').box(0, 0, 4, 18, 'k').box(28, 0, 4, 18, 'k')
  .fill(0, 9, 6, 2, 'i').fill(26, 9, 6, 2, 'i').box(0, 9, 6, 3, 'k').box(26, 9, 6, 3, 'k').fill(1, 10, 4, 1, 'j').fill(27, 10, 4, 1, 'j')
  .fill(14, 15, 4, 3, 'I').box(13, 14, 6, 5, 'k')
  .fill(0, 19, 32, 1, 'h'))

/** 돌린 벤치(1×2칸, 16×36, v50): 세로로 놓인 벤치를 옆에서 비스듬히 본 모습. 왼쪽 등받이 판자 셋, 앉는 판(윗면), 위아래 쇠 팔걸이·다리 */
const DECO_BENCH_R = deco(paint(16, 36)
  // 등받이(왼쪽, 위로 솟는다): 세로 판자 둘
  .fill(1, 1, 4, 28, 'T').fill(1, 1, 1, 28, 'h').fill(3, 1, 1, 28, 'k').fill(4, 1, 1, 28, 'w').box(0, 0, 6, 30, 'k')
  // 앉는 판(윗면, 판자 셋)과 앞 옆면
  .fill(6, 7, 9, 24, 'T').fill(6, 7, 9, 1, 'h').fill(9, 7, 1, 24, 'w').fill(12, 7, 1, 24, 'w').box(5, 6, 11, 26, 'k')
  .fill(6, 32, 9, 1, 'w').fill(6, 33, 9, 1, 'W').fill(5, 34, 11, 1, 'k').fill(5, 32, 1, 2, 'k').fill(15, 32, 1, 2, 'k')
  // 쇠 팔걸이(위·아래 끝, 등받이에서 앉는 판 앞까지)
  .fill(1, 5, 14, 2, 'i').fill(1, 5, 14, 1, 'j').box(0, 4, 16, 4, 'k')
  .fill(1, 26, 14, 2, 'i').fill(1, 26, 14, 1, 'j').box(0, 25, 16, 4, 'k')
  // 다리
  .fill(1, 30, 2, 4, 'I').box(0, 29, 4, 6, 'k').fill(13, 34, 2, 1, 'I').fill(7, 34, 2, 1, 'I')
  .fill(0, 35, 16, 1, 'h'))

/** 가로등: 작은 지붕 → 유리 등롱(안 불빛) → 긴 쇠 기둥(가운데 고리 장식) → 받침 */
function streetLamp(b: Brush, glass: string, glow: string, rim: string, cap: string): Brush {
  b.fill(7, 0, 2, 1, 'k').fill(6, 1, 4, 1, cap).fill(5, 2, 6, 1, cap).dots([[6, 1]], 'h').dots([[5, 1], [10, 1], [4, 2], [11, 2]], 'k').fill(5, 3, 6, 1, 'k')
  b.fill(6, 4, 4, 3, glass).fill(7, 4, 2, 2, glow).fill(6, 6, 4, 1, rim).fill(5, 4, 1, 3, 'k').fill(10, 4, 1, 3, 'k').fill(5, 7, 6, 1, 'k')
  b.fill(7, 8, 2, 6, 'I').fill(7, 8, 1, 6, 'j')
  b.fill(6, 10, 4, 1, 'j').fill(6, 11, 4, 1, 'I').dots([[5, 10], [10, 10], [5, 11], [10, 11]], 'k')
  b.fill(6, 14, 4, 1, 'i').fill(5, 15, 6, 1, 'k').dots([[5, 14], [10, 14]], 'k').dots([[6, 14]], 'j')
  return b
}
const DECO_LAMP = deco(streetLamp(paint(16, 16), 'o', 'C', 'O', 'i'))

/** 우체통: 둥근 지붕 붉은 통(앞에 투입구), 놋쇠 깃발, 나무 기둥 */
const DECO_MAILBOX = deco(paint(16, 16)
  .fill(4, 3, 8, 6, 'r').fill(5, 2, 6, 1, 'r').fill(5, 3, 6, 1, 'h').dots([[5, 3]], 'l').fill(10, 3, 2, 6, 'R').fill(4, 8, 8, 1, 'R')
  .fill(5, 1, 6, 1, 'k').dots([[4, 2], [11, 2]], 'k').fill(3, 3, 1, 6, 'k').fill(12, 3, 1, 6, 'k').fill(3, 9, 10, 1, 'k')
  .fill(5, 5, 5, 1, 'k').fill(5, 6, 5, 1, 'R')
  .fill(13, 2, 2, 2, 'y').box(12, 1, 3, 4, 'k').fill(13, 4, 1, 3, 'k')
  .fill(7, 10, 1, 6, 'w').fill(8, 10, 1, 6, 'D').fill(7, 15, 2, 1, 'k'))

/** 큰 화분: 돌 화분(테두리 윗면 → 몸통), 둥근 덤불과 노란 꽃 */
const DECO_POT = deco(paint(16, 16)
  .disc(7.5, 4.5, 4.9, 'k').disc(7.5, 4.5, 4.1, 'G').disc(7, 4, 3.4, 'g')
  .dots([[5, 2], [6, 2], [4, 3], [9, 2], [7, 3], [10, 4], [5, 5]], 'q').dots([[6, 1], [9, 3], [4, 5], [10, 6], [7, 6]], 'O').dots([[6, 4], [11, 3]], 'o')
  .fill(4, 9, 8, 2, 's').fill(4, 9, 8, 1, 'x').box(3, 8, 10, 4, 'k').fill(4, 10, 8, 1, 'S').fill(5, 8, 6, 1, 'a')
  .fill(4, 12, 8, 3, 's').fill(9, 12, 3, 3, 'S').fill(4, 14, 8, 1, 'S').dots([[3, 12], [3, 13], [3, 14], [12, 12], [12, 13], [12, 14]], 'k').fill(3, 15, 10, 1, 'k'))

/** 깃발: 나무 깃대(금빛 꼭지), 펄럭이는 붉은 깃발에 노란 띠, 돌 받침 */
const DECO_FLAG = deco(paint(16, 16)
  .fill(3, 0, 1, 1, 'y').dots([[2, 0], [4, 0]], 'k')
  .fill(4, 1, 9, 2, 'r').fill(5, 3, 9, 1, 'y').fill(4, 4, 10, 2, 'r').fill(4, 6, 8, 1, 'R').dots([[13, 1], [14, 4]], 'R')
  .fill(4, 0, 9, 1, 'k').dots([[13, 0], [13, 3], [14, 3], [14, 6], [12, 7], [13, 7]], 'k').fill(4, 7, 8, 1, 'k').dots([[14, 1], [14, 2]], 'k').dots([[15, 4], [15, 5]], 'k')
  .fill(3, 1, 1, 14, 'T').dots([[2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [2, 8], [2, 9], [2, 10], [2, 11], [2, 12], [2, 13]], 'k').fill(4, 7, 1, 7, 'k')
  .fill(2, 14, 3, 1, 'S').fill(2, 15, 3, 1, 'k'))

/** 석상: 받침돌 위에 낚싯대를 든 사람 석상(머리·어깨·옷자락, 왼쪽 빛·오른쪽 그늘) */
const DECO_STATUE = deco(paint(16, 16)
  .disc(7.5, 2, 2.2, 'k').disc(7.5, 2, 1.5, 's').dots([[7, 1]], 'x').dots([[8, 2], [8, 3]], 'S')
  .fill(5, 4, 6, 6, 's').fill(9, 4, 2, 6, 'S').fill(5, 4, 1, 6, 'x').box(4, 4, 8, 6, 'k').dots([[4, 4], [11, 4]], '.')
  .fill(6, 7, 4, 1, 'S').fill(7, 5, 1, 2, 'S')
  .fill(12, 0, 1, 8, 'Z').dots([[13, 0], [13, 1], [11, 0]], 'k').fill(11, 6, 2, 1, 'S').dots([[13, 2], [13, 3], [13, 4], [13, 5], [13, 6], [13, 7]], 'k')
  .fill(5, 10, 6, 1, 'x').fill(5, 11, 6, 3, 's').fill(9, 11, 2, 3, 'S').box(4, 9, 8, 6, 'k').fill(5, 9, 6, 1, 'k')
  .fill(5, 14, 6, 1, 'Z').fill(4, 15, 8, 1, 'k').dots([[6, 12], [7, 12]], 'S'))

/** 분수(2×2칸, 32×36): 넓은 돌 수반(물결), 가운데 기둥, 물 뿜는 접시 두 단과 물줄기 */
const DECO_FOUNTAIN = (() => {
  const b = paint(32, 36)
  b.dots([[15, 0], [16, 0], [14, 1], [17, 1], [13, 2], [18, 2], [12, 4], [19, 4], [11, 6], [20, 6]], 'n').dots([[15, 1], [16, 1], [15, 2], [16, 2]], 'c')
  b.fill(12, 3, 8, 2, 'n').fill(12, 3, 8, 1, 'c').box(11, 2, 10, 4, 'k').fill(12, 5, 8, 1, 'S').dots([[11, 2], [20, 2]], '.')
  b.fill(15, 6, 2, 3, 's').fill(16, 6, 1, 3, 'S').dots([[14, 6], [14, 7], [14, 8], [17, 6], [17, 7], [17, 8]], 'k')
  b.dots([[9, 9], [22, 9], [8, 11], [23, 11], [7, 13], [24, 13]], 'n')
  b.fill(9, 9, 14, 3, 'n').fill(10, 9, 12, 1, 'c').box(8, 8, 16, 5, 'k').fill(9, 12, 14, 1, 'S').dots([[8, 8], [23, 8]], '.').dots([[12, 10], [19, 10]], 'c')
  b.fill(14, 13, 4, 6, 's').fill(16, 13, 2, 6, 'S').fill(14, 13, 1, 6, 'x').box(13, 13, 6, 7, 'k')
  // 수반: 위에서 비스듬히 본 타원 테(윗면 빛) → 물(물결·빛)
  const oval = (cy: number, rx: number, ry: number, c: string) => {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)))
      b.fill(16 - half, y, half * 2, 1, c)
    }
  }
  oval(24, 16, 8.5, 'k')
  oval(24, 15, 7.5, 'x')
  oval(24.5, 13, 6, 'N')
  oval(24.5, 12, 5, 'n')
  b.dots([[8, 22], [9, 22], [22, 23], [23, 23], [7, 25], [24, 26], [12, 27], [13, 27], [19, 21]], 'c')
  b.fill(14, 19, 4, 4, 's').fill(16, 19, 2, 4, 'S').dots([[13, 19], [13, 20], [13, 21], [18, 19], [18, 20], [18, 21]], 'k').fill(13, 23, 6, 1, 'N')
  b.fill(1, 28, 30, 5, 's').fill(1, 31, 30, 2, 'S').fill(0, 33, 32, 1, 'k').fill(0, 28, 1, 5, 'k').fill(31, 28, 1, 5, 'k')
  for (let x = 4; x < 30; x += 6) b.fill(x, 28, 1, 3, 'S')
  b.fill(1, 28, 30, 1, 'x').fill(1, 34, 30, 2, 'h')
  return deco(b)
})()

/** 기념 등불: 붉은 지붕과 받침 사이 따뜻한 등롱 */
const DECO_MEMORIAL_LAMP = deco(streetLamp(paint(16, 16), 'o', 'C', 'O', 'r'))
/** 수정 등: 보라 지붕과 하늘빛 수정 등롱 */
const DECO_CRYSTAL_LAMP = deco(streetLamp(paint(16, 16), 'p', 'P', 'v', 'v'))

/** 돌길(걷는 꾸미기, 흙길 칸 위에 덧그린다): 회색 판석을 엇갈려 깐 16×16. 틈은 어두운 줄눈 */
const DECO_STONE_PATH = ((): Art => {
  const b = paint(16, 16).fill(0, 0, 16, 16, 'j')
  const stones: [number, number, number, number][] = [[0, 0, 6, 4], [7, 0, 5, 3], [13, 0, 3, 5], [0, 5, 4, 5], [5, 4, 7, 5], [13, 6, 3, 4], [0, 11, 7, 5], [8, 10, 4, 6], [13, 11, 3, 5]]
  stones.forEach(([x, y, w, h], i) => {
    b.fill(x, y, w, h, i % 3 === 1 ? 'S' : 's').fill(x, y, w, 1, 'h').fill(x, y + h - 1, w, 1, i % 3 === 1 ? 'J' : 'S')
  })
  return art({ s: '#a9adb1', S: '#8f9499', h: '#c3c7ca', j: '#6a6f75', J: '#7d8287' }, b.done())
})()

// ── 계절 꾸미기(v54, 계절 도감 보상): 16×N. 키 큰 것은 잎·갓을 위에 두어 걷기 막음(아래 8줄)이 줄기·받침 폭이 되게 한다
const SEASON: Pal = {
  ...DECO,
  A: '#ffe6ee', // 벚꽃 빛
  B: '#f6b6ca', // 벚꽃
  E: '#d988a5', // 벚꽃 그늘
  d: '#5e3b38', // 벚나무 껍질
  H: '#f9be55', // 단풍 빛
  J: '#e46a38', // 단풍
  K: '#b3402b', // 단풍 그늘
  M: '#f8fbfd', // 눈
  Q: '#dce5ee', // 눈 그늘
  U: '#a9b8c8', // 눈 깊은 그늘
  X: '#26262c', // 숯·모자
  z: '#f0882c', // 당근
}
const season = (b: Brush): Art => art(SEASON, b.done())

/** 잎 덩어리 여러 개(바깥 테 k → 그늘 → 바탕 → 빛)를 칠하는 나무 갓 */
function crown(b: Brush, blobs: readonly (readonly [number, number, number])[], shade: string, base: string, light: string): Brush {
  for (const [x, y, r] of blobs) b.disc(x, y, r + 1, 'k')
  for (const [x, y, r] of blobs) b.disc(x, y, r, shade)
  for (const [x, y, r] of blobs) b.disc(x - 0.6, y - 0.8, r - 1, base)
  for (const [x, y, r] of blobs) b.disc(x - 1.4, y - 1.8, Math.max(0.8, r - 3.2), light)
  return b
}

/** 벚나무(봄): 넓게 퍼진 분홍 꽃 갓 아래로 검붉은 줄기가 두 갈래로 갈라진다. 흰 꽃잎 점 */
const DECO_CHERRY_TREE = (() => {
  const b = crown(paint(16, 30), [[3.5, 10, 3.3], [12, 10, 3.3], [8, 9.5, 4.5], [5, 5.5, 4], [11, 5.5, 4], [8, 3.5, 3]], 'E', 'B', 'B')
  b.dots([[4, 3], [5, 3], [8, 1], [9, 1], [11, 3], [12, 3], [7, 6], [2, 7], [13, 7], [10, 8]], 'A').dots([[3, 4], [9, 2], [6, 8], [12, 6], [2, 9], [14, 9], [9, 5]], 'l')
  // 줄기·두 갈래 가지(갓 밑으로 드러난다)
  b.fill(7, 15, 2, 13, 'd').fill(7, 15, 1, 13, 'W').fill(6, 16, 1, 12, 'k').fill(9, 16, 1, 12, 'k')
  b.dots([[6, 14], [5, 13], [4, 12], [9, 14], [10, 13], [11, 12]], 'd').dots([[6, 15], [5, 14], [4, 13], [9, 15], [10, 14], [11, 13], [3, 12], [12, 12]], 'k')
  b.dots([[6, 27], [9, 27]], 'd').dots([[5, 27], [10, 27]], 'k').fill(4, 28, 8, 1, 'k').fill(5, 29, 7, 1, 'h')
  return season(b)
})()

/** 단풍나무(가을): 곧은 회갈색 줄기, 둥글게 솟은 붉은·주황 갓에 노란 잎 점 */
const DECO_MAPLE_TREE = season(crown(paint(16, 30)
  .fill(7, 15, 2, 13, 'W').fill(7, 15, 1, 13, 'w').fill(6, 15, 1, 13, 'k').fill(9, 15, 1, 13, 'k').dots([[5, 15], [10, 16]], 'W')
  .dots([[6, 27], [9, 27]], 'W').dots([[5, 27], [10, 27]], 'k').fill(4, 28, 8, 1, 'k').fill(5, 29, 7, 1, 'h'),
  [[8, 11, 5], [4.5, 9, 3.6], [11.5, 9, 3.6], [8, 5.5, 5]], 'K', 'J', 'H')
  .dots([[5, 4], [10, 7], [3, 10], [12, 12], [7, 9], [9, 3]], 'y').dots([[6, 13], [10, 13], [4, 12]], 'K'))

/** 파라솔(여름): 꼭지에서 퍼지는 빨강·흰 줄무늬 갓(아래 끝은 그늘, 가장자리 물결 술), 흰 쇠 기둥, 둥근 돌 받침 */
const DECO_PARASOL = (() => {
  const b = paint(16, 30)
  // 갓: 꼭지(7.5, -1)에서 아래로 넓어지는 낮은 원뿔. 꼭지에서 본 각도로 여덟 조각을 번갈아 칠한다
  for (let y = 1; y <= 8; y++) {
    const half = Math.min(7.5, 0.5 + y)
    for (let x = Math.ceil(7.5 - half); x <= Math.floor(7.5 + half); x++) {
      const t = Math.atan2(x - 7.5, y + 1.5) / (Math.PI / 2)
      const red = Math.floor(t * 3.2 + 10) % 2 === 0
      const low = y >= 7
      b.dots([[x, y]], red ? (low ? 'R' : 'r') : low ? 'L' : 'l')
    }
  }
  for (let y = 1; y <= 8; y++) {
    const half = Math.min(7.5, 0.5 + y)
    b.dots([[Math.ceil(7.5 - half) - (y < 8 ? 1 : 0), y], [Math.floor(7.5 + half) + (y < 8 ? 1 : 0), y]], 'k')
  }
  b.fill(7, 0, 2, 1, 'k').dots([[6, 1], [9, 1]], 'k').fill(0, 9, 16, 1, 'k')
  for (let x = 1; x < 15; x += 3) b.dots([[x, 9], [x + 1, 9]], 'R').dots([[x, 10]], 'k')
  // 기둥과 받침
  b.fill(7, 10, 2, 15, 'x').fill(8, 10, 1, 15, 's').fill(6, 13, 4, 1, 'S').dots([[6, 12], [9, 12]], 'k')
  b.fill(5, 25, 6, 2, 's').fill(5, 25, 6, 1, 'x').fill(9, 26, 2, 1, 'S').box(4, 24, 8, 4, 'k').fill(5, 28, 6, 1, 'Z').fill(4, 29, 8, 1, 'h')
  return season(b)
})()

/** 눈사람(겨울): 눈덩이 셋(아래가 크다), 숯 눈·단추, 당근 코, 붉은 목도리, 나뭇가지 팔, 검은 모자 */
const DECO_SNOWMAN = season(paint(16, 26)
  .disc(7.5, 20, 6.2, 'k').disc(7.5, 20, 5.4, 'Q').disc(7, 19.4, 4.4, 'M').fill(3, 23, 10, 1, 'U').dots([[11, 21], [12, 20]], 'U')
  .disc(7.5, 12.5, 4.6, 'k').disc(7.5, 12.5, 3.8, 'Q').disc(7, 12, 2.9, 'M').dots([[10, 14]], 'U')
  .disc(7.5, 6.5, 3.4, 'k').disc(7.5, 6.5, 2.6, 'Q').disc(7.1, 6.1, 1.8, 'M')
  .fill(4, 9, 8, 2, 'r').fill(4, 10, 8, 1, 'R').dots([[3, 9], [12, 9], [3, 10], [12, 10]], 'k').fill(9, 11, 2, 3, 'r').dots([[10, 13]], 'R')
  .dots([[6, 6], [9, 6]], 'X').dots([[8, 7], [9, 7]], 'z').dots([[10, 7]], 'O')
  .dots([[7, 12], [7, 14]], 'X')
  .dots([[3, 12], [2, 11], [1, 10], [0, 9], [1, 8], [12, 12], [13, 11], [14, 10], [15, 9], [14, 8]], 'W').dots([[2, 12], [1, 11], [13, 12], [14, 11]], 'D')
  .fill(4, 3, 7, 1, 'X').fill(5, 0, 5, 3, 'X').fill(5, 2, 5, 1, 'r').dots([[5, 0]], 'I')
  .fill(3, 25, 10, 1, 'h'))

/** 집 외관(isle.ts HOUSE_SPRITES의 1~4단계)·집 안 타일·가구 10종·바깥 꾸미기 10종 */
export const HOUSE_ART: Record<string, Art> = {
  hut: hut(),
  cottage: cottage(),
  house: house(),
  manor: manor(),
  'furn-bed': FURN_BED,
  'furn-bed-r': FURN_BED_R,
  'furn-chair': FURN_CHAIR,
  'furn-table': FURN_TABLE,
  'furn-table-r': FURN_TABLE_R,
  'furn-shelf': tallen(FURN_SHELF, 3, 8, 1),
  'furn-plant': FURN_PLANT,
  'furn-lamp': tallen(FURN_LAMP, 9, 10, 7),
  'furn-stove': tallen(FURN_STOVE, 1, 2, 5),
  'furn-wardrobe': tallen(FURN_WARDROBE, 6, 11, 2),
  'furn-clock': tallen(FURN_CLOCK, 9, 11, 4),
  'furn-chest': FURN_CHEST,
  'deco-stonePath': DECO_STONE_PATH,
  'deco-fence': DECO_FENCE,
  'deco-bench': DECO_BENCH,
  'deco-bench-r': DECO_BENCH_R,
  'deco-lamp': tallen(DECO_LAMP, 9, 10, 14),
  'deco-crystalLamp': tallen(DECO_CRYSTAL_LAMP, 9, 10, 12),
  'deco-memorialLamp': tallen(DECO_MEMORIAL_LAMP, 9, 10, 12),
  'deco-mailbox': tallen(DECO_MAILBOX, 12, 13, 4),
  'deco-pot': DECO_POT,
  'deco-flag': tallen(DECO_FLAG, 10, 11, 14),
  'deco-statue': tallen(DECO_STATUE, 12, 13, 6),
  'deco-fountain': DECO_FOUNTAIN,
  'deco-cherryTree': DECO_CHERRY_TREE,
  'deco-mapleTree': DECO_MAPLE_TREE,
  'deco-parasol': DECO_PARASOL,
  'deco-snowman': DECO_SNOWMAN,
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
