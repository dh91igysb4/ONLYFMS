import { GearPanel } from './GearPanel.tsx'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { availableHeight, canvasScale, fitFullscreen, fitScene, Game, hudTopFor, TOUCH_HINT_BAND } from './Game.tsx'
import { ApiError, world, worldPlayers, worldVisit } from '../../lib/api.ts'
import { drawWorld, lastClockBox, releaseSceneCache } from './scene.ts'
import { releaseMinimapCache } from './minimap.ts'
import { barResult } from './minigame.ts'
import { HOOK_WINDOW_MS, MIN_FIGHT_MS, SPECIES } from './data.ts'
import { conditionsAt, SEASON_ANCHOR_MS } from './clock.ts'
import { groundShape } from '../../../valley-blockout/ground-turn.mjs'
import { BagPanel, conditionLabel, DexPanel, dexOrder } from './Menus.tsx'
import { discardFee, kstDay, newIsle, price, type Fish, type PendingView, type View } from './logic.ts'
import { newGallery } from './gallery.ts'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { ALL_AREAS_OPEN, TILE, exitAt, interactionAt, interactionNear, pierEnd, tileOf, type Facing, type MapDef, type Vec } from './map.ts'
import { VILLAGE } from './maps/village.ts'
import { HALL_ELEVATOR_ENTRY } from './maps/hall.ts'
import { HALL2_DESK, HALL2_PEDESTALS, HALL2_WINGS } from './maps/hall2.ts'
import { ISLE_FARM_DOCK, canDecorate, isleArrival, isleMap, isleZoneTiles } from './isle.ts'
import { CHOP_TREES, chopSeed, forestMap, treeOfDay } from './chop.ts'
import { branchAt } from './chopGame.ts'
import { kstDayOf } from './stats.ts'
import { FARM_ARRIVAL, FARM_BEDS, FARM_MAP, FARM_SITES } from './maps/farm.ts'
import { newFarm, type FarmState } from './farm/state.ts'
import { sellQuote } from './farm/sell.ts'
import { econRate } from '../economy.ts'
import { SPRITES } from './sprites.ts'
import { homeArrival, homeMap } from './home.ts'
import { RIVER } from './maps/river.ts'
import { FOREST } from './maps/forest.ts'
import { CAVE } from './maps/cave.ts'
import { ISLAND } from './maps/island.ts'
import { LAKE } from './maps/lake.ts'
import { DEFAULT_AREAS } from './data.ts'
import { feetBlocked } from './walk.ts'
import { teleportFee } from './teleport.ts'
import type { AreaId } from './data.ts'
import fishingCss from './fishing.css?raw'
import { WALK_SPEED, type Player } from './walk.ts'
import { resetWallet, setBalance } from '../../lib/walletStore.ts'
import { DEFAULTS, hipDegPerCount, saveSettings } from '../aim-range/sens.ts'

const SPAWN = VILLAGE.spawn
const PIER_END = pierEnd(VILLAGE)!

vi.mock('../../lib/api.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../lib/api.ts')>()
  return { ...orig, world: vi.fn(), worldVisit: vi.fn(), worldPlayers: vi.fn(async () => []) }
})
const authGate = vi.hoisted(() => ({ admin: false }))
vi.mock('../../platform/auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1', handle: 'kane', is_admin: authGate.admin } }) }))
/** 실시간 방(온라인 1단계). 가짜 방을 돌려주고 호출을 기록한다 */
const roomGate = vi.hoisted(() => ({
  joins: [] as { gameId: string; area: string; self: string; room: { tick: ReturnType<typeof import('vitest').vi.fn>; leave: ReturnType<typeof import('vitest').vi.fn>; peers: () => unknown[] } }[],
  peers: [] as unknown[],
  hidden: false,
}))
vi.mock('../../platform/world/room.ts', async () => {
  const { vi: v } = await import('vitest')
  return {
    joinWorldRoom: (gameId: string, area: string, self: string) => {
      const room = { tick: v.fn(), leave: v.fn(), peers: () => roomGate.peers, count: () => 1 }
      roomGate.joins.push({ gameId, area, self, room })
      return room
    },
  }
})
/** 게임 전체 프레즌스(온라인 2단계-1) */
const presGate = vi.hoisted(() => ({
  joins: [] as { gameId: string; self: string; listenOnly: boolean; p: { update: ReturnType<typeof import('vitest').vi.fn>; leave: ReturnType<typeof import('vitest').vi.fn> } }[],
  peers: [] as unknown[],
  subs: [] as (() => void)[],
}))
vi.mock('../../platform/world/presence.ts', async () => {
  const { vi: v } = await import('vitest')
  return {
    joinWorldPresence: (gameId: string, self: string, listenOnly: boolean) => {
      const p = {
        update: v.fn(), leave: v.fn(), peers: () => presGate.peers,
        onChange: (cb: () => void) => { presGate.subs.push(cb); return () => {} },
      }
      presGate.joins.push({ gameId, self, listenOnly, p })
      return p
    },
  }
})
/** 마을 금고(플랫폼 vault_view·vault_donate). 기본은 못 불러옴(null) */
const vaultGate = vi.hoisted(() => ({
  view: null as unknown,
  loads: 0,
  /** 있으면 loadVault가 이 함수의 약속을 돌려준다(늦게 오는 응답 시험) */
  load: null as null | (() => Promise<unknown>),
  donate: (async () => ({ ok: false, error: 'network' })) as (n: number) => Promise<unknown>,
}))
vi.mock('../../platform/vault/api.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../platform/vault/api.ts')>()
  return {
    ...orig,
    loadVault: async () => { vaultGate.loads += 1; return vaultGate.load ? vaultGate.load() : vaultGate.view },
    donate: (n: number) => vaultGate.donate(n),
  }
})
/** 지갑 다시 읽기(my_wallet). 농장 판매 금액이 어긋나면 부른다 */
const walletGate = vi.hoisted(() => ({ refresh: 0, onRefresh: null as null | (() => void) }))
vi.mock('../../platform/wallet/useWallet.ts', () => ({ refreshWallet: () => { walletGate.refresh += 1; walletGate.onRefresh?.(); return Promise.resolve() } }))
/** 기능 플래그 farm(운영 값은 꺼짐). 농장 화면 시험에서만 켠다 */
const farmGate = vi.hoisted(() => ({ on: false }))
vi.mock('./research.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./research.ts')>()
  return { ...orig, farmOn: () => farmGate.on }
})
vi.mock('../index.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../index.ts')>()
  return { ...orig, getWorld: (id: string) => { const w = orig.getWorld(id); return w && { ...w, manifest: { ...w.manifest, hidden: roomGate.hidden } } } }
})
vi.mock('./scene.ts', async (importOriginal) => ({
  drawLiveOverlay: vi.fn(), drawWorld: vi.fn(), releaseSceneCache: vi.fn(),
  galleryScene: (await importOriginal<typeof import('./scene.ts')>()).galleryScene,
  SCENE_W: 160, SCENE_H: 240, statuePlateAt: () => ({ x: 9 * 16 + 8, y: 25 * 16 }), lastClockBox: vi.fn(() => null),
}))
vi.mock('./chopArt.ts', async (orig) => ({ ...(await orig<typeof import('./chopArt.ts')>()), drawChop: vi.fn() }))
/** 명예의 전당 불러오기(플랫폼). 테스트마다 결과를 정한다 */
const fameGate = vi.hoisted(() => ({ load: null as null | ((game: string, admin: boolean) => Promise<unknown>) }))
vi.mock('../../platform/world/hallOfFame.ts', () => ({
  loadHallOfFame: vi.fn((game: string, admin: boolean) => (fameGate.load ? fameGate.load(game, admin) : Promise.resolve({ records: [], site: [] }))),
}))
/** 지역 전환 테스트가 강 맵을 없는 것처럼 만들 때 쓴다 */
const mapGate = vi.hoisted(() => ({ hideRiver: false }))
vi.mock('./maps/index.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./maps/index.ts')>()
  return { ...orig, mapFor: (area: AreaId, shape?: Parameters<typeof orig.mapFor>[1], floor?: Parameters<typeof orig.mapFor>[2]) => (mapGate.hideRiver && area === 'river' ? null : orig.mapFor(area, shape, floor)) }
})
vi.mock('./minimap.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./minimap.ts')>()
  return { ...orig, minimapUrl: vi.fn(() => 'data:mini'), spotHighlightUrl: vi.fn(() => 'data:hl'), releaseMinimapCache: vi.fn() }
})
vi.mock('./sprites.ts', async (importOriginal) => ({
  // 옷장 미리보기 합성은 실제 그림 자료(SPRITES)를 쓴다
  SPRITES: (await importOriginal<typeof import('./sprites.ts')>()).SPRITES,
  drawSpriteData: vi.fn(),
  spriteDataUrl: vi.fn((name: string, _scale: number, opts?: { silhouette?: boolean }) =>
    `data:${name}${opts?.silhouette ? ':silhouette' : ''}`),
}))
// 미니게임 결과만 테스트에서 정할 수 있게 하고 나머지는 실제 물리를 쓴다.
vi.mock('./minigame.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./minigame.ts')>()
  return { ...orig, barResult: vi.fn(orig.barResult) }
})

// jsdom의 PointerEvent는 pointerId를 빠뜨릴 수 있어 MouseEvent를 상속한 최소 폴리필을 쓴다.
class TestPointerEvent extends MouseEvent {
  pointerId: number
  pointerType: string
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init)
    this.pointerId = init.pointerId ?? 1
    this.pointerType = init.pointerType ?? ''
  }
}
const OriginalPointerEvent = window.PointerEvent
beforeAll(() => {
  ;(window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent
})
afterAll(() => {
  ;(window as unknown as { PointerEvent: unknown }).PointerEvent = OriginalPointerEvent
})

const worldMock = vi.mocked(world)
const actualMinigame = await vi.importActual<typeof import('./minigame.ts')>('./minigame.ts')

function makeView(over: Partial<View> = {}): View {
  return { gold: 1234, totalEarned: 0, rodTier: 1, bagTier: 1, areas: ['village'], bag: [], dex: {}, legends: [], tackles: [], equipped: [], challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, ...over }
}

type Body = { game: string; action: 'load' } | { game: string; action: 'act'; payload: { type: string } & Record<string, unknown> }
type Handler = (body: Body) => Promise<{ view: View; result: unknown; server_now: number }>

/** world 요청을 행동 종류별로 응답한다. 없는 종류는 실패로 둔다. */
function route(handlers: Record<string, Handler>) {
  worldMock.mockImplementation(((body: Body) => {
    const key = body.action === 'load' ? 'load' : body.payload.type
    const h = handlers[key]
    if (!h) return Promise.reject(new Error(`unexpected ${key}`))
    return h(body)
  }) as unknown as typeof world)
}
const ok = (view: View, result: unknown = null) =>
  Promise.resolve({ view, result, server_now: Date.now() })

const calls = (type: string) =>
  worldMock.mock.calls
    .map(([b]) => b as Body)
    .filter((b) => (type === 'load' ? b.action === 'load' : b.action === 'act' && b.payload.type === type))

function pending(biteDelayMs = 3000): PendingView {
  return { biteDelayMs, startedAt: Date.now(), hooked: false, species: null, sizeCm: null }
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'],
  })
  vi.setSystemTime(1_700_000_000_000)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => ({ setTransform: vi.fn() }) as unknown as CanvasRenderingContext2D,
  )
  worldMock.mockReset()
  localStorage.clear()
  vi.mocked(drawWorld).mockClear()
  vi.mocked(barResult).mockReset().mockImplementation(actualMinigame.barResult)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** 무대(.fish-stage)의 너비·높이·문서 위치와 창 높이를 정한다. 되돌리는 함수를 돌려준다. */
function stubStage({ width, height = 0, top = 0, innerH }: { width: number; height?: number; top?: number; innerH: number }) {
  const prevInnerH = window.innerHeight
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: innerH })
  const rect = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('fish-stage') ? new DOMRect(0, top, width, height) : rect.call(this)
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('fish-stage') ? width : 0
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('fish-stage') ? height : 0
  })
  return () => Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevInnerH })
}

const flush = () => act(async () => { await Promise.resolve() })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const canvas = () => screen.getByLabelText('펨타듀 밸리')
/** 행동(데스크톱 스페이스): 물가면 충전·던지기, 상점 문 앞이면 상점, 낚시 중이면 챔·감기 */
const press = () => fireEvent.keyDown(window, { key: ' ', code: 'Space' })
const release = () => fireEvent.keyUp(window, { key: ' ', code: 'Space' })
const tapCanvas = () => {
  fireEvent.pointerDown(canvas(), { pointerId: 9 })
  fireEvent.pointerUp(canvas(), { pointerId: 9 })
}
const key = (code: string, down: boolean) =>
  down ? fireEvent.keyDown(window, { code, key: code }) : fireEvent.keyUp(window, { code, key: code })

function stubLiveRenderer() {
  vi.stubGlobal('WebGL2RenderingContext', class {})
  const draw = vi.fn((..._args: Parameters<import('../../../valley-blockout/live-render.mjs').LiveRenderer['render']>) => ({
    at: (x: number, y: number) => ({ x, y }), tip: null, foot: { x: 0, y: 0 }, first: false,
  }))
  const dispose = vi.fn()
  const setGraphicsQuality = vi.fn()
  const createLiveRenderer = vi.fn(() => ({ render: draw, dispose, setGraphicsQuality }))
  vi.doMock('../../../valley-blockout/live-render.mjs', () => ({ createLiveRenderer }))
  return { draw, dispose, createLiveRenderer, setGraphicsQuality }
}

function stubMouseLock(el: HTMLCanvasElement) {
  const setLock = (target: Element | null) => {
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, value: target })
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  el.requestPointerLock = vi.fn(async () => setLock(el))
  document.exitPointerLock = vi.fn(() => setLock(null))
}

const POS_KEY = 'fishing-pos:u1'
const tileCenter = (tx: number, ty: number): Vec => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 })
type At = { pos: Vec; facing: Facing; area?: AreaId }
/** 숲 오늘의 나무(v51) 옆 칸에서 그 나무를 본다 */
function nearChop(): At & { tree: (typeof CHOP_TREES)[number] } {
  const day = kstDayOf(Date.now())
  const m = forestMap(day, [])
  for (const tree of [treeOfDay(day)]) {
    for (const [f, dx, dy] of [['up', 0, 1], ['down', 0, -1], ['left', 1, 0], ['right', -1, 0]] as const) {
      const p = tileCenter(tree.tx + dx, tree.ty + dy)
      if (!feetBlocked(m, p.x, p.y, new Set(DEFAULT_AREAS))) return { area: 'forest', pos: p, facing: f, tree }
    }
  }
  throw new Error('no chop tree with a free side')
}
/** 부두 끝에서 바다를 본다 → 낚시(pier) */
const PIER: At = { pos: tileCenter(PIER_END.tx, PIER_END.ty), facing: 'down' }
/** 모래사장 맨 아래 줄(10, 25)에서 바다를 본다 → 낚시(shore) */
const SHORE: At = { pos: tileCenter(10, 25), facing: 'down' }
/** 모래밭 한가운데, 앞도 모래 → 행동 없음 */
const SAND: At = { pos: tileCenter(5, 20), facing: 'down' }

/** 저장 위치(null이면 저장 없음 → SPAWN)를 넣고 화면을 띄운다. 기본은 부두 끝. */
async function mount(view = makeView(), at: At | null = PIER) {
  if (at) localStorage.setItem(POS_KEY, JSON.stringify(at))
  else localStorage.removeItem(POS_KEY)
  route({ load: () => ok(view) })
  const r = render(<Game gameId="fishing" />)
  await flush()
  return r
}

/** 마지막으로 그린 장면의 캐릭터 */
const lastPlayer = (): Player => {
  const call = vi.mocked(drawWorld).mock.calls.at(-1)
  if (!call) throw new Error('drawWorld was not called')
  return call[1].player
}

/** 터치 입력이 있는 기기((any-pointer: coarse))로 만든다: 조이스틱·행동 버튼이 보인다 */
function stubTouch(primaryCoarse = false) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q === '(any-pointer: coarse)' || (primaryCoarse && q === '(pointer: coarse)'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}
const actionButton = () => screen.getByTestId('fish-action')
const stick = () => screen.getByTestId('fish-stick')
const pointer = (type: 'down' | 'move' | 'up', el: Element, pointerId: number, x = 0, y = 0) => {
  const init = { pointerId, clientX: x, clientY: y }
  if (type === 'down') fireEvent.pointerDown(el, init)
  else if (type === 'move') fireEvent.pointerMove(el, init)
  else fireEvent.pointerUp(el, init)
}

/** 꾸미기 도면 편집: 캔버스의 칸 (tx, ty) 가운데를 누르고 뗀다(캔버스 css 크기 = 논리 크기로 둔다) */
const tapTile = (tx: number, ty: number, id = 7) => {
  const c = screen.getByLabelText('펨타듀 밸리') as HTMLCanvasElement
  c.getBoundingClientRect = () => ({ left: 0, top: 0, x: 0, y: 0, width: c.width, height: c.height, right: c.width, bottom: c.height, toJSON: () => ({}) }) as DOMRect
  const cam = lastScene().camera
  const x = tx * TILE + TILE / 2 - cam.x
  const y = ty * TILE + TILE / 2 - cam.y
  pointer('down', c, id, x, y)
  pointer('up', c, id, x, y)
}

/** 마을회관 자판기(상점) 앞 */
const VENDING: At = { area: 'hall', pos: tileCenter(2, 2), facing: 'left' }
/** 자판기 앞에서 스페이스로 상점을 열고, 유령 클릭 방지 시간(300ms)을 넘긴다 */
async function mountAtShop(view = makeView(), tab?: '낚싯대' | '가방·신발' | '찌') {
  const r = await mount(view, VENDING)
  press()
  release()
  await advance(300)
  if (tab) fireEvent.click(screen.getByRole('tab', { name: tab }))
  return r
}
/** 마지막으로 그린 장면의 미니게임 바 */
const lastBar = () => {
  const bar = vi.mocked(drawWorld).mock.calls.at(-1)?.[1].bar
  if (!bar) throw new Error('no bar drawn')
  return bar
}
/** 터치: 행동 버튼으로 던지고 입질까지 기다린다 */
async function touchCastToBite(view = makeView()) {
  stubTouch()
  await mount(view, PIER)
  route({
    cast: () => { const p = pending(3000); return ok({ ...view, pending: p }, p) },
    hook: () => ok(view, { species: 'anchovy', sizeCm: 10 }),
    resolve: () => new Promise(() => {}),
  })
  pointer('down', actionButton(), 2)
  await advance(300)
  pointer('up', actionButton(), 2)
  await flush()
  await advance(3100)
}

/** 던지고 cast 응답까지 받은 상태(waiting)로 만든다. */
async function castAndWait(view = makeView(), biteDelayMs = 3000) {
  await mount(view)
  // 서버가 cast를 처리한 시각이 startedAt이다
  route({ load: () => ok(view), cast: () => { const p = pending(biteDelayMs); return ok({ ...view, pending: p }, p) } })
  press()
  await advance(400)
  release()
  await flush()
}

/** 상점에서 가방 창으로 바꿔 물고기 탭 이름(칸 수)을 본다 */
const expectBagTab = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: '가방' }))
  expect(screen.getByRole('tab', { name })).toBeInTheDocument()
}

