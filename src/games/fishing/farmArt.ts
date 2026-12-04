// 내 농장 그림(개인 농장 설계 §8). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명). 캔버스 내부 색은 낚시 캔버스 예외.
// 갈린 흙(16×16), 작물 8종 × 4단계(씨앗·새싹·자람·다 자람, 16×16, 흙 위에 얹는다), 공사 예정지 표지판(16×16),
// 출하함(16×16), 창고(32×32, 2×2칸), 설비 5곳(32×32), 우리 3곳(64×48, 4×3칸), 닭·소·돼지(16×16).
// farmScene이 농장 상태로 그릴 자리를 정하고 장면(scene.ts)이 덧그린다. 설비·우리 그림은 아래 작은 붓(paint)으로 짠다.
import { ANIMALS, MACHINES, type AnimalId, type CropId, type FacilityId } from './farm/data.ts'
import { FARM_BEDS, FARM_BIN, FARM_SITE_IDS, FARM_SITES, FARM_STORAGE, farmBeds, farmCropCells, type FarmCropCell } from './maps/farm.ts'
import type { FarmState } from './farm/state.ts'

type Art = { w: number; h: number; rows: string[]; palette: Record<string, string> }
const art = (palette: Record<string, string>, rows: string[]): Art => ({ w: rows[0].length, h: rows.length, rows, palette })

const SOIL = { d: '#5a3b24', s: '#7a5233', l: '#93653f', k: '#4a2f1c' }

/** 갈린 흙 한 칸: 가로 이랑 골 두 줄 */
const FARM_SOIL = art(SOIL, [
  'kkkkkkkkkkkkkkkk',
  'kssssssssssssssk',
  'ksllslssllsslssk',
  'ksssssssssssssss',
  'kddddddddddddddk',
  'kssssssssssssssk',
  'kslsslllsslsllsk',
  'ksssssssssssssss',
  'kssssssssssssssk',
  'kddddddddddddddk',
  'kssssssssssssssk',
  'ksllsslssllslssk',
  'ksssssssssssssss',
  'kddddddddddddddk',
  'kssssssssssssssk',
  'kkkkkkkkkkkkkkkk',
])

/** 작물마다 잎 색(g 밝음·G 그늘)과 다 자란 그림 */
const LEAF: Readonly<Record<CropId, { g: string; G: string }>> = {
  radish: { g: '#6fbf4a', G: '#3f8a2e' },
  wheat: { g: '#c9c25a', G: '#9a9238' },
  potato: { g: '#5fae46', G: '#3a7a2c' },
  pumpkin: { g: '#5aa842', G: '#356f26' },
  carrot: { g: '#7cc95a', G: '#4a9135' },
  onion: { g: '#6cc070', G: '#3e8a46' },
  tomato: { g: '#4f9e3c', G: '#2f6b24' },
  berry: { g: '#5cb04a', G: '#357a2a' },
}

/** 0단계: 흙을 덮은 작은 둔덕과 씨앗 */
const seedRows = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '.....kkkkkk.....',
  '....kllllllk....',
  '...klslssslsk...',
  '...kssssssssk...',
  '....kkkkkkkk....',
  '................',
]
/** 1단계: 새싹 두 잎 */
const sproutRows = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '......g..g......',
  '.....gGg.gGg....',
  '.....gGGgGGg....',
  '......ggGgg.....',
  '.......Gg.......',
  '.....kkGgkk.....',
  '....kllGgllk....',
  '...klssssslsk...',
  '....kkkkkkkk....',
  '................',
]
/** 2단계: 잎이 무성하다(밀은 줄기) */
const growRows = [
  '................',
  '................',
  '................',
  '.......g........',
  '....g..gG..g....',
  '...gGg.gG.gGg...',
  '...gGGggGgGGg...',
  '....gGGgGGGg....',
  '..g..gGGGGg..g..',
  '..gGg.gGGGg.gGg.',
  '...gGGggGggGGg..',
  '....kgGGGGGgk...',
  '...kllgGGGgllk..',
  '...klssssssssk..',
  '....kkkkkkkkk...',
  '................',
]
const wheatGrowRows = [
  '................',
  '................',
  '................',
  '....g...g...g...',
  '....g..gG..gG...',
  '...gG..gG..gG...',
  '...gG.gG..gG.g..',
  '....gGgG..gGgG..',
  '....gGg..gGg.G..',
  '.....gG.gGg.gG..',
  '.....gGgGg.gG...',
  '....kkGgGgGgk...',
  '...kllGGGGGllk..',
  '...klssssssssk..',
  '....kkkkkkkkk...',
  '................',
]

