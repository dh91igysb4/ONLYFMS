// 낚시 경제 P2(경제 설계 r4 §2.2·2.4·2.5): 기증·영구 전시, 지역 재료 추출, B단계 포션, 전시관 확장.
// 순수 함수와 상수만. logic.ts가 행동(donate·exhibit·extract·brew·expand)을 이 규칙으로 판정한다. 기능 플래그는 research.ts.
import { REGION_SPECIES_IDS, SPECIES, type AreaId, type Species } from './data.ts'

/** 영구 전시료(r4: r3의 절반). 같은 어종 새 재포획 2마리를 먼저 기증해야 한다 */
export const EXHIBIT_FEE = { legend: 100_000, mythic: 250_000 } as const
export const DONATE_NEED = 2
/** 전설·신화 한 마리를 낚는 데 성공했을 때 다른 색이 나올 확률(2.5%). 최초 포획·연구 재포획에 동일하게 적용한다. */
export const SHINY_CHANCE = 0.025
/** 영구 전시는 활성 지역의 전설·신화 전체. 추가 전시대가 생겨도 기존 포션과 테마 해금 조건을 유지한다. */
export const SPECIAL_IDS: readonly string[] = SPECIES.filter((s) => s.legend).map((s) => s.id)
export const CORE_EXHIBIT_IDS = SPECIAL_IDS.filter((id) => !REGION_SPECIES_IDS.has(id))

/** 재료가 나오는 지역(낚시 지역 10곳) */
export type MatArea = 'village' | 'river' | 'forest' | 'lake' | 'cave' | 'island' | 'tideflat' | 'swamp' | 'summit' | 'wreck'
export const MAT_AREAS: readonly MatArea[] = ['village', 'river', 'forest', 'lake', 'cave', 'island', 'tideflat', 'swamp', 'summit', 'wreck']
export const isMatArea = (a: string): a is MatArea => (MAT_AREAS as readonly string[]).includes(a)
/** 일반 물고기 1마리 → 그 지역 재료(흔함 1·드묾 2·희귀 3) */
export const MAT_YIELD = { common: 1, uncommon: 2, rare: 3 } as const
/** 재료 칸마다 최대 개수 */
export const MAT_MAX = 9999

/** 전시관 확장 5단계(r4: r3 × 0.3). 재료는 6지역 각각, 그 단계에서 쓰는 양(누적 아님) */
export const EXPANSION_AREAS: readonly MatArea[] = ['village', 'river', 'forest', 'lake', 'cave', 'tideflat']
export const EXPANSIONS: readonly { gold: number; mats: number }[] = [
  { gold: 90_000, mats: 6 },
  { gold: 240_000, mats: 12 },
  { gold: 450_000, mats: 18 },
  { gold: 900_000, mats: 24 },
  { gold: 1_800_000, mats: 30 },
]

/** B단계 포션(1회 1병, 10분). 같은 포션은 시간만 늘어 최대 20분 */
export type PotionId = 'luck' | 'gold' | 'calm'
export const POTION_IDS: readonly PotionId[] = ['luck', 'gold', 'calm']
export type Recipe = { gold: number; mats: Partial<Record<MatArea, number>> }
export const POTIONS: Readonly<Record<PotionId, Recipe>> = {
  luck: { gold: 6000, mats: { forest: 3, river: 2, lake: 1 } },
  gold: { gold: 1000, mats: { village: 3, tideflat: 2, cave: 1 } },
  calm: { gold: 6000, mats: { river: 2, forest: 2, swamp: 1 } },
}
/** 안정 포션 대체 재료: 늪 1 대신 산정 1(산정만 연 사람이 늪을 살 필요 없게) */
export const CALM_ALT: Recipe = { gold: 6000, mats: { river: 2, forest: 2, summit: 1 } }
export const POTION_MS = 600_000
export const POTION_MAX_MS = 1_200_000
/**
 * 포션 활동 시간(설계 §6.3, 2026-11-28 잠정): 투척에서 거두기까지 서버가 잰 시간만 줄인다. 한 번에 최대 90초.
 * 방치·오프라인·메뉴에서는 줄지 않는다.
 */
