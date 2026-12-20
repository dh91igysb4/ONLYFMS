// 낚시 어종·낚싯대 데이터. 순수 데이터, 외부 의존 없음(브라우저·Deno 공용).
import { inHours, tideAt, weatherIs, type Conditions, type Season, type WeatherCond } from './clock.ts'
import { regionOn } from './regions.ts'

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legend' | 'mythic'
/** 신화 버프(신화를 잡으면 얻는 영구 강화). 신화마다 서로 다른 하나 */
export type BuffId = 'imugi-scale' | 'dragon-breath' | 'dragon-pearl'
export type AreaId = 'village' | 'river' | 'forest' | 'lake' | 'cave' | 'island' | 'tideflat' | 'swamp' | 'summit' | 'wreck' | 'gorge' | 'cape' | 'floe' | 'hall' | 'hall2' | 'isle' | 'home' | 'farm' | 'mine'
/** surge(용솟음): 신화만 쓴다. 고요(가운데에서 천천히)와 용솟음(멀리 빠르게)을 시간으로 되풀이 */
export type Behavior = 'mixed' | 'smooth' | 'dart' | 'floater' | 'sinker' | 'surge'
export type Species = {
  id: string
  name: string
  rarity: Rarity
  basePrice: number
  minCm: number
  maxCm: number
  difficulty: number
  minRod: RodTier
  behavior: Behavior
  area: AreaId
  /** 없으면 그 지역의 모든 자리 */
  spots?: readonly string[]
  /** 없으면 사계절 */
  seasons?: readonly Season[]
  /** [시작시, 끝시). 끝이 시작보다 작으면 자정을 넘는다. 없으면 하루 종일 */
  hours?: readonly [number, number]
  /** 없으면 날씨 무관. 날씨 하나 또는 묶음(clear 맑은 날·wet 비·눈·storm 궂은 날, clock.ts) */
  weather?: WeatherCond
  /**
   * 전설·신화 어종(세이브당 한 마리). power는 이 어종이 나오는 데 필요한 최소 던지기 힘 (rollCatch가 확인한다).
   * needs·buff는 신화만: needs는 먼저 잡아야 할 전설 id(그 자리 전설을 모두 넣는다), buff는 잡으면 얻는 버프.
   * chance: 이 어종이 걸릴 확률 배율(없으면 1). 무지개 청새치는 무지개가 짧아 평소 전설보다 잘 걸리게 3(2026-12-19 사용자 결정)
   */
  legend?: { power: number; needs?: readonly string[]; buff?: BuffId; chance?: number }
  /**
   * 제철 출현 배율(2026-12-19, logic v53): 같은 등급 후보 안에서 이 어종의 추첨 가중치(없으면 1).
   * 제철 어종은 계절·날씨로 묶고 나오는 동안 2~4배 자주 나온다(rollCatch·econSim)
   */
  boost?: number
}
/** 낚싯대 단계. 5·6단계는 6단계 마무리에서 더한 고급 장비(일반·전설 어종 minRod는 1~4. 5부 난파선 어종이 5, 신화가 5·6(용왕 6)을 쓴다) */
export type RodTier = 1 | 2 | 3 | 4 | 5 | 6
export type Rod = {
  tier: RodTier
  name: string
  price: number
  barBonus: number
  biteScale: number
  weights: Record<'common' | 'uncommon' | 'rare', number>
}

/** tideSpots: 썰물에만 열리는 자리(spotOpen). minRod: 들어가고 던지는 데 필요한 낚싯대 단계(areaMinRod, 없으면 1) */
export type AreaDef = { id: AreaId; name: string; spots: readonly string[]; tideSpots?: readonly string[]; minRod?: RodTier }
/**
 * 안개 계곡(신규 지역, 기능 플래그 REGION_FLAGS.gorge): 마을 강 동쪽 상류. 소(폭포 웅덩이)·여울(바위 사이 빠른 물).
 * 플래그가 꺼져 있으면 AREAS·SPECIES·UNLOCKS·CHALLENGES에 넣지 않는다(regions.ts)
 */
export const GORGE_AREA: AreaDef = { id: 'gorge', name: '안개 계곡', spots: ['pool', 'rapids'] }
/**
 * 등대 갯바위(신규 지역, 기능 플래그 REGION_FLAGS.cape): 마을 모래사장 동쪽 끝에서 이어지는 바위 곶.
 * 갯바위(rock, 곶 앞바다)·조수 웅덩이(reef, 썰물에만 열린다)
 */
export const CAPE_AREA: AreaDef = { id: 'cape', name: '등대 갯바위', spots: ['rock', 'reef'], tideSpots: ['reef'] }
/**
 * 유빙 바다(신규 지역, 기능 플래그 REGION_FLAGS.floe): 갯바위 방파제에서 쇄빙선으로 가는 북쪽 바다. 앞바다(coast)·얼음 물골(pack).
 * 난파선처럼 백골 낚싯대(5단계) 이상이어야 들어가고 던진다
 */
export const FLOE_AREA: AreaDef = { id: 'floe', name: '유빙 바다', spots: ['coast', 'pack'], minRod: 5 }
export const AREAS: readonly AreaDef[] = [
  { id: 'village', name: '바닷가 마을', spots: ['pier', 'shore'] },
  { id: 'river', name: '마을 강', spots: ['river'] },
  { id: 'forest', name: '숲', spots: ['pond', 'waterfall'] },
  { id: 'lake', name: '산 호수', spots: ['lake'] },
  { id: 'cave', name: '동굴', spots: ['cave1', 'cave2', 'cave3'] },
  { id: 'island', name: '섬', spots: ['sea', 'lagoon'] },
  // 낚시 5부 M2: 갯벌(갯골은 썰물에만), 늪지
  { id: 'tideflat', name: '갯벌', spots: ['estuary', 'creek'], tideSpots: ['creek'] },
  { id: 'swamp', name: '늪지', spots: ['marsh', 'bog'] },
  // 낚시 5부 M3: 산정 호수(얼음 구멍·온천), 난파선 앞바다(백골 낚싯대 이상)
  { id: 'summit', name: '산정 호수', spots: ['ice', 'hotspring'] },
  { id: 'wreck', name: '난파선 앞바다', spots: ['wreck', 'abyss'], minRod: 5 },
  ...(regionOn('gorge') ? [GORGE_AREA] : []),
  ...(regionOn('cape') ? [CAPE_AREA] : []),
  ...(regionOn('floe') ? [FLOE_AREA] : []),
  // 마을회관(실내, 낚시 자리 없음). 낚시 자리가 빈 지역은 낚시 지역이 아니다(물고기 목록·경제 계산에서 뺀다)
  { id: 'hall', name: '마을회관', spots: [] },
  // 마을회관 2층 전시관(경제 P2, 기능 플래그 exhibit가 켜져야 화면이 연다). 서버 areas에는 넣지 않는다
  { id: 'hall2', name: '마을회관 2층', spots: [] },
  // 내 섬(내 섬 설계 §5): 배로 가는 개인 섬. A단계에는 낚시터가 없다
  { id: 'isle', name: '내 섬', spots: [] },
  // 내 섬 집 안(C단계): 섬의 집 문으로 들어간다
  { id: 'home', name: '집', spots: [] },
  // 내 농장(개인 농장 설계 §8): 내 섬 선착장의 배로만 간다(기능 플래그 farm). 서버 areas에는 넣지 않는다
  { id: 'farm', name: '농장', spots: [] },
  // 광산(광산 설계 2026-12-04): 화면 전용 지역이라 낚시 자리가 없고 서버 areas에도 넣지 않는다. 호수 층(10·20·30)의 낚시는 `cast`의 area `cave`로 보낸다
  { id: 'mine', name: '폐광', spots: [] },
]
/** 마을회관 냉장고: 1인당 보관 칸 기본값(마을회관 설계 §5). 늘리기는 FRIDGES(v48) */
export const FRIDGE_SIZE = 15
/** 냉장고 단계(v48): JWD로 한 단계씩 산다(buyFridge). 1단계는 기본 */
export type FridgeTier = 1 | 2 | 3 | 4
export const FRIDGES: readonly { tier: FridgeTier; size: number; price: number }[] = [
  { tier: 1, size: FRIDGE_SIZE, price: 0 },
  { tier: 2, size: 20, price: 10000 },
  { tier: 3, size: 30, price: 30000 },
  { tier: 4, size: 40, price: 100000 },
]
/** 냉장고 칸 수. 없거나 모르는 단계(옛 세이브·옛 서버 응답)는 기본 15칸 */
export function fridgeSize(tier: number | undefined): number {
  return FRIDGES.find((f) => f.tier === tier)?.size ?? FRIDGE_SIZE
}

/** 낚시 자리가 있는 지역(물고기 목록·도전과제·경제 계산 대상). 마을회관처럼 자리가 빈 지역은 빠진다 */
export const FISHING_AREAS: readonly AreaDef[] = AREAS.filter((a) => a.spots.length > 0)
export const DEFAULT_AREAS: readonly AreaId[] = ['village', 'river', 'forest', 'hall', 'isle', 'home']
/** 내 섬 모양(내 섬 설계 §5.2). 처음 배를 탈 때 하나를 고른다 */
export type IsleLayoutId = 'crescent' | 'twin'
export const ISLE_LAYOUTS: readonly { id: IsleLayoutId; name: string }[] = [
  { id: 'crescent', name: '초승달 섬' },
  { id: 'twin', name: '쌍둥이 만 섬' },
]
// 돈으로 여는 지역. 기본 지역(DEFAULT_AREAS)은 여기 없다.
// minRod: 이 단계 이상 낚싯대가 있어야 살 수 있다(서버 unlockArea가 확인)
export const GORGE_UNLOCK = { price: 100000, name: '계곡 길 정비', minRod: 3 as RodTier }
export const CAPE_UNLOCK = { price: 200000, name: '갯바위 장화', minRod: 4 as RodTier }
export const FLOE_UNLOCK = { price: 400000, name: '쇄빙선', minRod: 5 as RodTier }
export const UNLOCKS: Readonly<Partial<Record<AreaId, { price: number; name: string; minRod?: RodTier }>>> = {
  lake: { price: 5000, name: '무너진 다리 수리' },
  cave: { price: 15000, name: '동굴 장비' },
  island: { price: 50000, name: '배' },
  tideflat: { price: 30000, name: '갯벌 장화' },
  swamp: { price: 132000, name: '늪 나무 데크' },
  summit: { price: 264000, name: '등산 장비' },
  wreck: { price: 330000, name: '원양 어선', minRod: 5 },
  // 안개 계곡: 카본 낚싯대(3단계) 이상. 다 깬 뒤 콘텐츠라 경제 시뮬레이션 구매 순서(econSim BUY_ORDER)에 넣지 않는다
  ...(regionOn('gorge') ? { gorge: GORGE_UNLOCK } : {}),
  // 등대 갯바위: 명장의 낚싯대(4단계) 이상. 계곡과 같이 BUY_ORDER 밖
  ...(regionOn('cape') ? { cape: CAPE_UNLOCK } : {}),
  // 유빙 바다: 백골 낚싯대(5단계) 이상, 갯바위 방파제 선착장의 쇄빙선. BUY_ORDER 밖
  ...(regionOn('floe') ? { floe: FLOE_UNLOCK } : {}),
}
export const LEGEND_CHANCE = 0.08
/**
 * 날씨 효과(2026-12-19, logic v52): 흐림은 입질 대기 ×0.9, 뇌우는 전설 확률 ×1.5(신화는 그대로).
 * 무지개 청새치처럼 어종마다 따로 두는 배율은 legend.chance
 */