const RIPE: Readonly<Record<CropId, Art>> = {
  // 흰 무 머리가 흙 위로 솟고 잎이 무성
  radish: art({ ...SOIL, g: LEAF.radish.g, G: LEAF.radish.G, w: '#f4f1e6', W: '#d9d3c0', p: '#e48aa0' }, [
    '................',
    '....g.....g.....',
    '...gGg.g.gGg....',
    '...gGGgGgGGg....',
    '....gGGGGGg.....',
    '.....gGGGg......',
    '......gGg.......',
    '.....wwwwww.....',
    '....wwwwwwWw....',
    '....wwwwwwWw....',
    '....pwwwwwWp....',
    '...kpwwwwwWpk...',
    '...klpwwwwpllk..',
    '...klssssssssk..',
    '....kkkkkkkkk...',
    '................',
  ]),
  // 고개 숙인 황금 이삭
  wheat: art({ ...SOIL, y: '#e8c55a', Y: '#b8932f', g: LEAF.wheat.g, G: LEAF.wheat.G }, [
    '................',
    '...yy....yy.....',
    '..yYyy..yYyy.y..',
    '..yyYy..yyYyyYy.',
    '...yYy...yYyyy..',
    '....yG....yGy...',
    '....gG..y.gG....',
    '....gG.yYygG....',
    '.....gGyyYgG....',
    '.....gG.yGg.....',
    '.....gGgGg......',
    '....kkGgGgkk....',
    '...kllGGGGGllk..',
    '...klssssssssk..',
    '....kkkkkkkkk...',
    '................',
  ]),
  // 꽃 핀 덤불과 흙 위로 드러난 감자
  potato: art({ ...SOIL, g: LEAF.potato.g, G: LEAF.potato.G, f: '#f0e6f5', F: '#c9a6d8', t: '#c9975a', T: '#9a6a38' }, [
    '................',
    '.....f...f......',
    '....fFf.fFf.....',
    '...gGfggGfgg....',
    '..gGGgGGgGGGg...',
    '..gGGGGgGGGGg...',
    '...gGGGGGGGg....',
    '..gGGgGGGgGGg...',
    '...gGGGGGGGg....',
    '....gGGGGGg.....',
    '.....gGGGg......',
    '..ttkkkGkktt....',
    '.tTTtllGlltTTt..',
    '..ttlsssssstt...',
    '....kkkkkkkkk...',
    '................',
  ]),
  // 넝쿨 위 큰 주황 호박
  pumpkin: art({ ...SOIL, g: LEAF.pumpkin.g, G: LEAF.pumpkin.G, o: '#f08a24', O: '#c2621a', h: '#ffb35a', b: '#6b4a2b' }, [
    '................',
    '................',
    '......bb........',
    '.gG...b.....gG..',
    'gGGg..b....gGGg.',
    '.gG.ooooooo.gG..',
    '...oohoOoohoo...',
    '..oohooOoohooo..',
    '..ohooOooOohoo..',
    '..ohooOooOoOoo..',
    '..oooOooOoOOoo..',
    '..OoooOooOoOoO..',
    '...OOoOooOoOO...',
    '..kkOOOOOOOOkk..',
    '...kkkkkkkkkk...',
    '................',
  ]),
  // 깃털 잎과 주황 당근 머리
  carrot: art({ ...SOIL, g: LEAF.carrot.g, G: LEAF.carrot.G, o: '#f0811e', O: '#c65f12' }, [
    '................',
    '..g.g...g.g.....',
    '..gGg.g.gGg.g...',
    '...gGgGgGg.gG...',
    '..g.gGGGGgGg....',
    '..gGggGGGGg.....',
    '...gGgGGGg......',
    '.....gGGg.......',
    '......gG........',
    '.....ooooo......',
    '.....oOooO......',
    '....kooOoOk.....',
    '...kllooOolllk..',
    '...klssssssssk..',
    '....kkkkkkkkk...',
    '................',
  ]),
  // 곧게 선 줄기와 자줏빛 양파
  onion: art({ ...SOIL, g: LEAF.onion.g, G: LEAF.onion.G, v: '#b0679e', V: '#7f4370', w: '#efe1ea' }, [
    '................',
    '.....g...g......',
    '.....gG..gG..g..',
    '..g..gG..gG.gG..',
    '..gG.gG..gG.gG..',
    '..gG.gG.gG.gG...',
    '...gGgG.gGgG....',
    '...gGgGgGgG.....',
    '....gGgGgG......',
    '.....gGgG.......',
    '.....vvvvv......',
    '....vwvvvVv.....',
    '...kvwvvvVvk....',
    '...klvvVVvllk...',
    '....kkkkkkkk....',
    '................',
  ]),
  // 지지대에 묶인 줄기와 빨간 토마토
  tomato: art({ ...SOIL, g: LEAF.tomato.g, G: LEAF.tomato.G, r: '#e2412f', R: '#a8281c', h: '#ff8a70', b: '#a87a4a' }, [
    '.......b........',
    '.....g.b.g......',
    '....gGgbgGg.....',
    '...rr.gbg.rr....',
    '..rhrRgbgrhrR...',
    '..rrRR.bgrrRR...',
    '...RR.gbg.RR....',
    '....gGgbgGg.....',
    '...gG.rbrr.Gg...',
    '...g.rhrrRR.g...',
    '.....rrRRRR.....',
    '.....kRRbRk.....',
    '...kllllbllllk..',
    '...klssssssssk..',
    '....kkkkkkkkk...',
    '................',
  ]),
  // 낮게 깔린 잎과 빨간 딸기
  berry: art({ ...SOIL, g: LEAF.berry.g, G: LEAF.berry.G, r: '#e8344a', R: '#b01e34', y: '#ffe08a', f: '#ffffff' }, [
    '................',
    '................',
    '................',
    '................',
    '.....f...g......',
    '....fyf.gGg.....',
    '...g.f.gGGGg.g..',
    '..gGg.gGGgGGgGg.',
    '.gGGGgGGGGgGGGg.',
    '.gGrrgGgGGrrGg..',
    '..rryrgGgGryrr..',
    '..rrrRkGgkrrRr..',
    '..kRRllGGllRRk..',
    '...klssssssssk..',
    '....kkkkkkkkk...',
    '................',
  ]),
}

