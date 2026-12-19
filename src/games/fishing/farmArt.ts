// 내 농장 그림(개인 농장 설계 §8). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명). 캔버스 내부 색은 낚시 캔버스 예외.
// 갈린 흙(16×16), 작물 8종 × 4단계(씨앗·새싹·자람·다 자람, 16×16, 흙 위에 얹는다), 공사 예정지 표지판(16×16),
// 창고(72×84, 3×3칸), 설비 5곳(72×72, 3×2칸), 우리 3곳(96×96, 6×4칸), 닭(10×11)·돼지(24×15)·소(32×22). 건물 그림은 farmBuildings.ts.
// farmScene이 농장 상태로 그릴 자리를 정하고 장면(scene.ts)이 덧그린다. 설비·우리 그림은 아래 작은 붓(paint)으로 짠다.
import { animalReady } from './farm/animals.ts'
import { ANIMALS, MACHINES, type RecipeId, type AnimalId, type CropId, type FacilityId } from './farm/data.ts'
import { FARM_BEDS, FARM_SITE_IDS, FARM_SITES, FARM_STORAGE, farmBeds, farmCropCells, type FarmCropCell } from './maps/farm.ts'
import type { FarmState } from './farm/state.ts'
import { FARM_BUILDING_ART, PEN_YARD } from './farmBuildings.ts'
import { paint, type Brush } from './brush.ts'

type Art = { w: number; h: number; rows: string[]; palette: Record<string, string> }
const art = (palette: Record<string, string>, rows: string[]): Art => ({ w: rows[0].length, h: rows.length, rows, palette })

const SOIL = { d: '#5a3b24', s: '#7a5233', l: '#93653f', k: '#4a2f1c' }

/**
 * 갈린 이랑(나무 틀을 두른 두둑): 왼쪽 끝·가운데·오른쪽 끝 칸(16×16). 이랑 한 줄을 이어 그려 칸 이음매가 보이지 않는다.
 * 위 3줄은 틀 윗면, 아래 3줄은 틀 앞면, 끝 칸은 옆 틀. 흙에는 가로 골 두 줄과 흙덩이
 */
const BED_FRAME = { p: '#b07a44', P: '#d39a5a', a: '#7a5230' }
function soilTile(side: 'l' | 'm' | 'r'): Art {
  const rows: string[] = []
  const soil = ['ssssssssssssssss', 'sslsssslssssslss', 'dddddddddddddddd', 'ssssssssssssssss', 'sslssslsssslssss', 'ssssssssssssssss', 'dddddddddddddddd', 'sssslssssslsssss', 'ssssssssssssssss', 'llllllllllllllll']
  const top = ['kkkkkkkkkkkkkkkk', 'PPPPPPPPPPPPPPPP', 'pppppppppppppppp']
  const front = ['PPPPPPPPPPPPPPPP', 'aaaaaaaaaaaaaaaa', 'kkkkkkkkkkkkkkkk']
  for (const r of [...top, ...soil, ...front]) rows.push(r)
  const edge = (r: string, i: number, at: 'l' | 'r'): string => {
    const cap = i === 0 || i === 15 ? 'kkk' : at === 'l' ? 'kPp' : 'pak'
    return at === 'l' ? cap + r.slice(3) : r.slice(0, 13) + cap
  }
  const out = rows.map((r, i) => (side === 'l' ? edge(r, i, 'l') : side === 'r' ? edge(r, i, 'r') : r))
  return art({ ...SOIL, ...BED_FRAME }, out)
}
/** 이랑 칸 그림 이름: 이랑 안 j번째 칸(전체 n칸) */
export const soilSprite = (j: number, n: number): string => (j === 0 ? 'farm-soil-l' : j === n - 1 ? 'farm-soil-r' : 'farm-soil-m')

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

export { paint, type Brush } from './brush.ts'

/**
 * 가축(오른쪽을 본다. 왼쪽은 뒤집어 그린다). 캐릭터(키 24 ≈ 1.7 m)와 같은 비례(1픽셀 ≈ 7 cm)로,
 * 읽히도록 닭만 조금 키웠다: 닭 10×11(실제 약 40 cm), 돼지 24×15(몸길이 약 1.5 m), 소 32×22(어깨높이 약 1.4 m·몸길이 약 2.2 m).
 * 모양을 붓으로 칠한 뒤 바깥 둘레에 1픽셀 외곽선(k)을 두른다.
 */
