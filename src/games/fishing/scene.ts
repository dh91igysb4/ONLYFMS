// 낚시 마을 장면 그리기(설계 §4.5, §6.1). 타일맵을 카메라로 잘라 그리고, 그 위에 찌·캐릭터·나무 윗부분·HUD를 얹는다.
// 좌표: 월드 픽셀(맵 왼쪽 위 = 0,0), 화면 = 월드 - camera. 캐릭터 pos는 발 중앙.
// 캔버스는 CSS로 정수 배 확대하고 image-rendering: pixelated, ctx.imageSmoothingEnabled = false.
// 그리기는 fillRect만 쓴다(정적 레이어 캐시를 화면에 옮길 때와 돌려 보는 맵의 8방향 그림 묶음(rotArt.ts)만 drawImage). HUD 시계 글자도 픽셀 숫자 스프라이트다.
// 마을 후원자 동상 명판의 이름은 캔버스에 쓰지 않고 친구 이름표처럼 HTML 글자로 띄운다(Game.tsx, statuePlateAt).
// 캔버스 내부 색은 theme 토큰 규칙의 승인된 예외(설계 §5)다.
import { STATUE_TILE, VAULT_TILES } from './maps/village.ts'
import { WRECK_HULL } from './maps/wreck.ts'
import { neighboursOf, viewBounds, type Neighbour } from './neighbours.ts'
import { LIGHTHOUSE_STAGES, PLINTH_TOP } from './lighthouseArt.ts'
import { HALL2_GALLERY_RIGHT, HALL2_PEDESTALS, HALL2_THEME_FLOOR, HALL2_WINGS } from './maps/hall2.ts'
import type { FacilityId } from './facility.ts'
import { OBJ_HP, type ObjKind } from './mine/data.ts'
import { animalPos, animalSprite, cropSprite, facilitySprite, soilSprite, type FarmMachine, type FarmScene } from './farmArt.ts'
import { THEME_LOOK, themeLook, type Gallery, type ThemeId } from './gallery.ts'
import { effectiveBarSize, surgePhase, type Bar, type BarParams } from './minigame.ts'
import { ALL_AREAS_OPEN, STATIC_DYNAMIC, TILE, defineMap, isWalkable, propAt, tileAt, type Dock, type Facing, type MapDef, type MapDynamic, type MapProp, type NodeKind, type Opened, type Rect, type TileKind, type Vec } from './map.ts'
import type { Player } from './walk.ts'
import { SPRITES, drawSprite, drawSpriteData, type Sprite } from './sprites.ts'
import { homeTileLayers } from './homeTiles.ts'
import { ROCK_EDGE, type RockTheme } from './rockArt.ts'
import { composePose, decodeOutfit, playerSprites } from './outfit.ts'
import { swingPhase, type HeldTool } from './tools.ts'
import { FAME_ROW, type FameFrame } from './fame.ts'
import type { Outfit } from './wardrobe.ts'
import { computeGround, ON_NEIGHBOUR_GROUND, WATER_GROUND, type Ground } from './ground.ts'
import { FOAM_BAND, SAND_BAND, SHORE_LINE, WET_BAND, shoreBands, shoreClassAt, shoreField, type ShoreField } from './shore.ts'
import { footprintAlpha, NO_FOOTPRINTS, stepFootprints, type Footprints } from './footprints.ts'
import { drillStage } from './iceDrill.ts'
import { fogDensity, formatClock, isSnow, type Weather, nightLevel, type Conditions, type Tide } from './clock.ts'
import { FACILITY_SIZE } from './facility.ts'
import { forestShown, treeSpots } from './forestGaps.ts'
import { ROT_FOOT_MAPS, ROT_K, groundMatrix, headingView, inFront, project, rotFootRect, rotProj, screenDir8, turned, viewOf, type GroundRect, type Proj } from './rotView.ts'
import { HALL_PLACE, ROT_ART, ROT_SHEETS, type RotSheet } from './rotArt.ts'
import { PEN_YARD } from './farmBuildings.ts'

export type Phase = 'idle' | 'charging' | 'waiting' | 'bite' | 'fighting' | 'caught' | 'lost'
/** tMs: 애니메이션 시계(ms). 계속 늘어나기만 하면 된다. gauge는 0~1. camera는 화면 왼쪽 위의 월드 좌표. */
export type WorldScene = {
  map: MapDef
  phase: Phase
  tMs: number
  gauge: number
  player: Player
  camera: Vec
  /** 찌가 떨어진 월드 위치. waiting·bite·fighting(·lost의 물결)에서 그린다 */
  bobber: Vec | null
  bar: Bar | null
  barParams: BarParams | null
  caughtSpecies: string | null
  caughtShiny?: boolean
  /** 게임 시계·날씨(HUD 시계, 밤 색조, 비·눈) */
  cond: Conditions
  /** HUD 시계를 이 y(논리 px) 아래에 둔다. 터치에서 캔버스 위에 겹치는 안내 줄을 피한다. 데스크톱은 0 */
  hudTop: number
  /** The live game draws its own display at device resolution. */
  externalHud?: boolean
  /** 지역 전환 페이드: 화면 전체 검정 채우기 알파(0~1). 0이면 그리지 않는다 */
  fade: number
  /** 열린 지역. 여기 없는 지역의 문은 잠긴 그림(look)으로 덮는다 */
  opened: Opened
  /** 이 맵의 순간이동기가 켜져 있는가(등롱 불빛) */
  teleporterOn: boolean
  /** 입은 옷. 없으면 원래 그림. 옷차림마다 15장을 한 번만 합성해 캐시한다(outfit.ts) */
  outfit?: Outfit
  faceCode?: string
  /** 맵의 움직이는 상태(물때·얼음 구멍). 없으면 STATIC_DYNAMIC */
  dyn?: MapDynamic
  /** 얼음 구멍을 뚫는 중: 칸과 지난 시간(ms). 없으면 null */
  drill?: { tx: number; ty: number; ms: number } | null
  /** 신화를 잡은 뒤 지난 시간(ms). MYTHIC_FLASH_MS 동안 캐릭터 둘레에 빛고리. 없으면 null */
  mythicFlashMs?: number | null
  /** 자랑: 내 캐릭터가 머리 위로 든 어종 id. 없으면 null·생략 */
  holding?: string | null
  holdingShiny?: boolean
  /** 들고 있는 도구. 없으면 낚싯대 */
  held?: HeldTool
  /** 휘두르기를 시작한 뒤 지난 ms(도끼·곡괭이로 캘 때). 없으면 null */
  swingMs?: number | null
  /** 같은 지역의 다른 사람(온라인 설계 §4.3). 그리기만 하고 판정에는 쓰지 않는다 */
  others?: ScenePeer[]
  /** 마을회관 명예의 전당 액자(fame.ts). backdrop 맵에서만 그린다 */
  fame?: readonly FameFrame[]
  /** 마을회관 2층 전시관(hall2): 전시한 물고기 받침대와 확장 안 한 구역(공사 테이프) */
  gallery?: GalleryScene
  /** 내 섬(또는 구경하는 섬)의 시설 외형(facility.ts). 바다 칸 위에 그린다 */
  facilities?: readonly { id: FacilityId; tx: number; ty: number }[]
  /** 오늘 아직 안 캔 자원 칸(폐광 바위·숲 벌목 나무). 위에 반짝이를 띄운다 */
  readyNodes?: readonly { tx: number; ty: number; kind: NodeKind }[]
  /** 내 농장: 갈린 이랑·작물 단계·공사 예정지 테두리·표지판·건물·창고·가축(farmArt.ts farmScene) */
  farm?: FarmScene
  island?: {
    cleared: number
    deco: readonly import('./deco.ts').DecoPlaced[]
    opening?: ReturnType<typeof import('./isleArt.ts').clearanceFrame>
  }
  gathering?: import('./gatherMotion.ts').GatherFrame
  farmAction?: import('./farmMotion.ts').FarmActionFrame
  /** 동굴(cave) 맵의 갱도 입구 상태: true면 보수해 열린 입구, 아니면 무너진 입구 */
  mineOpen?: boolean
  /** 폐광: 놓은 폭탄 칸(심지가 타는 중). 없으면 null·생략 */
  bombAt?: { tx: number; ty: number } | null
  /** 폐광: 터지는 연출. 가운데 칸과 진행(t 0..1). 없으면 null·생략 */
  blast?: { tx: number; ty: number; t: number } | null
  /** 꾸미기 도면 편집(placing.ts): 칸 격자를 깔고 미리보기(놓일 칸 테두리와 반투명 그림)를 그린다. 없으면 생략 */
  edit?: { ghosts: readonly SceneGhost[] }
  /** 돌려 보는 시점(rotView.ts, 섬·농장): 카메라 각도(도). 있으면 camera 대신 캐릭터를 화면 가운데에 두고 땅을 돌려 그린다 */
  rot?: { deg: number }
  /** 마을 금고(마을 맵에서만 그린다): 등대 단계(0~5)와 동상에 세울 기여 1위(이름·프로필 캐릭터 값). 없으면 0단계·빈 받침대 */
  vault?: SceneVault
}

/** 도면 편집 미리보기: 왼쪽 위 칸·칸 수·색조(ok 초록, bad 빨강, aim 흰 테두리만, sel 고른 물건의 지금 자리 금빛)·덧그릴 그림 */
export type SceneGhost = { at: { tx: number; ty: number }; span: readonly [number, number]; tone: 'ok' | 'bad' | 'aim' | 'sel'; sprite: string | null; model?: string }

const GHOST_TONE = {
  ok: ['rgba(120, 230, 120, 0.36)', '#8af08a'],
  bad: ['rgba(240, 90, 80, 0.30)', '#ff7a6e'],
  aim: ['rgba(255, 255, 255, 0.12)', '#ffffffcc'],
  sel: ['rgba(255, 210, 90, 0.30)', '#ffd75a'],
} as const

/** 도면 편집 격자: 보이는 칸 경계에 옅은 선 */
function drawGrid(ctx: CanvasRenderingContext2D, cam: { x: number; y: number }, w: number, h: number, mapW: number, mapH: number): void {
  ctx.save()
  try {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'
    const x0 = Math.max(0, Math.floor(cam.x / TILE))
    const x1 = Math.min(mapW, Math.ceil((cam.x + w) / TILE))
    const y0 = Math.max(0, Math.floor(cam.y / TILE))
    const y1 = Math.min(mapH, Math.ceil((cam.y + h) / TILE))
    for (let tx = x0; tx <= x1; tx++) ctx.fillRect(tx * TILE, y0 * TILE, 1, (y1 - y0) * TILE)
    for (let ty = y0; ty <= y1; ty++) ctx.fillRect(x0 * TILE, ty * TILE, (x1 - x0) * TILE, 1)
  } finally {
    ctx.restore()
  }
}

/** 놓기 미리보기(월드 좌표, 캐릭터·물건 위): 칸 채우기와 1px 테두리, 그림은 반투명으로 놓일 자리(칸 아래 끝·가로 가운데)에 */
function drawGhost(ctx: CanvasRenderingContext2D, g: SceneGhost, tMs: number): void {
  const [w, h] = g.span
  const x = g.at.tx * TILE
  const y = g.at.ty * TILE
  const [fill, line] = GHOST_TONE[g.tone]
  const sp = g.sprite ? SPRITES[g.sprite] : undefined
  ctx.save()
  try {
    if (sp && (g.tone === 'ok' || g.tone === 'bad')) {
      ctx.globalAlpha = 0.55
      drawSprite(ctx, g.sprite!, x + Math.floor((w * TILE - sp.w) / 2), y + h * TILE - sp.h, 1)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w * TILE, h * TILE)
    // 테두리는 천천히 깜빡여 바닥과 구분한다
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(tMs / 180)
    ctx.strokeStyle = line
    ctx.lineWidth = 1
    ctx.strokeRect(x + 0.5, y + 0.5, w * TILE - 1, h * TILE - 1)
  } finally {
    ctx.restore()
  }
}

/** 장면에 넘기는 금고 값(플랫폼 VaultView에서 단계와 1위의 이름·캐릭터만) */
export type SceneVault = { stage: number; top: { handle: string; avatar: string | null } | null }

/** 등대 단계 그림 이름. 0~5 밖은 가까운 단계, 소수는 버림, 숫자가 아니면 0단계 */
export function LIGHTHOUSE_SPRITE(stage: number): string {
  const s = Number.isFinite(stage) ? Math.min(LIGHTHOUSE_STAGES - 1, Math.max(0, Math.floor(stage))) : 0
  return `lighthouse-${s}`
}

/** 바위 칸 종류별 그림(폐광 물체 전부) */
export const ROCK_SPRITE: Readonly<Record<ObjKind, string>> = { rock: 'node-stone', hard: 'node-hard', iron: 'node-iron', crystal: 'node-crystal', goldOre: 'node-gold', gem: 'node-gem', weed: 'node-weed' }

/** 폭탄 터지는 연출 그림 이름: t(0..1) 진행에 따라 3프레임 */
export function blastSprite(t: number): string {
  const f = Math.min(2, Math.max(0, Math.floor((Number.isFinite(t) ? t : 0) * 3)))
  return `bomb-blast-${f}`
}

const FIXTURE_STEP: Readonly<Record<Facing, { dx: number; dy: number }>> = { up: { dx: 0, dy: -1 }, down: { dx: 0, dy: 1 }, left: { dx: -1, dy: 0 }, right: { dx: 1, dy: 0 } }

/** 광산 사다리·엘리베이터와 동굴 갱도 입구: 고정물 앞 칸이 바라보는 못 걷는 칸(입구는 2×2, 앞 칸 위로 두 줄)에 덧그린다 */
function drawMineFixtures(ctx: CanvasRenderingContext2D, s: WorldScene): void {
  for (const f of s.map.fixtures) {
    const k = f.act.kind
    if (k !== 'ladder' && k !== 'mineLift' && k !== 'mineDoor') continue
    // 내려가는 사다리·구멍은 고정물이 아니라 맵의 출구 칸(mineExit)에 한 번만 그린다
    if (f.act.kind === 'ladder' && f.act.dir === 'down') continue
    const { tx, ty, facing } = f.front
    if (k === 'mineDoor') {
      drawSprite(ctx, s.mineOpen ? 'mine-door-open' : 'mine-door-broken', tx * TILE, (ty - 2) * TILE, 1)
      continue
    }
    const { dx, dy } = FIXTURE_STEP[facing]
    const name = k === 'mineLift' ? 'mine-lift' : f.act.kind === 'ladder' && f.act.dir === 'up' ? 'mine-ladder-up' : 'mine-ladder-down'
    drawSprite(ctx, name, (tx + dx) * TILE, (ty + dy) * TILE, 1)
  }
  const e = s.map.mineExit
  if (e) drawSprite(ctx, e.hole ? 'mine-hole' : 'mine-ladder-down', e.tx * TILE, e.ty * TILE, 1)
}

/** 놓인 폭탄과 터지는 연출(폐광 위, 캐릭터 아래) */
function drawBombs(ctx: CanvasRenderingContext2D, s: WorldScene): void {
  if (s.bombAt) drawSprite(ctx, 'bomb', s.bombAt.tx * TILE, s.bombAt.ty * TILE, 1)
  if (s.blast) {
    const half = (5 * TILE) / 2
    drawSprite(ctx, blastSprite(s.blast.t), (s.blast.tx + 0.5) * TILE - half, (s.blast.ty + 0.5) * TILE - half, 1)
  }
}

/** 폐광 층에서 내려가는 사다리·구멍 고정물이 바라보는 칸인가(나온 출구 칸) */
function isMineExitTile(map: MapDef, tx: number, ty: number): boolean {
  return map.mineExit?.tx === tx && map.mineExit.ty === ty
}

/** 같은 지역 친구 한 명. pos는 발 중앙(월드 픽셀) */
/** holding: 자랑으로 머리 위에 든 어종 id(설계 2026-11-25-fishing-brag-discard). 없으면 null·생략 */
export type ScenePeer = { id?: string; heading?: number; cast?: import('./peerArt.ts').PeerCast; bobber?: Vec; pos: Vec; facing: Facing; moving: boolean; walkMs: number; act: 'walk' | 'fish'; outfit: Outfit; faceCode?: string; holding?: string | null; holdingShiny?: boolean; held?: HeldTool; swingMs?: number | null }

/** 화면 좌표 사각형 */
export type Box = { x: number; y: number; w: number; h: number }

/** 가장 작은 화면(논리 크기). 화면 쪽 fitScene이 이보다 작게 만들지 않는다. */
export const SCENE_W = 160
export const SCENE_H = 240
export type SceneSize = { w: number; h: number }

const WATER_FRAME_MS = 500
const WALK_FRAME_MS = 200
/** 나무·야자수 밑동(줄기 아래 끝)의 칸 안 y. 캐릭터 발이 이보다 위면 윗부분이 캐릭터를 가린다. */
const TREE_BASE = 10
/** 16×32 스프라이트로 윗칸까지 솟는 타일: 아래 16px는 정적 레이어, 위 16px는 캐릭터와 발 y 순으로 */
const TALL_SPRITE_BASE: Readonly<Partial<Record<TileKind, string>>> = { tree: 'tile-tree', palm: 'tile-palm', reed: 'tile-reed', deadtree: 'tile-deadtree', snowpine: 'tile-snowpine', mast: 'tile-mast' }
/** 눈 덮인 맵에서는 갈대를 마른 겨울 갈대로 */
const TALL_SPRITE_SNOW: Readonly<Partial<Record<TileKind, string>>> = { ...TALL_SPRITE_BASE, reed: 'tile-reed-snow' }
const tallOf = (map: MapDef): Readonly<Partial<Record<TileKind, string>>> => (map.snowy ? TALL_SPRITE_SNOW : TALL_SPRITE_BASE)
const TALL_SPRITE = TALL_SPRITE_BASE

// 스프라이트 크기
const PLAYER_W = 16
const PLAYER_H = 24

// 자세별 낚싯대 끝(스프라이트 안 좌표, 오른쪽을 볼 때). 왼쪽은 x를 거울로 뒤집는다.
export const ROD_TIP: Readonly<Record<string, [number, number]>> = {
  'player-idle-down': [15, 5], // 서기: 손에 쥔 짧은 대(toolArt ROD_HOLD)
  'player-cast': [5, 0],
  'player-reel': [15, 23],
  'player-cast-up': [3, 0],
  'player-reel-up': [14, 0],
  'player-cast-side': [0, 0],
  'player-reel-side': [15, 16],
  // 대각: 서기·던지기·감기는 앞·뒤 그림과 낚싯대 자리가 같다
  'player-idle-dr': [15, 5],
  'player-cast-dr': [5, 0],
  'player-reel-dr': [15, 23],
  'player-cast-ur': [3, 0],
  'player-reel-ur': [14, 0],
}

// 세로 트랙(fighting): 트랙 + 틈 + 진행 게이지를 hudSide 쪽 가장자리에 둔다
const TRACK_W = 18
const TRACK_MAX_H = 132
const METER_GAP = 3
const METER_W = 6
const HUD_MARGIN = 7
const HUD_W = TRACK_W + METER_GAP + METER_W
const GAUGE_W = 30

const C = {
  outline: '#2a2135',
  sandWet: '#c7a96e',
  footprint: '#b0915a', // 모래 발자국(젖은 모래보다 한 단계 짙게)
  foam: '#e9f6fb',
  bogRim: '#65805a', // 수렁 둘레 늪물(늪 바탕과 같은 색)
  bogEdge: '#3e3a2a', // 수렁 가장자리 진흙
  sedge: '#6f9a52', // 늪 물가 풀(풀밭과 늪 사이)
  sedgeDark: '#58794a', // 물가 풀 끝 그늘
  snowLip: '#f4f8fb', // 물가 눈 턱
  snowShade: '#9fb8c8', // 눈 턱 그늘
  iceRim: '#8fb4c8', // 얼음판 가장자리
  iceShine: '#f6fbfd', // 얼음판 가장자리 빛
  grass: '#78b85c',
  grassDark: '#5f9e4a',
  pierFace: '#6e4526',
  pierFaceDark: '#4e3019',
  pierShadow: '#246593',
  groundShadow: '#1f2a1c55',
  line: '#eef6fa',
  ripple: '#a6dcf2',
  gaugeBg: '#3b3350',
  gaugeLow: '#5ccf6e',
  gaugeMid: '#ffd23f',
  gaugeHigh: '#ff7a59',
  gaugeShine: '#ffffff',
  trackWood: '#a8723f',
  trackWoodLight: '#d39a5f',
  trackInner: '#173a52',
  trackInnerLine: '#1f4a66',
  bar: '#6fdc7e',
  barLight: '#b6f5bf',
  barDark: '#3fa956',
  progLow: '#ff7a59',
  progMid: '#ffd23f',
  progHigh: '#6fdc7e',
  night: '10, 16, 40',
  clockPlate: 'rgba(20, 16, 40, 0.65)',
  rain: '#bfe6f7',
  snow: '#ffffff',
  fog: '24, 32, 30', // 늪 안개(어두운 녹회색)
  // 날씨(v52): 흐림 구름 그림자·궂은 날 어둠, 안개·눈보라 흰 막, 번개, 무지개 띠
  cloudShade: '18, 22, 36',
  storm: '14, 18, 34',
  mist: '226, 232, 236',
  flash: '244, 248, 255',
  rainbow: ['#ff5f5f', '#ffa04a', '#ffe15a', '#6fd36a', '#5aa9e6', '#8a6fe0'],
  mythicRing: '#fff1a8',
  mythicRingEdge: '#ffc94a',
  tidePlate: 'rgba(20, 16, 40, 0.65)',
  surgeEdge: '#ffd23f', // 신화 용솟음 동안 트랙 테두리가 이 색과 외곽선을 번갈아
}

// 비·눈 입자(화면 좌표). 개수 상한 80.
const RAIN_COUNT = 60
const SNOW_COUNT = 40
const RAIN_SPEED = 0.3 // px/ms
const SNOW_SPEED = 0.035
// 시계 판: [여백][계절 아이콘][틈][날씨 아이콘][틈][HH:MM][여백], 높이 12
const CLOCK_PAD = 2
const CLOCK_ICON_GAP = 2
const CLOCK_TEXT_GAP = 3
const DIGIT_GAP = 1
const CLOCK_H = 12
const CLOCK_MARGIN = 3
const SEASON_ICON_W = SPRITES['season-spring'].w
const WEATHER_ICON_W = SPRITES['icon-sun'].w
const CLOCK_TEXT_W = 4 * SPRITES['digit-0'].w + SPRITES['digit-colon'].w + 4 * DIGIT_GAP
const CLOCK_W = CLOCK_PAD + SEASON_ICON_W + CLOCK_ICON_GAP + WEATHER_ICON_W + CLOCK_TEXT_GAP + CLOCK_TEXT_W + CLOCK_PAD

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string): void {
  let x = Math.round(x0)
  let y = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - x)
  const dy = -Math.abs(ty - y)
  const sx = x < tx ? 1 : -1
  const sy = y < ty ? 1 : -1
  let err = dx + dy
  ctx.fillStyle = color
  for (;;) {
    ctx.fillRect(x, y, 1, 1)
    if (x === tx && y === ty) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
}

// 위에서 본 물결 고리(살짝 납작한 타원)
function ripple(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  const steps = Math.max(12, Math.round(r * 5))
  ctx.fillStyle = color
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.55), 1, 1)
  }
}

type Part = { col0: number; col1: number; row0: number; row1: number }

/** 스프라이트의 일부(열 [col0, col1) × 줄 [row0, row1))만 제자리에 그린다. x, y는 스프라이트 왼쪽 위 자리. */
/** 가구·꾸미기가 한 칸보다 높거나 여러 칸이면 정적 칸 그림에서 빼고 캐릭터와 깊이를 맞춰 그린다 */
const standsUp = (p: MapProp): boolean => p.span !== undefined || (SPRITES[p.sprite]?.h ?? 0) > TILE

function drawSpritePart(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, part: Part): void {
  const sp = SPRITES[name]
  for (let row = part.row0; row < part.row1; row++) {
    const ln = sp.rows[row]
    let col = part.col0
    while (col < part.col1) {
      const ch = ln[col]
      if (ch === '.') {
        col++
        continue
      }
      let end = col + 1
      while (end < part.col1 && ln[end] === ch) end++
      ctx.fillStyle = sp.palette[ch]
      ctx.fillRect(x + col, y + row, end - col, 1)
      col = end
    }
  }
}

const TREE_BOTTOM: Part = { col0: 0, col1: TILE, row0: TILE, row1: 2 * TILE }
/** 그 칸의 자원 칸(폐광 바위). 없으면 undefined */
const nodeAt = (map: MapDef, tx: number, ty: number) => (map.nodes.length ? map.nodes.find((n) => n.tx === tx && n.ty === ty) : undefined)
/** 캘 수 있음 표시: 흰·노랑 반짝이(테두리 진한 색), 나무는 잎 위, 바위는 바위 위. 0.5초마다 1px 오르내림 */
function drawNodeReady(ctx: CanvasRenderingContext2D, n: { tx: number; ty: number; kind: NodeKind }, tMs: number): void {
  drawNodeReadyAt(ctx, n.tx * TILE + 8, n.kind === 'tree' ? (n.ty - 1) * TILE + 7 : n.ty * TILE + 3, tMs)
}
/** 반짝이 하나: cx 가운데, top 그림 위 끝(반짝이는 그 6픽셀 위) */
function drawNodeReadyAt(ctx: CanvasRenderingContext2D, cx: number, top: number, tMs: number): void {
  const y = top - 6 - (Math.floor(tMs / 500) % 2)
  rect(ctx, cx - 1, y - 3, 3, 7, '#2a2135')
  rect(ctx, cx - 3, y - 1, 7, 3, '#2a2135')
  rect(ctx, cx, y - 2, 1, 5, '#fff6c2')
  rect(ctx, cx - 2, y, 5, 1, '#fff6c2')
  rect(ctx, cx, y, 1, 1, '#ffd84a')
}
const TREE_TOP: Part = { col0: 0, col1: TILE, row0: 0, row1: TILE }
/** 가로 울타리 기둥이 놓인 열(tile-fence의 5~10열). 끝 칸은 기둥 바깥 난간을 잘라 낸다. */
const FENCE_POST_COL0 = 5
const FENCE_POST_COL1 = 11

/** 타일마다 고정된 작은 난수(풀 무늬·풀 가장자리가 프레임마다 바뀌지 않게) */
function hash(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

// ── 폐광(맵 id 'mine', 2026-12-07 폐광 개편) ─────────────────────────
// 층 모양·걷기 판정은 동굴과 같다. 그림만 바꾼다: 바닥은 흙, 벽은 갈색 바위. 밟는 장식(레일·돌무더기)은 바닥 칸에,
// 큰 장식(버팀목 틀·광차·꺼진 등불)은 바닥 칸 바로 위 벽 칸(벽 앞면)에만 그린다. 모두 칸 위치로 고정(프레임마다 같다).
/** 레일이 지나가는 줄: 7줄마다 한 줄 */
const MINE_RAIL_ROW = 3
const MINE_RAIL_EVERY = 7

/** 폐광 바닥 그림(칸마다 고정) */
export function mineFloorSprite(tx: number, ty: number): string {
  return hash(tx, ty) % 5 === 0 ? 'mine-floor-alt' : 'mine-floor'
}

/** 폐광 바닥 칸 위 덧그림: 레일 줄(양옆 중 하나가 바닥이면, 가끔 끊긴 레일) 또는 드문 돌무더기. 없으면 null */
export function mineFloorDecor(map: MapDef, tx: number, ty: number): string | null {
  // 바위 칸도 바닥으로 친다: 그날 캔 바위에 따라 장식이 나타났다 사라지지 않게
  const floorAt = (x: number) => { const k = tileAt(map, x, ty); return k === 'cave-floor' || k === 'rock' }
  const h = hash(tx + 101, ty + 17)
  if (ty % MINE_RAIL_EVERY === MINE_RAIL_ROW && (floorAt(tx - 1) || floorAt(tx + 1))) return h % 6 === 0 ? 'mine-rail-broken' : 'mine-rail'
  return h % 19 === 0 ? 'mine-rubble' : null
}

/** 폐광 벽 칸 앞면 덧그림: 바로 아래가 바닥(바위 칸 포함)이고 사다리·엘리베이터가 걸리지 않는 칸만. 버팀목 틀·광차·꺼진 등불, 없으면 null */
export function mineWallDecor(map: MapDef, tx: number, ty: number): string | null {
  const below = tileAt(map, tx, ty + 1)
  if (below !== 'cave-floor' && below !== 'rock') return null
  for (const f of map.fixtures) {
    if (f.act.kind !== 'ladder' && f.act.kind !== 'mineLift') continue
    const { dx, dy } = FIXTURE_STEP[f.front.facing]
    if (f.front.tx + dx === tx && f.front.ty + dy === ty) return null
  }
  const h = hash(tx + 7, ty + 211) % 23
  return h < 5 ? 'mine-beam' : h === 11 ? 'mine-cart' : h === 17 ? 'mine-lantern' : null
}

// ── 땅: 타일 아래 깔리는 바탕 ────────────────────────────────────

/** 그리기에 쓰는 맵 + 계산해 둔 땅. tide는 진흙 그림을 정한다(물때 없는 맵은 늘 'high') */
/** stumps: 맵의 그루터기 칸(map.stumps, 숲 벌목) */
/** flat: 돌려 보는 맵(rotView.ts)의 땅만 그린 장. 나무·바위·작업대·꾸미기·건물처럼 서 있는 것은 빼고 따로 세워 그린다 */
type MapGfx = { map: MapDef; ground: readonly (Ground | null)[]; tide: Tide; field: ShoreField; stumps: ReadonlySet<string>; flat?: boolean }

const NO_STUMPS: ReadonlySet<string> = new Set()
const STUMPS = new WeakMap<MapDef, ReadonlySet<string>>()
/** 맵의 그루터기 칸 집합(맵 객체마다 한 번) */
function stumpSet(map: MapDef): ReadonlySet<string> {
  if (!map.stumps?.length) return NO_STUMPS
  let set = STUMPS.get(map)
  if (!set) STUMPS.set(map, (set = new Set(map.stumps.map((p) => `${p.tx},${p.ty}`))))
  return set
}

function groundAt(g: MapGfx, tx: number, ty: number): Ground | null {
  if (tx < 0 || ty < 0 || tx >= g.map.w || ty >= g.map.h) return null
  return g.ground[ty * g.map.w + tx]
}

// ── 정적 레이어 ─────────────────────────────────────────────────

/** 물 타일 두 장 중 지금 것(0/1). 파도 거품도 같은 박자로 움직인다. */
function waterFrame(tMs: number): number {
  return ((Math.floor(tMs / WATER_FRAME_MS) % 2) + 2) % 2
}

/** 거품 점선: 8px마다 5px, 물 프레임마다 4px 밀린다. at은 월드 좌표(가로 줄은 x, 세로 줄은 y) */
const foamOn = (at: number, k: number): boolean => (((at - k * 4) % 8) + 8) % 8 < 5

function foamRow(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  for (let i = 0; i < TILE; i++) if (foamOn(x + i, k)) rect(ctx, x + i, y, 1, 1, C.foam)
}

function foamCol(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  for (let i = 0; i < TILE; i++) if (foamOn(y + i, k)) rect(ctx, x, y + i, 1, 1, C.foam)
}

/** 물 칸 가장자리에 모래가 닿으면 젖은 모래 띠와 파도 거품 */
function drawShoreEdges(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number, k: number): void {
  const x = tx * TILE
  const y = ty * TILE
  const sand = (dx: number, dy: number) => groundAt(g, tx + dx, ty + dy) === 'sand'
  const up = sand(0, -1)
  const down = sand(0, 1)
  const left = sand(-1, 0)
  const right = sand(1, 0)
  if (up) {
    rect(ctx, x, y, TILE, 2, C.sandWet)
    foamRow(ctx, x, y + 2, k)
  }
  if (down) {
    rect(ctx, x, y + TILE - 2, TILE, 2, C.sandWet)
    foamRow(ctx, x, y + TILE - 3, k)
  }
  if (left) {
    rect(ctx, x, y, 2, TILE, C.sandWet)
    foamCol(ctx, x + 2, y, k)
  }
  if (right) {
    rect(ctx, x + TILE - 2, y, 2, TILE, C.sandWet)
    foamCol(ctx, x + TILE - 3, y, k)
  }
  // 대각선으로만 모래가 닿는 안쪽 모서리
  const corners: [number, number, boolean, number, number][] = [
    [-1, -1, !up && !left, 0, 0],
    [1, -1, !up && !right, TILE - 2, 0],
    [-1, 1, !down && !left, 0, TILE - 2],
    [1, 1, !down && !right, TILE - 2, TILE - 2],
  ]
  for (const [dx, dy, open, cx, cy] of corners) {
    if (!open || !sand(dx, dy)) continue
    rect(ctx, x + cx, y + cy, 2, 2, C.sandWet)
    rect(ctx, x + (cx === 0 ? 2 : cx - 1), y + (cy === 0 ? 2 : cy - 1), 1, 1, C.foam)
  }
}

/** 모래 칸 가장자리에 풀이 닿으면 들쭉날쭉한 풀 가장자리(1~3px)를 모래 쪽으로 늘어뜨린다 */
function drawGrassFringe(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const x = tx * TILE
  const y = ty * TILE
  const grass = (dx: number, dy: number) => groundAt(g, tx + dx, ty + dy) === 'grass'
  for (let i = 0; i < TILE; i++) {
    if (grass(0, -1)) {
      const d = 1 + (hash(x + i, y) % 3)
      rect(ctx, x + i, y, 1, d, C.grass)
      if (d > 1) rect(ctx, x + i, y + d - 1, 1, 1, C.grassDark)
    }
    if (grass(0, 1)) {
      const d = 1 + (hash(x + i, y + TILE) % 3)
      rect(ctx, x + i, y + TILE - d, 1, d, C.grass)
      if (d > 1) rect(ctx, x + i, y + TILE - d, 1, 1, C.grassDark)
    }
    if (grass(-1, 0)) {
      const d = 1 + (hash(x, y + i) % 3)
      rect(ctx, x, y + i, d, 1, C.grass)
      if (d > 1) rect(ctx, x + d - 1, y + i, 1, 1, C.grassDark)
    }
    if (grass(1, 0)) {
      const d = 1 + (hash(x + TILE, y + i) % 3)
      rect(ctx, x + TILE - d, y + i, d, 1, C.grass)
      if (d > 1) rect(ctx, x + TILE - d, y + i, 1, 1, C.grassDark)
    }
  }
}

const CORNERS: readonly (readonly [number, number])[] = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
/** 둥근 모서리 반지름(px) */
const GRASS_CORNER_R = 7

/**
 * 풀 칸의 바깥 모서리: 두 옆(가로·세로)이 모두 모래면 그 귀를 둥글게 깎아 모래를 드러낸다(칸 모양 계단이 덜 보이게).
 * 깎은 선 안쪽 1px은 풀 그늘, 모래 쪽 1px은 들쭉날쭉 풀잎. 그림만(걷기는 칸 그대로).
 */
function drawGrassCorners(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const sand = (dx: number, dy: number) => groundAt(g, tx + dx, ty + dy) === 'sand'
  const x = tx * TILE
  const y = ty * TILE
  const R = GRASS_CORNER_R
  for (const [dx, dy] of CORNERS) {
    if (!sand(dx, 0) || !sand(0, dy) || !sand(dx, dy)) continue
    const cx = dx < 0 ? R : TILE - R
    const cy = dy < 0 ? R : TILE - R
    const i0 = dx < 0 ? 0 : TILE - R
    const j0 = dy < 0 ? 0 : TILE - R
    for (let j = j0; j < j0 + R; j++) {
      for (let i = i0; i < i0 + R; i++) {
        const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy)
        const jag = (hash(x + i, y + j) % 3) * 0.4
        if (d > R - 0.2 + jag) rect(ctx, x + i, y + j, 1, 1, spriteColor('tile-sand', i, j) ?? C.grass)
        else if (d > R - 1.2 + jag) rect(ctx, x + i, y + j, 1, 1, C.grassDark)
      }
    }
  }
}

