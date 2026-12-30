import { loadRotView, saveRotView } from './viewPrefs.ts'
// 낚시 게임 화면. 규칙·가격·난수는 모두 서버에 있고, 화면은 행동을 보내고 돌아온 view를 그린다.
// 바 미니게임과 마을 걷기만 브라우저에서 돈다(서버는 검증하지 않는다). 단계 전환은 타이머, 그리기·미니게임·걷기는 rAF 한 개.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type SyntheticEvent } from 'react'
import { ApiError, errorMessage, world, worldPlayers, worldVisit, type WorldPlayer, type WorldView } from '../../lib/api.ts'
import { useAuth } from '../../platform/auth/AuthProvider.tsx'
import type { WorldGameProps } from '../ui.ts'
import { getWorld } from '../index.ts'
import { joinWorldRoom, type WorldRoom } from '../../platform/world/room.ts'
import { joinWorldPresence, type OnlinePeer, type WorldPresence } from '../../platform/world/presence.ts'
import { syncTags, type Tag } from './peerTags.ts'
import { BRAG_MS, bragCard, CHAT_GAP_MS, CHAT_MAX, CHAT_MS, cleanChat, EMOTE_MS, EMOTES, encodeBrag, encodeChat, encodeEmote, parseShow, type EmoteId, type Show } from './show.ts'
import { SPRITES, type Sprite } from './sprites.ts'
import { AREAS, BAGS, bagSize, FRIDGES, BUFFS, CHALLENGES, DEFAULT_AREAS, HOOK_WINDOW_MS, MIN_FIGHT_MS, rodAtLeast, RODS, SHOES, shoeSpeed, SPECIES, UNLOCKS, type AreaId, type BuffId, type IsleLayoutId, type TackleId } from './data.ts'
import { newlyCleared, clearanceFrame, type Clearance } from './isleArt.ts'
import { HOUSE_MOVE_COST, isleArrival, isleZoneTiles, placeKey, placeName, type IsleShape, type TilePos } from './isle.ts'
import { chopSeed, choppedToday, forestMap, treeOfDay } from './chop.ts'
import { ChopPanel, type ChopResult } from './ChopPanel.tsx'
import type { Placed } from './home.ts'
import { BoatPanel, IsleChoosePanel, WorkbenchPanel } from './IslePanels.tsx'
import { EditBar, type EditUi } from './EditBar.tsx'
import { ROT_KEYS, ROT_MAPS, project, rotProj, rotateInput } from './rotView.ts'
import { useGameLook } from './useGameLook.ts'
import { brushList, buildGhost, moveGhost, moveTo, nudge, select, targetAt, targetSpan, turn, type Brush, type EditPlace, type Ghost } from './placing.ts'
import { DECOS, type DecoPlaced } from './deco.ts'
import { SEASON_DECOS, SEASON_TITLES } from './seasonDex.ts'
import { ISLE_ZONES, MAT_CAP, type ToolId } from './isleEcon.ts'
import { BAIT_RECIPES, LICENSE_PRICE, farmOn, featureOn, mineOn, type BaitKind } from './research.ts'
import { EnergyBar, MineFloorPanel, MineRepairPanel } from './MinePanels.tsx'
import { MINE_BAD_SPOT, MINE_DOOR_FRONT, MINE_DOWN_GUARD_MS, bombNote, castArea, exitNote, floorHeader, floorLabel, hitResultNote } from './mine/nav.ts'
import { BOMB_DAILY, type GemId } from './mine/data.ts'
import type { BombResult, HitResult } from './mine/actions.ts'
import type { FloorView } from './mine/floors.ts'
import { FarmBedPanel, FarmMachinePanel, FarmPenPanel, FarmSitePanel, FarmStoragePanel, farmArrivalNote, farmMessage, withObject } from './FarmPanels.tsx'
import { blastCue, gatherFrame, hitCue, IMPACT_MS, type GatherPlayback } from './gatherMotion.ts'
import { farmGestures, playFarmGesture, type FarmPlayback } from './farmMotion.ts'
import { farmScene, type FarmScene } from './farmArt.ts'
import { FARM_ARRIVAL, ISLE_FROM_FARM, bedOfFixture, farmBeds, siteOfFixture } from './maps/farm.ts'
import { ANIMAL_LABELS, BEDS_PER_STEP, CROPS, FACILITIES, GOODS, RECIPES, itemLabel, type AnimalId, type CropId, type FacilityId, type GoodsId, type ItemId, type RecipeId } from './farm/data.ts'
import { isPenFacility } from './farm/animals.ts'
import { isMachine } from './farm/machines.ts'
import type { FarmState } from './farm/state.ts'
import { econRate } from '../economy.ts'
import { getWallet, setBalance, subscribeWallet } from '../../lib/walletStore.ts'
import { donate as donateToVault, loadVault, type VaultView } from '../../platform/vault/api.ts'
import { VaultPanel, vaultDonateError, vaultDonateUnclear } from './VaultPanel.tsx'
import type { SceneVault } from './scene.ts'
import { refreshWallet } from '../../platform/wallet/useWallet.ts'
import { EconSection, econOf, type CastBait } from './EconPanel.tsx'
import { fishDisplayName } from './fishName.ts'
import { GalleryPanel, PotionSection, galleryOf } from './GalleryPanel.tsx'
import { VisitedGallery } from './GalleryVisit.tsx'
import { PotionTags, potionTagsTop } from './PotionTags.tsx'
import { CALM_BAR, potionOn, stageB, type PublicGallery } from './gallery.ts'
import { galleryScene } from './scene.ts'
import { facilityScene } from './facility.ts'
import { HALL_ELEVATOR_ENTRY } from './maps/hall.ts'
import { HALL2_DESK } from './maps/hall2.ts'
import { PREVIEW_ISLE_KEY, fishSellPrice, teleporterOpen, type Action, type DiscardAt, type Fish, type PendingView, type View } from './logic.ts'
import { barParams, barResult, gaugeAt, initBar, stepBar, type Bar, type BarParams } from './minigame.ts'
import { DRILL_MS } from './iceDrill.ts'
import { SEASON_NAMES, conditionsAt, KST_OFFSET_MS, nextTideChange, tideAt, type Conditions, type Season } from './clock.ts'
import { drawWorld, lastClockBox, drawLiveOverlay, releaseSceneCache, SCENE_H, SCENE_W, statuePlateAt, type Phase, type SceneGhost, type ScenePeer, type SceneProjection } from './scene.ts'
import { loadGraphicsQuality, saveGraphicsQuality, type GraphicsQuality } from './graphics.ts'
import type { LiveFrame, LiveRenderer } from '../../../valley-blockout/live-render.mjs'
import { groundTurn } from '../../../valley-blockout/ground-turn.mjs'
import { ItemIcon, ItemArt } from './ItemIcon.tsx'
import {
  addHole, castTarget, interactionAt, interactionNear, MAX_HOLES, nearestDryTile, openExitAt, STATIC_DYNAMIC, standTile, TILE, tileAt, tileOf,
  type FameSlot, type Facing, type Interaction, type MapDef, type MapDynamic, type Opened, type TileFacing, type Vec,
} from './map.ts'
import { mapFor } from './maps/index.ts'
import { mapHere } from './mapHere.ts'
import { VILLAGE } from './maps/village.ts'
import { isSeam, seamAt, viewBounds } from './neighbours.ts'
import { cameraFor, feetBlocked, keysVector, stepWalk, type MoveInput, type Player } from './walk.ts'
import { loadPosition, savePosition, startPosition } from './position.ts'
import { Controls, type ActionLabel, type ActionState } from './Controls.tsx'
import { ForecastPanel } from './ForecastPanel.tsx'
import { BagPanel, type BagTab, DexPanel, LOW_TIDE_FISHING, SPOT_NAMES, ShopPanel, TeleportPanel, UnlockPanel } from './Menus.tsx'
import { GearPanel, type GearTab } from './GearPanel.tsx'
import { GoalsPanel } from './GoalsPanel.tsx'
import { rewardText, type Reward } from './daily.ts'
import { ACHIEVEMENTS, titleText } from './achievements.ts'
import { kstDayOf } from './stats.ts'
import { DEFAULT_LAYERS, MapPanel, type MapLayers } from './MapPanel.tsx'
import { WardrobePanel } from './WardrobePanel.tsx'
import { ElevatorPanel, FamePanel } from './HallPanels.tsx'
import { FridgePanel } from './FridgePanel.tsx'
import { allBoards, boardIndexFor, fameFrames, type FameFrame } from './fame.ts'
import { loadHallOfFame, type HallOfFame } from '../../platform/world/hallOfFame.ts'
import { releaseMinimapCache } from './minimap.ts'
import { peerAppearance, publicLook } from './peerArt.ts'
import { normalizeOutfit, playerSprites } from './outfit.ts'
import { encodeSwing, parseSwing, SWING_BEAT_MS, swings, TOOLS, toolFor, type HeldTool } from './tools.ts'
import { ValleyPanel } from './ValleyPanel.tsx'
import { ToolBar, type ToolTiers } from './ToolBar.tsx'
import { DEFAULT_OUTFIT, type Outfit, type WearSlot } from './wardrobe.ts'
import './fishing.css'
import './peer3d.css'
import { SeaStatus, FishingMeter, type FishingDisplay, type SkyDisplay } from './SeaHud.tsx'
import { HudIcon } from './HudArt.tsx'
import './seaHud.css'

const OUTCOME_MS = 1200
/** 전설은 세이브당 한 번뿐이라 알림을 더 오래 보여 준다 */
const LEGEND_OUTCOME_MS = 2500
/** 신화는 새 힘 줄까지 있어 더 오래 */
const MYTHIC_OUTCOME_MS = 3500
const MAX_SCALE = 4
/** 장면 논리 크기 상한. 그리는 양을 묶고, 큰 모니터에서 장면이 물바다가 되지 않게 한다. */
const MAX_SCENE_W = 320
const MAX_SCENE_H = 480
/** 상점·해금 창이 열린 뒤 이 시간 동안은 누르기·클릭을 받지 않는다(여는 손가락의 클릭이 구매 버튼에 떨어지지 않게) */
const PANEL_GUARD_MS = 300
/** 캐릭터 그림 높이(scene.ts PLAYER_H와 같다). 이름표를 머리 위에 띄울 때 쓴다 */
const PEER_H = 24
/** 무대 아래 요소를 재고도 남겨 두는 여유 높이 */
const FIT_MARGIN = 8

/** 주어진 너비·높이에 들어가는 가장 큰 정수 배율 (1~4). 픽셀이 뭉개지지 않게 정수 배만 쓴다. */
export function canvasScale(availW: number, availH: number): number {
  const fit = Math.min(Math.floor(availW / SCENE_W), Math.floor(availH / SCENE_H))
  return Math.max(1, Math.min(MAX_SCALE, fit))
}

export type SceneFit = { scale: number; w: number; h: number }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const sizeOrZero = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0)

/**
 * 쓸 수 있는 영역에 맞춘 캔버스: 정수 배율과, 그 배율로 영역을 채우는 장면 논리 크기(160~320 × 240~480).
 * 장면은 늘이지 않고 더 넓게 그린다(카메라가 맵을 더 넓게 보여 준다).
 */
export function fitScene(availW: number, availH: number): SceneFit {
  const aw = sizeOrZero(availW)
  const ah = sizeOrZero(availH)
  const scale = canvasScale(aw, ah)
  return {
    scale,
    w: clamp(Math.floor(aw / scale), SCENE_W, MAX_SCENE_W),
    h: clamp(Math.floor(ah / scale), SCENE_H, MAX_SCENE_H),
  }
}

/** 전체화면 장면 논리 크기의 목표 상한과 배율 상한(전체화면은 큰 모니터에서도 4배에 묶이지 않는다) */
const FULL_TARGET_W = 480
const FULL_TARGET_H = 360
const FULL_MAX_SCALE = 8

/**
 * 전체화면 캔버스: 캔버스 칸을 남김없이 덮는다. 정수 배율은 그대로(픽셀이 선명), 장면 논리 크기를 칸 비율에 맞춘다.
 * 배율은 장면이 목표 상한(480×360) 안에 드는 가장 작은 정수이되, 장면이 최소(160×240)보다 작아지면 한 단계씩 낮춘다.
 * 장면 크기는 올림이라 캔버스가 칸보다 배율 미만(px)만큼 크고, 넘친 몫은 칸이 가운데 기준으로 잘라 낸다.
 */
export function fitFullscreen(availW: number, availH: number): SceneFit {
  const aw = sizeOrZero(availW)
  const ah = sizeOrZero(availH)
  if (aw === 0 || ah === 0) return fitScene(aw, ah)
  let scale = clamp(Math.ceil(Math.max(aw / FULL_TARGET_W, ah / FULL_TARGET_H)), 1, FULL_MAX_SCALE)
  while (scale > 1 && (aw / scale < SCENE_W || ah / scale < SCENE_H)) scale -= 1
  return { scale, w: Math.max(SCENE_W, Math.ceil(aw / scale)), h: Math.max(SCENE_H, Math.ceil(ah / scale)) }
}

/**
 * 터치 안내 줄(.fish-hint-top)이 캔버스 위쪽에 차지하는 띠(CSS px): 위 여백 8 + 한 줄 높이 36(줄 20 + 위아래 여백 5 + 테두리 3) + 틈 4.
 * 안내 줄은 한 줄로 고정한다(white-space: nowrap).
 */
export const TOUCH_HINT_BAND = 48

/** HUD 시계를 둘 맨 위 y(논리 px). 터치는 낚시 내내 위쪽에 뜨는 안내 줄 아래, 데스크톱은 0. */
export function hudTopFor(touch: boolean, scale: number): number {
  return touch ? Math.ceil(TOUCH_HINT_BAND / Math.max(1, scale)) : 0
}

/** 캔버스에 쓸 수 있는 높이: 창 높이 - 문서 맨 위에서 무대까지 - 무대 아래 요소 - 여유. 음수일 수 있다. */
export function availableHeight(innerH: number, stageTop: number, belowH: number): number {
  return innerH - stageTop - belowH - FIT_MARGIN
}

/** unlock: 잠긴 문·선착장 앞에서 연 지역 해금 창, teleport: 순간이동기 앞에서 연 창, challenges: 도전과제 목록, map: 큰 지도 */
type Menu = 'gallery' | 'bag' | 'gear' | 'valley' | 'shop' | 'dex' | 'unlock' | 'teleport' | 'challenges' | 'map' | 'wardrobe' | 'fame' | 'elevator' | 'fridge' | 'trash' | 'boat' | 'isle' | 'workbench' | 'furn' | 'deco' | 'farmBed' | 'farmStorage' | 'farmSite' | 'farmPen' | 'farmMachine' | 'mineRepair' | 'mineFloor' | 'vault' | 'chop' | 'forecast'
/** 열린 뒤 잠깐 누르기·클릭을 막는 창(서 있는 자리에서 행동으로 여는 창) */
const outfitMemo = new WeakMap<object, Outfit>()
/** 서버 view의 옷차림(모르는 id는 기본값). view 객체마다 한 번만 정리해 매 프레임 새 객체를 만들지 않는다 */
function outfitOf(view: View | null): Outfit {
  if (!view) return DEFAULT_OUTFIT
  const hit = outfitMemo.get(view)
  if (hit) return hit
  const o = normalizeOutfit(view.outfit)
  outfitMemo.set(view, o)
  return o
}
/** 휘두르기 한 번의 길이(들어 올리기 + 내려치기) */
const SWING_MS = SWING_BEAT_MS * 2
/** 숫자 키(e.code) → 도구 */
const TOOL_KEYS: Readonly<Record<string, HeldTool>> = Object.fromEntries(TOOLS.map((t) => [`Digit${t.key}`, t.id]))
/** 도구 칸 단계: 낚싯대는 장착 낚싯대 짧은 이름, 섬 도구는 섬 tools 단계(섬이 없으면 null = 잠김) */
function toolTiers(view: View | null): ToolTiers {
  const rod = RODS.find((r) => r.tier === view?.rodTier)?.name.replace(/ 낚싯대$/, '') ?? '대나무'
  const t = view?.isle?.tools
  return { rod, rodTier: view?.rodTier ?? 1, axe: t?.axe ?? null, pick: t?.pick ?? null, shovel: t?.shovel ?? null }
}
const toolOpen = (view: View | null, t: HeldTool): boolean => toolTiers(view)[t] !== null
/** 낚시 중 단계: 도구를 바꾸지 않는다 */
const FISHING_PHASES: ReadonlySet<Phase> = new Set<Phase>(['charging', 'waiting', 'bite', 'fighting'])
const GUARDED: ReadonlySet<Menu> = new Set<Menu>(['shop', 'unlock', 'teleport', 'wardrobe', 'fame', 'elevator', 'fridge', 'trash', 'boat', 'isle', 'workbench', 'furn', 'deco', 'farmBed', 'farmStorage', 'farmSite', 'farmPen', 'farmMachine', 'mineRepair', 'mineFloor', 'vault'])
const MENU_LABELS = { bag: '가방', gear: '채비', valley: '밸리', dex: '도감', challenges: '과제', map: '지도' } as const
/** 폐광 폭탄 키(e.code) */
const BOMB_KEY = 'KeyB'
/** 돌려 보는 시점 방향(0..7)은 이 브라우저에 둔다 */
/** 컴퓨터 단축키(e.code → 할 일) */
const HOTKEYS: Record<string, 'map' | 'bag' | 'gear' | 'valley' | 'dex' | 'challenges' | 'chat' | 'emote'> = {
  KeyM: 'map', KeyE: 'bag', KeyC: 'gear', KeyV: 'valley', KeyQ: 'dex', KeyG: 'challenges', KeyT: 'chat', KeyY: 'emote',
}
const HOTKEY_LABEL = { map: 'M', bag: 'E', gear: 'C', valley: 'V', dex: 'Q', challenges: 'G', chat: 'T', emote: 'Y' } as const
/** 주 메뉴 순서: 가진 것(가방)·낚시 준비(채비) → 밸리·지도 → 과제·도감 */
const MAIN_MENUS = ['bag', 'gear', 'valley', 'map', 'challenges', 'dex'] as const
/** 할 일이 없을 때 행동 단추 이름: 든 도구의 일 */
const IDLE_ACTION: Record<HeldTool, '낚시' | '베기' | '캐기' | '파기'> = { rod: '낚시', axe: '베기', pick: '캐기', shovel: '파기' }
/** 창 안에서 Tab으로 갈 수 있는 것 */
const PANEL_FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
/** 메뉴 창(.fish-panel) 좌우 안쪽 여백(css px). 큰 지도 배율 계산용 */
const PANEL_PAD = 12
type Outcome =
  | { kind: 'caught'; fish: Fish; isNew: boolean; buff?: BuffId; meal?: boolean }
  | { kind: 'lost'; early: boolean }
/** 행동 응답 result.goals(logic GoalsResult) */
type GoalsNote = { daily?: string[]; rewards?: Reward[]; allDone?: true; weekly?: true; achv?: { id: string; tier: number; gold: number }[]; season?: { added: number; n: number; of: number; cleared?: Season } }
const GOAL_NOTE_MS = 5000
const MEDALS = ['동', '은', '금']
/** 과제 완료·업적 알림 문구. 없으면 null */
export function goalsText(g: GoalsNote | undefined): string | null {
  if (!g) return null
  const parts: string[] = []
  const got = (g.rewards ?? []).map(rewardText).filter(Boolean).join(', ')
  if (g.daily?.length) parts.push(`오늘의 과제 완료${g.allDone ? '(셋 다!)' : ''}${g.weekly ? ' · 주간 보너스' : ''}${got ? `: ${got}` : ''}`)
  if (g.season) {
    const s = g.season
    if (s.cleared) {
      const t = SEASON_TITLES.find((x) => x.season === s.cleared)
      const deco = DECOS.find((x) => x.id === SEASON_DECOS[s.cleared!])
      parts.push(`${SEASON_NAMES[s.cleared]} 도감 완성! 이제 칭호 "${t?.title ?? ''}"·꾸미기 「${deco?.name ?? ''}」(작업대)를 쓸 수 있습니다`)
    } else parts.push(`계절 도감 ${s.n}/${s.of}종`)
  }
  for (const a of g.achv ?? []) {
    const d = ACHIEVEMENTS.find((x) => x.id === a.id)
    if (!d) continue
    const step = d.tiers.length === 1 ? '달성' : `${MEDALS[a.tier - 1]} 단계`
    parts.push(`업적 ${step}: ${d.name} · +${a.gold.toLocaleString('ko-KR')} JWD${a.tier === d.tiers.length ? ` · 칭호 "${d.title}"` : ''}`)
  }
  return parts.length ? parts.join(' / ') : null
}
type Notice = { kind: 'bag_full' } | { kind: 'error'; text: string } | { kind: 'info'; text: string }
type Keys = { up: boolean; down: boolean; left: boolean; right: boolean }
/** 누르기를 보낸 곳. 낚시 시작(충전·던지기)과 상점·문·선착장은 행동(버튼·스페이스)으로만, 챔·감기는 캔버스로도 된다. */
type Source = 'action' | 'canvas'
// 누르고 있는 것마다 다른 열쇠: 행동 버튼 'button', 스페이스 'space', 캔버스 `canvas:<id>`, 조이스틱 자리 `stick:<id>`

/** 렌더와 무관하게 프레임·타이머가 읽고 쓰는 진행 상태 */
/** 섬으로 가는 전환: 모양·치운 구역 수·주인(내 섬이면 null) */
type IsleGo = IsleShape & { owner: string | null }
type GalleryVisit = { owner: Pick<WorldPlayer, 'id' | 'handle'>; gallery: PublicGallery }
type Arrival = { say?: string; isle?: IsleGo; floor?: number; galleryVisit?: GalleryVisit }
const GALLERY_ENTRY: TileFacing = { tx: HALL2_DESK.tx, ty: HALL2_DESK.ty + 1, facing: 'up' }
type IsleLike = { layout: IsleLayoutId; cleared?: number; house?: number; placed?: readonly Placed[]; deco?: readonly DecoPlaced[]; housePos?: TilePos | null; benchPos?: TilePos | null } | null | undefined
/** 서버 섬 값(내 view.isle 또는 남의 publicView.isle) → 맵을 정하는 값. 옛 응답의 빠진 값은 0·없음 */
const shapeOf = (i: IsleLike): IsleShape | null => (i ? { layout: i.layout, cleared: i.cleared ?? 0, house: i.house ?? 0, placed: i.placed ?? [], deco: i.deco ?? [], housePos: i.housePos ?? null, benchPos: i.benchPos ?? null } : null)
/** 내 섬(내 서버 상태)의 맵 값: 기능 플래그 farm이 켜졌으면 선착장에 농장행 배(개인 농장 §4.1). 남의 섬은 shapeOf */
const ownShapeOf = (i: IsleLike): IsleShape | null => {
  const sh = shapeOf(i)
  return sh && farmOn() ? { ...sh, farmDock: true } : sh
}
type Runtime = {
  phase: Phase
  phaseAt: number
  busy: boolean
  /** 지금 누르고 있는 것들의 열쇠. 하나라도 있으면 미니게임 바가 올라간다 */
  held: Set<string>
  /** 충전을 시작한 누르기. 그것을 뗄 때만 던진다 */
  chargeKey: string | null
  /**
   * 상점 문·잠긴 문·선착장 앞에서 누른 행동(열쇠와 그때의 상호작용 열쇠).
   * 그것을 뗄 때 아직 같은 자리면 상점·해금 창을 열거나 배를 탄다
   */
  openPress: { key: string; at: string } | null
  chargeStart: number
  gauge: number
  castPower: number
  player: Player
  /** 조이스틱 입력. 0이 아니면 키보드보다 먼저 */
  stick: MoveInput
  keys: Keys
  /** 지금 서 있는 자리의 상호작용 (화면 상태와 비교해 바뀔 때만 다시 그린다) */
  hereKey: string
  /** 마지막 hereAt이 본 상호작용 쪽 방향(옆 칸 대상이면 지금 방향과 다르다). 행동을 실행하는 순간 이쪽으로 돌아선다 */
  hereFacing: Facing
  castSpot: string
  /** 던진 찌의 월드 위치 */
  bobber: Vec | null
  /** 서버 시각 - 로컬 시각 (마지막 응답 기준) */
  offset: number
  hookServerNow: number
  bar: Bar | null
  params: BarParams | null
  settling: boolean
  caughtFish: Fish | null
  lastFrame: number
  /** 지금 걷는 지역의 맵 (출구를 지나면 바뀐다) */
  map: MapDef
  /**
   * 지역 전환 중(출구·배): 페이드 아웃 → 맵 교체 → 페이드 인. 끝나면 null.
   * say: 도착 알림을 지역 이름 대신 이 문구로(밀물에 같은 맵 안에서 옮길 때, 남의 섬 "{아이디}의 섬")
   * isle: 내 섬·남의 섬으로 갈 때 섬 모양과 주인(내 섬이면 owner null)
   * floor: 광산으로 갈 때 층(같은 광산 안 층 바꿈도 전환이다)
   */
  trans: (Arrival & { target: AreaId; entry: TileFacing; ms: number; swapped: boolean }) | null
  /** 같은 2층 맵에서도 전시·접속 방은 전시관 주인을 따른다. 계단과 승강기는 공용 1층으로 이어진다. */
  galleryVisit: GalleryVisit | null
  /** 광산 맵(id 'mine')에 있을 때 지금 층. 다른 맵에서는 마지막 층(쓰지 않는다) */
  floor: number
  /** 폐광 곡괭이질·폭탄·내려가기 요청이 진행 중인가(그동안 들어온 입력은 mineQ 하나만 줄 세운다) */
  minePending: boolean
  /** 요청이 진행 중일 때 들어온 폐광 입력 하나(새것이 옛것을 바꾼다). 응답 뒤 지금 자리에서 대상을 다시 구해 보낸다 */
  mineQ: 'hit' | 'bomb' | null
  /**
   * 이 시각(performance.now)까지는 나온 사다리·구멍 앞 행동(내려가기)을 무시한다. 곡괭이질을 보낼 때와 출구가 나온 응답을 받을 때
   * MINE_DOWN_GUARD_MS 뒤로 미룬다(바위를 연타하다 막 나온 사다리로 한 층 떨어지지 않게)
   */
  mineDownAfter: number
  /** 놓은 폭탄(칸과 놓은 시각 performance.now). 연출(BOMB_SHOW_MS)이 끝나면 null */
  bomb: { tx: number; ty: number; at: number } | null
  /** 남의 섬에 있으면 그 주인 id, 아니면 null(내 섬 설계 §5.6) */
  owner: string | null
  /** 남의 섬 구경 값(publicView: 섬 모양·옷차림). 남의 섬이 아니면 null */
  isleView: { isle: IsleLike; outfit: unknown; facilities?: unknown } | null
  /** 지역 전환 페이드 알파(0~1) */
  fade: number
  /** 이 방문에 뚫은 얼음 구멍("tx,ty", 오래된 순). 맵을 떠나면 비운다 */
  holes: string[]
  holeSet: ReadonlySet<string>
  /** 얼음 구멍을 뚫는 중(칸과 지난 시간) */
  drill: { tx: number; ty: number; ms: number } | null
  /** "곧 밀물입니다"를 이미 알린 썰물(게임 날짜-끝 분) */
  tideWarnKey: string | null
  /** 신화를 잡은 시각(performance.now). 장면이 캐릭터 둘레에 빛고리를 그린다 */
  mythicAt: number | null
  /** 손에 든 도구(화면 상태, 세이브에 없다. 밸리 개편 §4.1). 화면 상태 held와 같은 값 */
  tool: HeldTool
  /** 도끼·곡괭이를 휘두르기 시작한 시각(performance.now). 다 휘둘렀거나 걸으면 null(§4.2.1) */
  swingAt: number | null
}
/** 지역 전환 페이드 한 방향의 길이 */
const FADE_MS = 150
/** 전환 한 프레임이 더할 수 있는 최대 시간(약 30fps 한 프레임) */
const TRANSITION_STEP_MAX_MS = 34
/** 도착한 지역 이름을 보이는 시간 */
const AREA_NOTICE_MS = 1500
export { DRILL_MS }
/** 썰물이 끝나기 이만큼(게임 분) 전에 "곧 밀물입니다" */
const TIDE_WARN_MIN = 30
const TIDE_WARN_TEXT = '곧 밀물입니다'
const TIDE_IN_TEXT = '밀물이 들어와 물가로 나왔습니다'
const REFROZE_TEXT = '구멍이 다시 얼었습니다'
const TIDE_NOTICE_MS = 3000
/** 꾸미기 도면 편집: 이만큼(css px) 끌어야 화면 옮기기로 본다(그보다 짧으면 칸 누르기), 방향키로 화면을 미는 속도(논리 px/ms) */
const EDIT_DRAG_PX = 6
const EDIT_PAN_PX_PER_MS = 0.25
/** 폭탄 연출: 심지가 타는 시간과 터지는 시간(합 2초, 설계 §4.3). 요청은 놓는 순간 보내고 연출과 응답이 둘 다 끝나면 맵을 바꾼다 */
const BOMB_FUSE_MS = 1600
const BOMB_SHOW_MS = 2000
/** 폐광 체력 막대를 다시 그리는 간격(체력은 시간에 비례해 찬다) */
const ENERGY_TICK_MS = 10_000
const ENERGY_DAY_MS = 86_400_000