/** 공사 예정지 표지판 */
const FARM_SIGN = art({ k: '#3b2a1e', w: '#d9b27a', W: '#b88a52', p: '#8b5a2b', r: '#d8483a', y: '#f2c94c' }, [
  '................',
  '................',
  '.kkkkkkkkkkkkkk.',
  '.kwwwwwwwwwwwWk.',
  '.kwyyyyyyyyyyWk.',
  '.kwyrrrrrrrryWk.',
  '.kwyyyyyyyyyyWk.',
  '.kwwrrrwwrrrwWk.',
  '.kWWWWWWWWWWWWk.',
  '.kkkkkkpkkkkkkk.',
  '.......pk.......',
  '.......pk.......',
  '.......pk.......',
  '.......pk.......',
  '......kppk......',
  '................',
])

/** 출하함: 뚜껑 달린 나무 상자 */
const BIN_ART = art({ k: '#3b2a1e', w: '#c08a4c', W: '#8b5a2b', l: '#e0b070', m: '#9aa3ad', g: '#00000033' }, [
  '................',
  '................',
  '..kkkkkkkkkkkk..',
  '.kllllllllllllk.',
  '.kllllllllllllk.',
  '.kWWWWWmmWWWWWk.',
  '.kkkkkkmmkkkkkk.',
  '.kwwwwwwwwwwwwk.',
  '.kwWwwwwwwwwWwk.',
  '.kwwwwwwwwwwwwk.',
  '.kwWwwwwwwwwWwk.',
  '.kwwwwwwwwwwwwk.',
  '.kWWWWWWWWWWWWk.',
  '.kkkkkkkkkkkkkk.',
  '..gggggggggggg..',
  '................',
])

/** 창고: 빨간 지붕 헛간(2×2칸) */
const STORAGE_ART = art({ k: '#3b2a1e', r: '#b8433a', R: '#8a2f28', h: '#d86a5a', w: '#d9b27a', W: '#a8804a', d: '#6b4a2b', x: '#efe6cc', g: '#00000033' }, [
  '................................',
  '...............kk...............',
  '.............kkrrkk.............',
  '...........kkrrrrrrkk...........',
  '.........kkrrhrrrrhrrkk.........',
  '.......kkrrrhrrrrrrhrrrkk.......',
  '.....kkrrrrhrrrrrrrrhrrrrkk.....',
  '...kkrrrrrhrrrrrrrrrrhrrrrrkk...',
  '.kkRRRRRRRRRRRRRRRRRRRRRRRRRRkk.',
  '.kkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.',
  '..kwwwwwwwwwwwwwwwwwwwwwwwwwwk..',
  '..kwWwwwwwwwwwwkkwwwwwwwwwwWwk..',
  '..kwWwwwwwwwwwkxxkwwwwwwwwwWwk..',
  '..kwWwwwwwwwwwkxxkwwwwwwwwwWwk..',
  '..kwWwwwwwwwwwwkkwwwwwwwwwwWwk..',
  '..kwWwwwwwwwwwwwwwwwwwwwwwwWwk..',
  '..kwWwwwwkkkkkkkkkkkkkkwwwwWwk..',
  '..kwWwwwwkxdddddddddxkwwwwwWwk..',
  '..kwWwwwwkdxdddddddxdkwwwwwWwk..',
  '..kwWwwwwkddxdddddxddkwwwwwWwk..',
  '..kwWwwwwkdddxdddxdddkwwwwwWwk..',
  '..kwWwwwwkddddxdxddddkwwwwwWwk..',
  '..kwWwwwwkdddddxdddddkwwwwwWwk..',
  '..kwWwwwwkddddxdxddddkwwwwwWwk..',
  '..kwWwwwwkdddxdddxdddkwwwwwWwk..',
  '..kwWwwwwkddxdddddxddkwwwwwWwk..',
  '..kwWwwwwkdxdddddddxdkwwwwwWwk..',
  '..kwWwwwwkxdddddddddxkwwwwwWwk..',
  '..kWWWWWWkkkkkkkkkkkkkkWWWWWWk..',
  '..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..',
  '...gggggggggggggggggggggggggg...',
  '................................',
])