/** 모래 칸의 안쪽 모서리: 두 옆(가로·세로)이 모두 풀이면 그 귀를 둥근 풀로 메운다(두 가장자리 풀 띠가 직각으로 만나지 않게) */
function drawSandInnerCorners(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const grass = (dx: number, dy: number) => groundAt(g, tx + dx, ty + dy) === 'grass'
  const x = tx * TILE
  const y = ty * TILE
  const r = 5
  for (const [dx, dy] of CORNERS) {
    if (!grass(dx, 0) || !grass(0, dy)) continue
    const cx = dx < 0 ? 0 : TILE
    const cy = dy < 0 ? 0 : TILE
    const i0 = dx < 0 ? 0 : TILE - r - 1
    const j0 = dy < 0 ? 0 : TILE - r - 1
    for (let j = j0; j < j0 + r + 1; j++) {
      for (let i = i0; i < i0 + r + 1; i++) {
        const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy)
        const jag = (hash(x + i + 3, y + j) % 3) * 0.5
        if (d < r - 1 + jag) rect(ctx, x + i, y + j, 1, 1, C.grass)
        else if (d < r + jag) rect(ctx, x + i, y + j, 1, 1, C.grassDark)
      }
    }
  }
}

/** 칸의 바탕 그림 이름(둥근 모서리에서 이웃 땅·물을 빌려 칠할 때). 모르면 null */
function baseLook(g: MapGfx, tx: number, ty: number, k: number): string | null {
  const kind = tileAt(g.map, tx, ty)
  if (kind === null) return null
  if (kind === 'ice') return 'tile-ice'
  if (kind === 'mud') return g.tide === 'high' ? `tile-mud-wet-${(k + tx + ty * 3) % 2}` : 'tile-mud'
  const ground = groundAt(g, tx, ty)
  if (ground === 'water') return `${waterSpriteAt(g.map, tx, ty)}-${(k + tx + ty * 3) % 2}`
  if (ground === null) return null
  return landSprite(g, tx, ty, ground)
}

/** 매끄럽게 그리는 영역: 칸 종류, 영역 안 그림(프레임 k를 받는다), 가장자리 선(바깥 1px)·빛(위 가장자리 안쪽 1px) */
/** wet: 바탕 땅이 물인 칸(물 위 갈대·바위)도 영역으로 친다 */
type SmoothRegion = { is: (t: TileKind | null) => boolean; look: (k: number, tx: number, ty: number) => string; rim?: string; shine?: string; wet?: boolean }
const ICE_REGION: SmoothRegion = { is: (t) => t === 'ice', look: () => 'tile-ice', rim: '#8fb4c8', shine: '#f6fbfd' }
const BOG_REGION: SmoothRegion = { is: (t) => t === 'bog', look: (k, tx, ty) => `bog-${(k + tx + ty * 3) % 2}`, rim: '#3e3a2a' }

/** 갯벌 진흙: 밀물이면 물과 함께 한 영역(모래와의 경계만 매끄럽게, 젖은 모래 선), 썰물이면 진흙만(젖은 진흙 선) */
const MUD_HIGH: SmoothRegion = { is: (t) => t === 'mud' || (t !== null && WATER_GROUND.has(t)), look: (k, tx, ty) => `tile-mud-wet-${(k + tx + ty * 3) % 2}`, rim: '#d9c08c', wet: true }
const MUD_LOW: SmoothRegion = { is: (t) => t === 'mud', look: () => 'tile-mud', rim: '#6e5a40' }
const mudRegion = (g: MapGfx): SmoothRegion => (g.tide === 'high' ? MUD_HIGH : MUD_LOW)
/** 둘레 3×3에 진흙 칸이 있는가(갯벌 매끄럽게 하기를 진흙 둘레로만 좁힌다) */
function nearMud(g: MapGfx, tx: number, ty: number): boolean {
  if (!g.map.tidal) return false
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tileAt(g.map, tx + dx, ty + dy) === 'mud') return true
  return false
}

const SW = [0, 0, 0, 0]
const SH = [0, 0, 0, 0]
/** 월드 px (x, y)의 영역 정도(0~1): 칸 값(영역 1)을 3차 B-스플라인으로 이은 값. 0.5 선이 곧은 경계에서는 칸 변과 같다 */
function regionValue(map: MapDef, is: (tx: number, ty: number) => boolean, x: number, y: number): number {
  const u = x / TILE - 0.5
  const v = y / TILE - 0.5
  const iu = Math.floor(u)
  const iv = Math.floor(v)
  bsplineW(u - iu, SW)
  bsplineW(v - iv, SH)
  let s = 0
  for (let b = 0; b < 4; b++) {
    const ty = Math.min(map.h - 1, Math.max(0, iv - 1 + b))
    let r = 0
    for (let a = 0; a < 4; a++) {
      const tx = Math.min(map.w - 1, Math.max(0, iu - 1 + a))
      if (is(tx, ty)) r += SW[a]
    }
    s += SH[b] * r
  }
  return s
}
function bsplineW(t: number, out: number[]): void {
  const t2 = t * t
  const t3 = t2 * t
  const u = 1 - t
  out[0] = (u * u * u) / 6
  out[1] = (3 * t3 - 6 * t2 + 4) / 6
  out[2] = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6
  out[3] = t3 / 6
}

/**
 * 칸 단위로 각진 영역(얼음판·수렁)의 경계를 물가처럼 매끄럽게: 둘레 3×3에 다른 칸이 있을 때만,
 * 칸 픽셀마다 영역 정도 ≥ 0.5면 영역 그림, 아니면 바깥(가장 가까운 바깥 이웃 칸의 바탕) 그림. 영역 쪽 가장자리 1px에 선, 위 가장자리 안쪽에 빛.
 * 그림만(걷기·낚시 판정은 칸 그대로). 덧그렸으면 true.
 */
function smoothRegion(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number, k: number, rg: SmoothRegion): boolean {
  const inAt = (x: number, y: number) => rg.is(tileAt(g.map, x, y)) || (rg.wet === true && groundAt(g, x, y) === 'water')
  const selfIn = inAt(tx, ty)
  let mixed = false
  for (let dy = -1; dy <= 1 && !mixed; dy++) for (let dx = -1; dx <= 1; dx++) {
    const t = tileAt(g.map, tx + dx, ty + dy)
    if (t !== null && inAt(tx + dx, ty + dy) !== selfIn) { mixed = true; break }
  }
  if (!mixed) return false
  const x0 = tx * TILE
  const y0 = ty * TILE
  const inside = (x: number, y: number) => regionValue(g.map, inAt, x + 0.5, y + 0.5) >= 0.5
  // 영역 칸의 바깥 픽셀: 픽셀 쪽(가로·세로·대각)의 바깥 이웃 칸 바탕
  const outLook = (i: number, j: number): string | null => {
    const sx = i < TILE / 2 ? -1 : 1
    const sy = j < TILE / 2 ? -1 : 1
    const horizFirst = Math.abs(i + 0.5 - TILE / 2) >= Math.abs(j + 0.5 - TILE / 2)
    const order: [number, number][] = horizFirst ? [[sx, 0], [0, sy], [sx, sy]] : [[0, sy], [sx, 0], [sx, sy]]
    for (const [dx, dy] of order) {
      const t = tileAt(g.map, tx + dx, ty + dy)
      if (t !== null && !inAt(tx + dx, ty + dy)) return baseLook(g, tx + dx, ty + dy, k)
    }
    return null
  }
  const inLook = rg.look(k, tx, ty)
  for (let j = 0; j < TILE; j++) {
    for (let i = 0; i < TILE; i++) {
      const wx = x0 + i
      const wy = y0 + j
      const inn = inside(wx, wy)
      let c: string | null = null
      if (inn) {
        if (rg.rim && (!inside(wx, wy - 1) || !inside(wx, wy + 1) || !inside(wx - 1, wy) || !inside(wx + 1, wy))) c = rg.rim
        else if (rg.shine && !inside(wx, wy - 2)) c = rg.shine
        else if (!selfIn) c = spriteColor(inLook, i, j)
      } else if (selfIn) c = outLook(i, j) && spriteColor(outLook(i, j)!, i, j)
      if (c) rect(ctx, wx, wy, 1, 1, c)
    }
  }
  return true
}

/** 울타리: 위·아래로만 이어지면 세로 난간, 아니면 가로 난간(옆에 울타리가 없는 쪽 난간은 기둥에서 끊는다) */
function drawFence(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const fence = (dx: number, dy: number) => tileAt(g.map, tx + dx, ty + dy) === 'fence'
  const x = tx * TILE
  const y = ty * TILE
  const left = fence(-1, 0)
  const right = fence(1, 0)
  if (!left && !right && (fence(0, -1) || fence(0, 1))) {
    drawSprite(ctx, 'tile-fence-v', x, y, 1)
    return
  }
  if (left && right) {
    drawSprite(ctx, 'tile-fence', x, y, 1)
    return
  }
  drawSpritePart(ctx, 'tile-fence', x, y, {
    col0: left ? 0 : FENCE_POST_COL0,
    col1: right ? TILE : FENCE_POST_COL1,
    row0: 0,
    row1: TILE,
  })
}

/** 물 칸 그림 이름 앞부분(다리 밑은 강물). 없으면 바다(부두·선착장 밑 포함) */
const WATER_SPRITE: Readonly<Partial<Record<TileKind, string>>> = {
  river: 'river', pond: 'pond', basin: 'basin', bridge: 'river',
  lake: 'lake', 'cave-pool': 'cave-pool', crystal: 'crystal', lava: 'lava', lagoon: 'lagoon',
  creek: 'creek', marsh: 'marsh', bog: 'bog', boardwalk: 'marsh',
  hotspring: 'hotspring', deep: 'deep',
}

/** 물 칸 그림 이름 앞부분. 바위는 이웃(상하좌우) 물 칸 그림 중 가장 많은 것(같으면 위·아래·왼쪽·오른쪽 순서로 먼저 센 것) */
function waterSpriteAt(map: MapDef, tx: number, ty: number): string {
  const kind = tileAt(map, tx, ty)
  if (kind === null || !ON_NEIGHBOUR_GROUND.has(kind)) return (kind && WATER_SPRITE[kind]) ?? 'water'
  const count = new Map<string, number>()
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const k = tileAt(map, tx + dx, ty + dy)
    // 진흙 이웃은 밀물 흙탕물(이 칸이 물 위에 놓이는 것은 밀물일 때뿐이다 — 썰물이면 진흙이 모래 땅이라 여기 오지 않는다)
    if (k === 'mud') {
      count.set('tile-mud-wet', (count.get('tile-mud-wet') ?? 0) + 1)
      continue
    }
    if (k === null || !WATER_GROUND.has(k) || k === 'falls') continue
    const name = WATER_SPRITE[k] ?? 'water'
    count.set(name, (count.get(name) ?? 0) + 1)
  }
  let best = 'water'
  let most = 0
  for (const [name, n] of count) {
    if (n > most) {
      best = name
      most = n
    }
  }
  return best
}

// ── 부드러운 물가(픽셀) ─────────────────────────────────────────

const ORTHO_FIRST: readonly [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]

/** 스프라이트 (i, j) 픽셀 색. 투명이면 null */
function spriteColor(name: string, i: number, j: number): string | null {
  const s = SPRITES[name]
  if (!s) return null
  const ch = s.rows[j]?.[i]
  return ch === undefined || ch === '.' || ch === ' ' ? null : (s.palette[ch] ?? null)
}

/** 둘레(3×3, 없으면 5×5)에서 cls가 want인 가장 가까운 칸 */
function nearestOfClass(g: MapGfx, tx: number, ty: number, want: 'water' | 'land'): { tx: number; ty: number } | null {
  for (const [dx, dy] of ORTHO_FIRST) if (shoreClassAt(g.field, tx + dx, ty + dy) === want) return { tx: tx + dx, ty: ty + dy }
  for (let r = 2; r <= 2; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (shoreClassAt(g.field, tx + dx, ty + dy) === want) return { tx: tx + dx, ty: ty + dy }
  }
  return null
}

/** 땅 칸의 기본 그림 이름(물가 픽셀에서 '원래 땅'으로 쓴다) */
function landSprite(g: MapGfx, tx: number, ty: number, ground: Ground): string {
  const kind = tileAt(g.map, tx, ty)
  if (kind === 'path') return 'tile-path'
  if (kind === 'crag') return 'tile-crag'
  if (kind === 'flower') return 'tile-flower'
  if (ground === 'snow') return hash(tx, ty) % 6 === 0 ? 'tile-snow-drift' : 'tile-snow'
  if (ground === 'cave') return g.map.id === 'mine' ? mineFloorSprite(tx, ty) : 'tile-cave-floor'
  if (ground === 'sand') return 'tile-sand'
  return hash(tx, ty) % 4 === 0 ? 'tile-grass-alt' : 'tile-grass'
}

/**
 * 물가 칸 픽셀 덧그리기. 칸의 기본 그림(물 칸은 물, 땅 칸은 땅)은 이미 그려져 있고, 기본과 다른 띠의 픽셀만 칠한다.
 * v ≥ WET_BAND 물, SHORE_LINE~FOAM_BAND 젖은 모래(눈은 눈 턱, 늪은 사초), FOAM_BAND~WET_BAND 거품 점선, SAND_BAND~SHORE_LINE 모래 띠(눈·동굴은 제 땅), 그 아래 원래 땅.
 * 늪·수렁 물가는 모래 띠 없이 풀, 젖은 띠는 사초 색(늪지에 모래사장이 생기지 않게).
 * 같은 색이 이어지는 가로 구간은 사각형 하나로.
 */
function drawShorePixels(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number, k: number, bands: Float32Array): void {
  const isWater = shoreClassAt(g.field, tx, ty) === 'water'
  const frame = (k + tx + ty * 3) % 2
  const wt = isWater ? { tx, ty } : nearestOfClass(g, tx, ty, 'water')
  const waterName = `${wt ? waterSpriteAt(g.map, wt.tx, wt.ty) : 'water'}-${frame}`
  const lt = isWater ? nearestOfClass(g, tx, ty, 'land') : { tx, ty }
  const lg = (lt && groundAt(g, lt.tx, lt.ty)) || 'sand'
  const land: Ground = lg === 'water' ? 'sand' : lg
  const native = lt ? landSprite(g, lt.tx, lt.ty, land) : 'tile-sand'
  // 늪·수렁 물가: 모래 띠 없이 풀, 젖은 띠는 물가 풀(사초) 색
  const sedgy = waterName.startsWith('marsh') || waterName.startsWith('bog')
  const x0 = tx * TILE
  const y0 = ty * TILE
  for (let j = 0; j < TILE; j++) {
    let runColor: string | null = null
    let runStart = 0
    const flush = (end: number) => {
      if (runColor) rect(ctx, x0 + runStart, y0 + j, end - runStart, 1, runColor)
      runColor = null
    }
    for (let i = 0; i < TILE; i++) {
      const v = bands[j * TILE + i]
      let color: string | null
      if (isWater ? v >= WET_BAND : v < SAND_BAND) color = null // 이미 그린 기본 그림
      else if (v >= WET_BAND) color = spriteColor(waterName, i, j)
      else if (v >= SHORE_LINE) {
        if (land === 'cave') color = spriteColor(waterName, i, j)
        else if (sedgy) color = v < FOAM_BAND ? C.sedge : C.sedgeDark
        else if (land === 'snow') color = v < FOAM_BAND ? C.snowLip : C.snowShade
        else if (v < FOAM_BAND) color = C.sandWet
        else color = foamOn(x0 + i + y0 + j, k) ? C.foam : spriteColor(waterName, i, j)
      } else if (v >= SAND_BAND) color = sedgy && !isWater ? null : spriteColor((land === 'sand' || land === 'grass') && !sedgy ? 'tile-sand' : native, i, j)
      else color = spriteColor(native, i, j)
      if (color === null) {
        flush(i)
        continue
      }
      if (color !== runColor) {
        flush(i)
        runColor = color
        runStart = i
      }
    }
    flush(TILE)
  }
}

/** 칸 하나: 땅 → 물가 거품·풀 가장자리 → 위에 얹는 것(나무·야자수 밑동·바위·울타리·부두·선착장 판자). 모두 자기 칸 안에 그린다. */
function drawTile(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number, k: number): void {
  const kind = tileAt(g.map, tx, ty)
  if (kind === null) return
  const x = tx * TILE
  const y = ty * TILE
  const ground = groundAt(g, tx, ty)

  if (kind === 'mud') {
    // 밀물이면 얕은 흙탕물(두 장, 물결 박자 그대로)과 물가 거품, 썰물이면 진흙
    if (g.tide === 'high') {
      drawSprite(ctx, `tile-mud-wet-${(k + tx + ty * 3) % 2}`, x, y, 1)
      if (!smoothRegion(ctx, g, tx, ty, k, MUD_HIGH)) drawShoreEdges(ctx, g, tx, ty, k)
    } else {
      drawSprite(ctx, 'tile-mud', x, y, 1)
      smoothRegion(ctx, g, tx, ty, k, MUD_LOW)
    }
    return
  }
  if (kind === 'ice') {
    drawSprite(ctx, 'tile-ice', x, y, 1)
    if (!smoothRegion(ctx, g, tx, ty, k, ICE_REGION)) drawIceRim(ctx, g, tx, ty)
    return
  }
  // 집 안(배경 그림이 없는 실내): 나무 바닥·벽. 내 집은 칸 자리마다 벽 윗면·위 벽·문·그늘 타일을 겹친다(homeTiles.ts)
  if ((kind === 'floor' || kind === 'wall') && !g.map.backdrop) {
    // 돌려 보는 시점: 벽은 블록(윗면은 아래 벽 그림 = 위에서 본 벽 머리), 가구 칸은 바닥만(가구는 세워 그린다)
    if (g.flat && g.map.id === 'home') {
      const prop = propAt(g.map, tx, ty)
      if (kind === 'wall' && prop === undefined) drawSprite(ctx, 'home-wall-bottom', x, y, 1)
      else drawSprite(ctx, 'home-floor', x, y, 1)
      return
    }
    const layers = g.map.id === 'home' ? homeTileLayers(g.map, tx, ty) : [kind === 'floor' ? 'home-floor' : 'home-wall-upper']
    for (const name of layers) drawSprite(ctx, name, x, y, 1)
    if (kind === 'wall') {
      const prop = propAt(g.map, tx, ty)
      if (prop) {
        if (g.map.id !== 'home') drawSprite(ctx, 'home-floor', x, y, 1)
        if (!standsUp(prop)) drawSprite(ctx, prop.sprite, x, y, 1)
      }
    }
    return
  }
  if (kind === 'path') {
    drawSprite(ctx, 'tile-path', x, y, 1)
    // 길 위에 덧그리는 걷는 꾸미기(내 섬 돌길)
    const prop = propAt(g.map, tx, ty)
    if (prop && !standsUp(prop)) drawSprite(ctx, prop.sprite, x, y, 1)
  }
  else if (kind === 'flower') drawSprite(ctx, 'tile-flower', x, y, 1)
  else if (kind === 'crag') drawSprite(ctx, 'tile-crag', x, y, 1)
  else if (kind === 'cliff') drawRockWall(ctx, g, tx, ty, g.map.snowy ? 'snow' : 'cliff')
  else if (kind === 'cave-wall') {
    if (g.map.id === 'mine') {
      drawRockWall(ctx, g, tx, ty, 'mine')
      const decor = mineWallDecor(g.map, tx, ty)
      if (decor && !g.flat) drawSprite(ctx, decor, x, y, 1)
    } else drawRockWall(ctx, g, tx, ty, 'cave')
  }
  else if (kind === 'cave-mouth') {
    // 돌려 보는 시점: 입구 칸도 절벽 블록(입구 그림은 블록 앞면에)
    if (g.flat) drawRockWall(ctx, g, tx, ty, g.map.snowy ? 'snow' : 'cliff')
    else drawSprite(ctx, 'tile-cave-mouth', x, y, 1)
  }
  else if (kind === 'falls') drawSprite(ctx, `falls-${(k + tx) % 2}`, x, y, 1)
  else if (ground === 'water') {
    // 칸마다 위상을 어긋나게 해서 물결이 한꺼번에 깜빡이지 않게. 다리 밑은 강물, 바위 밑은 둘레의 물
    // 늪 칸 몇 곳(칸마다 고정)은 연잎이 뜬 그림
    const name = kind === 'marsh' && hash(tx, ty) % 9 === 0 ? 'marsh-lily' : waterSpriteAt(g.map, tx, ty)
    drawSprite(ctx, `${name}-${(k + tx + ty * 3) % 2}`, x, y, 1)
    const bands = shoreBands(g.field, tx, ty)
    if (bands) drawShorePixels(ctx, g, tx, ty, k, bands)
    else {
      // 진흙 둘레는 아래 smoothRegion이 매끄러운 경계를 그린다(칸 변 직선 거품을 겹치지 않게)
      if (!nearMud(g, tx, ty)) drawShoreEdges(ctx, g, tx, ty, k)
      drawSnowEdges(ctx, g, tx, ty)
      if (kind === 'bog' && !smoothRegion(ctx, g, tx, ty, k, BOG_REGION)) drawBogRim(ctx, g, tx, ty)
      if (kind === 'marsh') drawSedgeFringe(ctx, g, tx, ty)
    }
    if (kind === 'water' || kind === 'deep') drawHullWater(ctx, g, tx, ty)
    if (kind === 'marsh') smoothRegion(ctx, g, tx, ty, k, BOG_REGION)
    if (nearMud(g, tx, ty)) smoothRegion(ctx, g, tx, ty, k, mudRegion(g))
  } else if (ground === 'snow') {
    // 칸 몇 곳(칸마다 고정)은 바람에 쌓인 눈더미 결
    drawSprite(ctx, hash(tx, ty) % 6 === 0 ? 'tile-snow-drift' : 'tile-snow', x, y, 1)
    smoothRegion(ctx, g, tx, ty, k, ICE_REGION)
  } else if (ground === 'cave') {
    if (g.map.id === 'mine') {
      drawSprite(ctx, mineFloorSprite(tx, ty), x, y, 1)
      const decor = kind === 'cave-floor' ? mineFloorDecor(g.map, tx, ty) : null
      if (decor) drawSprite(ctx, decor, x, y, 1)
    } else drawSprite(ctx, 'tile-cave-floor', x, y, 1)
  } else if (ground === 'sand') {
    drawSprite(ctx, 'tile-sand', x, y, 1)
    drawGrassFringe(ctx, g, tx, ty)
    drawSandInnerCorners(ctx, g, tx, ty)
    if (nearMud(g, tx, ty)) smoothRegion(ctx, g, tx, ty, k, mudRegion(g))
  } else {
    drawSprite(ctx, hash(tx, ty) % 4 === 0 ? 'tile-grass-alt' : 'tile-grass', x, y, 1)
    drawGrassCorners(ctx, g, tx, ty)
  }
  // 물가 땅 칸: 그린 땅 위에 물·젖은 띠·모래 띠 픽셀을 덧그린다(걷기 판정과 같은 물 정도 값)
  if (ground !== 'water') {
    const bands = shoreBands(g.field, tx, ty)
    if (bands) drawShorePixels(ctx, g, tx, ty, k, bands)
  }
  // 바로 위가 바위 벽이면 벽이 바닥에 드리운 그림자
  if (!g.flat && kind !== 'cliff' && kind !== 'cave-wall' && kind !== 'cave-mouth' && kind !== 'falls' && isRockWall(tileAt(g.map, tx, ty - 1))) drawSprite(ctx, 'rock-shadow', x, y, 1)

  const tall = tallOf(g.map)[kind]
  // 돛대는 갑판 위에 선다
  if (kind === 'mast') drawSprite(ctx, 'deck-plank', x, y, 1)
  // 땅만 그린 장: 서 있는 것(나무·바위·작업대·꾸미기)은 drawWorldRot이 세워 그린다
  if (g.flat && (tall || kind === 'rock' || kind === 'bench' || kind === 'deco' || kind === 'fence')) return
  if (tall) {
    // 숲에서 오늘 벤 벌목 나무는 그루터기(나무 윗부분도 그리지 않는다)
    if (kind === 'tree' && g.stumps.has(`${tx},${ty}`)) drawSprite(ctx, 'node-stump', x, y, 1)
    else drawSpritePart(ctx, tall, x, y - TILE, TREE_BOTTOM)
  } else if (kind === 'rock') {
    // 내 섬 자원 바위: 밝은 채석 바위·짙은 철광 바위(일반 바위 그림 대신)
    const node = nodeAt(g.map, tx, ty)
    if (node) {
      drawSprite(ctx, ROCK_SPRITE[node.kind as ObjKind] ?? 'node-stone', x, y, 1)
      // 곡괭이로 깎인 물체(남은 내구도 < 최대)는 금을 덧그린다
      const max = OBJ_HP[node.kind as ObjKind]
      if (node.hp !== undefined && max !== undefined && node.hp < max) drawSprite(ctx, 'node-crack', x, y, 1)
    }
    // 폐광의 나온 사다리·구멍 칸(못 걷는 'o' 칸): 바닥만 그리고 사다리는 drawMineFixtures가 덧그린다
    else if (g.map.id === 'mine' && isMineExitTile(g.map, tx, ty)) { /* 바닥만 */ }
    else if (ground === 'water') drawSprite(ctx, 'rock', x + 1, y + 4, 1)
    else drawSprite(ctx, ground === 'snow' ? 'tile-rock-snow' : 'tile-rock', x, y, 1)
  } else if (kind === 'bench') drawSprite(ctx, 'workbench', x, y, 1)
  else if (kind === 'deco') {
    const prop = propAt(g.map, tx, ty)
    if (prop && !standsUp(prop)) drawSprite(ctx, prop.sprite, x, y, 1)
  }
  else if (kind === 'fence') drawFence(ctx, g, tx, ty)
  else if (kind === 'pier') drawSprite(ctx, 'pier-plank', x, y, 1)
  else if (kind === 'bridge') drawSprite(ctx, 'bridge-plank', x, y, 1)
  else if (kind === 'dock') drawSprite(ctx, 'dock-plank', x, y, 1)
  else if (kind === 'boardwalk') drawSprite(ctx, boardwalkVertical(g.map, tx, ty) ? 'boardwalk-plank-v' : 'boardwalk-plank', x, y, 1)
  else if (kind === 'deck') {
    drawSprite(ctx, hash(tx, ty) % 3 === 0 ? 'deck-plank-b' : 'deck-plank', x, y, 1)
    const up = tileAt(g.map, tx, ty - 1)
    if (!g.flat && (up === 'water' || up === 'deep')) drawSprite(ctx, 'deck-rail', x, y, 1)
  }
  else if (kind === 'hull' && !g.flat) drawSprite(ctx, hullSide(g.map, tx, ty) ? 'tile-hull-v' : 'tile-hull', x, y, 1)
}

const isRockWall = (k: TileKind | null): boolean => k === 'cliff' || k === 'cave-wall'

/**
 * 바위 벽 칸(rockArt.ts). 절벽은 모든 칸이 앞면(높은 벼랑), 동굴·폐광 벽은 바닥 바로 위 두 칸만 앞면이고 그 뒤는 덩이 윗면.
 * 앞면: 이어지는 무늬 조각 → 맨 위 칸이면 윗턱(절벽 위가 풀이면 늘어진 풀) → 맨 아래 칸이면 밑동 그늘 → 옆이 트이면 테두리.
 * 윗면: 이어지는 무늬 조각 → 위·옆이 트이면 밝은 테두리와 바깥 틈. 걷기·판정과 무관한 그림만.
 */