export const ACTIVE_CAP_MS = 90_000
/** 행운: 일반 rare 가중치 ×1.2(집어 미끼와 곱해 ×1.44, 장비 뒤 추가 상한 1.5 안) */
export const LUCK_RARE = 1.2
/** 금전: 켜진 동안 새로 잡은 일반 개체에 판매가 15% 보너스, 병당 3,000G까지(감쇠 전) */
export const GOLD_PCT = 15
export const GOLD_BUDGET = 3000
/** 안정: 미니게임 바 기본폭 ×1.10(화면만, 서버는 판정하지 않는다) */
export const CALM_BAR = 1.1

export type Gallery = {
  /** 어종별 기증한 재포획 마릿수(0..2, 전시하면 지운다) */
  donated: Record<string, number>
  /** 영구 전시한 전설·신화 어종 */
  exhibits: string[]
  /** 기존 받침대에서 다른 색으로 전시 중인 어종. 발견 기록은 도감에 따로 보존한다. */
  shinyExhibits?: string[]
  /** 지역 재료 */
  mats: Partial<Record<MatArea, number>>
  /** 남은 포션 활동 시간(ms). 0이면 키를 두지 않는다 */
  potions: Partial<Record<PotionId, number>>
  /** 금전 포션 남은 보너스 예산(G) */
  goldBudget: number
  /** 전시관 확장 단계 0..5 */
  expansions: number
  /** C단계 제작법으로 만든 병(포션마다, 마시면 20분) */
  stock: Partial<Record<PotionId, number>>
  /** 산 완료 후 목표(테마 부품·시설 id) */
  projects: string[]
  /** 적용한 테마(산 배경이 있는 테마만). null이면 기본 */
  theme: ThemeId | null
}
export const newGallery = (): Gallery => ({ donated: {}, exhibits: [], mats: {}, potions: {}, goldBudget: 0, expansions: 0, stock: {}, projects: [], theme: null })

const speciesOf = (id: string): Species | undefined => SPECIES.find((s) => s.id === id)
/** 첫 신화 영구 전시(B단계 해금) */
export const stageB = (g: Pick<Gallery, 'exhibits'>): boolean => g.exhibits.some((id) => speciesOf(id)?.rarity === 'mythic')
/** 기본 13종 모두 영구 전시(C단계 해금) */
export const stageC = (g: Pick<Gallery, 'exhibits'>): boolean => CORE_EXHIBIT_IDS.every((id) => g.exhibits.includes(id))
export const exhibitFee = (id: string): number | null => {
  const s = speciesOf(id)
  return !s?.legend || !SPECIAL_IDS.includes(id) ? null : s.rarity === 'mythic' ? EXHIBIT_FEE.mythic : EXHIBIT_FEE.legend
}
/** 재료 추출 결과: 그 어종 지역과 개수. 전설·신화·재료 없는 지역이면 null */
export function extractYield(id: string): { area: MatArea; n: number } | null {
  const s = speciesOf(id)
  if (!s || s.legend || !isMatArea(s.area)) return null
  const n = MAT_YIELD[s.rarity as keyof typeof MAT_YIELD]
  return n ? { area: s.area, n } : null
}
export const hasMats = (have: Gallery['mats'], need: Recipe['mats']): boolean => Object.entries(need).every(([a, n]) => (have[a as MatArea] ?? 0) >= (n ?? 0))
export function minusMats(have: Gallery['mats'], need: Recipe['mats']): Gallery['mats'] {
  const out: Gallery['mats'] = { ...have }
  for (const [a, n] of Object.entries(need)) {
    const left = (out[a as MatArea] ?? 0) - (n ?? 0)
    if (left > 0) out[a as MatArea] = left
    else delete out[a as MatArea]
  }
  return out
}
export const expansionMats = (stage: number): Recipe['mats'] => Object.fromEntries(EXPANSION_AREAS.map((a) => [a, EXPANSIONS[stage - 1].mats]))
/** 활동 시간만큼 포션을 줄인다(0이 되면 지운다) */
export function drainPotions(p: Gallery['potions'], activeMs: number): Gallery['potions'] {
  const out: Gallery['potions'] = {}
  for (const id of POTION_IDS) {
    const left = (p[id] ?? 0) - activeMs
    if (left > 0) out[id] = left
  }
  return out
}
export const potionOn = (g: Pick<Gallery, 'potions'>, id: PotionId): boolean => (g.potions[id] ?? 0) > 0
/** 쓸 수 있는 땅 어종인가(AreaId 중 재료 지역) */
export const matAreaOf = (a: AreaId): MatArea | null => (isMatArea(a) ? a : null)