// ── 설비·우리 그림: 글자 격자에 칠하는 작은 붓 ──
export type Brush = {
  /** 사각형 채우기 */
  fill: (x: number, y: number, w: number, h: number, c: string) => Brush
  /** 사각형 테두리 */
  box: (x: number, y: number, w: number, h: number, c: string) => Brush
  /** 원(가운데 cx, cy, 반지름 r) 채우기 */
  disc: (cx: number, cy: number, r: number, c: string) => Brush
  /** 가운데 cx에서 아래로 넓어지는 지붕(y 줄에서 폭 w0 → 줄마다 양쪽 1칸씩) */
  roof: (cx: number, y: number, h: number, w0: number, c: string, edge: string) => Brush
  /** 점 여러 개 */
  dots: (pts: readonly (readonly [number, number])[], c: string) => Brush
  done: () => string[]
}
/** 작은 붓: w×h 투명 칸에 그리고 done()으로 행 문자열을 낸다(마을 등대 그림 lighthouseArt.ts도 쓴다) */
export function paint(w: number, h: number): Brush {
  const g = Array.from({ length: h }, () => Array<string>(w).fill('.'))
  const put = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < w && y < h) g[y][x] = c }
  const b: Brush = {
    fill: (x, y, fw, fh, c) => { for (let j = y; j < y + fh; j++) for (let i = x; i < x + fw; i++) put(i, j, c); return b },
    box: (x, y, fw, fh, c) => {
      for (let i = x; i < x + fw; i++) { put(i, y, c); put(i, y + fh - 1, c) }
      for (let j = y; j < y + fh; j++) { put(x, j, c); put(x + fw - 1, j, c) }
      return b
    },
    disc: (cx, cy, r, c) => {
      for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) put(i, j, c)
      return b
    },
    roof: (cx, y, rh, w0, c, edge) => {
      for (let j = 0; j < rh; j++) {
        const half = Math.floor(w0 / 2) + j
        for (let i = cx - half; i < cx + half; i++) put(i, y + j, c)
        put(cx - half - 1, y + j, edge)
        put(cx + half, y + j, edge)
      }
      return b
    },
    dots: (pts, c) => { for (const [x, y] of pts) put(x, y, c); return b },
    done: () => g.map((r) => r.join('')),
  }
  return b
}

const WOOD = { k: '#3b2a1e', w: '#b07a44', W: '#8b5a2b', l: '#d39a5a', g: '#00000033' }

/** 조리대: 줄무늬 차양 아래 돌 조리대와 김 나는 솥 */
const STOVE_ART = art({ ...WOOD, r: '#d8483a', R: '#a8322a', c: '#f2e6cf', s: '#9aa0a6', S: '#6c7278', t: '#c3c8cc', p: '#2b2b33', e: '#eef2f5' },
  paint(32, 32)
    .fill(3, 7, 2, 23, 'W').fill(27, 7, 2, 23, 'W')
    .roof(16, 1, 4, 22, 'r', 'k').fill(2, 5, 28, 3, 'r').fill(2, 8, 28, 1, 'k')
    .dots([[6, 6], [10, 6], [14, 6], [18, 6], [22, 6], [26, 6], [8, 3], [12, 3], [16, 3], [20, 3], [24, 3]], 'c')
    .fill(2, 18, 28, 12, 's').fill(2, 18, 28, 2, 't').box(2, 18, 28, 12, 'k')
    .fill(3, 23, 26, 1, 'S').fill(9, 20, 1, 3, 'S').fill(21, 24, 1, 5, 'S').fill(14, 24, 1, 5, 'S')
    .fill(11, 13, 10, 5, 'p').fill(10, 13, 12, 1, 'k').fill(12, 17, 8, 1, 'k')
    .dots([[13, 11], [14, 10], [17, 11], [18, 9], [15, 9], [16, 12]], 'e')
    .fill(3, 30, 26, 1, 'g')
    .done())

/** 오븐: 벽돌 돔과 불빛 나는 아궁이, 굴뚝 */
const OVEN_ART = art({ k: '#3b2a1e', b: '#b5533c', B: '#843a2a', h: '#d8765a', d: '#2a1a14', o: '#f08a24', y: '#ffd166', s: '#9aa0a6', g: '#00000033' },
  paint(32, 32)
    .fill(22, 1, 4, 9, 'B').box(22, 1, 4, 9, 'k').fill(23, 2, 2, 1, 's')
    .disc(15.5, 17, 12, 'k').disc(15.5, 17, 11, 'b')
    .fill(3, 20, 26, 10, 'b').box(3, 20, 26, 10, 'k')
    .dots([[8, 10], [14, 8], [20, 10], [10, 14], [22, 14], [6, 18], [25, 18], [7, 23], [24, 23], [8, 27], [23, 27]], 'B')
    .dots([[11, 9], [17, 9], [7, 15], [24, 15]], 'h')
    .disc(15.5, 22, 5, 'k').fill(10, 22, 12, 7, 'k').disc(15.5, 22, 4, 'd').fill(11, 22, 10, 6, 'd')
    .fill(12, 25, 8, 2, 'o').fill(13, 24, 6, 1, 'y').dots([[14, 23], [17, 23]], 'y')
    .fill(3, 30, 26, 1, 'g')
    .done())