function outlined(b: Brush, w: number, h: number): string[] {
  const g = b.done().map((r) => r.split(''))
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && g[y][x] !== '.' && g[y][x] !== 'K'
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (g[y][x] !== '.') continue
    if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) g[y][x] = 'K'
  }
  return g.map((r) => r.join('').replaceAll('K', 'k'))
}
function blob(b: Brush, cx: number, cy: number, rx: number, ry: number, c: string): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    const dy = (y - cy) / ry
    if (Math.abs(dy) > 1) continue
    const half = rx * Math.sqrt(1 - dy * dy)
    const x0 = Math.round(cx - half)
    const x1 = Math.round(cx + half)
    if (x1 >= x0) b.fill(x0, y, x1 - x0 + 1, 1, c)
  }
}
function chickenArt(): Art {
  const W = 10
  const H = 11
  const b = paint(W, H)
  blob(b, 4, 6, 3.5, 2.5, 'w')
  b.fill(1, 3, 2, 3, 'w').dots([[1, 2]], 'w')
  b.fill(6, 2, 2, 4, 'w')
  b.fill(6, 1, 2, 1, 'r').dots([[7, 0]], 'r')
  b.dots([[7, 3]], 'k').dots([[8, 3]], 'y').dots([[7, 5]], 'r')
  b.fill(3, 6, 3, 1, 'W').fill(2, 8, 4, 1, 'W').dots([[6, 7]], 'W')
  b.dots([[3, 9], [5, 9], [3, 10], [5, 10], [6, 10]], 'y')
  return art({ k: '#2a2135', w: '#f7f4ec', W: '#cfc8b8', r: '#d8343a', y: '#f2a93b' }, outlined(b, W, H))
}
function pigArt(): Art {
  const W = 24
  const H = 15
  const b = paint(W, H)
  // 먼 다리(그늘색) → 몸 → 머리 → 가까운 다리
  for (const x of [5, 15]) b.fill(x, 10, 2, 4, 'P')
  blob(b, 10.5, 7, 9, 4.5, 'p')
  blob(b, 18.5, 6.5, 3.5, 3.5, 'p')
  b.fill(21, 5, 2, 3, 'n').dots([[22, 6]], 'P').dots([[22, 5]], 'k')
  b.fill(17, 2, 2, 2, 'P').dots([[18, 1]], 'P')
  b.dots([[19, 5]], 'k')
  b.fill(4, 10, 14, 1, 'P').fill(6, 11, 10, 1, 'P')
  b.fill(13, 8, 4, 1, 'P')
  for (const x of [3, 12]) b.fill(x, 11, 2, 3, 'p').dots([[x, 13], [x + 1, 13]], 'h')
  b.dots([[5, 13], [6, 13], [15, 13], [16, 13]], 'h')
  b.dots([[1, 5], [0, 4], [1, 3]], 'P')
  return art({ k: '#2a2135', p: '#f2a7b0', P: '#d9808c', n: '#f7c4cb', h: '#8a5a50' }, outlined(b, W, H))
}
function cowArt(): Art {
  const W = 32
  const H = 22
  const b = paint(W, H)
  // 먼 다리 → 몸 → 무늬 → 젖 → 목·머리 → 가까운 다리 → 꼬리
  for (const x of [7, 21]) b.fill(x, 13, 3, 7, 'W').fill(x, 20, 3, 1, 'h')
  blob(b, 13.5, 8.5, 11.5, 5.5, 'w')
  b.fill(4, 4, 18, 4, 'w')
  blob(b, 8, 6.5, 3.5, 2.5, 'b')
  blob(b, 16, 9, 3, 2.5, 'b')
  blob(b, 21, 5.5, 2, 1.5, 'b')
  b.fill(3, 9, 2, 3, 'b')
  b.fill(4, 13, 18, 1, 'W')
  b.fill(9, 14, 4, 2, 'u').dots([[9, 16], [12, 16]], 'u')
  b.fill(23, 4, 3, 7, 'w')
  blob(b, 27, 6, 3, 3.5, 'w')
  b.fill(27, 8, 4, 3, 'u').dots([[30, 9]], 'k')
  b.dots([[28, 5]], 'k')
  b.fill(24, 3, 2, 2, 'b').dots([[23, 4]], 'b')
  b.dots([[26, 1], [26, 2], [29, 1], [29, 2]], 'y')
  b.fill(27, 3, 2, 1, 'b')
  for (const x of [4, 18]) b.fill(x, 13, 3, 7, 'w').fill(x, 20, 3, 1, 'h').fill(x, 15, 3, 1, x === 4 ? 'b' : 'w')
  b.fill(1, 5, 1, 9, 'W').fill(0, 13, 2, 3, 'b')
  return art({ k: '#2a2135', w: '#f4f1ea', W: '#cfc8bc', b: '#3a3236', u: '#e8a0a8', y: '#e8d9a8', h: '#2a2135' }, outlined(b, W, H))
}
const CHICKEN_ART = chickenArt()
const COW_ART = cowArt()
const PIG_ART = pigArt()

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