// ---------------------------------------------------------------- P3: C단계 포션 제작법(13종 전시 뒤)
/** C단계 제작법: 1회 3병(보관함), 한 병 마시면 20분. 같은 포션은 최대 40분 */
export const ADV_POTIONS: Readonly<Record<PotionId, Recipe>> = {
  luck: { gold: 3000, mats: { forest: 1, river: 1, lake: 1 } },
  gold: { gold: 4500, mats: { village: 1, tideflat: 1, cave: 1 } },
  calm: { gold: 1500, mats: { swamp: 1 } },
}
export const ADV_CALM_ALT: Recipe = { gold: 1500, mats: { summit: 1 } }
export const ADV_DOSES = 3
export const ADV_DOSE_MS = 1_200_000
export const ADV_MAX_MS = 2_400_000
export const ADV_LUCK_RARE = 1.25
export const ADV_GOLD_BUDGET = 6000
/** 보관함 병 수 상한(포션마다) */
export const STOCK_MAX = 99
/** 지금 단계의 포션 최대 시간·행운 배율(C단계면 강해진다) */
export const potionCap = (g: Pick<Gallery, 'exhibits'>): number => (stageC(g) ? ADV_MAX_MS : POTION_MAX_MS)
export const luckRare = (g: Pick<Gallery, 'exhibits'>): number => (stageC(g) ? ADV_LUCK_RARE : LUCK_RARE)

// ---------------------------------------------------------------- P4: 완료 후 목표(테마 18부품·시설 3, r4 가격: r3 골드 × 0.2·재료 × 0.5)
export type ThemeId = 'sea' | 'forest' | 'volcano' | 'snow' | 'coral' | 'abyss'
export const THEMES: readonly { id: ThemeId; name: string; areas: readonly [MatArea, MatArea] }[] = [
  { id: 'sea', name: '바다', areas: ['village', 'tideflat'] },
  { id: 'forest', name: '숲', areas: ['forest', 'river'] },
  { id: 'volcano', name: '화산', areas: ['cave', 'lake'] },
  { id: 'snow', name: '설원', areas: ['summit', 'swamp'] },
  { id: 'coral', name: '산호', areas: ['island', 'village'] },
  { id: 'abyss', name: '심해', areas: ['wreck', 'island'] },
]
export const THEME_PARTS = [
  { part: 'bg', name: '배경', gold: 60_000, mats: 6 },
  { part: 'floor', name: '바닥', gold: 160_000, mats: 15 },
  { part: 'light', name: '조명·환경 연출', gold: 800_000, mats: 30 },
] as const
export const FACILITIES = [
  { id: 'lighthouse', name: '등대', gold: 400_000, areas: ['village', 'island', 'tideflat'], mats: 20 },
  { id: 'spring', name: '온천 정원', gold: 1_000_000, areas: ['summit', 'swamp', 'forest'], mats: 40 },
  { id: 'observatory', name: '해저 관측실', gold: 2_000_000, areas: ['wreck', 'cave', 'lake'], mats: 60 },
] as const
export type Project = { id: string; name: string; gold: number; mats: Recipe['mats'] }
/** 21개 목표: 테마 부품 `<테마>-<부품>` 18개 + 시설 3개 */
export const PROJECTS: readonly Project[] = [
  ...THEMES.flatMap((t) => THEME_PARTS.map((p) => ({ id: `${t.id}-${p.part}`, name: `${t.name} ${p.name}`, gold: p.gold, mats: Object.fromEntries(t.areas.map((a) => [a, p.mats])) }))),
  ...FACILITIES.map((f) => ({ id: f.id, name: f.name, gold: f.gold, mats: Object.fromEntries(f.areas.map((a) => [a, f.mats])) })),
]
export const projectById = (id: string): Project | undefined => PROJECTS.find((p) => p.id === id)