export const WEATHER_FX = { cloudyBite: 0.9, thunderLegend: 1.5 } as const

// ---------------------------------------------------------------- 물때 자리·지역 최소 낚싯대·신화 (낚시 5부)
/** 화면·서버 시계 차이를 봐주는 여유: 이만큼(게임 분) 전에 열려 있었으면 던지기를 받는다 */
export const TIDE_GRACE_MIN = 10
/** 그 자리가 지금 열려 있는가. tideSpots 자리는 썰물에만. 모르는 지역·자리는 false */
export function spotOpen(area: AreaId, spot: string, gameMinute: number): boolean {
  const a = AREAS.find((x) => x.id === area)
  if (!a || !a.spots.includes(spot)) return false
  return !a.tideSpots?.includes(spot) || tideAt(gameMinute) === 'low'
}
/** 그 지역에 들어가 던지는 데 필요한 낚싯대 단계. 없으면 1 */
export function areaMinRod(area: AreaId): RodTier {
  return AREAS.find((x) => x.id === area)?.minRod ?? 1
}
/** 신화 판정 확률(r0와 비교). 자격 있는 전설이 없을 때만 후보가 된다 */
export const MYTHIC_CHANCE = 0.02
export const BUFFS: readonly { id: BuffId; name: string; desc: string }[] = [
  { id: 'imugi-scale', name: '이무기의 비늘', desc: '입질이 15% 빨라집니다' },
  { id: 'dragon-breath', name: '백룡의 숨결', desc: '낚시 바가 8% 길어집니다' },
  { id: 'dragon-pearl', name: '용왕의 여의주', desc: '물고기를 8% 비싸게 팝니다' },
]
/** imugiBite: 입질 지연 배율, dragonBar: 바 크기 배율, pearlSell: 판매가 정수 백분율(반올림 오차를 피하려고 정수) */
export const BUFF_FX = { imugiBite: 0.85, dragonBar: 1.08, pearlSell: 108 } as const
export const isBuffId = (v: unknown): v is BuffId => typeof v === 'string' && BUFFS.some((b) => b.id === v)

// ---------------------------------------------------------------- 도전과제·순간이동기
/**
 * 도전과제 판정 조건. 모두 만족해야 센다(과제 지역에서 잡은 것만).
 * spot: 그 자리, perfect: 완벽하게, weather: 그 날씨, night: 밤(20~5시, isNight), minSizePct: 크기 백분위 이상,
 * distinct: 서로 다른 어종 수를 센다. 조건은 모두 던질 때(pending) 기준이다.
 */
export type ChallengeFilter = { spot?: string; perfect?: true; weather?: WeatherCond; night?: true; minSizePct?: number; distinct?: true }
/**
 * freeBonusPct: 깨면 밸리 진행 투자액(econInvest)이 pct × CHALLENGE_VALUE_PER_PCT(invest.ts)만큼 는다 → 활동 한도의 하루 충전량(econRate)이 오른다
 * (2026-12-03 경제 개편 전에는 미니게임 골드 보너스였고, 필드 이름만 남았다). 열 개를 다 깨면 합 400. 지역 가중(마을·강·숲 작게,
 * 동굴·산정·난파선 크게)은 낚시 시간당 수입 곡선을 따라가게 정했다(gold.test.ts "도전과제 보너스가 낚시 수입 곡선을 따른다"가 고정).
 */
export type Challenge = { id: string; area: AreaId; title: string; desc: string; count: number; filter: ChallengeFilter; freeBonusPct: number }
// 지역마다 하나(AREAS 순서). 어떤 계절에도 깰 수 있어야 한다(계절 한정 어종을 요구하지 않는다, data.test가 확인).
// 숲은 설계 초안 "폭포에서 3종"이 폭포 어종 2종뿐이라 깰 수 없어 "숲에서 3종"으로 바꿨다.
/** 안개 계곡 도전과제: 안개는 네 계절 모두 오고 연준모치·돌고기가 늘 나와 어느 계절에도 깰 수 있다 */
export const GORGE_CHALLENGE: Challenge = { id: 'gorge-fog', area: 'gorge', title: '안개 속 여울', desc: '안개 낀 날 안개 계곡에서 5마리 낚기', count: 5, filter: { weather: 'fog' }, freeBonusPct: 40 }
/** 등대 갯바위 도전과제: 조수 웅덩이는 하루 두 번 열리고 쥐치·용치놀래기·독가시치·자리돔이 늘 나온다 */
export const CAPE_CHALLENGE: Challenge = { id: 'cape-reef', area: 'cape', title: '갯바위의 물때', desc: '조수 웅덩이에서 5마리 낚기', count: 5, filter: { spot: 'reef' }, freeBonusPct: 60 }
/** 유빙 바다 도전과제: 물골은 늘 열려 있고 청어·열빙어 등 흔함이 늘 나온다 */
export const FLOE_CHALLENGE: Challenge = { id: 'floe-pack', area: 'floe', title: '얼음 끝의 낚시꾼', desc: '얼음 물골에서 5마리 낚기', count: 5, filter: { spot: 'pack' }, freeBonusPct: 80 }
export const CHALLENGES: readonly Challenge[] = [
  { id: 'pier-perfect', area: 'village', title: '부두의 명수', desc: '부두에서 완벽하게 3마리 낚기', count: 3, filter: { spot: 'pier', perfect: true }, freeBonusPct: 20 },
  { id: 'river-rain', area: 'river', title: '빗속의 강태공', desc: '비·눈 오는 날 강에서 5마리 낚기', count: 5, filter: { weather: 'wet' }, freeBonusPct: 20 },
  { id: 'forest-variety', area: 'forest', title: '숲의 탐험가', desc: '숲에서 서로 다른 물고기 3종 낚기', count: 3, filter: { distinct: true }, freeBonusPct: 20 },
  { id: 'lake-night', area: 'lake', title: '호수의 밤', desc: '밤(20~5시)에 산 호수에서 5마리 낚기', count: 5, filter: { night: true }, freeBonusPct: 20 },
  { id: 'cave-deep', area: 'cave', title: '용암 낚시꾼', desc: '동굴 가장 깊은 용암에서 5마리 낚기', count: 5, filter: { spot: 'cave3' }, freeBonusPct: 60 },
  { id: 'island-big', area: 'island', title: '섬의 대물', desc: '섬에서 크기 상위 30% 물고기 3마리 낚기', count: 3, filter: { minSizePct: 0.7 }, freeBonusPct: 40 },
  // 낚시 5부 M2: 갯골은 하루 두 번 열리고 짱뚱어·낙지가 사계절, 늪지는 동사리가 사계절·밤낮
  { id: 'tideflat-creek', area: 'tideflat', title: '물때를 아는 사람', desc: '갯골에서 5마리 낚기', count: 5, filter: { spot: 'creek' }, freeBonusPct: 40 },
  { id: 'swamp-rain-night', area: 'swamp', title: '안개 속의 밤낚시', desc: '비·눈 오는 밤 늪지에서 3마리 낚기', count: 3, filter: { weather: 'wet', night: true }, freeBonusPct: 40 },
  // 낚시 5부 M3: 산정 호수·난파선은 계절 조건이 없는 지역. 얼음 구멍은 곤들매기·금강모치가, 밤 심해는 가다랑어가 늘 나온다
  { id: 'summit-perfect', area: 'summit', title: '얼음 위의 인내', desc: '얼음 구멍에서 완벽하게 3마리 낚기', count: 3, filter: { spot: 'ice', perfect: true }, freeBonusPct: 60 },
  { id: 'wreck-abyss-night', area: 'wreck', title: '심해의 밤', desc: '밤(20~5시) 심해에서 5마리 낚기', count: 5, filter: { spot: 'abyss', night: true }, freeBonusPct: 80 },
  ...(regionOn('gorge') ? [GORGE_CHALLENGE] : []),
  ...(regionOn('cape') ? [CAPE_CHALLENGE] : []),
  ...(regionOn('floe') ? [FLOE_CHALLENGE] : []),
]
/** 순간이동 요금 = TP_BASE + ceil(두 이동기 세계 거리(칸) / 10) * TP_PER_10 */
export const TP_BASE = 30
export const TP_PER_10 = 1

/**
 * 안개 계곡 어종 13종(흔함 5·드묾 4·희귀 3·전설 1, 기획 문서 「안개 계곡」 표). 봄 여울(어름치)·가을 소(무태장어)가 제철이고
 * 세줄종개는 늘 나오는 희귀. 전설 달빛 어름치는 봄 안개(시간 조건 없음, 2026-12-19 사용자 결정: 시간대 어종은 늘리지 않는다).
 * 기획 표와 다른 점: 자리마다 흔함 4·드묾 2가 늘 있어야 해서(data.test) 연준모치·자가사리·돌상어·꺽저기를 두 자리 모두로 넓혔다
 */