/** 사료 분쇄기: 작은 헛간 앞 맷돌과 깔때기, 자루 */
const MILL_ART = art({ ...WOOD, r: '#7a8a3a', R: '#56632a', s: '#a8adb2', S: '#767c82', n: '#e2cf9a', N: '#b89c5e' },
  paint(32, 32)
    .roof(16, 2, 8, 6, 'r', 'k').fill(5, 10, 22, 1, 'R')
    .fill(5, 11, 22, 19, 'w').box(5, 11, 22, 19, 'k').dots([[9, 12], [9, 16], [9, 20], [9, 24], [9, 28], [22, 13], [22, 17], [22, 21], [22, 25]], 'W')
    .fill(12, 20, 8, 10, 'W').box(12, 20, 8, 10, 'k')
    .fill(20, 12, 10, 4, 'S').fill(21, 16, 8, 2, 'S').fill(23, 18, 4, 3, 'S').box(20, 12, 10, 4, 'k')
    .disc(8, 24, 5, 'k').disc(8, 24, 4, 's').disc(8, 24, 1, 'S').dots([[6, 22], [10, 26]], 'S')
    .fill(22, 23, 7, 7, 'n').box(22, 23, 7, 7, 'k').fill(23, 23, 5, 1, 'N').fill(24, 22, 3, 1, 'k')
    .fill(3, 30, 26, 1, 'g')
    .done())

/** 유제품 가공기: 흰 벽 파란 지붕 헛간과 우유 통 */
const DAIRY_ART = art({ ...WOOD, r: '#4f7fc0', R: '#355b8f', h: '#7fa8dc', v: '#efeee8', V: '#c9c6bb', s: '#c3c8cc', S: '#868c92' },
  paint(32, 32)
    .roof(16, 2, 8, 6, 'r', 'k').dots([[13, 4], [17, 6], [11, 7], [20, 8]], 'h').fill(4, 10, 24, 1, 'R')
    .fill(5, 11, 22, 19, 'v').box(5, 11, 22, 19, 'k').fill(6, 26, 20, 3, 'V')
    .fill(10, 15, 6, 5, 'R').box(10, 15, 6, 5, 'k').fill(12, 16, 2, 3, 'h')
    .fill(18, 18, 6, 12, 'W').box(18, 18, 6, 12, 'k')
    .fill(24, 21, 6, 9, 's').box(24, 21, 6, 9, 'k').fill(25, 19, 4, 2, 'S').fill(24, 24, 6, 1, 'S')
    .fill(3, 30, 26, 1, 'g')
    .done())

/** 훈제기: 검은 나무 훈제실, 굴뚝 연기, 문틈 불빛 */
const SMOKER_ART = art({ ...WOOD, d: '#4a3a30', D: '#30251e', r: '#2e2a2a', o: '#f08a24', e: '#c9ccd0', E: '#9ea3a8', s: '#8a8f94' },
  paint(32, 32)
    .fill(19, 3, 4, 7, 's').box(19, 3, 4, 7, 'k')
    .dots([[20, 1], [21, 0], [23, 2], [18, 0]], 'e').dots([[22, 0], [19, 2], [24, 1]], 'E')
    .roof(15, 7, 5, 14, 'r', 'k').fill(6, 12, 19, 1, 'k')
    .fill(7, 13, 17, 17, 'd').box(7, 13, 17, 17, 'k').dots([[10, 14], [10, 19], [10, 24], [20, 15], [20, 20], [20, 25]], 'D')
    .fill(12, 18, 7, 12, 'D').box(12, 18, 7, 12, 'k').fill(13, 28, 5, 1, 'o').fill(17, 23, 1, 2, 'o')
    .fill(25, 22, 5, 8, 'W').box(25, 22, 5, 8, 'k').fill(26, 24, 3, 1, 'w').fill(26, 27, 3, 1, 'w')
    .fill(5, 30, 22, 1, 'g')
    .done())

/** 우리 바닥·울타리(64×48): 바닥 f/F, 울타리 p(기둥)·P(가로대) */
function penBase(b: Brush): Brush {
  b.fill(1, 1, 62, 46, 'f')
  for (let x = 3; x < 61; x += 7) b.dots([[x, 5], [x + 3, 12], [x + 1, 20], [x + 5, 27], [x + 2, 34], [x + 4, 40]], 'F')
  b.fill(0, 2, 64, 1, 'P').fill(0, 44, 64, 1, 'P').fill(0, 46, 64, 1, 'P').fill(0, 2, 1, 45, 'P').fill(63, 2, 1, 45, 'P')
  for (let x = 0; x < 64; x += 9) b.fill(Math.min(x, 61), 0, 3, 4, 'p').fill(Math.min(x, 61), 42, 3, 6, 'p')
  b.fill(61, 0, 3, 4, 'p').fill(61, 42, 3, 6, 'p')
  for (let y = 9; y < 42; y += 9) b.fill(0, y, 2, 3, 'p').fill(62, y, 2, 3, 'p')
  return b
}
const FENCE = { k: '#3b2a1e', p: '#8b5a2b', P: '#c08a4c', g: '#00000033' }

