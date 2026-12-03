// 내 농장 그림(개인 농장 설계 §8). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명). 캔버스 내부 색은 낚시 캔버스 예외.
// 갈린 흙(16×16), 작물 8종 × 4단계(씨앗·새싹·자람·다 자람, 16×16, 흙 위에 얹는다), 공사 예정지 표지판(16×16),
// 출하함(16×16), 창고(32×32, 2×2칸). farmScene이 농장 상태로 그릴 자리를 정하고 장면(scene.ts)이 덧그린다.
import type { CropId } from './farm/data.ts'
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
  ...Object.fromEntries(CROP_IDS.flatMap((c) => stages(c).map((a, i) => [cropSprite(c, i as 0 | 1 | 2 | 3), a] as const))),
}

// ── 장면에 덧그릴 것(농장 상태 → 그림 자리) ──

/** 칸 사각형(왼쪽 위 tx, ty와 칸 수) */
type TileRect = { tx: number; ty: number; w: number; h: number }
/** 농장 장면: 갈린 이랑, 심은 칸, 서 있는 물건(표지판·출하함·창고, 왼쪽 위 칸 기준) */
export type FarmScene = {
  soil: readonly TileRect[]
  crops: readonly FarmCropCell[]
  props: readonly { sprite: string; tx: number; ty: number }[]
}

/** 아직 안 간 이랑과 안 지은 시설 자리에는 공사 예정지 표지판(자리 아래 줄 가운데 왼쪽) */
const signAt = (r: TileRect) => ({ sprite: 'farm-sign', tx: r.tx + Math.floor((r.w - 1) / 2), ty: r.ty + r.h - 1 })

export function farmScene(farm: Pick<FarmState, 'plots' | 'built'>, now: number): FarmScene {
  const beds = farmBeds(farm)
  return {
    soil: FARM_BEDS.slice(0, beds),
    crops: farmCropCells(farm, now),
    props: [
      ...FARM_BEDS.slice(beds).map((r) => ({ sprite: 'farm-sign', tx: r.tx, ty: r.ty })),
      ...FARM_SITE_IDS.filter((id) => !farm.built.includes(id)).map((id) => signAt(FARM_SITES[id])),
      { sprite: 'farm-bin', tx: FARM_BIN.tx, ty: FARM_BIN.ty },
      { sprite: 'farm-storage', tx: FARM_STORAGE.tx, ty: FARM_STORAGE.ty },
    ],
  }
}