export const GORGE_SPECIES: readonly Species[] = [
  { id: 'lake-minnow', name: '연준모치', rarity: 'common', basePrice: 110, minCm: 5, maxCm: 10, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'gorge' },
  { id: 'ladislavia', name: '새미', rarity: 'common', basePrice: 115, minCm: 8, maxCm: 15, difficulty: 0.35, minRod: 1, behavior: 'mixed', area: 'gorge', spots: ['pool'] },
  { id: 'pungtungia', name: '돌고기', rarity: 'common', basePrice: 110, minCm: 8, maxCm: 14, difficulty: 0.3, minRod: 1, behavior: 'sinker', area: 'gorge' },
  { id: 'black-pungtungia', name: '감돌고기', rarity: 'common', basePrice: 125, minCm: 7, maxCm: 12, difficulty: 0.4, minRod: 1, behavior: 'dart', area: 'gorge', spots: ['rapids'] },
  { id: 'liobagrus', name: '자가사리', rarity: 'common', basePrice: 120, minCm: 8, maxCm: 13, difficulty: 0.4, minRod: 1, behavior: 'smooth', area: 'gorge' },
  { id: 'kkuguri', name: '꾸구리', rarity: 'uncommon', basePrice: 320, minCm: 7, maxCm: 12, difficulty: 0.55, minRod: 1, behavior: 'sinker', area: 'gorge', spots: ['rapids'], seasons: ['spring'], boost: 2 },
  { id: 'dark-bitterling', name: '묵납자루', rarity: 'uncommon', basePrice: 310, minCm: 6, maxCm: 10, difficulty: 0.5, minRod: 1, behavior: 'floater', area: 'gorge', spots: ['pool'], seasons: ['autumn'], boost: 2 },
  { id: 'rock-gudgeon', name: '돌상어', rarity: 'uncommon', basePrice: 280, minCm: 10, maxCm: 15, difficulty: 0.5, minRod: 1, behavior: 'sinker', area: 'gorge' },
  { id: 'kawamebari', name: '꺽저기', rarity: 'uncommon', basePrice: 270, minCm: 10, maxCm: 18, difficulty: 0.5, minRod: 1, behavior: 'mixed', area: 'gorge' },
  { id: 'eoreumchi', name: '어름치', rarity: 'rare', basePrice: 1700, minCm: 30, maxCm: 50, difficulty: 0.86, minRod: 3, behavior: 'dart', area: 'gorge', spots: ['rapids'], seasons: ['spring'], boost: 3 },
  { id: 'mottled-eel', name: '무태장어', rarity: 'rare', basePrice: 1650, minCm: 80, maxCm: 160, difficulty: 0.88, minRod: 3, behavior: 'mixed', area: 'gorge', spots: ['pool'], seasons: ['autumn'], boost: 3 },
  { id: 'striped-loach', name: '세줄종개', rarity: 'rare', basePrice: 900, minCm: 8, maxCm: 14, difficulty: 0.78, minRod: 3, behavior: 'sinker', area: 'gorge' },
  { id: 'moon-eoreumchi', name: '달빛 어름치', rarity: 'legend', basePrice: 4500, minCm: 60, maxCm: 90, difficulty: 0.95, minRod: 3, behavior: 'dart', area: 'gorge', spots: ['rapids'], seasons: ['spring'], weather: 'fog', legend: { power: 0.95 } },
]

/**
 * 신규 지역 어종 id(플래그와 상관없이 전부). 전시관(마을회관 2층) 받침대는 기존 전설 10·신화 3 자리뿐이라
 * 신규 지역 전설은 받침대·그림을 더할 때까지 전시 대상(gallery.ts SPECIAL_IDS)에서 뺀다
 */
/**
 * 등대 갯바위 어종 14종(흔함 5·드묾 5·희귀 3·전설 1, 기획 문서 「등대 갯바위」 표). 여름이 제철(벵에돔·부시리, 비·눈 오면 혹돔)이고
 * 능성어는 늘 나오는 희귀. 전설 폭풍왕 부시리는 여름 뇌우. 무늬오징어는 가을, 갑오징어는 봄.
 * 기획 표와 다른 점: 자리마다 흔함 4·드묾 2가 늘 있어야 해서(data.test) 쥐치·용치놀래기를 두 자리 모두로 넓혔고,
 * 쏠종개는 흐림 조건을 빼고 두 자리 모두에서 늘 나온다(흐림 한정이면 겨울 갯바위·여름 웅덩이에 드묾이 1종뿐)
 */
export const CAPE_SPECIES: readonly Species[] = [
  { id: 'filefish', name: '쥐치', rarity: 'common', basePrice: 140, minCm: 15, maxCm: 30, difficulty: 0.4, minRod: 1, behavior: 'mixed', area: 'cape' },
  { id: 'surfperch', name: '망상어', rarity: 'common', basePrice: 130, minCm: 15, maxCm: 25, difficulty: 0.35, minRod: 1, behavior: 'smooth', area: 'cape', spots: ['rock'] },
  { id: 'wrasse', name: '용치놀래기', rarity: 'common', basePrice: 135, minCm: 12, maxCm: 25, difficulty: 0.4, minRod: 1, behavior: 'dart', area: 'cape' },
  { id: 'rabbitfish', name: '독가시치', rarity: 'common', basePrice: 150, minCm: 20, maxCm: 35, difficulty: 0.45, minRod: 1, behavior: 'mixed', area: 'cape' },
  { id: 'damselfish', name: '자리돔', rarity: 'common', basePrice: 130, minCm: 10, maxCm: 18, difficulty: 0.4, minRod: 1, behavior: 'dart', area: 'cape', spots: ['reef'] },
  { id: 'opaleye', name: '벵에돔', rarity: 'uncommon', basePrice: 440, minCm: 25, maxCm: 45, difficulty: 0.6, minRod: 1, behavior: 'dart', area: 'cape', spots: ['rock'], seasons: ['summer'], boost: 3 },
  { id: 'bigfin-squid', name: '무늬오징어', rarity: 'uncommon', basePrice: 400, minCm: 20, maxCm: 45, difficulty: 0.6, minRod: 1, behavior: 'mixed', area: 'cape', seasons: ['autumn'], boost: 2 },
  { id: 'cuttlefish', name: '갑오징어', rarity: 'uncommon', basePrice: 380, minCm: 15, maxCm: 35, difficulty: 0.55, minRod: 1, behavior: 'sinker', area: 'cape', spots: ['reef'], seasons: ['spring'], boost: 2 },
  { id: 'eel-catfish', name: '쏠종개', rarity: 'uncommon', basePrice: 360, minCm: 15, maxCm: 30, difficulty: 0.55, minRod: 1, behavior: 'sinker', area: 'cape' },
  { id: 'scribbled-filefish', name: '객주리', rarity: 'uncommon', basePrice: 330, minCm: 25, maxCm: 50, difficulty: 0.5, minRod: 1, behavior: 'smooth', area: 'cape' },
  { id: 'bulgyhead', name: '혹돔', rarity: 'rare', basePrice: 1900, minCm: 50, maxCm: 90, difficulty: 0.86, minRod: 4, behavior: 'mixed', area: 'cape', spots: ['rock'], seasons: ['summer'], weather: 'wet', boost: 4 },
  { id: 'kingfish', name: '부시리', rarity: 'rare', basePrice: 1700, minCm: 60, maxCm: 130, difficulty: 0.88, minRod: 4, behavior: 'dart', area: 'cape', seasons: ['summer'], boost: 3 },
  { id: 'sevenband', name: '능성어', rarity: 'rare', basePrice: 850, minCm: 30, maxCm: 60, difficulty: 0.8, minRod: 4, behavior: 'sinker', area: 'cape' },
  { id: 'storm-kingfish', name: '폭풍왕 부시리', rarity: 'legend', basePrice: 7000, minCm: 120, maxCm: 180, difficulty: 0.96, minRod: 4, behavior: 'dart', area: 'cape', spots: ['rock'], seasons: ['summer'], weather: 'thunder', legend: { power: 0.95 } },
]

/**
 * 유빙 바다 어종 13종(흔함 5·드묾 4·희귀 3·전설 1, 기획 문서 「유빙 바다」 표). 모두 백골 낚싯대(5단계) 이상.
 * 겨울이 제철(도루묵·대구, 물골 킹크랩 ×4, 눈·눈보라 오면 앞바다 대게 ×4)이고 명태(물골 ×2)는 늘, 은대구는 늘 나오는 희귀.
 * 전설 빙해 대왕게는 겨울 눈보라. 얼음판은 계절과 상관없이 떠 있다(구멍 낚시는 산정 호수 것으로 남긴다).
 * 기획 표와 다른 점: 자리마다 흔함 4·드묾 2가 늘 있어야 해서(data.test) 청어·임연수어·양미리·열빙어를 두 자리 모두로,
 * 털게를 두 자리 모두로 넓혔다(겨울 아닌 물골에 드묾이 명태 1종뿐이 된다). 킹크랩은 기획의 「늘 ×3」이면 물골이 사계절
 * 1위(econSim 백골 봄·여름 1위)라 겨울 한정 ×4로 바꿨다(겨울 물골은 난파선 심해와 1% 안으로 2위)
 */
export const FLOE_SPECIES: readonly Species[] = [
  { id: 'herring', name: '청어', rarity: 'common', basePrice: 210, minCm: 20, maxCm: 35, difficulty: 0.45, minRod: 5, behavior: 'dart', area: 'floe' },
  { id: 'atka-mackerel', name: '임연수어', rarity: 'common', basePrice: 220, minCm: 25, maxCm: 40, difficulty: 0.45, minRod: 5, behavior: 'mixed', area: 'floe' },
  { id: 'sand-lance', name: '양미리', rarity: 'common', basePrice: 200, minCm: 10, maxCm: 20, difficulty: 0.4, minRod: 5, behavior: 'dart', area: 'floe' },
  { id: 'sandfish', name: '도루묵', rarity: 'common', basePrice: 230, minCm: 15, maxCm: 25, difficulty: 0.45, minRod: 5, behavior: 'sinker', area: 'floe', seasons: ['winter'] },
  { id: 'smelt-ice', name: '열빙어', rarity: 'common', basePrice: 210, minCm: 12, maxCm: 20, difficulty: 0.45, minRod: 5, behavior: 'dart', area: 'floe' },
  { id: 'pacific-cod', name: '대구', rarity: 'uncommon', basePrice: 560, minCm: 50, maxCm: 100, difficulty: 0.6, minRod: 5, behavior: 'sinker', area: 'floe', seasons: ['winter'], boost: 2 },
  { id: 'pollock', name: '명태', rarity: 'uncommon', basePrice: 520, minCm: 40, maxCm: 70, difficulty: 0.6, minRod: 5, behavior: 'mixed', area: 'floe', spots: ['pack'], boost: 2 },
  { id: 'horsehair-crab', name: '털게', rarity: 'uncommon', basePrice: 540, minCm: 8, maxCm: 15, difficulty: 0.6, minRod: 5, behavior: 'sinker', area: 'floe' },
  { id: 'red-snow-crab', name: '홍게', rarity: 'uncommon', basePrice: 500, minCm: 8, maxCm: 15, difficulty: 0.55, minRod: 5, behavior: 'sinker', area: 'floe', spots: ['coast'] },
  { id: 'king-crab', name: '킹크랩', rarity: 'rare', basePrice: 1800, minCm: 60, maxCm: 150, difficulty: 0.9, minRod: 5, behavior: 'mixed', area: 'floe', spots: ['pack'], seasons: ['winter'], boost: 4 },
  { id: 'snow-crab', name: '대게', rarity: 'rare', basePrice: 1700, minCm: 50, maxCm: 100, difficulty: 0.88, minRod: 5, behavior: 'mixed', area: 'floe', spots: ['coast'], seasons: ['winter'], weather: 'wet', boost: 4 },
  { id: 'sablefish', name: '은대구', rarity: 'rare', basePrice: 850, minCm: 50, maxCm: 100, difficulty: 0.82, minRod: 5, behavior: 'smooth', area: 'floe' },
  { id: 'glacier-king', name: '빙해 대왕게', rarity: 'legend', basePrice: 9500, minCm: 150, maxCm: 250, difficulty: 0.97, minRod: 5, behavior: 'sinker', area: 'floe', spots: ['pack'], seasons: ['winter'], weather: 'blizzard', legend: { power: 0.95 } },
]