/** 닭장: 짚 바닥, 빨간 지붕 닭집과 경사로, 모이통 */
const COOP_ART = art({ ...FENCE, f: '#d9c27a', F: '#b89c52', r: '#c4473a', R: '#8f2f27', w: '#e8d6b0', W: '#b9a27a', d: '#3b2a1e', y: '#f2c94c', t: '#8b5a2b' },
  penBase(paint(64, 48))
    .roof(16, 3, 7, 14, 'r', 'k').fill(5, 10, 23, 1, 'R')
    .fill(6, 11, 21, 10, 'w').box(6, 11, 21, 10, 'k').fill(7, 19, 19, 1, 'W')
    .fill(14, 14, 5, 7, 'd').fill(18, 21, 3, 2, 't').fill(20, 23, 3, 2, 't').dots([[19, 21], [21, 23]], 'k')
    .fill(44, 9, 12, 4, 't').box(44, 9, 12, 4, 'k').fill(45, 10, 10, 1, 'y')
    .done())

/** 외양간: 흙바닥, 빨간 헛간(흰 X 문), 건초 더미와 물통 */
const BARN_ART = art({ ...FENCE, f: '#a98458', F: '#8a6a42', r: '#b8433a', R: '#8a2f28', x: '#efe6cc', d: '#6b4a2b', y: '#e8c55a', Y: '#b8932f', b: '#5a8fc7', s: '#7a8288' },
  penBase(paint(64, 48))
    .roof(18, 2, 7, 18, 'R', 'k').fill(5, 9, 27, 13, 'r').box(5, 9, 27, 13, 'k').fill(5, 9, 27, 1, 'k')
    .fill(12, 12, 13, 10, 'd').box(12, 12, 13, 10, 'x')
    .dots([[13, 13], [14, 14], [15, 15], [16, 16], [17, 17], [18, 17], [19, 16], [20, 15], [21, 14], [22, 13], [13, 20], [14, 19], [15, 18], [16, 17], [21, 18], [22, 19], [23, 20], [20, 17]], 'x')
    .disc(44, 14, 6, 'Y').disc(44, 13, 5, 'y').dots([[42, 11], [46, 12], [44, 15]], 'Y')
    .fill(51, 30, 10, 5, 's').box(51, 30, 10, 5, 'k').fill(52, 31, 8, 2, 'b')
    .done())

/** 돼지우리: 진흙 바닥과 웅덩이, 판자 움막, 여물통 */
const PEN_ART = art({ ...FENCE, f: '#8a6a4a', F: '#6e523a', m: '#5a4232', M: '#7a5c44', w: '#b07a44', W: '#8b5a2b', d: '#2a1d14', t: '#6b4a2b', o: '#d9c27a' },
  penBase(paint(64, 48))
    .fill(5, 6, 26, 3, 'W').box(5, 6, 26, 3, 'k').fill(6, 9, 2, 12, 'W').fill(28, 9, 2, 12, 'W')
    .fill(8, 9, 20, 12, 'd').fill(8, 9, 20, 3, 'w').fill(8, 12, 20, 1, 'k')
    .disc(46, 34, 7, 'm').disc(48, 33, 4, 'M').disc(40, 37, 3, 'm')
    .fill(44, 10, 14, 5, 't').box(44, 10, 14, 5, 'k').fill(45, 11, 12, 2, 'o')
    .done())

/** 가축(16×16, 오른쪽을 본다. 왼쪽은 뒤집어 그린다) */
const CHICKEN_ART = art({ k: '#2a2135', w: '#f7f4ec', W: '#cfc8b8', r: '#d8343a', y: '#f2a93b' }, [
  '................',
  '................',
  '................',
  '................',
  '..........rr....',
  '.........rwwk...',
  '.........wwkwy..',
  '.........wwwwyy.',
  '...k.....wwww...',
  '..kwk...wwww....',
  '..kwwwwwwwwww...',
  '...wwwwwwwwWw...',
  '...wWwwwwwWWw...',
  '....wwWWWWWw....',
  '......y..y......',
  '.....yy.yy......',
])
const COW_ART = art({ k: '#2a2135', w: '#f4f1ea', b: '#3a3236', p: '#e8a0a8', y: '#e8d9a8' }, [
  '................',
  '................',
  '................',
  '............y.y.',
  '...........kwwwk',
  '.kkkkkkkkkkwkwwk',
  'kwwwbbwwwwwwwwpk',
  'kwwbbbwwwbbwwwpk',
  'kwwbbwwwbbbwwkk.',
  'kwwwwwwwwbbwwk..',
  'kwwwwwwwwwwwwk..',
  '.kwwkkkkkkwwk...',
  '.kwk.....kwk....',
  '.kwk.....kwk....',
  '.kbk.....kbk....',
  '................',
])
const PIG_ART = art({ k: '#2a2135', p: '#f2a7b0', P: '#d9808c' }, [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.........k.k....',
  '..kkkkkkkpkpk...',
  '.kppppppppppkk..',
  'kpppPpppppkpPPk.',
  'kpppppppppppPPk.',
  'kppppppppppppk..',
  '.kpPPPPPPPPPpk..',
  '..kpk....kpk....',
  '..kpk....kpk....',
  '..kkk....kkk....',
  '................',
])