/** 전체화면 요청·해제는 실패해도(거절·미지원) 조용히 넘긴다. */
function ignoreRejection(fn: () => Promise<void> | void): void {
  try {
    void Promise.resolve(fn()).catch(() => {})
  } catch {
    /* 지원하지 않는 브라우저 */
  }
}

/** 화면 목록이 서버와 어긋났다는 뜻의 오류: 다시 불러온다 */
const STALE_CODES: ReadonlySet<string> = new Set(['bag_changed', 'fridge_changed', 'fridge_full', 'bag_full'])
const codeOf = (e: unknown): string => (e instanceof ApiError ? e.code : 'network')
const speciesName = (id: string) => SPECIES.find((s) => s.id === id)?.name ?? id
/** 전설·신화 어종인가(legend 필드). 모르는 어종(더 새 서버)은 아니다 */
const isLegend = (id: string) => !!SPECIES.find((s) => s.id === id)?.legend
const isMythic = (id: string) => SPECIES.find((s) => s.id === id)?.rarity === 'mythic'
/** 화면용 가격(실제로 팔리는 값, 버프 포함): 모르는 어종이면 null(price는 모르는 id에 throw한다) */
const safePrice = (f: Fish, buffs: readonly BuffId[] = []): number | null => (SPECIES.some((s) => s.id === f.species) ? fishSellPrice(f, buffs) : null)
const gold = (n: number) => `${n.toLocaleString('ko-KR')} JWD`
// 결과를 모르는 실패: 오류 화면 없이 view를 다시 불러와 맞춘다.
const SILENT_CODES = new Set(['network', 'no_pending'])

const RETRY = '다시 시도해 주세요'
/** 보석 판매 금액이 서버와 어긋났다(보석 개수가 바뀜) */
const GEMS_CHANGED = '보석이 바뀌었습니다. 다시 확인해 주세요'
// 낚시 로직의 오류 코드 문구. 플랫폼 공통 문구(MESSAGES)에 넣지 않고 여기서만 쓴다.
// 해금 비용의 낚싯대 조건과 투척 제한은 별도다. 서버와 지역 정보가 다르면
// 투척에 쓰이는 요구 단계가 한 가지일 때만 그 단계로 안내한다.
const CAST_ROD_TIERS = [...new Set(AREAS.flatMap((a) => a.minRod ? [a.minRod] : []))]
const FISHING_MESSAGES: Record<string, string> = {
  bag_empty: '팔 물고기가 없습니다',
  not_enough_gold: 'JWD가 부족합니다',
  price_changed: '가격이 바뀌었습니다. 새로고침한 뒤 다시 해 주세요',
  bag_changed: '가방이 바뀌었습니다. 다시 골라 주세요',
  fridge_full: '냉장고가 가득 찼습니다',
  bag_full: '가방이 가득 찼습니다',
  gathered: '오늘은 다 캤습니다',
  chopped: '오늘은 이미 나무를 벴습니다',
  not_today: '날이 바뀌어 다른 나무가 켜졌습니다',
  bad_log: '벌목 기록이 올바르지 않습니다',
  bad_tree: '벨 수 없는 나무입니다. 새로고침해 주세요',
  already_repaired: '갱도는 이미 보수했습니다',
  mats_full: '재료가 가득 찼습니다(최대 999)',
  not_enough_mats: '재료가 모자랍니다',
  need_tool: '도구 단계가 모자랍니다',
  node_locked: '아직 갈 수 없는 곳입니다',
  no_isle: '먼저 내 섬을 골라 주세요',
  bad_node: '캘 수 없는 곳입니다. 새로고침해 주세요',
  bad_zone: '개간 순서가 바뀌었습니다. 새로고침해 주세요',
  bad_tool: '없는 도구입니다. 새로고침해 주세요',
  bad_level: '집 단계가 바뀌었습니다. 새로고침해 주세요',
  need_clear: '개간을 더 해야 지을 수 있습니다',
  no_house: '집을 먼저 지어 주세요',
  no_furn: '보관함에 그 가구가 없습니다',
  bad_spot: '거기는 놓을 수 없습니다',
  bad_rot: '그 물건은 돌릴 수 없습니다',
  room_full: '방에 더 놓을 수 없습니다',
  no_furn_here: '거기에 가구가 없습니다',
  furn_full: '보관함이 가득 찼습니다(종류마다 최대 99)',
  bad_furn: '없는 가구입니다. 새로고침해 주세요',
  bad_deco: '없는 꾸미기입니다. 새로고침해 주세요',
  deco_full: '보관함이 가득 찼습니다(종류마다 최대 99)',
  no_deco: '보관함에 그 꾸미기가 없습니다',
  isle_full: '섬에 더 놓을 수 없습니다(최대 150개)',
  no_deco_here: '거기에 꾸미기가 없습니다',
  fridge_changed: '냉장고가 바뀌었습니다. 다시 골라 주세요',
  locked: '잠긴 물고기는 버릴 수 없습니다',
  bad_tier: '이전 단계를 먼저 사야 합니다',
  too_early: RETRY,
  too_late: RETRY,
  not_hooked: RETRY,
  bad_action: RETRY,
  bad_area: RETRY,
  bad_power: RETRY,
  bad_tackle: RETRY,
  already_owned: '이미 가지고 있습니다',
  not_owned: RETRY,
  too_many: '칸이 모자랍니다',
  already_open: '이미 열려 있습니다',
  busy: '낚시 중에는 바꿀 수 없습니다',
  bad_teleporter: RETRY,
  same: RETRY,
  not_open: '아직 켜지지 않은 순간이동기입니다',
  bad_wear: RETRY,
  no_mine: '갱도를 먼저 보수해야 합니다',
  no_floor: '층 정보가 없습니다. 입구로 다시 들어가 주세요',
  no_energy: '체력이 바닥났습니다. 시간이 지나면 다시 찹니다',
  no_bombs: '폭탄이 없습니다',
  bombs_daily: `오늘은 폭탄을 더 쓸 수 없습니다 (하루 ${BOMB_DAILY}개)`,
  bombs_full: '폭탄은 99개까지 가질 수 있습니다',
  no_exit: '아직 내려갈 길이 없습니다',
  need_cave: '동굴을 먼저 열어야 합니다',
  need_vault_gift: '마을 금고에 더 기부해야 합니다',
  need_season_dex: '그 계절 도감을 완성해야 합니다',
  not_enough_wood: '나무가 모자랍니다',
  need_pick: '곡괭이 단계가 모자랍니다',
  not_enough_gems: '보석이 모자랍니다',
  bad_floor: RETRY,
  bad_rock: RETRY,
  not_for_sale: '업적으로만 얻을 수 있습니다',
  need_rod: '낚싯대 단계가 모자랍니다',
  spot_closed: '물때가 바뀌어 지금은 이 자리에서 낚시할 수 없습니다',
  // 경제 P1(v27)
  feature_off: '아직 열리지 않은 기능입니다',
  no_bait: '미끼가 없습니다',
  no_meal: '어분이 모자랍니다',
  no_license: '연구 해금이 필요합니다',
  owned: '이미 해금했습니다',
  need_legend: '전설을 하나 이상 발견해야 합니다',
  not_discovered: '아직 발견하지 않은 물고기입니다',
  not_ordinary: '전설·신화는 어분으로 만들 수 없습니다',
  wrong_place: '그 물고기가 사는 지역·자리에서 던져 주세요',
  need_power: '더 세게 던져야 합니다',
  bad_target: RETRY,
  // 경제 P2~P4(v27)
  not_recatch: '연구로 다시 잡은 물고기만 기증할 수 있습니다',
  exhibited: '이미 전시했습니다',
  donated_full: '이미 2마리를 기증했습니다',
  need_donation: '같은 물고기를 2마리 기증해야 전시할 수 있습니다',
  need_mythic_exhibit: '첫 신화를 전시하면 열립니다',
  need_all_exhibits: '기본 13종을 모두 전시하면 열립니다',
  potion_full: '포션 시간이 가득 찼습니다',
  no_potion: '보관한 포션이 없습니다',
  stock_full: '보관함이 가득 찼습니다',
}
function closedSpotMessage(spot: string) {
  if (spot === 'creek') return '물이 들어와 갯골에 갈 수 없습니다'
  if (spot === 'reef') return `${SPOT_NAMES[spot]}에서는 ${LOW_TIDE_FISHING}`
  return FISHING_MESSAGES.spot_closed
}
const fishingMessage = (code: string, requiredRod?: number) =>
  code === 'need_rod' && requiredRod ? `${rodAtLeast(requiredRod)}이 있어야 합니다` : FISHING_MESSAGES[code] ?? errorMessage(code)
/** 서버에 낚시(pending)가 남아 있어 지역을 못 열 때. 다시 던졌다 거두면 풀린다 */
const UNLOCK_BUSY = '낚시를 마친 뒤에 열 수 있습니다'
/** 서버에 낚시(pending)가 남아 있어 순간이동을 못 할 때 */
const TELEPORT_BUSY = '낚시를 마친 뒤에 이동할 수 있습니다'
const areaNameOf = (id: AreaId) => AREAS.find((a) => a.id === id)?.name ?? id

/** 잠긴 문·선착장 앞에서 행동이 하는 일(행동 버튼 글자, 데스크톱 안내) */
const GATE_ACTION = '살펴보기'
const DOCK_ACTION = '배 타기'
/** 순간이동기 앞: 켜졌으면 순간이동, 꺼졌으면 살펴보기(켜는 과제를 보여 준다) */
const TELEPORT_ACTION = '순간이동'
/** 뚫을 수 있는 얼음 앞 */
const DRILL_ACTION = '구멍 뚫기'
/** 지역을 연 뒤 알림 */
const UNLOCK_NOTICES: Partial<Record<AreaId, string>> = {
  lake: '산 호수 가는 다리를 고쳤습니다',
  cave: '동굴 입구를 치웠습니다',
  island: '배를 샀습니다 — 선착장에서 섬으로 갈 수 있습니다',
  tideflat: '통나무 더미를 치웠습니다 — 서쪽 갯벌로 갈 수 있습니다',
  swamp: '덩굴을 걷어 냈습니다 — 서쪽 늪지로 갈 수 있습니다',
  summit: '눈더미를 치웠습니다 — 북쪽 산정 호수로 갈 수 있습니다',
  wreck: '원양 어선을 샀습니다 — 섬 남쪽 선착장에서 난파선 앞바다로 갈 수 있습니다',
  gorge: '길을 정비했습니다. 마을 강 동쪽에서 안개 계곡으로 갈 수 있습니다',
  cape: '갯바위 장화를 샀습니다. 마을 동쪽 해변에서 등대 갯바위로 갈 수 있습니다',
  floe: '쇄빙선을 샀습니다. 등대 갯바위 선착장에서 유빙 바다로 갈 수 있습니다',
}
const HINTS: Partial<Record<Phase, string>> = {
  charging: '떼면 던집니다',
  waiting: '입질을 기다리는 중…',
  bite: '지금 누릅니다!',
  fighting: '누르고 있으면 막대가 올라갑니다',
}

const STOP: MoveInput = { x: 0, y: 0 }
const NO_KEYS: Keys = { up: false, down: false, left: false, right: false }
/** 방향키와 WASD. e.code(자판 위치)로 읽어 한글 입력 상태에서도 된다. */
const MOVE_KEYS: Record<string, keyof Keys> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
}
/** 터치 입력이 하나라도 있으면(마우스가 함께 있는 터치 노트북·태블릿 포함) 터치 조작을 보인다 */
const COARSE_QUERY = '(any-pointer: coarse)'
const coarseQuery = (): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(COARSE_QUERY) : null

/** 서 있는 자리에서 할 수 있는 일과 그때 보게 될 방향(앞 칸 먼저, 없으면 시계 방향 옆 칸, interactionNear) */
function interactionFacingFor(map: MapDef, p: Pick<Player, 'pos' | 'facing'>, opened: Opened, dyn: MapDynamic = STATIC_DYNAMIC): { at: Interaction; facing: Facing } {
  return interactionNear(map, p.pos, p.facing, opened, dyn)
}
function interactionFor(map: MapDef, p: Pick<Player, 'pos' | 'facing'>, opened: Opened, dyn: MapDynamic = STATIC_DYNAMIC): Interaction {
  return interactionFacingFor(map, p, opened, dyn).at
}
/** 고정물 행동(가게·안내판 등). 남의 섬에서는 고정물 행동을 하지 않는다 */
const isFixtureAct = (i: Interaction): boolean =>
  !!i && i.kind !== 'fish' && i.kind !== 'tideClosed' && i.kind !== 'gate' && i.kind !== 'dock' && i.kind !== 'teleporter' && i.kind !== 'drill'
function interactionKey(i: Interaction): string {
  if (!i) return ''
  if (i.kind === 'fish' || i.kind === 'tideClosed') return `${i.kind}-${i.spot}`
  if (i.kind === 'gate') return `gate-${i.area}`
  if (i.kind === 'dock') return `dock-${i.target}`
  if (i.kind === 'teleporter') return 'teleporter'
  if (i.kind === 'drill') return 'drill'
  if (i.kind === 'node') return `node-${i.id}`
  if (i.kind === 'furn') return `furn-${i.tx},${i.ty}`
  if (i.kind === 'furnSpot') return `spot-${i.tx},${i.ty}`
  if (i.kind === 'decoSpot') return `dspot-${i.tx},${i.ty}`
  if (i.kind === 'decoHere') return `deco-${i.tx},${i.ty}`
  if (i.kind === 'notice') return `notice-${i.text}`
  if (i.kind === 'farm') return `farm-${i.id}`
  if (i.kind === 'ladder') return `ladder-${i.dir}`
  if (i.kind === 'fame') return i.slot.group === 'record' ? `fame-record-${i.slot.key}` : `fame-site-${i.slot.index}`
  return i.kind
}
/** 고정물·물때 안내 등의 행동 버튼 이름 */
const FIXTURE_ACTION: Readonly<Partial<Record<NonNullable<Interaction>['kind'], ActionLabel>>> = {
  tideClosed: '물때', wardrobe: '옷 가게', laptop: '노트북', elevator: '엘리베이터', fame: '보기', notice: '살펴보기', fridge: '냉장고', trash: '쓰레기통', workbench: '작업대', gallery: '전시관', mineDoor: '들어가기', mineLift: '엘리베이터', vault: '살펴보기', forecast: '일기예보',
}
/** 개간 구역 나무·바위 앞 안내 */
const FOREST_TREE_NOTICE = '오늘 벨 수 있는 나무는 숲에서 반짝이는 한 그루뿐입니다'
const ZONE_TREE_NOTICE = '작업대에서 개간하면 치울 수 있습니다. 나무는 숲에서 베고 돌·철은 폐광에서 캐 주세요'
/** 재료 이름(캐기 안내) */
/** 지역 순간이동기가 켜져 있는가. 옛 서버 응답(challenges 없음)은 꺼진 것으로 본다 */
const tpOpen = (view: View | null, area: AreaId): boolean =>
  !!view && teleporterOpen({ areas: view.areas, challenges: view.challenges ?? {} }, area)
/** 열린 지역: 기본 지역(마을·강·숲)과 서버 상태의 areas. 아직 못 받았으면 기본 지역만 */
// 마을회관 2층(hall2)은 서버 areas에 없다: 기능 플래그 exhibit가 켜져 있으면 화면이 연다
// 광산(mine)도 서버 areas에 없다: 기능 플래그 mine이 켜졌고 갱도를 보수했으면 화면이 연다
// 내 농장(farm)도 서버 areas에 없다: 기능 플래그 farm이 켜졌고 농장을 시작했으면(섬이 있어야 시작한다) 화면이 연다
const openedOf = (view: View | null): Opened => new Set<AreaId>([
  ...DEFAULT_AREAS, ...(view?.areas ?? []), ...(featureOn('exhibit') ? (['hall2'] as const) : []), ...(farmOn() && view?.farm && view.isle ? (['farm'] as const) : []),
  ...(mineOn() && view?.mine ? (['mine'] as const) : []),
])
/** 농장 고정물 앞 행동 버튼 이름: 갈린 이랑은 밭, 안 간 이랑·안 지은 자리는 공사, 지은 우리는 우리, 지은 설비는 설비 */
function farmActionLabel(id: string, farm: FarmState | null | undefined): ActionLabel {
  if (id === 'storage') return '창고'
  const bed = bedOfFixture(id)
  if (bed !== null) return farm && bed >= farmBeds(farm) ? '공사' : '밭'
  const site = siteOfFixture(id)
  if (site && farm?.built.includes(site)) return isPenFacility(site) ? '우리' : isMachine(site) ? '설비' : '살펴보기'
  return site ? '공사' : '살펴보기'
}
const FACILITY_LABEL = Object.fromEntries(FACILITIES.map((f) => [f.id, f.label])) as Record<string, string>
/** 농장 행동 오류 문구: 농장 고유 코드 먼저, 아니면 낚시 공통 */
const farmError = (code: string) => farmMessage(code) ?? fishingMessage(code)
/** 장면에 넘길 금고 값(단계·1위 이름과 캐릭터). 금고를 못 받았으면 undefined(장면이 0단계·빈 받침대로 그린다) */
const sceneVaultOf = (v: VaultView | null): SceneVault | undefined =>
  v ? { stage: v.stage, top: v.top ? { handle: v.top.handle, avatar: v.top.avatar } : null } : undefined
/** 기부 응답의 금고 값에는 캐릭터가 없다(vault_donate는 vault_view(null)): 다시 읽을 때까지 앞서 받은 캐릭터를 이름으로 채운다 */
function keepAvatars(next: VaultView, prev: VaultView | null): VaultView {
  if (!prev) return next
  const face = new Map(prev.ranks.map((r) => [r.handle, r.avatar]))
  if (prev.top) face.set(prev.top.handle, prev.top.avatar)
  return {
    ...next,
    ranks: next.ranks.map((r) => ({ ...r, avatar: r.avatar ?? face.get(r.handle) ?? null })),
    top: next.top ? { ...next.top, avatar: next.top.avatar ?? face.get(next.top.handle) ?? null } : null,
  }
}