export const REGION_SPECIES_IDS: ReadonlySet<string> = new Set([...GORGE_SPECIES, ...CAPE_SPECIES, ...FLOE_SPECIES].map((s) => s.id))

export const SPECIES: Species[] = [
  { id: 'anchovy', name: '멸치', rarity: 'common', basePrice: 20, minCm: 8, maxCm: 15, difficulty: 0.15, minRod: 1, behavior: 'dart', area: 'village', seasons: ['spring', 'autumn'] },
  { id: 'goby', name: '망둥어', rarity: 'common', basePrice: 25, minCm: 8, maxCm: 20, difficulty: 0.2, minRod: 1, behavior: 'mixed', area: 'village' },
  { id: 'horse-mackerel', name: '전갱이', rarity: 'common', basePrice: 30, minCm: 15, maxCm: 35, difficulty: 0.2, minRod: 1, behavior: 'mixed', area: 'village' },
  { id: 'mackerel', name: '고등어', rarity: 'common', basePrice: 50, minCm: 25, maxCm: 45, difficulty: 0.3, minRod: 1, behavior: 'mixed', area: 'village', seasons: ['summer', 'autumn', 'winter'], hours: [6, 19] },
  { id: 'mullet', name: '숭어', rarity: 'uncommon', basePrice: 80, minCm: 30, maxCm: 70, difficulty: 0.4, minRod: 1, behavior: 'smooth', area: 'village', seasons: ['spring', 'winter'], hours: [6, 19] },
  { id: 'rockfish', name: '우럭', rarity: 'uncommon', basePrice: 110, minCm: 20, maxCm: 50, difficulty: 0.45, minRod: 1, behavior: 'sinker', area: 'village' },
  { id: 'flounder', name: '도다리', rarity: 'uncommon', basePrice: 130, minCm: 20, maxCm: 45, difficulty: 0.45, minRod: 1, behavior: 'sinker', area: 'village', seasons: ['spring', 'summer'] },
  { id: 'squid', name: '오징어', rarity: 'uncommon', basePrice: 150, minCm: 20, maxCm: 40, difficulty: 0.5, minRod: 1, behavior: 'mixed', area: 'village', seasons: ['winter'], hours: [18, 2] },
  { id: 'hairtail', name: '갈치', rarity: 'uncommon', basePrice: 120, minCm: 60, maxCm: 120, difficulty: 0.55, minRod: 1, behavior: 'dart', area: 'village', seasons: ['autumn', 'winter'], hours: [20, 5] },
  { id: 'conger', name: '붕장어', rarity: 'uncommon', basePrice: 110, minCm: 40, maxCm: 90, difficulty: 0.6, minRod: 1, behavior: 'smooth', area: 'village', seasons: ['spring', 'autumn'], hours: [16, 2], weather: 'wet' },
  { id: 'pufferfish', name: '복어', rarity: 'uncommon', basePrice: 140, minCm: 15, maxCm: 35, difficulty: 0.72, minRod: 1, behavior: 'floater', area: 'village', seasons: ['summer'], weather: 'sun' },
  { id: 'red-seabream', name: '참돔', rarity: 'rare', basePrice: 300, minCm: 40, maxCm: 90, difficulty: 0.65, minRod: 2, behavior: 'mixed', area: 'village', seasons: ['spring', 'autumn'] },
  { id: 'seabass', name: '농어', rarity: 'rare', basePrice: 400, minCm: 50, maxCm: 100, difficulty: 0.7, minRod: 2, behavior: 'dart', area: 'village', seasons: ['summer', 'autumn'] },
  { id: 'yellowtail', name: '방어', rarity: 'rare', basePrice: 600, minCm: 60, maxCm: 110, difficulty: 0.75, minRod: 2, behavior: 'smooth', area: 'village', seasons: ['winter'] },
  { id: 'octopus', name: '문어', rarity: 'rare', basePrice: 350, minCm: 30, maxCm: 90, difficulty: 0.85, minRod: 2, behavior: 'sinker', area: 'village', seasons: ['summer'], hours: [6, 13] },
  { id: 'grouper', name: '다금바리', rarity: 'legend', basePrice: 2500, minCm: 80, maxCm: 140, difficulty: 0.95, minRod: 3, behavior: 'mixed', area: 'village', spots: ['pier'], seasons: ['winter'], legend: { power: 0.95 } },
  // 마을 강
  { id: 'pale-chub', name: '피라미', rarity: 'common', basePrice: 20, minCm: 8, maxCm: 15, difficulty: 0.2, minRod: 1, behavior: 'dart', area: 'river' },
  { id: 'dark-chub', name: '갈겨니', rarity: 'common', basePrice: 25, minCm: 10, maxCm: 18, difficulty: 0.25, minRod: 1, behavior: 'mixed', area: 'river' },
  { id: 'skin-carp', name: '누치', rarity: 'common', basePrice: 45, minCm: 25, maxCm: 50, difficulty: 0.3, minRod: 1, behavior: 'smooth', area: 'river', seasons: ['spring', 'summer', 'autumn'], hours: [6, 19] },
  { id: 'aucha-perch', name: '꺽지', rarity: 'uncommon', basePrice: 90, minCm: 12, maxCm: 25, difficulty: 0.45, minRod: 1, behavior: 'sinker', area: 'river' },
  { id: 'sweetfish', name: '은어', rarity: 'uncommon', basePrice: 120, minCm: 15, maxCm: 30, difficulty: 0.5, minRod: 1, behavior: 'dart', area: 'river', seasons: ['summer'], hours: [6, 19] },
  { id: 'catfish', name: '메기', rarity: 'uncommon', basePrice: 130, minCm: 30, maxCm: 80, difficulty: 0.55, minRod: 1, behavior: 'mixed', area: 'river', seasons: ['spring', 'summer', 'autumn'], weather: 'wet' },
  { id: 'mandarin-fish', name: '쏘가리', rarity: 'rare', basePrice: 350, minCm: 25, maxCm: 55, difficulty: 0.7, minRod: 2, behavior: 'mixed', area: 'river' },
  { id: 'eel', name: '뱀장어', rarity: 'rare', basePrice: 400, minCm: 40, maxCm: 90, difficulty: 0.75, minRod: 2, behavior: 'smooth', area: 'river', seasons: ['summer', 'autumn'], hours: [20, 5] },
  { id: 'golden-mandarin', name: '황금 쏘가리', rarity: 'legend', basePrice: 3000, minCm: 50, maxCm: 80, difficulty: 0.92, minRod: 3, behavior: 'mixed', area: 'river', seasons: ['summer'], weather: 'wet', legend: { power: 0.95 } },
  // 숲
  { id: 'crucian', name: '붕어', rarity: 'common', basePrice: 25, minCm: 10, maxCm: 30, difficulty: 0.2, minRod: 1, behavior: 'mixed', area: 'forest', spots: ['pond'] },
  { id: 'carp', name: '잉어', rarity: 'common', basePrice: 40, minCm: 30, maxCm: 80, difficulty: 0.25, minRod: 1, behavior: 'smooth', area: 'forest', spots: ['pond'] },
  { id: 'bluegill', name: '블루길', rarity: 'common', basePrice: 15, minCm: 8, maxCm: 20, difficulty: 0.15, minRod: 1, behavior: 'mixed', area: 'forest', spots: ['pond'], seasons: ['spring', 'summer', 'autumn'], hours: [6, 19] },
  { id: 'loach', name: '미꾸라지', rarity: 'uncommon', basePrice: 60, minCm: 8, maxCm: 18, difficulty: 0.4, minRod: 1, behavior: 'sinker', area: 'forest', spots: ['pond'], seasons: ['spring', 'summer', 'autumn'], weather: 'wet' },
  { id: 'snakehead', name: '가물치', rarity: 'uncommon', basePrice: 150, minCm: 40, maxCm: 90, difficulty: 0.65, minRod: 1, behavior: 'mixed', area: 'forest', spots: ['pond'], seasons: ['summer', 'autumn'], hours: [20, 5] },
  { id: 'stream-minnow', name: '버들치', rarity: 'common', basePrice: 20, minCm: 6, maxCm: 12, difficulty: 0.25, minRod: 1, behavior: 'dart', area: 'forest', spots: ['waterfall'] },
  { id: 'lenok', name: '열목어', rarity: 'rare', basePrice: 380, minCm: 30, maxCm: 70, difficulty: 0.72, minRod: 2, behavior: 'dart', area: 'forest', spots: ['waterfall'], seasons: ['autumn', 'winter'] },
  { id: 'century-snakehead', name: '백년 가물치', rarity: 'legend', basePrice: 2800, minCm: 90, maxCm: 150, difficulty: 0.9, minRod: 3, behavior: 'sinker', area: 'forest', spots: ['pond'], seasons: ['spring'], hours: [20, 5], legend: { power: 0 } },
  // 산 호수
  { id: 'rainbow-trout', name: '무지개송어', rarity: 'common', basePrice: 60, minCm: 25, maxCm: 60, difficulty: 0.35, minRod: 1, behavior: 'mixed', area: 'lake' },
  { id: 'largemouth-bass', name: '큰입배스', rarity: 'common', basePrice: 70, minCm: 25, maxCm: 55, difficulty: 0.4, minRod: 1, behavior: 'mixed', area: 'lake' },
  { id: 'smelt', name: '빙어', rarity: 'common', basePrice: 30, minCm: 8, maxCm: 15, difficulty: 0.3, minRod: 1, behavior: 'dart', area: 'lake', seasons: ['winter'] },
  { id: 'masu-salmon', name: '산천어', rarity: 'uncommon', basePrice: 180, minCm: 20, maxCm: 40, difficulty: 0.55, minRod: 1, behavior: 'dart', area: 'lake', seasons: ['autumn', 'winter'], hours: [6, 19] },
  { id: 'skygazer', name: '강준치', rarity: 'uncommon', basePrice: 160, minCm: 40, maxCm: 90, difficulty: 0.6, minRod: 1, behavior: 'smooth', area: 'lake', seasons: ['spring', 'summer'], weather: 'wet' },
  { id: 'israeli-carp', name: '향어', rarity: 'uncommon', basePrice: 150, minCm: 40, maxCm: 80, difficulty: 0.5, minRod: 1, behavior: 'smooth', area: 'lake', hours: [20, 5] },
  { id: 'sturgeon', name: '철갑상어', rarity: 'rare', basePrice: 700, minCm: 80, maxCm: 160, difficulty: 0.85, minRod: 2, behavior: 'sinker', area: 'lake', seasons: ['summer', 'winter'], hours: [6, 19] },
  { id: 'silver-king-trout', name: '은빛 대왕송어', rarity: 'legend', basePrice: 4000, minCm: 70, maxCm: 120, difficulty: 0.95, minRod: 3, behavior: 'dart', area: 'lake', seasons: ['autumn'], weather: 'fog', legend: { power: 0.95 } },
  // 동굴
  { id: 'blind-fish', name: '장님고기', rarity: 'common', basePrice: 60, minCm: 8, maxCm: 20, difficulty: 0.3, minRod: 1, behavior: 'mixed', area: 'cave', spots: ['cave1'] },
  { id: 'cave-crayfish', name: '돌가재어', rarity: 'common', basePrice: 70, minCm: 10, maxCm: 25, difficulty: 0.35, minRod: 1, behavior: 'sinker', area: 'cave', spots: ['cave1'] },
  { id: 'crystal-fry', name: '수정치어', rarity: 'common', basePrice: 90, minCm: 6, maxCm: 14, difficulty: 0.45, minRod: 1, behavior: 'dart', area: 'cave', spots: ['cave2'] },
  { id: 'bat-catfish', name: '박쥐메기', rarity: 'uncommon', basePrice: 220, minCm: 30, maxCm: 70, difficulty: 0.65, minRod: 1, behavior: 'smooth', area: 'cave', spots: ['cave2'] },
  { id: 'ember-carp', name: '불꽃잉어', rarity: 'common', basePrice: 150, minCm: 30, maxCm: 60, difficulty: 0.6, minRod: 1, behavior: 'mixed', area: 'cave', spots: ['cave3'] },
  { id: 'lava-eel', name: '용암장어', rarity: 'rare', basePrice: 900, minCm: 60, maxCm: 120, difficulty: 0.9, minRod: 3, behavior: 'mixed', area: 'cave', spots: ['cave3'] },
  { id: 'fire-dragonfish', name: '화룡어', rarity: 'legend', basePrice: 6000, minCm: 90, maxCm: 150, difficulty: 0.98, minRod: 4, behavior: 'dart', area: 'cave', spots: ['cave3'], legend: { power: 0.95 } },
  // 섬
  { id: 'clownfish', name: '흰동가리', rarity: 'common', basePrice: 100, minCm: 6, maxCm: 11, difficulty: 0.35, minRod: 1, behavior: 'mixed', area: 'island', spots: ['lagoon'] },
  { id: 'butterflyfish', name: '나비고기', rarity: 'common', basePrice: 120, minCm: 10, maxCm: 20, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'island', spots: ['lagoon'] },
  { id: 'blue-damsel', name: '청줄돔', rarity: 'common', basePrice: 110, minCm: 8, maxCm: 18, difficulty: 0.3, minRod: 1, behavior: 'smooth', area: 'island', spots: ['sea'] },
  { id: 'lionfish', name: '쏠배감펭', rarity: 'uncommon', basePrice: 340, minCm: 20, maxCm: 38, difficulty: 0.6, minRod: 1, behavior: 'smooth', area: 'island', spots: ['lagoon'], hours: [20, 5] },
  { id: 'moray', name: '곰치', rarity: 'uncommon', basePrice: 360, minCm: 60, maxCm: 150, difficulty: 0.65, minRod: 1, behavior: 'sinker', area: 'island', spots: ['sea'], weather: 'wet' },
  { id: 'stingray', name: '가오리', rarity: 'rare', basePrice: 850, minCm: 50, maxCm: 120, difficulty: 0.8, minRod: 2, behavior: 'sinker', area: 'island', spots: ['lagoon'] },
  { id: 'mahi', name: '만새기', rarity: 'rare', basePrice: 1150, minCm: 60, maxCm: 140, difficulty: 0.82, minRod: 2, behavior: 'dart', area: 'island', spots: ['sea'], weather: 'sun', boost: 2 },
  { id: 'rainbow-marlin', name: '무지개 청새치', rarity: 'legend', basePrice: 8000, minCm: 150, maxCm: 300, difficulty: 0.98, minRod: 4, behavior: 'dart', area: 'island', spots: ['sea'], weather: 'rainbow', legend: { power: 0.95, chance: 3 } },
  // 갯벌(낚시 5부 M2). 갯골(creek)은 썰물에만 열린다(spotOpen) — 왕민어의 시간(2~5시)도 썰물 안
  { id: 'mudskipper', name: '짱뚱어', rarity: 'common', basePrice: 120, minCm: 10, maxCm: 20, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'tideflat', spots: ['creek'] },
  { id: 'small-octopus', name: '낙지', rarity: 'common', basePrice: 150, minCm: 20, maxCm: 50, difficulty: 0.4, minRod: 1, behavior: 'sinker', area: 'tideflat', spots: ['creek'] },
  { id: 'grass-goby', name: '풀망둑', rarity: 'common', basePrice: 100, minCm: 15, maxCm: 45, difficulty: 0.3, minRod: 1, behavior: 'mixed', area: 'tideflat', spots: ['estuary'] },
  { id: 'blue-crab', name: '꽃게', rarity: 'uncommon', basePrice: 320, minCm: 15, maxCm: 25, difficulty: 0.5, minRod: 1, behavior: 'mixed', area: 'tideflat', spots: ['creek'], seasons: ['spring', 'autumn'] },
  { id: 'spoon-worm', name: '개불', rarity: 'uncommon', basePrice: 260, minCm: 10, maxCm: 30, difficulty: 0.45, minRod: 1, behavior: 'smooth', area: 'tideflat', spots: ['creek'], weather: 'wet' },
  { id: 'grenadier-anchovy', name: '웅어', rarity: 'uncommon', basePrice: 280, minCm: 20, maxCm: 30, difficulty: 0.5, minRod: 1, behavior: 'dart', area: 'tideflat', spots: ['estuary'], seasons: ['spring', 'summer'] },
  { id: 'mitten-crab', name: '참게', rarity: 'uncommon', basePrice: 300, minCm: 5, maxCm: 10, difficulty: 0.55, minRod: 1, behavior: 'sinker', area: 'tideflat', spots: ['estuary'], seasons: ['autumn', 'winter'], hours: [20, 5] },
  { id: 'river-puffer', name: '황복', rarity: 'rare', basePrice: 1150, minCm: 20, maxCm: 45, difficulty: 0.8, minRod: 2, behavior: 'floater', area: 'tideflat', seasons: ['spring', 'summer'], boost: 2 },
  { id: 'king-croaker', name: '왕민어', rarity: 'legend', basePrice: 5000, minCm: 70, maxCm: 130, difficulty: 0.93, minRod: 4, behavior: 'sinker', area: 'tideflat', spots: ['creek'], seasons: ['summer'], weather: 'downpour', legend: { power: 0.95 } },
  // 늪지(낚시 5부 M2). 비·밤 전용이 많다. 이무기는 신화(세이브당 한 마리, 백년 가물치·천년 자라를 먼저 잡아야 한다)
  { id: 'bitterling', name: '납자루', rarity: 'common', basePrice: 120, minCm: 5, maxCm: 10, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'swamp', spots: ['marsh'] },
  { id: 'dark-sleeper', name: '동사리', rarity: 'common', basePrice: 150, minCm: 10, maxCm: 25, difficulty: 0.4, minRod: 1, behavior: 'sinker', area: 'swamp' },
  { id: 'paradise-fish', name: '버들붕어', rarity: 'common', basePrice: 130, minCm: 5, maxCm: 10, difficulty: 0.35, minRod: 1, behavior: 'floater', area: 'swamp', spots: ['marsh'], seasons: ['spring', 'summer', 'autumn'], hours: [6, 19] },
  { id: 'bullfrog', name: '황소개구리', rarity: 'uncommon', basePrice: 300, minCm: 10, maxCm: 20, difficulty: 0.5, minRod: 1, behavior: 'floater', area: 'swamp', spots: ['marsh'], hours: [20, 5] },
  { id: 'bullhead', name: '동자개', rarity: 'uncommon', basePrice: 340, minCm: 15, maxCm: 30, difficulty: 0.55, minRod: 1, behavior: 'mixed', area: 'swamp', hours: [20, 5] },
  { id: 'swamp-eel', name: '드렁허리', rarity: 'uncommon', basePrice: 380, minCm: 30, maxCm: 60, difficulty: 0.6, minRod: 1, behavior: 'smooth', area: 'swamp', spots: ['bog'], weather: 'wet' },
  { id: 'softshell-turtle', name: '자라', rarity: 'rare', basePrice: 1200, minCm: 15, maxCm: 35, difficulty: 0.78, minRod: 3, behavior: 'sinker', area: 'swamp', spots: ['bog'], weather: 'wet' },
  { id: 'lamprey', name: '칠성장어', rarity: 'rare', basePrice: 1050, minCm: 30, maxCm: 60, difficulty: 0.82, minRod: 3, behavior: 'smooth', area: 'swamp', spots: ['bog'] },
  { id: 'thousand-turtle', name: '천년 자라', rarity: 'legend', basePrice: 5500, minCm: 60, maxCm: 100, difficulty: 0.94, minRod: 4, behavior: 'sinker', area: 'swamp', spots: ['bog'], weather: 'drizzle', legend: { power: 0.95 } },
  { id: 'imugi', name: '이무기', rarity: 'mythic', basePrice: 20000, minCm: 300, maxCm: 600, difficulty: 0.97, minRod: 5, behavior: 'surge', area: 'swamp', spots: ['bog'], hours: [20, 5], weather: 'wet', legend: { power: 0.95, needs: ['century-snakehead', 'thousand-turtle'], buff: 'imugi-scale' } },
  // 산정 호수(낚시 5부 M3). 일 년 내내 얼어 있어 계절 조건이 없다. 얼음 구멍(ice)·온천(hotspring).
  // 천지 백룡은 신화(은빛 대왕송어·설백 자치를 먼저 잡아야 한다)
  { id: 'char', name: '곤들매기', rarity: 'common', basePrice: 150, minCm: 20, maxCm: 40, difficulty: 0.45, minRod: 1, behavior: 'mixed', area: 'summit', spots: ['ice'] },
  { id: 'gold-minnow', name: '금강모치', rarity: 'common', basePrice: 120, minCm: 6, maxCm: 10, difficulty: 0.4, minRod: 1, behavior: 'dart', area: 'summit', spots: ['ice'] },
  { id: 'spring-crucian', name: '온천붕어', rarity: 'common', basePrice: 160, minCm: 10, maxCm: 25, difficulty: 0.35, minRod: 1, behavior: 'smooth', area: 'summit', spots: ['hotspring'] },
  { id: 'burbot', name: '모캐', rarity: 'uncommon', basePrice: 390, minCm: 30, maxCm: 80, difficulty: 0.6, minRod: 1, behavior: 'sinker', area: 'summit', spots: ['ice'], hours: [20, 5] },
  { id: 'snow-trout', name: '눈송어', rarity: 'uncommon', basePrice: 420, minCm: 25, maxCm: 50, difficulty: 0.6, minRod: 1, behavior: 'dart', area: 'summit', spots: ['ice'], weather: 'wet' },
  { id: 'spring-tetra', name: '온천 열대어', rarity: 'uncommon', basePrice: 360, minCm: 4, maxCm: 8, difficulty: 0.55, minRod: 1, behavior: 'floater', area: 'summit', spots: ['hotspring'] },
  { id: 'taimen', name: '자치', rarity: 'rare', basePrice: 1800, minCm: 60, maxCm: 120, difficulty: 0.88, minRod: 4, behavior: 'dart', area: 'summit', spots: ['ice'], seasons: ['spring', 'autumn'], boost: 3 },
  { id: 'snowwhite-taimen', name: '설백 자치', rarity: 'legend', basePrice: 6500, minCm: 90, maxCm: 150, difficulty: 0.95, minRod: 4, behavior: 'dart', area: 'summit', spots: ['ice'], weather: 'sun', legend: { power: 0.95 } },
  { id: 'white-dragon', name: '천지 백룡', rarity: 'mythic', basePrice: 24000, minCm: 200, maxCm: 400, difficulty: 0.98, minRod: 5, behavior: 'surge', area: 'summit', spots: ['ice'], seasons: ['winter'], weather: 'wet', legend: { power: 0.95, needs: ['silver-king-trout', 'snowwhite-taimen'], buff: 'dragon-breath' } },
  // 난파선 앞바다(낚시 5부 M3). 섬 너머 먼 바다라 계절 조건이 없고, 모든 어종이 백골 낚싯대(5단계) 이상.
  // 용왕은 신화(다금바리·무지개 청새치·산갈치를 먼저 잡아야 하고 용왕의 낚싯대로만)
  { id: 'skipjack', name: '가다랑어', rarity: 'common', basePrice: 200, minCm: 40, maxCm: 80, difficulty: 0.5, minRod: 5, behavior: 'dart', area: 'wreck', spots: ['abyss'] },
  { id: 'amberjack', name: '잿방어', rarity: 'common', basePrice: 240, minCm: 60, maxCm: 150, difficulty: 0.55, minRod: 5, behavior: 'smooth', area: 'wreck', spots: ['wreck'] },
  { id: 'black-rockfish', name: '볼락', rarity: 'common', basePrice: 180, minCm: 15, maxCm: 35, difficulty: 0.45, minRod: 5, behavior: 'sinker', area: 'wreck', spots: ['wreck'] },
  { id: 'sunfish', name: '개복치', rarity: 'uncommon', basePrice: 550, minCm: 100, maxCm: 250, difficulty: 0.55, minRod: 5, behavior: 'floater', area: 'wreck', spots: ['wreck'], weather: 'clear' },
  { id: 'flyingfish', name: '날치', rarity: 'uncommon', basePrice: 420, minCm: 20, maxCm: 35, difficulty: 0.6, minRod: 5, behavior: 'dart', area: 'wreck', spots: ['abyss'], hours: [6, 19] },
  { id: 'anglerfish', name: '아귀', rarity: 'uncommon', basePrice: 560, minCm: 40, maxCm: 100, difficulty: 0.7, minRod: 5, behavior: 'sinker', area: 'wreck', spots: ['abyss'], weather: 'wet' },
  { id: 'bluefin', name: '참다랑어', rarity: 'rare', basePrice: 1800, minCm: 100, maxCm: 250, difficulty: 0.9, minRod: 5, behavior: 'dart', area: 'wreck', spots: ['abyss'], seasons: ['autumn', 'winter'], boost: 3 },
  { id: 'giant-squid', name: '대왕오징어', rarity: 'rare', basePrice: 1250, minCm: 200, maxCm: 600, difficulty: 0.92, minRod: 5, behavior: 'mixed', area: 'wreck', spots: ['abyss'] },
  { id: 'oarfish', name: '산갈치', rarity: 'legend', basePrice: 9000, minCm: 300, maxCm: 800, difficulty: 0.96, minRod: 5, behavior: 'smooth', area: 'wreck', spots: ['abyss'], weather: 'storm', legend: { power: 0.95 } },
  { id: 'dragon-king', name: '용왕', rarity: 'mythic', basePrice: 30000, minCm: 400, maxCm: 900, difficulty: 1, minRod: 6, behavior: 'surge', area: 'wreck', spots: ['abyss'], weather: 'wet', legend: { power: 0.98, needs: ['grouper', 'rainbow-marlin', 'oarfish'], buff: 'dragon-pearl' } },
  // 확장(2026-11-25): 바닷가 마을. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'greenling', name: '노래미', rarity: 'common', basePrice: 40, minCm: 20, maxCm: 45, difficulty: 0.25, minRod: 1, behavior: 'sinker', area: 'village' },
  { id: 'halfbeak', name: '학꽁치', rarity: 'common', basePrice: 35, minCm: 20, maxCm: 40, difficulty: 0.2, minRod: 1, behavior: 'dart', area: 'village' },
  { id: 'olive-flounder', name: '넙치', rarity: 'uncommon', basePrice: 140, minCm: 30, maxCm: 80, difficulty: 0.5, minRod: 1, behavior: 'sinker', area: 'village' },
  // 확장(2026-11-25): 마을 강. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'dace', name: '황어', rarity: 'common', basePrice: 30, minCm: 20, maxCm: 45, difficulty: 0.25, minRod: 1, behavior: 'dart', area: 'river' },
  { id: 'sand-gudgeon', name: '모래무지', rarity: 'common', basePrice: 35, minCm: 10, maxCm: 25, difficulty: 0.25, minRod: 1, behavior: 'sinker', area: 'river' },
  { id: 'korean-piscivorous-chub', name: '끄리', rarity: 'uncommon', basePrice: 110, minCm: 25, maxCm: 40, difficulty: 0.5, minRod: 1, behavior: 'dart', area: 'river' },
  // 확장(2026-11-25): 숲. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'medaka', name: '송사리', rarity: 'common', basePrice: 15, minCm: 2, maxCm: 4, difficulty: 0.15, minRod: 1, behavior: 'dart', area: 'forest', spots: ['pond'] },
  { id: 'frog', name: '개구리', rarity: 'common', basePrice: 20, minCm: 4, maxCm: 10, difficulty: 0.2, minRod: 1, behavior: 'floater', area: 'forest', spots: ['pond'] },
  { id: 'crawfish', name: '가재', rarity: 'uncommon', basePrice: 70, minCm: 8, maxCm: 15, difficulty: 0.4, minRod: 1, behavior: 'sinker', area: 'forest', spots: ['pond'] },
  { id: 'koi', name: '비단잉어', rarity: 'uncommon', basePrice: 150, minCm: 40, maxCm: 80, difficulty: 0.5, minRod: 1, behavior: 'smooth', area: 'forest', spots: ['pond'] },
  { id: 'snapping-turtle', name: '늑대거북', rarity: 'rare', basePrice: 360, minCm: 25, maxCm: 45, difficulty: 0.7, minRod: 2, behavior: 'sinker', area: 'forest', spots: ['pond'] },
  { id: 'korean-shiner', name: '쉬리', rarity: 'common', basePrice: 25, minCm: 8, maxCm: 14, difficulty: 0.25, minRod: 1, behavior: 'dart', area: 'forest', spots: ['waterfall'] },
  { id: 'spined-loach', name: '참종개', rarity: 'common', basePrice: 20, minCm: 6, maxCm: 12, difficulty: 0.25, minRod: 1, behavior: 'sinker', area: 'forest', spots: ['waterfall'] },
  { id: 'torrent-catfish', name: '퉁가리', rarity: 'common', basePrice: 25, minCm: 7, maxCm: 13, difficulty: 0.3, minRod: 1, behavior: 'sinker', area: 'forest', spots: ['waterfall'] },
  { id: 'slender-catfish', name: '미유기', rarity: 'uncommon', basePrice: 90, minCm: 15, maxCm: 30, difficulty: 0.45, minRod: 1, behavior: 'smooth', area: 'forest', spots: ['waterfall'] },
  { id: 'sculpin', name: '둑중개', rarity: 'uncommon', basePrice: 100, minCm: 8, maxCm: 15, difficulty: 0.5, minRod: 1, behavior: 'sinker', area: 'forest', spots: ['waterfall'] },
  { id: 'golden-trout', name: '금송어', rarity: 'rare', basePrice: 380, minCm: 25, maxCm: 50, difficulty: 0.72, minRod: 2, behavior: 'dart', area: 'forest', spots: ['waterfall'] },
  // 확장(2026-11-25): 산 호수. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'yellow-perch', name: '옐로우퍼치', rarity: 'common', basePrice: 55, minCm: 15, maxCm: 30, difficulty: 0.35, minRod: 1, behavior: 'mixed', area: 'lake' },
  { id: 'topmouth-gudgeon', name: '참붕어', rarity: 'common', basePrice: 40, minCm: 6, maxCm: 10, difficulty: 0.3, minRod: 1, behavior: 'dart', area: 'lake' },
  { id: 'pike', name: '강꼬치고기', rarity: 'uncommon', basePrice: 170, minCm: 40, maxCm: 100, difficulty: 0.6, minRod: 1, behavior: 'dart', area: 'lake' },
  { id: 'silver-carp', name: '백련어', rarity: 'uncommon', basePrice: 150, minCm: 50, maxCm: 100, difficulty: 0.55, minRod: 1, behavior: 'smooth', area: 'lake' },
  { id: 'gar', name: '가아', rarity: 'rare', basePrice: 650, minCm: 60, maxCm: 140, difficulty: 0.82, minRod: 2, behavior: 'smooth', area: 'lake' },
  // 확장(2026-11-25): 동굴. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'cave-shrimp', name: '동굴새우', rarity: 'common', basePrice: 70, minCm: 4, maxCm: 8, difficulty: 0.3, minRod: 1, behavior: 'dart', area: 'cave', spots: ['cave1', 'cave2', 'cave3'] },
  { id: 'stalactite-fish', name: '석순고기', rarity: 'common', basePrice: 80, minCm: 10, maxCm: 22, difficulty: 0.35, minRod: 1, behavior: 'sinker', area: 'cave', spots: ['cave1', 'cave2', 'cave3'] },
  { id: 'glowmoss-fish', name: '빛이끼고기', rarity: 'common', basePrice: 90, minCm: 6, maxCm: 14, difficulty: 0.4, minRod: 1, behavior: 'floater', area: 'cave', spots: ['cave2'] },
  { id: 'ember-goby', name: '숯망둑', rarity: 'common', basePrice: 140, minCm: 10, maxCm: 22, difficulty: 0.55, minRod: 1, behavior: 'mixed', area: 'cave', spots: ['cave3'] },
  { id: 'cave-lantern', name: '등불고기', rarity: 'uncommon', basePrice: 220, minCm: 15, maxCm: 35, difficulty: 0.6, minRod: 1, behavior: 'mixed', area: 'cave', spots: ['cave1', 'cave2', 'cave3'] },
  { id: 'olm', name: '동굴도롱뇽', rarity: 'uncommon', basePrice: 200, minCm: 20, maxCm: 30, difficulty: 0.55, minRod: 1, behavior: 'smooth', area: 'cave', spots: ['cave1'] },
  { id: 'lava-crab', name: '용암게', rarity: 'uncommon', basePrice: 300, minCm: 10, maxCm: 20, difficulty: 0.65, minRod: 1, behavior: 'sinker', area: 'cave', spots: ['cave3'] },
  { id: 'white-cave-eel', name: '흰동굴장어', rarity: 'rare', basePrice: 700, minCm: 50, maxCm: 100, difficulty: 0.82, minRod: 2, behavior: 'smooth', area: 'cave', spots: ['cave1'] },
  { id: 'amethyst-carp', name: '자수정잉어', rarity: 'rare', basePrice: 800, minCm: 30, maxCm: 60, difficulty: 0.85, minRod: 2, behavior: 'mixed', area: 'cave', spots: ['cave2'] },
  // 확장(2026-11-25): 갯벌. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'horseshoe-crab', name: '투구게', rarity: 'rare', basePrice: 1300, minCm: 30, maxCm: 60, difficulty: 0.82, minRod: 2, behavior: 'sinker', area: 'tideflat', seasons: ['autumn'], boost: 3 },
  { id: 'gizzard-shad', name: '전어', rarity: 'common', basePrice: 110, minCm: 15, maxCm: 30, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'tideflat', spots: ['estuary'] },
  { id: 'big-eyed-herring', name: '밴댕이', rarity: 'common', basePrice: 100, minCm: 10, maxCm: 18, difficulty: 0.3, minRod: 1, behavior: 'dart', area: 'tideflat', spots: ['estuary'] },
  { id: 'kuruma-prawn', name: '보리새우', rarity: 'common', basePrice: 120, minCm: 10, maxCm: 25, difficulty: 0.4, minRod: 1, behavior: 'dart', area: 'tideflat', spots: ['estuary'] },
  { id: 'chum-salmon', name: '연어', rarity: 'uncommon', basePrice: 290, minCm: 50, maxCm: 90, difficulty: 0.55, minRod: 1, behavior: 'smooth', area: 'tideflat', spots: ['estuary'] },
  { id: 'mantis-shrimp', name: '갯가재', rarity: 'uncommon', basePrice: 270, minCm: 10, maxCm: 20, difficulty: 0.5, minRod: 1, behavior: 'sinker', area: 'tideflat' },
  { id: 'razor-clam', name: '맛조개', rarity: 'uncommon', basePrice: 250, minCm: 8, maxCm: 15, difficulty: 0.45, minRod: 1, behavior: 'sinker', area: 'tideflat', spots: ['creek'] },
  { id: 'ghost-crab', name: '칠게', rarity: 'common', basePrice: 110, minCm: 3, maxCm: 6, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'tideflat', spots: ['creek'] },
  { id: 'surf-clam', name: '동죽', rarity: 'common', basePrice: 100, minCm: 3, maxCm: 6, difficulty: 0.3, minRod: 1, behavior: 'sinker', area: 'tideflat', spots: ['creek'] },
  // 확장(2026-11-25): 섬. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'blue-tang', name: '블루탱', rarity: 'common', basePrice: 120, minCm: 15, maxCm: 30, difficulty: 0.35, minRod: 1, behavior: 'mixed', area: 'island', spots: ['lagoon'] },
  { id: 'seahorse', name: '해마', rarity: 'common', basePrice: 110, minCm: 5, maxCm: 12, difficulty: 0.35, minRod: 1, behavior: 'floater', area: 'island', spots: ['lagoon'] },
  { id: 'ribbon-eel', name: '리본장어', rarity: 'uncommon', basePrice: 330, minCm: 50, maxCm: 100, difficulty: 0.6, minRod: 1, behavior: 'smooth', area: 'island', spots: ['lagoon'] },
  { id: 'porcupinefish', name: '가시복', rarity: 'uncommon', basePrice: 310, minCm: 20, maxCm: 40, difficulty: 0.6, minRod: 1, behavior: 'floater', area: 'island', spots: ['lagoon'] },
  { id: 'parrotfish', name: '파랑비늘돔', rarity: 'common', basePrice: 120, minCm: 25, maxCm: 50, difficulty: 0.35, minRod: 1, behavior: 'mixed', area: 'island', spots: ['sea'] },
  { id: 'needlefish', name: '동갈치', rarity: 'common', basePrice: 100, minCm: 40, maxCm: 90, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'island', spots: ['sea'] },
  { id: 'remora', name: '빨판상어', rarity: 'common', basePrice: 120, minCm: 30, maxCm: 70, difficulty: 0.4, minRod: 1, behavior: 'smooth', area: 'island', spots: ['sea'] },
  { id: 'napoleonfish', name: '나폴레옹피시', rarity: 'uncommon', basePrice: 390, minCm: 60, maxCm: 150, difficulty: 0.65, minRod: 1, behavior: 'smooth', area: 'island', spots: ['sea'] },
  { id: 'giant-trevally', name: '무명갈전갱이', rarity: 'uncommon', basePrice: 360, minCm: 50, maxCm: 120, difficulty: 0.65, minRod: 1, behavior: 'dart', area: 'island', spots: ['sea'] },
  { id: 'hammerhead', name: '귀상어', rarity: 'rare', basePrice: 1400, minCm: 150, maxCm: 300, difficulty: 0.85, minRod: 2, behavior: 'smooth', area: 'island', spots: ['sea'], seasons: ['summer'], boost: 3 },
  // 확장(2026-11-25): 늪지. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'tadpole', name: '올챙이', rarity: 'common', basePrice: 120, minCm: 2, maxCm: 6, difficulty: 0.3, minRod: 1, behavior: 'dart', area: 'swamp' },
  { id: 'chinese-minnow', name: '왜몰개', rarity: 'common', basePrice: 130, minCm: 4, maxCm: 8, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'swamp' },
  { id: 'marsh-shrimp', name: '늪새우', rarity: 'common', basePrice: 140, minCm: 3, maxCm: 6, difficulty: 0.4, minRod: 1, behavior: 'dart', area: 'swamp', spots: ['bog'] },
  { id: 'bichir', name: '엔드리케리', rarity: 'uncommon', basePrice: 360, minCm: 30, maxCm: 60, difficulty: 0.6, minRod: 1, behavior: 'smooth', area: 'swamp' },
  { id: 'stickleback', name: '가시고기', rarity: 'uncommon', basePrice: 320, minCm: 5, maxCm: 9, difficulty: 0.6, minRod: 1, behavior: 'dart', area: 'swamp' },
  { id: 'arapaima', name: '피라루쿠', rarity: 'rare', basePrice: 1450, minCm: 150, maxCm: 300, difficulty: 0.85, minRod: 3, behavior: 'smooth', area: 'swamp', seasons: ['summer'], boost: 3 },
  // 확장(2026-11-25): 산정 호수. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'frost-minnow', name: '서리모치', rarity: 'common', basePrice: 130, minCm: 6, maxCm: 12, difficulty: 0.4, minRod: 1, behavior: 'dart', area: 'summit', spots: ['ice'] },
  { id: 'ice-krill', name: '얼음새우', rarity: 'common', basePrice: 130, minCm: 2, maxCm: 5, difficulty: 0.4, minRod: 1, behavior: 'floater', area: 'summit', spots: ['ice'] },
  { id: 'glacier-trout', name: '빙하송어', rarity: 'uncommon', basePrice: 420, minCm: 30, maxCm: 60, difficulty: 0.62, minRod: 1, behavior: 'dart', area: 'summit', spots: ['ice'] },
  { id: 'ice-catfish', name: '얼음메기', rarity: 'uncommon', basePrice: 390, minCm: 30, maxCm: 70, difficulty: 0.6, minRod: 1, behavior: 'sinker', area: 'summit', spots: ['ice'] },
  { id: 'guppy', name: '구피', rarity: 'common', basePrice: 150, minCm: 3, maxCm: 6, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'summit', spots: ['hotspring'] },
  { id: 'neon-tetra', name: '네온테트라', rarity: 'common', basePrice: 150, minCm: 2, maxCm: 4, difficulty: 0.35, minRod: 1, behavior: 'dart', area: 'summit', spots: ['hotspring'] },
  { id: 'rainbowfish', name: '레인보우피시', rarity: 'common', basePrice: 160, minCm: 6, maxCm: 12, difficulty: 0.4, minRod: 1, behavior: 'mixed', area: 'summit', spots: ['hotspring'] },
  { id: 'doctor-fish', name: '닥터피시', rarity: 'uncommon', basePrice: 360, minCm: 6, maxCm: 12, difficulty: 0.55, minRod: 1, behavior: 'mixed', area: 'summit', spots: ['hotspring'] },
  { id: 'arowana', name: '아로와나', rarity: 'rare', basePrice: 1500, minCm: 60, maxCm: 100, difficulty: 0.85, minRod: 3, behavior: 'mixed', area: 'summit', spots: ['hotspring'], seasons: ['winter'], boost: 3 },
  // 확장(2026-11-25): 난파선 앞바다. 조건 없는 상시 어종(자리마다 흔함4·드묾2·희귀1)
  { id: 'scorpionfish', name: '쏨뱅이', rarity: 'common', basePrice: 190, minCm: 15, maxCm: 30, difficulty: 0.45, minRod: 5, behavior: 'sinker', area: 'wreck', spots: ['wreck'] },
  { id: 'black-porgy', name: '감성돔', rarity: 'common', basePrice: 220, minCm: 25, maxCm: 50, difficulty: 0.5, minRod: 5, behavior: 'mixed', area: 'wreck', spots: ['wreck'] },
  { id: 'rock-bream', name: '돌돔', rarity: 'uncommon', basePrice: 520, minCm: 30, maxCm: 60, difficulty: 0.65, minRod: 5, behavior: 'mixed', area: 'wreck', spots: ['wreck'] },
  { id: 'spider-crab', name: '키다리게', rarity: 'uncommon', basePrice: 540, minCm: 40, maxCm: 120, difficulty: 0.7, minRod: 5, behavior: 'sinker', area: 'wreck', spots: ['wreck'] },
  { id: 'sawshark', name: '톱상어', rarity: 'rare', basePrice: 1500, minCm: 100, maxCm: 150, difficulty: 0.88, minRod: 5, behavior: 'smooth', area: 'wreck', spots: ['wreck'], weather: 'wet', boost: 2 },
  { id: 'firefly-squid', name: '반딧불오징어', rarity: 'common', basePrice: 190, minCm: 5, maxCm: 8, difficulty: 0.45, minRod: 5, behavior: 'floater', area: 'wreck', spots: ['abyss'] },
  { id: 'vampire-squid', name: '흡혈오징어', rarity: 'common', basePrice: 210, minCm: 10, maxCm: 25, difficulty: 0.5, minRod: 5, behavior: 'floater', area: 'wreck', spots: ['abyss'] },
  { id: 'lanternfish', name: '샛비늘치', rarity: 'common', basePrice: 180, minCm: 5, maxCm: 12, difficulty: 0.45, minRod: 5, behavior: 'dart', area: 'wreck', spots: ['abyss'] },
  { id: 'footballfish', name: '초롱아귀', rarity: 'uncommon', basePrice: 560, minCm: 20, maxCm: 60, difficulty: 0.7, minRod: 5, behavior: 'sinker', area: 'wreck', spots: ['abyss'] },
  { id: 'giant-isopod', name: '자이언트이소포드', rarity: 'uncommon', basePrice: 540, minCm: 20, maxCm: 40, difficulty: 0.68, minRod: 5, behavior: 'sinker', area: 'wreck', spots: ['abyss'] },
  // 제철 개편(2026-12-19, logic v53): 제철로 묶은 희귀가 빠지는 때에도 희귀 칸이 비지 않게 고급 자리마다 늘 나오는 희귀 하나
  { id: 'discus', name: '디스커스', rarity: 'rare', basePrice: 900, minCm: 12, maxCm: 20, difficulty: 0.8, minRod: 3, behavior: 'mixed', area: 'summit', spots: ['hotspring'] },
  { id: 'coho', name: '은연어', rarity: 'rare', basePrice: 1000, minCm: 40, maxCm: 70, difficulty: 0.82, minRod: 3, behavior: 'dart', area: 'summit', spots: ['ice'] },
  { id: 'bowfin', name: '보우핀', rarity: 'rare', basePrice: 1000, minCm: 40, maxCm: 90, difficulty: 0.8, minRod: 3, behavior: 'smooth', area: 'swamp', spots: ['marsh'] },
  { id: 'croaker', name: '민어', rarity: 'rare', basePrice: 900, minCm: 50, maxCm: 90, difficulty: 0.8, minRod: 2, behavior: 'sinker', area: 'tideflat' },
  { id: 'sailfish', name: '돛새치', rarity: 'rare', basePrice: 850, minCm: 120, maxCm: 250, difficulty: 0.8, minRod: 2, behavior: 'mixed', area: 'island', spots: ['sea'] },
  { id: 'striped-flounder', name: '줄가자미', rarity: 'rare', basePrice: 1000, minCm: 30, maxCm: 60, difficulty: 0.84, minRod: 5, behavior: 'sinker', area: 'wreck', spots: ['wreck'] },
  // 안개 계곡(기능 플래그 REGION_FLAGS.gorge). 꺼져 있으면 없다
  ...(regionOn('gorge') ? GORGE_SPECIES : []),
  // 등대 갯바위(기능 플래그 REGION_FLAGS.cape)
  ...(regionOn('cape') ? CAPE_SPECIES : []),
  // 유빙 바다(기능 플래그 REGION_FLAGS.floe)
  ...(regionOn('floe') ? FLOE_SPECIES : []),
]