const ANIMAL_ART: Readonly<Record<AnimalId, Art>> = { chicken: CHICKEN_ART, cow: COW_ART, pig: PIG_ART }

const CROP_IDS: readonly CropId[] = ['radish', 'wheat', 'potato', 'pumpkin', 'carrot', 'onion', 'tomato', 'berry']
const stages = (c: CropId): [Art, Art, Art, Art] => {
  const pal = { ...SOIL, ...LEAF[c] }
  return [art(SOIL, seedRows), art(pal, sproutRows), art(pal, c === 'wheat' ? wheatGrowRows : growRows), RIPE[c]]
}

/** 작물 그림 이름: crop-<작물>-<단계 0..3> */
export const cropSprite = (crop: CropId, stage: 0 | 1 | 2 | 3): string => `crop-${crop}-${stage}`

export const FARM_ART: Readonly<Record<string, Art>> = {
  'farm-soil-l': soilTile('l'),
  'farm-soil-m': soilTile('m'),
  'farm-soil-r': soilTile('r'),
  'farm-sign': FARM_SIGN,
  'farm-done': DONE_ART,
  ...FARM_BUILDING_ART,
  ...Object.fromEntries(Object.entries(ANIMAL_ART).map(([k, a]) => [animalSprite(k as AnimalId), a] as const)),
  ...Object.fromEntries(CROP_IDS.flatMap((c) => stages(c).map((a, i) => [cropSprite(c, i as 0 | 1 | 2 | 3), a] as const))),
}

// ── 장면에 덧그릴 것(농장 상태 → 그림 자리) ──

/** 칸 사각형(왼쪽 위 tx, ty와 칸 수) */
type TileRect = { tx: number; ty: number; w: number; h: number }
/** 월드 픽셀 사각형: 가축 그림 왼쪽 위가 움직이는 범위(x0..x1, y0..y1, 끝 포함) */
export type PixelBox = { x0: number; y0: number; x1: number; y1: number }
/** 우리 안 한 마리: 움직이는 범위와 깊이 기준선(우리 아래 끝, 월드 픽셀) */
export type FarmAnimal = { id: number; kind: AnimalId; care?: 'fed' | 'hungry' | 'ready'; box: PixelBox; base: number }
/** 지은 설비의 상태: done = 꺼낼 작업이 있음(말풍선), busy = 도는 작업만 있음(김). 빈 설비는 넣지 않는다 */
export type FarmMachine = { id: FacilityId; tx: number; ty: number; w: number; h: number; state: 'busy' | 'done' }
/**
 * 서 있는 물건(표지판·건물·창고·우리 앞 울타리): 차지한 칸 사각형. 그림 아래 끝을 칸 아래 끝에, 가로는 칸 가운데에 맞춰 그린다(그림이 칸보다 크면 위·양옆으로 솟는다).
 * 깊이 기준선은 칸 아래 끝 + z(우리 앞 울타리는 z > 0이라 우리 안 가축보다 나중에 그린다)
 */
export type FarmProp = { sprite: string; tx: number; ty: number; w: number; h: number; z?: number }
/** 농장 장면: 갈린 이랑, 심은 칸, 공사 예정지 테두리(말뚝·줄), 서 있는 물건, 가축, 설비 상태 */
export type FarmScene = {
  soil: readonly TileRect[]
  crops: readonly FarmCropCell[]
  footprints: readonly TileRect[]
  props: readonly FarmProp[]
  animals: readonly FarmAnimal[]
  machines: readonly FarmMachine[]
  jobs?: readonly { id: FacilityId; recipe: RecipeId; state: 'waiting' | 'working' | 'done' }[]
}

const TILE_PX = 16
/** 우리(96×64 자리) 안 가축이 걷는 곳: 옆 울타리 안쪽, 우리집·여물통 앞에서 앞 울타리 뒤까지(farmBuildings.ts PEN_YARD). overlap: 마리마다 맡은 가로 몫이 옆과 겹치는 픽셀 */
const YARD = { ...PEN_YARD, overlap: 6 }
/** 마당에서 발(그림 아래 끝)이 오는 줄: 자리 위 끝에서 PEN_YARD.top + 16 ~ 자리 높이 − PEN_YARD.bottom */
const YARD_FEET_TOP = PEN_YARD.top + 16