/** 설비 위 "다 됨" 말풍선(12×12): 흰 말풍선 안 김 나는 그릇 */
const DONE_ART = art({ k: '#2a2135', w: '#fffaf0', b: '#d8483a', B: '#a8322a', e: '#9aa0a6' }, [
  '.kkkkkkkkkk.',
  'kwwwwwwwwwwk',
  'kwwwewewwwwk',
  'kwwwwewewwwk',
  'kwwwewewwwwk',
  'kwbbbbbbbbwk',
  'kwBbbbbbbBwk',
  'kwwBBBBBBwwk',
  'kwwwwwwwwwwk',
  '.kkkkwwkkkk.',
  '.....kwk....',
  '......k.....',
])

/** 시설 그림 이름: farm-<시설> (밭 확장은 그림 없음) */
export const facilitySprite = (id: FacilityId): string => `farm-${id}`
/** 가축 그림 이름: animal-<종> */
export const animalSprite = (kind: AnimalId): string => `animal-${kind}`

const FACILITY_ART: Readonly<Partial<Record<FacilityId, Art>>> = {
  stove: STOVE_ART, oven: OVEN_ART, mill: MILL_ART, dairy: DAIRY_ART, smoker: SMOKER_ART,
  coop: COOP_ART, barn: BARN_ART, pen: PEN_ART,
}
const ANIMAL_ART: Readonly<Record<AnimalId, Art>> = { chicken: CHICKEN_ART, cow: COW_ART, pig: PIG_ART }

const CROP_IDS: readonly CropId[] = ['radish', 'wheat', 'potato', 'pumpkin', 'carrot', 'onion', 'tomato', 'berry']
const stages = (c: CropId): [Art, Art, Art, Art] => {
  const pal = { ...SOIL, ...LEAF[c] }
  return [art(SOIL, seedRows), art(pal, sproutRows), art(pal, c === 'wheat' ? wheatGrowRows : growRows), RIPE[c]]
}

/** 작물 그림 이름: crop-<작물>-<단계 0..3> */
export const cropSprite = (crop: CropId, stage: 0 | 1 | 2 | 3): string => `crop-${crop}-${stage}`

export const FARM_ART: Readonly<Record<string, Art>> = {
  'farm-soil': FARM_SOIL,
  'farm-sign': FARM_SIGN,
  'farm-bin': BIN_ART,
  'farm-storage': STORAGE_ART,
  'farm-done': DONE_ART,
  ...Object.fromEntries(Object.entries(FACILITY_ART).map(([id, a]) => [facilitySprite(id as FacilityId), a] as const)),
  ...Object.fromEntries(Object.entries(ANIMAL_ART).map(([k, a]) => [animalSprite(k as AnimalId), a] as const)),
  ...Object.fromEntries(CROP_IDS.flatMap((c) => stages(c).map((a, i) => [cropSprite(c, i as 0 | 1 | 2 | 3), a] as const))),
}

// ── 장면에 덧그릴 것(농장 상태 → 그림 자리) ──

/** 칸 사각형(왼쪽 위 tx, ty와 칸 수) */
type TileRect = { tx: number; ty: number; w: number; h: number }
/** 월드 픽셀 사각형: 가축 그림 왼쪽 위가 움직이는 범위(x0..x1, y0..y1, 끝 포함) */
export type PixelBox = { x0: number; y0: number; x1: number; y1: number }
/** 우리 안 한 마리: 움직이는 범위와 깊이 기준선(우리 아래 끝, 월드 픽셀) */
export type FarmAnimal = { id: number; kind: AnimalId; box: PixelBox; base: number }
/** 지은 설비의 상태: done = 꺼낼 작업이 있음(말풍선), busy = 도는 작업만 있음(김). 빈 설비는 넣지 않는다 */
export type FarmMachine = { id: FacilityId; tx: number; ty: number; w: number; state: 'busy' | 'done' }
/** 농장 장면: 갈린 이랑, 심은 칸, 공사 예정지 테두리(말뚝·줄), 서 있는 물건(표지판·건물·출하함·창고, 왼쪽 위 칸 기준), 가축, 설비 상태 */
export type FarmScene = {
  soil: readonly TileRect[]
  crops: readonly FarmCropCell[]
  footprints: readonly TileRect[]
  props: readonly { sprite: string; tx: number; ty: number }[]
  animals: readonly FarmAnimal[]
  machines: readonly FarmMachine[]
}