export const RODS: Rod[] = [
  { tier: 1, name: '대나무 낚싯대', price: 0, barBonus: 0, biteScale: 1, weights: { common: 70, uncommon: 30, rare: 0 } },
  { tier: 2, name: '유리섬유 낚싯대', price: 1500, barBonus: 0.15, biteScale: 1, weights: { common: 55, uncommon: 33, rare: 12 } },
  { tier: 3, name: '카본 낚싯대', price: 8000, barBonus: 0.3, biteScale: 1, weights: { common: 50, uncommon: 34, rare: 16 } },
  { tier: 4, name: '명장의 낚싯대', price: 40000, barBonus: 0.45, biteScale: 0.8, weights: { common: 46, uncommon: 34, rare: 20 } },
  // 고급 장비(6단계 마무리): 버는 속도를 조금씩 올린다(효과는 갈수록 작게). 낚시 5부: 백골은 난파선 앞바다(어종 모두 5)를 열고, 용왕의 낚싯대는 신화 용왕을 낚는다
  { tier: 5, name: '백골 낚싯대', price: 448000, barBonus: 0.48, biteScale: 0.72, weights: { common: 44, uncommon: 34, rare: 22 } },
  { tier: 6, name: '용왕의 낚싯대', price: 992000, barBonus: 0.5, biteScale: 0.66, weights: { common: 42, uncommon: 34, rare: 24 } },
]