/** 테마 외형(2층 전시관 덧그림, scene.ts). 배경 = 벽 색·무늬, 바닥 = 바닥 체크, 조명 = 움직이는 연출. 산 부품만 그린다 */
export const THEME_LOOK: Readonly<Record<ThemeId, { wall: string; wallDark: string; motif: string; floorA: string; floorB: string; fx: 'glint' | 'firefly' | 'ember' | 'snow' | 'sparkle' | 'bubble'; fxColor: string }>> = {
  sea: { wall: '#bfe0ec', wallDark: '#7fb6cc', motif: '#ffffff', floorA: '#e9dcb8', floorB: '#dccda4', fx: 'glint', fxColor: '#fff6c9' },
  forest: { wall: '#bcd9a8', wallDark: '#7fa86a', motif: '#4f7d3a', floorA: '#b98b5e', floorB: '#a97b50', fx: 'firefly', fxColor: '#e9ff8a' },
  volcano: { wall: '#5a3a3a', wallDark: '#3a2424', motif: '#e2662c', floorA: '#4a4248', floorB: '#3e373d', fx: 'ember', fxColor: '#ffb44a' },
  snow: { wall: '#e6f1f7', wallDark: '#b9d2e0', motif: '#8fb7d0', floorA: '#f4f8fb', floorB: '#e3edf3', fx: 'snow', fxColor: '#b8d3e3' },
  coral: { wall: '#f6c9c3', wallDark: '#e09a90', motif: '#ff7f6a', floorA: '#f3e2c4', floorB: '#e8d3ad', fx: 'sparkle', fxColor: '#ffe3f0' },
  abyss: { wall: '#2c3e63', wallDark: '#1b2742', motif: '#4fc1c9', floorA: '#25304a', floorB: '#1f2940', fx: 'bubble', fxColor: '#9fe6f0' },
}
/** 전시관 덧그림의 테마 입력: 적용한 테마와 그 테마에서 산 바닥·조명 */
export function themeLook(g: Pick<Gallery, 'theme' | 'projects'>): { id: ThemeId; floor: boolean; light: boolean } | null {
  if (!g.theme || !g.projects.includes(`${g.theme}-bg`)) return null
  return { id: g.theme, floor: g.projects.includes(`${g.theme}-floor`), light: g.projects.includes(`${g.theme}-light`) }
}

/** 방문객에게는 받침대와 확장 구역, 현재 적용한 테마의 외형만 공개한다. */
export type PublicGallery = Pick<Gallery, 'exhibits' | 'shinyExhibits' | 'expansions' | 'theme' | 'projects'>
export function publicGallery(g: Gallery): PublicGallery {
  const exhibits = g.exhibits.filter((id) => SPECIAL_IDS.includes(id))
  const shinyExhibits = exhibits.filter((id) => g.shinyExhibits?.includes(id))
  const theme = themeLook(g)?.id ?? null
  const projects = theme ? THEME_PARTS.map(({ part }) => `${theme}-${part}`).filter((id) => g.projects.includes(id)) : []
  return { exhibits, ...(shinyExhibits.length ? { shinyExhibits } : {}), expansions: g.expansions, theme, projects }
}