export function Game({ gameId, onOpenGames }: WorldGameProps) {
  const { profile } = useAuth()
  const userId = profile?.id ?? null
  const userIdRef = useRef(userId)
  userIdRef.current = userId
  // 온라인(같은 지역 친구, 설계 2026-11-24-fishing-online-design.md): 숨김 게임이면 관리자만 방에 들어간다
  const canOnline = !!profile?.id && !!profile?.handle && !(getWorld(gameId)?.manifest.hidden && !profile?.is_admin)
  const roomRef = useRef<{ area: string; room: WorldRoom } | null>(null)
  /** 지금 내 자랑·이모트(설계 2026-11-25-fishing-brag-discard). until은 Date.now() 기준 끝 시각 */
  const showRef = useRef<{ code: string; show: Show; until: number } | null>(null)
  const [emoteOpen, setEmoteOpen] = useState(false)
  /** 말풍선 입력칸(설계 2026-11-25-fishing-chat) */
  const [chatOpen, setChatOpen] = useState(false)
  const [chatText, setChatText] = useState('')
  const [chatHint, setChatHint] = useState<string | null>(null)
  const chatInputRef = useRef<HTMLInputElement>(null)
  const lastChatAt = useRef(-Infinity)
  const tagsRef = useRef<HTMLDivElement>(null)
  const peerOutfits = useRef(new Map<string, ReturnType<typeof peerAppearance>>())
  /** 친구가 휘두르기를 보낸 것을 처음 받은 시각(Date.now, 친구 id별). 휘두르기 show가 사라지면 지운다 */
  const peerSwings = useRef(new Map<string, number>())
  // 다른 지역까지 포함한 접속 중 친구(온라인 2단계-1): 게임 전체 프레즌스, 지역과 무관하게 한 번 들어간다
  const presenceRef = useRef<WorldPresence | null>(null)
  const [onlinePeers, setOnlinePeers] = useState<OnlinePeer[]>([])
  const [view, setView] = useState<View | null>(null)
  /** 마을회관 명예의 전당(플랫폼 게시판). 회관에 들어갈 때·창을 열 때 불러온다 */
  const [hof, setHof] = useState<HallOfFame | null>(null)
  const [hofError, setHofError] = useState(false)
  const fameFramesRef = useRef<FameFrame[]>(fameFrames(null, gameId))
  const [fameSlot, setFameSlot] = useState<FameSlot | null>(null)
  /** 마을 금고(플랫폼 vault_view). 화면에 들어올 때·마을에 들어올 때·창을 열 때·기부한 뒤 다시 읽는다. 못 받았으면 null */
  const [vault, setVault] = useState<VaultView | null>(null)
  const vaultRef = useRef<VaultView | null>(null)
  const [vaultLoading, setVaultLoading] = useState(false)
  /** 읽는 중인 요청 수 */
  const vaultLoadingRef = useRef(0)
  const [vaultBusy, setVaultBusy] = useState(false)
  const vaultBusyRef = useRef(false)
  /** 금고 값 순번: 요청(또는 기부 응답)마다 하나씩 받고, 마지막으로 쓴 값보다 오래된 응답은 버린다 */
  const vaultSeq = useRef(0)
  const vaultApplied = useRef(0)
  /** seq를 받은 금고 값을 쓴다. 이미 더 새 값을 썼으면 버린다 */
  const applyVault = (v: VaultView, seq: number) => {
    if (seq < vaultApplied.current) return
    vaultApplied.current = seq
    vaultRef.current = v
    setVault(v)
  }
  /** 금고를 다시 읽는다. 이미 읽는 중이면 그 결과를 쓴다(force: 기부 뒤처럼 꼭 새로 읽을 때). 실패하면 앞서 받은 값을 그대로 둔다 */
  const refreshVault = (force = false) => {
    if (vaultLoadingRef.current > 0 && !force) return
    const seq = ++vaultSeq.current
    vaultLoadingRef.current += 1
    setVaultLoading(true)
    loadVault(gameId).then((v) => {
      vaultLoadingRef.current -= 1
      if (!alive.current) return
      setVaultLoading(vaultLoadingRef.current > 0)
      if (v) applyVault(v, seq)
    })
  }
  const onOpenGamesRef = useRef(onOpenGames)
  onOpenGamesRef.current = onOpenGames
  const fameSeq = useRef(0)
  const refreshFame = () => {
    const seq = ++fameSeq.current
    loadHallOfFame(gameId, !!profile?.is_admin).then(
      (h) => {
        if (!alive.current || seq !== fameSeq.current) return
        fameFramesRef.current = fameFrames(h, gameId)
        setHof(h)
        setHofError(false)
      },
      () => { if (alive.current && seq === fameSeq.current) setHofError(true) },
    )
  }
  const hofRef = useRef<HallOfFame | null>(null)
  hofRef.current = hof
  /** 불러온 게시판에 없는 액자 칸(빈 벽): 행동 없음 */
  const deadFame = (i: Interaction): boolean =>
    i?.kind === 'fame' && hofRef.current !== null && boardIndexFor(hofRef.current, gameId, i.slot) === null
  /** 명예의 전당 액자가 있는 맵에 들어왔으면 새로 불러온다 */
  const enteredMap = (m: MapDef, first = false) => {
    if (m.fixtures.some((f) => f.act.kind === 'fame')) refreshFame()
    if (first || m.fixtures.some((f) => f.act.kind === 'vault')) refreshVault()
  }
  const opened = useMemo(() => openedOf(view), [view])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [phase, setPhaseState] = useState<Phase>('idle')
  const [menu, setMenuState] = useState<Menu | null>(null)
  /** 화면 위 머리글의 층 이름("광산 n층"). 광산 층 맵에 있을 때만, 맵을 바꿀 때마다 stepTransition이 고친다 */
  const [floorTitle, setFloorTitle] = useState<string | null>(null)
  /** 폐광 안에서 체력 막대를 다시 그리게 하는 눈금(ENERGY_TICK_MS마다) */
  const [, setEnergyTick] = useState(0)
  useEffect(() => {
    if (floorTitle === null) return
    const id = window.setInterval(() => setEnergyTick((n) => n + 1), ENERGY_TICK_MS)
    return () => window.clearInterval(id)
  }, [floorTitle])
  /** 다음 투척에 쓸 미끼(경제 P1). 미끼가 다 떨어지면 비운다. 투척 함수가 최신 값을 읽게 ref도 둔다 */
  const [castBait, setCastBaitState] = useState<CastBait | null>(null)
  const castBaitRef = useRef<CastBait | null>(null)
  const setCastBait = (b: CastBait | null) => {
    castBaitRef.current = b
    setCastBaitState(b)
  }
  const [notice, setNotice] = useState<Notice | null>(null)
  /** 데일리 완료·업적 단계 알림(행동 응답의 result.goals). 다른 알림을 덮지 않게 따로 둔다 */
  const [goalNote, setGoalNote] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [fit, setFit] = useState<SceneFit>({ scale: 1, w: SCENE_W, h: SCENE_H })
  const [fullscreen, setFullscreen] = useState(false)
  /** 큰 지도 레이어·필터(창을 닫아도 접속 동안 유지) */
  const [mapLayers, setMapLayers] = useState<MapLayers>(DEFAULT_LAYERS)

  const rootRef = useRef<HTMLElement>(null)
  /** 열린 창과 그 안의 조작줄. 창이 열리거나 바뀌면 초점을 창 자체로 옮긴다. */
  const panelRef = useRef<HTMLDivElement>(null)
  /** 사용자가 지금 전체화면을 원하는지, 요소 전체화면 요청이 아직 끝나지 않았는지 */
  const wantFullscreen = useRef(false)
  const fullscreenPending = useRef(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const terrainRef = useRef<HTMLCanvasElement>(null)
  const liveRef = useRef<LiveRenderer | null>(null)
  const projectionRef = useRef<SceneProjection | null>(null)
  const [quality, setQuality] = useState(loadGraphicsQuality)
  const qualityRef = useRef(quality)
  function selectQuality(next: GraphicsQuality) {
    // The 3D module may still be loading on the first click.
    qualityRef.current = next
    liveRef.current?.setGraphicsQuality(next)
    setQuality(next)
    saveGraphicsQuality(next)
    focusGame()
  }
  const [use3D, setUse3D] = useState(() => typeof WebGL2RenderingContext !== 'undefined')
  const stageRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<View | null>(null)
  /** viewRef의 view를 서버가 만든 시각(server_now). 폐광 체력은 이 시각 뒤 흐른 시간만큼 더해 보인다 */
  const viewAtRef = useRef(0)
  const menuRef = useRef<Menu | null>(null)
  /** 해금 창이 보여 주는 지역 */
  const [unlockTarget, setUnlockTarget] = useState<AreaId | null>(null)
  /** 순간이동 창을 연 이동기의 지역(창이 열린 동안은 걷지 않으므로 그대로다) */
  const [tpArea, setTpArea] = useState<AreaId>('village')
  const panelOpenedAt = useRef(0)
  /** 마지막 위치. 첫 서버 상태(열린 지역)를 받은 뒤에야 쓸 수 있는지 보고 자리를 잡는다 */
  const savedStart = useRef(userId !== null ? loadPosition(userId) : null)
  /** 첫 서버 상태로 시작 자리를 잡았는가. 그 전에는 위치를 저장하지 않는다(저장 위치를 덮어쓰지 않게) */
  const placed = useRef(false)
  const alive = useRef(true)
  const timers = useRef(new Set<number>())
  const [rt] = useState<Runtime>(() => {
    // 첫 서버 상태를 받기 전까지 쓰는 자리(그리지 않는다). 실제 시작 자리는 place가 정한다
    const map = VILLAGE
    const player: Player = { pos: { ...VILLAGE.spawn.pos }, facing: VILLAGE.spawn.facing, moving: false, walkMs: 0 }
    return {
      phase: 'idle', phaseAt: 0, busy: false, held: new Set(), chargeKey: null, openPress: null, chargeStart: 0, gauge: 0, castPower: 0,
      player, stick: STOP, keys: { ...NO_KEYS }, hereKey: interactionKey(interactionFor(map, player, openedOf(null))), hereFacing: player.facing, castSpot: 'shore', bobber: null,
      offset: 0, hookServerNow: 0, bar: null, params: null, settling: false, caughtFish: null, lastFrame: 0, map, trans: null, fade: 0,
      holes: [], holeSet: new Set(), drill: null, tideWarnKey: null, mythicAt: null, owner: null, isleView: null, galleryVisit: null, floor: 1,
      minePending: false, mineQ: null, mineDownAfter: 0, bomb: null,
      tool: 'rod', swingAt: null,
    }
  })
  const [here, setHere] = useState<Interaction>(() => interactionFor(rt.map, rt.player, openedOf(null)))
  const currentPlace = () => placeKey(rt.map.id, rt.galleryVisit?.owner.id ?? rt.owner ?? userId, rt.floor)
  /** 서버 보정 시각. 큰 지도에도 넘기므로 같은 함수를 유지한다(지도 타이머를 다시 걸지 않게) */
  const serverNow = useCallback(() => Date.now() + rt.offset, [rt])
  const [touch, setTouch] = useState(() => coarseQuery()?.matches ?? false)

  // ------------------------------------------------------------ 도우미
  const setPhase = (p: Phase) => {
    if (rt.phase !== p) rt.phaseAt = performance.now()
    rt.phase = p
    setPhaseState(p)
  }
  /** 손에 든 도구(밸리 개편 §4.1). 프레임은 rt.tool, 도구 칸은 화면 상태를 읽는다 */
  const [held, setHeldState] = useState<HeldTool>('rod')
  /** 가방에서 마지막으로 연 탭(세션 안에서만 기억) */
  const [bagTab, setBagTab] = useState<BagTab>('fish')
  /** 채비에서 마지막으로 연 탭(세션 안에서만 기억) */
  const [gearTab, setGearTab] = useState<GearTab>('tackle')
  const setHeld = (t: HeldTool) => {
    if (t !== rt.tool) rt.swingAt = null
    rt.tool = t
    setHeldState(t)
  }
  /** 고를 수 있는(잠기지 않은) 도구로 바꿔 든다. 낚시 중(던지기~당기기)에는 바꾸지 않는다(도구 칸 locked와 같은 조건) */
  const pickTool = (t: HeldTool) => {
    if (FISHING_PHASES.has(rt.phase) || rt.drill || !toolOpen(viewRef.current, t)) return
    setHeld(t)
  }
  /** 행동 버튼: 앞 대상에 맞는 도구가 있고 잠기지 않았으면 바꿔 든다(그다음 지금 행동을 그대로 한다) */
  const holdFor = (at: Interaction) => {
    const t = toolFor(at)
    if (t && toolOpen(viewRef.current, t)) setHeld(t)
  }
  /** 행동이 확정되면 대상 쪽을 본다. 3D에서는 동작이 끝나도 마지막 대각 걸음으로 되돌아가지 않는다. */
  const faceAction = () => {
    const heading = liveRef.current ? undefined : rt.player.heading
    if (rt.player.facing !== rt.hereFacing || heading !== rt.player.heading) {
      rt.player = { ...rt.player, facing: rt.hereFacing, heading }
    }
  }
  /** 지금 맵의 움직이는 상태: 서버 보정 시각의 물때와 이 방문의 얼음 구멍 */
  const dynAt = (cond: Conditions): MapDynamic => ({ tide: tideAt(cond.gameMinute), holes: rt.holeSet })
  const dynNow = (): MapDynamic => dynAt(conditionsAt(Date.now() + rt.offset))
  const setHoles = (holes: string[]) => {
    rt.holes = holes
    rt.holeSet = new Set(holes)
  }
  /** 오류 알림을 덮지 않는 잠깐 안내 */
  const flashInfo = (text: string, ms: number) => {
    setNotice((n) => (n && n.kind !== 'info' ? n : { kind: 'info', text }))
    later(() => setNotice((n) => (n?.kind === 'info' && n.text === text ? null : n)), ms)
  }
  /** 걷기 입력을 모두 놓는다. 키를 뗀 알림은 창이 초점을 잃으면 오지 않을 수 있다. */
  const clearMove = () => {
    rt.stick = STOP
    rt.keys = { ...NO_KEYS }
  }
  /**
   * 창이 초점을 잃거나 가려졌다: 뗀 알림이 오지 않을 수 있으므로 누르고 있던 것을 모두 놓는다.
   * 아직 던지지 않은 충전은 던지지 않고 대기로 돌아간다(던지는 요청이 이미 나갔으면 그대로 둔다).
   */
  const dropInput = () => {
    clearMove()
    rt.held.clear()
    rt.chargeKey = null
    rt.openPress = null
    if (rt.phase === 'charging' && !rt.busy) setPhase('idle')
  }
  /** 초점을 게임으로 돌려 스페이스(던지기)가 방금 누른 버튼을 다시 누르지 않게 한다 */
  const focusGame = () => rootRef.current?.focus({ preventScroll: true })
  const focusSurface = () => (panelRef.current ?? rootRef.current)?.focus({ preventScroll: true })
  /** 지금 자리의 상호작용. 남의 섬에서는 고정물(텐트 안내 등) 행동이 없다 */
  const hereAt = (areas: Opened, dyn: MapDynamic): Interaction => {
    // 앞 칸 먼저(예전과 같다). 옆 칸 대상은 앞 칸이 비고 꾸미기·안내도 없을 때만 본다
    const frontRaw = interactionAt(rt.map, rt.player.pos, rt.player.facing, areas, dyn)
    rt.hereFacing = rt.player.facing
    const usable = (i: NonNullable<Interaction>): boolean =>
      !(rt.owner !== null && isFixtureAct(i)) && !(i.kind === 'mineDoor' && !mineOn()) && i.kind !== 'furnSpot' && i.kind !== 'furn'
    // 남의 섬에서는 고정물(텐트 안내 등) 행동이 없다. 갱도 입구는 광산 플래그가 켜져야 쓸 수 있다(꺼져 있으면 서버 행동이 모두 feature_off)
    let at: Interaction = frontRaw && usable(frontRaw) ? frontRaw : null
    // 집 안 가구는 걸어가 놓지 않고 꾸미기 도면 편집으로 놓는다(2026-12-13)
    if (at?.kind === 'furnSpot' || at?.kind === 'furn') at = null
    // 내 섬의 개간 구역 나무·바위: 왜 못 캐는지 알려 준다
    if (!at && rt.map.id === 'isle' && rt.owner === null) {
      const sh = ownShapeOf(viewRef.current?.isle)
      const { tx, ty } = tileOf(rt.player.pos)
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[rt.player.facing]
      const zone = sh ? isleZoneTiles(sh.layout).get(`${tx + dx},${ty + dy}`) : undefined
      if (sh && zone !== undefined && zone > (sh.cleared ?? 0)) return { kind: 'notice', text: ZONE_TREE_NOTICE }
    }
    // 1인칭은 시선 앞 칸만 사용한다. 다른 시점은 옆·뒤에도 대상이 있는지 확인한다.
    if (!at && !frontRaw && !look.fps) {
      const near = interactionNear(rt.map, rt.player.pos, rt.player.facing, areas, dyn, usable)
      at = near.at
      rt.hereFacing = near.facing
    }
    // 숲에서 오늘의 나무가 아닌 나무 앞: 왜 못 베는지 알려 준다(오늘의 나무만 반짝인다)
    if (!at && !frontRaw && rt.map.id === 'forest') {
      const { tx, ty } = tileOf(rt.player.pos)
      const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[rt.player.facing]
      if (tileAt(rt.map, tx + dx, ty + dy) === 'tree') {
        const stump = rt.map.stumps?.some((p) => p.tx === tx + dx && p.ty === ty + dy)
        return { kind: 'notice', text: stump ? '오늘은 이미 나무를 벴습니다. 내일은 다른 나무가 반짝입니다' : FOREST_TREE_NOTICE }
      }
    }
    return at
  }
  /** 친구 섬·전시관을 구경하는 동안에는 방문 전 위치를 유지한다. */
  const savePlayer = () => {
    const id = userIdRef.current
    if (id === null || !placed.current || rt.owner !== null || rt.galleryVisit) return
    // 광산 층은 저장하지 않는다(층 맵을 모르는 시작 위치 계산): 다음 접속은 동굴 갱도 입구 앞
    if (rt.map.id === 'mine') {
      const d = MINE_DOOR_FRONT
      savePosition(id, { area: 'cave', pos: { x: d.tx * TILE + TILE / 2, y: d.ty * TILE + TILE / 2 }, facing: d.facing })
      return
    }
    savePosition(id, { area: rt.map.id, pos: rt.player.pos, facing: rt.player.facing })
  }
  /**
   * 첫 서버 상태를 받았다: 열린 지역으로 저장 위치를 다시 보고 시작 자리를 잡는다.
   * 그 지역이 안 열렸거나 아직 잠긴 문 칸이면 마을 시작 위치(상점 문 앞).
   */
  const place = (v: View) => {
    const areas = openedOf(v)
    const shape = ownShapeOf(v.isle)
    const start = startPosition(savedStart.current, areas, shape)
    rt.map = start.area === 'forest' ? forestNow(v) : mapFor(start.area, shape) ?? VILLAGE
    rt.player = { pos: { ...start.pos }, facing: start.facing, moving: false, walkMs: 0 }
    syncOwnIsle()
    // Wait for the load transaction to publish the migrated avatar.
    enteredMap(rt.map, true)
    const at = hereAt(areas, dynNow())
    rt.hereKey = interactionKey(at)
    setHere(at)
    placed.current = true
  }
  const setMenu = (m: Menu | null) => {
    if (m) {
      clearMove()
      rt.held.clear()
      rt.chargeKey = null
      rt.openPress = null
      if (GUARDED.has(m)) panelOpenedAt.current = performance.now()
    }
    menuRef.current = m
    setMenuState(m)
  }
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms)
    timers.current.add(id)
  }
  const clearTimers = () => {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current.clear()
  }
  const resetFight = () => {
    rt.bar = null
    rt.params = null
    rt.settling = false
  }

  async function send<R>(body: Parameters<typeof world>[0]): Promise<WorldView<View, R>> {
    rt.busy = true
    setBusy(true)
    try {
      const res = await world<View, R>(body)
      if (alive.current) {
        const note = goalsText((res.result as { goals?: GoalsNote } | null)?.goals)
        if (note) {
          setGoalNote(note)
          later(() => { if (alive.current) setGoalNote(null) }, GOAL_NOTE_MS)
        }
        rt.offset = res.server_now - Date.now()
        // 첫 프레임(첫 view가 그려진 뒤 시작)보다 먼저 시작 자리를 잡는다
        if (!placed.current) place(res.view)
        viewRef.current = res.view
        viewAtRef.current = res.server_now
        setView(res.view)
      }
      return res
    } finally {
      rt.busy = false
      if (alive.current) setBusy(false)
    }
  }
  const act = async <R,>(payload: Action) => {
    const res = await send<R>({ game: gameId, action: 'act', payload })
    if (alive.current && (payload.type === 'setFace' || payload.type === 'wear' || payload.type === 'buyWear')) {
      if (rt.map.id === 'village') refreshVault(true)
      if (rt.map.id === 'hall') refreshFame()
    }
    return res
  }

  /** 오늘 과제가 아직 없으면 뽑게 한다(서버는 행동이 있어야 뽑는다). 실패해도 조용히 넘어간다 */
  async function openDaily(v: View | null) {
    if (!v || (v.daily?.day === kstDayOf(Date.now() + rt.offset) && (v.daily?.tasks.length ?? 0) > 0)) return
    try {
      await act({ type: 'dailyOpen' })
    } catch {
      // 다음 행동에 뽑힌다
    }
  }
  async function goalAct(a: Action, done: string) {
    setNotice(null)
    try {
      await act(a)
      if (alive.current) setNotice({ kind: 'info', text: done })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function load() {
    setLoadError(null)
    try {
      const res = await send({ game: gameId, action: 'load' })
      void openDaily(res.view)
    } catch (e) {
      if (alive.current) setLoadError(errorMessage(codeOf(e)))
    }
  }

  /** 서버 상태를 모르게 된 실패: 진행을 접고 view를 다시 불러온 뒤 idle. */
  async function recover(code: string) {
    clearTimers()
    resetFight()
    setOutcome(null)
    setPhase('idle')
    if (!SILENT_CODES.has(code)) setNotice({ kind: 'error', text: fishingMessage(code) })
    try {
      await send({ game: gameId, action: 'load' })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  function showOutcome(o: Outcome) {
    resetFight()
    rt.caughtFish = o.kind === 'caught' ? o.fish : null
    const mythic = o.kind === 'caught' && isMythic(o.fish.species)
    if (mythic) rt.mythicAt = performance.now()
    setOutcome(o)
    setPhase(o.kind)
    later(() => {
      rt.caughtFish = null
      setOutcome(null)
      setPhase('idle')
    }, mythic ? MYTHIC_OUTCOME_MS : o.kind === 'caught' && isLegend(o.fish.species) ? LEGEND_OUTCOME_MS : OUTCOME_MS)
  }

  // ------------------------------------------------------------ 단계
  async function cast(power: number) {
    const area = castArea(rt.map.id)
    rt.castPower = power
    rt.bobber = castTarget(rt.map, rt.player.pos, rt.player.facing, power, dynNow())
    let res: WorldView<View, PendingView>
    try {
      // 고른 미끼가 남아 있으면 같이 보낸다(경제 P1, 플래그가 꺼져 있으면 고를 수 없다)
      const sel = castBaitRef.current
      const have = sel ? econOf(viewRef.current ?? {}).baits[sel.bait] : 0
      const bait = sel && have > 0 ? { bait: sel.bait, ...(sel.target ? { target: sel.target } : {}) } : {}
      res = await act<PendingView>({ type: 'cast', area, power, spot: rt.castSpot, ...bait })
      if (sel && econOf(res.view).baits[sel.bait] < 1) setCastBait(null)
    } catch (e) {
      if (!alive.current) return
      const code = codeOf(e)
      setPhase('idle')
      const tier = AREAS.find((a) => a.id === area)?.minRod ?? (CAST_ROD_TIERS.length === 1 ? CAST_ROD_TIERS[0] : undefined)
      const text = code === 'spot_closed' ? closedSpotMessage(rt.castSpot) : fishingMessage(code, tier)
      setNotice(code === 'bag_full' ? { kind: 'bag_full' } : { kind: 'error', text })
      return
    }
    if (!alive.current) return
    const p = res.result ?? res.view.pending
    if (!p) {
      setPhase('idle')
      return
    }
    setPhase('waiting')
    const biteAt = p.startedAt + p.biteDelayMs
    later(() => {
      setPhase('bite')
      later(() => void lose(false), HOOK_WINDOW_MS)
    }, Math.max(0, biteAt - serverNow()))
  }

  /** 너무 일찍 챘거나 챔 창을 놓쳤다. 어종은 모른 채 끝낸다. */
  async function lose(early: boolean) {
    clearTimers()
    try {
      await act({ type: 'resolve', success: false, perfect: false })
    } catch (e) {
      if (alive.current) await recover(codeOf(e))
      return
    }
    if (alive.current) showOutcome({ kind: 'lost', early })
  }

  async function hook() {
    clearTimers()
    let res: WorldView<View, { species: string; sizeCm: number }>
    try {
      res = await act<{ species: string; sizeCm: number }>({ type: 'hook' })
    } catch (e) {
      if (!alive.current) return
      const code = codeOf(e)
      if (code === 'too_early' || code === 'too_late') await lose(code === 'too_early')
      else await recover(code)
      return
    }
    if (!alive.current) return
    if (!res.result) {
      await recover('network')
      return
    }
    rt.hookServerNow = res.server_now
    rt.bar = initBar()
    rt.params = barParams(res.result.species, res.view.rodTier, res.view.equipped ?? [], res.view.buffs ?? [])
    // 안정 포션(경제 P2): 켜져 있으면 바 기본폭 ×1.10(화면만)
    if (featureOn('alchemy') && potionOn(galleryOf(res.view), 'calm')) rt.params = { ...rt.params, barSize: rt.params.barSize * CALM_BAR }
    rt.settling = false
    setPhase('fighting')
  }

  /** 미니게임이 끝났다. 서버는 챈 뒤 MIN_FIGHT_MS 전의 성공을 거절하므로 그때까지 기다렸다 보낸다. */
  function endFight(success: boolean, perfect: boolean) {
    rt.settling = true
    const wait = success ? Math.max(0, rt.hookServerNow + MIN_FIGHT_MS - serverNow()) : 0
    later(() => void finishFight(success, success && perfect), wait)
  }

  async function finishFight(success: boolean, perfect: boolean) {
    const before = viewRef.current
    let res: WorldView<View, { caught: Fish | null; completed?: string[]; buff?: BuffId; autoMeal?: boolean }>
    try {
      res = await act<{ caught: Fish | null; completed?: string[]; buff?: BuffId; autoMeal?: boolean }>({ type: 'resolve', success, perfect })
    } catch (e) {
      if (alive.current) await recover(codeOf(e))
      return
    }
    if (!alive.current) return
    const fish = res.result?.caught ?? null
    const buff = BUFFS.find((b) => b.id === res.result?.buff)?.id
    if (fish) showOutcome({ kind: 'caught', fish, isNew: !before?.dex[fish.species], ...(buff ? { buff } : {}), ...(res.result?.autoMeal ? { meal: true } : {}) })
    else showOutcome({ kind: 'lost', early: false })
    // 이번 잡이로 깬 과제(서버가 정한다): 첫 과제를 알린다. 나머지는 과제 목록에서 보인다
    const done = CHALLENGES.find((c) => res.result?.completed?.includes(c.id))
    if (done) setNotice({ kind: 'info', text: `도전과제 완료! ${done.title} — ${areaNameOf(done.area)} 순간이동기가 켜졌습니다` })
  }

  // ------------------------------------------------------------ 입력
  function press(source: Source, key: string) {
    if (look.fps && rt.phase === 'idle' && !rt.drill) rt.player = look.face(rt.player)
    rt.held.add(key)
    // 폐광 캐기 줄: 곡괭이질 요청이 진행 중이어도 행동 누르기를 받는다(뗄 때 줄에 넣는다)
    if (rt.busy && rt.minePending && source === 'action' && rt.phase === 'idle' && rt.map.id === 'mine' && !rt.trans && !menuRef.current) {
      const at = hereAt(opened, dynNow())
      if (at?.kind === 'node') rt.openPress = { key, at: interactionKey(at) }
      return
    }
    if (rt.busy || rt.trans || rt.drill || menuRef.current || !viewRef.current || editRef.current) return
    switch (rt.phase) {
      case 'idle': {
        if (source !== 'action') break
        const at = hereAt(opened, dynNow())
        if (!at) break
        if (at.kind !== 'fish') {
          // 상점·해금 창과 배는 뗄 때 연다: 누를 때 열면 같은 손가락의 클릭이 방금 뜬 창의 버튼에 떨어진다
          rt.openPress = { key, at: interactionKey(at) }
          break
        }
        // 충전부터는 걷지 않으므로 자리와 방향이 그대로 고정된다.
        // 뗀 알림을 잃은 상점 누르기가 남아 있으면 버린다(같은 열쇠의 떼기를 상점 쪽이 가로채지 않게).
        setNotice(null)
        faceAction()
        holdFor(at)
        rt.openPress = null
        rt.chargeKey = key
        rt.castSpot = at.spot
        rt.chargeStart = performance.now()
        rt.gauge = 0
        setPhase('charging')
        break
      }
      case 'waiting':
        void lose(true)
        break
      case 'bite':
        void hook()
        break
      default:
        break
    }
  }

  function release(key: string) {
    rt.held.delete(key)
    if (key === rt.openPress?.key) {
      const pressedAt = rt.openPress.at
      rt.openPress = null
      // 아직 대기 중이고 누를 때와 같은 자리(상점 문·잠긴 문·선착장 앞)일 때만. 폐광 요청 중의 바위 누르기는 줄에 넣는다
      const queueing = rt.busy && rt.minePending && rt.map.id === 'mine'
      if (rt.phase !== 'idle' || (rt.busy && !queueing) || rt.trans || rt.drill || menuRef.current) return
      const at = hereAt(opened, dynNow())
      if (!at || interactionKey(at) !== pressedAt) return
      if (queueing && at.kind !== 'node') return
      // 옆 칸 대상이면 그쪽으로 돌아선 뒤 행동한다(휘두르기·내려놓기 방향이 맞게)
      faceAction()
      holdFor(at)
      if (at.kind === 'drill') {
        startDrill()
      } else if (at.kind === 'shop') {
        setNotice(null)
        setMenu('shop')
      } else if (at.kind === 'gate') {
        openUnlock(at.area)
      } else if (at.kind === 'dock') {
        // 마을 선착장은 목적지 창(섬·내 섬·친구 섬, 내 섬 설계 §5.3). 그 밖은 열렸으면 배를 타고, 아니면 배 구매 창
        // 내 섬 ↔ 내 농장 배는 무료·즉시(개인 농장 §8)
        if (at.target === 'farm') void goFarm()
        else if (rt.map.id === 'farm') backToIsle()
        else if (rt.map.id === 'village') openBoat()
        else if (opened.has(at.target)) sail(at.target)
        else openUnlock(at.target)
      } else if (at.kind === 'teleporter') {
        setNotice(null)
        setTpArea(rt.map.id)
        setMenu('teleport')
      } else if (at.kind === 'wardrobe') {
        setNotice(null)
        setMenu('wardrobe')
      } else if (at.kind === 'fridge' || at.kind === 'trash') {
        setNotice(null)
        setMenu(at.kind)
      } else if (at.kind === 'elevator') {
        setNotice(null)
        setMenu('elevator')
      } else if (at.kind === 'gallery') {
        setNotice(null)
        setMenu('gallery')
      } else if (at.kind === 'fame') {
        if (deadFame(at)) return
        setNotice(null)
        setFameSlot(at.slot)
        refreshFame()
        setMenu('fame')
      } else if (at.kind === 'laptop') {
        onOpenGamesRef.current?.()
      } else if (at.kind === 'tideClosed') {
        flashInfo(closedSpotMessage(at.spot), TIDE_NOTICE_MS)
      } else if (at.kind === 'notice') {
        flashInfo(at.text, TIDE_NOTICE_MS)
      } else if (at.kind === 'node') {
        // 휘두르기를 시작하는 동시에 요청을 보낸다(응답을 기다리지 않는다, §4.2.1)
        if (swings(rt.tool)) rt.swingAt = performance.now()
        if (rt.map.id === 'mine') mineInput('hit')
        // 숲 오늘의 나무(v51): 한 번 휘두르며 벌목 미니게임 창을 연다
        else if (rt.map.id === 'forest') openChop(at.id)
      } else if (at.kind === 'mineDoor') {
        setNotice(null)
        setMenu(viewRef.current?.mine ? 'mineFloor' : 'mineRepair')
      } else if (at.kind === 'mineLift') {
        setNotice(null)
        setMenu('mineFloor')
      } else if (at.kind === 'ladder') {
        if (at.dir === 'up') leaveMine()
        // 곡괭이질 직후·출구가 막 나온 직후의 누르기는 연타로 보고 내려가지 않는다
        else if (performance.now() >= rt.mineDownAfter) void mineDown()
      } else if (at.kind === 'workbench') {
        setNotice(null)
        setMenu('workbench')
      } else if (at.kind === 'vault') {
        setNotice(null)
        refreshVault()
        setMenu('vault')
      } else if (at.kind === 'forecast') {
        setNotice(null)
        setMenu('forecast')
      } else if (at.kind === 'farm') {
        openFarmFixture(at.id)
      }
      return
    }
    // 충전은 시작한 누르기를 뗄 때만 던진다. 다른 손가락을 떼도 끊기지 않는다.
    if (key !== rt.chargeKey || rt.phase !== 'charging' || rt.busy) return
    rt.chargeKey = null
    const power = gaugeAt(performance.now() - rt.chargeStart)
    rt.gauge = power
    void cast(power)
  }

  /** 보고 있는 얼음 칸에 구멍을 뚫기 시작한다(DRILL_MS 뒤 구멍. 그동안 걷지 않는다) */
  function startDrill() {
    const { tx, ty } = standTile(rt.map, rt.player.pos, dynNow())
    const step = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[rt.player.facing]
    setNotice(null)
    rt.drill = { tx: tx + step[0], ty: ty + step[1], ms: 0 }
  }

  /** 뚫기를 DRILL_MS만큼 진행했으면 구멍을 낸다. 넷째 구멍이면 가장 오래된 구멍이 다시 언다 */
  function stepDrill(dt: number) {
    const d = rt.drill
    if (!d) return
    d.ms += Math.min(Math.max(dt, 0), TRANSITION_STEP_MAX_MS)
    if (d.ms < DRILL_MS) return
    rt.drill = null
    const before = rt.holes
    const next = addHole(before, d.tx, d.ty)
    setHoles(next)
    if (before.length >= MAX_HOLES && !before.includes(`${d.tx},${d.ty}`)) flashInfo(REFROZE_TEXT, TIDE_NOTICE_MS)
    // 발 사각형이 새 구멍에 걸쳐 있으면 서 있던 칸 가운데로 당긴다(그 칸은 늘 걸을 수 있다)
    const { pos } = rt.player
    if (feetBlocked(rt.map, pos.x, pos.y, opened, dynNow())) {
      const t = standTile(rt.map, pos, dynNow())
      rt.player = { ...rt.player, pos: { x: t.tx * TILE + TILE / 2, y: t.ty * TILE + TILE / 2 } }
    }
  }

  /**
   * 물때 맵: 썰물이 끝나 진흙이 물이 되면, 낚시 중이 아닐 때 페이드와 함께 가장 가까운 늘 걷는 칸으로 옮긴다
   * (낚시 중이면 끝난 뒤에). 썰물 끝 TIDE_WARN_MIN분 전에 한 번 "곧 밀물입니다".
   */
  function stepTide(cond: Conditions, dyn: MapDynamic) {
    if (!rt.map.tidal || rt.trans) return
    const gm = cond.gameMinute
    if (dyn.tide === 'low') {
      const end = nextTideChange(gm)
      const left = (((end - gm) % 1440) + 1440) % 1440
      const key = `${cond.gameDay}-${end}`
      if (left <= TIDE_WARN_MIN && rt.tideWarnKey !== key) {
        rt.tideWarnKey = key
        flashInfo(TIDE_WARN_TEXT, TIDE_NOTICE_MS)
      }
      return
    }
    // 등대 갯바위는 낚시 가능 여부만 바뀌므로 밀물에 플레이어를 옮기지 않는다.
    if (rt.map.spots.mud === undefined) return
    // 창이 열려 있으면 닫은 뒤에 옮긴다
    if (rt.phase !== 'idle' || rt.busy || rt.drill || menuRef.current) return
    const { pos } = rt.player
    if (!feetBlocked(rt.map, pos.x, pos.y, opened, dyn)) return
    // 진흙으로 이어진 땅이 없으면(맵 데이터 실수) 그 맵 시작 위치로: 물 위에 갇히지 않게
    const dry = nearestDryTile(rt.map, standTile(rt.map, pos, dyn), opened) ?? tileOf(rt.map.spawn.pos)
    startTransition(rt.map.id, { tx: dry.tx, ty: dry.ty, facing: rt.player.facing }, { say: TIDE_IN_TEXT })
  }

  /** 해금 창을 연다(잠긴 문 앞, 또는 안 연 지역으로 가는 선착장 앞) */
  function openUnlock(area: AreaId) {
    setNotice(null)
    setUnlockTarget(area)
    setMenu('unlock')
  }

  /** 선착장에서 배를 탄다: 출구와 같은 페이드로 대상 지역 선착장 쪽(dock.entry)에 내린다 */
  function sail(target: AreaId) {
    const dock = rt.map.docks.find((d) => d.target === target)
    if (dock && mapFor(target)) startTransition(target, dock.entry)
  }

  /** 출구에 닿았거나 배를 탔다: 입력을 잠그고 페이드 아웃을 시작한다. entry는 도착 맵(target)에서 설 칸과 방향 */
  function startTransition(target: AreaId, entry: TileFacing, arrival: Arrival = {}) {
    // 조이스틱·방향키는 놓지 않는다: 누른 채 도착하면 페이드 뒤에 이어서 걷는다(걷기는 전환 중 막혀 있다)
    rt.held.clear()
    rt.openPress = null
    rt.player = { ...rt.player, moving: false, walkMs: 0 }
    rt.trans = { target, entry, ms: 0, swapped: false, ...arrival }
  }

  /** 친구 전시관을 불러오는 중에 창을 닫거나 다른 층을 골랐으면 이동하지 않는다. */
  function takeElevator(area: AreaId, visit?: GalleryVisit) {
    if (rt.trans || menuRef.current !== 'elevator' || !opened.has(area)) return
    closeMenu()
    setNotice(null)
    const say = area === 'hall2' ? (visit ? `${visit.owner.handle}의 전시관` : '내 전시관') : undefined
    startTransition(area, HALL_ELEVATOR_ENTRY, { galleryVisit: visit, say })
  }
  function returnToGallery() {
    if (rt.trans || !rt.galleryVisit) return
    closeMenu()
    setNotice(null)
    startTransition('hall2', GALLERY_ENTRY, { say: '내 전시관' })
  }

  // ------------------------------------------------------------ 내 섬(내 섬 설계 §5.3)
  const [boatFriends, setBoatFriends] = useState<readonly WorldPlayer[] | null>(null)
  const [boatNote, setBoatNote] = useState<string | null>(null)
  /** 섬 이름("{아이디}의 섬")에 쓰는 섬 주인 목록. 접속할 때 한 번, 친구 섬 목록을 열 때 다시 받는다 */
  const [islePlayers, setIslePlayers] = useState<readonly WorldPlayer[]>([])
  function openBoat() {
    setNotice(null)
    setBoatFriends(null)
    setBoatNote(null)
    setMenu('boat')
  }
  /** 섬으로 출발: 창을 닫고 페이드 뒤 배에서 내리는 칸에 선다. 남의 섬이면 도착 알림이 "{아이디}의 섬" */
  function goIsle(shape: IsleShape, owner: string | null, handle?: string) {
    if (menuRef.current) closeMenu()
    startTransition('isle', isleArrival(shape.layout), { say: owner && handle ? `${handle}의 섬` : undefined, isle: { ...shape, owner } })
  }
  /** 숲 맵: 오늘 벤 나무(그 뷰의 섬 기록, 섬이 없으면 없음)를 뺀 벌목 나무 nodes. 날짜는 서버와 같은 한국 시간 하루 */
  const forestDay = useRef<number | null>(null)
  const forestNow = (v: View | null | undefined, now = Date.now() + rt.offset) => {
    forestDay.current = Math.floor((now + KST_OFFSET_MS) / 86_400_000)
    return forestMap(kstDayOf(now), choppedToday(v?.isle, now))
  }
  /** 지금 섬(내 섬 또는 구경하는 섬)의 시설 외형. 남의 섬은 publicView의 facilities(옛 서버면 없음) */
  const facilitiesHere = () => {
    if (rt.owner !== null) {
      const v = rt.isleView
      return v?.isle && Array.isArray(v.facilities) ? facilityScene(v.isle.layout, v.facilities) : []
    }
    const v = viewRef.current
    return v?.isle ? facilityScene(v.isle.layout, galleryOf(v).projects) : []
  }
  /** 지금 있는(또는 갈) 섬·집의 맵 값: 남의 섬이면 구경 값, 아니면 내 서버 상태 */
  const shapeNow = (): IsleShape | null => (rt.owner !== null ? shapeOf(rt.isleView?.isle) : ownShapeOf(viewRef.current?.isle))
  /** 내 섬·집에서 서버 상태가 바뀌었으면(짓기·놓기·치우기) 페이드 없이 맵만 바꾼다(서 있는 칸은 그대로 걸을 수 있다) */
  const refreshOwnPlace = () => {
    if (rt.owner !== null || (rt.map.id !== 'isle' && rt.map.id !== 'home') || rt.trans) return
    const next = mapFor(rt.map.id, shapeNow())
    if (next) rt.map = next
  }
  function boatIsland() {
    if (opened.has('island')) {
      closeMenu()
      sail('island')
    } else openUnlock('island')
  }
  function boatMine() {
    const shape = ownShapeOf(viewRef.current?.isle)
    if (shape) goIsle(shape, null)
    else setMenu('isle')
  }
  async function boatFriendList() {
    setBoatNote(null)
    try {
      const list = await worldPlayers(gameId, PREVIEW_ISLE_KEY)
      if (!alive.current) return
      setIslePlayers(list)
      setBoatFriends(list)
    } catch {
      if (alive.current) setBoatNote('친구 목록을 불러오지 못했습니다')
    }
  }
  async function visitFriend(p: WorldPlayer) {
    setBoatNote(null)
    rt.busy = true
    setBusy(true)
    try {
      const res = await worldVisit<{ isle: IsleLike; outfit: unknown; facilities?: unknown }>(gameId, p.id)
      if (!alive.current) return
      const shape = shapeOf(res.view?.isle)
      if (!shape) {
        setBoatNote('섬에 갈 수 없습니다')
        return
      }
      // 기다리는 동안 창을 닫았거나 다른 곳으로 가는 중이면 출발하지 않는다
      if (menuRef.current !== 'boat' || rt.trans) return
      rt.isleView = res.view
      goIsle(shape, p.id, res.owner?.handle || p.handle)
    } catch {
      if (alive.current) setBoatNote('섬에 갈 수 없습니다')
    } finally {
      rt.busy = false
      if (alive.current) setBusy(false)
    }
  }
  // ------------------------------------------------------------ 내 농장(개인 농장 설계 2026-12-04 §4.1·§8)
  /** 이랑 창이 보는 이랑 번호 */
  const [farmBed, setFarmBed] = useState(0)
  /** 공사 예정지·우리 창이 보는 시설 */
  const [farmSite, setFarmSite] = useState<FacilityId>('stove')
  /** 내 섬 선착장의 농장행 배: 처음이면 농장을 시작(farmStart)한 뒤 페이드로 농장 도착 칸에 선다 */
  async function goFarm() {
    if (!farmOn() || rt.owner !== null || rt.trans) return
    setNotice(null)
    if (!viewRef.current?.farm) {
      try {
        await act({ type: 'farmStart' })
      } catch (e) {
        if (!alive.current) return
        const code = codeOf(e)
        if (code !== 'already_started') {
          setNotice({ kind: 'error', text: farmError(code) })
          return
        }
        await reload()
      }
      if (!alive.current || !viewRef.current?.farm) return
    }
    // 기다리는 동안 다른 곳으로 갔으면 출발하지 않는다
    if (rt.map.id !== 'isle' || rt.owner !== null || rt.trans) return
    startTransition('farm', FARM_ARRIVAL)
  }
  /** 농장 선착장의 섬행 배: 내 섬 선착장(농장행 배 옆)에 내린다 */
  function backToIsle() {
    const sh = ownShapeOf(viewRef.current?.isle)
    if (sh) startTransition('isle', ISLE_FROM_FARM, { isle: { ...sh, owner: null } })
  }
  /** 농장 고정물: 갈린 이랑이면 이랑 창, 안 간 이랑·안 지은 자리는 공사 예정지 창, 지은 우리는 우리 창, 지은 설비는 설비 창, 창고 창 */
  function openFarmFixture(id: string) {
    const farm = viewRef.current?.farm
    if (!farm) return
    const openSite = (f: FacilityId) => {
      setNotice(null)
      setFarmSite(f)
      setMenu('farmSite')
    }
    const bed = bedOfFixture(id)
    if (bed !== null) {
      if (bed < farmBeds(farm)) {
        setNotice(null)
        setFarmBed(bed)
        setMenu('farmBed')
      } else openSite(bed < 2 * BEDS_PER_STEP ? 'field12' : 'field18')
      return
    }
    const site = siteOfFixture(id)
    if (site) {
      if (!farm.built.includes(site)) openSite(site)
      else if (isPenFacility(site) || isMachine(site)) {
        setNotice(null)
        setFarmSite(site)
        setMenu(isPenFacility(site) ? 'farmPen' : 'farmMachine')
      }
      return
    }
    if (id === 'storage') {
      setNotice(null)
      setMenu('farmStorage')
    }
  }
  const farmPlayback = useRef<FarmPlayback>({ queue: [] })
  /** 농장 행동: 성공하면 done(결과)을 잠깐 알리고 true, 실패하면 농장 문구로 알리고 false */
  async function farmAct<R>(payload: Action, done: (r: R | null) => string | null): Promise<boolean> {
    setNotice(null)
    try {
      const before = viewRef.current?.farm
      const res = await act<R>(payload)
      if (!alive.current) return true
      if (before && res.view.farm && rt.map.id === 'farm') {
        const pending = farmPlayback.current
        pending.queue = [...pending.queue, ...farmGestures(before, res.view.farm, payload)].slice(-4)
      }
      const text = done(res.result ?? null)
      if (text) flashInfo(text, TIDE_NOTICE_MS)
      return true
    } catch (e) {
      const code = codeOf(e)
      // 판매 금액이 어긋났으면 화면의 하루 충전량(my_wallet daily_charge)이 낡았을 수 있다: 다시 읽는다
      if (payload.type === 'farmSell' && code === 'price_mismatch') void refreshWallet()
      if (alive.current) setNotice({ kind: 'error', text: farmError(code) })
      return false
    }
  }
  const harvestBed = (bed: number) => void farmAct<{ got?: Partial<Record<CropId, number>> }>({ type: 'farmHarvest', bed }, (r) => {
    const got = Object.entries(r?.got ?? {}).map(([c, n]) => `${CROPS[c as CropId].label} ${n}`)
    return got.length ? `거뒀습니다: ${got.join(', ')}` : null
  })
  const plantBed = (bed: number, crop: CropId, plots?: number[]) =>
    farmAct({ type: 'farmPlant', bed, crop, ...(plots ? { plots } : {}) }, () => `${withObject(CROPS[crop].label)} 심었습니다`)
  const buildFarm = (id: FacilityId, seen: number) =>
    void farmAct({ type: 'farmBuild', id, seen }, () => {
      // 지은 시설 자리는 이제 공사 예정지가 아니다: 우리·설비면 그 창을 바로 열고(farmSite는 이미 그 시설), 밭 확장은 창을 닫는다
      setMenu(isPenFacility(id) ? 'farmPen' : isMachine(id) ? 'farmMachine' : null)
      return `${withObject(FACILITY_LABEL[id])} 지었습니다`
    })
  const buyFarmAnimal = (kind: AnimalId, seen: number) =>
    void farmAct({ type: 'farmBuyAnimal', kind, seen }, () => `${withObject(ANIMAL_LABELS[kind])} 들였습니다`)
  const tendPen = (facility: FacilityId) =>
    void farmAct<{ got?: Partial<Record<GoodsId, number>>; feedCost?: number; unfed?: number }>({ type: 'farmTend', facility }, (r) => {
      const got = Object.entries(r?.got ?? {}).map(([g, n]) => `${GOODS[g as GoodsId].label} ${n}`)
      const parts = [got.length ? `거뒀습니다: ${got.join(', ')}` : '', r?.feedCost ? `먹이값 ${r.feedCost.toLocaleString('ko-KR')} JWD` : '']
      if (r?.unfed) parts.push(`JWD가 부족해 ${r.unfed}마리는 못 먹였습니다`)
      const text = parts.filter(Boolean).join(' · ')
      return text || '돌봤습니다'
    })
  /** 설비: 다 된 것 꺼내기(load 없음) 또는 꺼내고 빈 칸에 넣기. 사료는 결과 got에 없으니 사료 재고 차이로 센다 */
  const runFarmMachine = (facility: FacilityId, load: RecipeId[]) => {
    const feedBefore = { ...(viewRef.current?.farm?.feed ?? {}) }
    void farmAct<{ got?: Partial<Record<ItemId, number>>; fees?: number }>({ type: 'farmMachine', facility, ...(load.length ? { load } : {}) }, (r) => {
      const feedAfter = viewRef.current?.farm?.feed ?? {}
      const got = Object.entries(r?.got ?? {}).map(([id, n]) => `${itemLabel(id as ItemId)} ${n}`)
      for (const [k, n] of Object.entries(feedAfter)) {
        const d = (n ?? 0) - (feedBefore[k as AnimalId] ?? 0)
        if (d > 0) got.push(`${ANIMAL_LABELS[k as AnimalId]} 사료 ${d}`)
      }
      const parts = [got.length ? `꺼냈습니다: ${got.join(', ')}` : '']
      if (load.length) {
        const fee = r?.fees ? ` (수수료 ${r.fees.toLocaleString('ko-KR')} JWD)` : ''
        parts.push(`${load.map((x) => RECIPES[x].label).join(', ')} 넣었습니다${fee}`)
      }
      return parts.filter(Boolean).join(' · ') || '꺼낼 것이 없습니다'
    })
  }
  /** 잔액을 화면 view.gold에 옮긴다(기부는 world 행동이 아니라 world 응답이 잔액을 바꿔 주지 않는다) */
  const setViewGold = (gold: number) => {
    const v = viewRef.current
    if (!v || v.gold === gold) return
    const next = { ...v, gold }
    viewRef.current = next
    setView(next)
  }
  /**
   * 마을 금고에 기부한다(플랫폼 vault_donate, world 행동이 아니다). 성공하면 잔액(화면 view.gold·지갑 저장소)을 응답 값으로 바꾸고
   * 지갑(my_wallet)과 금고(캐릭터 포함)를 다시 읽는다. 결과를 모르는 실패(network·bad_response 등)는 돈이 이미 빠졌을 수 있으므로
   * 지갑·금고를 다시 읽어 맞추고 "다시 시도" 대신 잔액을 확인하라고 알린다(다시 누르면 새 기부가 된다).
   * 후원 칭호·꾸미기 문턱은 다음 world 행동에서 서버가 ctx.donated로 본다. 성공했으면 true
   */
  async function donateVault(amount: number): Promise<boolean> {
    if (vaultBusyRef.current) return false
    vaultBusyRef.current = true
    setVaultBusy(true)
    setNotice(null)
    try {
      const r = await donateToVault(amount)
      if (!alive.current) return false
      if (!r.ok) {
        setNotice({ kind: 'error', text: vaultDonateError(r.error) })
        if (vaultDonateUnclear(r.error)) {
          refreshVault(true)
          await refreshWallet()
          const bal = getWallet().balance
          if (alive.current && bal !== null) setViewGold(bal)
        }
        return false
      }
      applyVault(keepAvatars(r.view, vaultRef.current), ++vaultSeq.current)
      setBalance(r.balance)
      setViewGold(r.balance)
      setNotice({ kind: 'info', text: `${amount.toLocaleString('ko-KR')} JWD를 기부했습니다` })
      void refreshWallet()
      refreshVault(true)
      return true
    } finally {
      vaultBusyRef.current = false
      if (alive.current) setVaultBusy(false)
    }
  }
  const sellFarm = (items: Partial<Record<ItemId, number>>, seen: number) =>
    void farmAct<{ pay?: number }>({ type: 'farmSell', items, seen }, (r) => `${(r?.pay ?? seen).toLocaleString('ko-KR')} JWD를 받았습니다`)
  /** 지금 내 하루 충전량(my_wallet daily_charge = 서버 econRate). 모르면 서버 기본값과 같은 econRate(0) */
  const wallet = useSyncExternalStore(subscribeWallet, getWallet, getWallet)
  const farmRate = wallet.dailyCharge > 0 ? wallet.dailyCharge : econRate(0)
  /** 농장 장면은 농장 상태·초가 바뀔 때만 다시 만든다 */
  const farmSceneRef = useRef<{ farm: FarmState; sec: number; scene: FarmScene } | null>(null)
  const farmSceneNow = (farm: FarmState, now: number): FarmScene => {
    const sec = Math.floor(now / 1000)
    const hit = farmSceneRef.current
    if (hit && hit.farm === farm && hit.sec === sec) return hit.scene
    const scene = farmScene(farm, now)
    farmSceneRef.current = { farm, sec, scene }
    return scene
  }

  // ------------------------------------------------------------ 내 섬 B(설계 2026-11-26-my-isle-b §5.5)
  /** 벌목 미니게임(v51): 오늘의 나무 id와 그 나무 날짜의 가지 씨앗. 창이 열려 있는 동안 둔다 */
  const gathering = useRef<GatherPlayback | null>(null)
  const chopStill = useRef(false)
  const [chopAt, setChopAt] = useState<{ id: string; seed: number } | null>(null)
  /** 숲 오늘의 나무 앞에서 행동: 섬이 없으면 안내만, 있으면 미니게임 창 */
  function openChop(id: string) {
    setNotice(null)
    if (!viewRef.current?.isle) {
      flashInfo('내 섬을 고르면 나무를 벨 수 있습니다', TIDE_NOTICE_MS)
      return
    }
    const day = kstDayOf(Date.now() + rt.offset)
    // 자정을 막 넘겨 지도가 어제 나무를 보이면 어제 씨앗(서버도 2분 동안 어제 나무로 받는다)
    const treeDay = treeOfDay(day).id === id ? day : kstDayOf(Date.now() + rt.offset - 86_400_000)
    setChopAt({ id, seed: chopSeed(treeDay) })
    setMenu('chop')
  }
  /** 벌목 기록을 보내고 받은 나무를 돌려준다. 벤 나무는 그루터기가 된 숲 맵으로 바꾼다 */
  async function submitChop(id: string, log: number[]): Promise<ChopResult | null> {
    try {
      const res = await act<{ res: 'wood' } & ChopResult>({ type: 'chop', id, log })
      if (!alive.current) return null
      if (rt.map.id === 'forest' && !rt.trans) {
        const tree = rt.map.nodes.find(n => n.id === id)
        rt.map = forestNow(res.view)
        if (tree && res.result && rt.map.stumps?.some(p => p.tx === tree.tx && p.ty === tree.ty)) {
          gathering.current = { map: rt.map, event: {
            kind: 'wood', tx: tree.tx, ty: tree.ty, nodes: [tree], broken: true, goods: res.result.n > 0 ? ['wood'] : [],
          } }
        }
      }
      return res.result ?? null
    } catch (e) {
      if (!alive.current) return null
      // 이미 벴거나 날이 바뀌었다(다른 창·낡은 화면): 서버 상태를 다시 받아 숲 맵을 맞춘다
      const code = codeOf(e)
      if (code === 'chopped' || code === 'not_today') {
        await reload()
        if (alive.current && rt.map.id === 'forest' && !rt.trans) rt.map = forestNow(viewRef.current)
      }
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(code) })
      return null
    }
  }
  // ------------------------------------------------------------ 폐광(탐험 개편 설계 2026-12-08-mine-explore-design.md §4.1~4.4)
  /** 폐광 층(서버 view의 here)으로 간다: 페이드 뒤 도착 칸(here.up), 실시간 방이 mine-<층>으로 바뀐다 */
  const goFloor = (h: FloorView, note?: string) =>
    startTransition('mine', h.up, { say: note ? `${floorLabel(h.floor)} · ${note}` : floorLabel(h.floor), floor: h.floor })
  /** 지금 서 있는 칸(폐광 요청의 자리 at) */
  const standHere = () => standTile(rt.map, rt.player.pos, dynNow())
  /**
   * 폐광 응답 뒤 화면을 서버의 머무는 층에 맞춘다(폐광 맵에 있고 전환 중이 아닐 때만).
   * 같은 층이면 맵만 바꾼다(페이드 없이, 서 있는 칸은 그대로 걷는다). 층 번호가 다르거나 같은 번호라도 다른 층이면
   * (다른 창·기기가 새로 들어갔다: 층 모양·도착 칸이 다르거나 서 있는 칸이 바닥이 아니다) 그 층 도착 칸으로 페이드,
   * 층이 없으면(다른 창이 나갔다) 입구로
   */
  const syncMine = (v: View) => {
    if (rt.map.id !== 'mine' || rt.trans || !v.mine) return
    const h = v.mine.here
    if (!h) {
      startTransition('cave', MINE_DOOR_FRONT)
      return
    }
    const next = mapFor('mine', null, h)
    const me = standHere()
    const cur = rt.map
    const moved = h.floor !== rt.floor || !next || next.rows.length !== cur.rows.length || next.rows[0]?.length !== cur.rows[0]?.length
      || h.up.tx !== cur.fixtures[0]?.front.tx || h.up.ty !== cur.fixtures[0]?.front.ty || next.rows[me.ty]?.[me.tx] !== '_'
    if (moved) goFloor(h)
    else rt.map = next
  }
  /**
   * 폐광 요청 거절 알림(bad_spot은 폐광 문구). 줄은 버린다. 층이 없으면(다른 창이 나갔다) 입구로 돌아가고,
   * 없는 물체·맞지 않는 자리(bad_rock·bad_spot: 낡은 화면)면 서버 상태를 다시 받아 맞춘다
   */
  const mineError = (code: string) => {
    rt.mineQ = null
    setNotice({ kind: 'error', text: code === 'bad_spot' ? MINE_BAD_SPOT : fishingMessage(code) })
    if (code === 'no_floor' && rt.map.id === 'mine' && !rt.trans) startTransition('cave', MINE_DOOR_FRONT)
    // 없는 물체·맞지 않는 자리: 화면 층이 낡았을 수 있으니 서버 상태를 한 번 다시 받아 맞춘다(다른 층이면 그 층으로)
    if (code === 'bad_rock' || code === 'bad_spot') {
      void reload().then(() => {
        const v = viewRef.current
        if (alive.current && v) syncMine(v)
      })
    }
  }
  /** 폐광 요청 하나를 보낸다(한 번에 하나). 끝나면 줄에 남은 입력을 지금 자리에서 다시 구해 보낸다 */
  async function mineRequest(run: () => Promise<void>) {
    rt.minePending = true
    try {
      await run()
    } catch (e) {
      if (alive.current) mineError(codeOf(e))
    } finally {
      rt.minePending = false
      if (alive.current) drainMine()
    }
  }
  function drainMine() {
    const q = rt.mineQ
    rt.mineQ = null
    if (!q || rt.busy || rt.map.id !== 'mine' || rt.trans || menuRef.current || rt.phase !== 'idle') return
    if (q === 'bomb') placeBomb()
    else {
      const at = hereAt(opened, dynNow())
      if (at?.kind !== 'node') return
      faceAction()
      if (rt.swingAt === null && swings(rt.tool)) rt.swingAt = performance.now()
      hitRock(at.id)
    }
  }
  /** 폐광 입력(곡괭이질·폭탄): 요청 중이면 줄에 하나만(새것으로 바꾼다), 다른 요청 중이면 버린다 */
  function mineInput(kind: 'hit' | 'bomb') {
    if (rt.minePending) {
      rt.mineQ = kind
      return
    }
    if (rt.busy) return
    if (kind === 'bomb') placeBomb()
    else {
      const at = hereAt(opened, dynNow())
      if (at?.kind === 'node') hitRock(at.id)
    }
  }
  /** 내려가기를 지금부터 MINE_DOWN_GUARD_MS 동안 막는다(rt.mineDownAfter) */
  const holdMineDown = () => { rt.mineDownAfter = performance.now() + MINE_DOWN_GUARD_MS }
  /** 곡괭이질 { tx, ty, at }: 깨졌으면 나온 것·출구 알림 */
  function hitRock(id: string) {
    const [tx, ty] = id.split(',').map(Number)
    const before = rt.map
    const node = before.nodes.find(n => n.id === id)
    const contact = (rt.swingAt ?? performance.now()) + IMPACT_MS
    const floor = rt.floor
    const at = standHere()
    setNotice(null)
    holdMineDown()
    void mineRequest(async () => {
      const res = await act<HitResult>({ type: 'mineHit', tx, ty, at })
      // 기다리는 동안 다른 곳으로 갔으면 맵·알림을 건드리지 않는다
      if (!alive.current || rt.map.id !== 'mine' || rt.floor !== floor || rt.trans) return
      syncMine(res.view)
      const r = res.result
      if (node && r && !rt.trans) gathering.current = { map: rt.map, before, event: hitCue(node, r), start: Math.max(performance.now(), contact) }
      if (!r?.broke) return
      if (r.exit) holdMineDown()
      const note = [hitResultNote(r), r.exit ? exitNote(r.exit, floor) : null].filter(Boolean).join(' · ')
      if (note) flashInfo(note, TIDE_NOTICE_MS)
    })
  }
  /** 폭탄 놓는 칸: 앞 칸이 빈 바닥이면 앞 칸, 아니면 발밑 */
  function bombTarget(): { tx: number; ty: number } {
    const me = standHere()
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[rt.player.facing]
    const f = { tx: me.tx + dx, ty: me.ty + dy }
    return rt.map.rows[f.ty]?.[f.tx] === '_' ? f : me
  }
  /** 폭탄(키 B·터치 폭탄 버튼): 폐광 안 대기 중에만. 없거나 오늘 다 썼으면 보내지 않고 알린다 */
  function bombKey() {
    if (rt.map.id !== 'mine' || rt.phase !== 'idle' || rt.trans || rt.drill || menuRef.current) return
    const m = viewRef.current?.mine
    if (!m) return
    if (bombBlocked(m)) return
    if (rt.bomb) {
      // 연출 중에 또 누르면 줄에 넣는다(연출이 끝나야 다음 폭탄)
      if (rt.minePending) rt.mineQ = 'bomb'
      return
    }
    mineInput('bomb')
  }
  /** 폭탄이 없거나 오늘 다 썼으면 알리고 true(요청은 보내지 않는다) */
  function bombBlocked(m: NonNullable<View['mine']>): boolean {
    if (m.bombs > 0 && m.bombsLeftToday > 0) return false
    setNotice({ kind: 'error', text: fishingMessage(m.bombs <= 0 ? 'no_bombs' : 'bombs_daily') })
    return true
  }
  /** 폭탄을 놓고 곧바로 mineBomb을 보낸다. 2초 연출과 응답이 둘 다 끝나면 맵을 바꾸고 알림 */
  function placeBomb() {
    const m = viewRef.current?.mine
    // 줄에 있던 폭탄도 그새 다 썼으면 알린다
    if (!m || bombBlocked(m)) return
    const t = bombTarget()
    const at = standHere()
    const floor = rt.floor
    const placed = { ...t, at: performance.now() }
    rt.bomb = placed
    setNotice(null)
    // 연출 시간은 화면 타이머(later)와 따로 잰다: recover가 타이머를 지워도 줄이 멈추지 않게
    const show = new Promise<void>((r) => window.setTimeout(r, BOMB_SHOW_MS))
    void mineRequest(async () => {
      try {
        const res = await act<BombResult>({ type: 'mineBomb', tx: t.tx, ty: t.ty, at })
        await show
        // 연출 중에 층을 떠났으면(전환이 rt.bomb을 지운다) 늦은 결과로 새 층을 덮거나 알리지 않는다
        if (!alive.current || rt.bomb !== placed) return
        const old = rt.map
        syncMine(res.view)
        const r = res.result
        if (r && !rt.trans) gathering.current = { map: rt.map, event: blastCue(old, rt.map, t.tx, t.ty, r), start: performance.now() }
        if (r?.exit) holdMineDown()
        if (r) flashInfo([bombNote(r), r.exit ? exitNote(r.exit, floor) : null].filter(Boolean).join(' · '), TIDE_NOTICE_MS)
      } finally {
        if (rt.bomb === placed) rt.bomb = null
      }
    })
  }
  /** 나온 사다리·구멍으로 내려가기 { at }: 응답 뒤 새 층 도착 칸으로 페이드(구멍은 떨어진 층 수 알림) */
  async function mineDown() {
    if (rt.busy || rt.minePending) return
    const from = rt.floor
    const at = standHere()
    setNotice(null)
    await mineRequest(async () => {
      const res = await act<{ floor: number }>({ type: 'mineDown', at })
      const h = res.view.mine?.here
      // 기다리는 동안 다른 곳으로 갔으면 옮기지 않는다
      if (!alive.current || !h || rt.map.id !== 'mine' || rt.floor !== from || rt.trans) return
      goFloor(h, h.floor - from > 1 ? `${h.floor - from}층 아래로 떨어졌습니다` : undefined)
    })
  }
  /** 폐광 입구로 나가기(올라가는 사다리·창의 "폐광 입구로"): mineLeave를 보내고 응답을 기다리지 않고 동굴 입구 앞으로 */
  function leaveMine() {
    if (rt.trans || rt.busy) return
    rt.mineQ = null
    act({ type: 'mineLeave' }).catch(() => {
      // 실패해도 다음 mineEnter가 머물던 층을 버린다
    })
    startTransition('cave', MINE_DOOR_FRONT)
  }
  async function repairMine() {
    setNotice(null)
    try {
      const res = await act({ type: 'mineRepair' })
      if (!alive.current || !res.view.mine) return
      // 보수한 뒤 같은 창 자리에서 층 고르기로 바로 이어 간다
      if (menuRef.current === 'mineRepair') setMenu('mineFloor')
      flashInfo('갱도를 보수했습니다', TIDE_NOTICE_MS)
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }
  /**
   * 갱도 입구·엘리베이터 창: 층을 고르면 mineEnter(언제나 새 층) → 응답 뒤 그 층으로. "이어 하기"는 요청 없이 머무는 층으로,
   * "폐광 입구로"는 나가기
   */
  async function liftTo(to: number | 'door' | 'resume') {
    if (rt.trans || rt.busy) return
    if (to === 'door') {
      closeMenu()
      leaveMine()
      return
    }
    if (to === 'resume') {
      const h = viewRef.current?.mine?.here
      closeMenu()
      if (h) goFloor(h)
      return
    }
    setNotice(null)
    try {
      const res = await act<{ floor: number }>({ type: 'mineEnter', floor: to })
      const h = res.view.mine?.here
      if (!alive.current || !h || rt.trans) return
      // 창을 닫았으면 옮기지 않는다(그사이 걸어 나갔을 수 있다). 입구 밖에서는 새 층이 "이어 하기"로 남는다.
      // 폐광 안(엘리베이터)에서는 머물던 층이 서버에서 사라졌으니 syncMine이 새 층으로 맞춘다
      if (menuRef.current !== 'mineFloor') {
        syncMine(res.view)
        return
      }
      closeMenu()
      goFloor(h)
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }
  async function craftBombs(n: number) {
    setNotice(null)
    try {
      await act({ type: 'mineCraftBomb', n })
      if (alive.current) flashInfo(`폭탄 ${n}개를 만들었습니다`, TIDE_NOTICE_MS)
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }
  async function sellGems(items: Partial<Record<GemId, number>>, seen: number) {
    setNotice(null)
    try {
      const res = await act<{ pay: number }>({ type: 'mineSellGems', items, seen })
      if (alive.current && res.result) flashInfo(`보석을 팔았습니다 (+${gold(res.result.pay)})`, TIDE_NOTICE_MS)
    } catch (e) {
      if (!alive.current) return
      const code = codeOf(e)
      // 화면의 보석 개수가 낡았다(다른 창에서 팔았거나 캤다): 서버 상태를 다시 받아 창이 새 개수로 그리게 한다
      if (code === 'price_mismatch' || code === 'not_enough_gems') await reload()
      if (alive.current) setNotice({ kind: 'error', text: code === 'price_mismatch' ? GEMS_CHANGED : fishingMessage(code) })
    }
  }
  async function craftTool(tool: ToolId, tier: number, price: number) {
    setNotice(null)
    try {
      await act({ type: 'craft', tool, tier, price })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }
  /** 다음 구역 개간: 창을 닫고 같은 자리에서 페이드로 넓어진 섬을 그린다 */
  const clearance = useRef<Clearance | null>(null)
  async function clearIsle(zone: number, price: number) {
    setNotice(null)
    try {
      const res = await act({ type: 'clear', zone, price })
      if (!alive.current) return
      const isle = res.view.isle
      if (!isle) return
      if (menuRef.current === 'workbench') closeMenu()
      if (rt.map.id !== 'isle' || rt.owner !== null || rt.trans) return
      const { tx, ty } = standTile(rt.map, rt.player.pos)
      const expanded = mapFor('isle', ownShapeOf(isle))
      if (expanded) clearance.current = { map: expanded, cells: newlyCleared(rt.map, expanded) }
      startTransition('isle', { tx, ty, facing: rt.player.facing }, { say: `개간했습니다 (${isle.cleared}/${ISLE_ZONES})`, isle: { ...ownShapeOf(isle)!, owner: null } })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  // ------------------------------------------------------------ 내 섬 C: 집(설계 2026-11-26-my-isle-c §4.5)
  /** 서버 상태를 바꾸는 집 행동: 성공하면 내 섬·집 맵을 새 상태로 */
  async function ownAct(payload: Action, after?: () => void) {
    setNotice(null)
    try {
      await act(payload)
      if (!alive.current) return
      refreshOwnPlace()
      after?.()
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  // ------------------------------------------------------------ 꾸미기 도면 편집(2026-12-13)
  // 「꾸미기」를 누르면 캐릭터는 멈추고 칸 격자가 깔린다. 칸을 눌러 만들기(보관함 물건 놓기)·편집(놓인 것·집·작업대 옮기기, 돌리기)·
  // 삭제(보관함으로)를 한다. 끌면 화면이 움직이고(「연속」을 켜면 끌어서 연달아 놓기·지우기), 방향키도 화면을 민다.
  /** 내 섬이나 내 집 안에 있는가(「꾸미기」 단추가 보인다) */
  const [onOwnIsle, setOnOwnIsle] = useState(false)
  type EditDrag = { x: number; y: number; cam: { x: number; y: number }; moved: boolean }
  const editRef = useRef<{ map: string; cam: { x: number; y: number }; cursor: TilePos | null; ui: EditUi; drag: EditDrag | null; painted: string | null } | null>(null)
  const [editUi, setEditUi] = useState<EditUi | null>(null)
  /** 마지막으로 그린 카메라(화면 왼쪽 위의 월드 좌표). 누른 자리를 칸으로 바꿀 때 쓴다 */
  const camRef = useRef({ x: 0, y: 0 })
  /** 돌리기 단추를 보이는가(섬·농장, 도면 편집이 아닐 때). 프레임이 바뀔 때만 맞춘다 */
  const sea = use3D && !editUi
  // Keep the camera buttons (plus decorating on a home island) outside
  // the centred tools. Touch also needs the right edge for the action button.
  const stageWidth = fit.w * fit.scale
  const stageHeight = fit.h * fit.scale
  const compact = sea && (stageWidth < (onOwnIsle ? 1140 : 1000) || stageHeight < (touch ? 850 : 560))
  const skyRef = useRef<SkyDisplay>(null)
  const meterRef = useRef<FishingDisplay>(null)
  const [tray, setTray] = useState<'main' | 'sub' | null>(null)
  const trayTrigger = useRef<HTMLButtonElement | null>(null)
  const [rotShown, setRotShown] = useState(false)
  const rotShownRef = useRef(false)
  const look = useGameLook({
    canvas: canvasRef, enabled: sea && !!view, blocked: !!(menu || tray || chatOpen || emoteOpen),
    state: rt, initialView: loadRotView, saveView: saveRotView,
    trigger: down => down ? press('action', 'fps') : release('fps'),
    tap: key => { press('canvas', key); release(key) },
    cancel: () => { if (rt.held.has('fps')) dropInput() },
  })
  /** 시점을 45° 돌린다. 1인칭에서는 눈이, 3인칭에서는 지형이 돈다. */
  const turnView = (d: -1 | 1) => {
    if (!ROT_MAPS.has(rt.map.id) || editRef.current) return
    look.turn(d)
  }
  /** 편집 요청은 차례로 보낸다(연달아 놓을 때 앞 요청의 결과를 보고 다음을 판단한다) */
  const editQ = useRef<Promise<void>>(Promise.resolve())
  const syncOwnIsle = () => {
    const own = (rt.map.id === 'isle' || rt.map.id === 'home') && rt.owner === null
    setOnOwnIsle(own)
    if (editRef.current && (!own || editRef.current.map !== rt.map.id)) endEdit()
  }
  function setUi(patch: Partial<EditUi>) {
    const e = editRef.current
    if (!e) return
    e.ui = { ...e.ui, ...patch }
    setEditUi(e.ui)
  }
  function editPlace(): EditPlace | null {
    const sh = ownShapeOf(viewRef.current?.isle)
    if (!sh || rt.owner !== null) return null
    if (rt.map.id === 'isle') return { where: 'isle', shape: sh }
    if (rt.map.id === 'home') return { where: 'home', level: sh.house ?? 0, placed: sh.placed ?? [] }
    return null
  }
  const meTile = () => standTile(rt.map, rt.player.pos)
  function startEdit() {
    if (!editPlace() || rt.phase !== 'idle' || rt.trans || rt.drill) return
    dropInput()
    rt.player = { ...rt.player, moving: false, walkMs: 0 }
    const ui: EditUi = { tab: 'build', brush: null, sel: null, swipe: false }
    editRef.current = { map: rt.map.id, cam: { x: rt.player.pos.x, y: rt.player.pos.y }, cursor: null, ui, drag: null, painted: null }
    setEditUi(ui)
    setNotice(null)
    closeMenu()
  }
  function endEdit() {
    editRef.current = null
    setEditUi(null)
    clearMove()
  }
  function editAct(make: () => Action | null) {
    editQ.current = editQ.current.then(async () => {
      if (!alive.current || !editRef.current) return
      const payload = make()
      if (!payload) return
      try {
        await act(payload)
        if (alive.current) refreshOwnPlace()
      } catch (e) {
        if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
      }
    })
  }
  /** 만들기: 붓을 칸 t(왼쪽 위)에 놓는다. 끌어서 놓는 중(swiping)에는 못 놓는 칸을 조용히 건너뛴다 */
  function editPlaceAt(t: TilePos, swiping: boolean) {
    const b = editRef.current?.ui.brush
    if (!b) {
      if (!swiping) flashInfo('아래 줄에서 놓을 물건을 고르세요', TIDE_NOTICE_MS)
      return
    }
    editAct(() => {
      const p = editPlace()
      const isle = viewRef.current?.isle
      if (!p || !isle) return null
      const left = b.kind === 'deco' ? isle.decoBox?.[b.id] ?? 0 : isle.furniture?.[b.id] ?? 0
      if (left < 1) {
        if (editRef.current?.ui.brush?.id === b.id) setUi({ brush: null })
        return null
      }
      if (!buildGhost(p, b, t, meTile()).ok) {
        if (!swiping) setNotice({ kind: 'error', text: fishingMessage('bad_spot') })
        return null
      }
      const rot = b.rot === 1 ? { rot: 1 as const } : {}
      return b.kind === 'deco' ? { type: 'decorate', id: b.id, tx: t.tx, ty: t.ty, ...rot } : { type: 'place', id: b.id, tx: t.tx, ty: t.ty, ...rot }
    })
  }
  /** 삭제: 칸 t의 꾸미기·가구를 보관함으로(집·작업대는 치우지 않는다) */
  function editDeleteAt(t: TilePos, swiping: boolean) {
    const p = editPlace()
    const hit = p && targetAt(p, t.tx, t.ty)
    if (!hit) return
    if (hit.kind === 'house' || hit.kind === 'bench') {
      if (!swiping) flashInfo('집·작업대는 치울 수 없습니다. 편집에서 옮겨 주세요', TIDE_NOTICE_MS)
      return
    }
    editAct(() => {
      const q = editPlace()
      const now = q && targetAt(q, t.tx, t.ty)
      if (!now || now.kind !== hit.kind) return null
      return now.kind === 'deco' ? { type: 'undecorate', tx: t.tx, ty: t.ty } : { type: 'pickUp', tx: t.tx, ty: t.ty }
    })
  }
  /** 칸을 눌렀다(끌지 않고 뗐다) */
  function editTap(t: TilePos) {
    const e = editRef.current
    if (!e) return
    e.cursor = t
    if (e.ui.tab === 'build') return editPlaceAt(t, false)
    if (e.ui.tab === 'delete') return editDeleteAt(t, false)
    const p = editPlace()
    if (!p) return
    const hit = targetAt(p, t.tx, t.ty)
    const sel = e.ui.sel
    if (!sel) {
      if (hit) setUi({ sel: select(hit) })
      return
    }
    const same = hit && hit.kind === sel.target.kind && hit.tx === sel.target.tx && hit.ty === sel.target.ty
    // 다른 물건을 누르면 그것을 고르고, 빈 칸(또는 고른 물건 자리)을 누르면 미리보기가 그 칸으로 간다
    if (hit && !same) setUi({ sel: select(hit) })
    else if (!same) setUi({ sel: moveTo(sel, t.tx, t.ty) })
  }
  function editRotate() {
    const e = editRef.current
    if (!e) return
    if (e.ui.tab === 'edit' && e.ui.sel) setUi({ sel: turn(e.ui.sel) })
    else if (e.ui.tab === 'build' && e.ui.brush) {
      const b = e.ui.brush
      const next = turn({ target: { ...b, tx: 0, ty: 0 }, at: { tx: 0, ty: 0 }, rot: b.rot })
      setUi({ brush: { ...b, rot: next.rot } })
    }
  }
  function editConfirm() {
    const sel = editRef.current?.ui.sel
    const p = editPlace()
    if (!sel || !p) return
    if (!moveGhost(p, sel, meTile()).ok) {
      setNotice({ kind: 'error', text: fishingMessage('bad_spot') })
      return
    }
    const t = sel.target
    const { tx, ty } = sel.at
    const rot = sel.rot === 1 ? { rot: 1 as const } : {}
    const payload: Action = t.kind === 'deco' ? { type: 'moveDeco', fx: t.tx, fy: t.ty, tx, ty, ...rot }
      : t.kind === 'furn' ? { type: 'moveFurn', fx: t.tx, fy: t.ty, tx, ty, ...rot }
        : t.kind === 'house' ? { type: 'moveHouse', tx, ty, price: HOUSE_MOVE_COST } : { type: 'moveBench', tx, ty }
    setUi({ sel: null })
    editAct(() => payload)
  }
  /** Esc: 고른 것이 있으면 내려놓고, 없으면 편집을 끝낸다 */
  function editEsc() {
    const e = editRef.current
    if (!e) return
    if (e.ui.sel) setUi({ sel: null })
    else endEdit()
  }
  /** 누른 자리가 HUD 시계인가(논리 px). 시계를 누르면 일기예보 창 */
  function clockHit(el: HTMLCanvasElement, clientX: number, clientY: number): boolean {
    const box = lastClockBox()
    if (!box) return false
    const r = el.getBoundingClientRect()
    const x = (clientX - r.left) * (fit.w / Math.max(1, r.width))
    const y = (clientY - r.top) * (fit.h / Math.max(1, r.height))
    return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h
  }
  /** 화면 위 자리 → 칸 */
  function tileOfPointer(el: HTMLCanvasElement, clientX: number, clientY: number): TilePos {
    const r = el.getBoundingClientRect()
    const x = (clientX - r.left) * (fit.w / Math.max(1, r.width))
    const y = (clientY - r.top) * (fit.h / Math.max(1, r.height))
    return projectionRef.current?.editAt?.(x, y) ?? {
      tx: Math.floor((x + camRef.current.x) / TILE), ty: Math.floor((y + camRef.current.y) / TILE),
    }
  }
  const swipeOn = (e: { ui: EditUi }) => e.ui.swipe && e.ui.tab !== 'edit'
  function editSwipeAt(t: TilePos) {
    const e = editRef.current
    if (!e) return
    const k = `${t.tx},${t.ty}`
    if (e.painted === k) return
    e.painted = k
    e.cursor = t
    if (e.ui.tab === 'build') editPlaceAt(t, true)
    else editDeleteAt(t, true)
  }
  function editPointerDown(el: HTMLCanvasElement, clientX: number, clientY: number) {
    const e = editRef.current
    if (!e) return
    const t = tileOfPointer(el, clientX, clientY)
    e.cursor = t
    e.drag = { x: clientX, y: clientY, cam: { ...e.cam }, moved: false }
    e.painted = null
    if (swipeOn(e)) editSwipeAt(t)
  }
  function editPointerMove(el: HTMLCanvasElement, clientX: number, clientY: number) {
    const e = editRef.current
    if (!e) return
    const t = tileOfPointer(el, clientX, clientY)
    const d = e.drag
    if (!d) {
      e.cursor = t
      return
    }
    if (swipeOn(e)) return editSwipeAt(t)
    const dx = clientX - d.x
    const dy = clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < EDIT_DRAG_PX) return
    d.moved = true
    const k = fit.w / Math.max(1, el.getBoundingClientRect().width)
    e.cam = clampEditCam(d.cam.x - dx * k, d.cam.y - dy * k)
  }
  function editPointerUp(el: HTMLCanvasElement, clientX: number, clientY: number) {
    const e = editRef.current
    if (!e) return
    const d = e.drag
    e.drag = null
    e.painted = null
    if (d && !d.moved && !swipeOn(e)) editTap(tileOfPointer(el, clientX, clientY))
  }
  const clampEditCam = (x: number, y: number) => ({
    x: Math.max(0, Math.min(rt.map.w * TILE, x)),
    y: Math.max(0, Math.min(rt.map.h * TILE, y)),
  })
  /** 장면에 그릴 편집 미리보기 */
  function editGhosts(): SceneGhost[] {
    const e = editRef.current
    const p = editPlace()
    if (!e || !p) return []
    const me = meTile()
    const toned = (g: Ghost, model: string): SceneGhost => ({
      at: g.at, span: g.span, tone: g.ok ? 'ok' : 'bad', sprite: g.sprite, model: g.sprite ?? model,
    })
    const sel = e.ui.tab === 'edit' ? e.ui.sel : null
    if (sel) {
      const t = sel.target
      const out: SceneGhost[] = [{ at: { tx: t.tx, ty: t.ty }, span: targetSpan(t), tone: 'sel', sprite: null }]
      const moved = sel.at.tx !== t.tx || sel.at.ty !== t.ty || sel.rot !== ((t.kind === 'deco' || t.kind === 'furn') ? t.rot : 0)
      if (moved) out.push(toned(moveGhost(p, sel, me), t.kind === 'deco' ? 'deco-' + t.id : t.kind))
      return out
    }
    const c = e.cursor
    if (!c) return []
    if (e.ui.tab === 'build' && e.ui.brush) return [toned(buildGhost(p, e.ui.brush, c, me), 'deco-' + e.ui.brush.id)]
    const hit = targetAt(p, c.tx, c.ty)
    if (hit) return [{ at: { tx: hit.tx, ty: hit.ty }, span: targetSpan(hit), tone: e.ui.tab === 'delete' ? 'bad' : 'aim', sprite: null }]
    return [{ at: c, span: [1, 1], tone: 'aim', sprite: null }]
  }
  /** 편집 중 방향키로 화면을 민다 */
  // 3D 렌더러가 이 맵을 그리는 휨(`valley-blockout/region-shape.mjs`, 맵 id는 `live-world.mjs` liveId와 같다)
  const bendCache = useRef<{ id: string; fn: ReturnType<typeof groundTurn> } | null>(null)
  function groundBend() {
    const m = rt.map.id
    const id = m === 'isle' ? shapeNow()?.layout : m === 'mine' ? (rt.floor ? `mine${rt.floor}` : null) : m
    if (!id) return null
    if (bendCache.current?.id !== id) bendCache.current = { id, fn: groundTurn(id) }
    return bendCache.current.fn
  }

  function stepEditCam(dt: number) {
    const e = editRef.current
    if (!e || menuRef.current) return
    const v = keysVector(rt.keys)
    if (v.x === 0 && v.y === 0) return
    e.cam = clampEditCam(e.cam.x + v.x * EDIT_PAN_PX_PER_MS * dt, e.cam.y + v.y * EDIT_PAN_PX_PER_MS * dt)
  }

  async function chooseIsle(layout: IsleLayoutId) {
    setNotice(null)
    try {
      const res = await act({ type: 'isleChoose', layout })
      if (!alive.current) return
      const got = res.view.isle
      // 고른 섬은 저장됐다. 기다리는 동안 창을 닫았거나 다른 곳으로 가는 중이면 출발만 하지 않는다(다음 "내 섬"에서 출발)
      if (got && menuRef.current === 'isle' && !rt.trans) goIsle(ownShapeOf(got)!, null)
    } catch (e) {
      if (!alive.current) return
      const code = codeOf(e)
      if (code === 'already_chosen') await reload()
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(code) })
    }
  }

  /** 맵·위치·방향을 바꾸고 저장한다(페이드 가운데, 또는 이어진 변을 넘을 때 바로). at이 있으면 그 자리로, 걷던 상태 그대로 */
  function swapMap(tr: NonNullable<Runtime['trans']>, at?: Vec): boolean {
    // 같은 맵 안에서 옮기기(밀물)는 맵을 그대로 두고 얼음 구멍도 남긴다
    // 섬·집으로 가는 출구(섬 ↔ 집 안)는 지금 장소의 주인·상태를 그대로 쓴다
    const ownPlace = tr.target === 'isle' || tr.target === 'home'
    const go: IsleGo | null = tr.isle ?? (ownPlace ? (() => { const sh = shapeNow(); return sh && { ...sh, owner: rt.owner } })() : null)
    // 폐광은 서버 view의 머무는 층(here)으로 층 맵을 만든다(가려는 층과 다르면 접는다)
    // 숲은 오늘 벤 나무가 빠진 맵(벌목 나무 nodes)
    const mineHere = viewRef.current?.mine?.here
    const next = tr.target === 'mine' ? (mineHere && mineHere.floor === tr.floor ? mapFor('mine', null, mineHere) : null)
      : tr.target === rt.map.id && tr.say && !tr.isle ? rt.map : tr.target === 'forest' ? forestNow(viewRef.current) : mapFor(tr.target, go)
    // 맵이 없는 지역으로 가는 출구는 만들지 않지만, 있다면 전환을 접는다
    if (!next) return false
    tr.swapped = true
    const { tx, ty, facing } = tr.entry
    const owner = go?.owner ?? null
    const visit = tr.galleryVisit ?? null
    const changed = next !== rt.map || owner !== rt.owner || visit !== rt.galleryVisit
    rt.galleryVisit = visit
    rt.owner = owner
    if (owner === null) rt.isleView = null
    if (changed) {
      setHoles([])
      rt.drill = null
    }
    rt.bomb = null
    rt.mineQ = null
    rt.map = next
    if (next.id === 'mine') rt.floor = tr.floor ?? 1
    setFloorTitle(floorHeader(next.id, rt.floor))
    syncOwnIsle()
    if (changed) enteredMap(next)
    rt.player = at ? { ...rt.player, pos: at } : { pos: { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 }, facing, moving: false, walkMs: 0 }
    if (!at) look.arrive(rt.player)
    savePlayer()
    // 섬·집 안 이름은 주인으로(내 섬·내 집·{아이디}의 집)
    const placeLabel = (next.id === 'isle' || next.id === 'home') && go
      ? go.owner === null ? (next.id === 'isle' ? '내 섬' : '내 집') : placeName(placeKey(next.id, go.owner), { selfId: userIdRef.current, players: islePlayers })
      : null
    // 내 농장: 이름 뒤에 들어올 때 알림 한 줄(다 자란 작물 등)
    const farmNote = next.id === 'farm' && viewRef.current?.farm ? farmArrivalNote(viewRef.current.farm, Date.now() + rt.offset) : null
    const base = tr.say ?? placeLabel ?? (next.id === 'farm' ? '내 농장' : AREAS.find((a) => a.id === next.id)?.name)
    const name = base && farmNote ? `${base} · ${farmNote}` : base
    if (name) {
      // 오류 알림이 떠 있으면 덮지 않는다
      setNotice((n) => (n && n.kind !== 'info' ? n : { kind: 'info', text: name }))
      later(() => setNotice((n) => (n?.kind === 'info' && n.text === name ? null : n)), farmNote ? TIDE_NOTICE_MS : AREA_NOTICE_MS)
    }
    return true
  }

  /** 페이드 아웃 → 맵·위치·방향 교체와 저장 → 페이드 인. 끝나는 프레임에는 출구를 다시 보지 않는다. */
  function stepTransition(dt: number) {
    const tr = rt.trans
    if (!tr) return
    // 맵을 바꾸는 프레임의 멈칫이 다음 dt에 실려 와도 페이드 인이 통째로 건너뛰어지지 않게 한 걸음을 줄인다
    tr.ms += Math.min(dt, TRANSITION_STEP_MAX_MS)
    if (!tr.swapped && tr.ms >= FADE_MS && !swapMap(tr)) {
      rt.trans = null
      rt.fade = 0
      return
    }
    if (tr.ms >= FADE_MS * 2) {
      rt.trans = null
      rt.fade = 0
      return
    }
    rt.fade = tr.ms < FADE_MS ? tr.ms / FADE_MS : 1 - (tr.ms - FADE_MS) / FADE_MS
  }

  /** 서 있는 자리의 상호작용이 바뀌었을 때만 화면 상태를 고친다. */
  function syncHere(dyn: MapDynamic) {
    const at = hereAt(opened, dyn)
    const k = interactionKey(at)
    if (k === rt.hereKey) return
    rt.hereKey = k
    setHere(at)
  }

  function frame(ctx: CanvasRenderingContext2D, now: number) {
    const dt = now - rt.lastFrame
    rt.lastFrame = now
    // 걷기는 대기 중이고 메뉴가 닫혀 있을 때만. 충전부터 결과 표시까지는 자리·방향이 고정된다.
    const wasMoving = rt.player.moving
    let started = false
    const serverNow = Date.now() + rt.offset
    const cond = conditionsAt(serverNow)
    if (rt.map.id === 'forest' && !rt.trans && forestDay.current !== Math.floor((serverNow + KST_OFFSET_MS) / 86_400_000)) {
      rt.map = forestNow(viewRef.current, serverNow)
    }
    const dyn = dynAt(cond)
    stepDrill(dt)
    // 이동과 렌더링은 같은 프레임의 카메라 방향을 사용한다.
    const rotOn = ROT_MAPS.has(rt.map.id) && !editRef.current
    if (rotOn !== rotShownRef.current) {
      rotShownRef.current = rotOn
      setRotShown(rotOn)
    }
    const yaw = look.yaw()
    if (rt.trans) {
      stepTransition(dt)
    } else if (editRef.current) {
      stepEditCam(dt)
    } else if (rt.phase === 'idle' && !menuRef.current && !rt.drill) {
      const raw = rt.stick.x !== 0 || rt.stick.y !== 0 ? rt.stick : keysVector(rt.keys)
      // 돌려 보는 시점에서는 화면 기준 방향(위 = 화면 위)을 땅 방향으로 바꾼다
      const turned = rotOn ? rotateInput(raw, yaw) : raw
      // 3D는 칸 격자를 휘어 그린다(region-shape). 카메라 기준 방향을 서 있는 자리의 휨을 거꾸로 풀어 격자 방향으로 바꾼다
      const bend = use3D && liveRef.current && rotOn ? groundBend() : null
      const input = bend ? bend(rt.player.pos.x / TILE, rt.player.pos.y / TILE, turned) : turned
      // 걸으면 휘두르기가 끊긴다(자랑 동작과 같다)
      if (input.x !== 0 || input.y !== 0) rt.swingAt = null
      rt.player = stepWalk(rt.map, rt.player, input, dt, opened, dyn, shoeSpeed(viewRef.current?.shoesTier ?? 1))
      if (look.fps && rt.swingAt === null) rt.player = look.face(rt.player)
      // 걷는 중에만 출구를 본다(낚시 단계·메뉴·전환 중에는 보지 않는다). 안 연 지역·맵이 없는 지역으로 가는 출구는 무시한다
      // 이웃 맵과 이어진 변은 페이드 없이 같은 자리로 넘어간다(설 수 없는 자리면 그냥 막힌다)
      const seam = seamAt(rt.map, rt.player.pos, input, opened, dyn)
      const exit = openExitAt(rt.map, rt.player.pos, opened)
      if (seam) {
        swapMap({ target: seam.target, entry: { ...tileOf(seam.pos), facing: rt.player.facing }, ms: 0, swapped: false }, seam.pos)
        started = true
      } else if (exit && !isSeam(rt.map, exit) && mapFor(exit.target, shapeNow())) {
        startTransition(exit.target, exit.entry)
        started = true
      }
    } else if (rt.player.moving) {
      rt.player = { ...rt.player, moving: false, walkMs: 0 }
    }
    // 전환을 시작한 프레임의 출구 칸 위치는 저장하지 않는다(도착 위치만 저장)
    if (wasMoving && !rt.player.moving && !started) savePlayer()
    if (!started) stepTide(cond, dynAt(cond))
    syncHere(dynAt(cond))

    if (rt.phase === 'charging' && !rt.busy) rt.gauge = gaugeAt(now - rt.chargeStart)
    if (rt.phase === 'fighting' && rt.bar && rt.params && !rt.settling) {
      rt.bar = stepBar(rt.bar, rt.held.size > 0, dt, rt.params, Math.random)
      const r = barResult(rt.bar)
      if (r !== 'playing') endFight(r === 'caught', rt.bar.perfect)
    }
    const size = { w: fit.w, h: fit.h }
    const fishing = rt.phase === 'waiting' || rt.phase === 'bite' || rt.phase === 'fighting' || rt.phase === 'lost'
    const { pos } = rt.player
    const ed = editRef.current
    const camera = cameraFor(rt.map, ed ? { x: Math.round(ed.cam.x), y: Math.round(ed.cam.y) } : { x: Math.round(pos.x), y: Math.round(pos.y) }, size)
    camRef.current = camera
    const angle = look.yaw() // 문을 건넌 프레임에는 도착 방향을 쓴다.
    const proj = rotOn ? rotProj(rt.player.pos, angle, size.w, size.h, viewBounds(rt.map)) : null
    const live = use3D ? liveRef.current : null
    const toScreen = (x: number, y: number) => {
      return proj ? project(proj, x, y) : { x: x - Math.round(camera.x), y: y - Math.round(camera.y) }
    }
    // 자랑·이모트 끝내기: 시간이 지나면, 자랑은 걷거나 낚시를 시작하면 바로
    const sh = showRef.current
    const castingNow = rt.phase === 'charging' || rt.phase === 'waiting' || rt.phase === 'bite' || rt.phase === 'fighting'
    if (sh && (Date.now() >= sh.until || (sh.show.kind === 'brag' && (rt.player.moving || castingNow || rt.trans || rt.drill)))) showRef.current = null
    // 휘두르기는 두 박자(SWING_MS)가 지나면 끝난다
    if (rt.swingAt !== null && now - rt.swingAt >= SWING_MS) rt.swingAt = null
    const swingMs = rt.swingAt === null ? null : now - rt.swingAt
    const { others, drawTags } = stepOnline(toScreen, swingMs !== null && swings(rt.tool) ? encodeSwing(rt.tool as 'axe' | 'pick') : null)
    // 캔버스는 화면 해상도(논리 크기 × 배율)라 논리 좌표로 그리도록 배율을 건다(돌린 땅이 화면 픽셀로 보인다)
    ctx.setTransform(fit.scale, 0, 0, fit.scale, 0, 0)
    const pending = gathering.current
    const gather = pending?.map === rt.map && !rt.trans ? gatherFrame(pending, now, !!menuRef.current) : undefined
    if (pending && !gather && (pending.map !== rt.map || rt.trans || pending.start != null)) gathering.current = null
    const island = rt.map.id === 'isle' ? shapeNow() : null
    const opening = clearance.current && !rt.trans ? clearanceFrame(clearance.current, rt.map, now) : undefined
    if (clearance.current && !rt.trans && !opening) clearance.current = null
    const scene: LiveFrame = {
      gathering: gather,
      layout: island?.layout,
      island: island ? { cleared: island.cleared ?? 0, deco: island.deco ?? [], opening } : undefined,
      floor: rt.floor,
      rot: proj ? { deg: angle } : undefined,
      map: rt.map,
      phase: rt.phase,
      tMs: now,
      phaseMs: Math.max(0, now - rt.phaseAt),
      reeling: rt.phase === 'fighting' && rt.held.size > 0,
      landing: rt.phase === 'caught' ? rt.bobber : null,
      gauge: rt.gauge,
      player: rt.player,
      // 캐릭터는 반올림한 자리에 그려지므로 카메라도 반올림한 자리를 따라간다(홀수 폭에서 1px 흔들림 방지)
      camera,
      bobber: fishing ? rt.bobber : null,
      bar: rt.bar,
      barParams: rt.params,
      caughtSpecies: rt.caughtFish?.species ?? null,
      caughtShiny: rt.caughtFish?.shiny,
      cond,
      hudTop: hudTopFor(touch, fit.scale),
      externalHud: !!live && sea,
      fade: rt.fade,
      opened,
      teleporterOn: tpOpen(viewRef.current, rt.map.id),
      outfit: outfitOf(viewRef.current),
      faceCode: viewRef.current?.faceCode,
      held: rt.tool,
      swingMs,
      dyn: dynAt(cond),
      drill: rt.drill,
      mythicFlashMs: rt.mythicAt === null ? null : now - rt.mythicAt,
      others,
      holding: showRef.current?.show.kind === 'brag' ? showRef.current.show.species : null,
      holdingShiny: showRef.current?.show.kind === 'brag' && showRef.current.show.shiny,
      fame: rt.map.id === 'hall' ? fameFramesRef.current : undefined,
      gallery: rt.map.id === 'hall2' && viewRef.current ? galleryScene(rt.galleryVisit?.gallery ?? galleryOf(viewRef.current)) : undefined,
      facilities: rt.map.id === 'isle' ? facilitiesHere() : undefined,
      // 폐광 층 맵의 물체는 모두 캘 수 있다
      // 숲 벌목 나무는 섬을 고른 사람에게만 반짝이(섬이 없으면 벨 수 없다), 벤 나무는 그루터기
      readyNodes: rt.map.id === 'mine' ? rt.map.nodes : rt.map.id === 'forest' && viewRef.current?.isle ? rt.map.nodes : undefined,
      mineOpen: !!viewRef.current?.mine,
      ...bombScene(now),
      vault: rt.map.id === 'village' ? sceneVaultOf(vaultRef.current) : undefined,
      farmAction: playFarmGesture(farmPlayback.current, now, rt.map.id !== 'farm' || !!rt.trans || rt.phase !== 'idle' || rt.player.moving || swingMs != null, !!menuRef.current),
      farm: rt.map.id === 'farm' && viewRef.current?.farm ? farmSceneNow(viewRef.current.farm, Date.now() + rt.offset) : undefined,
      edit: ed ? { ghosts: editGhosts() } : undefined,
    }
    const terrain = terrainRef.current
    // The full-screen timed challenge owns the foreground. Keep the last
    // rendered forest behind the panel while the same game clock advances.
    const still = !!live && !!terrain && menuRef.current === 'chop' && !rt.trans && swingMs === null && terrain.style.visibility === 'visible'
    if (still && chopStill.current) { drawTags(projectionRef.current); return }
    chopStill.current = still
    if (live && terrain) {
      try {
        // A fast reply can precede blade contact. Keep the exact previous
        // mesh, glints and exit for the wind-up, without delaying game state.
        const windup = gather && gather.ms < 0 && swingMs !== null && pending?.before
        const projection = live.render(windup ? { ...scene, map: windup, gathering: undefined } : scene, size, {
          first: look.fps, pitch: look.pitch(),
          // Read only local state for the landscape across a border. Switching
          // rooms, saving, notifications and permissions belong to swapMap.
          region: (id) => {
            const state = viewRef.current
            const teleporterOn = tpOpen(state, id)
            if (id === 'village') return { teleporterOn, vault: sceneVaultOf(vaultRef.current) }
            if (id === 'forest') {
              const map = forestMap(kstDayOf(serverNow), choppedToday(state?.isle, serverNow))
              return { map, teleporterOn, readyNodes: state?.isle ? map.nodes : undefined }
            }
            return { teleporterOn }
          },
        })
        terrain.style.visibility = 'visible'
        projectionRef.current = projection
        if (sea) {
          skyRef.current?.update(cond, !!rt.map.tidal, !!rt.map.snowy)
          meterRef.current?.update(scene.gauge, scene.bar, scene.barParams)
        }
        drawLiveOverlay(ctx, scene, size, projection)
        drawTags(projection)
        return
      } catch (error) {
        console.warn('펨타듀 밸리 3D 화면을 표시할 수 없어 기본 화면으로 전환합니다.', error)
        setUse3D(false)
      }
    }
    if (terrain) terrain.style.visibility = 'hidden'
    projectionRef.current = null
    drawWorld(ctx, scene, size)
    drawTags(null)
  }

  /** 놓은 폭탄의 연출: 심지(bombAt) BOMB_FUSE_MS 뒤 터짐(blast, t 0..1) */
  function bombScene(now: number): { bombAt: { tx: number; ty: number } | null; blast: { tx: number; ty: number; t: number } | null } {
    const b = rt.map.id === 'mine' ? rt.bomb : null
    if (!b) return { bombAt: null, blast: null }
    const el = now - b.at
    if (el < BOMB_FUSE_MS) return { bombAt: { tx: b.tx, ty: b.ty }, blast: null }
    if (el < BOMB_SHOW_MS) return { bombAt: null, blast: { tx: b.tx, ty: b.ty, t: (el - BOMB_FUSE_MS) / (BOMB_SHOW_MS - BOMB_FUSE_MS) } }
    return { bombAt: null, blast: null }
  }

  /**
   * 같은 지역 친구: 지금 지역 방에 있게 맞추고(전환 중·첫 상태 전에는 방 없음), 내 상태를 보내고, 친구 목록과 이름표를 돌려준다.
   * 실시간 값은 그리기에만 쓴다. 시계는 Date.now()(방이 받은 시각과 같은 시계).
   */
  function stepOnline(toScreen: (x: number, y: number) => { x: number; y: number }, swing: string | null) {
    // 섬·전시관은 주인과 그 손님끼리, 광산은 층별로 같은 방을 쓴다.
    const place = currentPlace()
    const want = canOnline && viewRef.current && !rt.trans ? place : null
    const cur = roomRef.current
    if (cur && cur.area !== want) {
      cur.room.leave()
      roomRef.current = null
    }
    if (want && !roomRef.current && profile?.id) roomRef.current = { area: want, room: joinWorldRoom(gameId, want, profile.id) }
    if (canOnline && viewRef.current && !presenceRef.current && profile?.id) {
      const pres = joinWorldPresence(gameId, profile.id, false)
      pres.onChange(() => setOnlinePeers(pres.peers()))
      presenceRef.current = pres
    }
    const room = roomRef.current?.room
    const tags: (Tag & { lift?: number })[] = []
    const out: ScenePeer[] = []
    const mine = showRef.current
    /** 이름표 자리(머리 위, 자랑으로 든 물고기가 있으면 그 위)와 카드·이모트 */
    const tagFor = (id: string, handle: string, x0: number, y0: number, show: Show | null, title?: string): Tag & { lift: number } => {
      const fish = show?.kind === 'brag' ? SPRITES[`fish-${show.species}`] : undefined
      const lift = PEER_H + (fish ? fish.h * 2 + 4 : 0)
      const t: Tag & { lift: number } = { id, handle, x: x0, y: y0, lift, visible: false }
      if (show?.kind === 'brag') t.card = bragCard(show)
      if (show?.kind === 'emote') t.emote = show.char
      if (show?.kind === 'chat') t.say = show.text
      if (title) t.title = title
      return t
    }
    const myTitle = titleText(viewRef.current?.achv?.title ?? null) ?? undefined
    // 내 자랑·이모트는 친구가 없어도 내 화면에 보인다(이름표도 그동안만)
    if (mine && profile?.id && profile.handle && !rt.trans) tags.push(tagFor(profile.id, profile.handle, rt.player.pos.x, rt.player.pos.y, mine.show, myTitle))
    if (room && profile?.id && profile.handle) {
      const t = Date.now()
      const p = rt.player
      const act = rt.phase === 'charging' || rt.phase === 'waiting' || rt.phase === 'bite' || rt.phase === 'fighting' ? 'fish' : 'walk'
      presenceRef.current?.update({ id: profile.id, handle: profile.handle, area: place, act, ...standTile(rt.map, p.pos) }, t)
      room.tick(t, {
        id: profile.id, handle: profile.handle, x: p.pos.x, y: p.pos.y, facing: p.facing, moving: p.moving, act,
        outfit: publicLook(outfitOf(viewRef.current), rt.tool, viewRef.current?.faceCode, p.heading, rt.phase, rt.bobber),
        // 자랑·이모트·말풍선을 보이는 중이면 휘두르기는 싣지 않는다
        ...(mine ? { show: mine.code } : swing ? { show: swing } : {}),
        ...(myTitle ? { tag: myTitle } : {}),
      })
      const memo = peerOutfits.current
      const swingsSeen = peerSwings.current
      const seen = new Set<string>()
      for (const o of room.peers(t)) {
        let appearance = memo.get(o.outfit)
        if (!appearance) {
          appearance = peerAppearance(o.outfit)
          if (memo.size > 64) memo.clear()
          memo.set(o.outfit, appearance)
        }
        const { outfit, held, faceCode } = appearance
        const show = parseShow(o.show)
        const holding = show?.kind === 'brag' ? show.species : null
        // 휘두르기: 받은 시각부터 두 박자를 잰다(show가 남아 있어도 다시 휘두르지 않는다)
        let swingMs: number | null = null
        if (parseSwing(o.show)) {
          seen.add(o.id)
          const at = swingsSeen.get(o.id) ?? t
          swingsSeen.set(o.id, at)
          if (t - at < SWING_MS) swingMs = t - at
        }
        // 폐광 층은 사람마다 모양이 달라 다른 사람과 이름표를 그리지 않는다(접속 방 mine-<층>은 그대로)
        if (rt.map.id === 'mine') continue
        const { heading, cast, bobber } = appearance
        const inRange = bobber && bobber.x >= 0 && bobber.x < rt.map.w * TILE && bobber.y >= 0 && bobber.y < rt.map.h * TILE && Math.hypot(bobber.x - o.x, bobber.y - o.y) <= 7 * TILE
        out.push({ id: o.id, heading, cast: o.act === 'fish' ? cast : undefined, bobber: o.act === 'fish' && inRange ? bobber : undefined,
          pos: { x: o.x, y: o.y }, facing: o.facing, moving: o.moving, walkMs: o.moving ? t : 0, act: o.act, outfit, faceCode, holding, holdingShiny: show?.kind === 'brag' && show.shiny, held, swingMs })
        tags.push(tagFor(o.id, o.handle, o.x, o.y, show, o.tag))
      }
      for (const id of swingsSeen.keys()) if (!seen.has(id)) swingsSeen.delete(id)
    }
    // 2D 명판은 HTML로 그린다. 3D에서는 받침대 자체에 이름이 새겨져 있다.
    const statueTop = rt.map.id === 'village' && !rt.trans ? vaultRef.current?.top ?? null : null
    if (statueTop && statueTop.handle !== '') {
      const at = statuePlateAt()
      tags.push({ id: 'vault-statue', handle: statueTop.handle, x: at.x, y: at.y, visible: false, plate: true })
    }
    // The current orbit, animated hats and raised trophy are known only after render.
    function drawTags(view: SceneProjection | null) {
      if (!tagsRef.current) return
      const placed = (view?.nameAt ? tags.filter(tag => !tag.plate) : tags).map((tag) => {
        const anchor = view?.nameAt?.(tag.id === profile?.id ? null : tag.id)
        if (view?.nameAt && !anchor) return tag
        const point = anchor ?? view?.at(tag.x, tag.y) ?? toScreen(Math.round(tag.x), Math.round(tag.y))
        const x = Math.round(point.x * fit.scale)
        const y = Math.round((point.y - (anchor ? 0 : tag.lift ?? 0)) * fit.scale)
        return { ...tag, x, y, visible: x >= 0 && x <= fit.w * fit.scale && y >= 0 && y <= fit.h * fit.scale }
      })
      syncTags(tagsRef.current, placed, view?.nameAt ? fit.w * fit.scale : undefined)
    }
    return { others: out, drawTags }
  }

  // 이벤트·프레임 콜백이 늘 최신 함수를 부르게 한다
  /** 큰 지도 열고 닫기. 첫 서버 상태 전·지역 전환(페이드) 중에는 열지 않는다(닫기는 늘 된다) */
  const toggleMap = () => {
    if (menuRef.current !== 'map' && (!viewRef.current || rt.trans)) return
    toggleMenu('map')
  }
  // Esc는 화면에 가장 나중에 올린 조작부터 한 번에 하나씩 닫는다.
  const closeSocial = () => {
    setChatOpen(false)
    setEmoteOpen(false)
    focusSurface()
  }
  const closePanel = () => {
    if (sea && tray) {
      setTray(null)
      trayTrigger.current?.focus({ preventScroll: true })
    } else if (sea && (chatOpen || emoteOpen)) closeSocial()
    else if (menuRef.current) closeMenu()
    else return false
    return true
  }
  /** 단축키: 가방·채비·도감·과제는 열고 닫기, 말은 열고 입력칸에 초점, 이모트는 열고 닫기 */
  const hotkey = (k: 'bag' | 'gear' | 'valley' | 'dex' | 'challenges' | 'chat' | 'emote') => {
    if (sea && (k === 'chat' || k === 'emote')) {
      setTray(null)
      if (k === 'chat') setEmoteOpen(false)
      else setChatOpen(false)
    }
    if (k === 'chat') {
      setChatHint(null)
      if (chatOpen) chatInputRef.current?.focus()
      else setChatOpen(true)
    } else if (k === 'emote') {
      if (sea && emoteOpen) closeSocial()
      else setEmoteOpen((o) => !o)
    } else toggleMenu(k)
  }
  const handlers = useRef({ press, release, frame, toggleMap, closePanel, hotkey, pickTool, bombKey, editRotate, editEsc, editConfirm })
  handlers.current = { press, release, frame, toggleMap, closePanel, hotkey, pickTool, bombKey, editRotate, editEsc, editConfirm }

  // ------------------------------------------------------------ 효과
  // 창이 열리거나 다른 창으로 바뀌면 초점을 창으로(키보드·화면 읽기 사용자가 창 안에서 시작한다). 닫으면 closeMenu가 게임으로 돌린다
  useEffect(() => {
    if (menu) panelRef.current?.focus({ preventScroll: true })
  }, [menu])
  useEffect(() => {
    if (!sea) return
    if (emoteOpen) bottomRef.current?.querySelector<HTMLButtonElement>('.fish-emotes button')?.focus({ preventScroll: true })
    else if (tray) bottomRef.current?.querySelector<HTMLButtonElement>(`.fish-menu-${tray} button`)?.focus({ preventScroll: true })
  }, [sea, tray, emoteOpen])
  // 휴대폰 키보드가 레이아웃 높이를 그대로 두고 화면만 가리는 경우에도 입력칸을 보인다.
  // 캔버스 크기는 유지하고 가려지는 만큼만 대화상자 안쪽 여백을 늘린다.
  useEffect(() => {
    const viewport = window.visualViewport
    const dialog = panelRef.current
    const frame = dialog?.parentElement
    if (!sea || !chatOpen || !viewport || !dialog || !frame) return
    const fitKeyboard = () => {
      const rect = frame.getBoundingClientRect()
      const reduced = viewport.scale === 1 && viewport.height < window.innerHeight
      const top = reduced ? Math.max(0, viewport.offsetTop - rect.top) : 0
      const bottom = reduced ? Math.max(0, rect.bottom - viewport.offsetTop - viewport.height) : 0
      dialog.style.setProperty('--fv-covered-top', top + 'px')
      dialog.style.setProperty('--fv-covered-bottom', bottom + 'px')
    }
    fitKeyboard()
    viewport.addEventListener('resize', fitKeyboard)
    viewport.addEventListener('scroll', fitKeyboard)
    window.addEventListener('scroll', fitKeyboard)
    return () => {
      viewport.removeEventListener('resize', fitKeyboard)
      viewport.removeEventListener('scroll', fitKeyboard)
      window.removeEventListener('scroll', fitKeyboard)
      dialog.style.removeProperty('--fv-covered-top')
      dialog.style.removeProperty('--fv-covered-bottom')
    }
  }, [sea, menu, chatOpen, fullscreen])
  useEffect(() => {
    alive.current = true
    void load()
    // 섬 이름용 섬 주인 목록(실패하면 "누군가의 섬")
    worldPlayers(gameId, PREVIEW_ISLE_KEY).then((list) => { if (alive.current) setIslePlayers(list) }, () => {})
    const pending = timers.current
    return () => {
      alive.current = false
      for (const id of pending) window.clearTimeout(id)
      pending.clear()
    }
  }, [gameId])

  // 화면을 떠나면 장면 배경 캐시(오프스크린 캔버스)를 놓아 준다
  useEffect(() => releaseSceneCache, [])
  // 화면을 떠나면 실시간 방을 나간다
  useEffect(() => () => {
    roomRef.current?.room.leave()
    roomRef.current = null
    presenceRef.current?.leave()
    presenceRef.current = null
  }, [])
  useEffect(() => releaseMinimapCache, [])

  // 마지막 위치: 걸음이 멈출 때(프레임), 탭이 가려질 때, 화면을 떠날 때 저장한다.
  // 창이 초점을 잃거나 가려지면 키·손가락을 뗀 알림을 놓칠 수 있으므로 누르고 있던 입력을 모두 놓는다.
  useEffect(() => {
    const onBlur = () => { look.cancelDrag(); dropInput() }
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return
      onBlur()
      savePlayer()
    }
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
      savePlayer()
    }
  }, [])

  // 터치 입력이 있는 기기((any-pointer: coarse))에서만 조이스틱·행동 버튼을 보인다
  useEffect(() => {
    const mq = coarseQuery()
    if (!mq || typeof mq.addEventListener !== 'function') return
    const onChange = () => setTouch(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  /** 폐광 체력: 서버 값에 그 view를 만든 시각 뒤 흐른 시간만큼 더한다(하루치가 24시간에 걸쳐 찬다, 상한 energyMax) */
  const mineEnergy = (m: NonNullable<View['mine']>): number =>
    Math.min(m.energyMax, m.energy + (Math.max(0, Date.now() + rt.offset - viewAtRef.current) / ENERGY_DAY_MS) * m.energyDay)

  const loaded = view !== null
  useEffect(() => {
    setTray(null)
  }, [menu, compact, phase])
  useEffect(() => {
    if (sea && FISHING_PHASES.has(phase)) {
      setChatOpen(false)
      setEmoteOpen(false)
    }
  }, [phase, sea])

  // 같은 게임 루프와 서버 상태를 그린다. 도면 편집은 원래 격자와 포인터 판정을 사용한다.
  useEffect(() => {
    const canvas = terrainRef.current
    if (!use3D || !loaded || !canvas) return
    let cancelled = false
    void import('../../../valley-blockout/live-render.mjs').then(({ createLiveRenderer }) => {
      if (!cancelled) liveRef.current = createLiveRenderer(canvas, qualityRef.current)
    }).catch((error: unknown) => {
      if (cancelled) return
      console.warn('펨타듀 밸리 3D 불러오기 실패', error)
      setUse3D(false)
    })
    return () => {
      cancelled = true
      liveRef.current?.dispose()
      liveRef.current = null
      projectionRef.current = null
    }
  }, [loaded, use3D])

  // rAF 루프: 마운트돼 있고 탭이 보일 때만 하나 돈다
  useEffect(() => {
    if (!loaded) return
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    let raf = 0
    let running = false
    const loop = () => {
      raf = requestAnimationFrame(loop)
      handlers.current.frame(ctx, performance.now())
    }
    const start = () => {
      if (running || document.visibilityState === 'hidden') return
      running = true
      rt.lastFrame = performance.now()
      raf = requestAnimationFrame(loop)
    }
    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }
    // 숨은 탭은 프레임이 멈춰 위치를 못 보내므로 실시간 방에서도 나간다(남아 있으면 친구가 혼자인데도 보내게 된다).
    // 돌아오면 다음 프레임이 다시 들어간다
    const leaveRoom = () => {
      roomRef.current?.room.leave()
      roomRef.current = null
      presenceRef.current?.leave()
      presenceRef.current = null
      setOnlinePeers([])
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stop()
        leaveRoom()
      } else start()
    }
    document.addEventListener('visibilitychange', onVisibility)
    start()
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [loaded, rt])

  // 캔버스 크기: 무대 너비와 남은 화면 높이로 fitScene(정수 배율 + 그 배율로 채우는 장면 크기).
  // 무대 위(사이트 머리·제목·골드 줄)는 무대의 문서 위치로, 무대 아래는 늘 있는 가방·메뉴 줄과 간격만 잰다.
  // 안내 줄과 메뉴 창은 캔버스 위에 겹쳐 뜨고, 잠깐 뜨는 알림은 재지 않아 캔버스 크기가 흔들리지 않는다.
  // 캔버스 자신의 높이는 쓰지 않으므로 크기가 바뀌어도 다시 재는 값은 그대로다.
  // 전체화면에서는 화면을 채우는 캔버스 칸(무대) 자신의 상자를 잰다.
  useEffect(() => {
    const el = stageRef.current
    if (!loaded || !el) return
    // In 3D the controls float over the scene. Never subtract their height.
    const available = (): [number, number] => {
      if (fullscreen) return [el.clientWidth, el.clientHeight]
      const bottom = bottomRef.current
      const root = el.parentElement
      const gap = root ? parseFloat(getComputedStyle(root).rowGap) || 0 : 0
      const belowH = (bottom?.offsetHeight ?? 0) + gap
      const stageTop = el.getBoundingClientRect().top + window.scrollY
      return [el.clientWidth, sea ? Math.max(SCENE_H, window.innerHeight - stageTop) : availableHeight(window.innerHeight, stageTop, belowH)]
    }
    const measure = () => {
      const next = fullscreen || sea ? fitFullscreen(...available()) : fitScene(...available())
      setFit((prev) => (prev.scale === next.scale && prev.w === next.w && prev.h === next.h ? prev : next))
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('orientationchange', measure)
    }
  }, [loaded, fullscreen, sea])

  // 전체화면: 게임 전체가 화면을 덮는 고정 덮개가 된다(아이폰 사파리처럼 요소 전체화면이 없어도 동작).
  // 있는 동안 페이지 스크롤을 막고, Esc(메뉴 창이 없을 때)나 브라우저 전체화면 종료로 나간다.
  // 나가거나 페이지를 떠나면 스크롤을 되돌리고 브라우저 전체화면도 끝낸다.
  // 요소 전체화면 요청이 끝나기 전에 알림이 와도(전체화면 요소 없음) 덮개는 그대로 둔다.
  useEffect(() => {
    if (!fullscreen) return
    const root = rootRef.current
    const html = document.documentElement
    const prevOverflow = html.style.overflow
    html.style.overflow = 'hidden'
    const leave = () => {
      wantFullscreen.current = false
      setFullscreen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !menuRef.current) leave()
    }
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && !fullscreenPending.current) leave()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => {
      wantFullscreen.current = false
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      html.style.overflow = prevOverflow
      if (root && document.fullscreenElement === root && typeof document.exitFullscreen === 'function') {
        ignoreRejection(() => document.exitFullscreen())
      }
    }
  }, [fullscreen])

  // 스페이스 키 = 행동. 버튼·입력칸에 초점이 있으면 그쪽 동작에 맡긴다.
  // 방향키·WASD = 걷기. 입력칸에서 칠 때와 메뉴가 열려 있을 때(창 스크롤)는 건드리지 않는다. 떼기는 늘 받는다.
  useEffect(() => {
    const isSpace = (e: KeyboardEvent) => e.code === 'Space' || e.key === ' '
    const onControl = (t: EventTarget | null) =>
      t instanceof HTMLElement && t.closest('button, a, input, textarea, select') !== null
    const onTextField = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select') !== null)
    const down = (e: KeyboardEvent) => {
      const dir = MOVE_KEYS[e.code]
      if (dir) {
        if (e.ctrlKey || e.metaKey || e.altKey || onTextField(e.target) || menuRef.current) return
        e.preventDefault()
        rt.keys = { ...rt.keys, [dir]: true }
        return
      }
      if (!isSpace(e) || onControl(e.target)) return
      e.preventDefault()
      if (!e.repeat) handlers.current.press('action', 'space')
    }
    const up = (e: KeyboardEvent) => {
      const dir = MOVE_KEYS[e.code]
      if (dir) {
        rt.keys = { ...rt.keys, [dir]: false }
        return
      }
      if (!isSpace(e) || onControl(e.target)) return
      e.preventDefault()
      handlers.current.release('space')
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [rt])

  // M 키 = 큰 지도 열고 닫기(e.code라 한글 입력 상태에서도). 입력칸·낚시 중·다른 창이 열려 있으면 무시한다.
  // Esc = 열린 창(지도·가방·상점 등 모든 창) 닫기. 캡처 단계에서 받아 멈추므로 전체화면 나가기 등 다른 Esc 처리로 새지 않는다.
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      if (canvasRef.current && document.pointerLockElement === canvasRef.current) look.unlock()
      else if (!handlers.current.closePanel()) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [])
  // 꾸미기 도면 편집 단축키(e.code라 한글 입력에서도): R 돌리기, Enter 옮기기 확정, Esc 고른 것 내려놓기 → 편집 끝내기.
  // 창이 열려 있으면 창이 먼저다. Esc는 캡처 단계에서 멈춰 전체화면 나가기로 새지 않게 한다
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!editRef.current || menuRef.current || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select') !== null)) return
      if (e.code === 'KeyR') {
        e.preventDefault()
        handlers.current.editRotate()
      } else if (e.key === 'Enter' && !(t instanceof HTMLElement && t.closest('button'))) {
        e.preventDefault()
        handlers.current.editConfirm()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        handlers.current.editEsc()
      }
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [])
  // 시점 돌리기 Z·X(섬·농장). 입력칸·창이 열려 있을 때는 무시한다
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const d = ROT_KEYS[e.code]
      const perspective = e.code === 'KeyF' && sea && !!view && !chatOpen && !emoteOpen && !tray
      if ((!d && !perspective) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || menuRef.current) return
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select') !== null)) return
      e.preventDefault()
      if (perspective) {
        look.toggle(true)
        focusGame()
      } else turnView(d)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [rt, sea, !!view, look.fps, chatOpen, emoteOpen, tray])
  // 단축키(e.code라 한글 입력 상태에서도): M 지도, E 가방, C 채비, V 내 밸리, Q 도감, G 과제(다시 누르면 닫기), T 말 입력칸, Y 이모트, 1~4 도구 칸, B 폐광 폭탄.
  // 입력칸에서 칠 때·낚시 중·다른 창이 열려 있을 때는 무시한다(말·이모트·도구는 창이 열려 있어도 된다)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tool = TOOL_KEYS[e.code]
      const k = HOTKEYS[e.code]
      const bomb = e.code === BOMB_KEY
      if ((!k && !tool && !bomb) || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select') !== null)) return
      if (bomb) {
        // 폭탄은 폐광 안 대기 중에만(그 밖에서는 아무것도 하지 않는다)
        handlers.current.bombKey()
        return
      }
      if (tool) {
        e.preventDefault()
        handlers.current.pickTool(tool)
        return
      }
      if (rt.phase === 'charging' || rt.phase === 'waiting' || rt.phase === 'bite' || rt.phase === 'fighting') return
      if (k === 'chat' || k === 'emote') {
        e.preventDefault()
        handlers.current.hotkey(k)
        return
      }
      if (menuRef.current && menuRef.current !== k) return
      e.preventDefault()
      if (k === 'map') handlers.current.toggleMap()
      else handlers.current.hotkey(k)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [rt])

  // ------------------------------------------------------------ 메뉴 행동
  async function sell() {
    setNotice(null)
    try {
      const res = await act<{ earned: number }>({ type: 'sell' })
      // 판 금액은 판매 마릿수 감쇠(v15)를 넣은 값이다. 판매 수입은 활동 한도를 쓰므로(밸리 경제 개편) 한도를 넘으면
      // 플랫폼 필드 gold_capped가 오고, 들어온 양을 함께 적는다(HUD·헤더는 응답의 지갑 잔액을 쓴다)
      if (alive.current && res.result) {
        const c = res.gold_capped
        const got = c ? ` · 활동 한도를 넘어 ${gold(c.got)}만 들어왔습니다` : ''
        setNotice({ kind: 'info', text: `${gold(res.result.earned)}어치를 팔았습니다${got}` })
      }
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  /** 자랑하기: 가방을 닫고 BRAG_MS 동안 든다. 걷거나 던지면 frame이 끝낸다 */
  function brag(index: number) {
    const f = viewRef.current?.bag[index]
    if (!f) return
    const code = encodeBrag(f)
    const show = parseShow(code)
    if (!show) return
    showRef.current = { code, show, until: Date.now() + BRAG_MS }
    closeMenu()
  }

  function emote(id: EmoteId) {
    const code = encodeEmote(id)
    const show = parseShow(code)
    if (show) showRef.current = { code, show, until: Date.now() + EMOTE_MS }
    setEmoteOpen(false)
    if (sea) focusSurface()
  }

  /** 말하기: 정리한 말이 비면 무시, 3초에 한 번. 보낸 뒤 입력칸은 비우고 열어 둔다 */
  function chat() {
    const text = cleanChat(chatText)
    if (!text) {
      // 빈 채로 엔터 = 입력칸 닫기(게임으로 초점을 돌려 바로 걷게)
      setChatOpen(false)
      setChatText('')
      setChatHint(null)
      focusSurface()
      return
    }
    const now = Date.now()
    if (now - lastChatAt.current < CHAT_GAP_MS) {
      setChatHint('잠시 뒤에 다시 말할 수 있습니다')
      return
    }
    const code = encodeChat(text)
    const show = parseShow(code)
    if (!show) return
    lastChatAt.current = now
    showRef.current = { code, show, until: now + CHAT_MS }
    setChatText('')
    setChatHint(null)
  }

  /** 여러 마리 버리기(v21): 요청 한 번 */
  async function discard(indices: number[], fee: number, at: DiscardAt) {
    setNotice(null)
    const bag = viewRef.current?.bag ?? []
    const items = indices.flatMap((index) => (bag[index] ? [{ index, id: bag[index].id, species: bag[index].species, sizeCm: bag[index].sizeCm }] : []))
    if (items.length === 0 || items.length !== indices.length) return
    try {
      const res = await act<{ fee: number; n?: number }>({ type: 'discardMany', items, fee, at })
      if (alive.current && res.result) {
        const n = res.result.n ?? items.length
        setNotice({ kind: 'info', text: `${n > 1 ? `${n}마리 ` : ''}버렸습니다 · 환경부담금 ${gold(res.result.fee)}` })
      }
    } catch (e) {
      await failMove(codeOf(e))
    }
  }

  /** 어분 만들기(경제 P1): 고른 일반 물고기를 한 번에 */
  async function grind(indices: number[]) {
    setNotice(null)
    const bag = viewRef.current?.bag ?? []
    const items = indices.flatMap((index) => (bag[index] ? [{ index, id: bag[index].id }] : []))
    if (items.length === 0 || items.length !== indices.length) return
    try {
      const res = await act<{ meal: number }>({ type: 'grind', items })
      if (alive.current && res.result) setNotice({ kind: 'info', text: `어분 ${res.result.meal}개를 만들었습니다` })
    } catch (e) {
      await failMove(codeOf(e))
    }
  }

  /** 미끼 만들기·연구 해금(경제 P1). 화면이 본 가격을 함께 보낸다(다르면 price_changed) */
  async function econAct(a: Action, done: string) {
    setNotice(null)
    try {
      await act(a)
      if (alive.current) setNotice({ kind: 'info', text: done })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }
  /** 재포획 기증(경제 P2): 칸 하나 */
  async function donate(index: number) {
    const f = viewRef.current?.bag[index]
    if (!f) return
    setNotice(null)
    try {
      const res = await act<{ donated: number }>({ type: 'donate', index, id: f.id })
      if (alive.current && res.result) setNotice({ kind: 'info', text: `${fishDisplayName(speciesName(f.species), f.shiny)} 기증 ${res.result.donated}/2` })
    } catch (e) {
      await failMove(codeOf(e))
    }
  }
  /** 지역 재료 추출(경제 P2): 고른 일반 물고기를 한 번에 */
  async function extract(indices: number[]) {
    setNotice(null)
    const bag = viewRef.current?.bag ?? []
    const items = indices.flatMap((index) => (bag[index] ? [{ index, id: bag[index].id }] : []))
    if (items.length === 0 || items.length !== indices.length) return
    try {
      await act({ type: 'extract', items })
      if (alive.current) setNotice({ kind: 'info', text: `${items.length}마리를 재료로 바꿨습니다` })
    } catch (e) {
      const code = codeOf(e)
      await failMove(code, code === 'not_ordinary' ? '선택한 물고기에서 지역 재료를 추출할 수 없습니다' : undefined)
    }
  }
  // 1개는 count를 보내지 않는다(옛 서버와 같은 행동)
  const makeBait = (kind: BaitKind, count = 1) => void econAct(
    { type: 'makeBait', kind, price: BAIT_RECIPES[kind].gold, ...(count > 1 ? { count } : {}) },
    count > 1 ? `미끼 ${count}개를 만들었습니다` : '미끼를 만들었습니다',
  )
  const buyLicense = () => void econAct({ type: 'buyLicense', price: LICENSE_PRICE }, '연구를 해금했습니다')
  const setAutoMeal = (price: number | null) => void econAct(
    { type: 'setAutoMeal', price },
    price === null ? '자동 어분을 껐습니다' : `판매가 ${gold(price)} 이하는 잡자마자 어분이 됩니다`,
  )

  /** 마을회관 냉장고: 가방 칸 넣기(store)·냉장고 칸 꺼내기(takeOut) */
  async function moveFish(type: 'store' | 'takeOut', index: number) {
    setNotice(null)
    const v = viewRef.current
    const f = type === 'store' ? v?.bag[index] : v?.fridge?.[index]
    if (!f) return
    try {
      await act({ type, index, id: f.id, species: f.species, sizeCm: f.sizeCm })
    } catch (e) {
      await failMove(codeOf(e))
    }
  }

  /** 가방·냉장고 칸 행동 실패: 화면이 본 목록이 서버와 다르면(다른 탭 등) 다시 불러온 뒤 알린다 */
  async function failMove(code: string, text = fishingMessage(code)) {
    if (STALE_CODES.has(code)) await reload()
    if (alive.current) setNotice({ kind: 'error', text })
  }

  async function lockFish(index: number, locked: boolean) {
    setNotice(null)
    try {
      await act({ type: 'lock', index, id: viewRef.current?.bag[index]?.id, locked })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function buyRod(tier: number) {
    setNotice(null)
    try {
      await act({ type: 'buyRod', tier, price: RODS.find((r) => r.tier === tier)?.price ?? -1 })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function buyBag(tier: number) {
    setNotice(null)
    try {
      await act({ type: 'buyBag', tier, price: BAGS.find((b) => b.tier === tier)?.price ?? -1 })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function buyFridge(tier: number) {
    setNotice(null)
    try {
      await act({ type: 'buyFridge', tier, price: FRIDGES.find((f) => f.tier === tier)?.price ?? -1 })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function buyShoes(tier: number) {
    setNotice(null)
    try {
      await act({ type: 'buyShoes', tier, price: SHOES.find((s) => s.tier === tier)?.price ?? -1 })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function buyTackle(id: TackleId) {
    setNotice(null)
    try {
      await act({ type: 'buyTackle', id })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function buyWear(slot: WearSlot, id: string) {
    setNotice(null)
    try {
      await act({ type: 'buyWear', slot, id })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function wear(slot: WearSlot, id: string) {
    setNotice(null)
    try {
      await act({ type: 'wear', slot, id })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function unlock(area: AreaId) {
    setNotice(null)
    try {
      const res = await act({ type: 'unlockArea', area, price: UNLOCKS[area]?.price ?? -1 })
      if (!alive.current) return
      if (!res.view.areas.includes(area)) {
        // 성공 응답인데 지역이 없다: 창을 열어 둔 채 다시 시도하라고 알린다
        setNotice({ kind: 'error', text: RETRY })
        return
      }
      // 열렸다: 창을 닫는다. 문은 다음 프레임부터 열린 지역으로 그려지고 걸을 수 있다
      if (menuRef.current === 'unlock') closeMenu()
      setNotice({ kind: 'info', text: UNLOCK_NOTICES[area] ?? '새 지역을 열었습니다' })
    } catch (e) {
      if (!alive.current) return
      const code = codeOf(e)
      if (code === 'already_open') {
        // 다른 기기에서 이미 열었다: 창을 닫고 상태를 다시 불러와 문을 연다
        if (menuRef.current === 'unlock') closeMenu()
        setNotice({ kind: 'info', text: fishingMessage(code) })
        await reload()
        return
      }
      // 창은 열어 둔 채 오류만 알린다(상점 구매와 같은 표시). busy는 장비 문구 대신 해금 문구
      setNotice({ kind: 'error', text: code === 'busy' ? UNLOCK_BUSY : fishingMessage(code, UNLOCKS[area]?.minRod) })
    }
  }

  /** 순간이동: 서버가 요금을 받으면 창을 닫고 지역 전환(페이드)으로 도착 맵 이동기 앞에 선다 */
  async function teleport(to: AreaId) {
    const from = tpArea
    setNotice(null)
    try {
      await act({ type: 'teleport', from, to })
    } catch (e) {
      if (!alive.current) return
      const code = codeOf(e)
      // 창은 열어 둔 채 오류만 알린다
      setNotice({ kind: 'error', text: code === 'busy' ? TELEPORT_BUSY : fishingMessage(code) })
      return
    }
    if (!alive.current) return
    if (menuRef.current === 'teleport') closeMenu()
    const dest = mapFor(to)?.teleporter
    if (!dest) return
    // 요금은 이미 냈으니 도착 자리를 바로 저장한다(맵을 바꾸기 전 새로고침해도 출발지로 돌아가지 않게)
    const id = userIdRef.current
    const { tx, ty, facing } = dest.front
    if (id !== null && placed.current) savePosition(id, { area: to, pos: { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 }, facing })
    startTransition(to, dest.front)
  }

  /** 진행 중인 낚시는 건드리지 않고 view만 다시 불러온다. 실패하면 오류 알림 */
  async function reload() {
    try {
      await send({ game: gameId, action: 'load' })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  async function equip(ids: TackleId[]) {
    setNotice(null)
    try {
      await act({ type: 'equip', ids })
    } catch (e) {
      if (alive.current) setNotice({ kind: 'error', text: fishingMessage(codeOf(e)) })
    }
  }

  /** 상점·해금 창이 막 열렸으면 누르기·클릭을 버린다(여는 손가락의 유령 클릭 방지) */
  const guardPanel = (e: SyntheticEvent) => {
    const m = menuRef.current
    if (m && GUARDED.has(m) && performance.now() - panelOpenedAt.current < PANEL_GUARD_MS) {
      e.preventDefault()
      e.stopPropagation()
    }
  }

  /** 창 안에서 Tab·Shift+Tab이 돌게 한다(창 뒤 단추로 새지 않게). 닫기는 Esc·닫기 단추·메뉴 단축키 */
  const trapPanelTab = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const panel = e.currentTarget
    const items = [...panel.querySelectorAll<HTMLElement>(PANEL_FOCUSABLE)].filter(
      (el) => !el.hasAttribute('disabled') && el.checkVisibility?.() !== false,
    )
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    const at = document.activeElement
    if (e.shiftKey && (at === first || at === panel)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && at === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const toggleMenu = (m: Menu) => {
    focusGame()
    if (m === 'challenges' && menuRef.current !== m && !rt.busy) void openDaily(viewRef.current)
    setMenu(menuRef.current === m ? null : m)
  }
  const closeMenu = () => {
    focusGame()
    setMenu(null)
  }

  function toggleFullscreen() {
    const root = rootRef.current
    focusSurface()
    if (fullscreen) {
      wantFullscreen.current = false
      setFullscreen(false)
      return
    }
    wantFullscreen.current = true
    setFullscreen(true)
    // 데스크톱·안드로이드에서는 브라우저 화면 요소까지 숨긴다. 거절돼도 덮개는 그대로 쓴다.
    // 요청이 끝나기 전에 나갔으면(또는 화면을 떠났으면) 끝난 뒤 브라우저 전체화면도 끝낸다.
    if (root && typeof root.requestFullscreen === 'function') {
      fullscreenPending.current = true
      const settle = () => {
        fullscreenPending.current = false
      }
      ignoreRejection(() =>
        Promise.resolve(root.requestFullscreen()).then(() => {
          settle()
          if (!wantFullscreen.current && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
            ignoreRejection(() => document.exitFullscreen())
          }
        }, settle),
      )
    }
  }

  // ------------------------------------------------------------ 그리기
  if (!view) {
    if (loadError) {
      return (
        <section className="fish">
          <p className="notice" role="alert">{loadError}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            다시 시도
          </button>
        </section>
      )
    }
    return <p className="muted">불러오는 중…</p>
  }

  const notices = (notice || goalNote) && (
    <>
      {goalNote && <p className="fish-info fish-goal" role="status">{goalNote}</p>}
      {notice?.kind === 'bag_full' && (
        <p className="notice" role="alert">가방이 가득 찼습니다. 상점에 가서 팔아 주세요</p>
      )}
      {notice?.kind === 'error' && <p className="notice" role="alert">{notice.text}</p>}
      {notice?.kind === 'info' && <p className="fish-info">{notice.text}</p>}
    </>
  )
  const menuLocked = phase === 'charging' || phase === 'waiting' || phase === 'bite' || phase === 'fighting'
  // 전체화면에서는 알림이 캔버스에 겹쳐 뜨므로(데스크톱은 아래쪽, 터치는 조작을 가리지 않게 위쪽) 그동안 안내 줄은 숨긴다.
  // 터치에서는 아래쪽에 조작이 있으므로 안내 줄을 위에 띄우고, 대기 중 안내는 데스크톱에만 둔다.
  const placeAction = here?.kind === 'gate' ? GATE_ACTION
    : here?.kind === 'dock' ? DOCK_ACTION
      : here?.kind === 'teleporter' ? (tpOpen(view, rt.map.id) ? TELEPORT_ACTION : GATE_ACTION)
        : here?.kind === 'drill' ? DRILL_ACTION
          : here?.kind === 'node' ? (here.res === 'tree' ? '베기' : '캐기')
            : here?.kind === 'furnSpot' || here?.kind === 'decoSpot' ? '놓기'
              : here?.kind === 'furn' || here?.kind === 'decoHere' ? '치우기'
              : here?.kind === 'farm' ? farmActionLabel(here.id, view?.farm)
              : here?.kind === 'ladder' ? (here.dir === 'up' ? '올라가기' : '내려가기')
            : here && !deadFame(here) ? FIXTURE_ACTION[here.kind] ?? null
            : null
  const atShop = here?.kind === 'shop'
  const atWardrobe = here?.kind === 'wardrobe'
  // 낚시가 시작되면(충전~결과) 챔·감기를 위해 늘 누를 수 있다
  const action: ActionState =
    phase !== 'idle' ? { label: '낚시', enabled: true }
      : atShop ? { label: '상점', enabled: true }
        : placeAction ? { label: placeAction, enabled: true }
          : here?.kind === 'fish' ? { label: '낚시', enabled: true }
            : { label: IDLE_ACTION[held], enabled: false }
  // 대기 중 안내 줄은 앞에 할 수 있는 일이 있을 때만(데스크톱). 걷기 안내는 띄우지 않는다
  const idleHint = touch || !action.enabled ? undefined : `스페이스로 ${action.label}`
  const hint = menu || (sea && (tray || chatOpen || emoteOpen)) || ((fullscreen || sea) && notices) ? null : phase === 'idle' ? idleHint : HINTS[phase]
  const unlockName = unlockTarget ? AREAS.find((a) => a.id === unlockTarget)?.name ?? unlockTarget : ''
  const PANEL_TITLES: Record<Menu, string> = {
    gallery: '전시관', bag: '가방', gear: '채비', valley: '내 밸리', shop: '상점', wardrobe: '옷장', fame: '명예의 전당', elevator: '엘리베이터', fridge: '냉장고', trash: '쓰레기통', boat: '배', isle: '섬 고르기', workbench: '작업대', furn: '가구 놓기', deco: '꾸미기 놓기', farmBed: `이랑 ${farmBed + 1}`, farmStorage: '창고', farmSite: `${FACILITY_LABEL[farmSite]} 공사 예정지`, farmPen: FACILITY_LABEL[farmSite], farmMachine: FACILITY_LABEL[farmSite], unlock: unlockName, dex: '도감', challenges: '과제', map: '지도', teleport: `${areaNameOf(tpArea)} 순간이동기`,
    mineRepair: '갱도 입구', mineFloor: rt.map.id === 'mine' ? '엘리베이터' : '갱도 입구', vault: '마을 금고', chop: '오늘의 나무', forecast: '일기예보',
  }
  // 옷장: 옷 가게 행거 앞의 창과 가방 「옷장」 탭이 함께 쓴다
  const wardrobe = (
    <WardrobePanel
      view={view} canBuy={atWardrobe} busy={busy} onWear={(sl, id) => void wear(sl, id)}
      onBuy={(sl, id) => void buyWear(sl, id)}
      onFace={use3D ? async (code) => {
        const res = await act({ type: 'setFace', code })
        return res.view.faceCode === code
      } : undefined}
    />
  )
  const visit = rt.galleryVisit
  const panelTitle = menu === 'gallery' && visit ? `${visit.owner.handle}의 전시관` : menu ? PANEL_TITLES[menu] : ''
  // 벌목 창 캐릭터: 내 옷을 입고 도끼를 든 옆모습(서기·들기·내려치기). 창이 열렸을 때만 만든다
  const chopHero = (): Record<'idle' | 'raise' | 'strike', Sprite> => {
    const set = playerSprites(outfitOf(view), 'axe')
    return { idle: set['player-idle-side'], raise: set['player-cast-side'], strike: set['player-reel-side'] }
  }
  const placeNow = currentPlace()
  const placeLabel = visit ? `${visit.owner.handle}의 전시관` : placeName(placeNow, { selfId: userId, players: islePlayers }) ?? areaNameOf(rt.map.id as AreaId)

  // 3D 창에서는 같은 도구·소통 줄을 대화상자 안에 둔다. 스크롤과 Tab 순서가 게임 뒤로 새지 않는다.
  const docked = sea && !!menu
  const dismissSocial = sea && (
    <button type="button" className="btn btn-ghost btn-sm fv-dismiss" aria-label={chatOpen ? '말 입력 닫기' : '이모트 닫기'} onClick={closeSocial}>
      <HudIcon name="close" />
    </button>
  )
  const controls = (
    <div className="fish-bottom" ref={bottomRef}>
      {!docked && tray && compact && <div className="fv-backdrop" onPointerDown={() => { setTray(null); focusSurface() }} />}
      {chatOpen && (
        <form
          className="fish-chat"
          onSubmit={(e) => {
            e.preventDefault()
            chat()
          }}
        >
          <input
            ref={chatInputRef}
            autoFocus
            className="input"
            type="text"
            aria-label="할 말"
            placeholder={compact ? '같은 지역에 할 말' : '같은 지역 친구에게 5초 동안 보입니다'}
            maxLength={CHAT_MAX}
            value={chatText}
            enterKeyHint="send"
            autoComplete="off"
            onChange={(e) => setChatText(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm">
            보내기
          </button>
          {dismissSocial}
          {chatHint && <p className="fish-shop-note" role="status">{chatHint}</p>}
        </form>
      )}
      {emoteOpen && (
        <div className="fish-emotes" role="group" aria-label="이모트">
          {EMOTES.map((e) => (
            <button key={e.id} type="button" className="btn btn-ghost btn-sm" onClick={() => emote(e.id)}>
              {e.char}
            </button>
          ))}
          {!compact && dismissSocial}
        </div>
      )}
      {editUi && (() => {
        const p = editPlace()
        const sel = editUi.sel
        return (
          <EditBar
            ui={editUi}
            list={p ? brushList(p, view.isle?.decoBox ?? {}, view.isle?.furniture ?? {}) : []}
            home={rt.map.id === 'home'}
            busy={busy}
            canConfirm={!!(p && sel && moveGhost(p, sel, meTile()).ok)}
            gold={view.gold}
            onTab={(t) => setUi({ tab: t, sel: null })}
            onBrush={(b: Brush) => setUi({ brush: editUi.brush?.id === b.id && editUi.brush.kind === b.kind ? editUi.brush : b })}
            onRotate={editRotate}
            onSwipe={() => setUi({ swipe: !editUi.swipe })}
            onNudge={(dx, dy) => sel && setUi({ sel: nudge(sel, dx, dy) })}
            onConfirm={editConfirm}
            onCancel={() => setUi({ sel: null })}
            onClose={endEdit}
          />
        )
      })()}
      <div className="fish-hands" hidden={!!editUi}>
        {/* 광산 층 이름: 폰에서는 게임 위 줄이 숨겨지므로 늘 보이는 아래 줄에 둔다 */}
        {!docked && floorTitle && <strong className="fish-floor">{floorTitle}</strong>}
        {!docked && floorTitle && view.mine && <EnergyBar energy={mineEnergy(view.mine)} max={view.mine.energyMax} />}
        {!docked && floorTitle && view.mine && !touch && <span className="fish-floor-bombs muted">{`폭탄 ${view.mine.bombs} · B`}</span>}
        <ToolBar
          held={held}
          illustrated={sea}
          tiers={toolTiers(view)}
          locked={menuLocked}
          onPick={(t) => {
            pickTool(t)
            if (!docked) focusGame()
          }}
        />
      </div>
      {compact && (['main','sub'] as const).map(id => (
        <button type="button" key={id} className={`fv-fold fv-${id}`} aria-expanded={tray === id}
          aria-label={id === 'main' ? '메뉴' : emoteOpen ? '이모트 닫기' : '소통·화면'} disabled={id === 'main' && menuLocked}
          onClick={e => {
            if (id === 'sub' && emoteOpen) return closeSocial()
            trayTrigger.current = e.currentTarget
            setTray(tray === id ? null : id)
            setChatOpen(false)
            setEmoteOpen(false)
          }}>
          <HudIcon name={tray === id || (id === 'sub' && emoteOpen) ? 'close' : id === 'main' ? 'menu' : 'more'} />
        </button>
      ))}
      <div className="fish-menu" onClick={e => {
        if (compact && (e.target as Element).closest('button')) setTray(null)
      }}>
        {(!docked || !compact || tray === 'main') && <div className="fish-menu-main" role="group" aria-label="메뉴">
          {MAIN_MENUS.map((m) => (
            <button
              key={m}
              type="button"
              className={`btn btn-sm ${menu === m ? 'btn-primary' : 'btn-ghost'}`}
              aria-pressed={menu === m}
              disabled={menuLocked}
              title={`단축키 ${HOTKEY_LABEL[m]}`}
              aria-keyshortcuts={HOTKEY_LABEL[m]}
              onClick={() => (m === 'map' ? toggleMap() : toggleMenu(m))}
            >
              <span className="fish-menu-key" aria-hidden="true">{HOTKEY_LABEL[m]}</span>
              {sea && <HudIcon name={m} />}{MENU_LABELS[m]}
            </button>
          ))}
        </div>}
        {(!docked || !compact || tray === 'sub') && <div className="fish-menu-sub" role="group" aria-label="소통·화면">
          <div className="fish-menu-set" role="group" aria-label="소통">
            <span className="fish-menu-set-name" aria-hidden="true">소통</span>
            <button
              type="button"
              className={`btn btn-sm ${chatOpen ? 'btn-primary' : 'btn-ghost'}`}
              data-social="talk"
              aria-pressed={chatOpen}
              aria-expanded={chatOpen}
              title="단축키 T"
              aria-keyshortcuts="T"
              onClick={() => {
                if (sea) setEmoteOpen(false)
                setChatOpen((o) => !o)
                setChatHint(null)
              }}
            >
              {sea && <HudIcon name="talk" />}말
            </button>
            <button
              type="button"
              className={`btn btn-sm ${emoteOpen ? 'btn-primary' : 'btn-ghost'}`}
              data-social="emote"
              aria-pressed={emoteOpen}
              aria-expanded={emoteOpen}
              title="단축키 Y"
              aria-keyshortcuts="Y"
              onClick={() => { if (sea) setChatOpen(false); setEmoteOpen((o) => !o) }}
            >
              {sea && <HudIcon name="smile" />}이모트
            </button>
          </div>
          {!docked && rotShown && (
            <div className="fish-menu-set" role="group" aria-label="시점">
              <span className="fish-menu-set-name" aria-hidden="true">시점</span>
              {use3D && <button type="button" className="btn btn-sm btn-ghost" aria-pressed={look.fps}
                aria-keyshortcuts="F" title="시점 전환 · F" onClick={e => {
                  look.toggle(!touch || (e.nativeEvent as PointerEvent).pointerType === 'mouse')
                  focusGame()
                }}>{sea && <HudIcon name="camera" />}1인칭</button>}
              <button type="button" className="btn btn-sm btn-ghost" title="시점 왼쪽으로 돌리기 · 단축키 Z" aria-label="시점 왼쪽으로 돌리기" aria-keyshortcuts="Z" onClick={() => { turnView(-1); focusGame() }}>
                {sea ? <HudIcon name="left" /> : '↺'}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" title="시점 오른쪽으로 돌리기 · 단축키 X" aria-label="시점 오른쪽으로 돌리기" aria-keyshortcuts="X" onClick={() => { turnView(1); focusGame() }}>
                {sea ? <HudIcon name="right" /> : '↻'}
              </button>
            </div>
          )}
          {sea && !docked && (
            <div className="fish-menu-set fv-quality" role="group" aria-label="그래픽 품질">
              <span className="fish-menu-set-name" aria-hidden="true">그래픽</span>
              {(['high', 'low'] as const).map(q => (
                <button key={q} type="button" className="btn btn-sm btn-ghost"
                  aria-pressed={quality === q} onClick={() => selectQuality(q)}>
                  {q === 'high' ? '높음' : '낮음'}
                </button>
              ))}
            </div>
          )}
          <div className="fish-menu-set" role="group" aria-label="화면">
            <span className="fish-menu-set-name" aria-hidden="true">화면</span>
            {!docked && rotShown && typeof WebGL2RenderingContext !== 'undefined' && (
              <button type="button" className="btn btn-sm btn-ghost" aria-pressed={use3D} onClick={() => { setUse3D(!use3D); focusGame() }}>3D</button>
            )}
            {!docked && onOwnIsle && (
              <button
                type="button"
                className={`btn btn-sm ${editUi ? 'btn-primary' : 'btn-ghost'}`}
                aria-pressed={!!editUi}
                onClick={() => {
                  if (editRef.current) endEdit()
                  else startEdit()
                  focusGame()
                }}
              >
                꾸미기
              </button>
            )}
            <button
              type="button"
              className={`btn btn-sm ${fullscreen ? 'btn-primary' : 'btn-ghost'}`}
              data-screen=""
              aria-pressed={fullscreen}
              disabled={phase === 'fighting'}
              onClick={toggleFullscreen}
            >
              {sea && <HudIcon name={fullscreen ? 'collapse' : 'expand'} />}{fullscreen ? '나가기' : '전체화면'}
            </button>
          </div>
        </div>}
      </div>
    </div>
  )

  return (
    <section className={fullscreen ? 'fish fish-full' : 'fish'} ref={rootRef} tabIndex={-1}
      data-sea={sea || undefined} data-compact={compact || undefined} data-tray={tray ?? undefined}
      data-touch={touch || undefined} data-phase={phase} data-locked={menuLocked || undefined} data-menu={menu ?? undefined}
      data-low={stageHeight < 480 && stageWidth >= 600 || undefined}
      data-narrow={stageWidth < 360 || undefined} data-plan={use3D && editUi ? true : undefined}>
      <ItemArt.Provider value={use3D}>
      <div className="fish-top" data-visiting={(visit && !menu) || undefined}>
        {sea ? <SeaStatus onForecast={() => { if (!menu && rt.phase === 'idle') toggleMenu('forecast') }} place={placeLabel} gold={gold(view.gold)} count={view.bag.length} capacity={bagSize(view.bagTier)}
          display={skyRef} initial={{ cond: conditionsAt(serverNow()), tidal: !!rt.map.tidal, snowy: !!rt.map.snowy }} /> : <>
        <strong className="fish-place" aria-label={`지금 있는 곳 ${placeLabel}`}>{placeLabel}</strong>
        <strong className="fish-gold">{gold(view.gold)}</strong>
        </>}
        {visit && !menu && (
          <button type="button" className="btn btn-ghost btn-sm fish-gallery-return" onClick={returnToGallery}>내 전시관으로</button>
        )}
      </div>

      <div className="fish-stage" ref={stageRef}>
        <div className="fish-frame" style={{ width: fit.w * fit.scale, height: fit.h * fit.scale }}>
          {use3D && <canvas aria-hidden="true" ref={terrainRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', visibility: 'hidden' }} />}
          <canvas
            ref={canvasRef}
            className="fish-canvas"
            aria-label="펨타듀 밸리"
            width={fit.w * fit.scale}
            height={fit.h * fit.scale}
            style={{ position: 'relative', width: fit.w * fit.scale, height: fit.h * fit.scale }}
            onContextMenu={e => { if (sea) e.preventDefault() }}
            onPointerDown={(e) => {
              if (document.pointerLockElement === e.currentTarget) return
              e.preventDefault()
              try {
                e.currentTarget.setPointerCapture?.(e.pointerId)
              } catch {
                /* 포인터 캡처를 못 해도 입력은 받는다 */
              }
              if (editRef.current) {
                editPointerDown(e.currentTarget, e.clientX, e.clientY)
                return
              }
              // 낚시 중이 아닐 때 HUD 시계를 누르면 일기예보(낚시 중에는 챔·감기 입력으로 둔다)
              if (!use3D && !menu && rt.phase === 'idle' && clockHit(e.currentTarget, e.clientX, e.clientY)) {
                setNotice(null)
                setMenu('forecast')
                return
              }
              if (!look.start(e)) handlers.current.press('canvas', `canvas:${e.pointerId}`)
            }}
            onPointerMove={(e) => {
              if (editRef.current) editPointerMove(e.currentTarget, e.clientX, e.clientY)
              else look.move(e)
            }}
            onPointerUp={(e) => {
              if (editRef.current) editPointerUp(e.currentTarget, e.clientX, e.clientY)
              else if (!look.finish(e)) handlers.current.release(`canvas:${e.pointerId}`)
            }}
            onPointerCancel={(e) => {
              if (editRef.current) editRef.current.drag = null
              else if (!look.finish(e, true)) handlers.current.release(`canvas:${e.pointerId}`)
            }}
            onLostPointerCapture={(e) => {
              if (editRef.current) editRef.current.drag = null
              else if (!look.finish(e, true)) handlers.current.release(`canvas:${e.pointerId}`)
            }}
            onPointerLeave={() => {
              if (editRef.current && !editRef.current.drag) editRef.current.cursor = null
            }}
          />
          {look.fps && !menu && !tray && !chatOpen && !emoteOpen && (
            <div className="fv-look" aria-hidden="true">
              <span className="fv-reticle" />
              {!touch && !menuLocked && <span className="fv-look-tip">
                {look.locked ? 'Esc 마우스 해제' : look.fallback ? '드래그로 둘러보기' : '클릭해 마우스 고정'} · F 시점 전환
              </span>}
            </div>
          )}
          {sea && <FishingMeter display={meterRef} phase={phase} />}
          <div className="fish-peer-tags" ref={tagsRef} aria-hidden="true" />
          {touch && !menu && !editUi && (
            <Controls
              onMove={(v) => {
                rt.stick = v
              }}
              action={action}
              onActionDown={() => handlers.current.press('action', 'button')}
              onActionUp={() => handlers.current.release('button')}
              // 결과 표시 중에 잡은 조이스틱은 걷기로 잡아 두면 대기로 돌아오자마자 걷는다(프레임은 대기에서만 걷는다)
              walking={phase === 'idle' || phase === 'caught' || phase === 'lost'}
              // 입질 전(대기)에는 조이스틱을 만지작거려도 일찍 챈 것으로 치지 않는다. 챔·감기는 입질·싸움에서만
              onTapDown={(id) => {
                if (rt.phase !== 'waiting') handlers.current.press('canvas', `stick:${id}`)
              }}
              onTapUp={(id) => handlers.current.release(`stick:${id}`)}
              {...(floorTitle && view.mine ? { bomb: { label: `폭탄 ${view.mine.bombs}`, onPress: () => handlers.current.bombKey() } } : {})}
            />
          )}
          {outcome && (
            <div
              className={`fish-toast${outcome.kind === 'caught' && isLegend(outcome.fish.species) ? ' fish-toast-wrap' : ''}`}
              data-shiny={outcome.kind === 'caught' ? outcome.fish.shiny : undefined}
              aria-live="polite"
            >
              {outcome.kind === 'caught' ? (
                <>
                  {outcome.fish.shiny ? (
                    <strong className="fish-new fish-shiny-title">
                      {isMythic(outcome.fish.species) ? '신화' : '전설'}{view.dex[outcome.fish.species]?.shinyCount === 1 ? ' · 새 색상 발견!' : '의 물고기!'}
                    </strong>
                  ) : isMythic(outcome.fish.species) ? (
                    <strong className="fish-new fish-toast-mythic">
                      <ItemIcon id="mythic-badge" sprite="mythic-badge" />
                      신화의 물고기!
                    </strong>
                  ) : isLegend(outcome.fish.species) ? (
                    <strong className="fish-new fish-toast-legend">전설의 물고기!</strong>
                  ) : (
                    outcome.isNew && <strong className="fish-new">새로운 물고기!</strong>
                  )}
                  <span>
                    {fishDisplayName(speciesName(outcome.fish.species), outcome.fish.shiny)} {outcome.fish.sizeCm}cm
                    {outcome.fish.perfect ? ' · 완벽!' : ''}
                  </span>
                  {outcome.fish.locked && <span className="muted">가방에 잠가 뒀습니다</span>}
                  {outcome.buff && (() => {
                    const b = BUFFS.find((x) => x.id === outcome.buff)!
                    return <span className="fish-toast-buff">{`새 힘: ${b.name} — ${b.desc}`}</span>
                  })()}
                  {outcome.meal ? (
                    <span className="muted">자동 어분 → 어분 1개</span>
                  ) : safePrice(outcome.fish, view.buffs ?? []) !== null && <span className="fish-toast-price">{gold(safePrice(outcome.fish, view.buffs ?? [])!)}</span>}
                </>
              ) : (
                <span>{outcome.early ? '너무 일찍 챘습니다' : '놓쳤습니다'}</span>
              )}
            </div>
          )}
          {hint && !outcome && <p className={touch ? 'fish-hint fish-hint-top' : 'fish-hint'} role={sea ? 'status' : undefined}>
            {sea && phase === 'idle' ? <><kbd>{look.fps && look.locked ? '왼쪽 클릭' : 'Space'}</kbd>{action.label}</> : hint}
          </p>}
          {!menu && !outcome && <PotionTags gallery={galleryOf(view)} on={featureOn('alchemy')} top={sea ? (compact ? 76 : 22) : potionTagsTop(hudTopFor(touch, fit.scale), fit.scale)} />}
          {menu && (
            <div
              ref={panelRef}
              className="fish-dialog"
              role="dialog"
              aria-modal={sea || undefined}
              aria-labelledby="fish-panel-title"
              tabIndex={-1}
              onKeyDown={trapPanelTab}
              onPointerDownCapture={guardPanel}
              onPointerUpCapture={guardPanel}
              onClickCapture={guardPanel}
            >
              <div className="fish-panel" key={menu}>
                <div className="fish-panel-head">
                  <h3 className="fish-panel-title" id="fish-panel-title">
                    {sea && <HudIcon name={MAIN_MENUS.find(m => m === menu) ?? 'valley'} />}{panelTitle}
                  </h3>
                  {sea && menu !== 'elevator' && !(menu === 'gallery' && visit) && <span className="fv-panel-money"><HudIcon name="coin" />{gold(view.gold)}</span>}
                  <button type="button" className="btn btn-ghost btn-sm" title={touch ? undefined : '단축키 Esc'} aria-keyshortcuts="Escape" onClick={closeMenu}>
                    닫기
                  </button>
                </div>
                {menu === 'bag' && (
                  <BagPanel
                    models={sea}
                    view={view}
                    atShop={atShop}
                    busy={busy}
                    onLock={(i, l) => void lockFish(i, l)}
                    tab={bagTab}
                    onTab={setBagTab}
                    wardrobe={wardrobe}
                    onBrag={brag}
                    onDiscard={(is, fee, at) => void discard(is, fee, at)}
                    {...(featureOn('bait')
                      ? {
                          onGrind: (is: number[]) => void grind(is),
                          ...(featureOn('exhibit') ? { onDonate: (i: number) => void donate(i) } : {}),
                          ...(featureOn('alchemy') && stageB(galleryOf(view)) ? { onExtract: (is: number[]) => void extract(is) } : {}),
                        }
                      : {})}
                  />
                )}
                {menu === 'gear' && (
                  <GearPanel
                    view={view}
                    busy={busy}
                    tab={gearTab}
                    onTab={setGearTab}
                    onEquip={(ids) => void equip(ids)}
                    bait={featureOn('bait') && (
                      <EconSection
                        view={view}
                        busy={busy}
                        research={featureOn('research')}
                        selected={castBait}
                        onSelect={setCastBait}
                        onMake={makeBait}
                        onLicense={buyLicense}
                        onAutoMeal={setAutoMeal}
                      />
                    )}
                    potion={featureOn('alchemy') && <PotionSection view={view} busy={busy} onAct={(a, done) => void econAct(a, done)} />}
                  />
                )}
                {menu === 'gallery' && featureOn('exhibit') && (visit
                  ? <VisitedGallery handle={visit.owner.handle} gallery={visit.gallery} onReturn={returnToGallery} />
                  : <GalleryPanel view={view} busy={busy} onAct={(a, done) => void econAct(a, done)} />)}
                {menu === 'trash' && (
                  <BagPanel models={sea} view={view} atShop={false} busy={busy} discardAt="trash" onLock={(i, l) => void lockFish(i, l)} onDiscard={(is, fee, at) => void discard(is, fee, at)} />
                )}
                {menu === 'fridge' && (
                  <FridgePanel models={sea} view={view} busy={busy} onStore={(i) => void moveFish('store', i)} onTakeOut={(i) => void moveFish('takeOut', i)} onBuyFridge={(t) => void buyFridge(t)} />
                )}
                {menu === 'shop' && (
                  <ShopPanel
                    view={view}
                    busy={busy}
                    onSell={() => void sell()}
                    onBuy={(t) => void buyRod(t)}
                    onBuyBag={(t) => void buyBag(t)}
                    onBuyShoes={(t) => void buyShoes(t)}
                    onBuyTackle={(id) => void buyTackle(id)}
                    onSellGems={(items, seen) => void sellGems(items, seen)}
                    farm={farmOn() ? view.farm : null}
                    farmRate={farmRate}
                    now={serverNow}
                    onSellProduce={sellFarm}
                  />
                )}
                {menu === 'wardrobe' && wardrobe}
                {menu === 'fame' && (
                  <FamePanel
                    key={`${fameSlot ? JSON.stringify(fameSlot) : ''}-${hof ? 1 : 0}`}
                    boards={hof ? allBoards(hof, gameId) : null}
                    start={hof && fameSlot ? boardIndexFor(hof, gameId, fameSlot) ?? 0 : 0}
                    error={hofError}
                  />
                )}
                {menu === 'elevator' && (
                  <ElevatorPanel gameId={gameId} here={rt.map.id} canGo={(a) => opened.has(a)} onGo={takeElevator}
                    currentOwner={visit?.owner} onVisit={(owner, gallery) => takeElevator('hall2', { owner, gallery })} />
                )}
                {menu === 'boat' && (
                  <BoatPanel
                    busy={busy}
                    friends={boatFriends}
                    note={boatNote}
                    onIsland={boatIsland}
                    onMine={boatMine}
                    onFriends={() => void boatFriendList()}
                    onFriend={(p) => void visitFriend(p)}
                  />
                )}
                {menu === 'isle' && <IsleChoosePanel preview={use3D ? { renderer: liveRef, projects: view.gallery?.projects } : undefined} busy={busy} onChoose={(l) => void chooseIsle(l)} />}
                {menu === 'mineRepair' && (
                  <MineRepairPanel wood={view.isle?.mats.wood ?? 0} hasIsle={!!view.isle} busy={busy} onRepair={() => void repairMine()} />
                )}
                {menu === 'mineFloor' && view.mine && (
                  <MineFloorPanel
                    deepest={view.mine.deepest}
                    here={rt.map.id === 'mine' ? rt.floor : 'door'}
                    // 머무는 층은 입구 창에서만 이어 간다(폐광 안 엘리베이터에서는 지금 층이 그 층이다)
                    resume={rt.map.id !== 'mine' ? view.mine.here?.floor ?? null : null}
                    busy={busy}
                    onGo={(to) => void liftTo(to)}
                  />
                )}
                {menu === 'chop' && chopAt && view.isle && (
                  <ChopPanel
                    key={chopAt.id}
                    seed={chopAt.seed}
                    axe={view.isle.tools.axe}
                    wood={view.isle.mats.wood}
                    woodCap={MAT_CAP}
                    hero={chopHero()}
                    models={use3D ? { outfit: outfitOf(view), faceCode: view.faceCode } : undefined}
                    onSubmit={(log) => submitChop(chopAt.id, log)}
                    onClose={closeMenu}
                  />
                )}
                {menu === 'vault' && (vault === null && vaultLoading ? (
                  <p className="muted">금고를 불러오는 중입니다</p>
                ) : (
                  <VaultPanel view={vault} balance={view.gold} busy={busy || vaultBusy} onDonate={donateVault} onRetry={() => refreshVault()} />
                ))}
                {menu === 'farmBed' && view.farm && (
                  <FarmBedPanel key={farmBed} farm={view.farm} bed={farmBed} now={serverNow} gold={view.gold} busy={busy} onHarvest={harvestBed} onPlant={plantBed} />
                )}
                {menu === 'farmStorage' && view.farm && <FarmStoragePanel farm={view.farm} />}
                {menu === 'farmSite' && view.farm && view.isle && (
                  <FarmSitePanel farm={view.farm} mats={view.isle.mats} id={farmSite} gold={view.gold} busy={busy} onBuild={buildFarm} />
                )}
                {menu === 'farmMachine' && view.farm && (
                  <FarmMachinePanel farm={view.farm} facility={farmSite} now={serverNow} gold={view.gold} busy={busy} onRun={runFarmMachine} />
                )}
                {menu === 'farmPen' && view.farm && (
                  <FarmPenPanel farm={view.farm} facility={farmSite} now={serverNow} gold={view.gold} busy={busy} onTend={tendPen} onBuy={buyFarmAnimal} />
                )}
                {menu === 'workbench' && view.isle && !(view.isle.tools && view.isle.mats && view.isle.furniture && view.isle.decoBox && typeof view.isle.house === 'number') && (
                  <p className="muted">게임이 새 버전으로 바뀌는 중입니다. 잠시 뒤 새로고침해 주세요</p>
                )}
                {menu === 'workbench' && view.isle?.tools && view.isle.mats && view.isle.furniture && view.isle.decoBox && typeof view.isle.house === 'number' && (
                  <WorkbenchPanel
                    {...(view.seasonDex ? { seasonDex: view.seasonDex } : {})}
                    preview={use3D ? { renderer: liveRef, projects: view.gallery?.projects } : undefined}
                    isle={view.isle}
                    gold={view.gold}
                    busy={busy}
                    onCraft={(t, tier, p) => void craftTool(t, tier, p)}
                    onClear={(z, p) => void clearIsle(z, p)}
                    onBuild={(level, price) => void ownAct({ type: 'build', level, price })}
                    onMake={(id, price) => void ownAct({ type: 'makeFurn', id, price })}
                    onMakeDeco={(id, price) => void ownAct({ type: 'makeDeco', id, price })}
                    {...(vault ? { donated: vault.me.gift } : {})}
                    {...(view.mine ? { bombs: view.mine.bombs, onBomb: (n: number) => void craftBombs(n) } : {})}
                  />
                )}
                {menu === 'unlock' && unlockTarget && (
                  <UnlockPanel view={view} area={unlockTarget} busy={busy} onUnlock={() => void unlock(unlockTarget)} />
                )}
                {menu === 'valley' && <ValleyPanel view={view} now={serverNow()} farmOn={farmOn()} />}
                {menu === 'dex' && <DexPanel now={serverNow()} view={view} currentArea={rt.map.id} models={use3D} {...(featureOn('exhibit') ? { onOpenGallery: () => setMenu('gallery') } : {})} />}
                {menu === 'forecast' && <ForecastPanel now={serverNow} />}
                {menu === 'challenges' && <GoalsPanel view={view} busy={busy} now={Date.now() + rt.offset} donated={vault?.me.gift ?? 0} onReroll={(i) => void goalAct({ type: 'dailyReroll', index: i }, '과제를 바꿨습니다')} onTitle={(id) => void goalAct({ type: 'setTitle', id }, id ? '칭호를 바꿨습니다' : '칭호를 숨겼습니다')} />}
                {menu === 'map' && (
                  <MapPanel
                    view={view}
                    illustrated={sea}
                    here={mapHere(rt.map, rt.player, (a) => mapFor(a, shapeNow()))}
                    now={serverNow}
                    innerWidth={(sea ? Math.min(fit.w * fit.scale - 16, 840) : fit.w * fit.scale) - 2 * PANEL_PAD}
                    layers={mapLayers}
                    onLayers={setMapLayers}
                    online={onlinePeers}
                    names={{ selfId: userId, players: islePlayers }}
                    place={placeNow}
                  />
                )}
                {menu === 'teleport' && (
                  <TeleportPanel view={view} area={tpArea} busy={busy} onTeleport={(to) => void teleport(to)} />
                )}
              </div>
              {docked && notices && <div className="fish-notices">{notices}</div>}
              {docked && controls}
            </div>
          )}
          {!docked && (fullscreen || sea) && notices && <div className={touch ? 'fish-notices fish-notices-top' : 'fish-notices'}>{notices}</div>}
        </div>
      </div>

      {!fullscreen && !sea && notices}

      {!docked && controls}
      </ItemArt.Provider>
    </section>
  )
}