/** 낚싯대 요구 문구 머리("백골 낚싯대 이상"). 해금 창·지도·오류 문구가 함께 쓴다. 모르는 단계는 "n단계 낚싯대 이상" */
export function rodAtLeast(tier: number): string {
  return `${RODS.find((r) => r.tier === tier)?.name ?? `${tier}단계 낚싯대`} 이상`
}

/** 지역·자리·계절·시간·날씨·낚싯대 조건을 모두 만족하는가. legend.power는 보지 않는다. */
export function speciesAvailable(s: Species, area: AreaId, spot: string, cond: Conditions, rodTier: number): boolean {
  if (s.area !== area) return false
  if (s.spots && !s.spots.includes(spot)) return false
  if (s.seasons && !s.seasons.includes(cond.season)) return false
  if (s.hours && !inHours(cond.gameMinute, s.hours)) return false
  if (s.weather && !weatherIs(cond.weather, s.weather)) return false
  return s.minRod <= rodTier
}

export function areaHasSpecies(area: AreaId): boolean {
  return SPECIES.some((s) => s.area === area)
}

export type BagTier = 1 | 2 | 3 | 4 | 5
export const BAGS: readonly { tier: BagTier; size: number; price: number }[] = [
  { tier: 1, size: 20, price: 0 },
  { tier: 2, size: 30, price: 800 },
  { tier: 3, size: 40, price: 5000 },
  // 고급 가방(6단계 마무리)
  { tier: 4, size: 50, price: 80000 },
  { tier: 5, size: 60, price: 160000 },
]
// ---------------------------------------------------------------- 신발(2026-11-26): 걷기 속도 배율. 위치는 서버가 판정하지 않아 화면이 곱한다
export type ShoeTier = 1 | 2 | 3 | 4
export const SHOES: readonly { tier: ShoeTier; name: string; price: number; speed: number }[] = [
  { tier: 1, name: '기본 장화', price: 0, speed: 1 },
  { tier: 2, name: '운동화', price: 1000, speed: 1.25 },
  { tier: 3, name: '러닝화', price: 6000, speed: 1.5 },
  { tier: 4, name: '재원이의 군화', price: 30000, speed: 1.75 },
]
/** 걷기 속도 배율. 모르는 단계(옛 서버 응답 등)는 1 */
export function shoeSpeed(tier: number): number {
  return SHOES.find((s) => s.tier === tier)?.speed ?? 1
}