function drawRockWall(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number, theme: RockTheme): void {
  const x = tx * TILE
  const y = ty * TILE
  const kindAt = (dx: number, dy: number) => tileAt(g.map, tx + dx, ty + dy)
  const cliffy = theme === 'cliff' || theme === 'snow'
  // 맵 밖은 벽으로 친다(가장자리에 테두리가 생기지 않게). 절벽 속 동굴 입구도 절벽으로 친다
  const wall = (dx: number, dy: number) => {
    const k = kindAt(dx, dy)
    if (k === null) return true
    return cliffy ? k === 'cliff' || k === 'cave-mouth' : k === 'cave-wall'
  }
  const sx = ((tx % 8) + 8) % 8
  const edge = ROCK_EDGE[theme]
  // 땅만 그린 장(돌려 보는 시점): 벽은 drawWorldRot이 블록으로 세우므로 여기서는 윗면 무늬와 바깥 테두리만
  if (g.flat) {
    drawSprite(ctx, `rocktop-${theme}-${sx}-${((ty % 2) + 2) % 2}`, x, y, 1)
    if (!wall(0, -1)) rect(ctx, x, y, TILE, 1, edge.dark)
    if (!wall(0, 1)) rect(ctx, x, y + TILE - 1, TILE, 1, edge.dark)
    if (!wall(-1, 0)) rect(ctx, x, y, 1, TILE, edge.dark)
    if (!wall(1, 0)) rect(ctx, x + TILE - 1, y, 1, TILE, edge.dark)
    return
  }
  const openBelow = !wall(0, 1)
  const face = cliffy || openBelow || !wall(0, 2)
  if (face) {
    // 동굴 벽 앞면은 두 칸 높이: 위 칸은 조각 0줄, 바닥 바로 위 칸은 1줄(무늬가 이어진다)
    const sy = cliffy ? ((ty % 2) + 2) % 2 : openBelow ? 1 : 0
    drawSprite(ctx, `rock-${theme}-${sx}-${sy}`, x, y, 1)
    // 윗턱: 위가 트인 칸, 동굴 벽은 두 칸 앞면의 위 칸에도(그 위는 덩이 윗면)
    if (kindAt(0, -1) !== null && !wall(0, -1)) {
      drawSprite(ctx, cliffy && groundAt(g, tx, ty - 1) === 'grass' ? 'rock-grass-lip' : `rock-${theme}-cap`, x, y, 1)
    } else if (!cliffy && !openBelow) drawSprite(ctx, `rock-${theme}-cap`, x, y, 1)
    if (openBelow) drawSprite(ctx, 'rock-base', x, y, 1)
    if (!wall(-1, 0)) {
      rect(ctx, x, y, 1, TILE, edge.dark)
      rect(ctx, x + 1, y, 1, TILE, edge.light)
    }
    if (!wall(1, 0)) rect(ctx, x + TILE - 1, y, 1, TILE, edge.dark)
    return
  }
  drawSprite(ctx, `rocktop-${theme}-${sx}-${((ty % 2) + 2) % 2}`, x, y, 1)
  if (!wall(0, -1)) {
    rect(ctx, x, y, TILE, 1, edge.dark)
    rect(ctx, x, y + 1, TILE, 1, edge.top)
  }
  if (!wall(-1, 0)) {
    rect(ctx, x, y, 1, TILE, edge.dark)
    rect(ctx, x + 1, y, 1, TILE, edge.top)
  }
  if (!wall(1, 0)) {
    rect(ctx, x + TILE - 1, y, 1, TILE, edge.dark)
    rect(ctx, x + TILE - 2, y, 1, TILE, edge.top)
  }
}

/** 얼음판 가장자리(얼음이 아닌 쪽 변)에 짙은 테 1px와 그 안쪽 빛 1px: 눈밭과 얼음판의 경계가 보이게 */
function drawIceRim(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const x = tx * TILE
  const y = ty * TILE
  const edge = (dx: number, dy: number) => tileAt(g.map, tx + dx, ty + dy) !== 'ice'
  if (edge(0, -1)) {
    rect(ctx, x, y, TILE, 1, C.iceRim)
    rect(ctx, x, y + 1, TILE, 1, C.iceShine)
  }
  if (edge(0, 1)) rect(ctx, x, y + TILE - 1, TILE, 1, C.iceRim)
  if (edge(-1, 0)) rect(ctx, x, y, 1, TILE, C.iceRim)
  if (edge(1, 0)) rect(ctx, x + TILE - 1, y, 1, TILE, C.iceRim)
}

/** 물 칸 가장자리에 눈이 닿으면 눈 턱과 그늘. 온천 둘레가 눈에 파묻혀 보이게 */
function drawSnowEdges(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const x = tx * TILE
  const y = ty * TILE
  const snow = (dx: number, dy: number) => groundAt(g, tx + dx, ty + dy) === 'snow'
  // 위쪽은 물 위로 내민 눈 턱과 그늘, 나머지 변은 눈 1px + 돌 테 1px
  if (snow(0, -1)) {
    rect(ctx, x, y, TILE, 2, C.snowLip)
    rect(ctx, x, y + 2, TILE, 1, C.snowShade)
  }
  if (snow(0, 1)) {
    rect(ctx, x, y + TILE - 2, TILE, 1, C.snowShade)
    rect(ctx, x, y + TILE - 1, TILE, 1, C.snowLip)
  }
  if (snow(-1, 0)) {
    rect(ctx, x, y, 1, TILE, C.snowLip)
    rect(ctx, x + 1, y, 1, TILE, C.snowShade)
  }
  if (snow(1, 0)) {
    rect(ctx, x + TILE - 1, y, 1, TILE, C.snowLip)
    rect(ctx, x + TILE - 2, y, 1, TILE, C.snowShade)
  }
}

/**
 * 늪물 칸 가장자리에 풀이 닿으면 물가 풀(사초) 띠: 칸마다 고정된 들쭉날쭉 2~4px, 풀색에서 늪색으로 한 단계 어둡게.
 * 늪지 풀밭 섬이 늪 위에 네모로 떠 보이지 않게 물가를 부드럽게 잇는다.
 */
function drawSedgeFringe(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const x = tx * TILE
  const y = ty * TILE
  const grass = (dx: number, dy: number) => groundAt(g, tx + dx, ty + dy) === 'grass'
  const up = grass(0, -1)
  const down = grass(0, 1)
  const left = grass(-1, 0)
  const right = grass(1, 0)
  for (let i = 0; i < TILE; i++) {
    const d = (a: number, b: number) => 2 + (hash(a, b) % 3)
    if (up) {
      const n = d(x + i, y)
      rect(ctx, x + i, y, 1, n - 1, C.sedge)
      rect(ctx, x + i, y + n - 1, 1, 1, C.sedgeDark)
    }
    if (down) {
      const n = d(x + i, y + TILE)
      rect(ctx, x + i, y + TILE - n + 1, 1, n - 1, C.sedge)
      rect(ctx, x + i, y + TILE - n, 1, 1, C.sedgeDark)
    }
    if (left) {
      const n = d(x, y + i)
      rect(ctx, x, y + i, n - 1, 1, C.sedge)
      rect(ctx, x + n - 1, y + i, 1, 1, C.sedgeDark)
    }
    if (right) {
      const n = d(x + TILE, y + i)
      rect(ctx, x + TILE - n + 1, y + i, n - 1, 1, C.sedge)
      rect(ctx, x + TILE - n, y + i, 1, 1, C.sedgeDark)
    }
  }
  // 대각선으로만 풀이 닿는 모서리: 작은 풀 덩이
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (!grass(dx, dy) || grass(dx, 0) || grass(0, dy)) continue
    rect(ctx, dx < 0 ? x : x + TILE - 3, dy < 0 ? y : y + TILE - 3, 3, 3, C.sedge)
  }
}

/** 선체 옆판: 왼쪽이나 오른쪽이 갑판이면 세로 판자(배 옆면), 아니면(뱃머리·선미, 위·아래가 갑판) 가로 그림 */
function hullSide(map: MapDef, tx: number, ty: number): boolean {
  const deck = (dx: number) => {
    const k = tileAt(map, tx + dx, ty)
    return k === 'deck' || k === 'mast'
  }
  return deck(-1) || deck(1)
}

const isShip = (k: TileKind | null): boolean => k === 'deck' || k === 'hull' || k === 'mast'

/** 난파선 둘레 물 칸(shipArt.ts): 바로 위가 배면 뱃전 앞면(3/4 시점의 선체 옆구리·갑판 구멍의 두께), 옆이 배면 그늘과 거품 */
function drawHullWater(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const x = tx * TILE
  const y = ty * TILE
  if (isShip(tileAt(g.map, tx - 1, ty))) drawSprite(ctx, 'hull-wash-l', x, y, 1)
  if (isShip(tileAt(g.map, tx + 1, ty))) drawSprite(ctx, 'hull-wash-r', x, y, 1)
  if (isShip(tileAt(g.map, tx, ty - 1))) drawSprite(ctx, 'hull-face', x, y, 1)
}

/** 위아래로만 데크가 이어지는 칸(세로 데크 그림). 갈림길·가로 데크·외톨이는 가로 그림 */
function boardwalkVertical(map: MapDef, tx: number, ty: number): boolean {
  const bw = (dx: number, dy: number) => tileAt(map, tx + dx, ty + dy) === 'boardwalk'
  return (bw(0, -1) || bw(0, 1)) && !bw(-1, 0) && !bw(1, 0)
}

/**
 * 수렁 가장자리: 수렁이 아닌 쪽 변에 늪물 띠(칸마다 고정된 들쭉날쭉 1~3px)와 진흙 테두리, 두 변이 열린 모서리는 둥글게 깎는다.
 * 네모난 웅덩이가 아니라 늪에 고인 검은 물처럼 보이게. 정적 레이어라 매 프레임 비용 없음.
 */
function drawBogRim(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const x = tx * TILE
  const y = ty * TILE
  const open = (dx: number, dy: number) => tileAt(g.map, tx + dx, ty + dy) !== 'bog'
  const up = open(0, -1)
  const down = open(0, 1)
  const left = open(-1, 0)
  const right = open(1, 0)
  for (let i = 0; i < TILE; i++) {
    const d = (a: number, b: number) => 1 + (hash(a, b) % 3)
    if (up) {
      const n = d(x + i, y)
      rect(ctx, x + i, y, 1, n, C.bogRim)
      rect(ctx, x + i, y + n, 1, 1, C.bogEdge)
    }
    if (down) {
      const n = d(x + i, y + TILE)
      rect(ctx, x + i, y + TILE - n, 1, n, C.bogRim)
      rect(ctx, x + i, y + TILE - n - 1, 1, 1, C.bogEdge)
    }
    if (left) {
      const n = d(x, y + i)
      rect(ctx, x, y + i, n, 1, C.bogRim)
      rect(ctx, x + n, y + i, 1, 1, C.bogEdge)
    }
    if (right) {
      const n = d(x + TILE, y + i)
      rect(ctx, x + TILE - n, y + i, n, 1, C.bogRim)
      rect(ctx, x + TILE - n - 1, y + i, 1, 1, C.bogEdge)
    }
  }
  // 둥근 모서리: 두 변이 열린 모서리를 계단 모양(반지름 약 7px)으로 늪물로 채운다
  const steps = [7, 5, 4, 3, 2, 1, 1]
  const corner = (cx: number, cy: number, sx: number, sy: number) => {
    steps.forEach((w, r) => {
      const yy = cy + sy * r - (sy < 0 ? 1 : 0)
      rect(ctx, sx > 0 ? cx : cx - w, yy, w, 1, C.bogRim)
    })
  }
  if (up && left) corner(x, y, 1, 1)
  if (up && right) corner(x + TILE, y, -1, 1)
  if (down && left) corner(x, y + TILE, 1, -1)
  if (down && right) corner(x + TILE, y + TILE, -1, -1)
  // 안쪽 모서리(두 변은 수렁인데 대각선만 늪): 진흙 점 두 개로 꺾인 물가를 잇는다
  const diag = (dx: number, dy: number) => !open(dx, 0) && !open(0, dy) && open(dx, dy)
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (!diag(dx, dy)) continue
    const cx = dx < 0 ? x : x + TILE - 2
    const cy = dy < 0 ? y : y + TILE - 2
    rect(ctx, cx, cy, 2, 2, C.bogRim)
    rect(ctx, dx < 0 ? cx + 2 : cx - 1, cy, 1, 2, C.bogEdge)
  }
}

/** 부두 칸 바깥으로 삐져나오는 것: 그늘, 기둥, 끝 옆면, 외곽선 */
function drawPierExtras(ctx: CanvasRenderingContext2D, g: MapGfx, tx: number, ty: number): void {
  const x = tx * TILE
  const y = ty * TILE
  const above = tileAt(g.map, tx, ty - 1) === 'pier'
  const end = tileAt(g.map, tx, ty + 1) !== 'pier'
  let fromEnd = 0
  while (tileAt(g.map, tx, ty + fromEnd + 1) === 'pier') fromEnd++
  const face = end ? 4 : 0
  // 물 위로 드리우는 그늘(오른쪽·아래)
  rect(ctx, x + TILE, y, 3, TILE + face, C.pierShadow)
  if (end) rect(ctx, x + 2, y + TILE + face, TILE + 1, 3, C.pierShadow)
  // 기둥은 끝에서부터 두 칸마다, 모래에 닿는 첫 칸은 빼고
  if (above && fromEnd % 2 === 0) {
    drawSprite(ctx, 'pier-post', x - 8, y + 4, 1)
    drawSprite(ctx, 'pier-post', x + TILE, y + 4, 1)
  }
  if (end) {
    rect(ctx, x, y + TILE, TILE, face, C.pierFace)
    rect(ctx, x, y + TILE + face - 1, TILE, 1, C.pierFaceDark)
  }
  rect(ctx, x - 1, y, 1, TILE + face, C.outline)
  rect(ctx, x + TILE, y, 1, TILE + face, C.outline)
}

/** 움직이지 않는 맵(물 k번 장)을 타일 범위 [tx0..tx1]×[ty0..ty1]만큼 월드 좌표로 그린다. */
function drawStatic(ctx: CanvasRenderingContext2D, g: MapGfx, k: number, tx0: number, ty0: number, tx1: number, ty1: number): void {
  const { map } = g
  // 실내 배경 맵(마을회관): 칸 그림 대신 큰 그림 한 장
  if (map.backdrop) {
    drawSprite(ctx, map.backdrop, 0, 0, 1)
    return
  }
  const x0 = Math.max(0, tx0)
  const y0 = Math.max(0, ty0)
  const x1 = Math.min(map.w - 1, tx1)
  const y1 = Math.min(map.h - 1, ty1)
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) drawTile(ctx, g, tx, ty, k)
  if (g.flat) drawShipDeck(ctx, map, k)
  // 돌려 보는 시점: 부두·선착장 판자를 붙은 땅 칸으로 반 칸 더 깐다(둥글게 깎인 물가와 판자 끝 사이에 물 틈이 보이지 않게)
  if (g.flat) {
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const kind = tileAt(map, tx, ty)
        if (kind !== 'pier' && kind !== 'dock') continue
        const name = kind === 'pier' ? 'pier-plank' : 'dock-plank'
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nk = tileAt(map, tx + dx, ty + dy)
          if (nk === null || nk === 'pier' || nk === 'dock' || !isWalkable(map, tx + dx, ty + dy, ALL_AREAS_OPEN)) continue
          const H = TILE / 2
          // 판자 무늬를 이어 붙이도록 같은 그림의 반쪽을 옆 칸 안쪽에 그린다
          const part = dx > 0 ? { row0: 0, row1: TILE, col0: 0, col1: H } : dx < 0 ? { row0: 0, row1: TILE, col0: H, col1: TILE }
            : dy > 0 ? { row0: 0, row1: H, col0: 0, col1: TILE } : { row0: H, row1: TILE, col0: 0, col1: TILE }
          drawSpritePart(ctx, name, (tx + dx) * TILE, (ty + dy) * TILE, part)
        }
      }
    }
  }
  // 부두 꾸밈은 옆·아래 칸으로 삐져나오므로 한 칸 넓게 본다
  for (let ty = Math.max(0, y0 - 1); ty <= Math.min(map.h - 1, y1 + 1); ty++) {
    for (let tx = Math.max(0, x0 - 1); tx <= Math.min(map.w - 1, x1 + 1); tx++) {
      // 돌려 보는 시점(땅만 그린 장)은 기둥·옆면을 drawPierSkirts가 입체로 그린다
      if (tileAt(map, tx, ty) === 'pier' && !g.flat) drawPierExtras(ctx, g, tx, ty)
    }
  }
  // 건물 외관(마을회관·텐트): 건물 사각형 왼쪽 아래에 맞춰(위로는 사각형을 넘을 수 있다)
  const b = map.building
  const art = SPRITES[map.buildingSprite]
  if (b && art && !g.flat) {
    const right = b.tx + b.w - 1
    const bottom = b.ty + b.h - 1
    if (b.tx <= x1 && right >= x0 && b.ty <= y1 && bottom >= y0) {
      drawSprite(ctx, map.buildingSprite, b.tx * TILE, (b.ty + b.h) * TILE - art.h, 1)
    }
  }
}

/**
 * 맵 캐시: 한 번에 맵 하나만 가진다(map.id가 바뀌면 이전 것을 버린다).
 * gfx는 계산해 둔 땅, frames는 물 타일 두 장 각각에 맞춘 맵 전체를 오프스크린 캔버스에 한 번 그려 둔 것이다.
 * 맵을 바꾼 프레임에는 0번 장만 만들고 1번 장은 다음 프레임에 만든다(한 프레임에 큰 맵 둘을 그리면 멈칫한다).
 * 1번 장이 생길 때까지는 0번 장을 두 물 모양에 모두 쓴다.
 * 오프스크린 2D 컨텍스트를 못 얻으면(jsdom 등) frames 없이 매 프레임 보이는 타일만 직접 그린다.
 */
type Cache = { gfx: MapGfx; frames: HTMLCanvasElement[] | null }
let cache: Cache | null = null
/** 돌려 보는 맵의 땅만 그린 캐시(따로 둔다: 편집으로 돌아가면 보통 캐시를 쓴다) */
let flatCache: Cache | null = null

function renderFrame(g: MapGfx, k: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = g.map.w * TILE
  c.height = g.map.h * TILE
  const cx = c.getContext('2d')
  if (!cx) {
    c.width = c.height = 0
    return null
  }
  cx.imageSmoothingEnabled = false
  drawStatic(cx, g, k, 0, 0, g.map.w - 1, g.map.h - 1)
  return c
}

/** 버리는 캔버스의 픽셀 메모리를 바로 돌려준다(iOS는 가비지 컬렉션을 기다려 주지 않는다) */
function disposeCache(c: Cache | null): void {
  for (const f of c?.frames ?? []) f.width = f.height = 0
}

/** 맵 캐시를 놓아 준다(게임 화면을 떠날 때). 다음 그리기에서 다시 만든다. */
export function releaseSceneCache(): void {
  disposeCache(cache)
  cache = null
  disposeCache(flatCache)
  flatCache = null
  if (fogCache) fogCache.canvas.width = fogCache.canvas.height = 0
  fogCache = null
  pruneNeighbourCaches([])
}

/** 이웃 맵(돌려 보는 시점에서 맵 끝 너머) 땅 캐시: 지금 맵 캐시와 따로 맵마다 하나(물결 두 장) */
const nbCaches = new Map<string, Cache>()
function neighbourCache(map: MapDef): Cache {
  let c = nbCaches.get(map.id)
  if (!c || c.gfx.map !== map) {
    disposeCache(c ?? null)
    const gfx: MapGfx = { map, ground: computeGround(map, 'high'), tide: 'high', field: shoreField(map, 'high'), stumps: stumpSet(map), flat: true }
    const first = renderFrame(gfx, 0)
    c = { gfx, frames: first ? [first] : null }
    nbCaches.set(map.id, c)
  } else if (c.frames && c.frames.length < 2) {
    const second = renderFrame(c.gfx, 1)
    if (second) c.frames.push(second)
  }
  return c
}
/** 지금 이웃이 아닌 맵의 캐시를 놓아 준다 */
function pruneNeighbourCaches(keep: readonly string[]): void {
  for (const [id, c] of nbCaches) {
    if (keep.includes(id)) continue
    disposeCache(c)
    nbCaches.delete(id)
  }
}

/**
 * 물때 맵은 물때마다 따로 만든다(바뀔 때 한 번 — 실제 4~8분에 한 번, 동시에 하나만 가진다).
 * 물때 없는 맵은 늘 'high'로 본다(진흙이 없으니 그림은 같다).
 */
function mapCache(map: MapDef, tide: Tide = 'high', flat = false): Cache {
  const t: Tide = map.tidal ? tide : 'high'
  let c = flat ? flatCache : cache
  if (!c || c.gfx.map.id !== map.id || c.gfx.map !== map || c.gfx.tide !== t) {
    disposeCache(c)
    const gfx: MapGfx = { map, ground: computeGround(map, t), tide: t, field: shoreField(map, t), stumps: stumpSet(map), flat }
    const first = renderFrame(gfx, 0)
    c = { gfx, frames: first ? [first] : null }
  } else if (c.frames && c.frames.length < 2) {
    const second = renderFrame(c.gfx, 1)
    if (second) c.frames.push(second)
    else {
      disposeCache(c)
      c.frames = null
    }
  }
  if (flat) flatCache = c
  else cache = c
  return c
}

// ── 캐릭터 ──────────────────────────────────────────────────────

/** 미니게임 HUD를 둘 쪽: 캐릭터가 화면 왼쪽 절반이면 오른쪽 */
export function hudSide(playerScreenX: number, w: number): 'left' | 'right' {
  return playerScreenX < w / 2 ? 'right' : 'left'
}

/**
 * HUD 자리(화면 좌표). track은 싸움 트랙 + 진행 게이지의 바깥 상자(외곽선 포함)로 hudSide 쪽 가장자리,
 * clock은 시계 판으로 트랙 반대쪽 위, hudTop 아래. 둘은 좌우로 갈라 놓아 겹치지 않는다.
 */
export function hudLayout(playerScreenX: number, w: number, h: number, hudTop: number): { track: Box; clock: Box } {
  const side = hudSide(playerScreenX, w)
  const trackH = Math.min(TRACK_MAX_H, h - 2 * HUD_MARGIN)
  const tx = side === 'right' ? w - HUD_MARGIN - HUD_W : HUD_MARGIN
  const ty = Math.round((h - trackH) / 2)
  const cx = side === 'right' ? CLOCK_MARGIN : w - CLOCK_MARGIN - CLOCK_W
  const cy = Math.min(h - CLOCK_H, Math.max(0, Math.round(hudTop)) + CLOCK_MARGIN)
  return {
    track: { x: tx - 1, y: ty - 1, w: HUD_W + 2, h: trackH + 2 },
    clock: { x: cx, y: cy, w: CLOCK_W, h: CLOCK_H },
  }
}

type Pose = { name: string; flipX: boolean }
type PoseDir = { dir: 'down' | 'up' | 'side' | 'dr' | 'ur'; flipX: boolean }

/** 화면 8방향(screenDir8) → 그림 방향. 왼쪽 셋은 오른쪽 그림을 뒤집는다 */
const DIR8: readonly PoseDir[] = [
  { dir: 'side', flipX: false }, { dir: 'dr', flipX: false }, { dir: 'down', flipX: false }, { dir: 'dr', flipX: true },
  { dir: 'side', flipX: true }, { dir: 'ur', flipX: true }, { dir: 'up', flipX: false }, { dir: 'ur', flipX: false },
]

/** pd: 돌려 보는 시점의 8방향 그림 방향(없으면 바라보는 쪽 네 방향) */
function poseFor(phase: Phase, p: Pick<Player, 'facing' | 'moving' | 'walkMs'>, swingMs: number | null = null, pd?: PoseDir): Pose {
  const dir = pd?.dir ?? (p.facing === 'left' || p.facing === 'right' ? 'side' : p.facing)
  const flipX = pd ? pd.flipX : p.facing === 'left'
  const suffix = dir === 'down' ? '' : `-${dir}`
  if (phase === 'charging' || phase === 'waiting' || phase === 'bite') return { name: `player-cast${suffix}`, flipX }
  if (phase === 'fighting') return { name: `player-reel${suffix}`, flipX }
  if (p.moving) return { name: `player-walk-${dir}-${Math.floor(p.walkMs / WALK_FRAME_MS) % 2}`, flipX }
  const swing = swingPhase(swingMs ?? -1)
  if (swing === 'raise') return { name: `player-cast${suffix}`, flipX }
  if (swing === 'strike') return { name: `player-reel${suffix}`, flipX }
  return { name: `player-idle-${dir}`, flipX }
}

function rodTip(pose: Pose, x: number, y: number): [number, number] | null {
  const tip = ROD_TIP[pose.name]
  if (!tip) return null
  return [x + (pose.flipX ? PLAYER_W - 1 - tip[0] : tip[0]), y + tip[1]]
}

// ── HUD ─────────────────────────────────────────────────────────

function drawGauge(ctx: CanvasRenderingContext2D, gauge: number, cx: number, top: number, w: number, h: number): void {
  const x = Math.min(w - GAUGE_W - 2, Math.max(2, Math.round(cx - GAUGE_W / 2)))
  const y = Math.min(h - 8, Math.max(2, top - 10))
  rect(ctx, x - 1, y - 1, GAUGE_W + 2, 7, C.outline)
  rect(ctx, x, y, GAUGE_W, 5, C.gaugeBg)
  const g = Math.min(1, Math.max(0, gauge))
  const fill = Math.round(g * GAUGE_W)
  const color = g < 0.5 ? C.gaugeLow : g < 0.85 ? C.gaugeMid : C.gaugeHigh
  if (fill > 0) {
    rect(ctx, x, y, fill, 5, color)
    rect(ctx, x, y, fill, 1, C.gaugeShine)
  }
  // 눈금 4칸
  for (let i = 1; i < 4; i++) rect(ctx, x + Math.round((GAUGE_W * i) / 4), y + 3, 1, 2, C.outline)
}

/** box: hudLayout의 track(외곽선 포함 바깥 상자) */
function drawTrack(ctx: CanvasRenderingContext2D, bar: Bar, params: BarParams, tMs: number, box: Box): void {
  const tx = box.x + 1
  const ty = box.y + 1
  const trackH = box.h - 2
  const inner = { x: tx + 3, y: ty + 3, w: TRACK_W - 6, h: trackH - 6 }
  const meterX = tx + TRACK_W + METER_GAP

  // 틀. 신화 용솟음 동안은 테두리가 깜박인다
  const surging = params.behavior === 'surge' && surgePhase(bar.t) === 'surge'
  rect(ctx, tx - 1, ty - 1, TRACK_W + 2, trackH + 2, surging && Math.floor(tMs / 120) % 2 === 0 ? C.surgeEdge : C.outline)
  rect(ctx, tx, ty, TRACK_W, trackH, C.trackWood)
  rect(ctx, tx, ty, TRACK_W, 1, C.trackWoodLight)
  rect(ctx, tx, ty, 1, trackH, C.trackWoodLight)
  rect(ctx, inner.x - 1, inner.y - 1, inner.w + 2, inner.h + 2, C.outline)
  rect(ctx, inner.x, inner.y, inner.w, inner.h, C.trackInner)
  for (let y = inner.y + 6; y < inner.y + inner.h; y += 12) rect(ctx, inner.x + 2, y, inner.w - 4, 1, C.trackInnerLine)

  // 바: 위치 0 = 트랙 아래
  const barH = Math.max(4, Math.round(effectiveBarSize(params, bar.t) * inner.h))
  const barTop = Math.round(inner.y + (1 - bar.barPos) * inner.h - barH / 2)
  const top = Math.max(inner.y, Math.min(inner.y + inner.h - barH, barTop))
  rect(ctx, inner.x, top, inner.w, barH, C.bar)
  rect(ctx, inner.x, top, inner.w, 1, C.barLight)
  rect(ctx, inner.x, top + barH - 1, inner.w, 1, C.barDark)

  // 물고기 아이콘은 바 위에 그려 겹쳐도 보이게. 살짝 좌우로 꿈틀댄다
  const fish = SPRITES['track-fish']
  const wiggle = Math.floor(tMs / 150) % 2
  const fy = Math.round(inner.y + (1 - bar.fishPos) * inner.h - fish.h / 2)
  const fyc = Math.max(inner.y - 1, Math.min(inner.y + inner.h - fish.h + 1, fy))
  drawSprite(ctx, 'track-fish', inner.x + Math.floor((inner.w - fish.w) / 2) + wiggle, fyc, 1)

  // 진행 게이지(트랙 옆, 아래에서 차오름)
  rect(ctx, meterX - 1, ty - 1, METER_W + 2, trackH + 2, C.outline)
  rect(ctx, meterX, ty, METER_W, trackH, C.gaugeBg)
  const p = Math.min(1, Math.max(0, bar.progress))
  const ph = Math.round(p * trackH)
  const pc = p < 0.3 ? C.progLow : p < 0.65 ? C.progMid : C.progHigh
  if (ph > 0) {
    rect(ctx, meterX, ty + trackH - ph, METER_W, ph, pc)
    rect(ctx, meterX, ty + trackH - ph, 1, ph, C.gaugeShine)
  }
}

/**
 * 캐릭터 머리 위(화면 좌표, 캔버스 안으로 당김): 잡은 물고기를 2배로 들어 보이거나,
 * 놓친 물고기 그림자가 물보라 속으로 사라진다. 화면 가운데 위는 HTML 결과 알림 자리라 피한다.
 * cx = 캐릭터 가운데 x, top = 캐릭터 그림 위 끝 y.
 */
function drawOutcome(ctx: CanvasRenderingContext2D, s: WorldScene, cx: number, top: number, w: number): void {
  const t = s.tMs
  const inX = (x: number, sw: number) => Math.max(0, Math.min(w - sw, x))
  // 자랑으로 다른 물고기를 들었으면 그 물고기만 보인다(같은 자리에 겹치지 않게)
  if (s.phase === 'caught' && !s.holding && s.caughtSpecies && SPRITES[`fish-${s.caughtSpecies}`]) {
    const fish = SPRITES[`fish-${s.caughtSpecies}`]
    const fx = inX(cx - fish.w, fish.w * 2)
    const fy = Math.max(0, top - fish.h * 2 - 2 - (Math.floor(t / 400) % 2))
    drawSprite(ctx, `fish-${s.caughtSpecies}`, fx, fy, 2, { shiny: s.caughtShiny })
    const blink = Math.floor(t / 250) % 2
    drawSprite(ctx, 'sparkle', fx - 6, fy + (blink ? 2 : 8), 1)
    drawSprite(ctx, 'sparkle', fx + fish.w * 2 + 1, fy + (blink ? 10 : 4), 1)
    if (blink) drawSprite(ctx, 'sparkle', fx + fish.w - 2, fy - 4, 1)
  } else if (s.phase === 'lost') {
    const shadow = SPRITES['fish-shadow']
    const drift = Math.floor((t % 1200) / 300)
    const sx = inX(cx - shadow.w + drift * 2, shadow.w * 2)
    const sy = Math.max(4, top - shadow.h * 2 - 4)
    drawSprite(ctx, 'fish-shadow', sx, sy, 2)
    drawSprite(ctx, 'splash', sx - 4, sy - 4 + (Math.floor(t / 150) % 2), 1)
  }
}

/** 그 맵에서 보이는 날씨: 늘 눈 맵(산정 호수)에서는 가랑비·비가 눈, 폭우가 눈보라로 보인다 */
export function shownWeather(w: Weather, snowy: boolean): Weather {
  if (!snowy) return w
  return w === 'drizzle' || w === 'rain' ? 'snow' : w === 'downpour' ? 'blizzard' : w
}

/** 내리는 것 한 종류: 개수 배율, 속도(px/ms), 줄 길이, 옆으로 흐르는 비율(세로 1px당) */
type Fall = { snow: boolean; count: number; speed: number; len: number; slant: number }
const FALLS: Partial<Record<Weather, Fall>> = {
  drizzle: { snow: false, count: 0.4, speed: 0.22, len: 2, slant: 0.06 },
  rain: { snow: false, count: 1, speed: RAIN_SPEED, len: 3, slant: 0.1 },
  downpour: { snow: false, count: 2.4, speed: 0.42, len: 5, slant: 0.16 },
  thunder: { snow: false, count: 2.4, speed: 0.42, len: 5, slant: 0.16 },
  snow: { snow: true, count: 1, speed: SNOW_SPEED, len: 2, slant: 0 },
  blizzard: { snow: true, count: 2.6, speed: 0.09, len: 2, slant: 1.6 },
}