/** 아직 안 간 이랑과 안 지은 시설 자리에는 공사 예정지 표지판(자리 아래 줄 가운데 왼쪽) */
const signAt = (r: TileRect): FarmProp => ({ sprite: 'farm-sign', tx: r.tx + Math.floor((r.w - 1) / 2), ty: r.ty + r.h - 1, w: 1, h: 1 })
/** 우리 앞 울타리의 깊이 덧값: 우리 안 가축(기준선 + 0.001 + 발 y/1e5)보다 뒤에 그린다 */
const FRONT_Z = 0.5
const PENS: readonly FacilityId[] = ['coop', 'barn', 'pen']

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
    // 크기가 다른 가축: 가로는 그림 폭만큼 오른쪽 끝을 당기고, 세로는 발이 같은 줄 범위에 오게 그림 높이만큼 올린다
    const art = ANIMAL_ART[mine[0]?.kind ?? 'chicken']
    const x1 = Math.max(x0, x + r.w * TILE_PX - YARD.right - art.w)
    const slice = (x1 - x0) / Math.max(1, mine.length)
    // 세 마리 이상이면 앞뒤도 번갈아 나눈다(짝수 번째는 뒤쪽, 홀수 번째는 앞쪽 몫, 가운데 YARD.overlap/2 겹침)
    const ya = y + YARD_FEET_TOP - art.h
    const yb = y + r.h * TILE_PX - YARD.bottom - art.h
    // 큰 가축(소·돼지)은 두 마리만 돼도 가로 몫이 그림 폭보다 좁아 겹쳐 보이므로 앞뒤로도 나눈다
    const split = mine.length >= 3 || (mine.length === 2 && slice < art.w)
    const mid = (ya + yb) / 2
    mine.forEach((a, i) => animals.push({
      id: a.id,
      kind: a.kind,
      care: animalReady(a, now) > 0 ? 'ready' : a.fedAt != null && a.fedAt + ANIMALS[a.kind].minutes * 60000 > now ? 'fed' : 'hungry',
      box: {
        x0: Math.max(x0, Math.floor(x0 + i * slice - (split ? 0 : YARD.overlap))),
        y0: split && i % 2 === 1 ? Math.floor(mid - YARD.overlap / 2) : ya,
        x1: Math.min(x1, Math.ceil(x0 + (i + 1) * slice + (split ? 0 : YARD.overlap))),
        y1: split && i % 2 === 0 ? Math.ceil(mid + YARD.overlap / 2) : yb,
      },
      base: (r.ty + r.h) * TILE_PX,
    }))
  }
  const machines: FarmMachine[] = built.flatMap((id) => {
    const jobs = MACHINES.includes(id) ? farm.queues?.[id] ?? [] : []
    if (jobs.length === 0) return []
    const r = FARM_SITES[id]
    return [{ id, tx: r.tx, ty: r.ty, w: r.w, h: r.h, state: jobs.some((j) => j.doneAt <= now) ? 'done' as const : 'busy' as const }]
  })
  return {
    soil: FARM_BEDS.slice(0, beds),
    crops: farmCropCells(farm, now),
    footprints: [...FARM_BEDS.slice(beds), ...unbuilt.map((id) => FARM_SITES[id])],
    props: [
      ...FARM_BEDS.slice(beds).map((r): FarmProp => ({ sprite: 'farm-sign', tx: r.tx, ty: r.ty, w: 1, h: 1 })),
      ...unbuilt.map((id) => signAt(FARM_SITES[id])),
      ...built.map((id): FarmProp => ({ sprite: facilitySprite(id), ...FARM_SITES[id] })),
      ...built.filter((id) => PENS.includes(id)).map((id): FarmProp => ({ sprite: `${facilitySprite(id)}-front`, ...FARM_SITES[id], z: FRONT_Z })),
      { sprite: 'farm-storage', ...FARM_STORAGE },
    ],
    animals,
    machines,
    // Keep the render key stable between changes in the actual queue.
    jobs: built.flatMap((id) => (MACHINES.includes(id) ? farm.queues?.[id] ?? [] : []).map((job) => ({
      id, recipe: job.recipe, state: job.doneAt <= now ? 'done' as const : job.startAt > now ? 'waiting' as const : 'working' as const,
    }))),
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
/** dx·dy: 이번 걸음의 방향(멈춰 있으면 0, 돌려 보는 시점이 8방향 그림을 고른다) */
export function animalPos(id: number, box: PixelBox, tMs: number): { x: number; y: number; flip: boolean; moving: boolean; dx: number; dy: number } {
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
    dx: b.x - a.x,
    dy: b.y - a.y,
  }
}