/** 모르는 tier는 기본 가방(20칸) */
export function bagSize(tier: number): number {
  return BAGS.find((b) => b.tier === tier)?.size ?? BAGS[0].size
}
/** 부두에서 던지면 크기 추첨 힘에 더해지는 값 */
export const PIER_POWER_BONUS = 0.25
export const MIN_FIGHT_MS = 2000
/**
 * 서버 싸움 시간 검사(경제 설계 §6.1, v27). 성공 진행도는 0.3에서 초당 0.35씩 올라 어떤 성공이든 2.0초 이상 걸리고(MIN_FIGHT_MS),
 * 퍼펙트(끝까지 바 안)는 정확히 2.0초에 끝난다. 사람 비슷한 봇 2종 × 전 어종·낚싯대·찌 16,260판(2026-11-28): 성공 중앙값 4.9초,
 * 99.9% 57초, 최대 85초, 퍼펙트는 모두 2,000ms.
 * - MAX_FIGHT_MS: 챈 뒤 이보다 늦게 온 성공은 놓친 것으로 본다(정상 최대의 2배 이상)
 * - PERFECT_MAX_MS: 챈 뒤 이보다 늦게 온 퍼펙트는 일반 포획으로 낮춘다(2초 + 응답 왕복·재시도 여유 10초)
 * 이 창 안에서 보낸 거짓 성공·퍼펙트는 막지 못한다(입력 재생 검증은 하지 않는다).
 */