const TILE_PX = 16
/** 우리(64×48) 안 가축이 걷는 곳: 울타리 안쪽, 우리집 아래(overlap: 마리마다 맡은 가로 몫이 옆과 겹치는 픽셀) */
const YARD = { left: 4, top: 18, right: 4, bottom: 4, size: 16, overlap: 6 }

/** 아직 안 간 이랑과 안 지은 시설 자리에는 공사 예정지 표지판(자리 아래 줄 가운데 왼쪽) */
const signAt = (r: TileRect) => ({ sprite: 'farm-sign', tx: r.tx + Math.floor((r.w - 1) / 2), ty: r.ty + r.h - 1 })

export function farmScene(farm: Pick<FarmState, 'plots' | 'built' | 'animals'> & Partial<Pick<FarmState, 'queues'>>, now: number): FarmScene {
  const beds = farmBeds(farm)
  const unbuilt = FARM_SITE_IDS.filter((id) => !farm.built.includes(id))
  const built = FARM_SITE_IDS.filter((id) => farm.built.includes(id))
  const animals: FarmAnimal[] = []
  for (const fac of built) {
    // 우리마다 마리를 id 순으로 세우고 마당 가로를 나눠 맡긴다(옆 몫과 YARD.overlap만큼 겹친다): 한데 뭉쳐 한 마리처럼 보이지 않게
    const mine = farm.animals.filter((a) => ANIMALS[a.kind]?.facility === fac).sort((p, q) => p.id - q.id)
    const r = FARM_SITES[fac]
    const x = r.tx * TILE_PX
    const y = r.ty * TILE_PX
    const x0 = x + YARD.left
    const x1 = x + r.w * TILE_PX - YARD.right - YARD.size
    const slice = (x1 - x0) / Math.max(1, mine.length)
    mine.forEach((a, i) => animals.push({
      id: a.id,
      kind: a.kind,
      box: {
        x0: Math.max(x0, Math.floor(x0 + i * slice - YARD.overlap)),
        y0: y + YARD.top,
        x1: Math.min(x1, Math.ceil(x0 + (i + 1) * slice + YARD.overlap)),
        y1: y + r.h * TILE_PX - YARD.bottom - YARD.size,
      },
      base: (r.ty + r.h) * TILE_PX,
    }))
  }
  const machines: FarmMachine[] = built.flatMap((id) => {
    const jobs = MACHINES.includes(id) ? farm.queues?.[id] ?? [] : []
    if (jobs.length === 0) return []
    const r = FARM_SITES[id]
    return [{ id, tx: r.tx, ty: r.ty, w: r.w, state: jobs.some((j) => j.doneAt <= now) ? 'done' as const : 'busy' as const }]
  })
  return {
    soil: FARM_BEDS.slice(0, beds),
    crops: farmCropCells(farm, now),
    footprints: [...FARM_BEDS.slice(beds), ...unbuilt.map((id) => FARM_SITES[id])],
    props: [
      ...FARM_BEDS.slice(beds).map((r) => ({ sprite: 'farm-sign', tx: r.tx, ty: r.ty })),
      ...unbuilt.map((id) => signAt(FARM_SITES[id])),
      ...built.map((id) => ({ sprite: facilitySprite(id), tx: FARM_SITES[id].tx, ty: FARM_SITES[id].ty })),
      { sprite: 'farm-bin', tx: FARM_BIN.tx, ty: FARM_BIN.ty },
      { sprite: 'farm-storage', tx: FARM_STORAGE.tx, ty: FARM_STORAGE.ty },
    ],
    animals,
    machines,
  }
}

/** 정수 섞기(가축마다 다른 걸음, 같은 입력이면 같은 값) */
function mix(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return (h ^ (h >>> 15)) >>> 0
}
const STEP_MS = 3200
const WALK_MS = 1400
/** 걸음 k의 목적지(범위 안 정수 픽셀) */
function spot(id: number, k: number, box: PixelBox): { x: number; y: number } {
  const h = mix(id + 1, k)
  return { x: box.x0 + (h % (box.x1 - box.x0 + 1)), y: box.y0 + ((h >>> 16) % (box.y1 - box.y0 + 1)) }
}

/**
 * 가축이 지금(tMs) 있는 자리: 걸음마다 STEP_MS 중 앞 WALK_MS 동안 지난 목적지에서 새 목적지로 걷고 나머지는 서 있다.
 * 결과는 그림 왼쪽 위(정수 월드 픽셀), 왼쪽으로 가면 flip, 걷는 중이면 moving.
 */
export function animalPos(id: number, box: PixelBox, tMs: number): { x: number; y: number; flip: boolean; moving: boolean } {
  const t = tMs + mix(id, 7) % STEP_MS
  const k = Math.floor(t / STEP_MS)
  const into = t - k * STEP_MS
  const a = spot(id, k - 1, box)
  const b = spot(id, k, box)
  const u = Math.min(1, into / WALK_MS)
  return {
    x: Math.round(a.x + (b.x - a.x) * u),
    y: Math.round(a.y + (b.y - a.y) * u),
    flip: b.x < a.x,
    moving: u < 1 && (a.x !== b.x || a.y !== b.y),
  }
}
