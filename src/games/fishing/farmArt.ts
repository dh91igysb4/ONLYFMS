// 내 농장 그림(개인 농장 설계 §8). 자체 디자인 픽셀, 글자 하나가 픽셀 하나('.' = 투명). 캔버스 내부 색은 낚시 캔버스 예외.
// 갈린 흙(16×16), 작물 8종 × 4단계(씨앗·새싹·자람·다 자람, 16×16, 흙 위에 얹는다), 공사 예정지 표지판(16×16),
// 창고(72×84, 3×3칸), 설비 5곳(72×72, 3×2칸), 우리 3곳(96×96, 6×4칸), 닭·소·돼지(16×16). 건물 그림은 farmBuildings.ts.
// farmScene이 농장 상태로 그릴 자리를 정하고 장면(scene.ts)이 덧그린다. 설비·우리 그림은 아래 작은 붓(paint)으로 짠다.
import { ANIMALS, MACHINES, type AnimalId, type CropId, type FacilityId } from './farm/data.ts'
import { FARM_BEDS, FARM_SITE_IDS, FARM_SITES, FARM_STORAGE, farmBeds, farmCropCells, type FarmCropCell } from './maps/farm.ts'
import type { FarmState } from './farm/state.ts'
import { FARM_BUILDING_ART, PEN_YARD } from './farmBuildings.ts'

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
export type FarmAnimal = { id: number; kind: AnimalId; box: PixelBox; base: number }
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
}

const TILE_PX = 16
/** 우리(96×64 자리) 안 가축이 걷는 곳: 옆 울타리 안쪽, 우리집·여물통 앞에서 앞 울타리 뒤까지(farmBuildings.ts PEN_YARD). overlap: 마리마다 맡은 가로 몫이 옆과 겹치는 픽셀 */
const YARD = { ...PEN_YARD, size: 16, overlap: 6 }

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
    const x1 = x + r.w * TILE_PX - YARD.right - YARD.size
    const slice = (x1 - x0) / Math.max(1, mine.length)
    // 세 마리 이상이면 앞뒤도 번갈아 나눈다(짝수 번째는 뒤쪽, 홀수 번째는 앞쪽 몫, 가운데 YARD.overlap/2 겹침)
    const ya = y + YARD.top
    const yb = y + r.h * TILE_PX - YARD.bottom - YARD.size
    const split = mine.length >= 3
    const mid = (ya + yb) / 2
    mine.forEach((a, i) => animals.push({
      id: a.id,
      kind: a.kind,
      box: {
        x0: Math.max(x0, Math.floor(x0 + i * slice - YARD.overlap)),
        y0: split && i % 2 === 1 ? Math.floor(mid - YARD.overlap / 2) : ya,
        x1: Math.min(x1, Math.ceil(x0 + (i + 1) * slice + YARD.overlap)),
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