export const MAX_FIGHT_MS = 180_000
export const PERFECT_MAX_MS = 12_000
export const HOOK_WINDOW_MS = 800
/** 챔 창이 끝난 뒤 서버가 더 받아 주는 네트워크 지연 여유 */
export const HOOK_GRACE_MS = 1500

// ---------------------------------------------------------------- 찌
export type TackleId = 'cork' | 'trap' | 'barbed' | 'spinner' | 'curious'
export type Tackle = { id: TackleId; name: string; price: number; desc: string }
export const TACKLES: readonly Tackle[] = [
  { id: 'cork', name: '코르크 찌', price: 1000, desc: '낚시 바가 20% 길어집니다' },
  { id: 'trap', name: '함정 찌', price: 1500, desc: '물고기가 바 밖일 때 진행도가 25% 덜 줄어듭니다' },
  { id: 'barbed', name: '가시 바늘', price: 2000, desc: '물고기가 바 안에 있으면 바가 물고기 쪽으로 끌립니다' },
  { id: 'spinner', name: '회전 찌', price: 1500, desc: '입질이 30% 빨리 옵니다' },
  { id: 'curious', name: '호기심 찌', price: 5000, desc: '희귀·전설·신화 물고기가 더 잘 나옵니다' },
]
/** 낚싯대 단계별 찌 칸 수. 1·2단계 0칸, 카본 1칸, 명장·백골 2칸, 용왕 3칸 */
export function tackleSlots(rodTier: number): number {
  return rodTier === 3 ? 1 : rodTier === 4 || rodTier === 5 ? 2 : rodTier === 6 ? 3 : 0
}
export const TACKLE_FX = { corkBar: 1.2, trapDrain: 0.75, spinnerBite: 0.7, curiousRare: 1.5, curiousLegend: 1.5, curiousMythic: 1.5 } as const

/**
 * 판매 마릿수 감쇠(설계 2026-11-25-fishing-sell-decay-design.md): KST 하루에 판 n번째 물고기의 판매가 배율(%).
 * [이 마릿수까지, 배율] 차례. 후반 가격(장비 ×1.6, 지역 ×2.2, 갯벌 제외)과 함께 하루 1시간 약 30일에 맞췄다(econSim). 어종 확장(v19)으로 약 25일이 됐고 그대로 받아들였다(2026-11-25-fishing-species-expansion-design.md)
 * 2026-12-08(logic v43): 첫 구간 150 → 200마리(구간 폭 150은 그대로). 낚시는 시간당 약 175~205마리라 150이면 하루 1시간 하는 사람도
 * 끝 15분이 깎였다. 활동 한도 기준 하루 1시간 37.6 → 33.6일, 10시간 25.0 → 22.7일(pace.gate.test.ts). 감쇠를 아예 없애면 10시간 6일이라 남겼다
 */
export const SELL_DECAY: readonly (readonly [upTo: number, pct: number])[] = [
  [200, 100],
  [350, 50],
  [500, 20],
  [Infinity, 5],
]

/** 희귀도 이름(지도 물고기 목록·자랑 카드) */
export const RARITY_NAMES: Record<Rarity, string> = { common: '흔함', uncommon: '드묾', rare: '희귀', legend: '전설', mythic: '신화' }