/** 비·눈: tMs로만 정해지는 위치라 같은 시각이면 같은 그림. 날씨마다 개수·속도·기울기가 다르다(FALLS) */
function drawPrecipitation(ctx: CanvasRenderingContext2D, cond: Conditions, tMs: number, w: number, h: number, snowy = false): void {
  // v51 세이브 조건의 겨울 'rain'은 눈으로(isSnow)
  const shown = isSnow(cond) && cond.weather === 'rain' ? 'snow' : shownWeather(cond.weather, snowy)
  const fall = FALLS[shown]
  if (!fall) return
  const base = fall.snow ? SNOW_COUNT : RAIN_COUNT
  const count = Math.round(base * fall.count)
  ctx.fillStyle = fall.snow ? C.snow : C.rain
  for (let i = 0; i < count; i++) {
    const x0 = hash(i, 1) % w
    const y0 = hash(i, 2) % h
    const v = 0.8 + (hash(i, 3) % 5) / 10
    const y = (y0 + tMs * fall.speed * v) % h
    if (fall.snow) {
      // 눈보라는 옆으로 크게 날린다(가로도 화면에서 돈다)
      const drift = fall.slant ? (tMs * fall.speed * v * fall.slant) % w : 0
      const x = (x0 + drift + Math.sin(tMs / 700 + i) * 3 + w) % w
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2)
    } else {
      ctx.fillRect(Math.round(x0 - y * fall.slant), Math.round(y), 1, fall.len)
    }
  }
}

/** 흐림: 화면 전체를 살짝 어둡게. 화면에 붙은 타원 그림자는 캐릭터를 따라다니는 것처럼 보여 뺐다(2026-12-20) */
function drawCloudShade(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = `rgba(${C.cloudShade}, 0.08)`
  ctx.fillRect(0, 0, w, h)
}

/** 안개·눈보라의 흰 막. 안개는 옆으로 흐르는 옅은 덩이(가장자리가 흐린 타원)를 함께 */
const FOG_PUFFS = 5
function drawMist(ctx: CanvasRenderingContext2D, weather: Weather, tMs: number, w: number, h: number): void {
  const fog = weather === 'fog'
  ctx.fillStyle = `rgba(${C.mist}, ${fog ? 0.2 : 0.16})`
  ctx.fillRect(0, 0, w, h)
  if (!fog) return
  for (let i = 0; i < FOG_PUFFS; i++) {
    const rx = w * (0.35 + (hash(i, 21) % 20) / 100)
    const ry = 26 + (hash(i, 24) % 22)
    const span = w + rx * 2
    const x = ((tMs * 0.01 * (1 + i * 0.3) + (hash(i, 23) % span)) % span) - rx
    const y = (hash(i, 22) % h) + Math.sin(tMs / 5000 + i) * 6
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(rx / ry, 1)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry)
    g.addColorStop(0, `rgba(${C.mist}, 0.16)`)
    g.addColorStop(1, `rgba(${C.mist}, 0)`)
    ctx.fillStyle = g
    ctx.fillRect(-ry, -ry, ry * 2, ry * 2)
    ctx.restore()
  }
}

/** 궂은 날(폭우·뇌우)은 화면을 조금 어둡게 */
function drawStormDim(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = `rgba(${C.storm}, 0.18)`
  ctx.fillRect(0, 0, w, h)
}

/** 번개(뇌우): 6~13초마다 한 번 번쩍. tMs로만 정해진다 */
const FLASH_MS = 160
export function lightningAlpha(tMs: number): number {
  const slot = Math.floor(tMs / 6500)
  const at = slot * 6500 + (hash(slot, 31) % 6500)
  const dt = tMs - at
  if (dt < 0 || dt >= FLASH_MS) return 0
  // 두 번 번쩍(처음 강하게, 잠깐 쉬고 약하게)
  return dt < 60 ? 0.55 : dt < 90 ? 0 : 0.3 * (1 - (dt - 90) / (FLASH_MS - 90))
}
function drawLightning(ctx: CanvasRenderingContext2D, tMs: number, w: number, h: number): void {
  const a = lightningAlpha(tMs)
  if (a <= 0) return
  ctx.fillStyle = `rgba(${C.flash}, ${a})`
  ctx.fillRect(0, 0, w, h)
}

/** 무지개: 화면 위쪽에 걸친 반투명 띠 여섯 줄 */
function drawRainbow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const band = Math.max(2, Math.round(Math.min(w, h) / 60))
  const r0 = Math.round(Math.max(w, h) * 0.62)
  const cx = Math.round(w * 0.62)
  const cy = Math.round(h * 0.2) + r0
  ctx.save()
  ctx.globalAlpha = 0.3
  ctx.lineWidth = band
  C.rainbow.forEach((color, i) => {
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.arc(cx, cy, r0 - i * band, Math.PI * 1.08, Math.PI * 1.92)
    ctx.stroke()
  })
  ctx.restore()
}

/** 바깥 맵의 날씨 덧그림(밤 색조 전). 비·눈 위에 어둠·막을 겹친다. 번개는 밤에도 밝게 밤 색조 뒤에 따로(drawOverlay) */
function drawWeather(ctx: CanvasRenderingContext2D, cond: Conditions, tMs: number, w: number, h: number, snowy: boolean, spatial = false): void {
  const shown = shownWeather(cond.weather, snowy)
  if (shown === 'cloudy') drawCloudShade(ctx, w, h)
  if (shown === 'rainbow') drawRainbow(ctx, w, h)
  if (shown === 'downpour' || shown === 'thunder') drawStormDim(ctx, w, h)
  if (!spatial) drawPrecipitation(ctx, cond, tMs, w, h, snowy)
  if (shown === 'fog' || shown === 'blizzard') drawMist(ctx, shown, tMs, w, h)
}

/** 밤 색조: 화면 전체를 한 번에 덮는다 */
function drawNightTint(ctx: CanvasRenderingContext2D, cond: Conditions, w: number, h: number): void {
  const level = nightLevel(cond.gameMinute)
  if (level <= 0) return
  ctx.fillStyle = `rgba(${C.night}, ${0.5 * level})`
  ctx.fillRect(0, 0, w, h)
}

/** HUD·예보 날씨 아이콘 이름. 늘 눈 맵에서는 보이는 날씨(shownWeather), 옛 겨울 'rain'은 눈 */
export function weatherIcon(cond: Pick<Conditions, 'weather' | 'season'>, snowy = false): string {
  const w = isSnow({ ...cond, gameMinute: 0, gameDay: 0 }) && cond.weather === 'rain' ? 'snow' : shownWeather(cond.weather, snowy)
  return `icon-${w}`
}

/** 마지막으로 그린 HUD 시계 자리(논리 px). 화면이 시계를 누른 것인지 볼 때 쓴다(누르면 일기예보) */
let lastClock: Box | null = null
export function lastClockBox(): Box | null {
  return lastClock
}

/** HUD 시계: 반투명 판 위에 계절 아이콘, 날씨 아이콘, 픽셀 숫자 `14:30`(10분 단위). box는 hudLayout의 clock. */
function drawClock(ctx: CanvasRenderingContext2D, cond: Conditions, box: Box, snowy = false): void {
  lastClock = box
  rect(ctx, box.x, box.y, box.w, box.h, C.clockPlate)
  let x = box.x + CLOCK_PAD
  drawSprite(ctx, `season-${cond.season}`, x, box.y + 2, 1)
  x += SEASON_ICON_W + CLOCK_ICON_GAP
  drawSprite(ctx, weatherIcon(cond, snowy), x, box.y + 2, 1)
  x += WEATHER_ICON_W + CLOCK_TEXT_GAP
  for (const ch of formatClock(cond.gameMinute)) {
    const name = ch === ':' ? 'digit-colon' : `digit-${ch}`
    drawSprite(ctx, name, x, box.y + 3, 1)
    x += SPRITES[name].w + DIGIT_GAP
  }
}

/** 물때 맵의 HUD: 시계 판 바로 아래 작은 판에 썰물·밀물 아이콘 */
function drawTideIcon(ctx: CanvasRenderingContext2D, tide: Tide, clock: Box): void {
  const size = SPRITES['icon-tide-low'].w + 4
  rect(ctx, clock.x, clock.y + clock.h + 1, size, size, C.tidePlate)
  drawSprite(ctx, `icon-tide-${tide}`, clock.x + 2, clock.y + clock.h + 3, 1)
}

// ── 안개(늪지, 장면 효과만) ───────────────────────────────────────
/** 캐릭터 둘레 이 반지름(px)까지 맑고(전체 어둡게만), FOG_FAR까지 짙어진다 */
const FOG_NEAR = 4 * TILE
const FOG_FAR = 7 * TILE
/** 맑은 둘레에도 남는 짙기 비율(화면 전체 어둡게) */
const FOG_BASE = 0.25
/** 비네트를 칠하는 칸 크기(px). 캐시가 없을 때(직접 그리기)도 이 크기로 칠한다 */
const FOG_CELL = 8
export { fogDensity }
/** 캐릭터와의 거리(px)에 따른 비네트 알파 비율(0~1) */
function fogRamp(d: number): number {
  if (d <= FOG_NEAR) return FOG_BASE
  if (d >= FOG_FAR) return 1
  return FOG_BASE + ((1 - FOG_BASE) * (d - FOG_NEAR)) / (FOG_FAR - FOG_NEAR)
}
/** 화면 크기(w, h)별 비네트 캔버스(2w × 2h, 가운데가 캐릭터 자리). 화면을 떠나면 releaseSceneCache가 비운다 */
let fogCache: { w: number; h: number; canvas: HTMLCanvasElement } | null = null
function fogCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (fogCache && fogCache.w === w && fogCache.h === h) return fogCache.canvas
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 2 * w
  c.height = 2 * h
  const cx = c.getContext('2d')
  if (!cx) {
    c.width = c.height = 0
    return null
  }
  if (fogCache) fogCache.canvas.width = fogCache.canvas.height = 0
  for (let y = 0; y < 2 * h; y += FOG_CELL) {
    for (let x = 0; x < 2 * w; x += FOG_CELL) {
      const a = fogRamp(Math.hypot(x + FOG_CELL / 2 - w, y + FOG_CELL / 2 - h))
      cx.fillStyle = `rgba(${C.fog}, ${a.toFixed(3)})`
      cx.fillRect(x, y, FOG_CELL, FOG_CELL)
    }
  }
  fogCache = { w, h, canvas: c }
  return c
}
/** 안개: 밤 색조 다음·HUD 앞. 캐시 캔버스가 있으면 drawImage 한 번(globalAlpha = 짙기), 없으면 칸마다 칠한다 */
function drawFog(ctx: CanvasRenderingContext2D, cond: Conditions, px: number, py: number, w: number, h: number): void {
  const density = fogDensity(cond)
  const vignette = fogCanvas(w, h)
  if (vignette) {
    const prev = ctx.globalAlpha
    ctx.globalAlpha = density
    ctx.drawImage(vignette, Math.round(px - w), Math.round(py - h))
    ctx.globalAlpha = prev ?? 1
    return
  }
  for (let y = 0; y < h; y += FOG_CELL) {
    for (let x = 0; x < w; x += FOG_CELL) {
      const a = density * fogRamp(Math.hypot(x + FOG_CELL / 2 - px, y + FOG_CELL / 2 - py))
      ctx.fillStyle = `rgba(${C.fog}, ${a.toFixed(3)})`
      ctx.fillRect(x, y, FOG_CELL, FOG_CELL)
    }
  }
}

/** 신화 빛고리를 보이는 시간 */
export const MYTHIC_FLASH_MS = 1500
/** 캐릭터 둘레로 퍼지는 빛고리 두 겹(화면 좌표 cx, cy = 캐릭터 가운데) */
function drawMythicRing(ctx: CanvasRenderingContext2D, ms: number, cx: number, cy: number): void {
  const t = ms / MYTHIC_FLASH_MS
  ripple(ctx, cx, cy, 8 + t * 18, C.mythicRing)
  ripple(ctx, cx, cy, 4 + t * 12, C.mythicRingEdge)
}

// ── 한 프레임 ───────────────────────────────────────────────────

/**
 * 장면 한 프레임. size는 캔버스의 논리 크기다.
 * 정적 맵 → 잠긴 문·배 → 찌·낚싯줄 → 캐릭터와 나무 윗부분(발 y 순) → 입질 느낌표 → 비·눈 → 밤 색조(실내는 둘 다 없음)
 * → 게이지·트랙·결과 → 시계 순으로 그린다.
 */
// ── 모래 발자국(화면 전용) ───────────────────────────────────────

/** 내 캐릭터 발자국. 맵(·물때)이 바뀌면 비운다 */
let footprints: Footprints = NO_FOOTPRINTS
let footprintsKey = ''

function updateFootprints(g: MapGfx, s: WorldScene): void {
  const key = `${g.map.id}:${g.tide}`
  if (key !== footprintsKey) {
    footprints = NO_FOOTPRINTS
    footprintsKey = key
  }
  footprints = stepFootprints(footprints, s.player.pos, s.tMs, (x, y) => groundAt(g, Math.floor(x / TILE), Math.floor(y / TILE)) === 'sand')
}

/** 발자국: 발 중앙 아래 2×1 점. 왼발·오른발을 좌우로 벌린다. 월드 좌표 */
function drawFootprints(ctx: CanvasRenderingContext2D, tMs: number): void {
  const prev = ctx.globalAlpha
  for (const f of footprints.prints) {
    const a = footprintAlpha(f, tMs)
    if (a <= 0) continue
    ctx.globalAlpha = prev * a
    rect(ctx, Math.round(f.x) + (f.side === 0 ? -3 : 1), Math.round(f.y) - 1, 2, 1, C.footprint)
  }
  ctx.globalAlpha = prev
}

export function drawWorld(ctx: CanvasRenderingContext2D, s: WorldScene, size: SceneSize): void {
  const w = Math.max(1, Math.floor(size.w) || 0)
  const h = Math.max(1, Math.floor(size.h) || 0)
  if (s.rot) {
    drawWorldRot(ctx, s, s.rot.deg, w, h)
    return
  }
  const cam = { x: Math.round(s.camera.x), y: Math.round(s.camera.y) }
  const k = waterFrame(s.tMs)
  ctx.imageSmoothingEnabled = false

  const dyn = s.dyn ?? STATIC_DYNAMIC
  const { gfx, frames } = mapCache(s.map, dyn.tide)
  updateFootprints(gfx, s)
  if (frames) ctx.drawImage(frames[k] ?? frames[0], cam.x, cam.y, w, h, 0, 0, w, h)
  else {
    ctx.save()
    ctx.translate(-cam.x, -cam.y)
    try {
      drawStatic(ctx, gfx, k, Math.floor(cam.x / TILE), Math.floor(cam.y / TILE), Math.floor((cam.x + w - 1) / TILE), Math.floor((cam.y + h - 1) / TILE))
    } finally {
      ctx.restore()
    }
  }

  const pose = poseFor(s.phase, s.player, s.swingMs)
  const shake = s.phase === 'fighting' ? (Math.floor(s.tMs / 90) % 2 === 0 ? -1 : 1) : 0
  const px = Math.round(s.player.pos.x) - PLAYER_W / 2 + shake
  const py = Math.round(s.player.pos.y) - PLAYER_H

  ctx.save()
  ctx.translate(-cam.x, -cam.y)
  try {
    drawFootprints(ctx, s.tMs)
    drawWorldLayer(ctx, s, pose, px, py, cam, w, h)
    if (s.edit) {
      drawGrid(ctx, cam, w, h, s.map.w, s.map.h)
      for (const g of s.edit.ghosts) drawGhost(ctx, g, s.tMs)
    }
  } finally {
    ctx.restore()
  }

  drawOverlay(ctx, s, Math.round(s.player.pos.x) - cam.x, Math.round(s.player.pos.y) - cam.y, w, h)
}

export type SceneProjection = {
  at: (x: number, y: number, elevation?: number) => Vec
  foot: Vec
  tip: Vec | null
  first: boolean
  nameAt?: (id: string | null) => Vec | null
  editAt?: (x: number, y: number) => { tx: number; ty: number }
  fishing3D?: boolean
  weather3D?: boolean
  headY?: number
}

/** 입체 지형 위에서도 원작의 낚시·날씨·시간·전환 표시를 그대로 쓴다. */
export function drawLiveOverlay(ctx: CanvasRenderingContext2D, s: WorldScene, size: SceneSize, view: SceneProjection): void {
  ctx.clearRect(0, 0, size.w, size.h)
  ctx.imageSmoothingEnabled = false
  const { foot, tip, at } = view
  if (view.fishing3D) {
    drawOverlay(ctx, s, Math.round(foot.x), Math.round(foot.y), size.w, size.h, view)
    return
  }
  if (s.bobber && (s.held ?? 'rod') === 'rod') {
    const b = at(s.bobber.x, s.bobber.y, 0.05)
    const lineTip: [number, number] | null = tip ? [Math.round(tip.x), Math.round(tip.y)] : null
    drawBobber(ctx, s, { x: Math.round(b.x), y: Math.round(b.y) }, lineTip)
  }
  if (s.holding) drawHeld(ctx, s.holding, Math.round(foot.x), Math.round(foot.y) - PLAYER_H, s.tMs, s.holdingShiny)
  for (const peer of s.others ?? []) if (peer.holding) {
    const p = at(peer.pos.x, peer.pos.y)
    drawHeld(ctx, peer.holding, Math.round(p.x), Math.round(p.y) - PLAYER_H, s.tMs, peer.holdingShiny)
  }
  drawOverlay(ctx, s, Math.round(foot.x), Math.round(foot.y), size.w, size.h, view)
}