describe('fishing Game', () => {
  test('loads and shows gold and bag count', async () => {
    await mount(makeView({ gold: 12345, bag: [{ id: 901, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }] }))
    expect(worldMock).toHaveBeenCalledWith({ game: 'fishing', action: 'load' })
    expect(screen.getByText('12,345 JWD')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    expect(screen.getByRole('tab', { name: '물고기 1/20' })).toBeInTheDocument()
  })

  test('load failure shows retry and retries', async () => {
    worldMock.mockRejectedValueOnce(new ApiError('network', 0))
    render(<Game gameId="fishing" />)
    await flush()
    expect(screen.getByText('연결이 불안정합니다. 다시 시도해 주세요')).toBeInTheDocument()
    route({ load: () => ok(makeView({ gold: 7 })) })
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    await flush()
    expect(calls('load')).toHaveLength(2)
    expect(screen.getByText('7 JWD')).toBeInTheDocument()
  })

  test('press-release sends cast with power in [0,1]', async () => {
    await mount()
    const p = pending()
    route({ cast: () => ok(makeView({ pending: p }), p) })
    press()
    await advance(400)
    release()
    await flush()
    const sent = calls('cast')
    expect(sent).toHaveLength(1)
    const payload = (sent[0] as unknown as { payload: { area: string; power: number; spot: string } }).payload
    expect(payload.area).toBe('village')
    expect(payload.spot).toBe('pier') // 부두 위에서 던졌다
    expect(payload.power).toBeGreaterThanOrEqual(0)
    expect(payload.power).toBeLessThanOrEqual(1)
    expect(payload.power).toBeGreaterThan(0.3) // 400ms 모으면 게이지가 절반쯤 찬다
  })

  test('pressing before the bite sends resolve success:false', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    route({ resolve: () => ok(view, { caught: null }) })
    await advance(1000)
    press()
    release()
    await flush()
    expect(calls('hook')).toHaveLength(0)
    expect(calls('resolve')).toEqual([
      { game: 'fishing', action: 'act', payload: { type: 'resolve', success: false, perfect: false } },
    ])
  })

  test('missing the hook window sends resolve success:false', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    route({ resolve: () => ok(view, { caught: null }) })
    await advance(3000 + HOOK_WINDOW_MS - 100)
    expect(calls('resolve')).toHaveLength(0)
    await advance(300)
    expect(calls('resolve')).toEqual([
      { game: 'fishing', action: 'act', payload: { type: 'resolve', success: false, perfect: false } },
    ])
  })

  test('a won fight waits for MIN_FIGHT_MS, sends resolve success:true and shows the catch', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    route({
      hook: () => ok(view, { species: 'mackerel', sizeCm: 40 }),
      resolve: (b) => {
        const perfect = (b as unknown as { payload: { perfect: boolean } }).payload.perfect
        const fish = { id: 902, origin: 'normal' as const, species: 'mackerel', sizeCm: 40, perfect }
        return ok({ ...view, bag: [fish], dex: { mackerel: { count: 1, maxCm: 40 } } }, { caught: fish })
      },
    })
    await advance(3100)
    press()
    release()
    await flush()
    expect(calls('hook')).toHaveLength(1)
    vi.mocked(barResult).mockImplementation(() => 'caught')
    await advance(200)
    expect(calls('resolve')).toHaveLength(0) // 2초가 지나기 전에는 보내지 않는다
    await advance(MIN_FIGHT_MS)
    const sent = calls('resolve') as unknown as { payload: { success: boolean; perfect: boolean } }[]
    expect(sent).toHaveLength(1)
    expect(sent[0].payload.success).toBe(true)
    expect(screen.getByText('새로운 물고기!')).toBeInTheDocument()
    expect(screen.getByText(/고등어 40cm/)).toBeInTheDocument()
    expect(screen.getByText(`${price('mackerel', 40, sent[0].payload.perfect).toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
    await advance(1300)
    expect(screen.queryByText('새로운 물고기!')).not.toBeInTheDocument()
  })

  test('전설을 잡으면 알림에 "전설의 물고기!"와 "가방에 잠가 뒀습니다"', async () => {
    const view = makeView({ rodTier: 3 })
    await castAndWait(view, 3000)
    const fish = { id: 903, origin: 'normal' as const, species: 'grouper', sizeCm: 100, perfect: false, locked: true as const }
    route({
      hook: () => ok(view, { species: 'grouper', sizeCm: 100 }),
      resolve: () => ok({ ...view, bag: [fish], dex: { grouper: { count: 1, maxCm: 100 } }, legends: ['grouper'] }, { caught: fish }),
    })
    await advance(3100)
    press()
    release()
    await flush()
    vi.mocked(barResult).mockImplementation(() => 'caught')
    await advance(200 + MIN_FIGHT_MS)
    expect(screen.getByText('전설의 물고기!')).toBeInTheDocument()
    expect(screen.queryByText('새로운 물고기!')).not.toBeInTheDocument()
    expect(screen.getByText('가방에 잠가 뒀습니다')).toBeInTheDocument()
    // 보통 물고기(1.2초)보다 오래, 2.5초 보이고 좁은 화면에서 줄을 바꾼다
    expect(document.querySelector('.fish-toast')).toHaveClass('fish-toast-wrap')
    await advance(2000)
    expect(screen.getByText('전설의 물고기!')).toBeInTheDocument()
    await advance(600)
    expect(screen.queryByText('전설의 물고기!')).not.toBeInTheDocument()
  })

  test('이미 발견한 전설도 다른 색을 처음 잡으면 알림에 색과 이름을 표시한다', async () => {
    const view = makeView({ rodTier: 3, dex: { grouper: { count: 1, maxCm: 90 } }, legends: ['grouper'] })
    await castAndWait(view, 3000)
    const fish = { id: 903, origin: 'recatch' as const, species: 'grouper', sizeCm: 100, perfect: false, locked: true as const, shiny: true as const }
    route({
      hook: () => ok(view, { species: 'grouper', sizeCm: 100 }),
      resolve: () => ok({ ...view, bag: [fish], dex: { grouper: { count: 2, maxCm: 100, shinyCount: 1 } } }, { caught: fish }),
    })
    await advance(3100)
    press()
    release()
    await flush()
    vi.mocked(barResult).mockImplementation(() => 'caught')
    await advance(200 + MIN_FIGHT_MS)
    expect(screen.getByText(/전설 · 새 색상 발견!/)).toBeInTheDocument()
    expect(screen.getByText('색이 다른 다금바리 100cm')).toBeInTheDocument()
    expect(document.querySelector('.fish-toast')).toHaveAttribute('data-shiny', 'true')
  })

  test('모르는 어종(더 새 서버)을 잡아도 알림이 죽지 않고 가격 줄만 빠진다', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    const fish = { id: 904, origin: 'normal' as const, species: 'fish-from-the-future', sizeCm: 33, perfect: false }
    route({
      hook: () => ok(view, { species: fish.species, sizeCm: 33 }),
      resolve: () => ok({ ...view, bag: [fish], dex: { [fish.species]: { count: 1, maxCm: 33 } } }, { caught: fish }),
    })
    await advance(3100)
    press()
    release()
    await flush()
    vi.mocked(barResult).mockImplementation(() => 'caught')
    await advance(200 + MIN_FIGHT_MS)
    expect(screen.getByText(/fish-from-the-future 33cm/)).toBeInTheDocument()
    expect(document.querySelector('.fish-toast-price')).toBeNull()
  })


  test('shop: sell calls act sell and updates gold from the response', async () => {
    const view = makeView({ gold: 100, bag: [{ id: 905, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }] })
    await mountAtShop(view)
    route({ sell: () => ok({ ...view, gold: 1600, bag: [] }, { earned: 1500 }) })
    fireEvent.click(screen.getByRole('button', { name: '전부 팔기' }))
    await flush()
    expect(calls('sell')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'sell' } }])
    expect(screen.getByText('1,600 JWD')).toBeInTheDocument()
    expect(screen.getByText('1,500 JWD어치를 팔았습니다')).toBeInTheDocument()
    expectBagTab('물고기 0/20')
  })

  test('shop: sell over the site daily cap says what was sold and what actually came in (HUD = wallet)', async () => {
    const view = makeView({ gold: 100, bag: [{ id: 906, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }] })
    await mountAtShop(view)
    route({
      sell: () => Promise.resolve({ view: { ...view, gold: 1700, bag: [] }, result: { earned: 40_000 }, server_now: Date.now(), gold: 1700, gold_capped: { asked: 40_000, got: 1600 } }),
    })
    fireEvent.click(screen.getByRole('button', { name: '전부 팔기' }))
    await flush()
    expect(screen.getByText('40,000 JWD어치를 팔았습니다 · 활동 한도를 넘어 1,600 JWD만 들어왔습니다')).toBeInTheDocument()
    expect(screen.getByText('1,700 JWD')).toBeInTheDocument()
    expect(screen.queryByText(/벌었습니다/)).toBeNull()
  })

  test('가방: 물고기 칸을 누르면 lock을 보내고, 응답 뒤 잠금 표시가 바뀐다', async () => {
    const fish = { id: 907, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }
    const view = makeView({ bag: [fish] })
    await mount(view)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    route({
      lock: (b) => ok({ ...view, bag: [b.action === 'act' && b.payload.locked ? { ...fish, locked: true as const } : fish] }),
    })
    const cell = () => within(screen.getByRole('region', { name: '가방' })).getByRole('button', { name: /멸치 10cm/ })
    expect(cell()).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(cell())
    await flush()
    expect(calls('lock')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'lock', index: 0, id: 907, locked: true } }])
    expect(cell()).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(cell())
    await flush()
    expect(calls('lock')[1]).toEqual({ game: 'fishing', action: 'act', payload: { type: 'lock', index: 0, id: 907, locked: false } })
    expect(cell()).toHaveAttribute('aria-pressed', 'false')
  })

  test('상점: 오늘 판 마릿수와 지금 판매가를 보이고, 예상 금액에 마릿수 감쇠를 넣는다(v15)', async () => {
    const anchovy = { id: 908, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }
    const p = price('anchovy', 10, false)
    const { unmount } = await mountAtShop(makeView({ bag: [anchovy, anchovy], sold: { day: kstDay(Date.now()), n: 199 } }))
    expect(screen.getByText('오늘 판 물고기 199마리 · 지금 판매가 100%')).toBeInTheDocument()
    expect(screen.getByText(`팔 물고기 2마리 · 예상 ${(p + Math.round(p / 2)).toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
    unmount()
    // 어제 판 기록·옛 서버 응답(sold 없음)은 0마리
    await mountAtShop(makeView({ bag: [anchovy], sold: { day: '2000-01-01', n: 999 } }))
    expect(screen.getByText('오늘 판 물고기 0마리 · 지금 판매가 100%')).toBeInTheDocument()
  })

  test('상점: 잠긴 물고기는 마릿수·예상 금액에서 빠지고, 전부 잠겨 있으면 팔기 버튼이 꺼진다', async () => {
    const anchovy = { id: 909, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }
    const grouper = { id: 910, origin: 'normal' as const, species: 'grouper', sizeCm: 120, perfect: false, locked: true as const }
    const { unmount } = await mountAtShop(makeView({ bag: [anchovy, grouper] }))
    const value = price('anchovy', 10, false).toLocaleString('ko-KR')
    expect(screen.getByText(`팔 물고기 1마리 · 잠금 1마리 · 예상 ${value} JWD`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '전부 팔기' })).toBeEnabled()
    unmount()
    await mountAtShop(makeView({ bag: [grouper] }))
    expect(screen.getByText('팔 물고기 0마리 · 잠금 1마리 · 예상 0 JWD')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '전부 팔기' })).toBeDisabled()
  })

  test('shop: buy button disabled when gold is short; enabled and calls buyRod when enough', async () => {
    const { unmount } = await mountAtShop(makeView({ gold: 1000 }), '낚싯대')
    const rods = screen.getByRole('list', { name: '낚싯대 목록' })
    expect(within(rods).getByRole('button', { name: '구매' })).toBeDisabled()
    expect(within(rods).getByText('JWD가 부족합니다')).toBeInTheDocument()
    expect(within(rods).getAllByText('이전 단계를 먼저 사야 합니다')).toHaveLength(4)
    // 5단계(백골)는 난파선 앞바다와 유빙 바다를 연다, 6단계(용왕)는 고급 장비: 신화 말고는 없어도 모든 물고기를 낚는다
    expect(within(rods).getAllByText('난파선 앞바다(원양 어선)·유빙 바다(쇄빙선)를 열 수 있습니다')).toHaveLength(1)
    expect(within(rods).getAllByText('고급 장비 · 신화 말고는 없어도 모든 물고기를 낚습니다')).toHaveLength(1)
    unmount()

    const rich = makeView({ gold: 2000 })
    await mountAtShop(rich, '낚싯대')
    route({ buyRod: () => ok({ ...rich, gold: 500, rodTier: 2 }) })
    const buy = screen.getByRole('button', { name: '구매' })
    expect(buy).toBeEnabled()
    fireEvent.click(buy)
    await flush()
    expect(calls('buyRod')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'buyRod', tier: 2, price: 1500 } }])
    expect(screen.getByText('500 JWD')).toBeInTheDocument()
  })

  test('shop: a not_enough_gold failure on buy shows the Korean message', async () => {
    const rich = makeView({ gold: 2000 })
    await mountAtShop(rich, '낚싯대')
    route({ buyRod: () => Promise.reject(new ApiError('not_enough_gold', 400)), load: () => ok(rich) })
    fireEvent.click(screen.getByRole('button', { name: '구매' }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('JWD가 부족합니다')
  })

  test('shop shows the top-tier message when the best rod is owned', async () => {
    await mountAtShop(makeView({ rodTier: 6 }), '낚싯대')
    expect(screen.getByText('최고 단계입니다')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '구매' })).not.toBeInTheDocument()
  })

  test('도감: 잡은 일반 어종 칸에 등급 이름이 수·최대 길이 앞에 붙는다', async () => {
    await mount(makeView({ dex: { anchovy: { count: 3, maxCm: 14 } } }))
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    const dex = screen.getByRole('region', { name: '도감' })
    expect(within(dex).getByText('흔함 · 3마리 · 최대 14cm')).toBeInTheDocument()
  })

  test('dex shows silhouettes for undiscovered species and names for discovered', async () => {
    await mount(makeView({ dex: { anchovy: { count: 3, maxCm: 14 } } }))
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    const dex = screen.getByRole('region', { name: '도감' })
    const village = SPECIES.filter((s) => s.area === 'village').length
    expect(within(dex).getByText('멸치')).toBeInTheDocument()
    expect(within(dex).queryByText('망둥어')).not.toBeInTheDocument()
    expect(within(dex).getAllByText('???')).toHaveLength(village - 1)
    const imgs = within(dex).getAllByRole('img') as HTMLImageElement[]
    expect(imgs.filter((i) => i.src.endsWith(':silhouette'))).toHaveLength(village - 1)
    expect(imgs.some((i) => i.src === 'data:fish-anchovy')).toBe(true)
  })

  test('dex has a tab per area with species, opens on the current area, and filters by tab', async () => {
    const entry = VILLAGE.exits[0].entry
    await mount(makeView(), { area: 'river', pos: tileCenter(entry.tx, entry.ty), facing: 'up' })
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    const dex = screen.getByRole('region', { name: '도감' })
    const tabs = within(dex).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['바닷가 마을 0/19', '마을 강 0/12', '숲 0/19', '산 호수 0/13', '동굴 0/16', '섬 0/19', '갯벌 0/19', '늪지 0/17', '산정 호수 0/20', '난파선 앞바다 0/21', '안개 계곡 0/13', '등대 갯바위 0/14', '유빙 바다 0/13'])
    expect(within(dex).getByRole('tab', { name: /마을 강/ })).toHaveAttribute('aria-selected', 'true')
    expect(within(dex).getAllByText('???')).toHaveLength(12)
    fireEvent.click(within(dex).getByRole('tab', { name: /숲/ }))
    expect(within(dex).getByRole('tab', { name: /숲/ })).toHaveAttribute('aria-selected', 'true')
    expect(within(dex).getByRole('tab', { name: /마을 강/ })).toHaveAttribute('aria-selected', 'false')
    expect(within(dex).getAllByText('???')).toHaveLength(19)
  })

  test('dex shows per-area counts and the overall n/215 on top; caught names only on their tab', async () => {
    await mount(makeView({ dex: { anchovy: { count: 1, maxCm: 10 }, 'pale-chub': { count: 2, maxCm: 12 } } }))
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    const dex = screen.getByRole('region', { name: '도감' })
    expect(within(dex).getByText('2/215종')).toBeInTheDocument()
    expect(within(dex).getByRole('tab', { name: /바닷가 마을/ })).toHaveTextContent('1/19')
    expect(within(dex).getByRole('tab', { name: /마을 강/ })).toHaveTextContent('1/12')
    expect(within(dex).getByText('멸치')).toBeInTheDocument()
    expect(within(dex).queryByText('피라미')).not.toBeInTheDocument()
    fireEvent.click(within(dex).getByRole('tab', { name: /마을 강/ }))
    expect(within(dex).getByText('피라미')).toBeInTheDocument()
    expect(within(dex).queryByText('멸치')).not.toBeInTheDocument()
  })

  test('dex: 13 tabs in AREAS order, new spot names shown for caught species', async () => {
    await mount(makeView({ dex: { 'bat-catfish': { count: 1, maxCm: 50 }, lionfish: { count: 1, maxCm: 30 }, 'rainbow-trout': { count: 1, maxCm: 40 } } }))
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    const dex = screen.getByRole('region', { name: '도감' })
    expect(within(dex).getAllByRole('tab')).toHaveLength(13)
    fireEvent.click(within(dex).getByRole('tab', { name: /동굴/ }))
    expect(within(dex).getByText('수정 웅덩이 · 사계절')).toBeInTheDocument()
    fireEvent.click(within(dex).getByRole('tab', { name: /섬/ }))
    expect(within(dex).getByText('석호 · 사계절 · 20~5시')).toBeInTheDocument()
    fireEvent.click(within(dex).getByRole('tab', { name: /산 호수/ }))
    expect(within(dex).getByText('사계절')).toBeInTheDocument()
  })

  test('dex marks an uncaught legend slot with a border but keeps its name hidden', async () => {
    await mount(makeView())
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    const dex = screen.getByRole('region', { name: '도감' })
    expect(within(dex).queryByText('다금바리')).not.toBeInTheDocument()
    expect(within(dex).queryByText('전설')).not.toBeInTheDocument()
    expect(dex.querySelectorAll('.fish-dex-item-legend')).toHaveLength(1)
    expect(dex.querySelectorAll('.fish-dex-item-legend')[0]).toHaveTextContent('???')
  })

  test('도감 전설 테두리는 항상 보이고 발견한 뒤 연구 낚시로 다시 잡는 방법을 안내한다', async () => {
    const { unmount } = await mount(makeView())
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    let dex = screen.getByRole('region', { name: '도감' })
    expect(dex.querySelectorAll('.fish-dex-item-legend')[0]).toHaveTextContent('미발견')
    unmount()

    await mount(makeView({ dex: { grouper: { count: 1, maxCm: 90 } }, legends: ['grouper'] }))
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    dex = screen.getByRole('region', { name: '도감' })
    const items = dex.querySelectorAll('.fish-dex-item-legend')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('다금바리')
    expect(items[0]).toHaveTextContent('다른 색 미발견 · 연구 낚시로 다시 도전')
  })

  test('가방 전설 칸은 테두리 표시와 이름에 "전설"', async () => {
    const view = makeView({ bag: [{ id: 911, origin: 'normal' as const, species: 'grouper', sizeCm: 100, perfect: false, locked: true }, { id: 912, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }] })
    await mount(view)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    const bag = screen.getByRole('region', { name: '가방' })
    const legend = within(bag).getByRole('button', { name: /^전설 다금바리 100cm/ })
    expect(legend).toHaveClass('fish-cell-legend')
    expect(within(bag).getByRole('button', { name: /^멸치 10cm/ })).not.toHaveClass('fish-cell-legend')
  })

  test('bag_full on cast tells the player to go and sell at the shop, with no open-shop button', async () => {
    await mount()
    route({ cast: () => Promise.reject(new ApiError('bag_full', 400)) })
    press()
    await advance(200)
    release()
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('상점에 가서 팔아 주세요')
    expect(screen.queryByRole('button', { name: /상점/ })).not.toBeInTheDocument()
  })

  test('no_pending on resolve reloads and returns to idle without an error screen', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    const reloaded = makeView({ gold: 999 })
    route({ resolve: () => Promise.reject(new ApiError('no_pending', 400)), load: () => ok(reloaded) })
    await advance(500)
    press()
    release()
    await flush()
    await flush()
    expect(calls('load')).toHaveLength(2)
    expect(screen.getByText('999 JWD')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
    // idle로 돌아와 다시 던질 수 있다
    const p = pending()
    route({ cast: () => ok({ ...reloaded, pending: p }, p) })
    press()
    await advance(300)
    release()
    await flush()
    expect(calls('cast')).toHaveLength(2)
  })

  test('network error on resolve reloads', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    route({ resolve: () => Promise.reject(new ApiError('network', 0)), load: () => ok(makeView({ gold: 42 })) })
    await advance(500)
    press()
    release()
    await flush()
    await flush()
    expect(calls('load')).toHaveLength(2)
    expect(screen.getByText('42 JWD')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
  })

  test('input is ignored while a request is in flight', async () => {
    await mount()
    route({ cast: () => new Promise(() => {}) })
    press()
    await advance(300)
    release()
    await flush()
    press()
    await advance(300)
    release()
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    fireEvent.keyUp(window, { key: ' ', code: 'Space' })
    await flush()
    expect(calls('cast')).toHaveLength(1)
  })

  test('input is ignored while a resolve request is in flight', async () => {
    await castAndWait(makeView(), 3000)
    route({ resolve: () => new Promise(() => {}) })
    await advance(500)
    press()
    release()
    await flush()
    press()
    release()
    await flush()
    expect(calls('resolve')).toHaveLength(1)
  })

  test('space key casts like a press', async () => {
    await mount()
    const p = pending()
    route({ cast: () => ok(makeView({ pending: p }), p) })
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    await advance(300)
    fireEvent.keyUp(window, { key: ' ', code: 'Space' })
    await flush()
    expect(calls('cast')).toHaveLength(1)
  })

  test('canvas input is ignored while a menu is open; menus are disabled while fighting', async () => {
    const view = makeView()
    await mount(view)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    press()
    await advance(300)
    release()
    fireEvent.pointerDown(canvas(), { pointerId: 9 })
    await advance(300)
    fireEvent.pointerUp(canvas(), { pointerId: 9 })
    await flush()
    expect(calls('cast')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))

    route({
      cast: () => { const p = pending(); return ok({ ...view, pending: p }, p) },
      hook: () => ok(view, { species: 'anchovy', sizeCm: 10 }),
    })
    press()
    await advance(300)
    release()
    await flush()
    await advance(3100)
    press()
    release()
    await flush()
    expect(screen.getByRole('button', { name: '가방' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '도감' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '지도' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '전체화면' })).toBeDisabled()
    // 낚시 중에는 M 키도 지도를 열지 않는다
    fireEvent.keyDown(window, { code: 'KeyM', key: 'm' })
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
  })

  test('canvas size uses the height left below the stage, not a fixed allowance', async () => {
    const restore = stubStage({ width: 688, top: 191, innerH: 650 })
    try {
      await mount()
      // 남은 높이 650 - 191 - 8 = 451 → fitScene(688, 451) = 1배, 320×451
      expect(canvas().style.width).toBe('320px')
      expect(canvas().style.height).toBe('451px')
    } finally {
      restore()
    }
  })

  test('the canvas backing store is fitScene w×h times the scale and the scene is drawn at w×h', async () => {
    // 폰: 무대 너비 390, 남은 높이 650 - 82 - 8 = 560
    const restore = stubStage({ width: 390, top: 82, innerH: 650 })
    try {
      await mount()
      const fit = fitScene(390, 560)
      expect(fit).toEqual({ scale: 2, w: 195, h: 280 })
      const c = canvas() as HTMLCanvasElement
      // 화면 해상도로 그린다(돌려 보는 땅이 화면 픽셀로 보이게). 장면은 논리 크기 w×h
      expect(c.width).toBe(fit.w * fit.scale)
      expect(c.height).toBe(fit.h * fit.scale)
      expect(c.style.width).toBe(`${fit.w * fit.scale}px`)
      expect(c.style.height).toBe(`${fit.h * fit.scale}px`)
      await advance(100)
      const last = vi.mocked(drawWorld).mock.calls.at(-1)
      expect(last?.[2]).toEqual({ w: fit.w, h: fit.h })
    } finally {
      restore()
    }
  })

  test('fullscreen toggle covers the page, locks scroll, and Escape leaves', async () => {
    document.documentElement.style.overflow = 'auto'
    const { container } = await mount()
    const root = container.querySelector('.fish') as HTMLElement
    const toggle = screen.getByRole('button', { name: '전체화면' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(root).not.toHaveClass('fish-full')

    fireEvent.click(toggle)
    expect(root).toHaveClass('fish-full')
    expect(document.documentElement.style.overflow).toBe('hidden')
    const exit = screen.getByRole('button', { name: '나가기' })
    expect(exit).toHaveAttribute('aria-pressed', 'true')

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(root).not.toHaveClass('fish-full')
    expect(document.documentElement.style.overflow).toBe('auto')
    expect(screen.getByRole('button', { name: '전체화면' })).toHaveAttribute('aria-pressed', 'false')

    // 나가기 버튼으로도 나간다
    fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
    fireEvent.click(screen.getByRole('button', { name: '나가기' }))
    expect(root).not.toHaveClass('fish-full')
    document.documentElement.style.overflow = ''
  })

  test('Escape with a menu open closes the menu but keeps fullscreen; menus open inside the overlay', async () => {
    const { container } = await mount(makeView(), VENDING)
    const root = container.querySelector('.fish') as HTMLElement
    fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
    press() // 자판기 앞: 떼면 상점이 열린다
    release()
    const shop = screen.getByRole('region', { name: '상점' })
    expect(root.contains(shop)).toBe(true)
    await advance(300)
    // 첫 Esc는 창만 닫는다(전체화면은 그대로), 다음 Esc가 전체화면을 나간다
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(root).toHaveClass('fish-full')
    expect(screen.queryByRole('region', { name: '상점' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '닫기' })).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(root).not.toHaveClass('fish-full')
  })

  test('unmounting in fullscreen restores page scroll', async () => {
    const { unmount } = await mount()
    fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
    expect(document.documentElement.style.overflow).toBe('hidden')
    unmount()
    expect(document.documentElement.style.overflow).toBe('')
  })

  test('in fullscreen the canvas fits the canvas area box', async () => {
    const restore = stubStage({ width: 390, height: 700, top: 82, innerH: 650 })
    try {
      await mount()
      expect((canvas() as HTMLCanvasElement).height).toBe(560) // 보통: 남은 높이 560(논리 280 × 2)
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      const fit = fitFullscreen(390, 700)
      expect(fit).toEqual({ scale: 2, w: 195, h: 350 })
      const c = canvas() as HTMLCanvasElement
      expect([c.width, c.height]).toEqual([fit.w * fit.scale, fit.h * fit.scale])
      expect(c.style.height).toBe('700px')
      fireEvent.keyDown(window, { key: 'Escape' })
      expect((canvas() as HTMLCanvasElement).height).toBe(560)
    } finally {
      restore()
    }
  })

  test('uses element fullscreen when available and leaves when the browser exits it', async () => {
    let fsEl: Element | null = null
    const request = vi.fn(function (this: Element) {
      fsEl = this
      return Promise.resolve()
    })
    const exitFs = vi.fn(() => {
      fsEl = null
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: request })
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fsEl })
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFs })
    try {
      const { container, unmount } = await mount()
      const root = container.querySelector('.fish') as HTMLElement
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      await flush() // 요청이 끝난다
      expect(request).toHaveBeenCalledTimes(1)
      expect(request.mock.contexts[0]).toBe(root)
      act(() => { document.dispatchEvent(new Event('fullscreenchange')) }) // 들어감 알림: 그대로
      expect(root).toHaveClass('fish-full')

      // Esc·뒤로 가기로 브라우저가 전체화면을 끝냄
      fsEl = null
      act(() => { document.dispatchEvent(new Event('fullscreenchange')) })
      expect(root).not.toHaveClass('fish-full')
      expect(document.documentElement.style.overflow).toBe('')

      // 버튼으로 나가면 브라우저 전체화면도 끝낸다
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      fireEvent.click(screen.getByRole('button', { name: '나가기' }))
      expect(exitFs).toHaveBeenCalledTimes(1)

      // 전체화면 중 페이지를 떠나도 끝낸다
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      unmount()
      expect(exitFs).toHaveBeenCalledTimes(2)
      expect(fsEl).toBeNull()
    } finally {
      delete (HTMLElement.prototype as { requestFullscreen?: unknown }).requestFullscreen
      delete (document as { fullscreenElement?: unknown }).fullscreenElement
      delete (document as { exitFullscreen?: unknown }).exitFullscreen
    }
  })

  test('a rejected element fullscreen request still shows the overlay', async () => {
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      value: () => Promise.reject(new Error('denied')),
    })
    try {
      const { container } = await mount()
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      await flush()
      expect(container.querySelector('.fish')).toHaveClass('fish-full')
    } finally {
      delete (HTMLElement.prototype as { requestFullscreen?: unknown }).requestFullscreen
    }
  })

  test('the toggle gives focus back to the game so Space does not press it', async () => {
    const { container } = await mount()
    const root = container.querySelector('.fish') as HTMLElement
    const toggle = screen.getByRole('button', { name: '전체화면' })
    toggle.focus()
    fireEvent.click(toggle)
    const exit = screen.getByRole('button', { name: '나가기' })
    expect(document.activeElement).not.toBe(exit)
    expect(document.activeElement).toBe(root)
    exit.focus()
    fireEvent.click(exit)
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: '전체화면' }))
    expect(document.activeElement).toBe(root)
  })

  test('in fullscreen notices sit over the canvas area and do not resize the canvas', async () => {
    const restore = stubStage({ width: 390, height: 700, top: 82, innerH: 650 })
    try {
      const { container } = await mount()
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      const c = canvas() as HTMLCanvasElement
      const before = [c.width, c.height]
      route({ cast: () => Promise.reject(new ApiError('bag_full', 400)) })
      press()
      await advance(200)
      release()
      await flush()
      const note = screen.getByText(/상점에 가서 팔아 주세요/)
      const stage = container.querySelector('.fish-stage') as HTMLElement
      expect(stage.contains(note)).toBe(true)
      expect([c.width, c.height]).toEqual(before)
      // 보통 화면에서는 예전처럼 무대 아래
      fireEvent.keyDown(window, { key: 'Escape' })
      const again = screen.getByText(/상점에 가서 팔아 주세요/)
      expect(stage.contains(again)).toBe(false)
    } finally {
      restore()
    }
  })

  test('leaving before the element fullscreen request settles exits native fullscreen when it does', async () => {
    let fsEl: Element | null = null
    let resolveRequest: () => void = () => {}
    const request = vi.fn(function (this: Element) {
      const el = this
      return new Promise<void>((res) => {
        resolveRequest = () => {
          fsEl = el
          document.dispatchEvent(new Event('fullscreenchange'))
          res()
        }
      })
    })
    const exitFs = vi.fn(() => {
      fsEl = null
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: request })
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fsEl })
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFs })
    try {
      const { container } = await mount()
      const root = container.querySelector('.fish') as HTMLElement
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      // 요청이 아직 끝나지 않았을 때 오는 알림(전체화면 요소 없음)으로는 나가지 않는다
      act(() => { document.dispatchEvent(new Event('fullscreenchange')) })
      expect(root).toHaveClass('fish-full')
      fireEvent.click(screen.getByRole('button', { name: '나가기' }))
      expect(root).not.toHaveClass('fish-full')
      expect(exitFs).not.toHaveBeenCalled()
      await act(async () => {
        resolveRequest()
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(exitFs).toHaveBeenCalledTimes(1)
      expect(fsEl).toBeNull()
      expect(root).not.toHaveClass('fish-full')
    } finally {
      delete (HTMLElement.prototype as { requestFullscreen?: unknown }).requestFullscreen
      delete (document as { fullscreenElement?: unknown }).fullscreenElement
      delete (document as { exitFullscreen?: unknown }).exitFullscreen
    }
  })

  test.each([
    { width: 1280, primaryCoarse: false, initial: 'high', next: 'low' },
    { width: 390, primaryCoarse: true, initial: 'low', next: 'high' },
  ] as const)('3D 그래픽 품질은 기본 포인터에 따라 시작하고 $initial → $next 전환을 즉시 적용해 다시 입장해도 유지한다', async ({ width, primaryCoarse, initial, next }) => {
    stubTouch(primaryCoarse)
    const { createLiveRenderer, setGraphicsQuality, dispose } = stubLiveRenderer()
    const restore = stubStage({ width, innerH: 960 })
    const tray = () => screen.getByRole('button', { name: '소통·화면' })
    const openQuality = () => {
      if (width === 390) fireEvent.click(tray())
      const menu = screen.getByRole('group', { name: '소통·화면' })
      return within(within(menu).getByRole('group', { name: '그래픽 품질' }))
    }
    const label = { high: '높음', low: '낮음' }
    try {
      const first = await mount()
      await vi.dynamicImportSettled()
      await advance(50)
      expect(createLiveRenderer).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), initial)
      const quality = openQuality()
      expect(quality.getByRole('button', { name: label[initial], pressed: true })).toBeInTheDocument()
      fireEvent.click(quality.getByRole('button', { name: label[next], pressed: false }))
      await advance(50)
      expect(setGraphicsQuality).toHaveBeenLastCalledWith(next)
      expect(createLiveRenderer).toHaveBeenCalledOnce()
      expect(dispose).not.toHaveBeenCalled()
      expect(localStorage.getItem('fishing.graphicsQuality')).toBe(next)
      if (width === 390) expect(tray()).toHaveAttribute('aria-expanded', 'false')
      const changed = openQuality()
      expect(changed.getByRole('button', { name: label[initial], pressed: false })).toBeInTheDocument()
      expect(changed.getByRole('button', { name: label[next], pressed: true })).toBeInTheDocument()
      first.unmount()
      expect(dispose).toHaveBeenCalledOnce()

      const second = await mount()
      await vi.dynamicImportSettled()
      await advance(50)
      expect(createLiveRenderer).toHaveBeenLastCalledWith(expect.any(HTMLCanvasElement), next)
      expect(openQuality().getByRole('button', { name: label[next], pressed: true })).toBeInTheDocument()
      second.unmount()
    } finally {
      restore()
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('3D 화면을 끌면 수평·수직으로 돌고 입질을 기다리며 둘러봐도 챔으로 처리하지 않는다', async () => {
    const { draw } = stubLiveRenderer()
    try {
      const view = makeView()
      await mount(view)
      await vi.dynamicImportSettled()
      await advance(50)
      const drag = (pointerType: string) => {
        const data = { pointerId: 5, pointerType, clientX: 240, clientY: 180 }
        fireEvent.pointerDown(canvas(), data)
        const end = { ...data, clientX: 341, clientY: 241 }
        fireEvent.pointerMove(canvas(), end)
        fireEvent.pointerUp(canvas(), end)
      }
      const frame = () => draw.mock.calls.at(-1)!
      drag('mouse')
      await advance(50)
      expect(frame()[0].rot?.deg).toBeCloseTo(360 - 360 * 101 / 590)
      expect(frame()[2]?.pitch).toBeGreaterThan(.81)
      expect(frame()[0].player.pos).toEqual(PIER.pos)
      expect(calls('cast')).toHaveLength(0)
      route({ cast: () => { const p = pending(3000); return ok({ ...view, pending: p }, p) } })
      press()
      await advance(300)
      release()
      await flush()
      drag('touch')
      await advance(50)
      expect(frame()[0].rot?.deg).toBeCloseTo(360 - 360 * 202 / 590)
      expect(frame()[0].phase).toBe('waiting')
      expect(calls('resolve')).toHaveLength(0)
      expect(calls('hook')).toHaveLength(0)
    } finally {
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test.each([
    ['gorge', 16, 9], ['cape', 23, 22], ['floe', 24, 19],
  ] as const)('%s에서 터치 시점 전환·1인칭 회전과 행동 방향·굴곡 보정 이동을 함께 쓴다', async (area, tx, ty) => {
    vi.setSystemTime(SEASON_ANCHOR_MS + 9 * 60_000)
    stubTouch()
    const { draw } = stubLiveRenderer()
    const restore = stubStage({ width: 390, innerH: 844 })
    try {
      await mount(makeView({ areas: [...DEFAULT_AREAS, 'gorge', 'cape', 'floe'], rodTier: 5 }), { area, pos: tileCenter(tx, ty), facing: 'down' })
      await vi.dynamicImportSettled()
      await advance(50)
      const frame = () => draw.mock.calls.at(-1)!
      const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
      expect(frame()[0].map.id).toBe(area)
      click('소통·화면')
      click('1인칭')
      await advance(50)
      expect(frame()[2]?.first).toBe(true)
      expect(frame()[0].rot?.deg).toBeCloseTo(180)
      if (area === 'cape') {
        expect(screen.getByText('밀물')).toBeInTheDocument()
        expect(actionButton()).toHaveTextContent('물때')
      }
      click('소통·화면')
      click('시점 오른쪽으로 돌리기')
      await advance(50)
      expect(frame()[0].rot?.deg).toBeCloseTo(135)
      key('KeyX', true)
      key('KeyX', false)
      await advance(50)
      expect(frame()[0].rot?.deg).toBeCloseTo(90)
      expect(frame()[0].player.facing).toBe('left')
      if (area === 'cape') expect(actionButton()).not.toHaveTextContent('물때')
      const shape = groundShape(area)!
      const world = ({ x, y }: Vec) => shape.point(x / TILE, y / TILE)
      const [x, z] = world(frame()[0].player.pos)
      key('KeyW', true)
      await advance(80)
      key('KeyW', false)
      const [nextX, nextZ] = world(frame()[0].player.pos)
      expect(nextX).toBeLessThan(x - .1)
      expect(Math.abs(nextZ - z)).toBeLessThan(.02)
    } finally {
      restore()
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('1인칭에서 마우스로 시선을 돌린 뒤 옆·뒤로 걸어도 시선이 유지된다. 가방·채팅·Esc는 마우스를 놓는다', async () => {
    const { draw } = stubLiveRenderer()
    try {
      const r = await mount(makeView(), SAND)
      await vi.dynamicImportSettled()
      await advance(50)
      const el = canvas() as HTMLCanvasElement
      stubMouseLock(el)
      const key = (code: string) => fireEvent.keyDown(window, { code })
      const esc = () => fireEvent.keyDown(window, { key: 'Escape' })
      const frame = () => draw.mock.calls.at(-1)!
      key('KeyF')
      await advance(50)
      expect(document.pointerLockElement).toBe(el)
      expect(frame()[2]?.first).toBe(true)
      expect(frame()[0].rot?.deg).toBeCloseTo(180)
      const motion = new MouseEvent('mousemove', { bubbles: true })
      // 기본 공통 감도(에임 훈련장 설정)에서 90°를 돌리는 카운트. 세로는 옛 기준(0.0026 rad × 100)과 같은 각
      const rad = hipDegPerCount(DEFAULTS) * Math.PI / 180
      Object.defineProperties(motion, { movementX: { value: Math.PI / 2 / rad }, movementY: { value: .26 / rad } })
      fireEvent(el, motion)
      await advance(50)
      expect(frame()[0].rot?.deg).toBeCloseTo(90)
      expect(frame()[2]?.pitch).toBeCloseTo(Math.PI / 15 + .26)
      for (const [code, dx, dy] of [['KeyD', 0, -1], ['KeyA', 0, 1], ['KeyS', 1, 0], ['KeyW', -1, 0]] as const) {
        const start = frame()[0].player.pos
        key(code)
        await advance(70)
        fireEvent.keyUp(window, { code })
        const { pos, facing } = frame()[0].player
        expect((pos.x - start.x) * dx + (pos.y - start.y) * dy).toBeGreaterThan(1)
        expect(facing).toBe('left')
        expect(frame()[0].rot?.deg).toBeCloseTo(90)
      }
      key('KeyE')
      expect(document.pointerLockElement).toBeNull()
      esc()
      const recapture = () => {
        fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'mouse' })
        fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'mouse' })
      }
      recapture()
      expect(document.pointerLockElement).toBe(el)
      key('KeyT')
      expect(document.pointerLockElement).toBeNull()
      expect(screen.getByRole('textbox')).toHaveFocus()
      esc()
      recapture()
      esc()
      expect(document.pointerLockElement).toBeNull()
      expect(r.container.querySelector('.fv-reticle')).toBeInTheDocument()
      key('KeyF')
      await advance(50)
      expect(frame()[2]?.first).toBe(false)
      expect(frame()[0].rot?.deg).toBe(0)
      r.unmount()
    } finally {
      Reflect.deleteProperty(document, 'pointerLockElement')
      Reflect.deleteProperty(document, 'exitPointerLock')
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('1인칭 마우스 감도는 에임 훈련장·골키퍼와 같은 공통 감도 설정을 쓰고, 오른쪽은 오른쪽 그대로 돈다', async () => {
    const { draw } = stubLiveRenderer()
    try {
      // 오버워치 감도 5: 카운트당 0.033°. 설정 화면이 저장하는 형식 그대로 넣는다
      const settings = { ...DEFAULTS, game: 'ow' as const, sens: 5 }
      saveSettings(settings)
      const r = await mount(makeView(), SAND)
      await vi.dynamicImportSettled()
      await advance(50)
      const el = canvas() as HTMLCanvasElement
      stubMouseLock(el)
      const frame = () => draw.mock.calls.at(-1)!
      fireEvent.keyDown(window, { code: 'KeyF' })
      await advance(50)
      expect(document.pointerLockElement).toBe(el)
      expect(frame()[0].rot?.deg).toBeCloseTo(180)
      expect(screen.queryByLabelText('마우스 감도')).toBeNull()
      const motion = new MouseEvent('mousemove', { bubbles: true })
      // 90° = 90 / 0.033 카운트. 기본 설정 시험과 같은 쪽(180° → 90°)으로 돈다
      Object.defineProperties(motion, { movementX: { value: 90 / hipDegPerCount(settings) }, movementY: { value: 0 } })
      fireEvent(el, motion)
      await advance(50)
      expect(frame()[0].rot?.deg).toBeCloseTo(90)
      r.unmount()
    } finally {
      localStorage.removeItem('onlyfms:aim-range')
      Reflect.deleteProperty(document, 'pointerLockElement')
      Reflect.deleteProperty(document, 'exitPointerLock')
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('1인칭에서 고정 해제는 던지기를 취소하고 다시 고정한 뒤 왼쪽 버튼을 뗄 때 한 번만 던진다', async () => {
    stubLiveRenderer()
    try {
      const view = makeView()
      await mount(view, PIER)
      await vi.dynamicImportSettled()
      await advance(50)
      route({ cast: () => { const p = pending(3000); return ok({ ...view, pending: p }, p) } })
      const el = canvas() as HTMLCanvasElement
      stubMouseLock(el)
      fireEvent.keyDown(window, { code: 'KeyF' })
      fireEvent.mouseDown(el, { button: 0 })
      await advance(300)
      expect(el.closest('.fish')).toHaveAttribute('data-phase', 'charging')
      act(() => document.exitPointerLock())
      fireEvent.mouseUp(el, { button: 0 })
      expect(el.closest('.fish')).toHaveAttribute('data-phase', 'idle')
      expect(calls('cast')).toHaveLength(0)
      fireEvent.pointerDown(el, { pointerType: 'mouse' })
      fireEvent.pointerUp(el, { pointerType: 'mouse' })
      expect(el.closest('.fish')).toHaveAttribute('data-phase', 'idle')
      expect(document.pointerLockElement).toBe(el)
      fireEvent.mouseDown(el, { button: 0 })
      await advance(300)
      fireEvent.mouseUp(el, { button: 0 })
      await flush()
      expect(calls('cast')).toHaveLength(1)
      expect(el.closest('.fish')).toHaveAttribute('data-phase', 'waiting')
      act(() => document.exitPointerLock())
    } finally {
      Reflect.deleteProperty(document, 'pointerLockElement')
      Reflect.deleteProperty(document, 'exitPointerLock')
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('HUD 시계(날씨 칸)를 누르면 일기예보 창, 다른 자리를 누르면 열리지 않는다', async () => {
    await mount(makeView())
    vi.mocked(lastClockBox).mockReturnValue({ x: 100, y: 0, w: 40, h: 12 })
    try {
      tapCanvas() // jsdom 캔버스 크기 0: 누른 자리는 논리 (0, 0)이라 시계 밖
      await flush()
      expect(screen.queryByRole('region', { name: '일기예보' })).toBeNull()
      vi.mocked(lastClockBox).mockReturnValue({ x: 0, y: 0, w: 40, h: 12 })
      tapCanvas()
      await flush()
      const panel = screen.getByRole('region', { name: '일기예보' })
      expect(within(panel).getByTestId('fish-forecast-now')).toHaveTextContent(/지금 .+ · \d+분 남음/)
      expect(calls('cast')).toHaveLength(0)
    } finally {
      vi.mocked(lastClockBox).mockReturnValue(null)
    }
  })
  test('canvas taps hook during a bite but do not cast from idle', async () => {
    const view = makeView()
    await mount(view)
    tapCanvas()
    await advance(300)
    expect(calls('cast')).toHaveLength(0)
    route({
      cast: () => { const p = pending(); return ok({ ...view, pending: p }, p) },
      hook: () => ok(view, { species: 'anchovy', sizeCm: 10 }),
    })
    press()
    await advance(300)
    release()
    await flush()
    await advance(3100)
    tapCanvas()
    await flush()
    expect(calls('hook')).toHaveLength(1)
  })
  test('dex shows spawn conditions only for caught species, legend mark, and n/215', async () => {
    await mount(makeView({ dex: { pufferfish: { count: 1, maxCm: 20 }, grouper: { count: 1, maxCm: 90 } }, legends: ['grouper'] }))
    fireEvent.click(screen.getByRole('button', { name: '도감' }))
    const dex = screen.getByRole('region', { name: '도감' })
    expect(within(dex).getByText('2/215종')).toBeInTheDocument()
    expect(within(dex).getByText('여름 · 맑음')).toBeInTheDocument()
    expect(within(dex).getByText('부두 · 겨울')).toBeInTheDocument()
    expect(within(dex).getByText('전설')).toBeInTheDocument()
    expect(within(dex).queryByText('봄 · 가을')).not.toBeInTheDocument() // 못 잡은 멸치
    expect(within(dex).getAllByText('???')).toHaveLength(17) // 마을 19종 중 못 잡은 17종
  })

  test('server_now가 기기 시각과 같으면 cond는 conditionsAt(Date.now())', async () => {
    await mount()
    await advance(100)
    expect(vi.mocked(drawWorld).mock.calls.at(-1)?.[1].cond).toEqual(conditionsAt(Date.now()))
  })

  test('cond follows server_now: 3h-ahead response gives conditionsAt(Date.now() + 3h)', async () => {
    const H3 = 3 * 3_600_000
    localStorage.setItem(POS_KEY, JSON.stringify(PIER))
    worldMock.mockImplementation((() =>
      Promise.resolve({ view: makeView(), result: null, server_now: Date.now() + H3 })) as unknown as typeof world)
    render(<Game gameId="fishing" />)
    await flush()
    await advance(100)
    const call = vi.mocked(drawWorld).mock.calls.at(-1)
    expect(call?.[1].cond).toEqual(conditionsAt(Date.now() + H3))
  })
})

describe('conditionLabel', () => {
  const sp = (id: string) => SPECIES.find((s) => s.id === id)!
  test('formats season, hours, weather and legend spot', () => {
    expect(conditionLabel(sp('pufferfish'))).toBe('여름 · 맑음')
    expect(conditionLabel(sp('conger'))).toBe('봄 · 가을 · 16~2시 · 비·눈')
    expect(conditionLabel(sp('rainbow-marlin'))).toBe('바다 · 사계절 · 무지개')
    expect(conditionLabel(sp('oarfish'))).toBe('심해 · 사계절 · 궂은 날')
    expect(conditionLabel(sp('sunfish'))).toBe('난파선 · 사계절 · 맑은 날')
    expect(conditionLabel(sp('goby'))).toBe('사계절')
    expect(conditionLabel(sp('grouper'))).toBe('부두 · 겨울')
  })
  test('spots가 있는 어종은 전설이 아니어도 자리를 앞에 붙이고, 없으면 붙이지 않는다', () => {
    expect(conditionLabel(sp('stream-minnow'))).toBe('폭포 · 사계절')
    expect(conditionLabel(sp('snakehead'))).toBe('연못 · 여름 · 가을 · 20~5시')
    expect(conditionLabel(sp('catfish'))).toBe('봄 · 여름 · 가을 · 비·눈')
    expect(conditionLabel(sp('pale-chub'))).toBe('사계절')
  })
  test('legend spot comes from spots: shore → 해안, unknown id stays as is', () => {
    const grouper = sp('grouper')
    expect(conditionLabel({ ...grouper, spots: ['shore'] })).toBe('해안 · 겨울')
    expect(conditionLabel({ ...grouper, spots: ['zzz'] })).toBe('zzz · 겨울')
  })
})

describe('fishing Game: walking and interaction', () => {
  test('turned away from the vending machine the touch action still reads 상점, and pressing turns to it first', async () => {
    stubTouch()
    const away = (['up', 'right', 'down', 'left'] as const).find((f) => interactionAt(VILLAGE, VENDING.pos, f, ALL_AREAS_OPEN) === null)!
    await mount(makeView(), { ...VENDING, facing: away })
    await advance(50)
    expect(actionButton()).toHaveTextContent('상점')
    pointer('down', actionButton(), 2)
    pointer('up', actionButton(), 2)
    expect(screen.getByRole('region', { name: '상점' })).toBeInTheDocument()
    await advance(50)
    expect(lastScene().player.facing).not.toBe(away) // 옆·뒤 대상 쪽으로 돌아섰다
  })

  test('at the vending machine the touch action reads 상점; the shop opens on release, not on press', async () => {
    stubTouch()
    await mount(makeView(), VENDING)
    expect(actionButton()).toHaveTextContent('상점')
    expect(actionButton()).toHaveAttribute('aria-disabled', 'false')
    const btn = actionButton()
    pointer('down', btn, 2)
    expect(screen.queryByRole('region', { name: '상점' })).not.toBeInTheDocument()
    pointer('up', btn, 2)
    expect(screen.getByRole('region', { name: '상점' })).toBeInTheDocument()
    // 메뉴가 열린 동안 조작은 숨는다
    expect(screen.queryByTestId('fish-action')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '전부 팔기' })).toBeInTheDocument()
  })

  test('Space opens the shop on keyup, not keydown', async () => {
    await mount(makeView(), VENDING)
    press()
    expect(screen.queryByRole('region', { name: '상점' })).not.toBeInTheDocument()
    release()
    expect(screen.getByRole('region', { name: '상점' })).toBeInTheDocument()
  })

  test('a click landing on a shop button within 300ms of opening does nothing (no ghost click)', async () => {
    stubTouch()
    const rich = makeView({ bag: [{ id: 917, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }] })
    await mount(rich, VENDING)
    route({ sell: () => ok({ ...rich, gold: 5, bag: [] }) })
    pointer('down', actionButton(), 2)
    pointer('up', actionButton(), 2)
    const sell = () => fireEvent.click(screen.getByRole('button', { name: '전부 팔기' }))
    sell()
    await advance(250)
    sell()
    await flush()
    expect(calls('sell')).toHaveLength(0)
    await advance(60)
    sell()
    await flush()
    expect(calls('sell')).toHaveLength(1)
  })

  test('releasing the shop action after walking away from the door does not open the shop', async () => {
    await mount(makeView(), null)
    press()
    key('ArrowRight', true)
    await advance(500)
    key('ArrowRight', false)
    release()
    expect(screen.queryByRole('region', { name: '상점' })).not.toBeInTheDocument()
  })

  test('touch: a press on the joystick during a bite hooks like a canvas press', async () => {
    await touchCastToBite()
    expect(calls('hook')).toHaveLength(0)
    pointer('down', stick(), 5, 100, 100)
    await flush()
    expect(calls('hook')).toHaveLength(1)
  })

  test('touch: holding the joystick during a fight reels, and it does not walk', async () => {
    await touchCastToBite()
    pointer('down', stick(), 5, 100, 100) // 챔
    await flush()
    pointer('move', stick(), 5, 140, 100)
    await advance(100)
    expect(lastBar().barVel).toBeGreaterThan(0)
    expect(lastPlayer().pos).toEqual(PIER.pos)
    pointer('up', stick(), 5, 140, 100)
    await advance(100)
    expect(lastBar().barVel).toBeLessThan(0)
  })

  test('fight: lifting another finger does not release the bar while the action button is held', async () => {
    await touchCastToBite()
    pointer('down', actionButton(), 2) // 챔, 계속 누르고 있다
    await flush()
    await advance(50)
    fireEvent.pointerDown(canvas(), { pointerId: 9 })
    fireEvent.pointerUp(canvas(), { pointerId: 9 })
    await advance(100)
    expect(lastBar().barVel).toBeGreaterThan(0)
    pointer('up', actionButton(), 2)
    await advance(100)
    expect(lastBar().barVel).toBeLessThan(0)
  })

  test('a lost pointer capture on the joystick stops walking; on the action button it ends the press', async () => {
    stubTouch()
    const view = makeView()
    const p = pending()
    const { unmount } = await mount(view, SAND)
    pointer('down', stick(), 1, 100, 100)
    pointer('move', stick(), 1, 160, 100)
    await advance(200)
    expect(lastPlayer().moving).toBe(true)
    fireEvent(stick(), new TestPointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 }))
    await advance(50)
    const stopped = lastPlayer().pos
    await advance(200)
    expect(lastPlayer().pos).toEqual(stopped)
    unmount()

    await mount(view, SHORE)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    pointer('down', actionButton(), 2)
    await advance(300)
    fireEvent(actionButton(), new TestPointerEvent('lostpointercapture', { bubbles: true, pointerId: 2 }))
    await flush()
    expect(calls('cast')).toHaveLength(1)
  })

  test('the joystick knob is drawn from where the finger first touched', async () => {
    stubTouch()
    await mount(makeView(), SAND)
    const knob = stick().querySelector('.fish-stick-knob') as HTMLElement
    pointer('down', stick(), 1, 30, 70) // 받침 왼쪽 위 (jsdom 상자는 0,0)
    expect(knob.style.left).toBe('30px')
    expect(knob.style.top).toBe('70px')
    pointer('move', stick(), 1, 50, 70)
    expect(knob.style.left).toBe('50px')
    pointer('move', stick(), 1, 130, 70) // 반지름(36) 넘게 밀면 손잡이는 반지름에서 멈춘다
    expect(knob.style.left).toBe('66px')
    pointer('up', stick(), 1, 130, 70)
    expect(knob.style.left).toBe('')
  })

  test('at the pier end the action reads 낚시 and a cast sends spot pier; on the sand shore spot shore', async () => {
    stubTouch()
    const view = makeView()
    const p = pending()
    const { unmount } = await mount(view, PIER)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    expect(actionButton()).toHaveTextContent('낚시')
    expect(actionButton()).toHaveAttribute('aria-disabled', 'false')
    pointer('down', actionButton(), 2)
    await advance(300)
    pointer('up', actionButton(), 2)
    await flush()
    expect((calls('cast')[0] as unknown as { payload: { spot: string } }).payload.spot).toBe('pier')
    unmount()

    await mount(view, SHORE)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    expect(actionButton()).toHaveTextContent('낚시')
    pointer('down', actionButton(), 2)
    await advance(300)
    pointer('up', actionButton(), 2)
    await flush()
    expect((calls('cast')[1] as unknown as { payload: { spot: string } }).payload.spot).toBe('shore')
  })

  test('the action button is disabled where there is neither water nor the shop door', async () => {
    stubTouch()
    await mount(makeView(), SAND)
    expect(actionButton()).toHaveTextContent('낚시')
    // disabled 속성 대신 aria-disabled: 눌렀다 뗀 알림이 늘 온다
    expect(actionButton()).toHaveAttribute('aria-disabled', 'true')
    expect(actionButton()).not.toHaveAttribute('disabled')
  })

  test('the bottom row has bag, gear, dex, challenges, map, talk, emote and fullscreen but no shop; the bag says where to sell', async () => {
    const { container } = await mount()
    const menu = container.querySelector('.fish-bottom .fish-menu') as HTMLElement
    // 주 메뉴(가방·채비·밸리·지도·과제·도감, 단축키 글자는 이름에서 빠진다) + 보조(말·이모트·전체화면)
    expect(within(within(menu).getByRole('group', { name: '메뉴' })).getAllByRole('button').map((b) => b.getAttribute('aria-keyshortcuts'))).toEqual(['E', 'C', 'V', 'M', 'G', 'Q'])
    expect(within(menu).getAllByRole('button').map((b) => b.textContent?.replace(/^[A-Z]/, ''))).toEqual(['가방', '채비', '밸리', '지도', '과제', '도감', '말', '이모트', '전체화면'])
    for (const name of ['가방', '채비', '밸리', '지도', '과제', '도감']) expect(within(menu).getByRole('button', { name })).toBeInTheDocument()
    // 밸리 단추·V 키 = 내 밸리 창
    fireEvent.keyDown(window, { code: 'KeyV', key: 'v' })
    expect(screen.getByRole('region', { name: '내 밸리' })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: '내 밸리' })).not.toBeInTheDocument()
    // 채비 단추·C 키 = 찌·미끼·포션 창(한글 입력에서도 같은 자리의 키)
    fireEvent.keyDown(window, { code: 'KeyC', key: 'ㅊ' })
    const gear = screen.getByRole('region', { name: '채비' })
    expect(within(gear).getAllByRole('tab').map((t) => t.textContent)).toEqual(['찌', '미끼', '포션'])
    fireEvent.keyDown(window, { code: 'KeyC', key: 'c' })
    expect(screen.queryByRole('region', { name: '채비' })).not.toBeInTheDocument()
    // 보조 단추는 묶음으로 나뉜다
    expect(within(within(menu).getByRole('group', { name: '소통' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['말', '이모트'])
    expect(within(within(menu).getByRole('group', { name: '화면' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['전체화면'])
    // 아래 줄 앞쪽은 도구 칸 넷. 물고기 칸 수는 가방 창의 물고기 탭에 있다
    const tools = within(container.querySelector('.fish-bottom') as HTMLElement).getByRole('group', { name: '도구' })
    expect(within(tools).getAllByRole('button')).toHaveLength(4)
    expect(menu.querySelector('.fish-bag-num')).toBeNull()
    expect(screen.queryByRole('button', { name: '상점' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    expect(within(screen.getByRole('region', { name: '가방' })).getByText('마을회관 상점에서 팔 수 있습니다')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '물고기 0/20' })).toBeInTheDocument()
  })

  test('the bag panel has no sell hint when standing at the shop', async () => {
    await mount(makeView(), VENDING)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    expect(screen.queryByText('마을회관 상점에서 팔 수 있습니다')).not.toBeInTheDocument()
  })

  test('터치에서는 시계를 안내 줄 아래(hudTopFor)에, 데스크톱은 맨 위(0)에 그린다', async () => {
    const { unmount } = await mount()
    await advance(50)
    expect(vi.mocked(drawWorld).mock.calls.at(-1)?.[1].hudTop).toBe(0)
    unmount()
    stubTouch()
    await mount()
    await advance(50)
    const call = vi.mocked(drawWorld).mock.calls.at(-1)
    const scale = parseInt((canvas() as HTMLCanvasElement).style.width) / (canvas() as HTMLCanvasElement).width
    expect(call?.[1].hudTop).toBe(hudTopFor(true, scale))
    expect(call?.[1].hudTop).toBeGreaterThan(0)
  })

  test('켜진 포션은 캔버스 위 꼬리표로 남은 분과 함께 보이고, 없으면 꼬리표가 없다', async () => {
    const { unmount } = await mount(makeView({ gallery: { ...newGallery(), potions: { luck: 540_000 } } }))
    expect(screen.getByRole('list', { name: '켜진 포션' })).toHaveTextContent('행운 9분')
    unmount()
    await mount()
    expect(screen.queryByRole('list', { name: '켜진 포션' })).not.toBeInTheDocument()
  })

  test('desktop hides the touch controls; 안내 줄은 앞에 할 수 있는 일이 있을 때만(걷기 안내 없음)', async () => {
    await mount()
    expect(screen.queryByTestId('fish-action')).not.toBeInTheDocument()
    expect(screen.queryByTestId('fish-stick')).not.toBeInTheDocument()
    expect(screen.getByText('스페이스로 낚시')).toBeInTheDocument()
    cleanup()
    await mount(makeView(), SAND)
    expect(screen.queryByText(/스페이스로|방향키/)).toBeNull()
  })

  test('desktop: arrow keys and WASD walk the character', async () => {
    const { unmount } = await mount(makeView(), PIER)
    await advance(50)
    expect(lastPlayer().pos).toEqual(PIER.pos)
    key('ArrowUp', true)
    await advance(500)
    const up = lastPlayer()
    expect(up.pos.x).toBe(PIER.pos.x)
    expect(up.pos.y).toBeLessThan(PIER.pos.y - 20) // 48px/s × 0.5s ≈ 24px
    expect(up.facing).toBe('up')
    expect(up.moving).toBe(true)
    key('ArrowUp', false)
    await advance(50)
    expect(lastPlayer().moving).toBe(false)
    unmount()

    await mount(makeView(), SAND)
    key('KeyD', true)
    await advance(500)
    expect(lastPlayer().pos.x).toBeGreaterThan(SAND.pos.x + 20)
    expect(lastPlayer().facing).toBe('right')
  })

  test('the camera follows the rounded player position', async () => {
    // 홀수 폭(195)에서 반올림하지 않은 x(392.6)로 재면 295, 반올림한 x(393)로 재면 296
    const restore = stubStage({ width: 390, top: 82, innerH: 650 })
    try {
      await mount(makeView(), { pos: { x: 392.6, y: 328 }, facing: 'down' })
      await advance(50)
      const call = vi.mocked(drawWorld).mock.calls.at(-1)
      expect(call?.[2]).toEqual({ w: 195, h: 280 })
      expect(call?.[1].camera).toEqual({ x: 296, y: 188 })
    } finally {
      restore()
    }
  })

  test('stopping saves the position, and unmounting saves it too', async () => {
    const { unmount } = await mount(makeView(), PIER)
    key('ArrowUp', true)
    await advance(300)
    key('ArrowUp', false)
    await advance(50)
    const stopped = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as At
    expect(stopped.pos).toEqual(lastPlayer().pos)
    expect(stopped.pos.y).toBeLessThan(PIER.pos.y)
    expect(stopped.facing).toBe('up')

    key('ArrowUp', true)
    await advance(200)
    const walking = lastPlayer().pos
    expect(walking.y).toBeLessThan(stopped.pos.y)
    unmount()
    expect((JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as At).pos).toEqual(walking)
  })

  test('an unusable saved position starts at the spawn spot', async () => {
    stubTouch()
    await mount(makeView(), { pos: tileCenter(10, 30), facing: 'down' }) // 바다 한가운데
    await advance(50)
    expect(lastPlayer().pos).toEqual(SPAWN.pos)
    expect(lastPlayer().facing).toBe(SPAWN.facing)
    // 회관 문 아래 칸: 앞이 길이라 할 일이 없다(상점은 회관 안 자판기)
    expect(actionButton()).toHaveTextContent('낚시')
    expect(actionButton()).toHaveAttribute('aria-disabled', 'true')
  })

  test('losing window focus or opening a menu clears held movement keys', async () => {
    await mount(makeView(), PIER)
    key('ArrowUp', true)
    await advance(200)
    act(() => { window.dispatchEvent(new Event('blur')) })
    await advance(50)
    const afterBlur = lastPlayer().pos
    await advance(300)
    expect(lastPlayer().pos).toEqual(afterBlur)

    key('ArrowUp', true)
    await advance(100)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    await advance(50)
    const afterMenu = lastPlayer().pos
    await advance(300)
    expect(lastPlayer().pos).toEqual(afterMenu)
  })

  test('touch: the joystick walks the character and letting go stops it', async () => {
    stubTouch()
    await mount(makeView(), SAND)
    pointer('down', stick(), 1, 100, 100)
    pointer('move', stick(), 1, 160, 100)
    await advance(500)
    const moved = lastPlayer()
    expect(moved.pos.x).toBeGreaterThan(SAND.pos.x + 20)
    expect(moved.facing).toBe('right')
    pointer('up', stick(), 1, 160, 100)
    await advance(50)
    const stopped = lastPlayer().pos
    await advance(300)
    expect(lastPlayer().pos).toEqual(stopped)
    expect(lastPlayer().moving).toBe(false)
  })

  test('while charging, joystick input moves nothing and does not turn the character', async () => {
    stubTouch()
    const view = makeView()
    const p = pending()
    await mount(view, SHORE)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    pointer('down', actionButton(), 2)
    pointer('down', stick(), 1, 100, 100)
    pointer('move', stick(), 1, 40, 100) // 왼쪽으로 끝까지
    await advance(400)
    expect(lastPlayer().pos).toEqual(SHORE.pos)
    expect(lastPlayer().facing).toBe('down')
    pointer('up', actionButton(), 2)
    await flush()
    expect((calls('cast')[0] as unknown as { payload: { spot: string } }).payload.spot).toBe('shore')
  })

  test('two fingers: action down/up does not cut the joystick, and lifting the joystick does not cut a charge', async () => {
    stubTouch()
    const view = makeView()
    const p = pending()
    const { unmount } = await mount(view, SAND)
    // 걷는 중 다른 손가락으로 (비활성) 행동 버튼을 눌렀다 뗀다 → 계속 걷는다
    pointer('down', stick(), 1, 100, 100)
    pointer('move', stick(), 1, 160, 100)
    await advance(200)
    const x1 = lastPlayer().pos.x
    expect(x1).toBeGreaterThan(SAND.pos.x)
    pointer('down', actionButton(), 2)
    pointer('up', actionButton(), 2)
    await advance(200)
    expect(lastPlayer().pos.x).toBeGreaterThan(x1 + 5)
    expect(lastPlayer().moving).toBe(true)
    unmount()

    // 물가에서 행동 버튼으로 충전하는 동안 조이스틱 손가락을 떼도 충전은 이어진다
    await mount(view, SHORE)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    pointer('down', actionButton(), 2)
    pointer('down', stick(), 1, 100, 100)
    pointer('move', stick(), 1, 100, 140)
    await advance(200)
    pointer('up', stick(), 1, 100, 140)
    await advance(200)
    expect(calls('cast')).toHaveLength(0)
    expect(screen.getByText('떼면 던집니다')).toBeInTheDocument()
    pointer('up', actionButton(), 2)
    await flush()
    const sent = calls('cast') as unknown as { payload: { power: number; spot: string } }[]
    expect(sent).toHaveLength(1)
    expect(sent[0].payload.power).toBeGreaterThan(0.3) // 400ms 내내 모았다
  })

  test('touch fullscreen: notices sit at the top, let presses through, and the action button still works', async () => {
    stubTouch()
    const restore = stubStage({ width: 390, height: 700, top: 82, innerH: 650 })
    try {
      const view = makeView()
      const { container } = await mount(view, PIER)
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      route({ cast: () => Promise.reject(new ApiError('bag_full', 400)) })
      pointer('down', actionButton(), 2)
      await advance(200)
      pointer('up', actionButton(), 2)
      await flush()
      const layer = container.querySelector('.fish-notices') as HTMLElement
      expect(layer).toHaveTextContent('상점에 가서 팔아 주세요')
      // 조작이 있는 아래쪽이 아니라 위쪽에 뜬다
      expect(layer).toHaveClass('fish-notices-top')
      // 알림 층은 누르기를 받지 않는다(알림 안의 버튼만 받는다)
      const rule = (sel: string) => fishingCss.match(new RegExp(`(^|\\n)${sel.replace(/[.*]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[2] ?? ''
      expect(rule('.fish-notices')).toMatch(/pointer-events:\s*none/)
      expect(rule('.fish-notices-top')).toMatch(/top:\s*8px/)
      expect(rule('.fish-notices-top')).toMatch(/bottom:\s*auto/)
      expect(rule('.fish-notices button')).toMatch(/pointer-events:\s*auto/)
      // 알림이 떠 있어도 행동 버튼은 누르기를 받는다
      const p = pending()
      route({ cast: () => ok({ ...view, pending: p }, p) })
      pointer('down', actionButton(), 3)
      expect(screen.getByText('떼면 던집니다')).toBeInTheDocument()
      await advance(200)
      pointer('up', actionButton(), 3)
      await flush()
      expect(calls('cast')).toHaveLength(2)
    } finally {
      restore()
    }
  })

  test('desktop fullscreen notices stay at the bottom of the canvas', async () => {
    const restore = stubStage({ width: 390, height: 700, top: 82, innerH: 650 })
    try {
      const { container } = await mount()
      fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
      route({ cast: () => Promise.reject(new ApiError('bag_full', 400)) })
      press()
      await advance(200)
      release()
      await flush()
      const layer = container.querySelector('.fish-notices') as HTMLElement
      expect(layer).toHaveTextContent('상점에 가서 팔아 주세요')
      expect(layer).not.toHaveClass('fish-notices-top')
    } finally {
      restore()
    }
  })

  test('losing focus while charging returns to idle and never casts (Space and the touch button)', async () => {
    const view = makeView()
    const p = pending()
    const { unmount } = await mount(view, PIER)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    press()
    await advance(300)
    expect(screen.getByText('떼면 던집니다')).toBeInTheDocument()
    act(() => { window.dispatchEvent(new Event('blur')) })
    await advance(50)
    expect(screen.queryByText('떼면 던집니다')).not.toBeInTheDocument()
    expect(vi.mocked(drawWorld).mock.calls.at(-1)?.[1].phase).toBe('idle')
    release()
    await flush()
    expect(calls('cast')).toHaveLength(0)
    unmount()

    stubTouch()
    await mount(view, PIER)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    pointer('down', actionButton(), 2)
    await advance(300)
    expect(screen.getByText('떼면 던집니다')).toBeInTheDocument()
    act(() => { window.dispatchEvent(new Event('blur')) })
    await flush()
    expect(screen.queryByText('떼면 던집니다')).not.toBeInTheDocument()
    expect(actionButton()).not.toHaveClass('fish-action-on')
    pointer('up', actionButton(), 2)
    await flush()
    expect(calls('cast')).toHaveLength(0)
  })

  test('the page being hidden while charging also returns to idle without casting', async () => {
    const view = makeView()
    const p = pending()
    await mount(view, PIER)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    press()
    await advance(300)
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    vis.mockReturnValue('visible')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await advance(50)
    expect(vi.mocked(drawWorld).mock.calls.at(-1)?.[1].phase).toBe('idle')
    release()
    await flush()
    expect(calls('cast')).toHaveLength(0)
  })

  test('after losing focus with Space held, the fight bar is not pulled up without input', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    route({ hook: () => ok(view, { species: 'anchovy', sizeCm: 10 }), resolve: () => new Promise(() => {}) })
    await advance(3100)
    press() // 챔, 스페이스를 계속 누르고 있다
    await flush()
    await advance(100)
    expect(lastBar().barVel).toBeGreaterThan(0)
    // 창이 초점을 잃어 keyup이 오지 않는다
    act(() => { window.dispatchEvent(new Event('blur')) })
    await advance(150)
    expect(lastBar().barVel).toBeLessThan(0)
  })

  test('a stale place press (release lost) does not swallow the next cast release at the water', async () => {
    const view = makeView()
    const p = pending()
    await mount(view, { pos: tileCenter(2, 20), facing: 'left' }) // 갯벌 통나무 더미(잠긴 문) 앞
    press() // 문 행동을 눌렀지만 뗀 알림을 잃었다 (창 초점은 그대로)
    // 아래로 곧장 내려가 (2, 23) 물가에서 바다를 본다
    key('ArrowDown', true)
    await advance(Math.round((3 * TILE * 1000) / WALK_SPEED) + 600)
    key('ArrowDown', false)
    await advance(50)
    expect(Math.floor(lastPlayer().pos.y / TILE)).toBe(23)
    expect(lastPlayer().facing).toBe('down')
    route({ cast: () => ok({ ...view, pending: p }, p) })
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    await advance(300)
    release()
    await flush()
    expect(calls('cast')).toHaveLength(1)
    expect(screen.queryByRole('region', { name: /통나무|갯벌/ })).not.toBeInTheDocument()
  })

  test('a lost pointer capture on the canvas releases its press', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    route({ hook: () => ok(view, { species: 'anchovy', sizeCm: 10 }), resolve: () => new Promise(() => {}) })
    await advance(3100)
    fireEvent.pointerDown(canvas(), { pointerId: 9 }) // 챔, 계속 누른다
    await flush()
    await advance(100)
    expect(lastBar().barVel).toBeGreaterThan(0)
    fireEvent(canvas(), new TestPointerEvent('lostpointercapture', { bubbles: true, pointerId: 9 }))
    await advance(150)
    expect(lastBar().barVel).toBeLessThan(0)
  })

  test('touch: a press on the disabled action button does nothing, but its release is still handled', async () => {
    stubTouch()
    const view = makeView()
    const p = pending()
    await mount(view, SAND)
    route({ cast: () => ok({ ...view, pending: p }, p) })
    pointer('down', actionButton(), 2)
    expect(actionButton()).not.toHaveClass('fish-action-on')
    pointer('up', actionButton(), 2)
    await flush()
    expect(calls('cast')).toHaveLength(0)
  })

  test('touch: a joystick touch that starts while the catch is shown walks once the phase is idle, without lifting', async () => {
    stubTouch()
    const view = makeView()
    await mount(view, PIER)
    route({
      cast: () => { const p = pending(3000); return ok({ ...view, pending: p }, p) },
      hook: () => ok(view, { species: 'mackerel', sizeCm: 40 }),
      resolve: () => {
        const fish = { id: 913, origin: 'normal' as const, species: 'mackerel', sizeCm: 40, perfect: false }
        return ok({ ...view, bag: [fish], dex: { mackerel: { count: 1, maxCm: 40 } } }, { caught: fish })
      },
    })
    pointer('down', actionButton(), 2)
    await advance(300)
    pointer('up', actionButton(), 2)
    await flush()
    await advance(3100)
    pointer('down', actionButton(), 2) // 챔
    pointer('up', actionButton(), 2)
    await flush()
    vi.mocked(barResult).mockImplementation(() => 'caught')
    await advance(MIN_FIGHT_MS + 200)
    expect(screen.getByText(/고등어 40cm/)).toBeInTheDocument()
    vi.mocked(barResult).mockImplementation(actualMinigame.barResult)
    // 결과가 떠 있는 동안 조이스틱을 위로 밀고 있다
    pointer('down', stick(), 5, 100, 100)
    pointer('move', stick(), 5, 100, 40)
    await advance(300)
    expect(lastPlayer().pos).toEqual(PIER.pos)
    await advance(1200) // 결과가 닫히고 대기로 돌아온다
    expect(screen.queryByText(/고등어 40cm/)).not.toBeInTheDocument()
    await advance(300)
    expect(lastPlayer().pos.y).toBeLessThan(PIER.pos.y - 5)
    expect(calls('resolve')).toHaveLength(1)
  })

  test('touch: a joystick tap while waiting for a bite sends nothing', async () => {
    stubTouch()
    const view = makeView()
    await mount(view, PIER)
    route({
      cast: () => { const p = pending(3000); return ok({ ...view, pending: p }, p) },
      resolve: () => ok(view, { caught: null }),
    })
    pointer('down', actionButton(), 2)
    await advance(300)
    pointer('up', actionButton(), 2)
    await flush()
    await advance(1000)
    expect(screen.getByText('입질을 기다리는 중…')).toBeInTheDocument()
    pointer('down', stick(), 5, 100, 100)
    await advance(100)
    pointer('up', stick(), 5, 100, 100)
    await flush()
    expect(calls('resolve')).toHaveLength(0)
    expect(calls('hook')).toHaveLength(0)
    expect(screen.getByText('입질을 기다리는 중…')).toBeInTheDocument()
  })

  test('panel: Tab and Shift+Tab cycle inside the open panel', async () => {
    await mount(makeView())
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    const panel = screen.getByRole('dialog')
    const items = [...panel.querySelectorAll<HTMLElement>('button, [href], input, select, textarea')].filter((el) => !el.hasAttribute('disabled'))
    const [first, last] = [items[0], items[items.length - 1]]
    // 창 자체에 초점이 있을 때 Shift+Tab → 마지막, 마지막에서 Tab → 첫 번째(닫기)
    fireEvent.keyDown(panel, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    fireEvent.keyDown(last, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    expect(first).toHaveAccessibleName('닫기')
  })

  test('desktop: the bag or dex button moves focus into the panel (inside the game), the close button returns it to the game so Space casts', async () => {
    const view = makeView()
    const { container } = await mount(view, PIER)
    const root = container.querySelector('.fish') as HTMLElement
    for (const name of ['가방', '도감']) {
      const btn = screen.getByRole('button', { name })
      btn.focus()
      fireEvent.click(btn)
      expect(document.activeElement).toBe(screen.getByRole('dialog'))
      expect(root.contains(document.activeElement)).toBe(true)
      const close = screen.getByRole('button', { name: '닫기' })
      close.focus()
      fireEvent.click(close)
      expect(document.activeElement).toBe(root)
    }
    const p = pending()
    route({ cast: () => ok({ ...view, pending: p }, p) })
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: ' ', code: 'Space' })
    await advance(300)
    fireEvent.keyUp(document.activeElement as HTMLElement, { key: ' ', code: 'Space' })
    await flush()
    expect(calls('cast')).toHaveLength(1)
  })

  test('shop: a bag upgrade is buyable with exactly enough gold and sends buyBag', async () => {
    const view = makeView({ gold: 800 })
    await mountAtShop(view, '가방·신발')
    route({ buyBag: () => ok({ ...view, gold: 0, bagTier: 2 }) })
    const bags = screen.getByRole('list', { name: '가방 목록' })
    const buy = within(bags).getByRole('button', { name: '30칸 가방 구매' })
    expect(buy).toBeEnabled()
    expect(within(bags).getByText('800 JWD')).toBeInTheDocument()
    fireEvent.click(buy)
    await flush()
    expect(calls('buyBag')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'buyBag', tier: 2, price: 800 } }])
    expectBagTab('물고기 0/30')
  })

  test('shop: 신발 4종(이름·가격·속도), shoesTier 없는 응답은 기본 장화 사용 중, 딱 맞는 골드로 운동화를 사면 buyShoes', async () => {
    const view = makeView({ gold: 1000 })
    await mountAtShop(view, '가방·신발')
    route({ buyShoes: () => ok({ ...view, gold: 0, shoesTier: 2 }) })
    const shoes = screen.getByRole('list', { name: '신발 목록' })
    for (const t of ['기본 장화', '운동화', '러닝화', '재원이의 군화']) expect(within(shoes).getByText(t)).toBeInTheDocument()
    expect(within(shoes).getByText('걷기 ×1.25')).toBeInTheDocument()
    expect(within(shoes).getByText('30,000 JWD')).toBeInTheDocument()
    expect(within(shoes).getByText('사용 중')).toBeInTheDocument()
    const buy = within(shoes).getByRole('button', { name: '운동화 구매' })
    expect(buy).toBeEnabled()
    expect(within(shoes).queryByRole('button', { name: '러닝화 구매' })).not.toBeInTheDocument()
    fireEvent.click(buy)
    await flush()
    expect(calls('buyShoes')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'buyShoes', tier: 2, price: 1000 } }])
  })

  test('shop: 신발은 1 JWD 모자라면 꺼지고, 최고 단계면 그렇게 알린다', async () => {
    const { unmount } = await mountAtShop(makeView({ gold: 999 }), '가방·신발')
    expect(within(screen.getByRole('list', { name: '신발 목록' })).getByRole('button', { name: '운동화 구매' })).toBeDisabled()
    unmount()
    await mountAtShop(makeView({ gold: 0, shoesTier: 4 }), '가방·신발')
    expect(screen.getByText('신발은 최고 단계입니다')).toBeInTheDocument()
  })

  test('shop: a bag upgrade is disabled one gold short, and the top bag says so', async () => {
    const { unmount } = await mountAtShop(makeView({ gold: 799 }), '가방·신발')
    const bags = screen.getByRole('list', { name: '가방 목록' })
    expect(within(bags).getByRole('button', { name: '30칸 가방 구매' })).toBeDisabled()
    expect(within(bags).getByText('JWD가 부족합니다')).toBeInTheDocument()
    unmount()

    await mountAtShop(makeView({ gold: 99999, bagTier: 5, rodTier: 1 }), '가방·신발')
    const top = screen.getByRole('list', { name: '가방 목록' })
    expect(within(top).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('최고 단계입니다')).toBeInTheDocument()
    expectBagTab('물고기 0/60')
  })

  test('unmount releases the scene background cache', async () => {
    vi.mocked(releaseSceneCache).mockClear()
    const { unmount } = await mount()
    expect(releaseSceneCache).not.toHaveBeenCalled()
    unmount()
    expect(releaseSceneCache).toHaveBeenCalledTimes(1)
  })

  test('stops drawing after unmount', async () => {
    const { unmount } = await mount()
    await advance(100)
    expect(vi.mocked(drawWorld).mock.calls.length).toBeGreaterThan(0)
    unmount()
    const n = vi.mocked(drawWorld).mock.calls.length
    await advance(200)
    expect(vi.mocked(drawWorld).mock.calls.length).toBe(n)
  })
})

describe('fitScene', () => {
  test('integer scale and a logical size that fills the area, within 160–320 × 240–480', () => {
    expect(fitScene(390, 560)).toEqual({ scale: 2, w: 195, h: 280 })
    expect(fitScene(358, 565)).toEqual({ scale: 2, w: 179, h: 282 })
    expect(fitScene(1280, 696)).toEqual({ scale: 2, w: 320, h: 348 })
    expect(fitScene(688, 371)).toEqual({ scale: 1, w: 320, h: 371 })
    expect(fitScene(150, 200)).toEqual({ scale: 1, w: 160, h: 240 })
  })

  test('zero, negative and non-finite sizes give the minimum scene', () => {
    expect(fitScene(0, 0)).toEqual({ scale: 1, w: 160, h: 240 })
    expect(fitScene(NaN, -5)).toEqual({ scale: 1, w: 160, h: 240 })
    expect(fitScene(Infinity, 600)).toEqual({ scale: 1, w: 160, h: 480 })
  })
})

describe('fitFullscreen', () => {
  const covers = (w: number, h: number) => {
    const f = fitFullscreen(w, h)
    expect(f.w * f.scale).toBeGreaterThanOrEqual(w)
    expect(f.h * f.scale).toBeGreaterThanOrEqual(h)
    // 넘치는 몫은 배율보다 작다(가장자리 몇 px만 잘린다)
    expect(f.w * f.scale - w).toBeLessThan(f.scale)
    expect(f.h * f.scale - h).toBeLessThan(f.scale)
    return f
  }

  test('PC 모니터: 4배 상한에 묶이지 않고 칸을 덮는다', () => {
    expect(covers(1920, 960)).toEqual({ scale: 4, w: 480, h: 240 })
    expect(covers(1920, 930)).toEqual({ scale: 3, w: 640, h: 310 })
    expect(covers(2560, 1320)).toEqual({ scale: 5, w: 512, h: 264 })
    expect(covers(3840, 2000)).toEqual({ scale: 8, w: 480, h: 250 })
  })

  test('폰 세로·가로도 칸을 덮는다', () => {
    expect(covers(390, 700)).toEqual({ scale: 2, w: 195, h: 350 })
    expect(covers(844, 250)).toEqual({ scale: 1, w: 844, h: 250 })
  })

  test('칸이 최소 장면보다 작거나 크기를 모르면 fitScene과 같다', () => {
    expect(fitFullscreen(150, 200)).toEqual({ scale: 1, w: 160, h: 240 })
    expect(fitFullscreen(0, 0)).toEqual(fitScene(0, 0))
    expect(fitFullscreen(NaN, 600)).toEqual(fitScene(NaN, 600))
  })
})

describe('hudTopFor', () => {
  test('데스크톱은 0, 터치는 안내 줄 띠(CSS px)를 배율로 나눠 올림한 논리 px', () => {
    expect(hudTopFor(false, 1)).toBe(0)
    expect(hudTopFor(false, 2)).toBe(0)
    expect(hudTopFor(true, 1)).toBe(48)
    expect(hudTopFor(true, 2)).toBe(24)
    expect(hudTopFor(true, 3)).toBe(16)
    expect(hudTopFor(true, 4)).toBe(12)
  })

  test('안내 줄 띠는 .fish-hint-top의 위 여백 + 한 줄 높이 + 틈 4px', () => {
    const rule = (sel: string) => fishingCss.match(new RegExp(`(^|\\n)${sel.replace(/[.*]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[2] ?? ''
    const px = (css: string, prop: string) => Number(css.match(new RegExp(`${prop}:\\s*(\\d+)px`))?.[1])
    const top = px(rule('.fish-hint-top'), 'top')
    const lineHeight = px(rule('.fish-hint-top'), 'line-height')
    const padY = px(rule('.fish-hint-top'), 'padding')
    const nowrap = rule('.fish-hint-top')
    expect(nowrap).toMatch(/white-space:\s*nowrap/)
    // 게임 안 글상자 테두리 3px(위아래)
    expect(fishingCss).toMatch(/border: 3px solid var\(--px-wood\)/)
    expect(TOUCH_HINT_BAND).toBe(top + padY * 2 + lineHeight + 3 * 2 + 4)
  })
})

describe('canvasScale', () => {
  test('largest integer scale that fits both width and height, between 1 and 4', () => {
    expect(canvasScale(688, 600)).toBe(2)
    expect(canvasScale(358, 700)).toBe(2)
    expect(canvasScale(288, 700)).toBe(1)
    expect(canvasScale(1000, 2000)).toBe(4)
    expect(canvasScale(0, 0)).toBe(1)
  })
})

describe('availableHeight', () => {
  test('window height minus stage top, controls below and an 8px margin', () => {
    expect(availableHeight(650, 191, 80)).toBe(371)
    expect(canvasScale(688, 371)).toBe(1)
    expect(availableHeight(844, 191, 80)).toBe(565)
    expect(canvasScale(358, 565)).toBe(2)
    expect(availableHeight(1300, 191, 80)).toBe(1021)
    expect(canvasScale(688, 1021)).toBe(4)
  })

  test('a negative result still gives scale 1', () => {
    const h = availableHeight(200, 191, 80)
    expect(h).toBeLessThan(0)
    expect(canvasScale(688, h)).toBe(1)
  })
})


const lastScene = () => {
  const call = vi.mocked(drawWorld).mock.calls.at(-1)
  if (!call) throw new Error('drawWorld was not called')
  return call[1]
}
/** 맵에서 낚시 자리 id가 spot인 걸을 수 있는 자리와 방향. 기본 지역만 열린 것으로 본다(잠긴 문 칸 위는 고르지 않는다) */
function fishingAt(map: MapDef, spot: string): At {
  const base = new Set<AreaId>(DEFAULT_AREAS)
  for (let ty = 0; ty < map.h; ty++)
    for (let tx = 0; tx < map.w; tx++)
      for (const facing of ['up', 'down', 'left', 'right'] as const) {
        const pos = tileCenter(tx, ty)
        if (feetBlocked(map, pos.x, pos.y, base)) continue
        const at = interactionAt(map, pos, facing, base)
        if (at?.kind === 'fish' && at.spot === spot) return { area: map.id, pos, facing }
      }
  throw new Error(`no ${spot} spot in ${map.id}`)
}

/** 페이드 전환 시험용: 강 북쪽 너머 산 호수까지 연 지역 */
const FAR_AREAS: AreaId[] = [...DEFAULT_AREAS, 'lake']

describe('fishing Game: 지역 전환', () => {
  // 마을·강·숲처럼 맞닿은 맵은 페이드 없이 이어 걷는다(seam.test.ts). 페이드 전환은 멀리 떨어진 산 호수 길로 본다.
  /** 강 북쪽(산 호수) 출구 바로 아래 칸에서 위를 보고 시작 */
  const NEAR_EXIT: At = { area: 'river', pos: tileCenter(24, 1), facing: 'up' }
  const ENTRY = RIVER.exits.find((e) => e.target === 'lake')!.entry

  /** 강 북쪽 출구를 걸어 나가 페이드가 끝날 때까지 기다린다 */
  async function walkToLake() {
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    expect(lastScene().fade).toBeGreaterThan(0) // 전환 중
    await advance(400)
  }

  test('북쪽 출구로 걸어가면 페이드 뒤 산 호수 맵의 entry 자리에 서고, 위치가 {area:lake}로 저장된다', async () => {
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    await advance(50)
    expect(lastScene().map.id).toBe('river')
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    // 페이드 아웃 중에는 아직 강
    expect(lastScene().map.id).toBe('river')
    expect(lastScene().fade).toBeGreaterThan(0)
    await advance(400)
    const scene = lastScene()
    expect(scene.map.id).toBe('lake')
    expect(scene.fade).toBe(0)
    expect(scene.player.pos).toEqual(tileCenter(ENTRY.tx, ENTRY.ty))
    expect(scene.player.facing).toBe(ENTRY.facing)
    expect(JSON.parse(localStorage.getItem(POS_KEY) ?? 'null')).toEqual({
      area: 'lake', pos: tileCenter(ENTRY.tx, ENTRY.ty), facing: ENTRY.facing,
    })
  })

  test('장면의 opened는 서버 상태 areas의 집합이다(전시 플래그가 켜져 있으면 회관 2층 포함)', async () => {
    await mount(makeView({ areas: ['village', 'river', 'forest', 'lake'] }), NEAR_EXIT)
    await advance(50)
    expect([...lastScene().opened].sort()).toEqual(['forest', 'hall', 'hall2', 'home', 'isle', 'lake', 'river', 'village'])
  })

  test('전환 중(페이드 아웃·인)에는 방향키를 눌러도 움직이지 않는다', async () => {
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    await advance(50)
    key('ArrowUp', true)
    await advance(130)
    key('ArrowUp', false)
    const before = { ...lastScene().player.pos }
    expect(lastScene().fade).toBeGreaterThan(0)
    key('ArrowLeft', true)
    await advance(15)
    expect(lastScene().player.pos).toEqual(before) // 페이드 아웃 중
    await advance(160)
    expect(lastScene().map.id).toBe('lake') // 페이드 인 중
    expect(lastScene().fade).toBeGreaterThan(0)
    expect(lastScene().player.pos).toEqual(tileCenter(ENTRY.tx, ENTRY.ty))
    key('ArrowLeft', false)
    await advance(400)
    expect(lastScene().player.pos).toEqual(tileCenter(ENTRY.tx, ENTRY.ty))
  })

  test('도착 직후 0.5초 동안 입력이 없거나 반대 방향으로 한 걸음 걸어도 다시 강으로 가지 않는다', async () => {
    await walkToLake()
    await advance(500)
    expect(lastScene().map.id).toBe('lake')
    key('ArrowDown', true) // 들어온 출구 쪽(entry는 출구 두 칸 안쪽)
    await advance(150)
    key('ArrowDown', false)
    await advance(500)
    expect(lastScene().map.id).toBe('lake')
    expect(JSON.parse(localStorage.getItem(POS_KEY) ?? 'null').area).toBe('lake')
  })

  test('지역에 들어가면 지역 이름 알림이 1.5초 보인다', async () => {
    await walkToLake()
    expect(screen.getByText('산 호수', { selector: '.fish-info' })).toBeInTheDocument()
    await advance(1600)
    expect(screen.queryByText('산 호수', { selector: '.fish-info' })).not.toBeInTheDocument()
    // 위 상태 줄의 지금 있는 곳은 알림이 사라져도 남는다
    expect(screen.getByText('산 호수', { selector: '.fish-place' })).toBeInTheDocument()
  })

  test('저장된 {area:river}에서 시작하면 강 맵으로 시작한다', async () => {
    await mount(makeView(), { area: 'river', pos: tileCenter(VILLAGE.exits[0].entry.tx, VILLAGE.exits[0].entry.ty), facing: 'up' })
    await advance(100)
    expect(lastScene().map.id).toBe('river')
  })

  test('강에서 물을 보고 던지면 cast 페이로드가 {area:river, spot:river}', async () => {
    const view = makeView()
    const p = pending()
    await mount(view, fishingAt(RIVER, 'river'))
    route({ cast: () => ok({ ...view, pending: p }, p) })
    press()
    await advance(300)
    release()
    await flush()
    const payload = (calls('cast')[0] as unknown as { payload: { area: string; spot: string } }).payload
    expect(payload.area).toBe('river')
    expect(payload.spot).toBe('river')
  })

  test('숲 연못에서 던지면 {area:forest, spot:pond}', async () => {
    const view = makeView()
    const p = pending()
    await mount(view, fishingAt(FOREST, 'pond'))
    route({ cast: () => ok({ ...view, pending: p }, p) })
    press()
    await advance(300)
    release()
    await flush()
    const payload = (calls('cast')[0] as unknown as { payload: { area: string; spot: string } }).payload
    expect(payload.area).toBe('forest')
    expect(payload.spot).toBe('pond')
  })

  test('조이스틱을 누른 채 출구를 지나면 새 pointermove 없이도 페이드 뒤에 이어서 걷는다', async () => {
    stubTouch()
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    await advance(50)
    pointer('down', stick(), 1, 100, 100)
    pointer('move', stick(), 1, 100, 40) // 위로 끝까지, 이후 움직이지 않는다
    await advance(200)
    expect(lastScene().fade).toBeGreaterThan(0)
    await advance(400)
    expect(lastScene().map.id).toBe('lake')
    expect(lastScene().fade).toBe(0)
    const arrived = { ...lastScene().player.pos }
    await advance(300)
    expect(lastScene().player.pos.y).toBeLessThan(arrived.y)
    expect(lastScene().player.moving).toBe(true)
  })

  test('출구 칸의 위치는 저장하지 않고 도착 위치만 저장한다', async () => {
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    const saved: { area: string; pos: Vec }[] = []
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === POS_KEY) saved.push(JSON.parse(v))
      return setItem.call(this, k, v)
    })
    await advance(50)
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    await advance(400)
    expect(lastScene().map.id).toBe('lake')
    expect(saved.length).toBeGreaterThan(0)
    expect(saved.at(-1)).toMatchObject({ area: 'lake' })
    for (const s of saved) expect(exitAt(s.area === 'lake' ? LAKE : RIVER, s.pos)).toBeNull()
  })

  test('맵이 없는 지역으로 가는 출구는 무시한다: 페이드를 시작하지 않고 갇히지 않는다', async () => {
    mapGate.hideRiver = true
    try {
      await mount(makeView(), { area: 'village', pos: tileCenter(24, 1), facing: 'up' })
      await advance(50)
      key('ArrowUp', true)
      await advance(600)
      key('ArrowUp', false)
      expect(lastScene().map.id).toBe('village')
      expect(lastScene().fade).toBe(0)
      const stuck = lastScene().player.pos.y
      key('ArrowDown', true) // 갇히지 않는다
      await advance(200)
      key('ArrowDown', false)
      expect(lastScene().player.pos.y).toBeGreaterThan(stuck)
    } finally {
      mapGate.hideRiver = false
    }
  })

  test('큰 dt 한 번(맵 캐시를 만드는 프레임의 멈칫)이 와도 페이드 인이 건너뛰어지지 않는다', async () => {
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    await advance(50)
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    const tr = lastScene().fade
    expect(tr).toBeGreaterThan(0)
    // 한 프레임이 500ms 걸린 것처럼 시간을 뛰어도 한 번에 끝나지 않는다
    const raf = vi.spyOn(performance, 'now')
    raf.mockReturnValue(performance.now() + 500)
    await advance(16)
    raf.mockRestore()
    expect(lastScene().fade).toBeGreaterThan(0)
  })
})

/** 산 호수 남쪽 출구 두 칸 안쪽(강에서 들어오는 자리) */
const LAKE_ENTRY = RIVER.exits.find((e) => e.target === 'lake')!.entry

describe('fishing Game: 지역 해금·배 타기', () => {
  const BASE: AreaId[] = [...DEFAULT_AREAS]
  const unlockPanel = () => screen.getByRole('region', { name: '지역 열기' })
  const boatPanel = () => screen.getByRole('region', { name: '배' })
  const savedPos = () => JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as At
  /** 강 골짜기 무너진 다리 남쪽 길에서 위(다리)를 본다 */
  const RIVER_GATE = RIVER.gates[0]
  const AT_BRIDGE: At = { area: 'river', pos: tileCenter(RIVER_GATE.front.tx, RIVER_GATE.front.ty), facing: RIVER_GATE.front.facing }
  const VILLAGE_DOCK = VILLAGE.docks[0]
  const AT_VILLAGE_DOCK: At = { area: 'village', pos: tileCenter(VILLAGE_DOCK.front.tx, VILLAGE_DOCK.front.ty), facing: VILLAGE_DOCK.front.facing }
  const ISLAND_DOCK = ISLAND.docks[0]
  const AT_ISLAND_DOCK: At = { area: 'island', pos: tileCenter(ISLAND_DOCK.front.tx, ISLAND_DOCK.front.ty), facing: ISLAND_DOCK.front.facing }
  /** 행동(스페이스)을 눌렀다 떼고, 창이 열렸으면 유령 클릭 방지 시간을 넘긴다 */
  async function interact() {
    press()
    release()
    await advance(300)
  }

  test('잠긴 다리 앞: 안내는 살펴보기, 행동 → 해금 창(무너진 다리 수리 · 5,000 JWD · 보유 골드); 골드가 모자라면 열기 비활성·문구', async () => {
    const { unmount } = await mount(makeView({ gold: 4999, areas: BASE }), AT_BRIDGE)
    await advance(50)
    expect(screen.getByText('스페이스로 살펴보기')).toBeInTheDocument()
    await interact()
    const panel = unlockPanel()
    expect(within(panel).getByText('무너진 다리 수리')).toBeInTheDocument()
    expect(within(panel).getByText('5,000 JWD')).toBeInTheDocument()
    expect(within(panel).getByText('보유 4,999 JWD')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: '열기' })).toBeDisabled()
    expect(within(panel).getByText('JWD가 모자랍니다')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '산 호수' })).toBeInTheDocument()
    unmount()

    await mount(makeView({ gold: 5000, areas: BASE }), AT_BRIDGE)
    await interact()
    expect(within(unlockPanel()).getByRole('button', { name: '열기' })).toBeEnabled()
    expect(within(unlockPanel()).queryByText('JWD가 모자랍니다')).not.toBeInTheDocument()
  })

  test('터치: 잠긴 다리 앞 행동 버튼은 살펴보기, 선착장 앞은 배 타기', async () => {
    stubTouch()
    const { unmount } = await mount(makeView({ areas: BASE }), AT_BRIDGE)
    await advance(50)
    expect(actionButton()).toHaveTextContent('살펴보기')
    unmount()
    await mount(makeView({ areas: BASE }), AT_VILLAGE_DOCK)
    await advance(50)
    expect(actionButton()).toHaveTextContent('배 타기')
  })

  test('열기 → unlockArea lake; 응답 areas에 lake → 창이 닫히고 알림, 다리를 걸어 지나 산 호수로 넘어간다', async () => {
    const view = makeView({ gold: 6000, areas: BASE })
    await mount(view, AT_BRIDGE)
    await advance(50)
    // 열기 전에는 다리 칸을 지나갈 수 없다
    key('ArrowUp', true)
    await advance(300)
    key('ArrowUp', false)
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: RIVER_GATE.front.tx, ty: RIVER_GATE.front.ty })
    await interact()
    route({ unlockArea: () => ok({ ...view, gold: 1000, areas: [...BASE, 'lake'] }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(calls('unlockArea')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'unlockArea', area: 'lake', price: 5000 } }])
    expect(screen.queryByRole('region', { name: '지역 열기' })).not.toBeInTheDocument()
    expect(screen.getByText('산 호수 가는 다리를 고쳤습니다')).toBeInTheDocument()
    expect(screen.getByText('1,000 JWD')).toBeInTheDocument()
    key('ArrowUp', true)
    await advance(1200)
    key('ArrowUp', false)
    await advance(400)
    expect(lastScene().map.id).toBe('lake')
    expect(savedPos().area).toBe('lake')
  })

  test('해금 창이 뜬 지 300ms 안의 클릭(여는 손가락의 유령 클릭)은 열기를 누르지 않는다', async () => {
    const view = makeView({ gold: 6000, areas: BASE })
    await mount(view, AT_BRIDGE)
    route({ unlockArea: () => ok({ ...view, areas: [...BASE, 'lake'] }) })
    press()
    release()
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(calls('unlockArea')).toHaveLength(0)
    await advance(300)
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(calls('unlockArea')).toHaveLength(1)
  })

  test('서버 오류(not_enough_gold) → 해금 창은 그대로, 오류 문구', async () => {
    const view = makeView({ gold: 6000, areas: BASE })
    await mount(view, AT_BRIDGE)
    await interact()
    route({ unlockArea: () => Promise.reject(new ApiError('not_enough_gold', 400)), load: () => ok(view) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(unlockPanel()).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('JWD가 부족합니다')
  })

  test('already_open(다른 기기에서 이미 엶) → 창이 닫히고 알림, view를 다시 불러와 다리를 지나갈 수 있다', async () => {
    const view = makeView({ gold: 6000, areas: BASE })
    await mount(view, AT_BRIDGE)
    await interact()
    route({
      unlockArea: () => Promise.reject(new ApiError('already_open', 400)),
      load: () => ok({ ...view, gold: 1000, areas: [...BASE, 'lake'] }),
    })
    const loadsBefore = calls('load').length
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    await flush()
    expect(screen.queryByRole('region', { name: '지역 열기' })).not.toBeInTheDocument()
    expect(screen.getByText('이미 열려 있습니다')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(calls('load')).toHaveLength(loadsBefore + 1)
    expect(screen.getByText('1,000 JWD')).toBeInTheDocument()
    key('ArrowUp', true)
    await advance(1200)
    key('ArrowUp', false)
    await advance(400)
    expect(lastScene().map.id).toBe('lake')
  })

  test('busy(서버에 남은 낚시) → 해금 창은 그대로, 해금 전용 문구(장비 문구가 아니다)', async () => {
    const view = makeView({ gold: 6000, areas: BASE })
    await mount(view, AT_BRIDGE)
    await interact()
    route({ unlockArea: () => Promise.reject(new ApiError('busy', 400)), load: () => ok(view) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(unlockPanel()).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('낚시를 마친 뒤에 열 수 있습니다')
    expect(screen.getByRole('alert')).not.toHaveTextContent('낚시 중에는 바꿀 수 없습니다')
  })

  test('강 북쪽 출구 칸에 서도 산 호수가 닫혀 있으면 넘어가지 않는다(서버 상태에서 lake가 빠진 경우)', async () => {
    // 산 호수가 열린 상태로 강 북쪽 도착 칸에서 시작한 뒤, 응답의 areas에서 lake가 빠진다
    const fish = { id: 914, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }
    const view = makeView({ areas: [...BASE, 'lake'], bag: [fish] })
    await mount(view, { area: 'river', pos: tileCenter(24, 1), facing: 'up' })
    await advance(50)
    expect(lastScene().map.id).toBe('river')
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    route({ lock: () => ok({ ...view, areas: BASE, bag: [{ ...fish, locked: true as const }] }) })
    fireEvent.click(within(screen.getByRole('region', { name: '가방' })).getByRole('button', { name: /멸치 10cm/ }))
    await flush()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    key('ArrowUp', true)
    await advance(600)
    key('ArrowUp', false)
    await advance(400)
    expect(tileOf(lastScene().player.pos).ty).toBe(0) // 출구 칸까지 걸어갔다
    expect(lastScene().map.id).toBe('river')
    expect(lastScene().fade).toBe(0)
  })

  test('성공 응답인데 areas에 지역이 없으면 창은 그대로, 다시 시도 오류 문구', async () => {
    const view = makeView({ gold: 6000, areas: BASE })
    await mount(view, AT_BRIDGE)
    await interact()
    route({ unlockArea: () => ok({ ...view }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(unlockPanel()).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('다시 시도해 주세요')
  })

  test('숲 동굴 입구를 열면 동굴 알림, 걸어 들어가면 동굴 맵과 지역 이름 알림', async () => {
    const gate = FOREST.gates[0]
    const view = makeView({ gold: 20000, areas: BASE })
    await mount(view, { area: 'forest', pos: tileCenter(gate.front.tx, gate.front.ty), facing: gate.front.facing })
    await interact()
    expect(within(unlockPanel()).getByText('동굴 장비')).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('15,000 JWD')).toBeInTheDocument()
    route({ unlockArea: () => ok({ ...view, gold: 5000, areas: [...BASE, 'cave'] }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(screen.getByText('동굴 입구를 치웠습니다')).toBeInTheDocument()
    key('ArrowUp', true)
    await advance(300)
    key('ArrowUp', false)
    await advance(400)
    expect(lastScene().map.id).toBe('cave')
    expect(screen.getByText('동굴', { selector: '.fish-info' })).toBeInTheDocument()
  })

  test('마을 서쪽 끝 통나무 더미 → 갯벌 장화 · 30,000 G; 열면 알림, 왼쪽으로 걸어 나가면 갯벌 맵', async () => {
    const gate = VILLAGE.gates.find((g) => g.area === 'tideflat')!
    const view = makeView({ gold: 35000, areas: BASE })
    await mount(view, { area: 'village', pos: tileCenter(gate.front.tx, gate.front.ty), facing: gate.front.facing })
    await advance(50)
    expect(screen.getByText('스페이스로 살펴보기')).toBeInTheDocument()
    await interact()
    expect(screen.getByRole('heading', { name: '갯벌' })).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('갯벌 장화')).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('30,000 JWD')).toBeInTheDocument()
    route({ unlockArea: () => ok({ ...view, gold: 5000, areas: [...BASE, 'tideflat'] }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(calls('unlockArea')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'unlockArea', area: 'tideflat', price: 30000 } }])
    expect(screen.getByText('통나무 더미를 치웠습니다 — 서쪽 갯벌로 갈 수 있습니다')).toBeInTheDocument()
    key('ArrowLeft', true)
    await advance(600)
    key('ArrowLeft', false)
    await advance(400)
    expect(lastScene().map.id).toBe('tideflat')
  })

  test('숲 서쪽 엉킨 덩굴 → 늪 나무 데크 · 132,000 G(v15); 골드가 모자라면 열기 비활성, 열면 알림', async () => {
    const gate = FOREST.gates.find((g) => g.area === 'swamp')!
    const at = { area: 'forest' as const, pos: tileCenter(gate.front.tx, gate.front.ty), facing: gate.front.facing }
    const { unmount } = await mount(makeView({ gold: 131999, areas: BASE }), at)
    await interact()
    expect(within(unlockPanel()).getByText('늪 나무 데크')).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('132,000 JWD')).toBeInTheDocument()
    expect(within(unlockPanel()).getByRole('button', { name: '열기' })).toBeDisabled()
    unmount()
    const view = makeView({ gold: 132000, areas: BASE })
    await mount(view, at)
    await interact()
    route({ unlockArea: () => ok({ ...view, gold: 0, areas: [...BASE, 'swamp'] }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(screen.getByText('덩굴을 걷어 냈습니다 — 서쪽 늪지로 갈 수 있습니다')).toBeInTheDocument()
  })

  test('산 호수 북동쪽 눈더미 → 등산 장비 · 264,000 G(v15); 열면 알림, 위로 걸어 나가면 산정 호수 맵', async () => {
    const gate = LAKE.gates.find((g) => g.area === 'summit')!
    const view = makeView({ gold: 274000, areas: [...BASE, 'lake'] })
    await mount(view, { area: 'lake', pos: tileCenter(gate.front.tx, gate.front.ty), facing: gate.front.facing })
    await interact()
    expect(screen.getByRole('heading', { name: '산정 호수' })).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('등산 장비')).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('264,000 JWD')).toBeInTheDocument()
    expect(within(unlockPanel()).queryByText(/낚싯대 이상/)).not.toBeInTheDocument()
    route({ unlockArea: () => ok({ ...view, gold: 10000, areas: [...BASE, 'lake', 'summit'] }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(calls('unlockArea')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'unlockArea', area: 'summit', price: 264000 } }])
    expect(screen.getByText('눈더미를 치웠습니다 — 북쪽 산정 호수로 갈 수 있습니다')).toBeInTheDocument()
    key('ArrowUp', true)
    await advance(700)
    key('ArrowUp', false)
    await advance(400)
    expect(lastScene().map.id).toBe('summit')
  })

  test('섬 남쪽 선착장, 난파선 잠김 → 원양 어선 · 330,000 G(v15) · 백골 낚싯대 요구; 명장이면 골드가 넉넉해도 막히고, 백골이면 산다', async () => {
    const dock = ISLAND.docks.find((d) => d.target === 'wreck')!
    const at = { area: 'island' as const, pos: tileCenter(dock.front.tx, dock.front.ty), facing: dock.front.facing }
    const { unmount } = await mount(makeView({ gold: 400000, rodTier: 4, areas: [...BASE, 'island'] }), at)
    await interact()
    expect(screen.getByRole('heading', { name: '난파선 앞바다' })).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('원양 어선')).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('330,000 JWD')).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('백골 낚싯대 이상이 있어야 나갈 수 있습니다')).toBeInTheDocument()
    expect(within(unlockPanel()).getByRole('button', { name: '열기' })).toBeDisabled()
    unmount()
    const view = makeView({ gold: 330000, rodTier: 5, areas: [...BASE, 'island'] })
    await mount(view, at)
    await interact()
    expect(within(unlockPanel()).getByText('백골 낚싯대 이상이 있어야 나갈 수 있습니다')).toBeInTheDocument()
    route({ unlockArea: () => ok({ ...view, gold: 0, areas: [...BASE, 'island', 'wreck'] }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(calls('unlockArea')[0]).toMatchObject({ payload: { type: 'unlockArea', area: 'wreck', price: 330000 } })
    expect(screen.getByText('원양 어선을 샀습니다 — 섬 남쪽 선착장에서 난파선 앞바다로 갈 수 있습니다')).toBeInTheDocument()
    await interact()
    await advance(400)
    expect(lastScene().map.id).toBe('wreck')
  })

  test('해금이 need_rod로 거절되면 낚싯대 요구 문구', async () => {
    const dock = ISLAND.docks.find((d) => d.target === 'wreck')!
    await mount(makeView({ gold: 400000, rodTier: 5, areas: [...BASE, 'island'] }), { area: 'island', pos: tileCenter(dock.front.tx, dock.front.ty), facing: dock.front.facing })
    await interact()
    route({ unlockArea: () => Promise.reject(new ApiError('need_rod', 400)) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(screen.getByText('백골 낚싯대 이상이 있어야 합니다')).toBeInTheDocument()
  })

  test('마을 선착장, 섬 잠김 → 배 구매 창(배 · 50,000 JWD); 사면 알림, 다시 행동하면 배를 탄다', async () => {
    const view = makeView({ gold: 132000, areas: BASE })
    await mount(view, AT_VILLAGE_DOCK)
    await advance(50)
    expect(screen.getByText('스페이스로 배 타기')).toBeInTheDocument()
    await interact()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '섬' }))
    await advance(300)
    expect(within(unlockPanel()).getByText('배')).toBeInTheDocument()
    expect(within(unlockPanel()).getByText('50,000 JWD')).toBeInTheDocument()
    expect(lastScene().map.id).toBe('village')
    route({ unlockArea: () => ok({ ...view, gold: 10000, areas: [...BASE, 'island'] }) })
    fireEvent.click(within(unlockPanel()).getByRole('button', { name: '열기' }))
    await flush()
    expect(calls('unlockArea')[0]).toMatchObject({ payload: { type: 'unlockArea', area: 'island', price: 50000 } })
    expect(screen.getByText('배를 샀습니다 — 선착장에서 섬으로 갈 수 있습니다')).toBeInTheDocument()
    await interact()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '섬' }))
    await advance(400)
    expect(lastScene().map.id).toBe('island')
  })

  test('섬 열림: 마을 선착장에서 행동 → 페이드 뒤 섬 entry에 도착(위치 저장); 섬 선착장 → 마을 entry', async () => {
    const view = makeView({ areas: [...BASE, 'island'] })
    const { unmount } = await mount(view, AT_VILLAGE_DOCK)
    await advance(50)
    await interact()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '섬' }))
    await advance(20)
    expect(lastScene().map.id).toBe('village')
    expect(lastScene().fade).toBeGreaterThan(0)
    expect(screen.queryByRole('region', { name: '지역 열기' })).not.toBeInTheDocument()
    await advance(400)
    const entry = VILLAGE_DOCK.entry
    expect(lastScene().map.id).toBe('island')
    expect(lastScene().fade).toBe(0)
    expect(lastScene().player.pos).toEqual(tileCenter(entry.tx, entry.ty))
    expect(lastScene().player.facing).toBe(entry.facing)
    expect(savedPos()).toEqual({ area: 'island', pos: tileCenter(entry.tx, entry.ty), facing: entry.facing })
    expect(screen.getByText('섬', { selector: '.fish-info' })).toBeInTheDocument()
    unmount()

    await mount(view, AT_ISLAND_DOCK)
    await advance(50)
    await interact()
    await advance(400)
    const back = ISLAND_DOCK.entry
    expect(lastScene().map.id).toBe('village')
    expect(lastScene().player.pos).toEqual(tileCenter(back.tx, back.ty))
    expect(lastScene().player.facing).toBe(back.facing)
  })

  test('저장 위치가 섬 선착장이어도 서버 areas에 섬이 없으면 마을 시작 위치에서 시작한다', async () => {
    await mount(makeView({ areas: ['village'] }), { ...AT_ISLAND_DOCK })
    await advance(50)
    // 섬이 안 열렸으니 저장 위치는 쓰지 않고 마을 시작 위치에서 시작한다
    expect(lastScene().map.id).toBe('village')
    expect(lastPlayer().pos).toEqual(SPAWN.pos)
  })

  test('저장 위치 {area:lake}: 서버 areas에 lake가 없으면 마을 SPAWN, 있으면 그 자리에서 시작', async () => {
    const saved: At = { area: 'lake', pos: tileCenter(LAKE_ENTRY.tx, LAKE_ENTRY.ty), facing: 'up' }
    const { unmount } = await mount(makeView({ areas: BASE }), saved)
    await advance(50)
    expect(lastScene().map.id).toBe('village')
    expect(lastPlayer().pos).toEqual(SPAWN.pos)
    expect(lastPlayer().facing).toBe(SPAWN.facing)
    unmount()

    await mount(makeView({ areas: [...BASE, 'lake'] }), saved)
    await advance(50)
    expect(lastScene().map.id).toBe('lake')
    expect(lastPlayer().pos).toEqual(saved.pos)
  })

  test('저장 위치가 아직 잠긴 문 칸(무너진 다리)이면 마을 SPAWN에서 시작', async () => {
    const saved: At = { area: 'river', pos: tileCenter(RIVER_GATE.tiles.tx, RIVER_GATE.tiles.ty), facing: 'up' }
    await mount(makeView({ areas: BASE }), saved)
    await advance(50)
    expect(lastScene().map.id).toBe('village')
    expect(lastPlayer().pos).toEqual(SPAWN.pos)
  })

  test('저장된 동굴 위치는 동굴이 열려 있으면 그대로 복원된다', async () => {
    const entry = FOREST.exits.find((e) => e.target === 'cave')!.entry
    const saved: At = { area: 'cave', pos: tileCenter(entry.tx, entry.ty), facing: entry.facing }
    await mount(makeView({ areas: [...BASE, 'cave'] }), saved)
    await advance(50)
    expect(lastScene().map.id).toBe('cave')
    expect(lastPlayer().pos).toEqual(saved.pos)
  })

  test('첫 응답 전에는 저장 위치를 덮어쓰지 않는다(화면을 떠나도 그대로)', async () => {
    const saved: At = { area: 'lake', pos: tileCenter(LAKE_ENTRY.tx, LAKE_ENTRY.ty), facing: 'up' }
    localStorage.setItem(POS_KEY, JSON.stringify(saved))
    route({ load: () => new Promise(() => {}) })
    const { unmount } = render(<Game gameId="fishing" />)
    await flush()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
    unmount()
    expect(savedPos()).toEqual(saved)
  })

  test('동굴 용암 앞에서 던지면 cast 페이로드 {area:cave, spot:cave3}', async () => {
    const view = makeView({ areas: [...BASE, 'cave'] })
    const p = pending()
    await mount(view, fishingAt(CAVE, 'cave3'))
    route({ cast: () => ok({ ...view, pending: p }, p) })
    press()
    await advance(300)
    release()
    await flush()
    const payload = (calls('cast')[0] as unknown as { payload: { area: string; spot: string } }).payload
    expect(payload).toMatchObject({ area: 'cave', spot: 'cave3' })
  })
})

describe('찌 상점·장비', () => {
  test('상점: 찌 5종 표시, 사기는 buyTackle, 보유 중 표시, 골드 부족 비활성', async () => {
    const view = makeView({ gold: 1200, rodTier: 3, tackles: ['trap'] })
    await mountAtShop(view, '찌')
    route({ buyTackle: () => ok({ ...view, gold: 200, tackles: ['trap', 'cork'] }) })
    const list = screen.getByRole('list', { name: '찌 목록' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(5)
    expect(within(list).getByText('희귀·전설·신화 물고기가 더 잘 나옵니다')).toBeInTheDocument()
    expect(within(list).getByText('보유 중 · 채비에서 낄 수 있습니다')).toBeInTheDocument()
    expect(within(list).getByRole('button', { name: '가시 바늘 사기' })).toBeDisabled()
    expect(screen.queryByText('카본 낚싯대부터 낄 수 있습니다')).not.toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: '코르크 찌 사기' }))
    await flush()
    expect(calls('buyTackle')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'buyTackle', id: 'cork' } }])
    expect(screen.getByText('200 JWD')).toBeInTheDocument()
  })

  test('상점: 낚싯대 단계 2면 카본 낚싯대부터 낄 수 있다는 안내', async () => {
    await mountAtShop(makeView({ rodTier: 2 }), '찌')
    expect(screen.getByText('사 둘 수 있고, 카본 낚싯대부터 낄 수 있습니다')).toBeInTheDocument()
  })

  test('상점: 낀 찌는 "장착 중", 안 낀 보유 찌는 채비 안내', async () => {
    await mountAtShop(makeView({ rodTier: 3, tackles: ['trap', 'cork'], equipped: ['trap'] }), '찌')
    const list = screen.getByRole('list', { name: '찌 목록' })
    expect(within(list).getByText('장착 중')).toBeInTheDocument()
    expect(within(list).getAllByText('보유 중 · 채비에서 낄 수 있습니다')).toHaveLength(1)
  })

  test('찌 필드 없는 옛 응답에도 상점과 가방이 그려진다', async () => {
    const old = makeView({ rodTier: 3 }) as Partial<View>
    delete old.tackles
    delete old.equipped
    await mountAtShop(old as View, '찌')
    expect(within(screen.getByRole('list', { name: '찌 목록' })).getAllByRole('listitem')).toHaveLength(5)
    cleanup()
    render(<GearPanel view={old as View} busy={false} onEquip={() => {}} />)
    expect(within(screen.getByRole('group', { name: '장비' })).getAllByTestId('fish-slot')).toHaveLength(1)
  })

  test('이 판에 없는 어종 id(더 새 서버)가 가방·도감에 있어도 가방·상점·도감이 그려진다', async () => {
    const unknown = { id: 915, origin: 'normal' as const, species: 'future-fish', sizeCm: 50, perfect: false }
    const anchovy = { id: 916, origin: 'normal' as const, species: 'anchovy', sizeCm: 10, perfect: false }
    const view = makeView({ bag: [unknown, anchovy], dex: { 'future-fish': { count: 1, maxCm: 50 }, anchovy: { count: 1, maxCm: 10 } } })
    render(<BagPanel view={view} atShop={false} busy={false} onLock={() => {}} />)
    const bag = screen.getByRole('region', { name: '가방' })
    const cell = within(bag).getByRole('button', { name: /future-fish 50cm/ })
    expect(cell.querySelector('img')).toBeNull() // 모르는 어종은 그림 없이
    expect(within(cell).getByText('—')).toBeInTheDocument()
    expect(within(bag).getByRole('button', { name: /멸치 10cm/ })).toBeInTheDocument()
    cleanup()
    await mountAtShop(view)
    const value = price('anchovy', 10, false).toLocaleString('ko-KR')
    expect(screen.getByText(`팔 물고기 2마리 · 예상 ${value} JWD`)).toBeInTheDocument()
    cleanup()
    render(<DexPanel view={view} />)
    expect(screen.getByRole('region', { name: '도감' })).toBeInTheDocument()
    expect(screen.getByText(`1/${SPECIES.length}종`)).toBeInTheDocument()
  })

  test('도감: 지역 탭 안은 희귀도 순(흔함 → 신화), 같은 희귀도는 기본가 낮은 것부터', () => {
    const rank = ['common', 'uncommon', 'rare', 'legend', 'mythic']
    for (const area of new Set(SPECIES.map((s) => s.area))) {
      const list = dexOrder(SPECIES.filter((s) => s.area === area))
      for (let i = 1; i < list.length; i++) {
        const [a, b] = [list[i - 1], list[i]]
        const d = rank.indexOf(b.rarity) - rank.indexOf(a.rarity)
        expect(d >= 0 && (d > 0 || b.basePrice >= a.basePrice), `${area} ${a.id} → ${b.id}`).toBe(true)
      }
    }
    const dex = Object.fromEntries(SPECIES.filter((s) => s.area === 'village').map((s) => [s.id, { count: 1, maxCm: s.minCm }]))
    render(<DexPanel view={makeView({ dex })} currentArea="village" />)
    const names = screen.getAllByRole('listitem').map((li) => li.querySelector('strong')?.firstChild?.textContent)
    expect(names).toEqual(dexOrder(SPECIES.filter((s) => s.area === 'village')).map((s) => s.name))
  })

  test('채비: 찌·신화의 힘은 채비 창에(가방에는 없다), 찌를 사기 전에도 칸과 안내가 보인다', () => {
    const view = makeView({ rodTier: 2, tackles: ['cork'] })
    const { container } = render(<BagPanel view={view} atShop={false} busy={false} onLock={() => {}} />)
    expect(container.querySelector('.fish-bag')).not.toBeNull()
    expect(screen.queryByRole('group', { name: '장비' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '신화의 힘' })).not.toBeInTheDocument()
    cleanup()
    render(<GearPanel view={view} busy={false} onEquip={() => {}} />)
    expect(screen.getByRole('group', { name: '장비' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '신화의 힘' })).toBeInTheDocument()
    expect(screen.getByText('카본 낚싯대부터 낄 수 있습니다')).toBeInTheDocument()
    cleanup()
    render(<GearPanel view={makeView({ rodTier: 3 })} busy={false} onEquip={() => {}} />)
    expect(screen.getByRole('group', { name: '장비' })).toBeInTheDocument()
    expect(screen.getAllByTestId('fish-slot')).toHaveLength(1)
    cleanup()
    render(<BagPanel view={makeView({ rodTier: 2 })} atShop={false} busy={false} onLock={() => {}} />)
    expect(screen.queryByRole('group', { name: '장비' })).not.toBeInTheDocument()
  })

  test('상점: 찌 구매 실패는 상점 오류 표시로', async () => {
    const view = makeView({ gold: 5000, rodTier: 3 })
    await mountAtShop(view, '찌')
    route({ buyTackle: () => Promise.reject(new ApiError('already_owned', 400)), load: () => ok(view) })
    fireEvent.click(screen.getByRole('button', { name: '코르크 찌 사기' }))
    await flush()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  test('채비 찌: 칸 1개, 눌러 끼우고 빼며 칸이 차면 나머지는 비활성', async () => {
    const view = makeView({ rodTier: 3, tackles: ['cork', 'trap'], equipped: [] })
    await mount(view)
    route({ equip: (b) => ok({ ...view, equipped: (b as Extract<Body, { action: 'act' }>).payload.ids as never[] }) })
    fireEvent.click(screen.getByRole('button', { name: '채비' }))
    const gear = screen.getByRole('group', { name: '장비' })
    expect(within(gear).getAllByTestId('fish-slot')).toHaveLength(1)
    fireEvent.click(within(gear).getByRole('button', { name: '코르크 찌' }))
    await flush()
    expect(calls('equip')[0]).toEqual({ game: 'fishing', action: 'act', payload: { type: 'equip', ids: ['cork'] } })
    expect(within(gear).getByRole('button', { name: '함정 찌' })).toBeDisabled()
    fireEvent.click(within(gear).getByRole('button', { name: '코르크 찌' }))
    await flush()
    expect(calls('equip')[1]).toEqual({ game: 'fishing', action: 'act', payload: { type: 'equip', ids: [] } })
  })

  test('낚시 중이면 장비 구역이 비활성이고 문구가 보인다', () => {
    const view = makeView({ rodTier: 3, tackles: ['cork'], pending: pending() })
    render(<GearPanel view={view} busy={false} onEquip={() => {}} />)
    expect(screen.getByText('낚시 중에는 바꿀 수 없습니다')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '코르크 찌' })).toBeDisabled()
  })

  test('미니게임: 코르크를 끼면 낚시 바가 1.2배', async () => {
    const barSize = async (equipped: ('cork')[]) => {
      const view = makeView({ equipped, tackles: equipped, rodTier: 3 })
      await castAndWait(view, 3000)
      route({ hook: () => ok(view, { species: 'mackerel', sizeCm: 40 }), resolve: () => new Promise(() => {}) })
      await advance(3100)
      press()
      release()
      await flush()
      await advance(100)
      const size = vi.mocked(drawWorld).mock.calls.at(-1)?.[1].barParams?.barSize as number
      cleanup()
      worldMock.mockReset()
      return size
    }
    const plain = await barSize([])
    const corked = await barSize(['cork'])
    expect(corked).toBeCloseTo(plain * 1.2)
  })
})

describe('도전과제·순간이동기', () => {
  const BASE: AreaId[] = [...DEFAULT_AREAS]
  const DONE = { progress: 9, done: true }
  const VT = VILLAGE.teleporter!
  /** 마을 순간이동기 도착 자리에서 위(구조물)를 본다 */
  const AT_VILLAGE_TP: At = { area: 'village', pos: tileCenter(VT.front.tx, VT.front.ty), facing: 'up' }
  const tpPanel = () => screen.getByRole('region', { name: '순간이동기' })
  const savedPos = () => JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as At
  async function interact() {
    press()
    release()
    await advance(300)
  }

  test('과제 버튼 → 도전과제 13개(지역 순서), 진행 n/count, 완료 과제는 완료 표시, 깬 과제 n/13', async () => {
    await mount(makeView({ challenges: { 'pier-perfect': { progress: 1, done: false }, 'river-rain': { progress: 5, done: true } } }), SAND)
    fireEvent.click(screen.getByRole('button', { name: '과제' }))
    fireEvent.click(screen.getByRole('tab', { name: '지역 과제' }))
    const panel = screen.getByRole('region', { name: '지역 과제' })
    const items = within(panel).getAllByRole('listitem')
    expect(items).toHaveLength(13)
    expect(items[6]).toHaveTextContent('갯벌 · 물때를 아는 사람')
    expect(items[7]).toHaveTextContent('늪지 · 안개 속의 밤낚시')
    expect(items[8]).toHaveTextContent('산정 호수 · 얼음 위의 인내')
    expect(items[9]).toHaveTextContent('난파선 앞바다 · 심해의 밤')
    expect(items[10]).toHaveTextContent('안개 계곡 · 안개 속 여울')
    expect(items[11]).toHaveTextContent('등대 갯바위 · 갯바위의 물때')
    expect(items[12]).toHaveTextContent('유빙 바다 · 얼음 끝의 낚시꾼')
    expect(items[0]).toHaveTextContent('바닷가 마을 · 부두의 명수')
    expect(items[0]).toHaveTextContent('부두에서 완벽하게 3마리 낚기')
    expect(items[0]).toHaveTextContent('1/3')
    expect(items[1]).toHaveTextContent('완료 · 순간이동기 켜짐')
    expect(items[2]).toHaveTextContent('0/3')
    expect(within(panel).getByText('깬 과제 1/13')).toBeInTheDocument()
    // 도전과제는 투자액에 들어가 밸리 진행(활동 한도·진행 배율)에 반영된다
    expect(items[0]).toHaveTextContent('밸리 진행에 반영됩니다')
    expect(items[9]).toHaveTextContent('밸리 진행에 반영됩니다')
    expect(within(panel).queryByText(/지금 미니게임 JWD/)).toBeNull()
  })

  test('잡은 결과에 completed가 있으면 완료 알림', async () => {
    const view = makeView()
    await castAndWait(view, 3000)
    route({
      hook: () => ok(view, { species: 'goby', sizeCm: 12 }),
      resolve: () => {
        const fish = { id: 917, origin: 'normal' as const, species: 'goby', sizeCm: 12, perfect: true }
        return ok({ ...view, bag: [fish], challenges: { 'pier-perfect': { progress: 3, done: true } } }, { caught: fish, completed: ['pier-perfect'] })
      },
    })
    await advance(3100)
    press()
    release()
    await flush()
    vi.mocked(barResult).mockImplementation(() => 'caught')
    await advance(MIN_FIGHT_MS + 300)
    expect(calls('resolve')).toHaveLength(1)
    expect(screen.getByText('도전과제 완료! 부두의 명수 — 바닷가 마을 순간이동기가 켜졌습니다')).toBeInTheDocument()
  })

  test('꺼진 마을 이동기 앞: 안내 살펴보기, 행동 → 창(아직 꺼져 있습니다, 과제와 진행), 이동 버튼 없음; 장면 teleporterOn false', async () => {
    await mount(makeView({ challenges: { 'pier-perfect': { progress: 2, done: false } } }), AT_VILLAGE_TP)
    await advance(50)
    expect(lastScene().teleporterOn).toBe(false)
    expect(screen.getByText('스페이스로 살펴보기')).toBeInTheDocument()
    await interact()
    const panel = tpPanel()
    expect(screen.getByRole('heading', { name: '바닷가 마을 순간이동기' })).toBeInTheDocument()
    expect(within(panel).getByText('아직 꺼져 있습니다')).toBeInTheDocument()
    expect(within(panel).getByText('부두의 명수')).toBeInTheDocument()
    expect(within(panel).getByText('2/3')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /이동/ })).not.toBeInTheDocument()
  })

  test('켜진 마을 이동기: 안내 순간이동, 강과 요금, 이동 → teleport; 창 닫힘, 페이드 뒤 강 이동기 앞에 서고 위치 저장, 도착만으로는 창이 열리지 않고 행동을 누르면 이동기 쪽으로 돌아서 연다', async () => {
    const fee = teleportFee('village', 'river')
    const view = makeView({ gold: 500, areas: BASE, challenges: { 'pier-perfect': DONE, 'river-rain': DONE } })
    await mount(view, AT_VILLAGE_TP)
    await advance(50)
    expect(lastScene().teleporterOn).toBe(true)
    expect(screen.getByText('스페이스로 순간이동')).toBeInTheDocument()
    await interact()
    const panel = tpPanel()
    const rows = within(panel).getAllByRole('listitem')
    // 강과 마을회관(과제 없이 켜짐, v18)
    expect(rows).toHaveLength(2)
    const river = rows.find((r) => r.textContent?.includes('마을 강'))!
    expect(river).toHaveTextContent(`${fee} JWD`)
    expect(rows.some((r) => r.textContent?.includes('마을회관'))).toBe(true)
    expect(within(panel).getByText('보유 500 JWD')).toBeInTheDocument()
    route({ teleport: () => ok({ ...view, gold: 500 - fee }, { from: 'village', to: 'river', fee }) })
    fireEvent.click(within(panel).getByRole('button', { name: '마을 강 이동' }))
    await flush()
    expect(calls('teleport')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'teleport', from: 'village', to: 'river' } }])
    expect(screen.queryByRole('region', { name: '순간이동기' })).not.toBeInTheDocument()
    // 서버가 받자마자(맵을 바꾸기 전) 도착 자리를 저장한다
    const dest = RIVER.teleporter!.front
    expect(lastScene().map.id).toBe('village')
    expect(savedPos()).toEqual({ area: 'river', pos: tileCenter(dest.tx, dest.ty), facing: dest.facing })
    await advance(400)
    const front = RIVER.teleporter!.front
    expect(lastScene().map.id).toBe('river')
    expect(lastScene().fade).toBe(0)
    expect(lastScene().player.pos).toEqual(tileCenter(front.tx, front.ty))
    expect(lastScene().player.facing).toBe(front.facing)
    expect(savedPos()).toEqual({ area: 'river', pos: tileCenter(front.tx, front.ty), facing: front.facing })
    expect(screen.getByText(`${(500 - fee).toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
    // 도착 방향은 이동기를 등지지만(도착만으로는 열리지 않는다), 행동을 누르면 자동 방향 전환으로 이동기 쪽으로 돌아서 연다
    await interact()
    expect(screen.getByRole('region', { name: '순간이동기' })).toBeInTheDocument()
    expect(lastScene().player.facing).not.toBe(front.facing)
  })

  test('골드가 요금보다 1 모자라면 이동 비활성·문구; 서버 busy면 창 유지·문구', async () => {
    const fee = teleportFee('village', 'river')
    const { unmount } = await mount(makeView({ gold: fee - 1, areas: BASE, challenges: { 'pier-perfect': DONE, 'river-rain': DONE } }), AT_VILLAGE_TP)
    await advance(50)
    await interact()
    expect(within(tpPanel()).getByRole('button', { name: '마을 강 이동' })).toBeDisabled()
    expect(within(tpPanel()).getByText('JWD가 모자랍니다')).toBeInTheDocument()
    unmount()

    await mount(makeView({ gold: 9999, areas: BASE, challenges: { 'pier-perfect': DONE, 'river-rain': DONE } }), AT_VILLAGE_TP)
    await advance(50)
    await interact()
    route({ teleport: () => Promise.reject(new ApiError('busy', 400)) })
    fireEvent.click(within(tpPanel()).getByRole('button', { name: '마을 강 이동' }))
    await flush()
    expect(tpPanel()).toBeInTheDocument()
    expect(screen.getByText('낚시를 마친 뒤에 이동할 수 있습니다')).toBeInTheDocument()
    expect(lastScene().map.id).toBe('village')
  })

  test('켜진 곳이 자기뿐이면 안내 문구', async () => {
    await mount(makeView({ challenges: { 'pier-perfect': DONE } }), AT_VILLAGE_TP)
    await advance(50)
    await interact()
    expect(within(tpPanel()).getByText('다른 지역의 순간이동기를 켜면 오갈 수 있습니다')).toBeInTheDocument()
  })

  test('창이 뜬 지 300ms 안의 클릭(여는 손가락의 유령 클릭)은 이동을 누르지 않는다', async () => {
    await mount(makeView({ gold: 9999, areas: BASE, challenges: { 'pier-perfect': DONE, 'river-rain': DONE } }), AT_VILLAGE_TP)
    await advance(50)
    route({ teleport: () => new Promise(() => {}) })
    press()
    release()
    fireEvent.click(within(tpPanel()).getByRole('button', { name: '마을 강 이동' }))
    expect(calls('teleport')).toHaveLength(0)
  })

  test('터치: 켜진 이동기 앞 행동 버튼은 순간이동, 꺼지면 살펴보기', async () => {
    stubTouch()
    const { unmount } = await mount(makeView({ challenges: { 'pier-perfect': DONE } }), AT_VILLAGE_TP)
    await advance(50)
    expect(actionButton()).toHaveTextContent('순간이동')
    unmount()
    await mount(makeView(), AT_VILLAGE_TP)
    await advance(50)
    expect(actionButton()).toHaveTextContent('살펴보기')
  })

  test('challenges가 없는 옛 서버 응답: 그려지고 이동기는 꺼짐, 과제 목록은 0/13', async () => {
    const old = makeView() as Partial<View>
    delete old.challenges
    await mount(old as View, AT_VILLAGE_TP)
    await advance(50)
    expect(lastScene().teleporterOn).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: '과제' }))
    fireEvent.click(screen.getByRole('tab', { name: '지역 과제' }))
    expect(screen.getByText('깬 과제 0/13')).toBeInTheDocument()
  })
})

describe('큰 지도', () => {
  const mapPanel = () => screen.getByRole('region', { name: '지도' })
  const pressM = () => fireEvent.keyDown(window, { code: 'KeyM', key: 'ㅡ' })

  test('지도 버튼으로 열고 닫고, 제목은 지도, 처음 탭은 지금 지역', async () => {
    await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    expect(screen.getByRole('heading', { name: '지도' })).toBeInTheDocument()
    expect(within(mapPanel()).getByRole('tab', { selected: true })).toHaveTextContent('바닷가 마을')
    expect(within(mapPanel()).getByLabelText('현재 위치')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
  })

  test('M 키로 열고 닫는다(한글 입력 상태 e.key와 무관), 가방이 열려 있으면 무시', async () => {
    await mount(makeView(), SAND)
    pressM()
    expect(mapPanel()).toBeInTheDocument()
    pressM()
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    pressM()
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '가방' })).toBeInTheDocument()
  })

  test('단축키: E 가방·Q 도감·G 과제(다시 누르면 닫힘, 한글 입력 상태 무관), 다른 창이 열려 있으면 무시', async () => {
    await mount(makeView(), SAND)
    const key = (code: string, k: string) => fireEvent.keyDown(window, { code, key: k })
    key('KeyE', 'ㄷ')
    expect(screen.getByRole('heading', { name: '가방' })).toBeInTheDocument()
    key('KeyQ', 'ㅂ')
    expect(screen.queryByRole('heading', { name: '도감' })).not.toBeInTheDocument()
    key('KeyE', 'e')
    expect(screen.queryByRole('heading', { name: '가방' })).not.toBeInTheDocument()
    key('KeyQ', 'q')
    expect(screen.getByRole('region', { name: '도감' })).toBeInTheDocument()
    key('KeyQ', 'q')
    key('KeyG', 'ㅎ')
    expect(screen.getByRole('region', { name: '과제' })).toBeInTheDocument()
  })

  test('단축키: T는 말 입력칸을 열고 초점을 주며(글자는 안 들어감), 입력칸에서 친 Q·E는 창을 열지 않는다. Y는 이모트', async () => {
    await mount(makeView(), SAND)
    const t = fireEvent.keyDown(window, { code: 'KeyT', key: 't' })
    expect(t).toBe(false)
    const input = screen.getByRole('textbox', { name: '할 말' })
    expect(input).toHaveFocus()
    fireEvent.keyDown(input, { code: 'KeyE', key: 'e' })
    expect(screen.queryByRole('heading', { name: '가방' })).not.toBeInTheDocument()
    fireEvent.keyDown(window, { code: 'KeyY', key: 'y' })
    expect(screen.getByRole('group', { name: '이모트' })).toBeInTheDocument()
    fireEvent.keyDown(window, { code: 'KeyY', key: 'y' })
    expect(screen.queryByRole('group', { name: '이모트' })).not.toBeInTheDocument()
  })

  test('레이어를 끄고 닫았다 다시 열면 꺼진 그대로', async () => {
    await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    fireEvent.click(within(mapPanel()).getByRole('button', { name: '길' }))
    expect(within(mapPanel()).queryByRole('button', { name: '상점' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    expect(within(mapPanel()).getByRole('button', { name: '길' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(mapPanel()).queryByRole('button', { name: '상점' })).not.toBeInTheDocument()
  })

  test('지도 안 어떤 버튼을 눌러도 서버 행동을 부르지 않는다', async () => {
    await mount(makeView(), SAND)
    const before = worldMock.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    for (let round = 0; round < 2; round++) {
      for (const b of within(mapPanel()).getAllByRole('button')) fireEvent.click(b)
    }
    expect(worldMock.mock.calls.length).toBe(before)
  })

  test('Esc로 지도를 닫는다. 전체화면에서도 Esc는 지도만 닫고 전체화면은 그대로', async () => {
    const { container } = await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
    expect(container.querySelector('.fish-full')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
    expect(container.querySelector('.fish-full')).not.toBeNull()
    // 지도가 닫힌 뒤의 Esc는 원래대로 전체화면을 나간다
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
    expect(container.querySelector('.fish-full')).toBeNull()
  })

  test('첫 서버 상태 전에 누른 M은 무시한다(불러온 뒤 지도가 저절로 열리지 않는다)', async () => {
    localStorage.setItem(POS_KEY, JSON.stringify(SAND))
    let resolve: (v: Awaited<ReturnType<typeof ok>>) => void = () => {}
    route({ load: () => new Promise((r) => { resolve = r }) })
    render(<Game gameId="fishing" />)
    pressM()
    resolve({ view: makeView(), result: null, server_now: Date.now() })
    await flush()
    await flush()
    expect(screen.getByRole('button', { name: '지도' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
  })

  test('지역 전환(페이드) 중에는 M·지도 버튼으로 열리지 않는다', async () => {
    await mount(makeView({ areas: FAR_AREAS }), { area: 'river', pos: tileCenter(24, 1), facing: 'up' })
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    expect(lastScene().fade).toBeGreaterThan(0)
    pressM()
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    expect(screen.queryByRole('region', { name: '지도' })).not.toBeInTheDocument()
    await advance(400)
    expect(lastScene().fade).toBe(0)
    pressM()
    expect(within(mapPanel()).getByRole('tab', { selected: true })).toHaveTextContent('산 호수')
  })

  test('떠나면 축소 그림 캐시를 비운다', async () => {
    vi.mocked(releaseMinimapCache).mockClear()
    const { unmount } = await mount()
    expect(releaseMinimapCache).not.toHaveBeenCalled()
    unmount()
    expect(releaseMinimapCache).toHaveBeenCalledTimes(1)
  })
})

describe('옷장', () => {
  beforeEach(() => {
    // 옷장 미리보기 캔버스: 칠하기만 받아 주고, 작은 그림 PNG는 가짜 주소
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => ({ fillRect: vi.fn(), setTransform: vi.fn() }) as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:thumb')
  })
  test('마을회관 9번 방 행거 앞: 행동 옷 가게 → 옷장, 사기는 buyWear, 입기는 wear; 상점에는 옷 가게 버튼이 없다', async () => {
    const view = makeView({ gold: 10_000 })
    await mountAtShop(view)
    expect(screen.queryByRole('button', { name: '옷 가게 열기' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    cleanup()
    stubTouch()
    await mount(view, { area: 'hall', pos: tileCenter(29, 13), facing: 'left' })
    expect(actionButton()).toHaveTextContent('옷 가게')
    pointer('down', actionButton(), 2)
    pointer('up', actionButton(), 2)
    await advance(300)
    route({
      buyWear: () => ok({ ...view, gold: 4_000, wardrobe: ['hat:cap'], outfit: { ...DEFAULT_OUTFIT, hat: 'cap' } }),
      wear: () => ok({ ...view, gold: 4_000, wardrobe: ['hat:cap'], outfit: { ...DEFAULT_OUTFIT, hat: 'none' } }),
    })
    expect(screen.getByRole('heading', { name: '옷장' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '남색 야구모자 사기' }))
    await flush()
    expect(calls('buyWear')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'buyWear', slot: 'hat', id: 'cap' } }])
    expect(screen.getByText('4,000 JWD', { selector: '.fish-gold' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '모자 없음 입기' }))
    await flush()
    expect(calls('wear')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'wear', slot: 'hat', id: 'none' } }])
    // 장면에 입은 옷이 넘어간다(다음 프레임)
    await advance(50)
    expect(vi.mocked(drawWorld).mock.calls.at(-1)?.[1].outfit).toEqual({ ...DEFAULT_OUTFIT, hat: 'none' })
  })

  test('가방의 옷장 탭으로 열면 사기는 꺼져 있고 옷 가게 위치를 알려 준다(자판기 상점 앞에서도)', async () => {
    await mount(makeView({ gold: 1_000_000 }), VENDING)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(screen.getByRole('tab', { name: '옷장' }))
    await flush()
    expect(screen.getByRole('region', { name: '옷장' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '남색 야구모자 사기' })).toBeDisabled()
    expect(screen.getByText(/옷은 마을회관 9번 방 옷 가게에서 살 수 있습니다/)).toBeInTheDocument()
  })
})


describe('fishing Game: 온라인(같은 지역 친구)', () => {
  /** 강 북쪽(산 호수, 페이드로 넘어가는 먼 곳) 출구 바로 아래 */
  const NEAR_EXIT: At = { area: 'river', pos: tileCenter(24, 1), facing: 'up' }
  const peer = (over: Record<string, unknown> = {}) => ({
    id: 'u2', handle: 'son', x: SAND.pos.x, y: SAND.pos.y, facing: 'down', moving: false, act: 'walk', outfit: '{}', ...over,
  })
  beforeEach(() => {
    roomGate.joins = []
    roomGate.peers = []
    roomGate.hidden = false
    authGate.admin = false
  })

  test('첫 로드 뒤 지금 지역 방에 들어간다', async () => {
    await mount(makeView(), SAND)
    await advance(50)
    expect(roomGate.joins.map((j) => [j.gameId, j.area, j.self])).toEqual([['fishing', 'village', 'u1']])
  })

  test('프레임마다 내 상태로 tick', async () => {
    await mount(makeView(), SAND)
    await advance(50)
    const tick = roomGate.joins[0].room.tick
    expect(tick).toHaveBeenCalled()
    const [now, me] = tick.mock.calls.at(-1)!
    expect(typeof now).toBe('number')
    expect(me).toMatchObject({ id: 'u1', handle: 'kane', x: SAND.pos.x, y: SAND.pos.y, facing: 'down', moving: false, act: 'walk' })
    expect(JSON.parse(me.outfit)).toEqual(DEFAULT_OUTFIT)
  })

  test('3D 옷장에서 저장한 얼굴은 장면과 송신에 반영하고 친구의 외형과 분리한다', async () => {
    const { draw } = stubLiveRenderer()
    const { encodeFace, preset } = await import('../../../valley-blockout/portrait-settings.mjs')
    const mine = encodeFace(preset('D')), theirs = encodeFace(preset('C'))
    const view = makeView({ wardrobe: ['top:marine'], outfit: { ...DEFAULT_OUTFIT, top: 'marine' } })
    const friend = { ...DEFAULT_OUTFIT, hair: 'bob' }
    roomGate.peers = [peer({ outfit: JSON.stringify({ ...friend, faceCode: theirs, held: 'axe' }) })]
    vi.doMock('../../../valley-blockout/live-fitting.mjs', () => ({
      fittingView: () => ({ draw: vi.fn(), dispose: vi.fn() }),
    }))
    try {
      await mount(view, SAND)
      await vi.dynamicImportSettled()
      await advance(50)
      route({ setFace: () => ok({ ...view, faceCode: mine }) })
      const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
      click('가방')
      fireEvent.click(screen.getByRole('tab', { name: '옷장' }))
      await advance(300) // 옷장이 열릴 때의 연속 터치 방지
      click('얼굴 편집')
      click('D형')
      click('얼굴 저장')
      await flush()
      expect(calls('setFace')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'setFace', code: mine } }])
      click('닫기')
      await advance(60)
      const frame = () => draw.mock.calls.at(-1)![0]
      expect(frame().faceCode).toBe(mine)
      expect(frame().outfit).toEqual(view.outfit)
      expect(JSON.parse(roomGate.joins[0].room.tick.mock.calls.at(-1)![1].outfit)).toEqual({ ...view.outfit, faceCode: mine })
      expect(frame().others?.[0]).toMatchObject({ outfit: friend, held: 'axe', faceCode: theirs })
      roomGate.peers = [peer({ outfit: JSON.stringify({ ...friend, faceCode: 'bad' }) })]
      await advance(50)
      expect(frame().others?.[0].faceCode).toBeUndefined()
      expect(frame().others?.[0].outfit).toEqual(friend)
    } finally {
      vi.doUnmock('../../../valley-blockout/live-fitting.mjs')
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('3D 이름표는 현재 프레임의 투영을 쓰고, 화면 뒤 친구와 잘못된 찌 위치를 숨긴다', async () => {
    const { draw } = stubLiveRenderer()
    const nameAt = vi.fn((_id: string | null): Vec | null => ({ x: 47, y: 55 }))
    draw.mockImplementation(() => ({ at: () => ({ x: -40, y: -40 }), nameAt, tip: null, foot: { x: 0, y: 0 }, first: false }))
    const bobber = { x: SAND.pos.x, y: SAND.pos.y + 48 }
    const cast = (x: number) => peer({ act: 'fish', outfit: JSON.stringify({ cast: 'waiting', bobber: { ...bobber, x } }) })
    roomGate.peers = [cast(bobber.x)]
    try {
      const { container } = await mount(makeView(), SAND)
      await vi.dynamicImportSettled()
      await advance(60)
      const frame = () => draw.mock.calls.at(-1)![0].others?.[0]
      expect(frame()).toMatchObject({ id: 'u2', act: 'fish', cast: 'waiting', bobber })
      expect(nameAt).toHaveBeenCalledWith('u2')
      const tag = container.querySelector<HTMLElement>('.fish-peer-tag')!
      expect(tag.hidden).toBe(false)
      roomGate.peers = [cast(1e10)]
      nameAt.mockReturnValue(null)
      await advance(55)
      expect(frame()?.bobber).toBeUndefined()
      expect(tag.hidden).toBe(true)
    } finally {
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('방에 친구가 있으면 장면 others와 이름표', async () => {
    roomGate.peers = [peer()]
    const { container } = await mount(makeView(), SAND)
    await advance(50)
    const others = lastScene().others ?? []
    expect(others).toHaveLength(1)
    expect(others[0]).toMatchObject({ pos: { x: SAND.pos.x, y: SAND.pos.y }, facing: 'down', act: 'walk' })
    const tags = [...container.querySelectorAll('span.fish-peer-tag')]
    expect(tags.map((t) => t.textContent)).toEqual(['son'])
  })

  test('지역을 옮기면 이전 방을 나가고, 전환 중에는 친구를 그리지 않으며, 새 지역 방에 들어간다', async () => {
    roomGate.peers = [peer()]
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    await advance(50)
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    expect(lastScene().fade).toBeGreaterThan(0)
    expect(roomGate.joins[0].room.leave).toHaveBeenCalledTimes(1)
    expect(lastScene().others ?? []).toEqual([])
    await advance(400)
    expect(roomGate.joins.map((j) => j.area)).toEqual(['river', 'lake'])
  })

  test('숨김 게임이고 관리자가 아니면 방에 들어가지 않는다', async () => {
    roomGate.hidden = true
    await mount(makeView(), SAND)
    await advance(50)
    expect(roomGate.joins).toHaveLength(0)
    expect(lastScene().map.id).toBe('village')
  })

  test('숨김 게임이라도 관리자면 들어간다', async () => {
    roomGate.hidden = true
    authGate.admin = true
    await mount(makeView(), SAND)
    await advance(50)
    expect(roomGate.joins).toHaveLength(1)
  })

  test('탭이 숨으면 방을 나가고, 돌아오면 다시 들어간다', async () => {
    await mount(makeView(), SAND)
    await advance(50)
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(roomGate.joins[0].room.leave).toHaveBeenCalledTimes(1)
    vis.mockReturnValue('visible')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await advance(50)
    expect(roomGate.joins.map((j) => j.area)).toEqual(['village', 'village'])
  })

  test('화면을 떠나면 방을 나간다', async () => {
    const { unmount } = await mount(makeView(), SAND)
    await advance(50)
    unmount()
    expect(roomGate.joins[0].room.leave).toHaveBeenCalledTimes(1)
  })
})


describe('fishing Game: 다른 지역 친구(프레즌스)', () => {
  /** 강 북쪽(산 호수, 페이드로 넘어가는 먼 곳) 출구 바로 아래 */
  const NEAR_EXIT: At = { area: 'river', pos: tileCenter(24, 1), facing: 'up' }
  beforeEach(() => {
    presGate.joins = []
    presGate.peers = []
    presGate.subs = []
    roomGate.joins = []
    roomGate.peers = []
    roomGate.hidden = false
    authGate.admin = false
  })

  test('첫 로드 뒤 게임 전체 방에 한 번 들어가고, 지역을 옮겨도 다시 들어가지 않는다', async () => {
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    await advance(50)
    expect(presGate.joins.map((j) => [j.gameId, j.self, j.listenOnly])).toEqual([['fishing', 'u1', false]])
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    await advance(400)
    expect(lastScene().map.id).toBe('lake')
    expect(presGate.joins).toHaveLength(1)
  })

  test('프레임마다 내 지역·하는 일·칸으로 update', async () => {
    await mount(makeView(), SAND)
    await advance(50)
    const [me, now] = presGate.joins[0].p.update.mock.calls.at(-1)!
    expect(me).toEqual({ id: 'u1', handle: 'kane', area: 'village', act: 'walk', tx: 5, ty: 20 })
    expect(typeof now).toBe('number')
  })

  test('지역 전환 중에는 update 하지 않는다', async () => {
    await mount(makeView({ areas: FAR_AREAS }), NEAR_EXIT)
    await advance(50)
    key('ArrowUp', true)
    await advance(200)
    key('ArrowUp', false)
    expect(lastScene().fade).toBeGreaterThan(0)
    const before = presGate.joins[0].p.update.mock.calls.length
    await advance(100)
    expect(lastScene().fade).toBeGreaterThan(0)
    expect(presGate.joins[0].p.update.mock.calls.length).toBe(before)
  })

  test('친구 목록이 바뀌면 지도 창 탭에 친구 수', async () => {
    await mount(makeView(), SAND)
    await advance(50)
    presGate.peers = [{ id: 'u2', handle: 'son', area: 'river', act: 'fish', tx: 3, ty: 3 }]
    act(() => { for (const cb of presGate.subs) cb() })
    fireEvent.keyDown(window, { key: 'm', code: 'KeyM' })
    await flush()
    expect(screen.getByRole('tab', { name: /^마을 강/ }).textContent).toContain('친구 1')
  })

  test('탭이 숨으면 나가고 돌아오면 다시 들어간다; 언마운트하면 나간다', async () => {
    const { unmount } = await mount(makeView(), SAND)
    await advance(50)
    const vis = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(presGate.joins[0].p.leave).toHaveBeenCalledTimes(1)
    vis.mockReturnValue('visible')
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    await advance(50)
    expect(presGate.joins).toHaveLength(2)
    unmount()
    expect(presGate.joins[1].p.leave).toHaveBeenCalledTimes(1)
  })

  test('숨김 게임이고 관리자가 아니면 들어가지 않는다', async () => {
    roomGate.hidden = true
    await mount(makeView(), SAND)
    await advance(50)
    expect(presGate.joins).toHaveLength(0)
  })
})

describe('fishing Game: 자랑·이모트·버리기 (설계 2026-11-25-fishing-brag-discard)', () => {
  const mack = { id: 918, origin: 'normal' as const, species: 'mackerel', sizeCm: 40, perfect: false }
  const peer = (over: Record<string, unknown> = {}) => ({
    id: 'u2', handle: 'son', x: SAND.pos.x, y: SAND.pos.y, facing: 'down', moving: false, act: 'walk', outfit: '{}', ...over,
  })
  const lastTick = () => roomGate.joins.at(-1)!.room.tick.mock.calls.at(-1)![1] as { show?: string }
  const tagOf = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`span.fish-peer-tag[data-id="${id}"]`)
  const bagRegion = () => screen.getByRole('region', { name: '가방' })
  beforeEach(() => {
    roomGate.joins = []
    roomGate.peers = []
    roomGate.hidden = false
    authGate.admin = false
  })

  test('자랑하기: 물고기를 누르면 가방이 닫히고 6초 동안 들며, 내 이름표 아래 카드·tick show', async () => {
    const { container } = await mount(makeView({ bag: [mack] }), SAND)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(within(bagRegion()).getByRole('button', { name: '자랑하기' }))
    fireEvent.click(within(bagRegion()).getByRole('button', { name: /고등어 40cm/ }))
    expect(screen.queryByRole('region', { name: '가방' })).toBeNull()
    await advance(50)
    expect(lastScene().holding).toBe('mackerel')
    expect(lastTick().show).toBe('b:mackerel:40:0')
    const me = tagOf(container, 'u1')!
    expect(me.querySelector('.fish-peer-name')?.textContent).toBe('kane')
    expect(me.querySelector('.fish-peer-card')?.textContent).toBe(`고등어 40cm · ${price('mackerel', 40, false).toLocaleString('ko-KR')} JWD · 흔함`)
    await advance(6100)
    expect(lastScene().holding ?? null).toBeNull()
    expect(lastTick().show).toBeUndefined()
    expect(tagOf(container, 'u1')).toBeNull()
    expect(calls('lock')).toHaveLength(0)
  })

  test('잡은 직후 결과가 떠 있을 때 자랑해도 들고 있는다(결과가 끝나도 이어서)', async () => {
    const view = makeView({ rodTier: 3 })
    await castAndWait(view, 3000)
    const fish = { id: 919, origin: 'normal' as const, species: 'grouper', sizeCm: 100, perfect: false, locked: true as const }
    route({
      hook: () => ok(view, { species: 'grouper', sizeCm: 100 }),
      resolve: () => ok({ ...view, bag: [mack, fish], dex: { grouper: { count: 1, maxCm: 100 } }, legends: ['grouper'] }, { caught: fish }),
    })
    await advance(3100)
    press()
    release()
    await flush()
    vi.mocked(barResult).mockImplementation(() => 'caught')
    await advance(200 + MIN_FIGHT_MS)
    expect(screen.getByText('전설의 물고기!')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(within(bagRegion()).getByRole('button', { name: '자랑하기' }))
    fireEvent.click(within(bagRegion()).getByRole('button', { name: /고등어 40cm/ }))
    await advance(50)
    expect(lastScene().holding).toBe('mackerel')
    await advance(2600)
    expect(screen.queryByText('전설의 물고기!')).not.toBeInTheDocument()
    expect(lastScene().holding).toBe('mackerel')
  })

  test('자랑 중에 걸으면 바로 끝난다', async () => {
    await mount(makeView({ bag: [mack] }), SAND)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(within(bagRegion()).getByRole('button', { name: '자랑하기' }))
    fireEvent.click(within(bagRegion()).getByRole('button', { name: /고등어 40cm/ }))
    await advance(50)
    expect(lastScene().holding).toBe('mackerel')
    key('ArrowRight', true)
    await advance(100)
    key('ArrowRight', false)
    expect(lastScene().holding ?? null).toBeNull()
  })

  test('친구 show: 자랑이면 머리 위 물고기와 카드, 이모트면 이모트, 잘못된 값은 무시', async () => {
    roomGate.peers = [peer({ show: 'b:mackerel:40:1' }), peer({ id: 'u3', handle: 'kim', show: 'e:lol' }), peer({ id: 'u4', handle: 'lee', show: 'b:mackerel:999:0' })]
    const { container } = await mount(makeView(), SAND)
    await advance(50)
    const others = lastScene().others ?? []
    expect(others.map((o) => o.holding ?? null)).toEqual(['mackerel', null, null])
    expect(tagOf(container, 'u2')!.querySelector('.fish-peer-card')?.textContent).toContain('고등어 ★퍼펙트 40cm')
    expect(tagOf(container, 'u3')!.querySelector('.fish-peer-emote')?.textContent).toBe('😂')
    expect(tagOf(container, 'u4')!.querySelector('.fish-peer-card')).toBeNull()
  })

  test('이모트: 고르면 3초 동안 내 머리 위에 뜨고 tick show', async () => {
    const { container } = await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '이모트' }))
    fireEvent.click(screen.getByRole('button', { name: '👍' }))
    await advance(50)
    expect(lastTick().show).toBe('e:like')
    expect(tagOf(container, 'u1')!.querySelector('.fish-peer-emote')?.textContent).toBe('👍')
    await advance(3100)
    expect(lastTick().show).toBeUndefined()
  })

  test('버리기: 확인 줄의 환경부담금으로 discard를 보내고 알린다; 잠긴 물고기는 버릴 수 없다', async () => {
    const locked = { ...mack, sizeCm: 30, locked: true as const }
    const view = makeView({ gold: 1000, bag: [mack, locked] })
    await mount(view, SAND)
    const fee = discardFee(mack, [])
    route({ discardMany: () => ok({ ...view, gold: 1000 - fee, bag: [locked] }, { fee, n: 1 }) })
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(within(bagRegion()).getByRole('button', { name: '버리기' }))
    expect(within(bagRegion()).getByRole('button', { name: /고등어 30cm/ })).toBeDisabled()
    fireEvent.click(within(bagRegion()).getByRole('button', { name: /고등어 40cm/ }))
    const trashFee = discardFee(mack, [], 'trash')
    expect(within(bagRegion()).getByText(`고등어 40cm 버리기 · 환경부담금 ${fee.toLocaleString('ko-KR')} JWD · 쓰레기통에 버리면 ${trashFee.toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
    fireEvent.click(within(bagRegion()).getByRole('button', { name: '버리기 확인' }))
    await flush()
    expect(calls('discardMany')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'discardMany', items: [{ index: 0, id: 918, species: 'mackerel', sizeCm: 40 }], fee, at: 'bag' } }])
    expect(screen.getByText(`버렸습니다 · 환경부담금 ${fee.toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
  })
})

describe('여러 마리 버리기 (v21)', () => {
  let fid = 0
  const fish = (species: string, sizeCm: number, extra: Partial<Fish> = {}): Fish => ({ id: ++fid, origin: 'normal', species, sizeCm, perfect: false, ...extra })
  const bag = [fish('mackerel', 40), fish('anchovy', 12), fish('mackerel', 30, { locked: true }), fish('goby', 15)]
  const region = () => screen.getByRole('region', { name: '가방' })
  const won = (n: number) => `${n.toLocaleString('ko-KR')} JWD`
  test('두 마리를 골라 확인 한 번 → discardMany 한 번, 합계 요금, 다시 누르면 선택 해제', async () => {
    const view = makeView({ gold: 10000, bag })
    await mount(view, SAND)
    const fee = discardFee(bag[0], []) + discardFee(bag[3], [])
    route({ discardMany: () => ok({ ...view, gold: 10000 - fee, bag: [bag[1], bag[2]] }, { fee, n: 2 }) })
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(within(region()).getByRole('button', { name: '버리기' }))
    fireEvent.click(within(region()).getByRole('button', { name: /고등어 40cm/ }))
    fireEvent.click(within(region()).getByRole('button', { name: /멸치 12cm/ }))
    fireEvent.click(within(region()).getByRole('button', { name: /망둥어 15cm/ }))
    fireEvent.click(within(region()).getByRole('button', { name: /멸치 12cm/ }))
    expect(within(region()).getByRole('button', { name: /멸치 12cm/ })).toHaveAttribute('aria-pressed', 'false')
    const trash = discardFee(bag[0], [], 'trash') + discardFee(bag[3], [], 'trash')
    expect(within(region()).getByText(`2마리 버리기 · 환경부담금 ${won(fee)} · 쓰레기통에 버리면 ${won(trash)}`)).toBeInTheDocument()
    fireEvent.click(within(region()).getByRole('button', { name: '버리기 확인' }))
    await flush()
    expect(calls('discardMany')).toEqual([{ game: 'fishing', action: 'act', payload: {
      type: 'discardMany', items: [{ index: 0, id: 1, species: 'mackerel', sizeCm: 40 }, { index: 3, id: 4, species: 'goby', sizeCm: 15 }], fee, at: 'bag',
    } }])
    expect(screen.getByText(`2마리 버렸습니다 · 환경부담금 ${won(fee)}`)).toBeInTheDocument()
  })
  test('잠기지 않은 것 모두 선택(잠긴 것 제외)·선택 해제', async () => {
    await mount(makeView({ gold: 10000, bag }), SAND)
    fireEvent.click(screen.getByRole('button', { name: '가방' }))
    fireEvent.click(within(region()).getByRole('button', { name: '버리기' }))
    fireEvent.click(within(region()).getByRole('button', { name: '잠기지 않은 것 모두 선택' }))
    const fee = [0, 1, 3].reduce((a, i) => a + discardFee(bag[i], []), 0)
    expect(within(region()).getByText(new RegExp(`^3마리 버리기 · 환경부담금 ${won(fee)}`))).toBeInTheDocument()
    expect(within(region()).getByRole('button', { name: /고등어 30cm/ })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(within(region()).getByRole('button', { name: '선택 해제' }))
    expect(within(region()).queryByRole('button', { name: '버리기 확인' })).not.toBeInTheDocument()
  })
})

describe('마을회관 냉장고·쓰레기통 (v18)', () => {
  const mk = (sizeCm: number) => ({ id: 920, origin: 'normal' as const, species: 'mackerel', sizeCm, perfect: false })
  const act1 = async () => {
    pointer('down', actionButton(), 2)
    pointer('up', actionButton(), 2)
    await advance(300)
  }
  test('냉장고 앞: 행동 냉장고 → 창(1/15), 넣기 → store, 꺼내기 → takeOut', async () => {
    stubTouch()
    const view = makeView({ bag: [mk(30)], fridge: [mk(50)] })
    await mount(view, { area: 'hall', pos: tileCenter(13, 2), facing: 'right' })
    expect(actionButton()).toHaveTextContent('냉장고')
    await act1()
    const panel = screen.getByRole('region', { name: '냉장고' })
    expect(within(panel).getByText('냉장고 1/15')).toBeInTheDocument()
    route({ store: () => ok({ ...view, bag: [], fridge: [mk(50), mk(30)] }), takeOut: () => ok(view) })
    fireEvent.click(within(panel).getByRole('button', { name: /^고등어 30cm 넣기/ }))
    await flush()
    expect(calls('store')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'store', index: 0, id: 920, species: 'mackerel', sizeCm: 30 } }])
    fireEvent.click(within(screen.getByRole('region', { name: '냉장고' })).getByRole('button', { name: /^고등어 50cm 꺼내기/ }))
    await flush()
    expect(calls('takeOut')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'takeOut', index: 0, id: 920, species: 'mackerel', sizeCm: 50 } }])
  })

  test('냉장고가 바뀌었으면(다른 탭) 안내하고 다시 불러와 목록을 새로 그린다; 가방 가득은 한국어 안내', async () => {
    stubTouch()
    const view = makeView({ bag: [mk(30)], fridge: [mk(50)] })
    await mount(view, { area: 'hall', pos: tileCenter(13, 2), facing: 'right' })
    await act1()
    const fresh = makeView({ bag: [mk(30)], fridge: [mk(60)] })
    route({ takeOut: () => Promise.reject(new ApiError('fridge_changed', 400)), load: () => ok(fresh) })
    fireEvent.click(within(screen.getByRole('region', { name: '냉장고' })).getByRole('button', { name: /^고등어 50cm 꺼내기/ }))
    await flush()
    await flush()
    expect(screen.getByText('냉장고가 바뀌었습니다. 다시 골라 주세요')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '냉장고' })).getByRole('button', { name: /^고등어 60cm 꺼내기/ })).toBeInTheDocument()
    route({ takeOut: () => Promise.reject(new ApiError('bag_full', 400)), load: () => ok(fresh) })
    fireEvent.click(within(screen.getByRole('region', { name: '냉장고' })).getByRole('button', { name: /^고등어 60cm 꺼내기/ }))
    await flush()
    await flush()
    expect(screen.getByText('가방이 가득 찼습니다')).toBeInTheDocument()
  })

  test('낚시가 걸려 있으면(남은 pending) 냉장고 버튼이 꺼지고 이유를 알린다', async () => {
    stubTouch()
    await mount(makeView({ bag: [mk(30)], pending: pending() }), { area: 'hall', pos: tileCenter(13, 2), facing: 'right' })
    await act1()
    expect(within(screen.getByRole('region', { name: '냉장고' })).getByText('낚시를 마친 뒤에 쓸 수 있습니다')).toBeInTheDocument()
  })

  test('쓰레기통 앞: 행동 쓰레기통 → 버리기 모드, 5% 요금으로 at trash', async () => {
    stubTouch()
    const view = makeView({ gold: 1000, bag: [mk(40)] })
    await mount(view, { area: 'hall', pos: tileCenter(11, 2), facing: 'left' })
    expect(actionButton()).toHaveTextContent('쓰레기통')
    await act1()
    const fee = discardFee(mk(40), [], 'trash')
    route({ discardMany: () => ok({ ...view, gold: 1000 - fee, bag: [] }, { fee, n: 1 }) })
    const bin = screen.getByRole('region', { name: '가방' })
    expect(screen.getByRole('heading', { name: '쓰레기통' })).toBeInTheDocument()
    fireEvent.click(within(bin).getByRole('button', { name: /고등어 40cm 버리기/ }))
    expect(within(bin).getByText(`고등어 40cm 버리기 · 환경부담금 ${fee.toLocaleString('ko-KR')} JWD`)).toBeInTheDocument()
    fireEvent.click(within(bin).getByRole('button', { name: '버리기 확인' }))
    await flush()
    expect(calls('discardMany')).toEqual([{ game: 'fishing', action: 'act', payload: { type: 'discardMany', items: [{ index: 0, id: 920, species: 'mackerel', sizeCm: 40 }], fee, at: 'trash' } }])
  })
})

describe('fishing Game: 말풍선 (설계 2026-11-25-fishing-chat)', () => {
  const peer = (over: Record<string, unknown> = {}) => ({
    id: 'u2', handle: 'son', x: SAND.pos.x, y: SAND.pos.y, facing: 'down', moving: false, act: 'walk', outfit: '{}', ...over,
  })
  const lastTick = () => roomGate.joins.at(-1)!.room.tick.mock.calls.at(-1)![1] as { show?: string }
  const tagOf = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`span.fish-peer-tag[data-id="${id}"]`)
  const say = (text: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: '할 말' }), { target: { value: text } })
    fireEvent.click(screen.getByRole('button', { name: '보내기' }))
  }
  beforeEach(() => {
    roomGate.joins = []
    roomGate.peers = []
    roomGate.hidden = false
    authGate.admin = false
  })

  test('3D 가방 안에서도 T·Y와 숫자 도구가 동작하고 Esc는 소통 창부터 닫는다', async () => {
    stubLiveRenderer()
    const restore = stubStage({ width: 1280, innerH: 720 })
    try {
      const r = await mount(makeView({ isle: newIsle('crescent') }))
      await vi.dynamicImportSettled()
      await advance(50)
      fireEvent.keyDown(window, { code: 'KeyE' })
      const dialog = screen.getByRole('dialog', { name: '가방' })
      const button = (name: string | RegExp) => within(dialog).getByRole('button', { name })
      fireEvent.keyDown(dialog, { code: 'Digit3' })
      expect(button(/곡괭이/)).toHaveAttribute('aria-pressed', 'true')
      fireEvent.keyDown(dialog, { code: 'KeyT' })
      const chat = within(dialog).getByRole('textbox', { name: '할 말' })
      expect(chat).toHaveFocus()
      fireEvent.keyDown(chat, { code: 'Digit1' })
      fireEvent.keyDown(chat, { code: 'KeyY' })
      fireEvent.keyDown(chat, { key: 'Escape', isComposing: true })
      expect(chat).toHaveFocus()
      expect(button(/곡괭이/)).toHaveAttribute('aria-pressed', 'true')
      say('부두에서 만나자')
      await advance(50)
      expect(lastTick().show).toBe('c:부두에서 만나자')
      fireEvent.keyDown(chat, { key: 'Escape' })
      expect(chat).not.toBeInTheDocument()
      expect(dialog).toHaveFocus()
      fireEvent.keyDown(dialog, { code: 'KeyY' })
      expect(button('👍')).toHaveFocus()
      fireEvent.click(button('👍'))
      await advance(50)
      expect(lastTick().show).toBe('e:like')
      expect(dialog).toHaveFocus()
      fireEvent.click(button('이모트'))
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(dialog).toHaveFocus()
      expect(screen.queryByRole('group', { name: '이모트' })).toBeNull()
      fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
      expect(button('전체화면')).toHaveFocus()
      fireEvent.keyDown(button('전체화면'), { key: 'Tab' })
      expect(button('닫기')).toHaveFocus()
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(r.container.querySelector('.fish')).toHaveFocus()
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(calls('cast')).toHaveLength(0)
    } finally {
      restore()
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('3D 터치 화면에서 지도를 열고 도구·소통을 쓴 뒤 가방으로 바로 전환한다', async () => {
    stubTouch()
    stubLiveRenderer()
    const restore = stubStage({ width: 390, innerH: 844 })
    try {
      await mount(makeView({ isle: newIsle('crescent') }))
      await vi.dynamicImportSettled()
      await advance(50)
      const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
      click('메뉴')
      click('지도')
      const map = screen.getByRole('dialog', { name: '지도' })
      click(/도끼/)
      expect(within(map).getByRole('button', { name: /도끼/ })).toHaveAttribute('aria-pressed', 'true')
      click('소통·화면')
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(within(map).getByRole('button', { name: '소통·화면' })).toHaveFocus()
      click('소통·화면')
      click('말')
      expect(within(map).getByRole('textbox', { name: '할 말' })).toHaveFocus()
      say('지도 보는 중')
      await advance(50)
      expect(lastTick().show).toBe('c:지도 보는 중')
      click('말 입력 닫기')
      expect(map).toHaveFocus()
      click('소통·화면')
      click('이모트')
      click('🎣')
      await advance(50)
      expect(lastTick().show).toBe('e:fish')
      expect(map).toHaveFocus()
      click('메뉴')
      click('가방')
      const bag = screen.getByRole('dialog', { name: '가방' })
      expect(bag).toHaveFocus()
      fireEvent.click(within(bag).getByRole('tab', { name: '재료' }))
      expect(within(bag).getAllByRole('group', { name: '도구' })).toHaveLength(1)
      click('닫기')
      expect(screen.getByRole('button', { name: /도끼/ })).toHaveAttribute('aria-pressed', 'true')
    } finally {
      restore()
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('말 → 입력 → 보내기: 5초 동안 내 머리 위 말풍선과 tick show, 입력칸은 비고 열린 채', async () => {
    const { container } = await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '말' }))
    say('  안녕\n 친구들 ')
    await advance(50)
    expect(lastTick().show).toBe('c:안녕 친구들')
    expect(tagOf(container, 'u1')!.querySelector('.fish-peer-say')?.textContent).toBe('안녕 친구들')
    expect(screen.getByRole('textbox', { name: '할 말' })).toHaveValue('')
    await advance(5100)
    expect(lastTick().show).toBeUndefined()
  })

  test('빈 입력칸(공백만 포함)에서 엔터를 치면 말 입력칸이 닫히고 아무것도 보내지 않는다', async () => {
    await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '말' }))
    fireEvent.change(screen.getByRole('textbox', { name: '할 말' }), { target: { value: '   ' } })
    fireEvent.submit(screen.getByRole('textbox', { name: '할 말' }))
    await advance(50)
    expect(screen.queryByRole('textbox', { name: '할 말' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '말' })).toHaveAttribute('aria-pressed', 'false')
    expect(lastTick().show).toBeUndefined()
  })

  test('3초 안에 다시 말하면 보내지 않고 알린다; 3초 뒤에는 된다', async () => {
    await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '말' }))
    say('하나')
    await advance(1000)
    say('둘')
    await advance(50)
    expect(lastTick().show).toBe('c:하나')
    expect(screen.getByText('잠시 뒤에 다시 말할 수 있습니다')).toBeInTheDocument()
    await advance(2100)
    say('셋')
    await advance(50)
    expect(lastTick().show).toBe('c:셋')
  })

  test('빈 말은 보내지 않는다; 입력칸은 40자까지', async () => {
    await mount(makeView(), SAND)
    fireEvent.click(screen.getByRole('button', { name: '말' }))
    expect(screen.getByRole('textbox', { name: '할 말' })).toHaveAttribute('maxLength', '40')
    say('   ')
    await advance(50)
    expect(lastTick().show).toBeUndefined()
  })

  test('친구 말풍선', async () => {
    roomGate.peers = [peer({ show: 'c:3:2로 이김' })]
    const { container } = await mount(makeView(), SAND)
    await advance(50)
    expect(tagOf(container, 'u2')!.querySelector('.fish-peer-say')?.textContent).toBe('3:2로 이김')
  })
})


describe('마을회관', () => {
  const at = (tx: number, ty: number, facing: Facing): At => ({ area: 'hall', pos: tileCenter(tx, ty), facing })
  const act1 = async () => {
    pointer('down', actionButton(), 2)
    pointer('up', actionButton(), 2)
    await advance(300)
  }
  const board = (gameId: string, title: string, label: string, rows: { handle: string; text: string; detail: string | null; avatar: string | null }[] = []) =>
    ({ gameId, group: 'free', key: 'free', title, label, rows })
  beforeEach(() => { fameGate.load = null })

  test('노트북 앞: 행동 노트북 → onOpenGames 한 번', async () => {
    stubTouch()
    const onOpenGames = vi.fn()
    localStorage.setItem(POS_KEY, JSON.stringify(at(16, 11, 'down')))
    route({ load: () => ok(makeView()) })
    render(<Game gameId="fishing" onOpenGames={onOpenGames} />)
    await flush()
    expect(actionButton()).toHaveTextContent('노트북')
    await act1()
    expect(onOpenGames).toHaveBeenCalledTimes(1)
  })

  test('로비 게시판 앞(위를 봄): 행동 일기예보 → 일기예보 창(지금 날씨·앞으로 3시간)', async () => {
    stubTouch()
    await mount(makeView(), at(6, 1, 'up'))
    expect(actionButton()).toHaveTextContent('일기예보')
    await act1()
    const panel = screen.getByRole('region', { name: '일기예보' })
    expect(within(panel).getByTestId('fish-forecast-now')).toHaveTextContent(/지금 .+ · \d+분 남음/)
    expect(within(panel).getByRole('list', { name: '앞으로 3시간' }).children.length).toBeGreaterThan(0)
  })

  test('잠긴 6번 문 앞: 행동 살펴보기 → 안내', async () => {
    stubTouch()
    await mount(makeView(), at(11, 10, 'down'))
    expect(actionButton()).toHaveTextContent('살펴보기')
    await act1()
    expect(screen.getByText('곤의 라면가게 · 준비 중입니다')).toBeInTheDocument()
  })

  test('엘리베이터에서 내 전시관과 1층을 오가고 3·4층은 공사 중으로 남는다', async () => {
    stubTouch()
    await mount(makeView(), at(37, 4, 'right'))
    expect(actionButton()).toHaveTextContent('엘리베이터')
    await act1()
    expect(screen.getByRole('region', { name: '엘리베이터' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /1층/ })).toBeDisabled()
    for (const f of ['3층', '4층']) expect(screen.getByRole('button', { name: new RegExp(f) })).toBeDisabled()
    expect(screen.getAllByText('공사 중')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: '내 전시관' }))
    await advance(1500)
    expect(lastScene().map.id).toBe('hall2')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 37, ty: 4 })
    key('ArrowRight', true)
    await advance(60)
    key('ArrowRight', false)
    await advance(50)
    expect(actionButton()).toHaveTextContent('엘리베이터')
    await act1()
    expect(screen.getByRole('button', { name: '내 전시관' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '친구 전시관' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: '1층' }))
    await advance(1500)
    expect(lastScene().map.id).toBe('hall')
  })

  test('명예의 전당 게임 액자: 불러온 게시판의 첫 게임, 다음으로 넘김, 비었으면 안내', async () => {
    stubTouch()
    fameGate.load = () => Promise.resolve({
      records: [],
      site: [board('ball-run', '볼 런', '최고 점수', [{ handle: 'son', text: '9점', detail: null, avatar: null }]), board('yacht', '요트 다이스', '레이팅')],
    })
    await mount(makeView(), at(21, 2, 'up'))
    expect(actionButton()).toHaveTextContent('보기')
    await act1()
    await flush()
    const panel = screen.getByRole('region', { name: '명예의 전당' })
    expect(screen.queryByText(/친구 전시관/)).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(within(panel).getByText('볼 런 · 최고 점수')).toBeInTheDocument()
    expect(within(panel).getByText('son')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: '다음' }))
    expect(within(panel).getByText('요트 다이스 · 레이팅')).toBeInTheDocument()
    expect(within(panel).getByText('아직 기록이 없습니다')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: '다음' })).toBeDisabled()
  })

  test('게시판이 없는 빈 벽 액자 칸(사이트 게시판 수 이상)에서는 보기가 없다', async () => {
    stubTouch()
    fameGate.load = () => Promise.resolve({ records: [], site: [board('ball-run', '볼 런', '최고 점수')] })
    await mount(makeView(), at(30, 2, 'up'))
    await advance(50)
    expect(actionButton()).toHaveTextContent('낚시')
    expect(actionButton()).toHaveAttribute('aria-disabled', 'true')
  })

  test('명예의 전당 불러오기 실패: 안내, 회관은 그대로', async () => {
    stubTouch()
    fameGate.load = () => Promise.reject(new Error('down'))
    await mount(makeView(), at(24, 2, 'up'))
    await act1()
    await flush()
    expect(within(screen.getByRole('region', { name: '명예의 전당' })).getByText('불러오지 못했습니다')).toBeInTheDocument()
  })

  test('회관에 있으면 장면에 액자 목록이 넘어간다', async () => {
    fameGate.load = () => Promise.resolve({ records: [], site: [board('ball-run', '볼 런', '최고 점수')] })
    await mount(makeView(), at(5, 9, 'down'))
    await advance(50)
    expect(lastScene().fame?.map((f) => f.tx)).toEqual([16, 18, 19, 20, 21])
  })

  test('회관 안에서는 낚시 버튼이 꺼져 있다', async () => {
    stubTouch()
    await mount(makeView(), at(5, 9, 'down'))
    expect(actionButton()).toHaveTextContent('낚시')
    expect(actionButton()).toHaveAttribute('aria-disabled', 'true')
  })

  test('계단: 1층 계단 입구로 걸어 들어가면 바로 2층 같은 자리, 2층 계단으로 들어가면 다시 1층 (37,12)', async () => {
    await mount(makeView(), at(37, 12, 'right'))
    key('ArrowRight', true)
    await advance(300)
    key('ArrowRight', false)
    await advance(1500)
    expect(lastScene().map.id).toBe('hall2')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 37, ty: 12 })
    key('ArrowRight', true)
    await advance(300)
    key('ArrowRight', false)
    await advance(1500)
    expect(lastScene().map.id).toBe('hall')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 37, ty: 12 })
  })

  test('마을 오른쪽 문으로 걸어 들어가면 회관 오른쪽 출입구 (32,16), 그 아래 출구로 나가면 오른쪽 문 앞 (13,8)', async () => {
    await mount(makeView(), { area: 'village', pos: tileCenter(13, 8), facing: 'up' })
    key('ArrowUp', true)
    await advance(400)
    key('ArrowUp', false)
    await advance(1500)
    expect(lastScene().map.id).toBe('hall')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 32, ty: 16 })
    key('ArrowDown', true)
    await advance(400)
    key('ArrowDown', false)
    await advance(1500)
    expect(lastScene().map.id).toBe('village')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 13, ty: 8 })
  })
})

describe('엘리베이터에서 친구 전시관 구경', () => {
  const host = { id: '00000000-0000-0000-0000-0000000000bb', handle: 'mj' }
  const hostRoom = 'hall2-000000000000000000000000000000bb'
  const visit = { owner: host, view: { gallery: {
    exhibits: ['golden-mandarin', 'dragon-king'], shinyExhibits: ['golden-mandarin'],
    expansions: 3, theme: 'sea', projects: ['sea-bg', 'sea-floor'],
  } } }
  const { tx, ty, facing } = HALL_ELEVATOR_ENTRY
  const lift = (area: 'hall' | 'hall2'): At => ({ area, pos: tileCenter(tx, ty), facing: 'right' })
  const own = () => makeView({
    legends: ['grouper'], dex: { grouper: { count: 3, maxCm: 110, shinyCount: 1 } },
    gallery: { ...newGallery(), exhibits: ['grouper'] },
  })
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  async function walk(code: string, tiles: number) {
    key(code, true)
    await advance(Math.round(tiles * TILE * 1000 / WALK_SPEED))
    key(code, false)
    await advance(50)
  }
  async function interact() {
    press()
    release()
    await advance(300)
  }
  async function requestVisit() {
    await interact()
    expect(worldPlayers).not.toHaveBeenCalledWith('fishing', 'dex')
    click('친구 전시관')
    await flush()
    expect(worldPlayers).toHaveBeenCalledWith('fishing', 'dex')
    expect(within(screen.getByRole('region', { name: '엘리베이터' })).getByRole('searchbox')).toBeInTheDocument()
    click('mj의 전시관')
    await flush()
    expect(worldVisit).toHaveBeenCalledWith('fishing', host.id)
  }
  beforeEach(() => {
    fameGate.load = null
    roomGate.joins = []
    roomGate.peers = []
    roomGate.hidden = false
    vi.mocked(worldPlayers).mockReset().mockImplementation(async (_, key) => key === 'dex' ? [{ ...host, avatar: null }] : [])
    vi.mocked(worldVisit).mockReset().mockResolvedValue(visit)
  })

  test.each(['2D', '3D'])('%s에서 전시 색상·테마·확장과 방을 바꾸고 내 위치·전시를 보존한다', async (mode) => {
    const live = mode === '3D' ? stubLiveRenderer() : null
    const frame = () => live ? live.draw.mock.calls.at(-1)![0] : lastScene()
    try {
      await mount(own(), lift('hall2'))
      if (live) await vi.dynamicImportSettled()
      await advance(50)
      const before = localStorage.getItem(POS_KEY)
      const mine = frame().gallery
      expect(mine?.exhibits).toEqual([{ species: 'grouper', ...HALL2_PEDESTALS.grouper }])
      worldMock.mockClear() // 최초 접속 시의 dailyOpen은 관람과 무관하다.
      await requestVisit()
      await advance(500)
      expect(frame().map.id).toBe('hall2')
      expect(frame().player).toMatchObject({ pos: tileCenter(tx, ty), facing })
      expect(frame().gallery).toEqual({
        exhibits: [
          { ...HALL2_PEDESTALS['golden-mandarin'], species: 'golden-mandarin', shiny: true },
          { ...HALL2_PEDESTALS['dragon-king'], species: 'dragon-king' },
        ],
        tape: HALL2_WINGS.slice(3), theme: { id: 'sea', floor: true, light: false },
      })
      expect(roomGate.joins.at(-1)?.area).toBe(hostRoom)
      expect(presGate.joins.at(-1)?.p.update.mock.calls.at(-1)?.[0].area).toBe(hostRoom)
      // 승강기에서 유리문(35,14)을 지나 데스크로 간다.
      await walk('ArrowDown', 14 - ty)
      await walk('ArrowLeft', tx - HALL2_DESK.tx)
      await walk('ArrowUp', 14 - HALL2_DESK.ty - 1)
      await interact()
      expect(screen.getByText('색이 다른 황금 쏘가리')).toBeInTheDocument()
      expect(screen.queryByRole('group', { name: /전시 색상/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('list', { name: '전시' })).not.toBeInTheDocument()
      expect(screen.queryByText(/다른 전시관 구경|친구 전시관/)).not.toBeInTheDocument()
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
      click('닫기')
      expect(localStorage.getItem(POS_KEY)).toBe(before)
      click('내 전시관으로')
      await advance(500)
      expect(frame().gallery).toEqual(mine)
      expect(roomGate.joins.at(-1)?.area).toBe('hall2-u1')
      expect(screen.queryByRole('button', { name: '내 전시관으로' })).not.toBeInTheDocument()
      await interact()
      expect(screen.getByRole('list', { name: '전시' })).toBeInTheDocument()
      expect(screen.queryByText(/친구 전시관/)).not.toBeInTheDocument()
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
      expect(worldMock).not.toHaveBeenCalled()
    } finally {
      if (live) vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('1층에서 친구 전시관에 도착한 뒤 계단으로 내려갔다가 올라오면 내 전시관이다', async () => {
    await mount(own(), lift('hall'))
    await advance(50)
    const before = localStorage.getItem(POS_KEY)
    await requestVisit()
    await advance(500)
    expect(lastScene().map.id).toBe('hall2')
    expect(roomGate.joins.at(-1)?.area).toBe(hostRoom)
    expect(localStorage.getItem(POS_KEY)).toBe(before)
    await walk('ArrowDown', 12 - ty)
    await walk('ArrowRight', 1)
    await advance(500)
    expect(lastScene().map.id).toBe('hall')
    expect(roomGate.joins.at(-1)?.area).toBe('hall')
    expect(screen.queryByRole('button', { name: '내 전시관으로' })).not.toBeInTheDocument()
    await walk('ArrowRight', 1)
    await advance(500)
    expect(lastScene().gallery?.exhibits.map((e) => e.species)).toEqual(['grouper'])
    expect(roomGate.joins.at(-1)?.area).toBe('hall2-u1')
  })

  test('방문 중인 전시관을 중복 선택할 수 없고 같은 층의 내 전시관으로 갈 수 있다', async () => {
    await mount(own(), lift('hall2'))
    await requestVisit()
    await advance(500)
    await walk('ArrowRight', 1)
    await interact()
    click('친구 전시관')
    await flush()
    expect(screen.getByRole('button', { name: /mj의 전시관/ })).toBeDisabled()
    click('뒤로')
    click('내 전시관')
    await advance(500)
    expect(lastScene().player).toMatchObject({ pos: tileCenter(tx, ty), facing })
    expect(lastScene().gallery?.exhibits.map((e) => e.species)).toEqual(['grouper'])
    expect(roomGate.joins.at(-1)?.area).toBe('hall2-u1')
    expect(worldVisit).toHaveBeenCalledTimes(1)
  })

  test.each(['뒤로', '닫기', '친구 전시관'])('방문 요청을 %s 버튼으로 취소하면 늦은 응답을 무시한다', async (cancel) => {
    let resolveVisit!: (v: typeof visit) => void
    vi.mocked(worldVisit).mockReturnValueOnce(new Promise((resolve) => { resolveVisit = resolve }))
    await mount(own(), lift('hall2'))
    await requestVisit()
    click(cancel)
    resolveVisit(visit)
    await flush()
    await advance(500)
    expect(lastScene().gallery?.exhibits.map((e) => e.species)).toEqual(['grouper'])
    expect(roomGate.joins.map((j) => j.area)).toEqual(['hall2-u1'])
    expect(screen.queryByRole('button', { name: '내 전시관으로' })).not.toBeInTheDocument()
  })
})

describe('내 섬 A단계 (내 섬 설계 §5)', () => {
  const VILLAGE_DOCK = VILLAGE.docks[0]
  const AT_VILLAGE_DOCK: At = { area: 'village', pos: tileCenter(VILLAGE_DOCK.front.tx, VILLAGE_DOCK.front.ty), facing: VILLAGE_DOCK.front.facing }
  const boatPanel = () => screen.getByRole('region', { name: '배' })
  const isleChoosePanel = () => screen.getByRole('region', { name: '섬 고르기' })
  const FRIEND = '00000000-0000-0000-0000-0000000000bb'
  const playersMock = vi.mocked(worldPlayers)
  const visitMock = vi.mocked(worldVisit)
  async function interact() {
    press()
    release()
    await advance(300)
  }
  async function openBoat(view: View) {
    await mount(view, AT_VILLAGE_DOCK)
    await advance(50)
    await interact()
  }
  beforeEach(() => {
    roomGate.joins = []
    roomGate.peers = []
    roomGate.hidden = false
    playersMock.mockReset().mockResolvedValue([])
    visitMock.mockReset()
  })

  test('마을 선착장 → 배 창: 섬·내 섬·친구 섬', async () => {
    await openBoat(makeView())
    const panel = boatPanel()
    expect(screen.getByRole('heading', { name: '배' })).toBeInTheDocument()
    for (const name of ['섬', '내 섬', '친구 섬']) expect(within(panel).getByRole('button', { name })).toBeInTheDocument()
  })

  test('친구 섬: 목록은 "{아이디}의 섬", 비면 안내', async () => {
    await openBoat(makeView())
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '친구 섬' }))
    await flush()
    expect(playersMock).toHaveBeenCalledWith('fishing', 'isle')
    expect(within(boatPanel()).getByText('아직 섬이 있는 친구가 없습니다')).toBeInTheDocument()
    cleanup()
    playersMock.mockResolvedValue([{ id: FRIEND, handle: 'mj', avatar: null }])
    await openBoat(makeView())
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '친구 섬' }))
    await flush()
    expect(within(boatPanel()).getByRole('button', { name: 'mj의 섬' })).toBeInTheDocument()
  })

  test('친구 섬 구경 실패면 창 안 안내, 마을 그대로', async () => {
    playersMock.mockResolvedValue([{ id: FRIEND, handle: 'mj', avatar: null }])
    visitMock.mockRejectedValue(new ApiError('no_save', 404))
    await openBoat(makeView())
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '친구 섬' }))
    await flush()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: 'mj의 섬' }))
    await flush()
    expect(within(boatPanel()).getByText('섬에 갈 수 없습니다')).toBeInTheDocument()
    await advance(400)
    expect(lastScene().map.id).toBe('village')
  })

  test('친구 섬: visit 뒤 페이드로 친구 모양 섬에 도착, 방은 isle-<친구 id>, 도착 알림, 위치 저장 안 함, 텐트 안내 없음', async () => {
    playersMock.mockResolvedValue([{ id: FRIEND, handle: 'mj', avatar: null }])
    visitMock.mockResolvedValue({ owner: { id: FRIEND, handle: 'mj' }, view: { isle: newIsle('twin'), outfit: DEFAULT_OUTFIT } })
    await openBoat(makeView())
    const before = localStorage.getItem(POS_KEY)
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '친구 섬' }))
    await flush()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: 'mj의 섬' }))
    await flush()
    expect(visitMock).toHaveBeenCalledWith('fishing', FRIEND)
    expect(screen.queryByRole('region', { name: '배' })).not.toBeInTheDocument()
    await advance(400)
    const arr = isleArrival('twin')
    expect(lastScene().map).toBe(isleMap('twin'))
    expect(lastScene().player.pos).toEqual(tileCenter(arr.tx, arr.ty))
    expect(screen.getByText('mj의 섬', { selector: '.fish-info' })).toBeInTheDocument()
    expect(roomGate.joins.at(-1)!.area).toBe('isle-000000000000000000000000000000bb')
    expect(localStorage.getItem(POS_KEY)).toBe(before)
    // 큰 지도: 섬에서는 내 자리를 마을 선착장 앞으로
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    expect(within(screen.getByRole('region', { name: '지도' })).getByRole('tab', { selected: true })).toHaveTextContent('바닷가 마을')
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    // 텐트 문 앞(20,18)까지 걸어가도 남의 섬이면 행동이 없다: (24,30) → 위 1칸 → 왼쪽 4칸 → 위 11칸
    const walk = async (code: string, tiles: number) => {
      key(code, true)
      await advance(Math.round((tiles * TILE * 1000) / WALK_SPEED))
      key(code, false)
      await advance(50)
    }
    await walk('ArrowUp', 1)
    await walk('ArrowLeft', 4)
    await walk('ArrowUp', 11)
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 20, ty: 18 })
    expect(screen.queryByText('스페이스로 살펴보기')).not.toBeInTheDocument()
    await interact()
    expect(screen.queryByText('텐트 안은 아직 들어갈 수 없습니다')).not.toBeInTheDocument()
  })

  test('내 섬(아직 안 고름) → 섬 고르기 창 → isleChoose 뒤 내 섬 도착(위치 저장, 방 isle-<내 id>)', async () => {
    const view = makeView()
    await openBoat(view)
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '내 섬' }))
    await advance(300)
    const panel = isleChoosePanel()
    expect(within(panel).getByText('고르면 바꿀 수 없습니다')).toBeInTheDocument()
    route({ isleChoose: () => ok({ ...view, isle: newIsle('crescent') }) })
    fireEvent.click(within(panel).getByRole('button', { name: '초승달 섬' }))
    await flush()
    expect(calls('isleChoose')[0]).toMatchObject({ payload: { type: 'isleChoose', layout: 'crescent' } })
    await advance(400)
    const arr = isleArrival('crescent')
    expect(lastScene().map).toBe(isleMap('crescent'))
    expect(JSON.parse(localStorage.getItem(POS_KEY)!)).toEqual({ area: 'isle', pos: tileCenter(arr.tx, arr.ty), facing: arr.facing })
    expect(screen.getByText('내 섬', { selector: '.fish-info' })).toBeInTheDocument()
    await advance(50)
    expect(roomGate.joins.at(-1)!.area).toBe('isle-u1')
  })

  test('섬 고르기 창을 닫거나 요청이 실패하면 출발하지 않는다', async () => {
    const view = makeView()
    await openBoat(view)
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '내 섬' }))
    await advance(300)
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    await advance(400)
    expect(lastScene().map.id).toBe('village')
    await interact()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '내 섬' }))
    await advance(300)
    route({ isleChoose: () => Promise.reject(new ApiError('already_chosen', 400)) })
    fireEvent.click(within(isleChoosePanel()).getByRole('button', { name: '쌍둥이 만 섬' }))
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('village')
  })

  test('응답을 기다리는 동안 창을 닫으면 응답이 와도 출발하지 않는다(구경·고르기)', async () => {
    playersMock.mockResolvedValue([{ id: FRIEND, handle: 'mj', avatar: null }])
    let resolveVisit: (v: unknown) => void = () => {}
    visitMock.mockImplementation(() => new Promise((r) => { resolveVisit = r as (v: unknown) => void }) as ReturnType<typeof worldVisit>)
    const view = makeView()
    await openBoat(view)
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '친구 섬' }))
    await flush()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: 'mj의 섬' }))
    await flush()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    resolveVisit({ owner: { id: FRIEND, handle: 'mj' }, view: { isle: newIsle('twin'), outfit: DEFAULT_OUTFIT } })
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('village')

    await interact()
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '내 섬' }))
    await advance(300)
    let resolveChoose: (v: unknown) => void = () => {}
    route({ isleChoose: () => new Promise((r) => { resolveChoose = r as (v: unknown) => void }) as ReturnType<Handler> })
    fireEvent.click(within(isleChoosePanel()).getByRole('button', { name: '초승달 섬' }))
    await flush()
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    resolveChoose({ view: { ...view, isle: newIsle('crescent') }, result: null, server_now: Date.now() })
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('village')
  })

  test('이미 고른 내 섬: 배 창의 내 섬은 바로 출발, 섬 선착장 → 마을 (42,28)', async () => {
    await openBoat(makeView({ isle: newIsle('twin') }))
    fireEvent.click(within(boatPanel()).getByRole('button', { name: '내 섬' }))
    await advance(400)
    expect(lastScene().map).toBe(isleMap('twin'))
    cleanup()
    const d = isleMap('twin').docks[0]
    await mount(makeView({ isle: newIsle('twin') }), { area: 'isle', pos: tileCenter(d.front.tx, d.front.ty), facing: d.front.facing })
    await advance(50)
    expect(lastScene().map).toBe(isleMap('twin'))
    await interact()
    await advance(400)
    expect(lastScene().map.id).toBe('village')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 42, ty: 28 })
  })

  test('내 섬 텐트 앞은 살펴보기(안내)', async () => {
    stubTouch()
    const tent = isleMap('crescent').fixtures[0].front
    await mount(makeView({ isle: newIsle('crescent') }), { area: 'isle', pos: tileCenter(tent.tx, tent.ty), facing: tent.facing })
    await advance(50)
    expect(actionButton()).toHaveTextContent('살펴보기')
  })
})

describe('내 섬 B단계: 캐기·작업대·개간 (설계 2026-11-26-my-isle-b §5.5)', () => {
  const workbenchPanel = () => screen.getByRole('region', { name: '작업대' })
  async function interact() {
    press()
    release()
    await advance(300)
  }
  const near = (layout: 'crescent' | 'twin', cleared: number, tx: number, ty: number): At | null => {
    const m = isleMap(layout, cleared)
    for (const [f, dx, dy] of [['up', 0, 1], ['down', 0, -1], ['left', 1, 0], ['right', -1, 0]] as const) {
      if (!feetBlocked(m, tileCenter(tx + dx, ty + dy).x, tileCenter(tx + dx, ty + dy).y, new Set(DEFAULT_AREAS))) return { area: 'isle', pos: tileCenter(tx + dx, ty + dy), facing: f }
    }
    return null
  }
  beforeEach(() => {
    roomGate.joins = []
    vi.mocked(worldPlayers).mockReset().mockResolvedValue([])
  })

  test('숲 오늘의 나무 앞: 행동 버튼 베기 → 벌목 창, 시작 뒤 좌우로 베고 끝나면 chop(log), 결과·그루터기', async () => {
    stubTouch()
    const at = nearChop()
    const day = kstDayOf(Date.now())
    const seed = chopSeed(day)
    const view = makeView({ areas: ['village', 'forest'], isle: { ...newIsle('crescent'), tools: { axe: 2, pick: 1, shovel: 1 } } })
    await mount(view, at)
    await advance(50)
    expect(actionButton()).toHaveTextContent('베기')
    pointer('down', actionButton(), 3)
    pointer('up', actionButton(), 3)
    await advance(50)
    expect(screen.getByRole('heading', { name: '오늘의 나무' })).toBeInTheDocument()
    expect(calls('chop')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: '시작' }))
    await advance(20)
    // 맞는 쪽(가지 반대) 셋, 틀린 쪽 하나, 키보드 A·D와 ←→
    const right = (k: number) => (1 - branchAt(seed, k)) as 0 | 1
    const code = (side: 0 | 1, alt: boolean) => (side === 0 ? (alt ? 'KeyA' : 'ArrowLeft') : alt ? 'KeyD' : 'ArrowRight')
    for (let k = 0; k < 3; k++) {
      fireEvent.keyDown(window, { code: code(right(k), k % 2 === 1) })
      await advance(150)
    }
    fireEvent.keyDown(window, { code: code((1 - right(3)) as 0 | 1, false) })
    await advance(100)
    expect(screen.getByText('멈칫!')).toBeInTheDocument()
    expect(document.querySelector('.fish-chop-count')).toHaveTextContent('3')
    const after = { ...view.isle!, mats: { wood: 2, stone: 0, iron: 0, crystal: 0, goldOre: 0 }, gathered: { day, ids: [at.tree.id] } }
    route({ chop: () => ok({ ...view, isle: after }, { res: 'wood', n: 2, base: 1, cuts: 3, misses: 1 }) })
    // 아무것도 안 하면 기력이 바닥나 끝나고 기록을 보낸다
    await advance(10_000)
    await flush()
    const sent = calls('chop')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ payload: { type: 'chop', id: at.tree.id } })
    const log = (sent[0] as unknown as { payload: { log: number[] } }).payload.log
    expect(log).toHaveLength(8)
    expect(log.filter((_, i) => i % 2 === 1)).toEqual([right(0), right(1), right(2), 1 - right(3)])
    expect(screen.getByText('나무 +1 × 도끼 2 = 2')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '확인' }))
    await advance(50)
    expect(lastScene().map.stumps).toEqual([{ tx: at.tree.tx, ty: at.tree.ty }])
    expect(lastScene().map.nodes).toEqual([])
  })

  test('옆 칸 나무: 반대쪽을 보고 있어도 행동 이름표 베기, 누르면 나무 쪽으로 돌아서서 벌목 창', async () => {
    stubTouch()
    const near = nearChop()
    const fm = forestMap(kstDayOf(Date.now()), [])
    // 앞 칸에 대상이 없는 다른 방향(옆 칸 나무만 닿는다)
    const opposite = (['up', 'right', 'down', 'left'] as const).find((f) => interactionAt(fm, near.pos, f, ALL_AREAS_OPEN) === null)!
    const at = { area: near.area, pos: near.pos, facing: opposite } as At
    const view = makeView({ areas: ['village', 'forest'], isle: newIsle('crescent') })
    const want = interactionNear(fm, at.pos, opposite, ALL_AREAS_OPEN) as { at: { kind: 'node'; id: string }; facing: Facing }
    expect(want.at.kind).toBe('node')
    await mount(view, at)
    await advance(50)
    expect(actionButton()).toHaveTextContent('베기')
    expect(lastScene().player.facing).toBe(opposite)
    pointer('down', actionButton(), 3)
    pointer('up', actionButton(), 3)
    await advance(50)
    expect(screen.getByRole('heading', { name: '오늘의 나무' })).toBeInTheDocument()
    expect(lastScene().player.facing).toBe(want.facing)
    expect(want.facing).not.toBe(opposite)
  })

  test('3D에서 대각선으로 걷고 옆 나무를 베면 휘두른 뒤에도 대상 쪽을 본다', async () => {
    const { draw } = stubLiveRenderer()
    const frame = () => draw.mock.calls.at(-1)![0]
    try {
      const near = nearChop()
      await mount(makeView({ areas: ['village', 'forest'], isle: newIsle('crescent') }), near)
      await vi.dynamicImportSettled()
      // 대상 반대쪽 대각선으로 걷는다. 3D는 휜 땅에 맞춰 입력을 돌리므로(ground-turn) 걸은 쪽은 정확한 45°가 아닐 수 있다
      const vertical = near.facing === 'up' ? 'KeyS' : 'KeyW'
      const horizontal = near.facing === 'right' ? 'KeyA' : 'KeyD'
      key(horizontal, true)
      key(vertical, true)
      await advance(50)
      key(vertical, false)
      key(horizontal, false)
      await advance(50)
      const before = frame().player
      expect(before.heading! % 2).toBe(1)
      expect(before.facing).not.toBe(near.facing)
      press()
      release()
      await advance(50)
      expect(frame().held).toBe('axe')
      expect(frame().swingMs).toBeGreaterThanOrEqual(0)
      expect(frame().player.facing).toBe(near.facing)
      await advance(350)
      expect(frame().swingMs).toBeNull()
      expect(frame().player).toMatchObject({ facing: near.facing, pos: before.pos })
      expect(frame().player.heading).toBeUndefined()
      expect(calls('chop')).toHaveLength(0)
    } finally {
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('판 도중 창을 닫으면 그때까지의 기록을 보낸다', async () => {
    const view = makeView({ areas: ['village', 'forest'], isle: newIsle('crescent') })
    const at = nearChop()
    await mount(view, at)
    await advance(50)
    press()
    release()
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '시작' }))
    await advance(200)
    route({ chop: () => ok(view, { res: 'wood', n: 0, base: 0, cuts: 0, misses: 0 }) })
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    await flush()
    expect(calls('chop')).toHaveLength(1)
    expect(calls('chop')[0]).toMatchObject({ payload: { type: 'chop', id: at.tree.id, log: [] } })
  })

  test('섬을 고르기 전에는 벌목 나무 앞에서 안내만, 요청은 없고 반짝이도 없다', async () => {
    await mount(makeView({ areas: ['village', 'forest'] }), nearChop())
    await advance(50)
    expect(lastScene().readyNodes).toBeUndefined()
    route({})
    press()
    release()
    await flush()
    expect(calls('chop')).toHaveLength(0)
    expect(screen.getByText('내 섬을 고르면 나무를 벨 수 있습니다')).toBeInTheDocument()
  })

  test('개간 구역 나무 앞: 살펴보기 → 작업대에서 개간하라는 안내', async () => {
    stubTouch()
    const [k] = [...isleZoneTiles('crescent')].find(([key]) => {
      const [x, y] = key.split(',').map(Number)
      return near('crescent', 0, x, y) !== null
    })!
    const [x, y] = k.split(',').map(Number)
    await mount(makeView({ isle: newIsle('crescent') }), near('crescent', 0, x, y))
    await advance(50)
    expect(actionButton()).toHaveTextContent('살펴보기')
    pointer('down', actionButton(), 3)
    pointer('up', actionButton(), 3)
    await advance(50)
    expect(screen.getByText('작업대에서 개간하면 치울 수 있습니다. 나무는 숲에서 베고 돌·철은 폐광에서 캐 주세요')).toBeInTheDocument()
  })

  test('내 섬은 Z·X·↺↻로 시점을 45°씩 돌리고, 걷기 입력은 화면 기준이다', async () => {
    await mount(makeView({ isle: newIsle('crescent') }), { area: 'isle', pos: tileCenter(24, 28), facing: 'up' })
    await advance(50)
    expect(lastScene().rot).toEqual({ deg: 0 })
    fireEvent.keyDown(window, { code: 'KeyX', key: 'x' })
    await advance(300)
    expect(lastScene().rot).toEqual({ deg: 45 })
    expect(localStorage.getItem('fishing-rot-view')).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: '시점 오른쪽으로 돌리기' }))
    await advance(300)
    expect(lastScene().rot).toEqual({ deg: 90 })
    // 90°: 화면 위(↑)는 땅의 서쪽(왼쪽)
    const before = lastPlayer().pos
    fireEvent.keyDown(window, { code: 'ArrowUp', key: 'ArrowUp' })
    await advance(200)
    fireEvent.keyUp(window, { code: 'ArrowUp', key: 'ArrowUp' })
    const after = lastPlayer().pos
    expect(after.x).toBeLessThan(before.x - 4)
    expect(Math.abs(after.y - before.y)).toBeLessThan(1)
    fireEvent.keyDown(window, { code: 'KeyZ', key: 'z' })
    fireEvent.click(screen.getByRole('button', { name: '시점 왼쪽으로 돌리기' }))
    await advance(600)
    expect(lastScene().rot).toEqual({ deg: 0 })
  })

  test('마을도 돌려 본다(저장한 방향 그대로, 돌리기 단추 있음)', async () => {
    localStorage.setItem('fishing-rot-view', '3')
    await mount()
    await advance(50)
    expect(lastScene().rot).toEqual({ deg: 135 })
    expect(screen.getByRole('button', { name: '시점 왼쪽으로 돌리기' })).toBeTruthy()
  })

  test('그루터기·폐광 바위 그림이 있다(16×16)', () => {
    for (const k of ['node-stump', 'node-stone', 'node-iron']) expect([SPRITES[k].w, SPRITES[k].h]).toEqual([16, 16])
  })

  test('내 섬에는 자원 칸이 없고, 숲 장면은 오늘의 나무 하나만 반짝이(readyNodes), 벴으면 그루터기', async () => {
    await mount(makeView({ isle: newIsle('crescent') }), SAND)
    await advance(50)
    expect(lastScene().readyNodes).toBeUndefined()
    cleanup()
    const t = treeOfDay(kstDayOf(Date.now()))
    await mount(makeView({ areas: ['village', 'forest'], isle: newIsle('crescent') }), nearChop())
    await advance(50)
    expect(lastScene().readyNodes!.map((n) => [n.tx, n.ty])).toEqual([[t.tx, t.ty]])
    cleanup()
    const today = { ...newIsle('crescent'), gathered: { day: kstDayOf(Date.now()), ids: [t.id] } }
    await mount(makeView({ areas: ['village', 'forest'], isle: today }), nearChop())
    await advance(50)
    expect(lastScene().readyNodes ?? []).toEqual([])
    expect(lastScene().map.stumps).toEqual([{ tx: t.tx, ty: t.ty }])
  })

  test('숲을 떠나지 않아도 한국 자정에 그루터기가 사라지고 다음 나무가 켜진다', async () => {
    vi.setSystemTime(Date.UTC(2026, 11, 18, 14, 59, 59, 500))
    const day = kstDayOf(Date.now())
    const tree = treeOfDay(day)
    const isle = { ...newIsle('crescent'), gathered: { day, ids: [tree.id] } }
    await mount(makeView({ areas: ['village', 'forest'], isle }), nearChop())
    await advance(50)
    expect(lastScene().map.stumps).toEqual([{ tx: tree.tx, ty: tree.ty }])
    await advance(600)
    expect(lastScene().map.stumps).toEqual([])
    expect(lastScene().readyNodes).toMatchObject([treeOfDay('2026-12-19')])
    expect(calls('chop')).toHaveLength(0)
  })

  test('오늘 이미 벴으면(다른 창) 판을 보낸 뒤 안내', async () => {
    const view = makeView({ areas: ['village', 'forest'], isle: newIsle('crescent') })
    await mount(view, nearChop())
    await advance(50)
    route({ chop: () => Promise.reject(new ApiError('chopped', 400)), load: () => ok(view) })
    press()
    release()
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '시작' }))
    await advance(10_000)
    await flush()
    expect(screen.getByText('오늘은 이미 나무를 벴습니다')).toBeInTheDocument()
    expect(screen.getByText('나무를 받지 못했습니다')).toBeInTheDocument()
  })

  test('작업대: 재료·도구·개간 탭, 도구 올리기와 개간 요청, 개간하면 넓어진 섬', async () => {
    const isle = { ...newIsle('twin'), mats: { wood: 50, stone: 50, iron: 50, crystal: 0, goldOre: 0 } }
    const view = makeView({ gold: 100000, isle })
    const wb = isleMap('twin').fixtures.find((f) => f.act.kind === 'workbench')!.front
    await mount(view, { area: 'isle', pos: tileCenter(wb.tx, wb.ty), facing: wb.facing })
    await advance(50)
    await interact()
    const panel = workbenchPanel()
    expect(screen.getByRole('heading', { name: '작업대' })).toBeInTheDocument()
    expect(within(panel).getByText('나무 50 · 돌 50 · 철 50 · 수정 0 · 금광석 0')).toBeInTheDocument()
    route({ craft: () => ok({ ...view, gold: 96000, isle: { ...isle, tools: { axe: 2, pick: 1, shovel: 1 } } }) })
    fireEvent.click(within(panel).getAllByRole('button', { name: '올리기' })[0])
    await flush()
    expect(calls('craft')[0]).toMatchObject({ payload: { type: 'craft', tool: 'axe', tier: 2, price: 4000 } })
    fireEvent.click(within(workbenchPanel()).getByRole('tab', { name: '개간' }))
    expect(within(workbenchPanel()).getByText('구역 1/8')).toBeInTheDocument()
    route({ clear: () => ok({ ...view, gold: 90880, isle: { ...isle, cleared: 1 } }, { cleared: 1 }) })
    fireEvent.click(within(workbenchPanel()).getByRole('button', { name: '개간하기' }))
    await flush()
    expect(calls('clear')[0]).toMatchObject({ payload: { type: 'clear', zone: 1, price: 5120 } })
    expect(screen.queryByRole('region', { name: '작업대' })).not.toBeInTheDocument()
    await advance(400)
    expect(lastScene().map).toBe(isleMap('twin', 1))
    expect(lastScene().island?.opening?.cells.length).toBeGreaterThan(0)
    expect(screen.getByText('개간했습니다 (1/8)')).toBeInTheDocument()
    await advance(1800)
    expect(lastScene().island?.opening).toBeUndefined()
  })

  test('옛 서버(v22, isle에 재료 없음)여도 작업대 창이 죽지 않고 새로고침 안내', async () => {
    const wb = isleMap('twin').fixtures.find((f) => f.act.kind === 'workbench')!.front
    await mount(makeView({ isle: { layout: 'twin' } as unknown as View['isle'] }), { area: 'isle', pos: tileCenter(wb.tx, wb.ty), facing: wb.facing })
    await advance(50)
    await interact()
    expect(screen.getByText('게임이 새 버전으로 바뀌는 중입니다. 잠시 뒤 새로고침해 주세요')).toBeInTheDocument()
  })

  test('저장 위치가 개간한 칸이면 서버 cleared로 그 맵에서 시작', async () => {
    const [k] = [...isleZoneTiles('twin')].find(([, z]) => z === 1)!
    const [x, y] = k.split(',').map(Number)
    await mount(makeView({ isle: { ...newIsle('twin'), cleared: 2 } }), { area: 'isle', pos: tileCenter(x, y), facing: 'up' })
    await advance(50)
    expect(lastScene().map).toBe(isleMap('twin', 2))
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: x, ty: y })
  })

  test('친구 섬은 친구의 cleared로 그린다', async () => {
    vi.mocked(worldPlayers).mockResolvedValue([{ id: 'f1', handle: 'mj', avatar: null }])
    vi.mocked(worldVisit).mockResolvedValue({ owner: { id: 'f1', handle: 'mj' }, view: { isle: { layout: 'twin', cleared: 5 }, outfit: DEFAULT_OUTFIT } })
    const dock = VILLAGE.docks[0].front
    await mount(makeView(), { area: 'village', pos: tileCenter(dock.tx, dock.ty), facing: dock.facing })
    await advance(50)
    await interact()
    const boat = screen.getByRole('region', { name: '배' })
    fireEvent.click(within(boat).getByRole('button', { name: '친구 섬' }))
    await flush()
    fireEvent.click(within(screen.getByRole('region', { name: '배' })).getByRole('button', { name: 'mj의 섬' }))
    await flush()
    await advance(400)
    expect(lastScene().map).toBe(isleMap('twin', 5))
  })
})

describe('도구 칸: 자동 바꿔 들기·휘두르기·친구 전송 (밸리 개편 설계 §4.1~4.2.1)', () => {
  const lastTick = () => roomGate.joins.at(-1)!.room.tick.mock.calls.at(-1)![1] as { outfit: string; show?: string }
  const FOREST_VIEW = { areas: ['village', 'forest'] as View['areas'], isle: newIsle('crescent') }
  const digit = (n: number) => fireEvent.keyDown(window, { code: `Digit${n}`, key: String(n) })
  beforeEach(() => {
    roomGate.joins = []
    roomGate.peers = []
    roomGate.hidden = false
    vi.mocked(worldPlayers).mockReset().mockResolvedValue([])
  })

  test('오늘의 나무 앞에서 한 번 누르면 도끼로 바꿔 들고 휘두르며 벌목 창을 연다(요청은 판이 끝난 뒤)', async () => {
    const at = nearChop()
    const view = makeView(FOREST_VIEW)
    await mount(view, at)
    await advance(50)
    expect(lastScene().held).toBe('rod')
    press()
    release()
    await advance(20)
    expect(calls('chop')).toHaveLength(0)
    expect(screen.getByRole('heading', { name: '오늘의 나무' })).toBeInTheDocument()
    expect(lastScene().held).toBe('axe')
    expect(lastScene().swingMs).toBeGreaterThanOrEqual(0)
    expect(lastScene().swingMs).toBeLessThan(150)
    expect(screen.getByRole('button', { name: /도끼/ })).toHaveAttribute('aria-pressed', 'true')
    await advance(400)
    expect(lastScene().swingMs ?? null).toBeNull()
    expect(lastScene().held).toBe('axe')
  })

  test('걸으면 휘두르기가 끊긴다', async () => {
    const view = makeView(FOREST_VIEW)
    const at = nearChop()
    await mount(view, at)
    await advance(50)
    press()
    release()
    await advance(20)
    expect(lastScene().swingMs).toBeGreaterThanOrEqual(0)
    // 시작 전 창은 닫아도 기록을 보내지 않는다
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
    await advance(10)
    expect(calls('chop')).toHaveLength(0)
    const back = { up: 'ArrowDown', down: 'ArrowUp', left: 'ArrowRight', right: 'ArrowLeft' }[at.facing]
    key(back, true)
    await advance(30)
    key(back, false)
    expect(lastScene().swingMs ?? null).toBeNull()
  })

  test('도끼를 든 채 물 앞에서 누르면 낚싯대로 바꿔 들고 바로 던진다', async () => {
    await mount(makeView({ isle: newIsle('crescent') }), PIER)
    await advance(50)
    digit(2)
    await advance(20)
    expect(lastScene().held).toBe('axe')
    press()
    await advance(20)
    expect(lastScene().phase).toBe('charging')
    expect(lastScene().held).toBe('rod')
  })

  test('숫자 키로 도구를 고르고, 섬이 없으면 2~4는 무시', async () => {
    await mount(makeView({ isle: newIsle('crescent') }), SAND)
    await advance(50)
    digit(2)
    await advance(20)
    expect(lastScene().held).toBe('axe')
    digit(4)
    await advance(20)
    expect(lastScene().held).toBe('shovel')
    digit(1)
    await advance(20)
    expect(lastScene().held).toBe('rod')
    cleanup()
    await mount(makeView(), SAND)
    await advance(50)
    for (const n of [2, 3, 4]) digit(n)
    await advance(20)
    expect(lastScene().held).toBe('rod')
    expect(screen.getByRole('button', { name: /곡괭이/ })).toHaveAttribute('title', expect.stringContaining('내 섬을 고르면 생깁니다'))
  })

  test('입력칸에 초점이 있으면 숫자 키는 도구를 바꾸지 않는다', async () => {
    await mount(makeView({ isle: newIsle('crescent') }), SAND)
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '말' }))
    const input = screen.getByRole('textbox')
    input.focus()
    fireEvent.keyDown(input, { code: 'Digit2', key: '2' })
    await advance(20)
    expect(lastScene().held).toBe('rod')
  })

  test('도구 칸을 누르면 든 도구가 바뀐다', async () => {
    await mount(makeView({ isle: newIsle('crescent') }), SAND)
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: /곡괭이/ }))
    await advance(20)
    expect(lastScene().held).toBe('pick')
    expect(screen.getByRole('button', { name: /곡괭이/ })).toHaveAttribute('aria-pressed', 'true')
  })

  test('위치 메시지에 held와 휘두르기를 싣고, 친구의 held·휘두르기를 장면에 넘긴다', async () => {
    const view = makeView(FOREST_VIEW)
    await mount(view, nearChop())
    await advance(50)
    expect(JSON.parse(lastTick().outfit)).toEqual(DEFAULT_OUTFIT)
    expect(lastTick().show).toBeUndefined()
    press()
    release()
    await advance(30)
    expect(JSON.parse(lastTick().outfit)).toEqual({ ...DEFAULT_OUTFIT, held: 'axe' })
    expect(lastTick().show).toBe('w:axe')
    await advance(400)
    expect(lastTick().show).toBeUndefined()
    expect(JSON.parse(lastTick().outfit).held).toBe('axe')

    roomGate.peers = [{ id: 'u2', handle: 'son', x: 40, y: 40, facing: 'down', moving: false, act: 'walk', outfit: JSON.stringify({ ...DEFAULT_OUTFIT, held: 'axe' }), show: 'w:axe' }]
    await advance(50)
    const p = (lastScene().others ?? [])[0]
    expect(p.held).toBe('axe')
    expect(p.swingMs).toBeGreaterThanOrEqual(0)
    expect(p.swingMs).toBeLessThan(300)
    // 모르는 held는 낚싯대, 휘두르기 없는 show는 swingMs null
    roomGate.peers = [{ id: 'u2', handle: 'son', x: 40, y: 40, facing: 'down', moving: false, act: 'walk', outfit: JSON.stringify({ ...DEFAULT_OUTFIT, held: 'saw' }) }]
    await advance(50)
    const q = (lastScene().others ?? [])[0]
    expect(q.held).toBe('rod')
    expect(q.swingMs ?? null).toBeNull()
  })

  test('자랑·이모트·말풍선을 보이는 중에는 휘두르기를 싣지 않는다', async () => {
    const fish: Fish = { id: 1, species: 'anchovy', sizeCm: 10, locked: false, caughtAt: 0 } as unknown as Fish
    const view = makeView({ ...FOREST_VIEW, bag: [fish] })
    await mount(view, nearChop())
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '이모트' }))
    fireEvent.click(screen.getAllByRole('group', { name: '이모트' })[0].querySelector('button')!)
    await advance(20)
    const emoteShow = lastTick().show
    expect(emoteShow).toMatch(/^e:/)
    press()
    release()
    await advance(30)
    expect(lastTick().show).toBe(emoteShow)
  })
})

describe('내 섬 C단계: 집 (설계 2026-11-26-my-isle-c §4.5)', () => {
  async function interact() {
    press()
    release()
    await advance(300)
  }
  const walkUp = async (ms: number) => {
    key('ArrowUp', true)
    await advance(ms)
    key('ArrowUp', false)
    await advance(50)
  }
  beforeEach(() => {
    roomGate.joins = []
    vi.mocked(worldPlayers).mockReset().mockResolvedValue([])
  })

  test('집 1단계: 문으로 들어가면 집 안 도착 칸, 방 키 home-<내 id>, 아래 문으로 나가면 섬 문 앞', async () => {
    const isle = { ...newIsle('twin'), house: 1 }
    const m = isleMap('twin', 0, 1)
    const b = m.building!
    await mount(makeView({ isle }), { area: 'isle', pos: tileCenter(b.doorTx, b.ty + b.h), facing: 'up' })
    await advance(50)
    await walkUp(260)
    await advance(800)
    expect(lastScene().map).toBe(homeMap('twin', 1))
    const a = homeArrival(1)
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: a.tx, ty: a.ty })
    expect(roomGate.joins.at(-1)!.area).toBe('home-u1')
    expect(screen.getByText('내 집')).toBeInTheDocument()
    key('ArrowDown', true)
    await advance(260)
    key('ArrowDown', false)
    await advance(800)
    expect(lastScene().map).toBe(isleMap('twin', 0, 1))
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: b.doorTx, ty: b.ty + b.h })
  })

  test('집 안 가구는 꾸미기 도면 편집으로: 만들기 탭에서 고르고 칸을 누르면 place, 삭제 탭에서 누르면 pickUp. 걸어가 놓기는 없다', async () => {
    stubTouch()
    const isle = { ...newIsle('twin'), house: 1, furniture: { chair: 1 } }
    const view = makeView({ isle })
    await mount(view, { area: 'home', pos: tileCenter(1, 3), facing: 'up' })
    await advance(50)
    expect(actionButton()).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('button', { name: '꾸미기' }))
    await advance(50)
    const bar = screen.getByRole('region', { name: '꾸미기 도면 편집' })
    fireEvent.click(within(bar).getByRole('option', { name: /의자/ }))
    const placed = { ...isle, furniture: {}, placed: [{ id: 'chair' as const, tx: 1, ty: 2 }] }
    route({ place: () => ok({ ...view, isle: placed }) })
    tapTile(1, 2)
    await flush()
    expect(calls('place')[0]).toMatchObject({ payload: { type: 'place', id: 'chair', tx: 1, ty: 2 } })
    await advance(50)
    expect(lastScene().map).toBe(homeMap('twin', 1, placed.placed))
    fireEvent.click(within(bar).getByRole('tab', { name: '삭제' }))
    route({ pickUp: () => ok({ ...view, isle }) })
    tapTile(1, 2)
    await flush()
    expect(calls('pickUp')[0]).toMatchObject({ payload: { type: 'pickUp', tx: 1, ty: 2 } })
  })

  test('도면 편집: 캐릭터가 선 칸에는 막는 가구를 놓지 않는다', async () => {
    const isle = { ...newIsle('twin'), house: 1, furniture: { chair: 1 } }
    await mount(makeView({ isle }), { area: 'home', pos: tileCenter(2, 3), facing: 'up' })
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '꾸미기' }))
    await advance(50)
    fireEvent.click(within(screen.getByRole('region', { name: '꾸미기 도면 편집' })).getByRole('option', { name: /의자/ }))
    tapTile(2, 3)
    await flush()
    expect(calls('place')).toHaveLength(0)
    expect(screen.getByText('거기는 놓을 수 없습니다')).toBeInTheDocument()
  })

  test('집이 있는 섬·집 안에서 큰 지도를 열면 마을 선착장 자리(죽지 않는다)', async () => {
    const isle = { ...newIsle('twin'), house: 1 }
    await mount(makeView({ isle }), { area: 'isle', pos: tileCenter(isleArrival('twin').tx, isleArrival('twin').ty), facing: 'up' })
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    expect(within(screen.getByRole('region', { name: '지도' })).getByRole('tab', { selected: true })).toHaveTextContent('바닷가 마을')
    cleanup()
    await mount(makeView({ isle }), { area: 'home', pos: tileCenter(1, 3), facing: 'up' })
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '지도' }))
    expect(within(screen.getByRole('region', { name: '지도' })).getByRole('tab', { selected: true })).toHaveTextContent('바닷가 마을')
  })

  test('옛 서버(v23, 집 값 없음)여도 작업대 창이 죽지 않는다', async () => {
    const wb = isleMap('twin').fixtures.find((f) => f.act.kind === 'workbench')!.front
    const v23 = { ...newIsle('twin'), house: undefined, furniture: undefined, placed: undefined } as unknown as View['isle']
    await mount(makeView({ isle: v23 }), { area: 'isle', pos: tileCenter(wb.tx, wb.ty), facing: wb.facing })
    await advance(50)
    press()
    release()
    await advance(300)
    expect(screen.getByText('게임이 새 버전으로 바뀌는 중입니다. 잠시 뒤 새로고침해 주세요')).toBeInTheDocument()
  })

  test('작업대 집 탭: 다음 단계 짓기, 가구 탭: 만들기', async () => {
    const isle = { ...newIsle('twin'), mats: { wood: 500, stone: 500, iron: 500, crystal: 0, goldOre: 0 } }
    const view = makeView({ gold: 1e6, isle })
    const wb = isleMap('twin').fixtures.find((f) => f.act.kind === 'workbench')!.front
    await mount(view, { area: 'isle', pos: tileCenter(wb.tx, wb.ty), facing: wb.facing })
    await advance(50)
    await interact()
    fireEvent.click(within(screen.getByRole('region', { name: '작업대' })).getByRole('tab', { name: '집' }))
    route({ build: () => ok({ ...view, isle: { ...isle, house: 1 } }) })
    fireEvent.click(within(screen.getByRole('region', { name: '작업대' })).getByRole('button', { name: '짓기' }))
    await flush()
    expect(calls('build')[0]).toMatchObject({ payload: { type: 'build', level: 1, price: 34850 } })
    await advance(50)
    expect(lastScene().map.buildingSprite).toBe('hut')
    fireEvent.click(within(screen.getByRole('region', { name: '작업대' })).getByRole('tab', { name: '가구' }))
    route({ makeFurn: () => ok({ ...view, isle: { ...isle, house: 1, furniture: { bed: 1 } } }) })
    fireEvent.click(within(screen.getByRole('region', { name: '작업대' })).getAllByRole('button', { name: '만들기' })[0])
    await flush()
    expect(calls('makeFurn')[0]).toMatchObject({ payload: { type: 'makeFurn', id: 'bed', price: 3000 } })
  })

  test('친구 집: 들어가 구경, 가구가 보이고 놓기·치우기 없음', async () => {
    stubTouch()
    vi.mocked(worldPlayers).mockResolvedValue([{ id: 'f1', handle: 'mj', avatar: null }])
    const placed = [{ id: 'bed', tx: 1, ty: 2 }]
    vi.mocked(worldVisit).mockResolvedValue({ owner: { id: 'f1', handle: 'mj' }, view: { isle: { layout: 'twin', cleared: 0, house: 1, placed }, outfit: DEFAULT_OUTFIT } })
    const dock = VILLAGE.docks[0].front
    await mount(makeView(), { area: 'village', pos: tileCenter(dock.tx, dock.ty), facing: dock.facing })
    await advance(50)
    await interact()
    fireEvent.click(within(screen.getByRole('region', { name: '배' })).getByRole('button', { name: '친구 섬' }))
    await flush()
    fireEvent.click(within(screen.getByRole('region', { name: '배' })).getByRole('button', { name: 'mj의 섬' }))
    await flush()
    await advance(400)
    expect(lastScene().map).toBe(isleMap('twin', 0, 1))
    // 섬 도착(24,30) → 위 1 → 왼쪽 4 → 위 11칸이면 집 문 앞(20,18), 한 칸 더 위가 문
    const walk = async (code: string, tiles: number) => {
      key(code, true)
      await advance(Math.round((tiles * TILE * 1000) / WALK_SPEED))
      key(code, false)
      await advance(50)
    }
    await walk('ArrowUp', 1)
    await walk('ArrowLeft', 4)
    await walk('ArrowUp', 13)
    await advance(800)
    expect(lastScene().map).toBe(homeMap('twin', 1, placed as never))
    expect(roomGate.joins.at(-1)!.area).toBe('home-f1')
    expect(actionButton()).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('내 섬 D단계: 바깥 꾸미기 (설계 2026-11-26-my-isle-d §4.5)', () => {
  const arr = isleArrival('twin')
  beforeEach(() => {
    roomGate.joins = []
    vi.mocked(worldPlayers).mockReset().mockResolvedValue([])
  })

  /** 도착 칸 둘레에서 돌린 벤치(1×2)를 놓을 수 있고 도착 칸을 덮지 않는 칸 */
  const benchSpot = (isle: View['isle']) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const tx = arr.tx + dx
      const ty = arr.ty + dy
      if (tx === arr.tx && (ty === arr.ty || ty + 1 === arr.ty)) continue
      if (canDecorate(isle as never, tx, ty, 'bench', 1)) return { tx, ty }
    }
    throw new Error('no spot')
  }
  const AT_ARR: At = { area: 'isle', pos: tileCenter(arr.tx, arr.ty), facing: 'up' }

  test('3D HUD는 화면 너비를 채우고 소형 메뉴와 가방의 닫기·초점을 분리한다', async () => {
    const { draw } = stubLiveRenderer()
    const restore = stubStage({ width: 390, innerH: 844 })
    try {
      const r = await mount(makeView({ bag: [{ id: 1, origin: 'normal', species: 'anchovy', sizeCm: 10, perfect: false }] }))
      await vi.dynamicImportSettled()
      await advance(50)
      expect(canvas()).toHaveAttribute('width', '390')
      expect(draw.mock.calls.at(-1)?.[0]).toMatchObject({ externalHud: true })
      const fold = screen.getByRole('button', { name: '메뉴' })
      fireEvent.click(fold)
      expect(fold).toHaveAttribute('aria-expanded', 'true')
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(fold).toHaveFocus()
      expect(fold).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(fold)
      fireEvent.click(screen.getByRole('button', { name: '가방' }))
      const panel = screen.getByRole('dialog', { name: '가방' })
      expect(panel).toHaveFocus()
      expect(panel.querySelector('.fv-catch')).toBeInTheDocument()
      expect(within(panel).getByRole('button', { name: '메뉴' })).toHaveAttribute('aria-expanded', 'false')
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(r.container.querySelector('.fish')).toHaveFocus()
      r.unmount()
    } finally {
      restore()
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('3D 도면에서 가리킨 칸으로 벤치 미리보기와 회전·저장·퇴장을 처리한다', async () => {
    const { draw, dispose } = stubLiveRenderer()
    try {
      const isle = { ...newIsle('twin'), decoBox: { bench: 1 } }
      const at = benchSpot(isle)
      const editAt = vi.fn(() => at)
      draw.mockImplementation(s => ({
        at: (x, y) => ({ x, y }), tip: null, foot: { x: 0, y: 0 }, first: false, editAt: s.edit ? editAt : undefined,
      }))
      const view = makeView({ isle })
      const r = await mount(view, AT_ARR)
      await vi.dynamicImportSettled()
      await advance(50)
      expect(draw.mock.calls.at(-1)?.[0].layout).toBe('twin')
      expect(draw.mock.calls.at(-1)?.[0].map).toBe(isleMap('twin'))
      fireEvent.click(screen.getByRole('button', { name: '꾸미기' }))
      await advance(50)
      expect(draw.mock.calls.at(-1)?.[0].edit).toBeDefined()
      const bar = screen.getByRole('region', { name: '꾸미기 도면 편집' })
      fireEvent.click(within(bar).getByRole('option', { name: /벤치/ }))
      fireEvent.keyDown(window, { code: 'KeyR', key: 'r' })
      await advance(20)
      const canvas = screen.getByLabelText('펨타듀 밸리') as HTMLCanvasElement
      pointer('down', canvas, 7, 42, 47)
      await advance(30)
      expect(draw.mock.calls.at(-1)?.[0].edit?.ghosts).toMatchObject([
        { at, span: [1, 2], tone: 'ok', sprite: 'deco-bench-r' },
      ])
      const deco = [{ id: 'bench' as const, ...at, rot: 1 as const }]
      route({ decorate: () => ok({ ...view, isle: { ...isle, decoBox: {}, deco } }) })
      pointer('up', canvas, 7, 42, 47)
      expect(editAt).toHaveBeenCalled()
      await flush()
      fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
      await advance(50)
      expect(calls('decorate')).toHaveLength(1)
      expect(calls('decorate')[0]).toMatchObject({ payload: { type: 'decorate', id: 'bench', ...at, rot: 1 } })
      expect(draw.mock.calls.at(-1)?.[0].edit).toBeUndefined()
      expect(draw.mock.calls.at(-1)?.[0].map).toBe(isleMap('twin', 0, 0, deco))
      r.unmount()
      expect(dispose).toHaveBeenCalledOnce()
    } finally {
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('꾸미기 버튼은 내 섬에서만, 누르면 도면 편집: 물건을 고르고 R로 돌려 칸을 누르면 decorate(rot 1)', async () => {
    const isle = { ...newIsle('twin'), decoBox: { bench: 1 } }
    const view = makeView({ isle })
    await mount(view, AT_ARR)
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '꾸미기' }))
    await advance(50)
    const bar = screen.getByRole('region', { name: '꾸미기 도면 편집' })
    fireEvent.click(within(bar).getByRole('option', { name: /벤치/ }))
    fireEvent.keyDown(window, { code: 'KeyR', key: 'r' })
    await advance(20)
    const at = benchSpot(isle)
    const deco = [{ id: 'bench' as const, ...at, rot: 1 as const }]
    route({ decorate: () => ok({ ...view, isle: { ...isle, decoBox: {}, deco } }) })
    tapTile(at.tx, at.ty)
    await flush()
    expect(calls('decorate')[0]).toMatchObject({ payload: { type: 'decorate', id: 'bench', ...at, rot: 1 } })
    await advance(50)
    expect(lastScene().map).toBe(isleMap('twin', 0, 0, deco))
    // 미리보기는 놓인 그림 위에 그려진다
    expect(lastScene().edit?.ghosts.length).toBeGreaterThan(0)
  })

  test('도면 편집 편집 탭: 놓인 벤치를 누르고 화살표로 민 뒤 「여기로 옮기기」 → moveDeco, Esc로 끝내기', async () => {
    const at = benchSpot(newIsle('twin'))
    const isle = { ...newIsle('twin'), deco: [{ id: 'bench' as const, ...at, rot: 1 as const }] }
    const view = makeView({ isle })
    await mount(view, AT_ARR)
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '꾸미기' }))
    await advance(50)
    const bar = screen.getByRole('region', { name: '꾸미기 도면 편집' })
    fireEvent.click(within(bar).getByRole('tab', { name: '편집' }))
    tapTile(at.tx, at.ty + 1)
    await advance(20)
    expect(within(bar).getByText('벤치')).toBeInTheDocument()
    // 놓을 수 있는 방향으로 한 칸
    const dirs = [['왼쪽으로', -1, 0], ['오른쪽으로', 1, 0], ['위로', 0, -1], ['아래로', 0, 1]] as const
    const rest = { ...isle, deco: [] }
    const dir = dirs.find(([, dx, dy]) => {
      const tx = at.tx + dx
      const ty = at.ty + dy
      const coversMe = tx === arr.tx && (ty === arr.ty || ty + 1 === arr.ty)
      return !coversMe && canDecorate(rest as never, tx, ty, 'bench', 1)
    })!
    fireEvent.click(within(bar).getByRole('button', { name: dir[0] }))
    route({ moveDeco: () => ok(view) })
    fireEvent.click(within(bar).getByRole('button', { name: '여기로 옮기기' }))
    await flush()
    expect(calls('moveDeco')[0]).toMatchObject({ payload: { type: 'moveDeco', fx: at.tx, fy: at.ty, tx: at.tx + dir[1], ty: at.ty + dir[2], rot: 1 } })
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' })
    await advance(20)
    expect(screen.queryByRole('region', { name: '꾸미기 도면 편집' })).not.toBeInTheDocument()
    expect(lastScene().edit).toBeUndefined()
  })

  test('도면 편집 중에는 방향키가 캐릭터 대신 화면을 민다', async () => {
    await mount(makeView({ isle: newIsle('twin') }), AT_ARR)
    await advance(50)
    fireEvent.click(screen.getByRole('button', { name: '꾸미기' }))
    await advance(50)
    const before = lastScene()
    key('ArrowLeft', true)
    await advance(400)
    key('ArrowLeft', false)
    await advance(20)
    expect(lastScene().player.pos).toEqual(before.player.pos)
    expect(lastScene().camera.x).toBeLessThan(before.camera.x)
  })

  test('마을에서는 꾸미기 버튼이 없다', async () => {
    await mount(makeView({ isle: newIsle('twin') }), SAND)
    await advance(50)
    expect(screen.queryByRole('button', { name: '꾸미기' })).not.toBeInTheDocument()
  })

  test('작업대 꾸미기 탭: 만들기', async () => {
    const isle = { ...newIsle('twin'), mats: { wood: 50, stone: 50, iron: 50, crystal: 0, goldOre: 0 } }
    const view = makeView({ gold: 1e6, isle })
    const wb = isleMap('twin').fixtures.find((f) => f.act.kind === 'workbench')!.front
    await mount(view, { area: 'isle', pos: tileCenter(wb.tx, wb.ty), facing: wb.facing })
    await advance(50)
    press()
    release()
    await advance(300)
    fireEvent.click(within(screen.getByRole('region', { name: '작업대' })).getByRole('tab', { name: '꾸미기' }))
    route({ makeDeco: () => ok({ ...view, isle: { ...isle, decoBox: { path: 1 } } }) })
    fireEvent.click(within(screen.getByRole('region', { name: '작업대' })).getAllByRole('button', { name: '만들기' })[0])
    await flush()
    expect(calls('makeDeco')[0]).toMatchObject({ payload: { type: 'makeDeco', id: 'path', price: 100 } })
  })
})

describe('내 농장 (개인 농장 설계 2026-12-04 §8)', () => {
  const AT_FARM_DOCK: At = { area: 'isle', pos: tileCenter(ISLE_FARM_DOCK.front.tx, ISLE_FARM_DOCK.front.ty), facing: ISLE_FARM_DOCK.front.facing }
  const bedFront = (i: number): At => ({ area: 'farm', pos: tileCenter(FARM_BEDS[i].tx + 2, FARM_BEDS[i].ty + 1), facing: 'up' })
  // 새 농장 밭은 12칸(이랑 2줄): 앞 몇 칸만 적은 plots는 뒤를 빈 칸으로 채운다
  const farmView = (farm: Partial<FarmState> = {}) => makeView({ gold: 5000, isle: newIsle('twin'), farm: { ...newFarm(), ...farm, ...(farm.plots ? { plots: [...farm.plots, ...Array(Math.max(0, 12 - farm.plots.length)).fill(null)] } : {}) } })
  async function interact() {
    press()
    release()
    await advance(300)
  }
  beforeEach(() => {
    roomGate.joins = []
    farmGate.on = true
  })
  afterEach(() => {
    farmGate.on = false
  })

  test('플래그 꺼짐: 내 섬 선착장에 농장행 배가 없다(맵·행동 모두)', async () => {
    farmGate.on = false
    stubTouch()
    await mount(makeView({ isle: newIsle('twin') }), AT_FARM_DOCK)
    await advance(50)
    expect(lastScene().map).toBe(isleMap('twin'))
    expect(lastScene().map.docks.some((d) => d.target === 'farm')).toBe(false)
    expect(actionButton()).not.toHaveTextContent('배 타기')
    expect([...lastScene().opened]).not.toContain('farm')
  })

  test('플래그 켬: 내 섬에 농장행 배 → 처음이면 farmStart 뒤 농장 도착, 방 farm-<내 id>', async () => {
    stubTouch()
    const view = makeView({ isle: newIsle('twin') })
    await mount(view, AT_FARM_DOCK)
    await advance(50)
    expect(lastScene().map.docks).toContainEqual(ISLE_FARM_DOCK)
    expect(actionButton()).toHaveTextContent('배 타기')
    route({ farmStart: () => ok({ ...view, farm: newFarm() }) })
    await interact()
    await flush()
    expect(calls('farmStart')).toHaveLength(1)
    await advance(400)
    expect(lastScene().map).toBe(FARM_MAP)
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: FARM_ARRIVAL.tx, ty: FARM_ARRIVAL.ty })
    expect(screen.getByText('내 농장')).toBeInTheDocument()
    expect(lastScene().farm?.soil).toEqual(FARM_BEDS.slice(0, 2))
    await advance(50)
    expect(roomGate.joins.at(-1)!.area).toBe('farm-u1')
    // 농장 선착장 → 내 섬(농장행 배 옆)
    cleanup()
    const d = FARM_MAP.docks[0]
    await mount(farmView(), { area: 'farm', pos: tileCenter(d.front.tx, d.front.ty), facing: d.front.facing })
    await advance(50)
    expect(lastScene().map).toBe(FARM_MAP)
    await interact()
    await advance(400)
    expect(lastScene().map.id).toBe('isle')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 24, ty: 31 })
  })

  test('이미 농장이 있으면 farmStart 없이 바로 가고, 도착 알림에 다 자란 작물 n칸', async () => {
    const now = Date.now()
    const view = farmView({ plots: [{ crop: 'radish', readyAt: now - 1 }, { crop: 'radish', readyAt: now - 1 }, null, null, null, null] })
    await mount(view, AT_FARM_DOCK)
    await advance(50)
    await interact()
    await advance(400)
    expect(calls('farmStart')).toHaveLength(0)
    expect(lastScene().map).toBe(FARM_MAP)
    expect(screen.getByText('내 농장 · 다 자란 작물 2칸')).toBeInTheDocument()
  })

  test('이랑 앞 밭 → 이랑 창: 거두기는 farmHarvest, 빈 칸 모두 심기는 farmPlant', async () => {
    stubTouch()
    const now = Date.now()
    const view = farmView({ plots: [{ crop: 'radish', readyAt: now - 1 }, null, null, null, null, null] })
    await mount(view, bedFront(0))
    await advance(50)
    expect(actionButton()).toHaveTextContent('밭')
    await interact()
    const panel = screen.getByRole('region', { name: '이랑' })
    route({ farmHarvest: () => ok(view, { got: { radish: 1 } }), farmPlant: () => ok(view, null) })
    fireEvent.click(within(panel).getByRole('button', { name: '다 자란 칸 모두 거두기 (1칸)' }))
    await flush()
    expect(calls('farmHarvest')[0]).toMatchObject({ payload: { type: 'farmHarvest', bed: 0 } })
    expect(screen.getByText('거뒀습니다: 무 1')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: /^무/ }))
    fireEvent.click(within(panel).getByRole('button', { name: '빈 칸 모두 심기' }))
    await flush()
    expect((calls('farmPlant')[0] as { payload: unknown }).payload).toEqual({ type: 'farmPlant', bed: 0, crop: 'radish' })
  })

  test('창고가 가득(stock_full)이면 "창고가 가득 찼습니다"', async () => {
    const now = Date.now()
    const view = farmView({ plots: [{ crop: 'radish', readyAt: now - 1 }, null, null, null, null, null] })
    await mount(view, bedFront(0))
    await advance(50)
    await interact()
    route({ farmHarvest: () => Promise.reject(new ApiError('stock_full', 409)) })
    fireEvent.click(screen.getByRole('button', { name: /다 자란 칸 모두 거두기/ }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('창고가 가득 찼습니다')
  })

  test('아직 안 간 이랑(bed-2)은 밭 24칸 공사 예정지 창(수확한 날 조건)', async () => {
    stubTouch()
    await mount(farmView(), bedFront(2))
    await advance(50)
    expect(actionButton()).toHaveTextContent('공사')
    await interact()
    const panel = screen.getByRole('region', { name: '공사 예정지' })
    expect(screen.getByText('밭 24칸 공사 예정지')).toBeInTheDocument()
    expect(within(panel).getByRole('status')).toHaveTextContent('수확한 날이 7일 더 필요합니다')
    expect(within(panel).getByRole('button', { name: '짓기 (70,000 JWD)' })).toBeDisabled()
    expect(screen.queryByRole('region', { name: '이랑' })).not.toBeInTheDocument()
  })

  const siteFront = (id: keyof typeof FARM_SITES): At => {
    const r = FARM_SITES[id]
    return { area: 'farm', pos: tileCenter(r.tx + Math.floor((r.w - 1) / 2), r.ty + r.h), facing: 'up' }
  }

  test('안 지은 시설 자리 → 공사 예정지 창, 짓기는 farmBuild(seen = 시설 JWD) 뒤 창을 닫는다', async () => {
    stubTouch()
    const view = makeView({ gold: 30000, isle: { ...newIsle('twin'), mats: { wood: 20, stone: 20, iron: 0, crystal: 0, goldOre: 0 } }, farm: { ...newFarm(), harvestDays: 1 } })
    await mount(view, siteFront('stove'))
    await advance(50)
    await interact()
    const panel = screen.getByRole('region', { name: '공사 예정지' })
    expect(screen.getByText('조리대 공사 예정지')).toBeInTheDocument()
    route({ farmBuild: () => ok({ ...view, farm: { ...view.farm!, built: ['stove'] } }, null) })
    fireEvent.click(within(panel).getByRole('button', { name: '짓기 (18,000 JWD)' }))
    await flush()
    expect((calls('farmBuild')[0] as { payload: unknown }).payload).toEqual({ type: 'farmBuild', id: 'stove', seen: 18000 })
    expect(screen.getByText('조리대를 지었습니다')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '공사 예정지' })).not.toBeInTheDocument()
  })

  test('지은 닭장 → 우리 창: 모두 수거하고 먹이 주기는 farmTend, 닭 사기는 farmBuyAnimal(seen)', async () => {
    stubTouch()
    const now = Date.now()
    const view = farmView({ built: ['stove', 'coop'], animals: [{ id: 1, kind: 'chicken', fedAt: now - 7 * 3_600_000, cycles: 0, ready: 0 }] })
    await mount(view, siteFront('coop'))
    await advance(50)
    await interact()
    const panel = screen.getByRole('region', { name: '우리' })
    expect(within(panel).getByText('달걀 1개 수거 대기')).toBeInTheDocument()
    route({ farmTend: () => ok(view, { got: { egg: 1 }, feedCost: 160, unfed: 0 }), farmBuyAnimal: () => ok(view, null) })
    fireEvent.click(within(panel).getByRole('button', { name: '모두 수거하고 먹이 주기' }))
    await flush()
    expect((calls('farmTend')[0] as { payload: unknown }).payload).toEqual({ type: 'farmTend', facility: 'coop' })
    expect(screen.getByText('거뒀습니다: 달걀 1 · 먹이값 160 JWD')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: '닭 사기 (2,000 JWD)' }))
    await flush()
    expect((calls('farmBuyAnimal')[0] as { payload: unknown }).payload).toEqual({ type: 'farmBuyAnimal', kind: 'chicken', seen: 2000 })
    expect(screen.getByText('닭을 들였습니다')).toBeInTheDocument()
  })

  test('우리에 가축이 없다고 서버가 거절하면(no_animals) "가축이 없습니다"', async () => {
    stubTouch()
    const view = farmView({ built: ['stove', 'coop'], animals: [{ id: 1, kind: 'chicken', fedAt: null, cycles: 0, ready: 0 }] })
    await mount(view, siteFront('coop'))
    await advance(50)
    await interact()
    route({ farmTend: () => Promise.reject(new ApiError('no_animals', 409)) })
    fireEvent.click(within(screen.getByRole('region', { name: '우리' })).getByRole('button', { name: '모두 수거하고 먹이 주기' }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('가축이 없습니다')
  })

  test('행동 버튼: 안 지은 자리는 공사, 지은 우리는 우리, 지은 설비는 설비', async () => {
    stubTouch()
    await mount(farmView({ built: ['stove', 'coop'] }), siteFront('oven'))
    await advance(50)
    expect(actionButton()).toHaveTextContent('공사')
    cleanup()
    await mount(farmView({ built: ['stove', 'coop'] }), siteFront('coop'))
    await advance(50)
    expect(actionButton()).toHaveTextContent('우리')
    cleanup()
    await mount(farmView({ built: ['stove', 'coop'] }), siteFront('stove'))
    await advance(50)
    expect(actionButton()).toHaveTextContent('설비')
  })

  test('닭장을 지으면 그 자리에서 바로 우리 창이 열린다', async () => {
    stubTouch()
    const view = makeView({ gold: 99999, isle: { ...newIsle('twin'), mats: { wood: 99, stone: 99, iron: 99, crystal: 0, goldOre: 0 } }, farm: { ...newFarm(), built: ['stove'], harvestDays: 9 } })
    await mount(view, siteFront('coop'))
    await advance(50)
    await interact()
    route({ farmBuild: () => ok({ ...view, farm: { ...view.farm!, built: ['stove', 'coop'] } }, null) })
    fireEvent.click(within(screen.getByRole('region', { name: '공사 예정지' })).getByRole('button', { name: /^짓기/ }))
    await flush()
    expect(screen.getByText('닭장을 지었습니다')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '우리' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '공사 예정지' })).not.toBeInTheDocument()
  })

  test('지은 조리대 → 설비 창: 넣기는 farmMachine(load), 다 된 것 꺼내기는 farmMachine(load 없음)', async () => {
    stubTouch()
    const now = Date.now()
    const view = farmView({
      built: ['stove'],
      stock: { potato: 3 },
      queues: { stove: [{ recipe: 'pickle', startAt: now - 30 * 60_000, doneAt: now - 5 * 60_000 }] },
    })
    await mount(view, siteFront('stove'))
    await advance(50)
    await interact()
    expect(screen.getByText('조리대')).toBeInTheDocument()
    const panel = screen.getByRole('region', { name: '설비' })
    expect(within(panel).getByText('칸 1 무 피클')).toBeInTheDocument()
    route({ farmMachine: () => ok(view, { got: { pickle: 1 }, fees: 0 }) })
    fireEvent.click(within(panel).getByRole('button', { name: '다 된 것 꺼내기 (1개)' }))
    await flush()
    expect((calls('farmMachine')[0] as { payload: unknown }).payload).toEqual({ type: 'farmMachine', facility: 'stove' })
    expect(screen.getByText('꺼냈습니다: 무 피클 1')).toBeInTheDocument()
    route({ farmMachine: () => ok(view, { got: { pickle: 1 }, fees: 200 }) })
    fireEvent.click(within(panel).getByRole('button', { name: '감자수프 넣기' }))
    await flush()
    expect((calls('farmMachine')[1] as { payload: unknown }).payload).toEqual({ type: 'farmMachine', facility: 'stove', load: ['soup'] })
    expect(screen.getByText('꺼냈습니다: 무 피클 1 · 감자수프 넣었습니다 (수수료 200 JWD)')).toBeInTheDocument()
  })

  test('설비 칸이 가득(queue_full)이면 "빈 칸이 없습니다"', async () => {
    stubTouch()
    const view = farmView({ built: ['stove'], stock: { potato: 3 } })
    await mount(view, siteFront('stove'))
    await advance(50)
    await interact()
    route({ farmMachine: () => Promise.reject(new ApiError('queue_full', 409)) })
    fireEvent.click(within(screen.getByRole('region', { name: '설비' })).getByRole('button', { name: '감자수프 넣기' }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('빈 칸이 없습니다')
  })

  test('들어올 때 알림에 다 된 요리 n개', async () => {
    const now = Date.now()
    const view = farmView({ built: ['stove'], queues: { stove: [{ recipe: 'soup', startAt: now - 50 * 60_000, doneAt: now - 10 * 60_000 }] } })
    await mount(view, AT_FARM_DOCK)
    await advance(50)
    await interact()
    await advance(400)
    expect(screen.getByText('내 농장 · 다 된 요리 1개')).toBeInTheDocument()
  })

  test('들어올 때 알림에 수거할 달걀 n개', async () => {
    const now = Date.now()
    const view = farmView({ built: ['stove', 'coop'], animals: [{ id: 1, kind: 'chicken', fedAt: null, cycles: 0, ready: 1 }, { id: 2, kind: 'chicken', fedAt: now - 6 * 3_600_000, cycles: 0, ready: 0 }] })
    await mount(view, AT_FARM_DOCK)
    await advance(50)
    await interact()
    await advance(400)
    expect(screen.getByText('내 농장 · 수거할 달걀 2개')).toBeInTheDocument()
  })

  test('판매 금액이 어긋나면(price_mismatch) 지갑(my_wallet)을 다시 읽는다', async () => {
    stubTouch()
    walletGate.refresh = 0
    const view = farmView({ stock: { radish: 10 } })
    await mount(view, VENDING)
    await advance(50)
    await interact()
    route({ farmSell: () => Promise.reject(new ApiError('price_mismatch', 409)) })
    fireEvent.click(within(screen.getByRole('region', { name: '상점' })).getByRole('button', { name: /^모두 팔기/ }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('금액이 바뀌었습니다')
    expect(walletGate.refresh).toBe(1)
  })

  test('상점 창: 농산물 모두 팔기는 sellQuote 금액을 seen으로 보낸다', async () => {
    stubTouch()
    const view = farmView({ stock: { radish: 10, wheat: 2 } })
    await mount(view, VENDING)
    await advance(50)
    expect(actionButton()).toHaveTextContent('상점')
    await interact()
    const panel = screen.getByRole('region', { name: '상점' })
    const seen = sellQuote(view.farm!, { radish: 10, wheat: 2 }, Date.now(), econRate(0)).pay
    route({ farmSell: () => ok({ ...view, farm: { ...view.farm!, stock: {} } }, { pay: seen, capped: false }) })
    fireEvent.click(within(panel).getByRole('button', { name: `모두 팔기 ${seen.toLocaleString('ko-KR')} JWD` }))
    await flush()
    expect((calls('farmSell')[0] as { payload: unknown }).payload).toEqual({ type: 'farmSell', items: { radish: 10, wheat: 2 }, seen })
    expect(screen.getByText(`${seen.toLocaleString('ko-KR')} JWD를 받았습니다`)).toBeInTheDocument()
  })
})

describe('마을 금고(등대 앞)', () => {
  const VAULT_AT: At = { pos: tileCenter(7, 25), facing: 'up' }
  const VAULT = {
    total: 1_240_000, stage: 1, floor: 15_000, next: { stage: 2, need: 1_800_000, left: 560_000 }, me: { gift: 60_000, auto: 9_000 },
    ranks: [{ handle: '가', gift: 410_000, auto: 90_000, avatar: 'o1' }], top: { handle: '가', sum: 500_000, avatar: 'o1' },
    stages: [{ stage: 1, doneAt: '2026-12-20T00:00:00Z', closer: '가', names: [{ handle: '가', gift: 410_000, auto: 90_000 }] }],
  }
  beforeEach(() => {
    vaultGate.view = VAULT
    vaultGate.loads = 0
    walletGate.refresh = 0
  })
  afterEach(() => {
    vaultGate.view = null
    vaultGate.donate = async () => ({ ok: false, error: 'network' })
    walletGate.onRefresh = null
    resetWallet()
  })
  const lastVault = () => vi.mocked(drawWorld).mock.calls.at(-1)?.[1].vault
  async function openVault(view = makeView()) {
    stubTouch()
    await mount(view, VAULT_AT)
    expect(actionButton()).toHaveTextContent('살펴보기')
    press()
    release()
    await flush()
    await advance(300)
  }

  test('화면에 들어오면 금고를 읽고 마을 장면에 등대 단계·1위를 넘긴다', async () => {
    await mount(makeView(), VAULT_AT)
    await advance(50)
    expect(vaultGate.loads).toBeGreaterThanOrEqual(1)
    expect(lastVault()).toEqual({ stage: 1, top: { handle: '가', avatar: 'o1' } })
  })

  test('동상 명판 이름은 캔버스가 아니라 HTML 이름표로 띄운다', async () => {
    const { container } = await mount(makeView(), VAULT_AT)
    await advance(50)
    const plate = container.querySelector<HTMLElement>('span.fish-peer-tag[data-id="vault-statue"]')
    expect(plate?.dataset.kind).toBe('plate')
    expect(plate?.querySelector('.fish-peer-name')?.textContent).toBe('가')
  })

  test('3D 동상은 받침대에 이름을 새기므로 시야 밖의 HTML 명판을 띄우지 않는다', async () => {
    const { draw } = stubLiveRenderer()
    draw.mockImplementation(() => ({ at: () => ({ x: 20, y: 20 }), nameAt: () => null, tip: null, foot: { x: 0, y: 0 }, first: true }))
    try {
      const { container } = await mount(makeView(), VAULT_AT)
      await vi.dynamicImportSettled()
      await advance(60)
      expect(draw.mock.calls.at(-1)?.[0].vault?.top?.handle).toBe('가')
      expect(container.querySelector('[data-id="vault-statue"]')).toBeNull()
    } finally {
      vi.doUnmock('../../../valley-blockout/live-render.mjs')
    }
  })

  test('금고를 못 받으면 장면에 넘기지 않고(0단계·빈 받침대) 창은 다시 시도', async () => {
    vaultGate.view = null
    await openVault()
    expect(lastVault()).toBeUndefined()
    const panel = screen.getByRole('region', { name: '마을 금고' })
    expect(panel).toHaveTextContent('금고를 불러오지 못했습니다')
    const before = vaultGate.loads
    vaultGate.view = VAULT
    fireEvent.click(within(panel).getByRole('button', { name: '다시 시도' }))
    await flush()
    expect(vaultGate.loads).toBe(before + 1)
    expect(screen.getByText('마을 등대 — 1단계')).toBeInTheDocument()
  })

  test('등대 앞 행동으로 창을 열고, 기부하면 잔액·지갑·금고를 다시 맞춘다', async () => {
    const asked: number[] = []
    vaultGate.donate = async (n) => {
      asked.push(n)
      return { ok: true, view: { ...VAULT, total: VAULT.total + n, me: { gift: 62_000, auto: 9_000 }, top: { ...VAULT.top, avatar: null }, ranks: [{ ...VAULT.ranks[0], avatar: null }] }, balance: 1234 - n }
    }
    await openVault(makeView({ gold: 1234 }))
    expect(screen.getByText('마을 등대 — 1단계')).toBeInTheDocument()
    const loads = vaultGate.loads
    // 기부 뒤 다시 읽기가 실패해도 기부 응답 값(캐릭터는 앞서 받은 값으로 채움)이 남는다
    vaultGate.view = null
    fireEvent.change(screen.getByRole('spinbutton', { name: '기부 금액' }), { target: { value: '1000' } })
    fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
    fireEvent.click(screen.getByRole('button', { name: '기부' }))
    await flush()
    await flush()
    expect(asked).toEqual([1000])
    expect(screen.getByText('1,000 JWD를 기부했습니다')).toBeInTheDocument()
    expect(screen.getByText('234 JWD')).toBeInTheDocument()
    expect(walletGate.refresh).toBe(1)
    expect(vaultGate.loads).toBe(loads + 1)
    expect(screen.getByText('금고 1,241,000 JWD')).toBeInTheDocument()
    await advance(50)
    expect(lastVault()?.top).toEqual({ handle: '가', avatar: 'o1' })
  })

  test('기부 거절은 오류 문구로 알리고 잔액을 바꾸지 않는다', async () => {
    vaultGate.donate = async () => ({ ok: false, error: 'not_enough_gold' })
    await openVault(makeView({ gold: 5000 }))
    fireEvent.change(screen.getByRole('spinbutton', { name: '기부 금액' }), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
    fireEvent.click(screen.getByRole('button', { name: '기부' }))
    await flush()
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('JWD가 부족합니다')
    expect(screen.getByText('5,000 JWD')).toBeInTheDocument()
    expect(walletGate.refresh).toBe(0)
  })
})

describe('마을 금고 — 결과를 모르는 기부 실패', () => {
  const VAULT_AT: At = { pos: tileCenter(7, 25), facing: 'up' }
  const VAULT = {
    total: 1_240_000, stage: 1, floor: 15_000, next: { stage: 2, need: 1_800_000, left: 560_000 }, me: { gift: 60_000, auto: 9_000 },
    ranks: [], top: null, stages: [],
  }
  afterEach(() => {
    vaultGate.view = null
    vaultGate.donate = async () => ({ ok: false, error: 'network' })
    vaultGate.load = null
    walletGate.onRefresh = null
    resetWallet()
  })
  test('기부 전에 나간 금고 읽기가 기부 뒤에 늦게 와도 새 값을 덮지 않는다', async () => {
    let late: (v: unknown) => void = () => {}
    vaultGate.load = () => new Promise((res) => { late = res })
    vaultGate.donate = async (n) => ({ ok: true, view: { ...VAULT, total: VAULT.total + n }, balance: 5000 - n })
    stubTouch()
    await mount(makeView({ gold: 5000 }), VAULT_AT)
    const firstLoad = late
    // 첫 읽기가 아직 안 끝났다: 창을 열면 불러오는 중. 응답 전에 기부 화면을 쓰려고 기부 응답 값을 먼저 받는다
    press()
    release()
    await flush()
    await advance(300)
    expect(screen.getByText('금고를 불러오는 중입니다')).toBeInTheDocument()
    firstLoad(null)
    await flush()
    // 다시 시도: 이번 읽기도 늦게 온다
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    const secondLoad = late
    await flush()
    expect(screen.getByText('금고를 불러오는 중입니다')).toBeInTheDocument()
    secondLoad(VAULT)
    await flush()
    // 새 읽기 하나를 띄워 두고(늦게 옴) 기부한다
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    press()
    release()
    await flush()
    await advance(300)
    const staleLoad = late
    vaultGate.load = null
    vaultGate.view = null
    fireEvent.change(screen.getByRole('spinbutton', { name: '기부 금액' }), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
    fireEvent.click(screen.getByRole('button', { name: '기부' }))
    await flush()
    await flush()
    expect(screen.getByText('금고 1,242,000 JWD')).toBeInTheDocument()
    await act(async () => { staleLoad(VAULT) })
    expect(screen.getByText('금고 1,242,000 JWD')).toBeInTheDocument()
  })
  test('network 실패면 지갑·금고를 다시 읽어 잔액을 맞추고, 다시 시도 대신 잔액을 확인하라고 한다', async () => {
    vaultGate.view = VAULT
    vaultGate.loads = 0
    walletGate.refresh = 0
    vaultGate.donate = async () => ({ ok: false, error: 'network' })
    stubTouch()
    await mount(makeView({ gold: 5000 }), VAULT_AT)
    press()
    release()
    await flush()
    await advance(300)
    // 서버에서는 이미 빠졌다: 다시 읽으면 3,000과 늘어난 금고
    walletGate.onRefresh = () => setBalance(3000)
    vaultGate.view = { ...VAULT, total: VAULT.total + 2000, me: { gift: 62_000, auto: 9_000 } }
    const loads = vaultGate.loads
    fireEvent.change(screen.getByRole('spinbutton', { name: '기부 금액' }), { target: { value: '2000' } })
    fireEvent.click(screen.getByRole('button', { name: '기부하기' }))
    fireEvent.click(screen.getByRole('button', { name: '기부' }))
    await flush()
    await flush()
    await flush()
    expect(walletGate.refresh).toBe(1)
    expect(vaultGate.loads).toBe(loads + 1)
    expect(screen.getByRole('alert')).toHaveTextContent('확인 중입니다. 잔액을 확인해 주세요')
    expect(screen.queryByText('다시 시도해 주세요')).not.toBeInTheDocument()
    expect(screen.getByText('3,000 JWD')).toBeInTheDocument()
    expect(screen.getByText('금고 1,242,000 JWD')).toBeInTheDocument()
    // 금액 입력은 그대로 남는다(성공한 기부가 아니다)
    expect(screen.getByRole('spinbutton', { name: '기부 금액' })).toHaveValue(2000)
  })
})

describe('fishing Game: 이어 걷기', () => {
  test('마을 북쪽 길 끝에서 위로 계속 걸으면 페이드 없이 강 맵 남쪽 끝으로 넘어간다', async () => {
    await mount(makeView({ areas: [...DEFAULT_AREAS] }), { area: 'village', pos: tileCenter(24, 1), facing: 'up' })
    key('ArrowUp', true)
    await advance(400)
    key('ArrowUp', false)
    const s = lastScene()
    expect(s.map.id).toBe('river')
    expect(s.fade).toBe(0)
    expect(Math.floor(s.player.pos.y / TILE)).toBeGreaterThan(RIVER.h - 4)
  })
})

describe('신규 지역 낚싯대 조건', () => {
  test('상점은 카본과 명장 낚싯대로 열 수 있는 지역을 구분한다', async () => {
    await mountAtShop(makeView(), '낚싯대')
    const rods = within(screen.getByRole('list', { name: '낚싯대 목록' }))
    expect(rods.getByText('안개 계곡(계곡 길 정비)를 열 수 있습니다')).toBeInTheDocument()
    expect(rods.getByText('등대 갯바위(갯바위 장화)를 열 수 있습니다')).toBeInTheDocument()
  })

  test.each([
    ['gorge', RIVER, '카본 낚싯대'],
    ['cape', VILLAGE, '명장의 낚싯대'],
  ] as const)('%s 해금이 거절되면 해당 지역의 낚싯대 단계를 표시한다', async (target, map, name) => {
    const { front } = map.gates.find(g => g.area === target)!
    await mount(makeView({ gold: 500_000, rodTier: 5 }), { area: map.id, pos: tileCenter(front.tx, front.ty), facing: front.facing })
    press()
    release()
    await advance(300)
    route({ unlockArea: () => Promise.reject(new ApiError('need_rod', 400)) })
    fireEvent.click(within(screen.getByRole('region', { name: '지역 열기' })).getByRole('button', { name: '열기' }))
    await flush()
    expect(screen.getByText(name + ' 이상이 있어야 합니다')).toBeInTheDocument()
  })
})