/** 장면 위 화면 좌표 덧그림(날씨·밤·안개·빛고리·HUD·페이드). sx·sy = 화면에서 캐릭터 발 가운데 */
function drawOverlay(ctx: CanvasRenderingContext2D, s: WorldScene, screenX: number, sy: number, w: number, h: number, live?: SceneProjection): void {
  const dyn = s.dyn ?? STATIC_DYNAMIC
  const top = live?.headY ?? sy - PLAYER_H
  // 실내(동굴 등)에는 비·눈이 오지 않고 밤 색조도 없다. 시계는 그대로
  if (!s.map.indoor) {
    drawWeather(ctx, s.cond, s.tMs, w, h, !!s.map.snowy, live?.weather3D)
    drawNightTint(ctx, s.cond, w, h)
    if (s.cond.weather === 'thunder') drawLightning(ctx, s.tMs, w, h)
  }
  // 안개는 밤 색조 다음, HUD 앞. 캐릭터 몸 가운데를 맑은 둘레의 중심으로
  if (s.map.fog && !live?.weather3D) drawFog(ctx, s.cond, screenX, sy - PLAYER_H / 2, w, h)
  const flash = s.mythicFlashMs
  if (flash != null && flash >= 0 && flash < MYTHIC_FLASH_MS) drawMythicRing(ctx, flash, screenX, sy - PLAYER_H / 2)

  // HUD (화면 좌표)
  if (!s.externalHud) {
    const hud = hudLayout(screenX, w, h, s.hudTop)
    if (s.phase === 'charging') drawGauge(ctx, s.gauge, screenX, top, w, h)
    if (s.phase === 'fighting' && s.bar && s.barParams) drawTrack(ctx, s.bar, s.barParams, s.tMs, hud.track)
    // 시계는 낚시 트랙의 반대쪽 위, 모든 단계에서
    drawClock(ctx, s.cond, hud.clock, s.map.snowy)
    if (s.map.tidal) drawTideIcon(ctx, dyn.tide, hud.clock)
  }
  if (!live?.fishing3D) drawOutcome(ctx, s, screenX, top, w)
  // 지역 전환 페이드는 HUD까지 덮도록 맨 마지막에, 화면 전체를 한 번에
  if (s.fade > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, s.fade)})`
    ctx.fillRect(0, 0, w, h)
  }
}

// ── 돌려 보는 시점(섬·농장, rotView.ts) ─────────────────────────

const rotImages: Partial<Record<RotSheet, HTMLImageElement>> = {}
/** 8방향 그림 묶음. 아직 안 받았으면 null(그동안은 옛 그림을 세워 그린다) */
function rotImage(sheet: RotSheet): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null
  let im = rotImages[sheet]
  if (!im) {
    im = new Image()
    im.src = ROT_SHEETS[sheet]
    rotImages[sheet] = im
  }
  return im.complete && im.naturalWidth > 0 ? im : null
}

type Box2 = { x: number; y: number; w: number; h: number }
/** 세워 그리는 것: 자리 사각형(월드 px, 깊이 판정), 깊이 값(돌린 y'), 화면 상자, 그리기 */
/** cover: 우리 앞 장. 사각형 안(마당)의 가축은 늘 이것 뒤 */
/** foot: 모델 발밑(앞뒤 판정용, 없으면 rect) */
type Upright = { rect: GroundRect; key: number; box: Box2; draw: (c: CanvasRenderingContext2D) => void; cover?: boolean; foot?: GroundRect; shadow?: boolean }
type Actor = { at: Vec; key: number; box: Box2; mine: boolean; draw: () => void }

const overlaps = (a: Box2, b: Box2): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/**
 * 자리 사각형 r에 세울 그림: 8방향 그림 name(shift만큼 돌린 방향)이 있으면 그것, 없으면 옛 그림 fallback을
 * 사각형 가운데 아래에 세운다(돌려도 같은 그림). 둘 다 없으면 null
 */
function uprightOf(p: Proj, view: number, r: GroundRect, name: string | null, fallback: string | null, shift = 0): Upright | null {
  const c = project(p, r.x + r.w / 2, r.y + r.h / 2)
  const key = turned(p, r.x + r.w / 2, r.y + r.h / 2).y
  const art = name ? ROT_ART[name] : undefined
  const im = art ? rotImage(art.sheet) : null
  if (art && im) {
    const [fx, fy, fw, fh, ax, ay] = art.views[(view + shift) % 8]
    const x = Math.round(c.x - ax)
    const y = Math.round(c.y - ay)
    // 앞뒤는 자리 사각형 대신 모델 발밑으로 가린다(집 옆 빈 땅에 선 사람이 집 앞으로 튀어나오지 않게)
    const foot = rotFootRect(name!, r, shift === 2) ?? undefined
    return { rect: r, foot, key, box: { x, y, w: fw, h: fh }, draw: (c) => c.drawImage(im, fx, fy, fw, fh, x, y, fw, fh) }
  }
  const sp = fallback ? SPRITES[fallback] : undefined
  if (!sp || !fallback) return null
  const x = Math.round(c.x - sp.w / 2)
  const y = Math.round(c.y + (r.h * ROT_K) / 2 - sp.h)
  return { rect: r, key, box: { x, y, w: sp.w, h: sp.h }, draw: (c) => drawSprite(c, fallback, x, y, 1) }
}

const tileRect = (tx: number, ty: number, w = 1, h = 1): GroundRect => ({ x: tx * TILE, y: ty * TILE, w: w * TILE, h: h * TILE })

/** 나무·바위 모양 가짓수(scripts/rotate-art/isle_models.py TREE_VARIANTS·ROCK_VARIANTS): 0번은 이름 그대로, 나머지는 <이름>-<번호> */
const TREE_VARIANTS = 6
const ROCK_VARIANTS = 4
/** 칸마다 정해지는 모양 번호(같은 칸이면 늘 같은 모양) */
const variantOf = (name: string, n: number, tx: number, ty: number): string => {
  const v = hash(tx * 31 + 11, ty * 17 + 5) % n
  return v ? `${name}-${v}` : name
}
type ForestSpot = { kind: 'tree' | 'gap'; dx: number; dy: number }
const forestCache = new WeakMap<MapDef, Map<number, ForestSpot>>()
/**
 * 숲 나무 칸 가운데 나무를 세울 칸(조금 비켜 세운다). 빈 칸을 연 맵(forestGaps.ts openForest)은 안쪽 나무 칸 모두와 테두리 줄 일부,
 * 그 밖(맵 바깥으로 늘인 맵 등)은 같은 띄우기 규칙(treeSpots)으로 고른 칸. 나머지(테두리·바깥)는 빈 풀밭으로 그리고 걷기는 칸 그대로다.
 */
function forestOf(map: MapDef): Map<number, ForestSpot> {
  let out = forestCache.get(map)
  if (out) return out
  out = new Map()
  const shown = forestShown(map) ?? treeSpots(map)
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      if (tileAt(map, tx, ty) !== 'tree') continue
      const i = ty * map.w + tx
      const h = hash(tx * 7 + 3, ty * 13 + 5)
      out.set(i, shown.has(i) ? { kind: 'tree', dx: (h % 7) - 3, dy: ((h >> 3) % 7) - 3 } : { kind: 'gap', dx: 0, dy: 0 })
    }
  }
  forestCache.set(map, out)
  return out
}

/** 울타리 칸의 이웃 비트(땅 기준 북 1·동 2·남 4·서 8). 그림 fence-<비트>는 땅 기준 모델이라 카메라 방향은 그림이 맡는다 */
function fenceMask(map: MapDef, tx: number, ty: number): number {
  const f = (dx: number, dy: number) => tileAt(map, tx + dx, ty + dy) === 'fence'
  return (f(0, -1) ? 1 : 0) | (f(1, 0) ? 2 : 0) | (f(0, 1) ? 4 : 0) | (f(-1, 0) ? 8 : 0)
}

// ── 돌려 보는 시점의 난파선 ─────────────────────────────────────
// 배 칸(갑판·옆판·돛대 + 갑판 안 구멍)의 바깥 테두리를 매끈하게 다듬은 배 윤곽으로 그린다(그림만, 걷기는 칸 그대로):
// 땅 장은 윤곽 안을 갑판 판자로 덮고(구멍은 물), 카메라 쪽 뱃전은 윤곽에서 아래로 SKIRT_H 판자 벽(물 위로 솟은 선체),
// 옆판 칸에 걸친 윤곽에는 갑판 위로 RAIL_H 난간을 세운다(사람과 앞뒤를 맞추는 짧은 조각들). 옆판이 빠진 틈은 난간이 없다
const SKIRT_H = 18
const RAIL_H = 10
const SHIP_C = { wood: '#4f4033', plank: '#5e4d3d', seam: '#2f251c', lip: '#8a7660', foam: 'rgba(232,244,248,0.75)', algae: '#3c4a2e', rail: '#6f5f4d', railD: '#56483a', cap: '#9a8a74', post: '#3f3226' }
const isShipTile = (k: TileKind | null): boolean => k === 'deck' || k === 'hull' || k === 'mast'
type ShipEdge = { a: Vec; b: Vec; n: Vec; rail: boolean }
type Ship = { outline: Vec[]; holes: Set<string>; edges: ShipEdge[] }
const shipCache = new WeakMap<MapDef, Ship | null>()

export function shipOf(map: MapDef): Ship | null {
  if (shipCache.has(map)) return shipCache.get(map) ?? null
  let ship: Ship | null = null
  const key = (x: number, y: number) => `${x},${y}`
  const inShip = new Set<string>()
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) if (isShipTile(tileAt(map, tx, ty))) inShip.add(key(tx, ty))
  if (inShip.size) {
    // 구멍: 맵 가장자리 바다에서 닿지 않는 바다 칸
    const sea = new Set<string>()
    const q: [number, number][] = []
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      if ((tx === 0 || ty === 0 || tx === map.w - 1 || ty === map.h - 1) && !inShip.has(key(tx, ty))) { sea.add(key(tx, ty)); q.push([tx, ty]) }
    }
    while (q.length) {
      const [x, y] = q.pop()!
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue
        const k = key(nx, ny)
        if (sea.has(k) || inShip.has(k)) continue
        sea.add(k)
        q.push([nx, ny])
      }
    }
    const holes = new Set<string>()
    const region = new Set(inShip)
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      const k = key(tx, ty)
      if (!inShip.has(k) && !sea.has(k)) { holes.add(k); region.add(k) }
    }
    // 바깥 테두리(시계 방향, 안쪽이 오른쪽): 칸 변을 이어 가장 긴 고리
    const next = new Map<string, [number, number]>()
    for (const k of region) {
      const [x, y] = k.split(',').map(Number)
      if (!region.has(key(x, y - 1))) next.set(key(x, y), [x + 1, y])
      if (!region.has(key(x + 1, y))) next.set(key(x + 1, y), [x + 1, y + 1])
      if (!region.has(key(x, y + 1))) next.set(key(x + 1, y + 1), [x, y + 1])
      if (!region.has(key(x - 1, y))) next.set(key(x, y + 1), [x, y])
    }
    let loop: [number, number][] = []
    const seen = new Set<string>()
    for (const start of next.keys()) {
      if (seen.has(start)) continue
      const pts: [number, number][] = []
      let cur = start
      while (!seen.has(cur) && next.has(cur)) {
        seen.add(cur)
        const [x, y] = cur.split(',').map(Number)
        pts.push([x, y])
        const [nx, ny] = next.get(cur)!
        cur = key(nx, ny)
      }
      if (pts.length > loop.length) loop = pts
    }
    // 윤곽 점(시계 방향, 2px 남짓 간격): 선체 모양이 있는 맵(난파선)은 그 곡선, 아니면 칸 테두리
    const dense: Vec[] = []
    if (map.id === 'wreck') {
      const { x0, y0, tilt, rows } = WRECK_HULL
      const hwAt = (y: number) => {
        for (let i = 0; i + 1 < rows.length; i++) {
          const [ya, ha] = rows[i]
          const [yb, hb] = rows[i + 1]
          if (y <= yb) return ha + ((hb - ha) * (y - ya)) / (yb - ya)
        }
        return rows[rows.length - 1][1]
      }
      const ys: number[] = []
      for (let y: number = rows[0][0]; y <= rows[rows.length - 1][0] + 1e-9; y += 0.125) ys.push(y)
      // 옆판 띠 바깥쪽 4분의 1 선(가운데에서 hw − 0.25칸)
      const side = (y: number, sg: number) => ({ x: (x0 + (y - y0) * tilt + sg * Math.max(0, hwAt(y) - 0.25)) * TILE, y: y * TILE })
      for (const y of ys) dense.push(side(y, 1))
      for (const y of [...ys].reverse()) dense.push(side(y, -1))
    } else {
      for (let i = 0; i < loop.length; i++) {
        const [ux, uy] = loop[i]
        const [vx, vy] = loop[(i + 1) % loop.length]
        for (let j = 0; j < TILE / 2; j++) dense.push({ x: (ux + ((vx - ux) * j * 2) / TILE) * TILE, y: (uy + ((vy - uy) * j * 2) / TILE) * TILE })
      }
    }
    // 고리를 따라 가우스로 흐리게 해 칸 계단을 고르고(칸 테두리일 때만 깎인 만큼 바깥으로 3px 민다)
    const N = dense.length
    const SIG = map.id === 'wreck' ? 2 : 6
    const W = SIG * 3
    const wt: number[] = []
    for (let d = -W; d <= W; d++) wt.push(Math.exp(-(d * d) / (2 * SIG * SIG)))
    const wsum = wt.reduce((u, v) => u + v, 0)
    let pts: Vec[] = []
    for (let i = 0; i < N; i++) {
      let x = 0
      let y = 0
      for (let d = -W; d <= W; d++) {
        const q = dense[(i + d + N) % N]
        x += q.x * wt[d + W]
        y += q.y * wt[d + W]
      }
      pts.push({ x: x / wsum, y: y / wsum })
    }
    pts = pts.filter((_, i) => i % 2 === 0)
    const push = map.id === 'wreck' ? 0 : 3
    pts = pts.map((q, i) => {
      const u = pts[(i - 1 + pts.length) % pts.length]
      const v = pts[(i + 1) % pts.length]
      const len = Math.hypot(v.x - u.x, v.y - u.y) || 1
      return { x: q.x + ((v.y - u.y) / len) * push, y: q.y - ((v.x - u.x) / len) * push }
    })
    // 난간이 없는 틈: 갑판·돛대 칸이 배 밖(바다·선착장)과 맞닿은 변의 가운데
    const gaps: Vec[] = []
    for (const k of inShip) {
      const [x, y] = k.split(',').map(Number)
      if (tileAt(map, x, y) === 'hull') continue
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!region.has(key(x + dx, y + dy))) gaps.push({ x: (x + 0.5 + dx / 2) * TILE, y: (y + 0.5 + dy / 2) * TILE })
      }
    }
    // 조각: 길이 8 이하로 자른 변. 바깥 법선은 진행 방향 왼쪽(시계 방향 고리라 안쪽이 오른쪽)
    const edges: ShipEdge[] = []
    for (let i = 0; i < pts.length; i++) {
      const u = pts[i], v = pts[(i + 1) % pts.length]
      const len = Math.hypot(v.x - u.x, v.y - u.y)
      if (len < 1e-6) continue
      const n = { x: (v.y - u.y) / len, y: -(v.x - u.x) / len }
      const parts = Math.max(1, Math.ceil(len / 8))
      for (let j = 0; j < parts; j++) {
        const a = { x: u.x + ((v.x - u.x) * j) / parts, y: u.y + ((v.y - u.y) * j) / parts }
        const b = { x: u.x + ((v.x - u.x) * (j + 1)) / parts, y: u.y + ((v.y - u.y) * (j + 1)) / parts }
        const mx = (a.x + b.x) / 2
        const my = (a.y + b.y) / 2
        edges.push({ a, b, n, rail: !gaps.some((g) => Math.hypot(g.x - mx, g.y - my) < 10) })
      }
    }
    ship = { outline: pts, holes, edges }
  }
  shipCache.set(map, ship)
  return ship
}

/** 난파선 잔해: [모델, 칸 줄, 쪽(-1 왼쪽·1 오른쪽)] → 그 줄 그쪽 끝 옆판 칸(못 걷는 칸, maps/wreck.ts) */
const WRECK_DEBRIS: readonly (readonly [string, number, -1 | 1])[] = [
  ['wreck-barrel', 9, -1], ['wreck-barrel2', 12, 1], ['wreck-crate', 14, -1], ['wreck-rope', 15, 1],
  ['wreck-barrel', 19, -1], ['wreck-planks', 21, 1], ['wreck-crate', 23, 1], ['wreck-barrel2', 22, -1],
]
/** 땅 장: 배 칸 자리를 바다로 깐 뒤 윤곽 안을 갑판 판자로 덮는다(구멍 칸은 바다) */
function drawShipDeck(ctx: CanvasRenderingContext2D, map: MapDef, k: number): void {
  const ship = shipOf(map)
  if (!ship) return
  // 배 칸 밑은 그 줄 바다(맵 왼쪽 끝 칸)와 같은 물
  const sea = (tx: number, ty: number) => `${waterSpriteAt(map, isShipTile(tileAt(map, tx, ty)) ? 0 : tx, ty)}-${(k + tx + ty * 3) % 2}`
  // 배 칸과 그 둘레 바다 칸(칸 모양에 맞춘 물가 거품을 지운다)을 맨바다로 다시 깐다
  const near = (tx: number, ty: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isShipTile(tileAt(map, tx + dx, ty + dy))) return true
    return false
  }
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const kind = tileAt(map, tx, ty)
    if (isShipTile(kind) || ((kind === 'water' || kind === 'deep') && !ship.holes.has(`${tx},${ty}`) && near(tx, ty))) drawSprite(ctx, sea(tx, ty), tx * TILE, ty * TILE, 1)
  }
  ctx.save()
  ctx.beginPath()
  ship.outline.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
  ctx.closePath()
  ctx.clip()
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const q of ship.outline) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y) }
  // 갑판 판자는 배 길이(세로) 방향: 폭 4px 널, 널마다 다른 자리에서 끊긴 이음. 실제 난파선처럼 바래고(회갈색) 젖은 얼룩이 지고,
  // 군데군데 널이 빠져 어두운 배 속과 늑골(가로 보)이 드러난다
  const DECK = ['#7b6a58', '#6f5f4d', '#85735f', '#6a5846']
  for (let x = Math.floor(x0 / 4) * 4; x <= x1; x += 4) {
    const col = Math.floor(x / 4)
    let y = Math.floor(y0) - (hash(col, 7) % 48)
    let i = 0
    while (y < y1) {
      const gap = hash(col, i + 113) % 23 === 0
      const len = gap ? 10 + (hash(col, i) % 12) : 28 + (hash(col, i) % 40)
      if (gap) {
        // 빠진 널: 배 속 어둠 + 늑골
        ctx.fillStyle = '#21170f'
        ctx.fillRect(x, y, 4, len)
        ctx.fillStyle = '#4a3828'
        for (let ry = y + 3; ry < y + len - 2; ry += 9) ctx.fillRect(x, ry, 4, 2)
      } else {
        ctx.fillStyle = DECK[hash(col, i + 31) % DECK.length]
        ctx.fillRect(x, y, 4, len)
        ctx.fillStyle = '#5a4a3a'
        ctx.fillRect(x, y + len - 1, 4, 1)
        // 나뭇결·못 자국
        ctx.fillStyle = 'rgba(40,30,20,0.18)'
        ctx.fillRect(x + 1 + (hash(col, i + 5) % 2), y + 4, 1, len - 10)
        if (hash(col, i + 77) % 3 === 0) {
          ctx.fillStyle = '#4a3a2c'
          ctx.fillRect(x + 1, y + 2, 1, 1)
          ctx.fillRect(x + 1, y + len - 4, 1, 1)
        }
      }
      y += len
      i++
    }
    ctx.fillStyle = '#3f3226'
    ctx.fillRect(x + 3, Math.floor(y0), 1, Math.ceil(y1 - y0))
  }
  // 젖은 얼룩·소금 자국(칸마다 정해진 자리)
  for (let ty = Math.floor(y0 / TILE); ty <= Math.floor(y1 / TILE); ty++) {
    for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++) {
      const h = hash(tx * 13 + 3, ty * 7 + 1)
      if (h % 4 === 0) {
        ctx.fillStyle = 'rgba(30,24,18,0.22)'
        ctx.beginPath()
        ctx.ellipse(tx * TILE + (h % 16), ty * TILE + ((h >> 4) % 16), 5 + (h % 5), 3 + (h % 3), 0, 0, Math.PI * 2)
        ctx.fill()
      } else if (h % 7 === 1) {
        ctx.fillStyle = 'rgba(235,232,220,0.35)'
        ctx.fillRect(tx * TILE + (h % 12), ty * TILE + ((h >> 3) % 12), 3, 1)
        ctx.fillRect(tx * TILE + (h % 12) + 1, ty * TILE + ((h >> 3) % 12) + 1, 2, 1)
      }
    }
  }
  // 뱃전 안쪽 가장자리의 이끼·물때
  ctx.beginPath()
  ship.outline.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
  ctx.closePath()
  ctx.lineWidth = 9
  ctx.strokeStyle = 'rgba(80,96,48,0.35)'
  ctx.stroke()
  ctx.lineWidth = 4
  ctx.strokeStyle = 'rgba(64,80,40,0.5)'
  ctx.stroke()
  // 구멍 칸은 바다로 되돌린다
  for (const key of ship.holes) {
    const [tx, ty] = key.split(',').map(Number)
    drawSprite(ctx, sea(tx, ty), tx * TILE, ty * TILE, 1)
  }
  // 구멍 둘레: 부러진 널 끝(가시처럼 튀어나온 조각)과 구멍을 가로지르는 늑골
  for (const key of ship.holes) {
    const [tx, ty] = key.split(',').map(Number)
    const X = tx * TILE
    const Y = ty * TILE
    ctx.fillStyle = '#3f3024'
    ctx.fillRect(X - 1, Y + 4, TILE + 2, 2)
    ctx.fillRect(X - 1, Y + 12, TILE + 2, 2)
    ctx.fillStyle = '#5a4634'
    ctx.fillRect(X - 1, Y + 4, TILE + 2, 1)
    ctx.fillRect(X - 1, Y + 12, TILE + 2, 1)
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (ship.holes.has(`${tx + dx},${ty + dy}`)) continue
      ctx.fillStyle = DECK[(tx + ty) % DECK.length]
      for (let j = 0; j < 4; j++) {
        const dep = 2 + (hash(tx * 4 + j, ty * 3 + dx + dy * 2) % 5)
        if (dy !== 0) ctx.fillRect(X + j * 4, dy < 0 ? Y : Y + TILE - dep, 3, dep)
        else ctx.fillRect(dx < 0 ? X : X + TILE - dep, Y + j * 4, dep, 3)
      }
    }
  }
  // 고물(심해 쪽 끝)은 물에 잠겨 갑판 위로 바닷물이 차 있다(뒤로 갈수록 깊게)
  const sink = 26.5 * TILE
  if (y1 > sink) {
    for (let y = Math.floor(sink); y < y1; y++) {
      const t = Math.min(1, (y - sink) / (3.5 * TILE))
      ctx.fillStyle = `rgba(36,96,138,${(0.18 + 0.5 * t).toFixed(3)})`
      ctx.fillRect(Math.floor(x0), y, Math.ceil(x1 - x0) + 1, 1)
    }
    ctx.fillStyle = 'rgba(220,240,248,0.55)'
    for (let y = Math.floor(sink) + 4; y < y1; y += 7) {
      for (let x = Math.floor(x0) + (hash(y, 3) % 10); x < x1; x += 14 + (hash(x, y) % 8)) ctx.fillRect(x, y, 5, 1)
    }
  }
  ctx.restore()
}

/** 카메라 쪽을 보는 뱃전 판자 벽(땅 위, 사람보다 먼저) */
function drawShipSkirts(ctx: CanvasRenderingContext2D, map: MapDef, p: Proj): void {
  const ship = shipOf(map)
  if (!ship) return
  const vis: { a: Vec; b: Vec; key: number; i: number }[] = []
  for (const [i, e] of ship.edges.entries()) {
    const mx = (e.a.x + e.b.x) / 2
    const my = (e.a.y + e.b.y) / 2
    const m = turned(p, mx, my)
    if (turned(p, mx + e.n.x, my + e.n.y).y <= m.y + 0.05) continue
    vis.push({ a: project(p, e.a.x, e.a.y), b: project(p, e.b.x, e.b.y), key: m.y, i })
  }
  vis.sort((u, v) => u.key - v.key)
  for (const { a, b, i } of vis) {
    // 선체 옆판: 바랜 판자 줄 + 군데군데 빠진 널(배 속 어둠·늑골) + 녹물 자국 + 물에 잠기는 아래 띠(초록 물때·따개비) + 물거품
    quadBand(ctx, a, b, 0, SKIRT_H, SHIP_C.wood)
    for (let y = 2; y < SKIRT_H - 4; y += 4) {
      quadBand(ctx, a, b, y, y + 1, SHIP_C.plank)
      quadBand(ctx, a, b, y + 3, y + 4, SHIP_C.seam)
    }
    const h = hash(i * 7 + 3, 11)
    if (h % 6 === 0) {
      // 빠진 널(한두 줄)
      const y = 3 + (h % 2) * 4
      quadBand(ctx, a, b, y, y + 4 + (h % 3 === 0 ? 4 : 0), '#1d140d')
      ctx.fillStyle = '#4a3828'
      ctx.fillRect(Math.round((a.x + b.x) / 2), Math.round((a.y + b.y) / 2) + y, 2, 4 + (h % 3 === 0 ? 4 : 0))
    } else if (h % 5 === 1) {
      ctx.fillStyle = 'rgba(150,80,40,0.45)'
      ctx.fillRect(Math.round(a.x + (b.x - a.x) * 0.4), Math.round(a.y + (b.y - a.y) * 0.4) + 2, 1, SKIRT_H - 6)
    }
    quadBand(ctx, a, b, SKIRT_H - 7, SKIRT_H - 1, SHIP_C.algae)
    quadBand(ctx, a, b, SKIRT_H - 8, SKIRT_H - 7, 'rgba(93,107,58,0.8)')
    // 따개비
    ctx.fillStyle = '#d8d3c4'
    for (let k = 0; k < 3; k++) {
      const t = ((hash(i, k + 1) % 100) + 0.5) / 100
      ctx.fillRect(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t) + SKIRT_H - 4 - (hash(i, k + 9) % 3), 1, 1)
    }
    quadBand(ctx, a, b, 0, 1.5, SHIP_C.lip)
    quadBand(ctx, a, b, SKIRT_H - 1.5, SKIRT_H, SHIP_C.foam)
  }
}

/** 부두·선착장 판자 칸: 물 쪽 변 가운데 카메라 쪽을 보는 것에 아래로 판자 옆면, 그 변 끝마다 물속으로 내려가는 기둥 */
const PIER_D = 6
const PIER_POST = 11
const PIER_C = { face: '#8b5a2b', faceD: '#62401f', post: '#4a3020', postL: '#6a4428', foam: 'rgba(232,244,248,0.7)' }
const isPierKind = (k: TileKind | null): boolean => k === 'pier' || k === 'dock'
function drawPierSkirts(ctx: CanvasRenderingContext2D, map: MapDef, p: Proj): void {
  const faces: { a: Vec; b: Vec; key: number }[] = []
  const posts: { at: Vec; key: number }[] = []
  const seen = new Set<string>()
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      if (!isPierKind(tileAt(map, tx, ty))) continue
      const x0 = tx * TILE
      const y0 = ty * TILE
      const c0 = turned(p, x0 + TILE / 2, y0 + TILE / 2)
      for (const sd of SIDES) {
        const nk = tileAt(map, tx + sd.dx, ty + sd.dy)
        if (nk === null || isPierKind(nk) || !WATER_GROUND.has(nk)) continue
        const n = turned(p, x0 + TILE / 2 + sd.dx, y0 + TILE / 2 + sd.dy)
        if (n.y - c0.y <= 0.01) continue
        faces.push({ a: project(p, x0 + sd.a[0] * TILE, y0 + sd.a[1] * TILE), b: project(p, x0 + sd.b[0] * TILE, y0 + sd.b[1] * TILE), key: n.y })
        // 기둥: 보이는 옆면의 두 끝(같은 모서리는 한 번), 판자 밑으로 물속까지
        for (const e of [sd.a, sd.b]) {
          const wx = x0 + e[0] * TILE
          const wy = y0 + e[1] * TILE
          const id = `${wx},${wy}`
          if (seen.has(id)) continue
          seen.add(id)
          posts.push({ at: project(p, wx, wy), key: turned(p, wx, wy).y })
        }
      }
    }
  }
  faces.sort((u, v) => u.key - v.key)
  for (const { a, b } of faces) {
    quadBand(ctx, a, b, 0, PIER_D, PIER_C.face)
    quadBand(ctx, a, b, PIER_D - 1.5, PIER_D, PIER_C.faceD)
    quadBand(ctx, a, b, PIER_D, PIER_D + 1, PIER_C.foam)
  }
  posts.sort((u, v) => u.key - v.key)
  for (const { at } of posts) {
    ctx.fillStyle = PIER_C.post
    ctx.fillRect(Math.round(at.x) - 1, Math.round(at.y), 3, PIER_POST)
    ctx.fillStyle = PIER_C.postL
    ctx.fillRect(Math.round(at.x) - 1, Math.round(at.y), 1, PIER_POST)
    ctx.fillStyle = PIER_C.foam
    ctx.fillRect(Math.round(at.x) - 2, Math.round(at.y) + PIER_POST - 1, 5, 1)
  }
}

/** 화면 선분 a-b를 세로로 y0~y1만큼 내린 띠(음수면 위로) */
function quadBand(ctx: CanvasRenderingContext2D, a: Vec, b: Vec, y0: number, y1: number, c: string): void {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y + y0); ctx.lineTo(b.x, b.y + y0); ctx.lineTo(b.x + 0.01, b.y + y1); ctx.lineTo(a.x + 0.01, a.y + y1)
  ctx.closePath()
  ctx.fillStyle = c
  ctx.fill()
}

// ── 선착장에 댄 배 ─────────────────────────────────────────────
// 바다를 건너는 선착장(마을 ↔ 무인도 ↔ 난파선)은 원양 어선, 내 섬·농장의 짧은 뱃길은 나룻배. 모델은 +x가 뱃머리이고 [길이, 폭](px)
const BOATS = { trawler: [160, 44], rowboat: [40, 18] } as const
const SEA_MAPS = new Set(['village', 'island', 'wreck'])
const FACE_VEC: Readonly<Record<Facing, Vec>> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }
type Mooring = { model: keyof typeof BOATS; rect: GroundRect; shift: number }
const mooringCache = new WeakMap<Dock, Mooring>()
/**
 * 배를 댈 자리. 선착장(앞 칸 front에서 이어진 dock·pier 칸)이 바라보는 쪽과 수직이면 옆에 나란히(고물은 앞 칸의 땅 쪽 끝, 뱃머리는 바다 쪽),
 * 같은 쪽이면 선착장 끝에 이어 바다 쪽으로. 배 칸(dock.boat)은 쓰지 않는다(그림만, 걷기·타기는 칸 그대로)
 */
function mooringOf(map: MapDef, dock: Dock): Mooring {
  const hit = mooringCache.get(dock)
  if (hit) return hit
  const model: Mooring['model'] = SEA_MAPS.has(map.id) ? 'trawler' : 'rowboat'
  const [L, B] = BOATS[model]
  const f = dock.front
  const dir = FACE_VEC[f.facing]
  const cx = f.tx * TILE + TILE / 2
  const cy = f.ty * TILE + TILE / 2
  const pier = (dx: number, dy: number) => isPierKind(tileAt(map, f.tx + dx, f.ty + dy)) || isWalkable(map, f.tx + dx, f.ty + dy, ALL_AREAS_OPEN)
  // 선착장 축과 바다 쪽(sea): 앞 칸 앞뒤(바라보는 쪽에 수직인 축)로 이어진 쪽이 땅
  const perp = { x: dir.y, y: dir.x }
  let sea: Vec
  let at: Vec
  if (pier(perp.x, perp.y) !== pier(-perp.x, -perp.y)) {
    sea = pier(perp.x, perp.y) ? { x: -perp.x, y: -perp.y } : perp
    const side = TILE / 2 + 3 + B / 2
    // 고물을 앞 칸의 땅 쪽 끝에서 조금 뒤에 두고 바다 쪽으로 길이만큼
    const along = L / 2 - TILE / 2 - 6
    at = { x: cx + dir.x * side + sea.x * along, y: cy + dir.y * side + sea.y * along }
  } else {
    sea = dir
    const off = TILE / 2 + 3 + L / 2
    at = { x: cx + dir.x * off, y: cy + dir.y * off }
  }
  const horiz = sea.x !== 0
  const rect = { x: at.x - (horiz ? L : B) / 2, y: at.y - (horiz ? B : L) / 2, w: horiz ? L : B, h: horiz ? B : L }
  // 뱃머리 방향 g(0 남·2 동·4 북·6 서) → 그림 돌림(+x를 보는 모델은 동쪽이 돌림 0)
  const g = sea.y > 0 ? 0 : sea.x > 0 ? 2 : sea.y < 0 ? 4 : 6
  const m = { model, rect, shift: (10 - g) % 8 }
  mooringCache.set(dock, m)
  return m
}

/** 난간 조각들(사람과 앞뒤를 맞춰 세운다) */
function shipRails(map: MapDef, p: Proj): Upright[] {
  const ship = shipOf(map)
  if (!ship) return []
  const out: Upright[] = []
  for (const [i, e] of ship.edges.entries()) {
    if (!e.rail) continue
    // 부서진 뱃전: 조각마다 높이가 다르고(들쭉날쭉) 군데군데 통째로 떨어져 나갔다
    const h = hash(i * 5 + 1, 29)
    if (h % 5 === 0) continue
    const top = h % 3 === 0 ? RAIL_H - 2 - (h % 5) : RAIL_H - (h % 2)
    const a = project(p, e.a.x, e.a.y)
    const b = project(p, e.b.x, e.b.y)
    const mx = (e.a.x + e.b.x) / 2
    const my = (e.a.y + e.b.y) / 2
    const rect = { x: Math.min(e.a.x, e.b.x), y: Math.min(e.a.y, e.b.y), w: Math.max(1, Math.abs(e.b.x - e.a.x)), h: Math.max(1, Math.abs(e.b.y - e.a.y)) }
    const bx = Math.floor(Math.min(a.x, b.x)) - 1
    const by = Math.floor(Math.min(a.y, b.y)) - RAIL_H - 1
    out.push({ rect, key: turned(p, mx, my).y, box: { x: bx, y: by, w: Math.ceil(Math.abs(b.x - a.x)) + 3, h: Math.ceil(Math.abs(b.y - a.y)) + RAIL_H + 3 }, draw: (c) => {
      // 막힌 뱃전(판자 벽): 판자 줄 셋 + 위 덮개 + 이음 기둥
      quadBand(c, a, b, -top, 0, SHIP_C.rail)
      for (let y = -top + 3; y < 0; y += 3) quadBand(c, a, b, y, y + 1, SHIP_C.railD)
      if (top >= RAIL_H - 1) quadBand(c, a, b, -top - 1.5, -top + 0.5, SHIP_C.cap)
      else {
        // 부러진 끝: 쪼개진 속살
        quadBand(c, a, b, -top - 0.5, -top + 0.5, '#a88d5e')
      }
      quadBand(c, a, b, -3, 0, 'rgba(80,96,48,0.55)')
      c.fillStyle = SHIP_C.post
      c.fillRect(Math.round(a.x) - 1, a.y - RAIL_H - 1, 2, RAIL_H + 1)
    } })
  }
  return out
}

// ── 돌려 보는 시점의 절벽·동굴 벽 ───────────────────────────────
// 절벽·동굴 벽·폭포·동굴 입구 칸은 BLOCK_H 높이의 블록으로 세운다(그림만, 걷기는 칸 그대로).
// 칸마다 하나의 서 있는 것: 카메라 쪽을 보는 바깥 변에 앞면(바위 앞면 그림을 변 따라 비스듬히 늘여 붙임)을 세우고
// 땅 장의 그 칸(윗면 무늬)을 BLOCK_H만큼 올려 덮는다. 높이가 모두 같아 칸 앞뒤 순서만으로 서로 맞게 가린다
const BLOCK_H = 24
/** 실내(마을회관) 가구 블록 높이: 벽(맵 테두리에 이어진 덩이)이 아닌 막는 칸 */
const FURN_H = 12
const isBlockKind = (k: TileKind | null): boolean => k === 'cliff' || k === 'cave-wall' || k === 'falls' || k === 'cave-mouth'
/** 블록으로 세우는 칸인가: 절벽·동굴 벽 등, 집 안은 가구 아닌 벽, 배경 그림 실내(마을회관)는 막는 칸 모두 */
function isBlockAt(map: MapDef, tx: number, ty: number): boolean {
  const k = tileAt(map, tx, ty)
  if (k === 'wall') return map.backdrop !== null ? !hallKeep(map).has(ty * map.w + tx) : map.id === 'home' && propAt(map, tx, ty) === undefined
  return isBlockKind(k)
}

// ── 돌려 보는 시점의 마을회관 1·2층 ─────────────────────────────
// 바닥은 위에서 본 그림(hall-floor·gallery-floor, scripts/hall-art/floor.py), 가구는 8방향 모델(rotArt HALL_PLACE),
// 벽은 HALL_WALL_H 블록(옆면은 벽지·징두리·걸레받이를 그리고 액자·창·엘리베이터 문을 붙인다), 방 유리벽은 세운 유리 판.
// 방 안을 가리는 앞쪽 벽(카메라 반대쪽으로 몇 칸 안에 바닥이 있는 벽)은 HALL_CUT_H로 낮게 잘라 보인다
const HALL_WALL_H = 30
const HALL_CUT_H = 4
const GLASS_H = 26
const hallLevel = (map: MapDef): 'hall' | 'hall2' | null => (map.id === 'hall' || map.id === 'hall2' ? map.id : null)
const hallPlaced = (map: MapDef) => {
  const lv = hallLevel(map)
  return lv ? HALL_PLACE.filter((e) => e[1] === lv || e[1] === 'both') : []
}
/** 가구가 덮는 칸(칸 번호): 블록으로 세우지 않는다(바닥 그림도 바닥으로 그렸다, hall_in_models.keep_tiles와 같은 규칙) */
const keepCache = new WeakMap<MapDef, Set<number>>()
function hallKeep(map: MapDef): Set<number> {
  let out = keepCache.get(map)
  if (out) return out
  out = new Set()
  for (const [, , x, y, w, h] of hallPlaced(map)) {
    for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + h) / TILE); ty++) {
      for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + w) / TILE); tx++) {
        const cx = tx * TILE + TILE / 2
        const cy = ty * TILE + TILE / 2
        if (cx >= x - 3 && cx <= x + w + 3 && cy >= y - 3 && cy <= y + h + 3) out.add(ty * map.w + tx)
      }
    }
  }
  keepCache.set(map, out)
  return out
}
/** 앞쪽 벽인가: 칸 가운데에서 카메라 반대쪽으로 6칸 안에 블록 아닌 칸(바닥·가구)이 있으면 그 벽이 방을 가린다 */
function hallCut(map: MapDef, p: Proj, tx: number, ty: number): boolean {
  const o = turned(p, 0, 0).y
  let ax = -(turned(p, 1, 0).y - o)
  let ay = -(turned(p, 0, 1).y - o)
  const n = Math.hypot(ax, ay) || 1
  ax /= n
  ay /= n
  const cx = tx * TILE + TILE / 2
  const cy = ty * TILE + TILE / 2
  for (let d = 8; d <= 6 * TILE; d += 4) {
    const nx = Math.floor((cx + ax * d) / TILE)
    const ny = Math.floor((cy + ay * d) / TILE)
    if (nx === tx && ny === ty) continue
    if (tileAt(map, nx, ny) === null) return false
    if (!isBlockAt(map, nx, ny)) return true
  }
  return false
}
/** 배경 그림 실내의 블록 높이: 맵 테두리에 닿은 막는 칸 덩이는 벽, 나머지는 가구 */
const blockHeights = new WeakMap<MapDef, Uint8Array>()
function blockHeightAt(map: MapDef, tx: number, ty: number, p?: Proj): number {
  // 집 안: 방을 가리는 앞쪽 벽은 회관처럼 낮게 잘라 보인다
  if (map.id === 'home') return p && hallCut(map, p, tx, ty) ? HALL_CUT_H : BLOCK_H
  if (!map.backdrop) return BLOCK_H
  if (hallLevel(map)) return p && hallCut(map, p, tx, ty) ? HALL_CUT_H : HALL_WALL_H
  let hs = blockHeights.get(map)
  if (!hs) {
    hs = new Uint8Array(map.w * map.h).fill(FURN_H)
    const seen = new Uint8Array(map.w * map.h)
    const stack: number[] = []
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      if ((x === 0 || y === 0 || x === map.w - 1 || y === map.h - 1) && tileAt(map, x, y) === 'wall') {
        seen[y * map.w + x] = 1
        stack.push(y * map.w + x)
      }
    }
    while (stack.length) {
      const i = stack.pop()!
      hs[i] = BLOCK_H
      const x = i % map.w
      const y = (i - x) / map.w
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue
        const j = ny * map.w + nx
        if (seen[j] || tileAt(map, nx, ny) !== 'wall') continue
        seen[j] = 1
        stack.push(j)
      }
    }
    blockHeights.set(map, hs)
  }
  return hs[ty * map.w + tx]
}
/** 블록 앞면 그림(위·아래 두 조각, 한 조각 16줄). null이면 윗면 그림의 아래 줄을 늘여 쓴다(배경 그림 실내) */
function blockFace(map: MapDef, kind: TileKind, tx: number, ty: number, k: number): [string, string] | null {
  if (map.backdrop) return null
  if (kind === 'wall') return ['home-wall-upper', 'home-wall-lower']
  if (kind === 'falls') return [`falls-${(k + tx) % 2}`, `falls-${(k + tx + 1) % 2}`]
  const theme: RockTheme = kind === 'cave-wall' ? (map.id === 'mine' ? 'mine' : 'cave') : map.snowy ? 'snow' : 'cliff'
  const sx = (((tx + ty) % 8) + 8) % 8
  return [`rock-${theme}-${sx}-0`, `rock-${theme}-${sx}-1`]
}
const SIDES: readonly { dx: number; dy: number; a: [number, number]; b: [number, number] }[] = [
  { dx: 0, dy: 1, a: [0, 1], b: [1, 1] },
  { dx: 0, dy: -1, a: [1, 0], b: [0, 0] },
  { dx: 1, dy: 0, a: [1, 1], b: [1, 0] },
  { dx: -1, dy: 0, a: [0, 0], b: [0, 1] },
]
/**
 * 블록들. top은 윗면 무늬를 뜰 땅 장(맵 좌표 캔버스), 없으면 칸마다 drawStatic.
 * 이웃 칸이 더 낮은 블록이면 그 높이 차만큼 앞면을 세운다(실내 벽 옆 가구)
 */
type WallFace = (c: CanvasRenderingContext2D, tx: number, ty: number, dx: number, dy: number, h: number) => void
function rockBlocks(map: MapDef, src: Cache, p: Proj, k: number, top: CanvasImageSource | null = null, wallFace: WallFace | null = null): Upright[] {
  const out: Upright[] = []
  const frame = top ?? (src.frames ? (src.frames[k] ?? src.frames[0]) : null)
  const m = groundMatrix(p)
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      if (!isBlockAt(map, tx, ty)) continue
      const kind = tileAt(map, tx, ty)!
      const H = blockHeightAt(map, tx, ty, p)
      const x0 = tx * TILE
      const y0 = ty * TILE
      const cs = [project(p, x0, y0), project(p, x0 + TILE, y0), project(p, x0, y0 + TILE), project(p, x0 + TILE, y0 + TILE)]
      const minX = Math.floor(Math.min(...cs.map((c) => c.x)))
      const maxX = Math.ceil(Math.max(...cs.map((c) => c.x)))
      const minY = Math.floor(Math.min(...cs.map((c) => c.y))) - H
      const maxY = Math.ceil(Math.max(...cs.map((c) => c.y)))
      const c0 = turned(p, x0 + TILE / 2, y0 + TILE / 2)
      // 앞면: 바깥(블록이 아닌 칸·더 낮은 블록, 맵 밖은 블록으로 친다) 쪽 변 가운데 카메라 쪽을 보는 것
      const faces: { a: Vec; b: Vec; shade: number; south: boolean; lo: number; dx: number; dy: number }[] = []
      for (const sd of SIDES) {
        const nx = tx + sd.dx
        const ny = ty + sd.dy
        if (tileAt(map, nx, ny) === null) continue
        const lo = isBlockAt(map, nx, ny) ? blockHeightAt(map, nx, ny, p) : 0
        if (lo >= H) continue
        const n = turned(p, x0 + TILE / 2 + sd.dx, y0 + TILE / 2 + sd.dy)
        if (n.y - c0.y <= 0.01) continue
        faces.push({ a: project(p, x0 + sd.a[0] * TILE, y0 + sd.a[1] * TILE), b: project(p, x0 + sd.b[0] * TILE, y0 + sd.b[1] * TILE), shade: n.x - c0.x, south: sd.dy === 1, lo, dx: sd.dx, dy: sd.dy })
      }
      const art = blockFace(map, kind, tx, ty, k)
      const decor = map.id === 'mine' && kind === 'cave-wall' ? mineWallDecor(map, tx, ty) : null
      const mouth = kind === 'cave-mouth'
      // 이웃 블록 쪽으로 한 픽셀 더 그려 칸 사이 틈을 막는다
      const sw = TILE + (isBlockAt(map, tx + 1, ty) ? 1 : 0)
      const sh = TILE + (isBlockAt(map, tx, ty + 1) ? 1 : 0)
      out.push({ rect: tileRect(tx, ty), key: c0.y, box: { x: minX, y: minY, w: maxX - minX, h: maxY - minY }, draw: (c) => {
        for (const f of faces) {
          const fh = H - f.lo
          c.save()
          try {
            c.beginPath()
            c.moveTo(f.a.x, f.a.y - f.lo)
            c.lineTo(f.b.x, f.b.y - f.lo)
            c.lineTo(f.b.x, f.b.y - H)
            c.lineTo(f.a.x, f.a.y - H)
            c.closePath()
            c.clip()
            // 변 따라 u(0..16), 위에서 아래로 v(0..H)
            c.transform((f.b.x - f.a.x) / TILE, (f.b.y - f.a.y) / TILE, 0, 1, f.a.x, f.a.y - H)
            if (!art && wallFace) wallFace(c, tx, ty, f.dx, f.dy, H)
            else if (!art) {
              // 배경 그림 실내: 윗면 칸의 아래 줄 픽셀을 세로로 늘여 벽·가구 옆면으로
              if (frame) c.drawImage(frame, x0, y0 + TILE - 1, TILE, 1, 0, 0, TILE, fh)
            } else if (mouth) {
              drawSprite(c, 'tile-cave-mouth', 0, BLOCK_H - TILE, 1)
              drawSprite(c, art[0], 0, BLOCK_H - 2 * TILE, 1)
            } else {
              drawSprite(c, art[0], 0, H - 2 * TILE, 1)
              drawSprite(c, art[1], 0, H - TILE, 1)
              if (decor && f.south) drawSprite(c, decor, 0, H - TILE, 1)
            }
            // 카메라 기준 왼쪽 위 빛: 오른쪽을 보는 면은 어둡게, 왼쪽을 보는 면은 조금 밝게(옆면 늘임은 늘 조금 어둡게)
            const sh2 = Math.max(-1, Math.min(1, f.shade))
            const lit = art !== null || wallFace !== null
            c.fillStyle = sh2 > 0 ? `rgba(0,0,0,${(0.28 * sh2 + (lit ? 0 : 0.2)).toFixed(3)})` : `rgba(${lit ? '255,255,255' : '0,0,0'},${(lit ? -0.08 * sh2 : 0.12).toFixed(3)})`
            c.fillRect(0, 0, TILE, H)
          } finally {
            c.restore()
          }
          // 아래 끝 그늘 선
          c.strokeStyle = 'rgba(0,0,0,0.35)'
          c.lineWidth = 1
          c.beginPath()
          c.moveTo(f.a.x, f.a.y - f.lo - 0.5)
          c.lineTo(f.b.x, f.b.y - f.lo - 0.5)
          c.stroke()
        }
        // 윗면: 땅 장의 그 칸을 H 올려 깐다
        c.save()
        try {
          c.translate(0, -H)
          c.transform(...m)
          if (frame) c.drawImage(frame, x0, y0, sw, sh, x0, y0, sw, sh)
          else {
            c.beginPath()
            c.rect(x0, y0, sw, sh)
            c.clip()
            drawStatic(c, src.gfx, k, tx, ty, tx, ty)
          }
        } finally {
          c.restore()
        }
      } })
    }
  }
  return out
}

const HALL_C = {
  wall: '#efe6d6', wallD: '#e2d7c4', wain: '#b48d63', wainD: '#9c7752', rail: '#7f6044', base: '#4f3d2c',
  g2wall: '#ddd3c2', g2wain: '#7a2327', g2rail: '#c9a54a',
  frame: '#7d8892', glass: '#bfe3f0', glassL: '#e9f7fc', steel: '#9aa3ab', steelD: '#6b737b', lamp: '#ffd36a',
  paint: ['#6fa8c8', '#c98a5a', '#7cb36a', '#b48ac8'],
  pane: 'rgba(196,232,244,0.32)', paneEdge: 'rgba(150,200,220,0.75)', post: '#8f99a2', door: '#8a5a3a', doorD: '#6a4329',
} as const
/** 회관 벽 옆면(면 좌표: u 0..16 변 따라 보는 사람 왼쪽→오른쪽, v 0..h 위→아래) */
function hallWallFace(s: WorldScene): WallFace {
  const lv = hallLevel(s.map)
  const theme = s.gallery?.theme ? THEME_LOOK[s.gallery.theme.id] : null
  const up = lv === 'hall2' ? (theme?.wall ?? HALL_C.g2wall) : HALL_C.wall
  const wain = lv === 'hall2' ? (theme?.wallDark ?? HALL_C.g2wain) : HALL_C.wain
  const rail = lv === 'hall2' ? HALL_C.g2rail : HALL_C.rail
  return (c, tx, ty, dx, dy, h) => {
    rect(c, 0, 0, TILE, h, up)
    if (h < 12) {
      rect(c, 0, h - 2, TILE, 2, HALL_C.base)
      return
    }
    rect(c, 0, h - 10, TILE, 10, wain)
    rect(c, 0, h - 11, TILE, 1, rail)
    rect(c, 0, h - 2, TILE, 2, HALL_C.base)
    // 면 좌표로 맵 좌표 그림 옮기기: 남쪽 면은 u = x, 서쪽 면은 u = y, 동쪽 면은 u = 거꾸로 y
    const along = (draw: (c: CanvasRenderingContext2D) => void, axis: 'x' | 'y') => {
      c.save()
      try {
        c.translate(-(axis === 'x' ? tx : ty) * TILE, 0)
        draw(c)
      } finally {
        c.restore()
      }
    }
    if (dy === 1) {
      // 1층 진열장과 북벽에 붙은 액자는 각자 있는 줄을 기준으로 옮긴다.
      if (lv === 'hall' && s.fame?.some(f => (f.ty ?? FAME_ROW) === ty && (f.tx === tx || (f.look === 'mount' && f.tx + 1 === tx)))) {
        const fame = s.fame
        along((c) => {
          c.translate(0, 4 - ty * TILE)
          drawFame(c, fame)
        }, 'x')
        return
      }
      // 창: 1층은 바깥 벽(맨 윗줄) 칸마다, 2층은 HALL2_WINDOWS 두 칸 폭
      if (ty === 0 && lv === 'hall' && tx % 2 === 0 && tx < 35) {
        rect(c, 2, 5, 12, 10, HALL_C.frame)
        rect(c, 3, 6, 10, 8, HALL_C.glass)
        rect(c, 4, 7, 3, 1, HALL_C.glassL)
        rect(c, 7, 6, 1, 8, HALL_C.frame)
      }
      if (ty === 0 && lv === 'hall2') {
        along((c) => {
          for (const wx of HALL2_WINDOWS) {
            rect(c, wx + 2, 4, 2 * TILE - 4, 12, HALL_C.frame)
            rect(c, wx + 3, 5, 2 * TILE - 6, 10, HALL_C.glass)
            rect(c, wx + 4, 6, 6, 1, HALL_C.glassL)
            rect(c, wx + TILE - 1, 5, 2, 10, HALL_C.frame)
          }
        }, 'x')
      }
      // 1층 로비 게시판·시계
      if (lv === 'hall' && ty === 0 && tx === 5) {
        rect(c, 1, 5, 14, 10, '#8a5a3a')
        rect(c, 2, 6, 12, 8, '#c9a77a')
        rect(c, 3, 7, 4, 3, '#f4f1ea'); rect(c, 8, 8, 5, 4, '#f2e27a'); rect(c, 4, 11, 3, 2, '#9fd0e0')
      }
      if (lv === 'hall' && ty === 0 && tx === 7) {
        rect(c, 4, 4, 8, 8, '#4a5058'); rect(c, 5, 5, 6, 6, '#f4f1ea'); rect(c, 8, 6, 1, 3, '#2a2135'); rect(c, 8, 8, 2, 1, '#2a2135')
      }
    }
    // 엘리베이터 문(x38 서쪽 면 y3~5, 두 층 같다): u = y
    if (dx === -1 && tx === 38 && ty >= 3 && ty <= 5) {
      along((c) => {
        const y0 = 3 * TILE + 6
        const y1 = 6 * TILE - 6
        rect(c, y0 - 2, 3, y1 - y0 + 4, h - 5, HALL_C.steelD)
        rect(c, y0, 6, y1 - y0, h - 8, HALL_C.steel)
        rect(c, (y0 + y1) / 2, 6, 1, h - 8, HALL_C.steelD)
        rect(c, (y0 + y1) / 2 - 2, 1, 4, 2, HALL_C.lamp)
      }, 'y')
    }
    // 2층 왼쪽 벽 액자(x0 동쪽 면, HALL2_FRAME_ROWS): 면 u는 y를 거꾸로
    if (lv === 'hall2' && dx === 1 && tx === 0 && HALL2_FRAME_ROWS.includes(ty)) {
      const i = HALL2_FRAME_ROWS.indexOf(ty)
      rect(c, 2, 4, 12, 11, HALL_C.g2rail)
      rect(c, 3, 5, 10, 9, HALL_C.paint[i % HALL_C.paint.length])
      rect(c, 4, 10, 8, 3, '#3f6b30')
    }
  }
}
/** 방 유리벽(map.walls 변): 칸 한 변마다 세운 유리 판 + 쇠 기둥, 잠긴 방 문 자리는 나무 문 */
function hallGlass(map: MapDef, p: Proj): Upright[] {
  const out: Upright[] = []
  const doors = map.id === 'hall' ? new Set(['h11:11', 'h11:12', 'h11:21', 'h11:22']) : new Set<string>()
  const seg = (ax: number, ay: number, bx: number, by: number, door: boolean) => {
    const a = project(p, ax, ay)
    const b = project(p, bx, by)
    const rect2: GroundRect = { x: Math.min(ax, bx) - 0.5, y: Math.min(ay, by) - 0.5, w: Math.abs(bx - ax) + 1, h: Math.abs(by - ay) + 1 }
    const key = turned(p, (ax + bx) / 2, (ay + by) / 2).y
    const H = door ? GLASS_H - 4 : GLASS_H
    out.push({ rect: rect2, key, box: { x: Math.floor(Math.min(a.x, b.x)) - 2, y: Math.floor(Math.min(a.y, b.y)) - GLASS_H - 2, w: Math.ceil(Math.abs(b.x - a.x)) + 4, h: Math.ceil(Math.abs(b.y - a.y)) + GLASS_H + 4 }, draw: (c) => {
      if (door) {
        quadBand(c, a, b, -H, 0, HALL_C.door)
        quadBand(c, a, b, -H, -H + 1, HALL_C.doorD)
        quadBand(c, a, b, -H / 2, -H / 2 + 1, HALL_C.doorD)
      } else {
        quadBand(c, a, b, -GLASS_H, 0, HALL_C.pane)
        quadBand(c, a, b, -GLASS_H, -GLASS_H + 1, HALL_C.paneEdge)
        quadBand(c, a, b, -2, 0, HALL_C.post)
      }
      c.fillStyle = HALL_C.post
      c.fillRect(Math.round(a.x) - 1, Math.round(a.y) - GLASS_H, 2, GLASS_H)
    } })
  }
  // walls 키: 'v:x,y' = x 선의 y칸 변, 'h:x,y' = y 선의 x칸 변(map.ts)
  for (const key of map.walls) {
    const [kind, rest] = key.split(':')
    const [a, b] = rest.split(',').map(Number)
    if (kind === 'v') seg(a * TILE, b * TILE, a * TILE, (b + 1) * TILE, false)
    else seg(a * TILE, b * TILE, (a + 1) * TILE, b * TILE, doors.has(`h${b}:${a}`))
  }
  return out
}
/** 회관 가구: 8방향 모델을 놓인 자리 가운데에, 앞이 face 쪽을 보게(그림 방향 (8 - face) % 8 옮김). 2층 받침대 위에는 전시 유리 상자 + 물고기 */
function hallFurniture(s: WorldScene, p: Proj, view: number): Upright[] {
  const out: Upright[] = []
  const exhibits = new Map((s.gallery?.exhibits ?? []).map((e) => [`${e.tx},${e.ty}`, e]))
  for (const [name, , x, y, w, h, face] of hallPlaced(s.map)) {
    const r: GroundRect = { x, y, w, h }
    const u = uprightOf(p, view, r, name, null, (8 - face) % 8)
    if (!u) continue
    if (name.startsWith('hall-pedestal')) {
      const tx = Math.floor((x + w / 2) / TILE)
      const ty = Math.floor((y + h / 2) / TILE)
      const exhibit = exhibits.get(`${tx},${ty}`)
      const sp = exhibit?.species
      const fish = sp ? SPRITES[`fish-${sp}`] : undefined
      if (fish && sp) {
        const c0 = project(p, x + w / 2, y + h / 2)
        const iw = Math.max(fish.w, TILE - 4)
        const ih = Math.max(fish.h, TILE - 4)
        const bx = Math.round(c0.x - iw / 2)
        const by = Math.round(c0.y - 13 - ih - 2)
        const d = u.draw
        u.box = { x: Math.min(u.box.x, bx - 1), y: Math.min(u.box.y, by - 1), w: Math.max(u.box.w, iw + 2), h: u.box.y + u.box.h - Math.min(u.box.y, by - 1) }
        u.draw = (c) => {
          d(c)
          rect(c, bx - 1, by - 1, iw + 2, ih + 3, GALLERY_C.glassEdge)
          rect(c, bx, by, iw, ih + 1, GALLERY_C.glass)
          drawSprite(c, `fish-${sp}`, bx + Math.floor((iw - fish.w) / 2), by + Math.floor((ih - fish.h) / 2), 1, { shiny: exhibit?.shiny })
          rect(c, bx + 1, by + 1, 1, ih - 2, '#ffffff')
        }
      }
    }
    out.push(u)
  }
  return out
}

/**
 * 벽에 붙은 고정물(폐광 사다리·엘리베이터, 동굴 갱도 입구): 고정물 앞 칸과 벽 칸 사이 변의 가운데에 옛 그림을 세운다.
 * 그 변이 카메라 반대쪽을 보면 블록 뒤라 그리지 않는다
 */
function wallFixtures(s: WorldScene, p: Proj): Upright[] {
  const out: Upright[] = []
  for (const f of s.map.fixtures) {
    const k = f.act.kind
    if (k !== 'ladder' && k !== 'mineLift' && k !== 'mineDoor') continue
    if (f.act.kind === 'ladder' && f.act.dir === 'down') continue
    const { tx, ty, facing } = f.front
    const { dx, dy } = FIXTURE_STEP[facing]
    const name = k === 'mineDoor' ? (s.mineOpen ? 'mine-door-open' : 'mine-door-broken') : k === 'mineLift' ? 'mine-lift' : 'mine-ladder-up'
    const sp = SPRITES[name]
    if (!sp) continue
    // 갱도 입구는 2칸 폭(앞 칸이 왼쪽 칸)
    const span = k === 'mineDoor' ? 2 : 1
    const front = turned(p, (tx + 0.5) * TILE, (ty + 0.5) * TILE)
    const back = turned(p, (tx + dx + 0.5) * TILE, (ty + dy + 0.5) * TILE)
    if (front.y <= back.y) continue
    // 벽 블록의 앞 칸 쪽 면(rockBlocks와 같은 변 끝, u는 보는 사람 왼쪽 → 오른쪽)에 그림을 붙인다
    const sd = SIDES.find((q) => q.dx === -dx && q.dy === -dy)!
    const wx = tx + dx
    const wy = ty + dy
    const a = project(p, (wx + sd.a[0]) * TILE, (wy + sd.a[1]) * TILE)
    const b = project(p, (wx + (span - 1) * (dy !== 0 ? 1 : 0) + sd.b[0]) * TILE, (wy + sd.b[1]) * TILE)
    const fw = span * TILE
    const H = BLOCK_H
    const r = tileRect(wx, wy, span, 1)
    const mx = (wx + span / 2) * TILE - (dx * TILE) / 2
    const my = (wy + 0.5) * TILE - (dy * TILE) / 2
    const minX = Math.floor(Math.min(a.x, b.x))
    const minY = Math.floor(Math.min(a.y, b.y)) - H
    out.push({ rect: r, key: turned(p, mx, my).y, box: { x: minX, y: minY, w: Math.ceil(Math.abs(b.x - a.x)) + 2, h: Math.ceil(Math.abs(b.y - a.y)) + H + 2 }, draw: (c) => {
      c.save()
      try {
        c.beginPath()
        c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b.x, b.y - H); c.lineTo(a.x, a.y - H)
        c.closePath()
        c.clip()
        c.transform((b.x - a.x) / fw, (b.y - a.y) / fw, 0, 1, a.x, a.y - H)
        drawSprite(c, name, Math.round((fw - sp.w) / 2), H - sp.h, 1)
        // 면 방향 명암(rockBlocks와 같은 빛)
        const sh = Math.max(-1, Math.min(1, front.x - back.x))
        if (sh < 0) {
          c.fillStyle = `rgba(0,0,0,${(-0.28 * sh).toFixed(3)})`
          c.fillRect(0, 0, fw, H)
        }
      } finally {
        c.restore()
      }
    } })
  }
  return out
}

/** 동상 받침 모델(prop_models.plinth) 윗면 높이(화면 px): 13복셀 × 0.785 */
const PLINTH_Z = 10
/** 땅에 그림자를 드리울 서 있는 것(나무·바위 등) */
const shaded = (u: Upright | null): Upright | null => (u ? { ...u, shadow: true } : null)
/** 옛 그림을 세운 것의 그림자: 화면에서 발밑 가운데에 납작한 타원. 8방향 그림에 구운 그림자처럼 카메라 오른쪽 뒤로 조금 민다 */
function drawShadows(ctx: CanvasRenderingContext2D, p: Proj, list: readonly Upright[], w: number, h: number): void {
  ctx.save()
  try {
    ctx.fillStyle = 'rgba(16, 28, 20, 0.22)'
    for (const u of list) {
      // 8방향 그림(발밑이 있는 것)은 그림자가 그림에 들어 있다
      if (!u.shadow || u.foot) continue
      if (u.box.x > w || u.box.x + u.box.w < 0 || u.box.y > h + 8 || u.box.y + u.box.h < -8) continue
      const r = u.foot ?? u.rect
      const c = project(p, r.x + r.w / 2, r.y + r.h / 2)
      const rx = Math.max(4, Math.min(u.box.w * 0.42, 20))
      ctx.beginPath()
      ctx.ellipse(Math.round(c.x) + 3, Math.round(c.y) - 1, rx, rx * ROT_K * 0.7, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  } finally {
    ctx.restore()
  }
}

/** 맵·농장에서 세워 그릴 것을 모은다 */
function collectUprights(s: WorldScene, src: Cache, p: Proj, view: number, t: number, top: CanvasImageSource | null = null): Upright[] {
  const gfx = src.gfx
  const out: Upright[] = []
  const push = (u: Upright | null) => {
    if (u) out.push(u)
  }
  const { map } = s
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      const kind = tileAt(map, tx, ty)
      if (kind === null) continue
      const tall = tallOf(map)[kind]
      // 나무·야자수는 칸마다 다른 쪽을 보게 돌려 세운다(모두 같은 모습으로 줄지어 서지 않게, 발밑은 가운데라 그대로)
      const turn = hash(tx, ty) % 8
      if (kind === 'tree' && !gfx.stumps.has(`${tx},${ty}`)) {
        // 빽빽한 숲: 띄엄띄엄 세운 나무만(forestOf, 나무 없는 칸은 대개 걷는 풀밭으로 열었다)
        // 섬·마을처럼 걷기 막음이 나무 발밑(모델)인 맵은 그대로 칸 가운데
        const f = ROT_FOOT_MAPS.has(map.id) ? undefined : forestOf(map).get(ty * map.w + tx)
        if (f === undefined || f.kind === 'tree') {
          const r = tileRect(tx, ty)
          push(shaded(uprightOf(p, view, f ? { ...r, x: r.x + f.dx, y: r.y + f.dy } : r, variantOf('tree', TREE_VARIANTS, tx, ty), 'tile-tree', turn)))
        }
        // 나머지 나무 칸은 빈 풀밭(2026-12-14 사용자: 덤불로 채우면 징그럽다)
      }
      else if (kind === 'palm') push(shaded(uprightOf(p, view, tileRect(tx, ty), kind, TALL_SPRITE[kind] ?? null, turn)))
      else if (kind === 'mast') push(uprightOf(p, view, tileRect(tx, ty), kind, TALL_SPRITE[kind] ?? null))
      // 갈대·고사목·눈 소나무: 8방향 모델(칸마다 다른 쪽, 눈 소나무는 두 가지 모양)
      else if (kind === 'reed') push(uprightOf(p, view, tileRect(tx, ty), map.snowy ? 'reed-snow' : 'reed', tall ?? null, turn))
      else if (kind === 'snowpine') push(shaded(uprightOf(p, view, tileRect(tx, ty), variantOf('snowpine', 2, tx, ty), tall ?? null, turn)))
      else if (kind === 'deadtree') push(shaded(uprightOf(p, view, tileRect(tx, ty), 'deadtree', tall ?? null, turn)))
      else if (tall && kind !== 'tree') push(shaded(uprightOf(p, view, tileRect(tx, ty), null, tall)))
      else if (kind === 'rock') {
        const node = nodeAt(map, tx, ty)
        // 폐광의 나온 사다리·구멍 칸은 땅에 그렸다
        if (map.id === 'mine' && isMineExitTile(map, tx, ty)) continue
        // 자원 바위(폐광 바위·광석): 옛 그림을 세우고 깎였으면 금을 덧그린다
        if (node) {
          const name = ROCK_SPRITE[node.kind as ObjKind] ?? 'node-stone'
          const u = uprightOf(p, view, tileRect(tx, ty), name, name, turn)
          const max = OBJ_HP[node.kind as ObjKind]
          if (u && node.hp !== undefined && max !== undefined && node.hp < max) {
            const d = u.draw
            u.draw = (c) => {
              d(c)
              drawSprite(c, 'node-crack', u.box.x, u.box.y + u.box.h - TILE, 1)
            }
          }
          push(u)
        }
        // 물 위 바위는 옛 그림, 땅 위 바위는 8방향 그림
        else if (groundAt(gfx, tx, ty) === 'water') {
          // 물 위 바위: 땅 바위 모델 + 둘레 물거품
          const u = uprightOf(p, view, tileRect(tx, ty), variantOf('rock', ROCK_VARIANTS, tx, ty), 'rock', turn)
          if (u) {
            const d = u.draw
            const c0 = project(p, tx * TILE + TILE / 2, ty * TILE + TILE / 2)
            u.draw = (c) => {
              c.fillStyle = 'rgba(232,244,248,0.8)'
              c.beginPath()
              c.ellipse(c0.x, c0.y + 1, 9, 9 * ROT_K, 0, 0, Math.PI * 2)
              c.fill()
              d(c)
            }
          }
          push(u)
        }
        else push(shaded(uprightOf(p, view, tileRect(tx, ty), variantOf('rock', ROCK_VARIANTS, tx, ty), 'tile-rock', turn)))
      } else if (kind === 'bench') push(uprightOf(p, view, tileRect(tx, ty), 'workbench', 'workbench'))
      else if (kind === 'fence') push(uprightOf(p, view, tileRect(tx, ty), `fence-${fenceMask(map, tx, ty)}`, 'tile-fence'))
    }
  }
  // 선착장 배(8방향 모델, 물 타일과 같은 박자로 1px 출렁인다): 선착장 옆이나 끝에 대고 바다 쪽으로 뱃머리
  for (const dock of map.docks) {
    const m = mooringOf(map, dock)
    const u = uprightOf(p, view, m.rect, m.model, 'boat', m.shift)
    if (!u) continue
    u.foot = m.rect
    const bob = waterFrame(t)
    const d = u.draw
    u.draw = (c) => {
      c.save()
      c.translate(0, bob)
      try {
        d(c)
      } finally {
        c.restore()
      }
    }
    push(u)
  }
  out.push(...shipRails(map, p))
  // 난파선 잔해(나무통·부서진 상자·밧줄 더미·널 조각): 옆판 칸(못 걷는 칸)에서 갑판 쪽으로 조금 당겨 세운다
  if (map.id === 'wreck') {
    for (const [name, ty, sg] of WRECK_DEBRIS) {
      let tx = -1
      for (let x = 0; x < map.w; x++) if (tileAt(map, x, ty) === 'hull' && (tx < 0 || sg > 0)) tx = x
      if (tx < 0) continue
      const r = tileRect(tx, ty)
      const cx = (WRECK_HULL.x0 + (ty + 0.5 - WRECK_HULL.y0) * WRECK_HULL.tilt) * TILE
      const pull = Math.sign(cx - (r.x + r.w / 2)) * 4
      push(uprightOf(p, view, { ...r, x: r.x + pull }, name, null, hash(tx, ty) % 8))
    }
  }
  out.push(...rockBlocks(map, src, p, waterFrame(t), top, hallLevel(map) ? hallWallFace(s) : null))
  if (hallLevel(map)) {
    out.push(...hallGlass(map, p))
    out.push(...hallFurniture(s, p, view))
  }
  out.push(...wallFixtures(s, p))
  // 순간이동기·마을 등대·동상: 아직 8방향 그림이 없어 옛 그림을 자리 아래 끝에 세운다
  // 순간이동기(켜지면 등롱이 밝은 모델)·마을 등대(금고 단계)·후원자 동상 받침: 8방향 모델
  const tp = map.teleporter
  if (tp) push(uprightOf(p, view, tileRect(tp.tiles.tx, tp.tiles.ty, tp.tiles.w, tp.tiles.h), s.teleporterOn ? 'teleporter-on' : 'teleporter', 'teleporter'))
  if (map.id === 'village') {
    const lh = LIGHTHOUSE_SPRITE(s.vault?.stage ?? 0)
    push(uprightOf(p, view, tileRect(VAULT_TILES.tx, VAULT_TILES.ty, VAULT_TILES.w, VAULT_TILES.h), lh, lh))
    const r = tileRect(STATUE_TILE.tx, STATUE_TILE.ty)
    const u = uprightOf(p, view, r, 'plinth', 'statue-plinth')
    const top = s.vault?.top ?? null
    const figure = top?.avatar ? statueSprite(top.avatar) : null
    if (u && figure) {
      // 받침 윗면(모델 높이 13복셀 × 높이 배율) 가운데에 1위 캐릭터를 세운다
      const c = project(p, r.x + r.w / 2, r.y + r.h / 2)
      const fx = Math.round(c.x - PLAYER_W / 2)
      const fy = Math.round(c.y - PLINTH_Z) - PLAYER_H
      const d = u.draw
      u.box = { x: Math.min(u.box.x, fx), y: fy, w: Math.max(u.box.x + u.box.w, fx + PLAYER_W) - Math.min(u.box.x, fx), h: u.box.y + u.box.h - fy }
      u.draw = (cx) => {
        d(cx)
        drawSpriteData(cx, figure, fx, fy, 1)
      }
    }
    push(u)
  }
  // 꾸미기(돌려 놓은 것 '-r'은 같은 그림을 두 방향(90°) 옮겨 쓴다). 걷는 꾸미기(돌길 덧그림)는 땅에 그렸다
  for (const pr of map.props) {
    if (tileAt(map, pr.tx, pr.ty) === 'path') continue
    const [w, h] = pr.span ?? [1, 1]
    const turnedArt = pr.sprite.endsWith('-r')
    const name = turnedArt ? pr.sprite.slice(0, -2) : pr.sprite
    push(uprightOf(p, view, tileRect(pr.tx, pr.ty, w, h), name, pr.sprite, turnedArt ? 2 : 0))
  }
  const bd = map.building
  if (bd) push(uprightOf(p, view, tileRect(bd.tx, bd.ty, bd.w, bd.h), map.buildingSprite, map.buildingSprite))
  // 섬 시설(바다 위 등대·온천·관측소): 8방향 모델, 밤에는 불 켠 모델. 온천 김·등대 빛줄기는 화면에 덧그린다
  for (const f of s.facilities ?? []) {
    const sz = FACILITY_SIZE[f.id]
    const r = tileRect(f.tx, f.ty, sz.w, sz.h)
    const night = nightLevel(s.cond.gameMinute)
    const lit = night > 0.2 && f.id !== 'spring'
    const u = uprightOf(p, view, r, `fac-${f.id}${lit ? '-on' : ''}`, null)
    if (!u) continue
    const c0 = project(p, r.x + r.w / 2, r.y + r.h / 2)
    const d = u.draw
    if (f.id === 'spring') {
      u.draw = (c) => {
        d(c)
        for (let k = 0; k < 3; k++) {
          const ph = (t / 1600 + k / 3) % 1
          if (ph >= 0.85) continue
          const sx = Math.round(c0.x - 4 + k * 4 + Math.sin(t / 500 + k) * 1.5)
          const sy = Math.round(c0.y - 4 - ph * 16)
          c.fillStyle = FAC_C.steam
          c.fillRect(sx, sy, 4, 3)
          c.fillRect(sx + 1, sy - 1, 2, 1)
        }
      }
    } else if (f.id === 'lighthouse' && lit) {
      u.draw = (c) => {
        d(c)
        // 등롱(모델 높이 약 49복셀 × 0.785)에서 좌우로 번갈아 뻗는 빛줄기
        const ly = Math.round(c0.y - 38)
        const dir = Math.sin(t / 700) >= 0 ? 1 : -1
        const len = 10 + Math.round(Math.abs(Math.sin(t / 700)) * 22)
        c.fillStyle = FAC_C.beam
        for (let k = 0; k < len; k += 2) c.fillRect(dir > 0 ? c0.x + 4 + k : c0.x - 6 - k, ly - Math.floor(k / 6), 2, 2 + Math.floor(k / 6) * 2)
      }
    }
    push(u)
  }
  const farm = s.farm
  if (farm) {
    for (const pr of farm.props) {
      // 우리 앞 장(<id>-front): 돌린 방향에서 마당 가운데보다 카메라 쪽 절반. 뒤 장 바로 다음에 그리고, 마당 안 가축은 그 뒤
      const front = pr.sprite.endsWith('-front')
      const u = uprightOf(p, view, tileRect(pr.tx, pr.ty, pr.w, pr.h), pr.sprite, front && !ROT_ART[pr.sprite] ? null : pr.sprite)
      if (u && front) {
        u.key += 0.01
        u.cover = true
      }
      push(u)
    }
    for (const c of farm.crops) {
      const name = cropSprite(c.crop, c.stage)
      push(uprightOf(p, view, tileRect(c.tx, c.ty), name, null))
    }
  }
  return out
}

let xray: { covers: HTMLCanvasElement; me: HTMLCanvasElement } | null = null
/** 가린 것들의 불투명 픽셀 위에만 캐릭터 실루엣을 반투명으로 */
function drawXray(ctx: CanvasRenderingContext2D, covers: readonly Upright[], s: WorldScene, pose: Pose, px: number, py: number): void {
  if (typeof document === 'undefined') return
  xray ??= { covers: document.createElement('canvas'), me: document.createElement('canvas') }
  const { covers: a, me: b } = xray
  a.width = b.width = PLAYER_W
  a.height = b.height = PLAYER_H
  const ca = a.getContext('2d')
  const cb = b.getContext('2d')
  if (!ca || !cb) return
  ca.imageSmoothingEnabled = cb.imageSmoothingEnabled = false
  // 실루엣을 따로 그린 뒤 가린 것 그림에 한 번에 source-in으로 얹는다(fillRect마다 source-in이면 나머지가 지워진다)
  const flip = pose.flipX ? { flipX: true } : undefined
  const dressed = s.outfit ? playerSprites(s.outfit, s.held)[pose.name] : undefined
  if (dressed) drawSpriteData(cb, dressed, 0, 0, 1, { ...flip, silhouette: true })
  else drawSprite(cb, pose.name, 0, 0, 1, { ...flip, silhouette: true })
  ca.save()
  ca.translate(-px, -py)
  for (const u of covers) u.draw(ca)
  ca.restore()
  ca.globalCompositeOperation = 'source-in'
  ca.drawImage(b, 0, 0)
  ca.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.globalAlpha = 0.5
  ctx.drawImage(a, px, py)
  ctx.restore()
}

/** 8방향 가축 모델 바닥의 반 길이(x)·반 폭(y), 월드 px(scripts/rotate-art/animal_models.py: 닭 14×10, 돼지 26×12, 소 36×14) */
const ANIMAL_HALF: Readonly<Record<string, readonly [number, number]>> = { chicken: [7, 5], pig: [13, 6], cow: [18, 7] }
/** 반 길이가 이보다 크면 동서로만 선다 */
const BIG_ANIMAL = 8
/** 우리 자리 높이(4칸)와 입체 우리 모델(farm_models.py·coop_model.py)의 빈 마당: 위 끝에서 우리집·여물통 앞까지, 앞 울타리 안쪽까지(월드 px) */
const PEN_H = 64
const PEN_FRONT = 30
const PEN_FENCE = 3

/** 이웃 맵을 그릴 투영: 같은 돌림·같은 화면 자리에서 이웃 맵 좌표 (x, y)가 이 맵의 (x + ox, y + oy)에 오게 */
function shiftProj(p: Proj, n: Neighbour): Proj {
  return { ...p, px: p.px - n.ox, py: p.py - n.oy }
}

// ── 돌려 보는 시점의 맵 바깥 ────────────────────────────────────
// 맵 끝 너머(이웃 맵이 없는 곳)를 한 색으로 칠하면 돌린 화면에 큰 빈 사각형이 보인다. 맵 테두리 칸을 바깥으로 PAD칸
// 늘인 맵(가장자리 줄을 되풀이, 건물·배·꾸미기 같은 물건 칸은 땅으로)을 이웃 맵보다 먼저 깔고, 그 나무·절벽은 이 맵과
// 이웃 맵 자리 밖에 있는 것만 세운다(숲은 숲으로, 바다는 바다로, 절벽은 절벽으로 이어진다)
const PAD = 14
const PAD_SWAP: Readonly<Record<string, string>> = { B: ',', D: ',', V: '.', j: ',', x: ',', e: '~', n: '~', M: '~', K: '~', '#': '~', H: 'r', E: 'c', o: ',' }
const padMaps = new WeakMap<MapDef, MapDef>()
function paddedOf(map: MapDef): MapDef {
  const hit = padMaps.get(map)
  if (hit) return hit
  const rows: string[] = []
  for (let y = -PAD; y < map.h + PAD; y++) {
    const ry = Math.min(map.h - 1, Math.max(0, y))
    let row = ''
    for (let x = -PAD; x < map.w + PAD; x++) {
      const ch = map.rows[ry][Math.min(map.w - 1, Math.max(0, x))]
      // 물건 칸(건물·배·바위 등)은 바깥으로 늘이면 줄줄이 생기므로 둘레 땅으로(실내 바위는 벽으로)
      const sw = PAD_SWAP[ch]
      row += sw === undefined ? ch : ch === 'o' && map.indoor ? 'W' : sw
    }
    rows.push(row)
  }
  const pad = defineMap(map.id, rows, { indoor: map.indoor, snowy: map.snowy, tidal: map.tidal, onWorldMap: false })
  padMaps.set(map, pad)
  return pad
}
let padCache: { src: MapDef; tide: Tide; c: Cache } | null = null
function paddedCache(map: MapDef, tide: Tide): Cache {
  const t = map.tidal ? tide : 'high'
  if (!padCache || padCache.src !== map || padCache.tide !== t) {
    disposeCache(padCache?.c ?? null)
    const pm = paddedOf(map)
    const gfx: MapGfx = { map: pm, ground: computeGround(pm, t), tide: t, field: shoreField(pm, t), stumps: new Set(), flat: true }
    const first = renderFrame(gfx, 0)
    padCache = { src: map, tide: t, c: { gfx, frames: first ? [first] : null } }
  } else if (padCache.c.frames && padCache.c.frames.length < 2) {
    const second = renderFrame(padCache.c.gfx, 1)
    if (second) padCache.c.frames.push(second)
  }
  return padCache.c
}

let roomCv: HTMLCanvasElement | null = null
/** 배경 그림 실내의 땅 장: 배경 + 액자·전시(매 그림마다 다시, 42×18칸이라 가볍다) */
function roomCanvas(s: WorldScene, frame: CanvasImageSource | null): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || !frame) return null
  const w = s.map.w * TILE
  const h = s.map.h * TILE
  roomCv ??= document.createElement('canvas')
  if (roomCv.width !== w || roomCv.height !== h) {
    roomCv.width = w
    roomCv.height = h
  }
  const c = roomCv.getContext('2d')
  if (!c) return null
  c.imageSmoothingEnabled = false
  c.clearRect(0, 0, w, h)
  const lv = hallLevel(s.map)
  if (lv) {
    // 마을회관: 위에서 본 바닥(벽·가구·액자·전시는 세워 그린다), 2층은 테마 바닥과 확장 전 공사 테이프만
    drawSprite(c, lv === 'hall' ? 'hall-floor' : 'gallery-floor', 0, 0, 1)
    if (s.gallery) {
      if (s.gallery.theme?.floor) drawThemeFloor(c, s.gallery.theme.id)
      drawGallery(c, { ...s.gallery, exhibits: [], theme: null })
    }
    return roomCv
  }
  c.drawImage(frame, 0, 0)
  if (s.fame) drawFame(c, s.fame)
  if (s.gallery) drawGallery(c, s.gallery)
  return roomCv
}

/** 돌려 보는 맵 그리기: 땅(땅만 그린 캐시)을 돌려 깔고, 서 있는 것·사람을 돌린 깊이 순으로 세워 그린다 */
function drawWorldRot(ctx: CanvasRenderingContext2D, s: WorldScene, deg: number, w: number, h: number): void {
  const t = s.tMs
  const k = waterFrame(t)
  const view = viewOf(deg)
  const p = rotProj(s.player.pos, deg, w, h, viewBounds(s.map))
  const nbs = neighboursOf(s.map)
  pruneNeighbourCaches(nbs.map((n) => n.map.id))
  ctx.imageSmoothingEnabled = false
  const dyn = s.dyn ?? STATIC_DYNAMIC
  const { gfx, frames } = mapCache(s.map, dyn.tide, true)
  // 배경 그림 실내(마을회관): 배경 + 명예의 전당 액자·전시 물고기를 한 장으로(땅과 블록 윗면이 같이 쓴다)
  const room = s.map.backdrop ? roomCanvas(s, frames ? (frames[k] ?? frames[0]) : null) : null
  const ground = room ?? (frames ? (frames[k] ?? frames[0]) : null)
  // 맵 밖: 테두리가 숲(마을)이면 짙은 나뭇잎 색, 아니면 바다
  // 동굴·폐광(실내)은 바위 윗면 색
  ctx.fillStyle =
    (s.map.backdrop || s.map.id === 'home' ? '#0d0a09' : s.map.indoor ? spriteColor(`rocktop-${s.map.id === 'mine' ? 'mine' : 'cave'}-0-0`, 2, 2) : tileAt(s.map, 0, 0) === 'tree' ? spriteColor('tile-tree', 2, 8) : spriteColor('water-0', 0, 0)) ?? '#3b7fb8'
  ctx.fillRect(0, 0, w, h)

  // 맵 바깥(테두리를 늘인 맵)을 먼저, 그 위에 이웃 맵
  // 집 안·마을회관은 어둠 속에 떠 있는 방(바깥을 늘이지 않는다)
  const padded = !(s.map.backdrop || s.map.id === 'home')
  const padN: Neighbour = { map: padded ? paddedOf(s.map) : s.map, ox: padded ? -PAD * TILE : 0, oy: padded ? -PAD * TILE : 0 }
  const padC = padded ? paddedCache(s.map, dyn.tide) : null
  if (padC) {
    ctx.save()
    try {
      ctx.transform(...groundMatrix(shiftProj(p, padN)))
      if (padC.frames) ctx.drawImage(padC.frames[k] ?? padC.frames[0], 0, 0)
      else drawStatic(ctx, padC.gfx, k, 0, 0, padN.map.w - 1, padN.map.h - 1)
    } finally {
      ctx.restore()
    }
  }
  // 이웃 맵(출구 너머로 실제로 이어진 맵)의 땅: 같은 돌림으로 이웃 자리만큼 옮겨 깐다
  for (const n of nbs) {
    const pn = shiftProj(p, n)
    const c = neighbourCache(n.map)
    ctx.save()
    try {
      ctx.transform(...groundMatrix(pn))
      if (c.frames) ctx.drawImage(c.frames[k] ?? c.frames[0], 0, 0)
      else drawStatic(ctx, c.gfx, k, 0, 0, n.map.w - 1, n.map.h - 1)
    } finally {
      ctx.restore()
    }
  }

  // 땅: 맵 캐시를 돌리고 세로로 눌러 깐다(정수 배율 캔버스라 돌린 픽셀이 화면 해상도로 보인다)
  ctx.save()
  try {
    ctx.transform(...groundMatrix(p))
    if (ground) ctx.drawImage(ground, 0, 0)
    else drawStatic(ctx, gfx, k, 0, 0, s.map.w - 1, s.map.h - 1)
    if (s.farm) drawFarmGround(ctx, s.farm, 0, 0, s.map.w - 1, s.map.h - 1, false)
    drawPlaces(ctx, s, k, 0, 0, s.map.w - 1, s.map.h - 1, true)
    // 땅에 붙은 것: 얼음 구멍·뚫는 금, 모래 발자국, 폐광의 내려가는 사다리·구멍과 놓인 폭탄
    drawHoles(ctx, s, k, 0, 0, s.map.w - 1, s.map.h - 1)
    updateFootprints(gfx, s)
    drawFootprints(ctx, t)
    const e = s.map.mineExit
    if (e) drawSprite(ctx, e.hole ? 'mine-hole' : 'mine-ladder-down', e.tx * TILE, e.ty * TILE, 1)
    if (s.bombAt) drawSprite(ctx, 'bomb', s.bombAt.tx * TILE, s.bombAt.ty * TILE, 1)
  } finally {
    ctx.restore()
  }

  drawShipSkirts(ctx, s.map, p)
  drawPierSkirts(ctx, s.map, p)

  const pose = poseFor(s.phase, s.player, s.swingMs, DIR8[screenDir8(s.player.facing, s.player.heading, deg)])
  const shake = s.phase === 'fighting' ? (Math.floor(t / 90) % 2 === 0 ? -1 : 1) : 0
  const me = project(p, Math.round(s.player.pos.x), Math.round(s.player.pos.y))
  const px = Math.round(me.x) - PLAYER_W / 2 + shake
  const py = Math.round(me.y) - PLAYER_H
  const rodHeld = (s.held ?? 'rod') === 'rod'
  const tip = rodHeld ? rodTip(pose, px, py) : null
  const bw = s.bobber ? project(p, s.bobber.x, s.bobber.y) : null
  const b = bw ? { x: Math.round(bw.x), y: Math.round(bw.y) } : null
  if (b && rodHeld) drawBobber(ctx, s, b, tip)

  const statics = collectUprights(s, { gfx, frames }, p, view, t, room)
  // 이웃 맵의 나무·바위 등: 이웃 자리 기준으로 모은 뒤 사람 판정에 쓰는 땅 사각형만 이 맵 좌표로 옮긴다
  for (const n of nbs) {
    const pn = shiftProj(p, n)
    const c = neighbourCache(n.map)
    const nbScene: WorldScene = { ...s, map: n.map, farm: undefined, facilities: undefined, vault: undefined, teleporterOn: false }
    for (const u of collectUprights(nbScene, c, pn, view, t)) {
      if (u.box.x > w || u.box.x + u.box.w < 0 || u.box.y > h || u.box.y + u.box.h < 0) continue
      const mv = (r: GroundRect): GroundRect => ({ ...r, x: r.x + n.ox, y: r.y + n.oy })
      statics.push({ ...u, rect: mv(u.rect), foot: u.foot ? mv(u.foot) : undefined })
    }
  }
  // 맵 바깥의 나무·절벽: 이 맵과 이웃 맵 자리 밖에 서는 것만
  if (padC) {
    const pn = shiftProj(p, padN)
    const padScene: WorldScene = { ...s, map: padN.map, farm: undefined, facilities: undefined, vault: undefined, teleporterOn: false }
    const inside = (x: number, y: number) =>
      (x >= 0 && y >= 0 && x < s.map.w * TILE && y < s.map.h * TILE) ||
      nbs.some((n) => x >= n.ox && y >= n.oy && x < n.ox + n.map.w * TILE && y < n.oy + n.map.h * TILE)
    for (const u of collectUprights(padScene, padC, pn, view, t)) {
      if (u.box.x > w || u.box.x + u.box.w < 0 || u.box.y > h || u.box.y + u.box.h < 0) continue
      const mv = (r: GroundRect): GroundRect => ({ ...r, x: r.x + padN.ox, y: r.y + padN.oy })
      const r = mv(u.rect)
      if (inside(r.x + r.w / 2, r.y + r.h / 2)) continue
      statics.push({ ...u, rect: r, foot: u.foot ? mv(u.foot) : undefined })
    }
  }
  statics.sort((a, c) => a.key - c.key)
  drawShadows(ctx, p, statics, w, h)
  const actors: Actor[] = []
  const personBox = (x: number, y: number): Box2 => ({ x, y, w: PLAYER_W, h: PLAYER_H })
  actors.push({ at: s.player.pos, key: turned(p, s.player.pos.x, s.player.pos.y).y, box: personBox(px, py), mine: true, draw: () => drawPlayer(ctx, s, pose, px, py, tip) })
  for (const o of s.others ?? []) {
    const sp = project(p, Math.round(o.pos.x), Math.round(o.pos.y))
    const ox = Math.round(sp.x) - PLAYER_W / 2
    const oy = Math.round(sp.y) - PLAYER_H
    if (ox + PLAYER_W < 0 || ox > w || oy + PLAYER_H < 0 || oy > h) continue
    const pd = DIR8[screenDir8(o.facing, undefined, deg)]
    actors.push({ at: o.pos, key: turned(p, o.pos.x, o.pos.y).y - 0.001, box: personBox(ox, oy), mine: false, draw: () => drawPeer(ctx, o, ox, oy, pd) })
  }
  for (const a of s.farm?.animals ?? []) {
    const ap = animalPos(a.id, a.box, t)
    const name = animalSprite(a.kind)
    const sp = SPRITES[name]
    if (!sp) continue
    let foot = { x: ap.x + sp.w / 2, y: ap.y + sp.h }
    const hop = ap.moving && Math.floor(t / WALK_FRAME_MS) % 2 ? 1 : 0
    // 8방향 가축 그림: 걷는 방향과 카메라 방향으로 고른다(기준점 = 몸 가운데 바닥 = 발 자리)
    const art = ROT_ART[name]
    const im = art ? rotImage(art.sheet) : null
    const half = ANIMAL_HALF[a.kind]
    if (art && im && half) {
      // 마당은 옛 옆모습 그림에 맞춘 얕은 띠라 입체 몸(가운데 기준)이 울타리를 넘지 않게 몸 반 폭·반 길이만큼 안으로 당긴다.
      // 큰 가축(길이가 마당 깊이보다 긴 소·돼지)은 땅에서 동서로만 선다(옛 그림처럼): 앞뒤로 서면 울타리를 뚫는다
      const big = half[0] > BIG_ANIMAL
      const [hx, hy] = big ? half : [Math.max(...half), Math.max(...half)]
      // 세로: 옛 발 줄(우리 위 끝 + YARD_FEET_TOP ~ 아래 끝 − PEN_YARD.bottom)을 입체 우리의 빈 마당(우리집·여물통 앞 PEN_FRONT ~ 앞 울타리 안쪽)으로 늘려
      // 앞뒤로 나눈 가축이 더 떨어져 서게 하고, 몸 반 폭만큼 안으로 당긴다
      const top = a.base - PEN_H
      const o0 = top + PEN_YARD.top + 16
      const o1 = a.base - PEN_YARD.bottom
      const n0 = top + PEN_FRONT + hy
      const n1 = a.base - PEN_FENCE - hy
      const ly = (v: number) => n0 + ((v - o0) * (n1 - n0)) / Math.max(1, o1 - o0)
      const lo = { x: a.box.x0 + sp.w / 2 + Math.max(0, hx - sp.w / 2), y: Math.max(n0, ly(a.box.y0 + sp.h)) }
      const hi = { x: a.box.x1 + sp.w / 2 - Math.max(0, hx - sp.w / 2), y: Math.min(n1, ly(a.box.y1 + sp.h)) }
      const clamp = (v: number, l: number, h: number) => (l > h ? (l + h) / 2 : Math.min(h, Math.max(l, v)))
      foot = { x: Math.round(clamp(foot.x, lo.x, hi.x)), y: Math.round(clamp(ly(foot.y), lo.y, hi.y)) }
      const sc = project(p, foot.x, foot.y)
      const [fx, fy, fw, fh, ax, ay] = art.views[headingView(view, ap.dx, big ? 0 : ap.dy, ap.flip)]
      const x = Math.round(sc.x - ax)
      const y = Math.round(sc.y - ay)
      const at = foot
      actors.push({ at, key: turned(p, at.x, at.y).y, box: { x, y, w: fw, h: fh }, mine: false, draw: () => ctx.drawImage(im, fx, fy, fw, fh, x, y - hop, fw, fh) })
      continue
    }
    const sc = project(p, foot.x, foot.y)
    const x = Math.round(sc.x - sp.w / 2)
    const y = Math.round(sc.y) - sp.h
    actors.push({ at: foot, key: turned(p, foot.x, foot.y).y, box: { x, y, w: sp.w, h: sp.h }, mine: false, draw: () => {
      rect(ctx, x + 2, y + sp.h - 2, sp.w - 4, 2, C.groundShadow)
      drawSprite(ctx, name, x, y - hop, 1, ap.flip ? { flipX: true } : undefined)
    } })
  }
  // 사람은 화면에서 겹치는 서 있는 것 가운데 자기가 앞에 서는 마지막 것 바로 뒤에 그린다
  const after: Actor[][] = statics.map(() => [])
  const first: Actor[] = []
  for (const a of actors) {
    let idx = -1
    for (let i = 0; i < statics.length; i++) {
      const u = statics[i]
      if (!overlaps(u.box, a.box)) continue
      const inside = a.at.x >= u.rect.x && a.at.x <= u.rect.x + u.rect.w && a.at.y >= u.rect.y && a.at.y <= u.rect.y + u.rect.h
      if (u.cover && inside) continue
      if (inFront(p, a.at, u.foot && !u.cover ? u.foot : u.rect)) idx = i
    }
    ;(idx < 0 ? first : after[idx]).push(a)
  }
  const drawActors = (list: Actor[]) => {
    list.sort((a, c) => a.key - c.key || Number(a.mine) - Number(c.mine))
    for (const a of list) a.draw()
  }
  drawActors(first)
  for (let i = 0; i < statics.length; i++) {
    const u = statics[i]
    if (u.box.x < w && u.box.x + u.box.w > 0 && u.box.y < h && u.box.y + u.box.h > 0) u.draw(ctx)
    drawActors(after[i])
  }
  // 폭탄 터지는 연출: 칸 가운데에 화면 그대로(돌리지 않는다)
  if (s.blast) {
    const bc = project(p, (s.blast.tx + 0.5) * TILE, (s.blast.ty + 0.5) * TILE)
    const half = (5 * TILE) / 2
    drawSprite(ctx, blastSprite(s.blast.t), Math.round(bc.x - half), Math.round(bc.y - half), 1)
  }
  // 내 캐릭터를 가린 것(뒤에 선 큰 건물 등)이 있으면 가린 자리에만 캐릭터 실루엣을 옅게 비춘다
  const mineAt = after.findIndex((l) => l.some((a) => a.mine))
  const meBox = personBox(px, py)
  const covers = statics.filter((u, i) => i > mineAt && overlaps(u.box, meBox))
  if (covers.length > 0) drawXray(ctx, covers, s, pose, px, py)

  // 설비 상태(그림 위 끝), 든 물고기, 입질 느낌표: 모든 것 위
  for (const m of s.farm?.machines ?? []) {
    const c = project(p, (m.tx + m.w / 2) * TILE, (m.ty + m.h / 2) * TILE)
    const art = ROT_ART[facilitySprite(m.id)]
    const up = art && rotImage(art.sheet) ? art.views[view][5] : (SPRITES[facilitySprite(m.id)]?.h ?? m.h * TILE)
    drawMachineStateAt(ctx, m, Math.round(c.x), Math.round(c.y - up), t)
  }
  // 오늘 캘 수 있는 자원 칸(숲 오늘의 나무·폐광 바위): 세운 그림 위 끝에 반짝이(모든 것 위, 옛 시점 drawWorldLayer와 같다)
  for (const n of s.readyNodes ?? []) {
    const c = project(p, (n.tx + 0.5) * TILE, (n.ty + 0.5) * TILE)
    let up = TILE - 3
    if (n.kind === 'tree') {
      const art = ROT_ART[variantOf('tree', TREE_VARIANTS, n.tx, n.ty)]
      up = art && rotImage(art.sheet) ? art.views[view][5] : 2 * TILE - 7
    }
    drawNodeReadyAt(ctx, Math.round(c.x), Math.round(c.y - up), t)
  }
  if (s.holding) drawHeld(ctx, s.holding, Math.round(me.x), py, t, s.holdingShiny)
  for (const o of s.others ?? []) {
    if (!o.holding) continue
    const sp = project(p, Math.round(o.pos.x), Math.round(o.pos.y))
    drawHeld(ctx, o.holding, Math.round(sp.x), Math.round(sp.y) - PLAYER_H, t, o.holdingShiny)
  }
  if (b && s.phase === 'bite') drawSprite(ctx, 'bang', b.x + 3, b.y - 28 - (Math.floor(t / 120) % 2), 2)

  drawOverlay(ctx, s, Math.round(me.x), Math.round(me.y), w, h)
}

/** 타일 사각형이 화면 타일 범위 [tx0..tx1]×[ty0..ty1]과 겹치는가 */
const rectInView = (r: Rect, tx0: number, ty0: number, tx1: number, ty1: number): boolean =>
  r.tx <= tx1 && r.tx + r.w - 1 >= tx0 && r.ty <= ty1 && r.ty + r.h - 1 >= ty0

/**
 * 잠긴 문과 선착장의 배(월드 좌표, 캐릭터·찌보다 먼저). 정적 캐시에는 넣지 않아 지역이 열려도 캐시를 다시 만들지 않는다.
 * 무너진 다리는 칸마다 물(물결 박자 그대로)을 깔고 끊긴 판자를 얹는다. 돌무더기는 캐시의 바닥 위에 바로 얹는다.
 * 같은 그림이 줄지어 보이지 않게 칸마다 좌우를 번갈아 뒤집는다.
 */
function drawPlaces(ctx: CanvasRenderingContext2D, s: WorldScene, k: number, tx0: number, ty0: number, tx1: number, ty1: number, rot = false): void {
  for (const gate of s.map.gates) {
    if (s.opened.has(gate.area) || !rectInView(gate.tiles, tx0, ty0, tx1, ty1)) continue
    const { tiles } = gate
    for (let ty = tiles.ty; ty < tiles.ty + tiles.h; ty++) {
      for (let tx = tiles.tx; tx < tiles.tx + tiles.w; tx++) {
        const kind = tileAt(s.map, tx, ty)
        if (gate.look === 'broken-bridge' && kind !== null && WATER_GROUND.has(kind)) {
          drawSprite(ctx, `${WATER_SPRITE[kind] ?? 'water'}-${(k + tx + ty * 3) % 2}`, tx * TILE, ty * TILE, 1)
        }
        drawSprite(ctx, `gate-${gate.look}`, tx * TILE, ty * TILE, 1, (tx + ty) % 2 === 1 ? { flipX: true } : undefined)
      }
    }
  }
  const boatW = Math.ceil(SPRITES.boat.w / TILE)
  // 돌려 보는 시점은 나룻배를 8방향 모델로 세운다(collectUprights)
  if (rot) return
  for (const dock of s.map.docks) {
    if (!rectInView({ tx: dock.boat.tx, ty: dock.boat.ty, w: boatW, h: 1 }, tx0, ty0, tx1, ty1)) continue
    // 물 타일과 같은 박자로 1px 출렁인다
    drawSprite(ctx, 'boat', dock.boat.tx * TILE, dock.boat.ty * TILE + k, 1)
  }
}

/** 얼음 구멍(맵 캐시 밖, 매 프레임)과 뚫는 중인 금. 구멍은 방문 동안 최대 3개라 싸다 */
function drawHoles(ctx: CanvasRenderingContext2D, s: WorldScene, k: number, tx0: number, ty0: number, tx1: number, ty1: number): void {
  for (const key of s.dyn?.holes ?? []) {
    const [tx, ty] = key.split(',').map(Number)
    if (tx < tx0 || tx > tx1 || ty < ty0 || ty > ty1) continue
    drawSprite(ctx, `tile-hole-${(k + tx + ty * 3) % 2}`, tx * TILE, ty * TILE, 1)
  }
  const d = s.drill
  if (d) drawSprite(ctx, `drill-${drillStage(d.ms)}`, d.tx * TILE, d.ty * TILE, 1)
}

/** 순간이동기 탑: 구조물 칸(2×2) 왼쪽 위에서 한 칸 위부터 그린다(탑 끝이 위 칸으로 솟는다). 켜져 있으면 등롱 불빛을 얹는다 */
function drawTeleporter(ctx: CanvasRenderingContext2D, s: WorldScene, r: Rect, k: number): void {
  const x = r.tx * TILE
  const y = (r.ty + r.h) * TILE - SPRITES.teleporter.h
  drawSprite(ctx, 'teleporter', x, y, 1)
  if (s.teleporterOn) drawSprite(ctx, `teleporter-glow-${k}`, x, y, 1)
}

/** 동상 명판(HTML 이름표)의 기준점: 받침대 칸 아래 가운데(월드 px). 명판은 여기서 아래로 붙는다 */
export const statuePlateAt = (): Vec => ({ x: STATUE_TILE.tx * TILE + TILE / 2, y: (STATUE_TILE.ty + 1) * TILE })

/** 등대와 동상을 깊이 목록에 넣는다(마을 맵 전용, 그림은 lighthouseArt.ts) */
function pushVault(ctx: CanvasRenderingContext2D, s: WorldScene, tall: { key: number; draw: () => void }[], tx0: number, ty0: number, tx1: number, ty1: number): void {
  const name = LIGHTHOUSE_SPRITE(s.vault?.stage ?? 0)
  const lh = SPRITES[name]
  const bottom = (VAULT_TILES.ty + VAULT_TILES.h) * TILE
  const rows = Math.ceil(lh.h / TILE)
  if (rectInView({ tx: VAULT_TILES.tx, ty: VAULT_TILES.ty + VAULT_TILES.h - rows, w: VAULT_TILES.w, h: rows }, tx0, ty0, tx1, ty1)) {
    tall.push({ key: bottom, draw: () => drawSprite(ctx, name, VAULT_TILES.tx * TILE, bottom - lh.h, 1) })
  }
  // 받침대는 칸 위로 솟고 위에 캐릭터(24줄)가 서며, 명판은 양옆으로 넘칠 수 있다
  if (!rectInView({ tx: STATUE_TILE.tx - 1, ty: STATUE_TILE.ty - 3, w: 3, h: 4 }, tx0, ty0, tx1, ty1)) return
  const top = s.vault?.top ?? null
  tall.push({ key: (STATUE_TILE.ty + 1) * TILE, draw: () => drawStatue(ctx, top) })
}

/** 동상 캐릭터 그림. 1위의 캐릭터 문자열이 바뀔 때만 다시 푼다(매 프레임 decodeOutfit을 피한다) */
let statueFigure: { avatar: string; sprite: Sprite | undefined } | null = null
function statueSprite(avatar: string): Sprite | undefined {
  if (statueFigure?.avatar !== avatar) statueFigure = { avatar, sprite: playerSprites(decodeOutfit(avatar))['player-idle-down'] }
  return statueFigure.sprite
}

/** 받침대(칸 아래 끝에 맞춤)와 그 위 1위 캐릭터(프로필 캐릭터 값을 친구 캐릭터와 같은 합성으로). 이름은 HTML 명판(statuePlateAt) */
function drawStatue(ctx: CanvasRenderingContext2D, top: SceneVault['top']): void {
  drawStatueAt(ctx, top, STATUE_TILE.tx * TILE, (STATUE_TILE.ty + 1) * TILE)
}

/** 받침대 왼쪽 x·아래 끝 y에 맞춰 그린다(돌려 보는 시점은 자리 아래 끝을 돌린 화면 좌표) */
function drawStatueAt(ctx: CanvasRenderingContext2D, top: SceneVault['top'], x: number, bottom: number): void {
  const plinth = SPRITES['statue-plinth']
  const py = bottom - plinth.h
  drawSprite(ctx, 'statue-plinth', x, py, 1)
  if (!top) return
  if (top.avatar !== null) {
    const figure = statueSprite(top.avatar)
    // 그림 맨 아래 줄(장화 밑)이 받침대 윗면에 닿는다
    if (figure) drawSpriteData(ctx, figure, x + (TILE - PLAYER_W) / 2, py + PLINTH_TOP + 1 - PLAYER_H, 1)
  }
}

/** 월드 좌표로 그리는 움직이는 것들 */
const FAME_C = { gold: '#c9a54a', goldDark: '#8a6d2a', board: '#7a5232', boardLight: '#a8774a', glass: '#d8e7ee', face: '#9aa3ab', plate: '#e9e2cf' }
const faceCache = new Map<string, Sprite>()
/** 캐릭터 기록 문자열 → 정면 그림의 머리(가운데 12×12) */
function faceOf(avatar: string): Sprite {
  const hit = faceCache.get(avatar)
  if (hit) return hit
  const full = composePose('player-idle-down', decodeOutfit(avatar))
  const sp: Sprite = { ...full, w: 12, h: 12, rows: full.rows.slice(0, 12).map((r) => r.slice(2, 14)) }
  faceCache.set(avatar, sp)
  return sp
}

export type GalleryScene = {
  exhibits: readonly { tx: number; ty: number; species: string; shiny?: true }[]
  tape: readonly { tx: number; ty: number; w: number; h: number }[]
  /** 적용한 테마(배경을 산 경우만)와 그 테마에서 산 바닥·조명 */
  theme: { id: ThemeId; floor: boolean; light: boolean } | null
}
/** 전시관 그림 입력: 전시한 어종의 받침대 칸, 확장 단계보다 뒤 구역, 테마 외형 */
export function galleryScene(g: Pick<Gallery, 'exhibits' | 'shinyExhibits' | 'expansions' | 'theme' | 'projects'>): GalleryScene {
  return {
    exhibits: g.exhibits.flatMap((id) => (HALL2_PEDESTALS[id] ? [{ ...HALL2_PEDESTALS[id], species: id, ...(g.shinyExhibits?.includes(id) ? { shiny: true as const } : {}) }] : [])),
    tape: HALL2_WINGS.slice(g.expansions),
    theme: themeLook(g),
  }
}
/** 테마 벽 무늬(3×3, '#' = motif 색). 위쪽 벽 아래 띠에 반복한다 */
const THEME_MOTIF: Readonly<Record<ThemeId, readonly string[]>> = {
  sea: ['#..', '.#.', '..#'],
  forest: ['.#.', '###', '.#.'],
  volcano: ['.#.', '#.#', '...'],
  snow: ['#.#', '.#.', '#.#'],
  coral: ['#.#', '###', '.#.'],
  abyss: ['.#.', '#.#', '.#.'],
}
/** 회관 2층 벽 구획(gallery.py): 전시관(x0~34) 폭·높이, 위 벽 창 x(2칸 폭), 왼쪽 벽 액자 줄. 오른쪽 엘리베이터·계단 구역은 칠하지 않는다 */
const HALL2_W = (HALL2_GALLERY_RIGHT + 1) * TILE - 4
const HALL2_H = 18 * TILE
const HALL2_WINDOWS = [2, 7, 12, 17, 22, 27].map((k) => k * TILE)
const HALL2_FRAME_ROWS = [3, 8, 12]
/** 테마 배경: 위 벽 면(창 사이)과 옆·아래 벽을 테마 색으로, 위 벽 아래 띠에 무늬 */
function drawThemeWalls(ctx: CanvasRenderingContext2D, id: ThemeId): void {
  const L = THEME_LOOK[id]
  rect(ctx, 0, 0, HALL2_W, 4, L.wall)
  let x = 0
  for (const wx of HALL2_WINDOWS) {
    rect(ctx, x, 4, wx - x, TILE - 4, L.wallDark)
    x = wx + 2 * TILE + 1
  }
  rect(ctx, x, 4, HALL2_W - x, TILE - 4, L.wallDark)
  const motif = THEME_MOTIF[id]
  for (let mx = 2; mx < HALL2_W - 3; mx += 6) {
    if (HALL2_WINDOWS.some((wx) => mx + 3 > wx && mx < wx + 2 * TILE + 1)) continue
    motif.forEach((row, yy) => [...row].forEach((ch, xx) => ch === '#' && rect(ctx, mx + xx, 9 + yy, 1, 1, L.motif)))
  }
  let y = TILE
  for (const fr of HALL2_FRAME_ROWS) {
    rect(ctx, 0, y, TILE, fr * TILE - y, L.wall)
    y = fr * TILE + TILE + 5
  }
  rect(ctx, 0, y, TILE, HALL2_H - TILE - y, L.wall)
  rect(ctx, 0, HALL2_H - TILE, HALL2_W, TILE, L.wall)
  rect(ctx, 0, HALL2_H - TILE, HALL2_W, 4, L.wallDark)
}
/** 테마 바닥: 걷는 대리석 칸(HALL2_THEME_FLOOR)을 테마 체크로 덮는다 */
function drawThemeFloor(ctx: CanvasRenderingContext2D, id: ThemeId): void {
  const L = THEME_LOOK[id]
  for (const f of HALL2_THEME_FLOOR) rect(ctx, f.tx * TILE, f.ty * TILE, TILE, TILE, (f.tx + f.ty) % 2 ? L.floorA : L.floorB)
}
/** 테마 조명·연출: tMs로만 정해지는 입자 24개(같은 시각이면 같은 그림) */
export function themeParticles(id: ThemeId, tMs: number): { x: number; y: number; on: boolean }[] {
  const fx = THEME_LOOK[id].fx
  const top = TILE
  const h = HALL2_H - 2 * TILE
  const w = HALL2_GALLERY_RIGHT * TILE
  return Array.from({ length: 24 }, (_, i) => {
    const x0 = TILE + 6 + ((i * 97) % (w - 12))
    const y0 = top + 4 + ((i * 53) % (h - 8))
    const ph = tMs / 1000 + i * 0.7
    if (fx === 'snow') return { x: x0 + Math.round(Math.sin(ph) * 3), y: top + Math.floor((y0 - top + tMs * 0.02) % h), on: true }
    if (fx === 'ember' || fx === 'bubble') return { x: x0 + Math.round(Math.sin(ph * 1.3) * 2), y: top + h - 1 - Math.floor((h - 1 - (y0 - top) + tMs * (fx === 'ember' ? 0.03 : 0.015)) % h), on: true }
    if (fx === 'firefly') return { x: x0 + Math.round(Math.sin(ph) * 6), y: y0 + Math.round(Math.cos(ph * 0.8) * 4), on: Math.sin(ph * 2) > -0.2 }
    // glint·sparkle: 제자리에서 깜빡
    return { x: x0, y: y0, on: Math.floor(tMs / 250 + i * 3) % 6 === 0 }
  })
}
function drawThemeLight(ctx: CanvasRenderingContext2D, id: ThemeId, tMs: number): void {
  const L = THEME_LOOK[id]
  for (const p of themeParticles(id, tMs)) {
    if (!p.on) continue
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    if (L.fx === 'glint' || L.fx === 'sparkle') {
      rect(ctx, x - 1, y, 3, 1, L.fxColor)
      rect(ctx, x, y - 1, 1, 3, L.fxColor)
    } else if (L.fx === 'ember') rect(ctx, x, y, 1, 2, L.fxColor)
    else rect(ctx, x, y, 2, 2, L.fxColor)
  }
}
const GALLERY_C = { glass: '#d8f0f7', glassEdge: '#9fd0e0', tapeA: '#f2c14e', tapeB: '#2a2135' }
/**
 * 받침대 칸(tx, ty) 위 유리 상자와 물고기 자리(논리 px). 물고기 그림(w×h, 왼쪽 위 기준)이 안쪽 유리에 딱 맞게 들어가고,
 * 상자는 받침대 칸 가운데에 서서 위로 6px 솟는다. 16×16 물고기면 상자는 칸보다 양옆 1px 넓다(이웃 받침대는 2칸 이상 떨어져 있다).
 */
export function exhibitBox(tx: number, ty: number, w: number, h: number): { edge: Box; inner: Box; fish: { x: number; y: number } } {
  const cx = tx * TILE + TILE / 2
  const top = ty * TILE - 6
  const iw = Math.max(w, TILE - 4)
  const inner: Box = { x: cx - iw / 2, y: top + 1, w: iw, h: Math.max(h, TILE) }
  const edge: Box = { x: inner.x - 1, y: top, w: inner.w + 2, h: inner.h + 2 }
  const fish = { x: inner.x + Math.floor((inner.w - w) / 2), y: inner.y + Math.floor((inner.h - h) / 2) }
  return { edge, inner, fish }
}
/** 전시관 덧그림: 받침대 위 유리 상자 + 물고기, 확장 전 구역은 노랑·검정 사선 테이프 테두리 */
function drawGallery(ctx: CanvasRenderingContext2D, g: GalleryScene): void {
  if (g.theme) {
    drawThemeWalls(ctx, g.theme.id)
    if (g.theme.floor) drawThemeFloor(ctx, g.theme.id)
  }
  for (const e of g.exhibits) {
    const sp = SPRITES[`fish-${e.species}`]
    const b = exhibitBox(e.tx, e.ty, sp?.w ?? 0, sp?.h ?? 0)
    rect(ctx, b.edge.x, b.edge.y, b.edge.w, b.edge.h, GALLERY_C.glassEdge)
    rect(ctx, b.inner.x, b.inner.y, b.inner.w, b.inner.h, GALLERY_C.glass)
    if (sp) drawSprite(ctx, `fish-${e.species}`, b.fish.x, b.fish.y, 1, { shiny: e.shiny })
  }
  for (const t of g.tape) {
    const x0 = t.tx * TILE
    const y0 = t.ty * TILE
    const w = t.w * TILE
    const h = t.h * TILE
    for (let i = 0; i < w; i += 4) {
      const c = (i / 4) % 2 ? GALLERY_C.tapeA : GALLERY_C.tapeB
      rect(ctx, x0 + i, y0, 4, 2, c)
      rect(ctx, x0 + i, y0 + h - 2, 4, 2, c)
    }
    for (let j = 0; j < h; j += 4) {
      const c = (j / 4) % 2 ? GALLERY_C.tapeA : GALLERY_C.tapeB
      rect(ctx, x0, y0 + j, 2, 4, c)
      rect(ctx, x0 + w - 2, y0 + j, 2, 4, c)
    }
  }
}

const FAC_C = {
  rock: '#7d7a83', rockL: '#a3a0a8', rockD: '#55525c', foam: '#e8f6fb',
  sand: '#e9d6a3', sandD: '#cdb47c', grass: '#79b55a', grassD: '#4f8a3c',
  white: '#f4f1ea', red: '#c8443c', redD: '#93302b', iron: '#3b3f4a', glassL: '#fff2a8', glassOff: '#9fb7c4', beam: '#fff6c9',
  pool: '#5cc6c8', poolL: '#9be3e0', stone: '#9a948a', stoneL: '#c4beb2', steam: '#f2f6f8', trunk: '#7a5634', leaf: '#3f7f46', blossom: '#f2a6c0',
  dome: '#9fd6ee', domeL: '#d9f2fb', domeD: '#5a9fc0', ring: '#4a5262', ringL: '#6d778a', bubble: '#d4f1fb', lamp: '#ffd36a',
} as const
/** 가로 띠(행마다 [왼쪽 여백, 폭])로 둥근 모양을 칠한다 */
function spans(ctx: CanvasRenderingContext2D, x: number, y: number, rows: readonly (readonly [number, number])[], color: string): void {
  rows.forEach(([l, w], i) => rect(ctx, x + l, y + i, w, 1, color))
}
const oval = (w: number, h: number): [number, number][] =>
  Array.from({ length: h }, (_, i) => {
    const t = (i + 0.5) / h * 2 - 1
    const half = Math.round((w / 2) * Math.sqrt(1 - t * t))
    return [Math.round(w / 2) - half, 2 * half]
  })
/** 섬 시설(바다 위 바위섬). x·y는 자리 왼쪽 위 월드 픽셀, night는 0~1 */
function drawFacility(ctx: CanvasRenderingContext2D, id: FacilityId, x: number, y: number, tMs: number, night: number): void {
  const C = FAC_C
  if (id === 'lighthouse') {
    // 바위섬(3×3칸 아래쪽) + 흰·빨강 줄무늬 탑(위로 솟음) + 등롱
    spans(ctx, x + 2, y + 26, oval(44, 22), C.foam)
    spans(ctx, x + 4, y + 26, oval(40, 19), C.rockD)
    spans(ctx, x + 5, y + 25, oval(38, 16), C.rock)
    rect(ctx, x + 10, y + 28, 6, 3, C.rockL); rect(ctx, x + 32, y + 32, 5, 2, C.rockL); rect(ctx, x + 22, y + 36, 4, 2, C.rockL)
    const tx = x + 18
    for (let i = 0; i < 6; i++) rect(ctx, tx, y + 30 - i * 7 - 7, 12, 7, i % 2 ? C.red : C.white)
    rect(ctx, tx + 9, y - 12, 3, 42, 'rgba(0,0,0,0.12)')
    rect(ctx, tx - 3, y - 14, 18, 3, C.iron)
    rect(ctx, tx + 1, y - 22, 10, 8, C.iron)
    const on = night > 0.2 || Math.floor(tMs / 900) % 2 === 0
    rect(ctx, tx + 2, y - 21, 8, 6, on ? C.glassL : C.glassOff)
    spans(ctx, tx, y - 28, [[4, 4], [2, 8], [1, 10], [0, 12]].map(([l, w]) => [l, w] as const), C.redD)
    if (night > 0.2) {
      // 도는 빛줄기: 왼쪽·오른쪽으로 번갈아 뻗는다
      const dir = Math.sin(tMs / 700) >= 0 ? 1 : -1
      const len = 10 + Math.round(Math.abs(Math.sin(tMs / 700)) * 22)
      for (let k = 0; k < len; k += 2) rect(ctx, dir > 0 ? tx + 10 + k : tx + 2 - k - 2, y - 19 - Math.floor(k / 6), 2, 2 + Math.floor(k / 6) * 2, C.beam)
    }
    return
  }
  if (id === 'spring') {
    // 모래·풀 섬(4×3칸) + 돌 테두리 온천 + 김 + 벚나무
    spans(ctx, x + 1, y + 3, oval(62, 44), C.foam)
    spans(ctx, x + 3, y + 4, oval(58, 40), C.sandD)
    spans(ctx, x + 4, y + 4, oval(56, 38), C.sand)
    spans(ctx, x + 8, y + 7, oval(48, 30), C.grass)
    rect(ctx, x + 12, y + 30, 6, 2, C.grassD); rect(ctx, x + 44, y + 14, 5, 2, C.grassD)
    spans(ctx, x + 18, y + 17, oval(30, 18), C.stone)
    spans(ctx, x + 20, y + 18, oval(26, 16), C.stoneL)
    spans(ctx, x + 22, y + 20, oval(22, 12), C.pool)
    rect(ctx, x + 27, y + 23, 6, 1, C.poolL); rect(ctx, x + 35, y + 27, 4, 1, C.poolL)
    for (let k = 0; k < 3; k++) {
      const ph = ((tMs / 1600 + k / 3) % 1)
      const sx = x + 26 + k * 6 + Math.round(Math.sin(tMs / 500 + k) * 1.5)
      const sy = y + 20 - Math.round(ph * 16)
      if (ph < 0.85) {
        rect(ctx, sx, sy, 4, 3, C.steam)
        rect(ctx, sx + 1, sy - 1, 2, 1, C.steam)
      }
    }
    rect(ctx, x + 11, y + 10, 3, 12, C.trunk)
    spans(ctx, x + 4, y - 2, oval(18, 14), C.leaf)
    for (const [bx, by] of [[8, 1], [14, 3], [10, 6], [17, 7], [7, 8]] as const) rect(ctx, x + bx, y + by, 2, 2, C.blossom)
    rect(ctx, x + 48, y + 22, 4, 3, C.stone); rect(ctx, x + 47, y + 24, 6, 2, C.stoneL)
    return
  }
  // observatory: 바다에 반쯤 잠긴 유리 돔(4×3칸) + 쇠 테두리 + 둥근 창 불빛 + 올라오는 거품
  spans(ctx, x + 2, y + 18, oval(60, 26), C.foam)
  spans(ctx, x + 4, y + 20, oval(56, 22), C.ring)
  spans(ctx, x + 6, y + 20, oval(52, 18), C.ringL)
  const dome: [number, number][] = Array.from({ length: 22 }, (_, i) => {
    const t = 1 - i / 22
    const half = Math.round(22 * Math.sqrt(1 - t * t))
    return [24 - half, 2 * half]
  })
  spans(ctx, x + 8, y + 6, dome, C.domeD)
  spans(ctx, x + 10, y + 8, dome.slice(0, 20).map(([l, w]) => [l, Math.max(0, w - 4)] as [number, number]), C.dome)
  rect(ctx, x + 20, y + 11, 3, 8, C.domeL); rect(ctx, x + 24, y + 9, 6, 2, C.domeL)
  rect(ctx, x + 31, y + 6, 2, 22, C.ring); rect(ctx, x + 10, y + 18, 44, 2, C.ring)
  const lit = night > 0.2
  for (const px of [16, 28, 40]) {
    rect(ctx, x + px, y + 22, 6, 5, C.ring)
    rect(ctx, x + px + 1, y + 23, 4, 3, lit ? C.lamp : C.domeD)
  }
  for (let k = 0; k < 4; k++) {
    const ph = ((tMs / 2200 + k / 4) % 1)
    const bx = x + 6 + k * 15 + Math.round(Math.sin(tMs / 600 + k * 2) * 2)
    const by = y + 44 - Math.round(ph * 14)
    if (ph < 0.9) rect(ctx, bx, by, 2, 2, C.bubble)
  }
}

/** 명예의 전당 벽 전시(1줄): 박제는 나무 판 + 물고기, 액자는 금테 + 1위 얼굴(없으면 빈 얼굴) */
function drawFame(ctx: CanvasRenderingContext2D, frames: readonly FameFrame[]): void {
  for (const f of frames) {
    const y = (f.ty ?? FAME_ROW) * TILE
    const x = f.tx * TILE
    if (f.look === 'mount') {
      rect(ctx, x + 2, y + 1, 2 * TILE - 4, TILE - 2, FAME_C.board)
      rect(ctx, x + 4, y + 3, 2 * TILE - 8, TILE - 6, FAME_C.boardLight)
      if (f.species && SPRITES[`fish-${f.species}`]) drawSprite(ctx, `fish-${f.species}`, x + TILE / 2, y, 1)
      rect(ctx, x + 10, y + TILE, 12, 2, FAME_C.plate)
      continue
    }
    rect(ctx, x + 1, y + 1, TILE - 2, TILE - 2, FAME_C.gold)
    rect(ctx, x + 2, y + 2, TILE - 4, TILE - 4, FAME_C.glass)
    if (f.avatar) drawSpriteData(ctx, faceOf(f.avatar), x + 2, y + 2, 1)
    else {
      rect(ctx, x + 5, y + 4, 6, 5, FAME_C.face)
      rect(ctx, x + 4, y + 10, 8, 3, FAME_C.face)
    }
    rect(ctx, x + 4, y + TILE, 8, 2, f.empty ? FAME_C.goldDark : FAME_C.plate)
  }
}

function drawWorldLayer(ctx: CanvasRenderingContext2D, s: WorldScene, pose: Pose, px: number, py: number, cam: Vec, w: number, h: number): void {
  const t = s.tMs
  const b = s.bobber ? { x: Math.round(s.bobber.x), y: Math.round(s.bobber.y) } : null
  const rodHeld = (s.held ?? 'rod') === 'rod'
  const tip = rodHeld ? rodTip(pose, px, py) : null
  const tx0 = Math.floor(cam.x / TILE)
  const tx1 = Math.floor((cam.x + w - 1) / TILE)
  const ty0 = Math.floor(cam.y / TILE)
  const ty1 = Math.floor((cam.y + h - 1) / TILE) + 1

  // 바닥에 붙은 것(잠긴 문·배·얼음 구멍·뚫는 금)이 맨 먼저
  if (s.map.backdrop && s.fame) drawFame(ctx, s.fame)
  if (s.map.backdrop && s.gallery) drawGallery(ctx, s.gallery)
  if (s.map.backdrop && s.gallery?.theme?.light) drawThemeLight(ctx, s.gallery.theme.id, t)
  if (s.facilities) for (const f of s.facilities) drawFacility(ctx, f.id, f.tx * TILE, f.ty * TILE, t, nightLevel(s.cond.gameMinute))
  if (s.farm) drawFarmGround(ctx, s.farm, tx0, ty0, tx1, ty1)
  drawPlaces(ctx, s, waterFrame(t), tx0, ty0, tx1, ty1)
  drawMineFixtures(ctx, s)
  drawBombs(ctx, s)
  drawHoles(ctx, s, waterFrame(t), tx0, ty0, tx1, ty1)

  // 물 위 요소(물결·찌·줄)는 캐릭터보다 먼저
  if (b && rodHeld) drawBobber(ctx, s, b, tip)


  // 캐릭터와 서 있는 것들(나무·야자수 윗부분, 순간이동기 탑): 기준선이 캐릭터 발 이하면 캐릭터 뒤(먼저), 아니면 앞
  const tall: { key: number; draw: () => void }[] = []
  const stumps = stumpSet(s.map)
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const kind = tileAt(s.map, tx, ty)
      const name = kind === null || (kind === 'tree' && stumps.has(`${tx},${ty}`)) ? undefined : tallOf(s.map)[kind]
      if (name) tall.push({ key: ty * TILE + TREE_BASE, draw: () => drawSpritePart(ctx, name, tx * TILE, (ty - 1) * TILE, TREE_TOP) })
    }
  }
  // 키 큰 가구·꾸미기(그림이 한 칸보다 높다): 칸 아래 끝이 기준선, 그림 아래를 칸 아래에 맞추고 가로 가운데
  // 여러 칸 물건은 덮은 칸 아래 끝이 기준선이고 그림은 덮은 칸 가로 가운데에 맞춘다
  for (const p of s.map.props) {
    if (!standsUp(p)) continue
    const sp = SPRITES[p.sprite]
    const [w, h] = p.span ?? [1, 1]
    const bottom = (p.ty + h) * TILE
    const up = Math.ceil(sp.h / TILE)
    if (!rectInView({ tx: p.tx, ty: p.ty + h - up, w, h: up }, tx0, ty0, tx1, ty1)) continue
    tall.push({ key: bottom, draw: () => drawSprite(ctx, p.sprite, p.tx * TILE + Math.floor((w * TILE - sp.w) / 2), bottom - sp.h, 1) })
  }
  // 건물 외관은 땅과 함께 미리 그려 두지만 지붕이 사각형 위로 솟으므로, 건물 뒤(위쪽)에 선 캐릭터는 지붕에 가려지게 한 번 더 그린다
  const bd = s.map.building
  const bart = bd ? SPRITES[s.map.buildingSprite] : undefined
  if (bd && bart) {
    const up = Math.ceil(bart.h / TILE)
    const bottom = (bd.ty + bd.h) * TILE
    if (rectInView({ tx: bd.tx, ty: bd.ty + bd.h - up, w: bd.w, h: up }, tx0, ty0, tx1, ty1)) {
      tall.push({ key: bottom, draw: () => drawSprite(ctx, s.map.buildingSprite, bd.tx * TILE, bottom - bart.h, 1) })
    }
  }
  const tp = s.map.teleporter
  // 탑 끝이 한 칸 위로 솟으므로 그 줄까지 화면에 걸치면 그린다. 기준선은 구조물 칸 아래 끝(캐릭터는 그 칸에 설 수 없다)
  if (tp && rectInView({ ...tp.tiles, ty: tp.tiles.ty - 1, h: tp.tiles.h + 1 }, tx0, ty0, tx1, ty1)) {
    tall.push({ key: (tp.tiles.ty + tp.tiles.h) * TILE, draw: () => drawTeleporter(ctx, s, tp.tiles, waterFrame(t)) })
  }
  // 마을 등대(터 3×3칸 아래 끝이 기준선)와 후원자 동상(받침대 칸 아래 끝이 기준선). 캐릭터는 두 곳에 설 수 없다
  if (s.map.id === 'village') pushVault(ctx, s, tall, tx0, ty0, tx1, ty1)
  // 농장의 서 있는 물건(표지판·건물·창고·우리 앞 울타리): 차지한 칸 아래 끝(+ z)이 기준선, 그림은 아래 끝을 맞추고 가로 가운데
  for (const p of s.farm?.props ?? []) {
    const sp = SPRITES[p.sprite]
    if (!sp) continue
    const bottom = (p.ty + p.h) * TILE
    const x = p.tx * TILE + Math.floor((p.w * TILE - sp.w) / 2)
    const y = bottom - sp.h
    const tl = Math.floor(x / TILE)
    const tt = Math.floor(y / TILE)
    if (!rectInView({ tx: tl, ty: tt, w: Math.ceil((x + sp.w) / TILE) - tl, h: p.ty + p.h - tt }, tx0, ty0, tx1, ty1)) continue
    tall.push({ key: bottom + (p.z ?? 0), draw: () => drawSprite(ctx, p.sprite, x, y, 1) })
  }
  // 우리 안 가축: 우리 그림 바로 뒤(기준선 = 우리 아래 끝), 우리 안에서는 발이 아래인 마리가 앞
  for (const a of s.farm?.animals ?? []) {
    const p = animalPos(a.id, a.box, t)
    const sp = SPRITES[animalSprite(a.kind)]
    const aw = sp?.w ?? TILE
    const ah = sp?.h ?? TILE
    if (p.x + aw < tx0 * TILE || p.x > (tx1 + 1) * TILE || p.y + ah < ty0 * TILE || p.y > (ty1 + 1) * TILE) continue
    const hop = p.moving && Math.floor(t / WALK_FRAME_MS) % 2 ? 1 : 0
    tall.push({ key: a.base + 0.001 + (p.y + ah) / 1e5, draw: () => {
      rect(ctx, p.x + 2, p.y + ah - 2, aw - 4, 2, C.groundShadow)
      drawSprite(ctx, animalSprite(a.kind), p.x, p.y - hop, 1, p.flip ? { flipX: true } : undefined)
    } })
  }
  // 기준선 순으로 그린다(이동기 바로 아래 칸의 나무처럼 훑은 순서와 깊이가 다른 경우)
  // 같은 지역 친구: 발 기준선으로 나무·탑과 함께 깊이를 맞춘다. 같은 높이면 친구가 먼저(내 캐릭터가 위)
  for (const o of s.others ?? []) {
    const ox = Math.round(o.pos.x) - PLAYER_W / 2
    const oy = Math.round(o.pos.y) - PLAYER_H
    if (ox + PLAYER_W < tx0 * TILE || ox > (tx1 + 1) * TILE || oy + PLAYER_H < ty0 * TILE || oy > (ty1 + 1) * TILE) continue
    tall.push({ key: o.pos.y - 0.001, draw: () => drawPeer(ctx, o, ox, oy) })
  }
  tall.sort((a, b) => a.key - b.key)
  const feet = s.player.pos.y
  for (const it of tall) if (it.key <= feet) it.draw()
  drawPlayer(ctx, s, pose, px, py, tip)
  for (const it of tall) if (it.key > feet) it.draw()

  // 오늘 캘 수 있는 자원 칸: 위에 반짝이가 떠서 오르내린다(나무보다도 위)
  for (const n of s.readyNodes ?? []) drawNodeReady(ctx, n, t)
  // 농장 설비 상태: 다 된 것이 있으면 위에 말풍선, 도는 중이면 김이 오른다(나무·캐릭터보다 위)
  for (const m of s.farm?.machines ?? []) if (rectInView({ tx: m.tx, ty: m.ty - 2, w: m.w, h: m.h + 2 }, tx0, ty0, tx1, ty1)) drawMachineState(ctx, m, t)

  // 자랑으로 든 물고기는 나무보다도 위(누가 무엇을 들었는지 가려지지 않게). 모르는 어종은 그리지 않는다
  if (s.holding) drawHeld(ctx, s.holding, Math.round(s.player.pos.x), py, t, s.holdingShiny)
  for (const o of s.others ?? []) if (o.holding) drawHeld(ctx, o.holding, Math.round(o.pos.x), Math.round(o.pos.y) - PLAYER_H, t, o.holdingShiny)

  // 입질 느낌표는 찌 위, 나무보다도 위
  if (b && s.phase === 'bite') {
    const hop = Math.floor(t / 120) % 2
    drawSprite(ctx, 'bang', b.x + 3, b.y - 28 - hop, 2)
  }
}

/** 찌·물결·줄(b = 찌 자리, tip = 낚싯대 끝. 같은 좌표계) */
function drawBobber(ctx: CanvasRenderingContext2D, s: WorldScene, b: Vec, tip: [number, number] | null): void {
  const t = s.tMs
  if (s.phase === 'waiting') {
    ripple(ctx, b.x, b.y + 2, 3 + ((t % 1400) / 1400) * 7, C.ripple)
  } else if (s.phase === 'bite') {
    ripple(ctx, b.x, b.y + 2, 4 + ((t % 500) / 500) * 4, C.ripple)
    ripple(ctx, b.x, b.y + 2, 9 + ((t % 500) / 500) * 4, C.foam)
  } else if (s.phase === 'lost') {
    ripple(ctx, b.x, b.y + 1, 5 + ((t % 1200) / 1200) * 8, C.ripple)
  }
  if (s.phase === 'waiting' || s.phase === 'bite') {
    const bob = s.phase === 'waiting' ? Math.floor(t / WATER_FRAME_MS) % 2 : 2 // 입질 때는 쑥 잠긴다
    if (tip) line(ctx, tip[0], tip[1], b.x, b.y - 5 + bob, C.line)
    drawSprite(ctx, 'bobber', b.x - 3, b.y - 5 + bob, 1)
  } else if (s.phase === 'fighting') {
    // 찌는 물속, 줄 끝에서 물보라가 좌우로 튄다
    const fx = b.x + Math.round(Math.sin(t / 260) * 6)
    ripple(ctx, fx, b.y, 6 + ((t % 400) / 400) * 3, C.ripple)
    if (tip) line(ctx, tip[0], tip[1], fx, b.y - 1, C.line)
    drawSprite(ctx, 'splash', fx - 4, b.y - 4 + (Math.floor(t / 120) % 2), 1)
  }
}

const FARM_C = { stake: '#8b5a2b', stakeTop: '#3b2a1e', rope: '#efe0b0', steam: '#eef2f5cc' }

/** 설비 위: done이면 "다 됨" 말풍선(오르내림), busy면 가운데에서 김 세 줄기가 차례로 오르며 옅어진다 */
function drawMachineState(ctx: CanvasRenderingContext2D, m: FarmMachine, t: number): void {
  const cx = m.tx * TILE + (m.w * TILE) / 2
  // 그림이 자리보다 높으면 그림 위 끝 기준(지붕 위)
  const top = (m.ty + m.h) * TILE - (SPRITES[facilitySprite(m.id)]?.h ?? m.h * TILE)
  drawMachineStateAt(ctx, m, cx, top, t)
}

/** 설비 상태를 그림 위 끝(cx 가운데, top 위 끝)에 */
function drawMachineStateAt(ctx: CanvasRenderingContext2D, m: FarmMachine, cx: number, top: number, t: number): void {
  if (m.state === 'done') {
    drawSprite(ctx, 'farm-done', cx - 6, top - 12 - (Math.floor(t / 500) % 2), 1)
    return
  }
  const CYCLE = 1800
  for (let i = 0; i < 3; i++) {
    const u = ((t + (i * CYCLE) / 3) % CYCLE) / CYCLE
    const size = u < 0.6 ? 2 : 3
    rect(ctx, cx - 1 + Math.round(Math.sin(u * 6 + i) * 2), top + 2 - Math.round(u * 12), size, size, FARM_C.steam)
  }
}

/** 공사 예정지 테두리: 네 모서리 말뚝과 그 사이 점선 줄(못 걷는 자리를 풀밭과 구분) */
function drawFootprint(ctx: CanvasRenderingContext2D, r: Rect): void {
  const x0 = r.tx * TILE + 2
  const y0 = r.ty * TILE + 3
  const x1 = (r.tx + r.w) * TILE - 4
  const y1 = (r.ty + r.h) * TILE - 4
  for (let x = x0 + 3; x < x1; x += 5) { rect(ctx, x, y0, 3, 1, FARM_C.rope); rect(ctx, x, y1, 3, 1, FARM_C.rope) }
  for (let y = y0 + 3; y < y1; y += 5) { rect(ctx, x0, y, 1, 3, FARM_C.rope); rect(ctx, x1, y, 1, 3, FARM_C.rope) }
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]] as const) {
    rect(ctx, x - 1, y - 2, 2, 5, FARM_C.stake)
    rect(ctx, x - 1, y - 2, 2, 1, FARM_C.stakeTop)
  }
}

/** 농장 바닥: 공사 예정지 테두리, 갈린 이랑 흙과 그 위 작물(단계 그림). 캐릭터보다 먼저 */
function drawFarmGround(ctx: CanvasRenderingContext2D, f: FarmScene, tx0: number, ty0: number, tx1: number, ty1: number, crops = true): void {
  for (const r of f.footprints) if (rectInView(r, tx0, ty0, tx1, ty1)) drawFootprint(ctx, r)
  for (const r of f.soil) {
    if (!rectInView(r, tx0, ty0, tx1, ty1)) continue
    for (let ty = r.ty; ty < r.ty + r.h; ty++) for (let tx = r.tx; tx < r.tx + r.w; tx++) drawSprite(ctx, soilSprite(tx - r.tx, r.w), tx * TILE, ty * TILE, 1)
  }
  if (crops) for (const c of f.crops) {
    if (c.tx < tx0 || c.tx > tx1 || c.ty < ty0 || c.ty > ty1) continue
    drawSprite(ctx, cropSprite(c.crop, c.stage), c.tx * TILE, c.ty * TILE, 1)
  }
}

/** 머리 위로 든 물고기(월드 좌표, 잡았을 때 그림과 같은 2배·반짝임). cx = 캐릭터 가운데 x, top = 캐릭터 그림 위 끝 y */
function drawHeld(ctx: CanvasRenderingContext2D, species: string, cx: number, top: number, t: number, shiny = false): void {
  const name = `fish-${species}`
  const fish = SPRITES[name]
  if (!fish) return
  const fx = cx - fish.w
  const fy = top - fish.h * 2 - 2 - (Math.floor(t / 400) % 2)
  drawSprite(ctx, name, fx, fy, 2, { shiny })
  const blink = Math.floor(t / 250) % 2
  drawSprite(ctx, 'sparkle', fx - 6, fy + (blink ? 2 : 8), 1)
  drawSprite(ctx, 'sparkle', fx + fish.w * 2 + 1, fy + (blink ? 10 : 4), 1)
}

/** 친구 캐릭터: 낚시 중이면 던진 자세, 아니면 내 캐릭터와 같은 대기·걷기 규칙. 찌·줄은 그리지 않는다 */
function drawPeer(ctx: CanvasRenderingContext2D, o: ScenePeer, px: number, py: number, pd?: PoseDir): void {
  const pose = poseFor(o.act === 'fish' ? 'waiting' : 'idle', o, o.swingMs, pd)
  rect(ctx, px + 3, py + PLAYER_H - 2, 10, 3, C.groundShadow)
  const flip = pose.flipX ? { flipX: true } : undefined
  const dressed = playerSprites(o.outfit, o.held)[pose.name]
  if (dressed) drawSpriteData(ctx, dressed, px, py, 1, flip)
  else drawSprite(ctx, pose.name, px, py, 1, flip)
}

function drawPlayer(ctx: CanvasRenderingContext2D, s: WorldScene, pose: Pose, px: number, py: number, tip: [number, number] | null): void {
  // 발밑 그림자
  rect(ctx, px + 3, py + PLAYER_H - 2, 10, 3, C.groundShadow)
  const flip = pose.flipX ? { flipX: true } : undefined
  const dressed = s.outfit ? playerSprites(s.outfit, s.held)[pose.name] : undefined
  if (dressed) drawSpriteData(ctx, dressed, px, py, 1, flip)
  else drawSprite(ctx, pose.name, px, py, 1, flip)
  if (s.phase === 'lost') {
    // 끊어진 줄이 낚싯대 끝에서 늘어지고, 진땀 한 방울
    if (tip) {
      line(ctx, tip[0], tip[1], tip[0] + 2, tip[1] + 6, C.line)
      line(ctx, tip[0] + 2, tip[1] + 6, tip[0] + 1, tip[1] + 11, C.line)
    }
    drawSprite(ctx, 'sweat', px - 2, py + 4 + (Math.floor(s.tMs / 300) % 2), 1)
  }
}
