// 폐광 탐험 화면 흐름(탐험 개편 설계 docs/superpowers/specs/2026-12-08-mine-explore-design.md §4.1~4.4, 작업 7).
// 가짜 world 서버와 장면(drawWorld)으로 입장·캐기 줄·폭탄·내려가기·나가기·체력 막대·친구 숨기기를 본다.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { Game } from './Game.tsx'
import { ApiError, world } from '../../lib/api.ts'
import { drawWorld } from './scene.ts'
import { TILE, tileOf, type Facing, type Vec } from './map.ts'
import { DEFAULT_AREAS, type AreaId } from './data.ts'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { newIsle, type View } from './logic.ts'
import { isleMap } from './isle.ts'
import { TEMPLATES, type FloorView } from './mine/floors.ts'
import type { MineView } from './mine/actions.ts'
import type { MineObj } from './mine/state.ts'
import { MINE_BAD_SPOT, MINE_DOOR_FRONT } from './mine/nav.ts'
import { BOMB_DAILY } from './mine/data.ts'

vi.mock('../../lib/api.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../lib/api.ts')>()
  return { ...orig, world: vi.fn(), worldVisit: vi.fn(), worldPlayers: vi.fn(async () => []) }
})
vi.mock('../../platform/auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1', handle: 'kane', is_admin: false } }) }))
const roomGate = vi.hoisted(() => ({ joins: [] as string[], peers: [] as unknown[] }))
vi.mock('../../platform/world/room.ts', async () => {
  const { vi: v } = await import('vitest')
  return {
    joinWorldRoom: (_gameId: string, area: string) => {
      roomGate.joins.push(area)
      return { tick: v.fn(), leave: v.fn(), peers: () => roomGate.peers, count: () => 1 }
    },
  }
})
vi.mock('../../platform/world/presence.ts', async () => {
  const { vi: v } = await import('vitest')
  return { joinWorldPresence: () => ({ update: v.fn(), leave: v.fn(), peers: () => [], onChange: () => () => {} }) }
})
vi.mock('../../platform/vault/api.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../platform/vault/api.ts')>()
  return { ...orig, loadVault: async () => null }
})
vi.mock('../../platform/wallet/useWallet.ts', () => ({ refreshWallet: () => Promise.resolve() }))
vi.mock('../index.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../index.ts')>()
  return { ...orig, getWorld: (id: string) => { const w = orig.getWorld(id); return w && { ...w, manifest: { ...w.manifest, hidden: false } } } }
})
vi.mock('./scene.ts', () => ({ drawWorld: vi.fn(), releaseSceneCache: vi.fn(), galleryScene: vi.fn(() => ({ exhibits: [], tape: [], theme: null })), SCENE_W: 160, SCENE_H: 240, statuePlateAt: () => ({ x: 0, y: 0 }) }))
vi.mock('../../platform/world/hallOfFame.ts', () => ({ loadHallOfFame: vi.fn(() => Promise.resolve({ records: [], site: [] })) }))
vi.mock('./minimap.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./minimap.ts')>()
  return { ...orig, minimapUrl: vi.fn(() => 'data:mini'), spotHighlightUrl: vi.fn(() => 'data:hl'), releaseMinimapCache: vi.fn() }
})
vi.mock('./sprites.ts', async (importOriginal) => ({
  SPRITES: (await importOriginal<typeof import('./sprites.ts')>()).SPRITES,
  drawSpriteData: vi.fn(),
  spriteDataUrl: vi.fn((name: string) => `data:${name}`),
}))

class TestPointerEvent extends MouseEvent {
  pointerId: number
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init)
    this.pointerId = init.pointerId ?? 1
  }
}
const OriginalPointerEvent = window.PointerEvent
beforeAll(() => { (window as unknown as { PointerEvent: unknown }).PointerEvent = TestPointerEvent })
afterAll(() => { (window as unknown as { PointerEvent: unknown }).PointerEvent = OriginalPointerEvent })

const worldMock = vi.mocked(world)
type Body = { game: string; action: 'load' } | { game: string; action: 'act'; payload: { type: string } & Record<string, unknown> }
type Res = { view: View; result: unknown; server_now: number }
type Handler = (body: Body) => Promise<Res>
let handlers: Record<string, Handler> = {}
function route(h: Record<string, Handler>) {
  handlers = { ...handlers, ...h }
}
const ok = (view: View, result: unknown = null): Promise<Res> => Promise.resolve({ view, result, server_now: Date.now() })
const calls = (type: string) =>
  worldMock.mock.calls.map(([b]) => b as Body).filter((b) => b.action === 'act' && b.payload.type === type) as Extract<Body, { action: 'act' }>[]

// 층 틀 0: 올라가는 사다리 (9,1), 도착 칸 (9,2) 위를 본다. (9,3)·(10,2)·(8,2)는 바닥
const T0 = TEMPLATES[0]
const UP = T0.up
const fv = (over: Partial<FloorView> = {}): FloorView => ({ floor: 1, rows: T0.rows, up: UP, lift: null, objs: [], exit: null, ...over })
const mineView = (over: Partial<MineView> = {}): MineView => ({
  deepest: 5, gems: {}, bombs: 3, bombsLeftToday: BOMB_DAILY, energy: 100, energyMax: 360, energyDay: 120, here: null, ...over,
})
const makeView = (mine: Partial<MineView> = {}, over: Partial<View> = {}): View => ({
  gold: 0, totalEarned: 0, rodTier: 1, bagTier: 1, areas: [...DEFAULT_AREAS, 'cave'], bag: [], dex: {}, legends: [], tackles: [], equipped: [], challenges: {},
  wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, isle: newIsle('crescent'), mine: mineView(mine), ...over,
})

const tileCenter = (tx: number, ty: number): Vec => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 })
const flush = () => act(async () => { await Promise.resolve() })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const press = () => fireEvent.keyDown(window, { key: ' ', code: 'Space' })
const release = () => fireEvent.keyUp(window, { key: ' ', code: 'Space' })
const tap = () => { press(); release() }
const key = (code: string, down: boolean) => (down ? fireEvent.keyDown(window, { code, key: code }) : fireEvent.keyUp(window, { code, key: code }))
const bombKey = () => { key('KeyB', true); key('KeyB', false) }
const lastScene = () => {
  const c = vi.mocked(drawWorld).mock.calls.at(-1)
  if (!c) throw new Error('drawWorld was not called')
  return c[1]
}
/** 그 방향으로 돌아서기만 한다(앞 칸이 막혀 있으면 걷지 않는다) */
async function turn(code: string) {
  key(code, true)
  await advance(16)
  key(code, false)
  await advance(20)
}

async function mount(view: View, at: { area: AreaId; pos: Vec; facing: Facing } = { area: 'cave', pos: tileCenter(MINE_DOOR_FRONT.tx, MINE_DOOR_FRONT.ty), facing: MINE_DOOR_FRONT.facing }) {
  localStorage.setItem('fishing-pos:u1', JSON.stringify(at))
  handlers = {}
  route({ load: () => ok(view) })
  worldMock.mockImplementation(((body: Body) => {
    const k = body.action === 'load' ? 'load' : body.payload.type
    const h = handlers[k]
    return h ? h(body) : Promise.reject(new Error(`unexpected ${k}`))
  }) as unknown as typeof world)
  render(<Game gameId="fishing" />)
  for (let i = 0; i < 20 && vi.mocked(drawWorld).mock.calls.length === 0; i++) {
    await flush()
    await advance(20)
  }
}

/** 갱도 입구에서 층 고르기 창을 열고 1층을 골라 그 층(floorView) 도착 칸에 선다 */
async function enterFloor(floorView: FloorView, mine: Partial<MineView> = {}) {
  const view = makeView(mine)
  await mount(view)
  tap()
  await advance(320)
  route({ mineEnter: () => ok(makeView({ ...mine, here: floorView }), { floor: floorView.floor }) })
  fireEvent.click(screen.getByRole('button', { name: `${floorView.floor}층` }))
  await flush()
  await advance(400)
  return view
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'] })
  vi.setSystemTime(1_700_000_000_000)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ setTransform: vi.fn() }) as unknown as CanvasRenderingContext2D)
  worldMock.mockReset()
  localStorage.clear()
  vi.mocked(drawWorld).mockClear()
  roomGate.joins = []
  roomGate.peers = []
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('입장·나가기', () => {
  test('입구 창에서 1층 고르기 → mineEnter, 응답 뒤 그 층 도착 칸(here.up)으로 페이드', async () => {
    await enterFloor(fv())
    expect(calls('mineEnter')).toHaveLength(1)
    expect(calls('mineEnter')[0].payload).toMatchObject({ type: 'mineEnter', floor: 1 })
    expect(lastScene().map.id).toBe('mine')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: UP.tx, ty: UP.ty })
    expect(lastScene().player.facing).toBe('up')
    expect(screen.getByText('폐광 1층', { selector: '.fish-floor' })).toBeInTheDocument()
  })

  test('층을 고른 뒤 응답 전에 창을 닫고 걸어 나가면 응답이 와도 옮기지 않는다(입구 창은 이어 하기로 남는다)', async () => {
    await mount(makeView())
    tap()
    await advance(320)
    let resolve: (r: Res) => void = () => {}
    route({ mineEnter: () => new Promise<Res>((r) => { resolve = r }) })
    fireEvent.click(screen.getByRole('button', { name: '1층' }))
    await flush()
    expect(calls('mineEnter')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    await flush()
    key('ArrowLeft', true)
    await advance(400)
    key('ArrowLeft', false)
    await advance(20)
    const walked = tileOf(lastScene().player.pos)
    expect(walked).not.toEqual({ tx: MINE_DOOR_FRONT.tx, ty: MINE_DOOR_FRONT.ty })
    resolve({ view: makeView({ here: fv() }), result: { floor: 1 }, server_now: Date.now() })
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('cave')
    expect(tileOf(lastScene().player.pos)).toEqual(walked)
  })

  test('체력 막대는 폐광 맵에서만 보인다', async () => {
    const view = makeView()
    await mount(view)
    expect(screen.queryByRole('meter', { name: '체력' })).toBeNull()
    tap()
    await advance(320)
    route({ mineEnter: () => ok(makeView({ here: fv() }), { floor: 1 }) })
    fireEvent.click(screen.getByRole('button', { name: '1층' }))
    await flush()
    await advance(400)
    expect(screen.getByRole('meter', { name: '체력' })).toHaveAttribute('aria-valuenow', '100')
  })

  test('체력은 서버 시각 뒤 흐른 시간만큼 차서 보인다(상한까지)', async () => {
    await enterFloor(fv())
    vi.setSystemTime(Date.now() + 2 * 3_600_000) // 2시간 = 하루치 120의 1/12 → +10
    await advance(10_000)
    expect(screen.getByRole('meter', { name: '체력' })).toHaveAttribute('aria-valuenow', '110')
  })

  test('올라가는 사다리 → mineLeave를 보내고 응답을 기다리지 않고 동굴 입구 앞으로', async () => {
    await enterFloor(fv())
    route({ mineLeave: () => new Promise(() => {}) })
    tap()
    await flush()
    expect(calls('mineLeave')).toHaveLength(1)
    await advance(400)
    expect(lastScene().map.id).toBe('cave')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: MINE_DOOR_FRONT.tx, ty: MINE_DOOR_FRONT.ty })
    expect(screen.queryByRole('meter', { name: '체력' })).toBeNull()
  })

  test('머무는 층이 있으면 입구 창에 "n층 이어 하기", 누르면 요청 없이 그 층으로', async () => {
    const here = fv({ floor: 3 })
    await mount(makeView({ here }))
    tap()
    await advance(320)
    fireEvent.click(screen.getByRole('button', { name: '3층 이어 하기' }))
    await advance(400)
    expect(calls('mineEnter')).toHaveLength(0)
    expect(lastScene().map.id).toBe('mine')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: UP.tx, ty: UP.ty })
    expect(screen.getByText('폐광 3층', { selector: '.fish-floor' })).toBeInTheDocument()
  })

  test('폐광 안에서는 다른 사람을 그리지 않는다(접속 방은 mine-<층>)', async () => {
    roomGate.peers = [{ id: 'u2', handle: 'son', x: 300, y: 40, facing: 'down', moving: false, act: 'walk', outfit: JSON.stringify(DEFAULT_OUTFIT) }]
    await mount(makeView())
    await advance(50)
    expect(lastScene().others).toHaveLength(1)
    tap()
    await advance(320)
    route({ mineEnter: () => ok(makeView({ here: fv() }), { floor: 1 }) })
    fireEvent.click(screen.getByRole('button', { name: '1층' }))
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('mine')
    expect(lastScene().others).toHaveLength(0)
    expect(roomGate.joins).toContain('mine-1')
    expect(document.querySelectorAll('.fish-peer-tag')).toHaveLength(0)
  })
})

describe('캐기 줄', () => {
  const IRON: MineObj = [UP.tx, UP.ty + 1, 'iron', 2]

  test('바위 앞 행동 → mineHit 한 번(자리 at 포함), 응답 전 두 번 더 누르면 응답 뒤 한 번만 더 보낸다', async () => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    const resolvers: ((r: Res) => void)[] = []
    route({ mineHit: () => new Promise<Res>((r) => resolvers.push(r)) })
    tap()
    await flush()
    expect(calls('mineHit')).toHaveLength(1)
    expect(calls('mineHit')[0].payload).toMatchObject({ tx: UP.tx, ty: UP.ty + 1, at: { tx: UP.tx, ty: UP.ty } })
    await advance(20)
    expect(lastScene().swingMs).toBeGreaterThanOrEqual(0)
    tap()
    await flush()
    tap()
    await flush()
    expect(calls('mineHit')).toHaveLength(1)
    // 첫 응답: 철광석 내구도 1로 깎임 → 줄에 있던 입력 하나를 지금 자리에서 다시 구해 보낸다
    resolvers[0]({ view: makeView({ here: fv({ objs: [[IRON[0], IRON[1], 'iron', 1]] }), energy: 99 }), result: { broke: false, hp: 1, got: [], exit: null }, server_now: Date.now() })
    await flush()
    await flush()
    expect(calls('mineHit')).toHaveLength(2)
    await advance(20)
    expect(lastScene().map.nodes.find((n) => n.id === `${IRON[0]},${IRON[1]}`)?.hp).toBe(1)
    resolvers[1]({ view: makeView({ here: fv(), energy: 98 }), result: { broke: true, hp: 0, got: [{ mat: 'iron', n: 2 }], exit: { tx: IRON[0], ty: IRON[1], kind: 'ladder', to: 2 } }, server_now: Date.now() })
    await flush()
    await flush()
    await advance(50)
    expect(calls('mineHit')).toHaveLength(2)
    expect(screen.getByText('철 +2 · 사다리가 나왔습니다')).toBeInTheDocument()
    expect(lastScene().map.nodes).toHaveLength(0)
  })

  test('응답이 거절이면 알림만 띄우고 줄은 버린다(폐광 bad_spot은 자리 문구)', async () => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    let reject: (e: unknown) => void = () => {}
    route({ mineHit: () => new Promise<Res>((_, r) => { reject = r }) })
    tap()
    await flush()
    tap()
    await flush()
    reject(new ApiError('bad_spot', 400))
    await flush()
    await flush()
    expect(calls('mineHit')).toHaveLength(1)
    expect(screen.getByText(MINE_BAD_SPOT)).toBeInTheDocument()
  })

  test('가방이 가득 차서 버렸으면(lost) 알림 뒤에 안내를 붙인다', async () => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    route({ mineHit: () => ok(makeView({ here: fv() }), { broke: true, hp: 0, got: [{ mat: 'iron', n: 1 }], exit: null, lost: true }) })
    tap()
    await flush()
    await flush()
    expect(screen.getByText('철 +1 (가방이 가득 차서 일부를 버렸습니다)')).toBeInTheDocument()
  })

  test('체력이 없으면 체력 문구', async () => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    route({ mineHit: () => Promise.reject(new ApiError('no_energy', 400)) })
    tap()
    await flush()
    await flush()
    expect(screen.getByText('체력이 바닥났습니다. 시간이 지나면 다시 찹니다')).toBeInTheDocument()
  })
})

describe('다른 층 응답', () => {
  const IRON: MineObj = [UP.tx, UP.ty + 1, 'iron', 2]
  // 다른 틀(층 모양이 다르다)
  const T1 = TEMPLATES[1]
  const other = (floor: number): FloorView => ({ floor, rows: T1.rows, up: T1.up, lift: null, objs: [], exit: null })

  test('응답의 층 번호가 다르면(다른 창이 새로 들어갔다) 그 층 도착 칸으로 페이드', async () => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    route({ mineHit: () => ok(makeView({ here: other(5) }), { broke: false, hp: 1, got: [], exit: null }) })
    tap()
    await flush()
    await flush()
    await advance(400)
    expect(screen.getByText('폐광 5층', { selector: '.fish-floor' })).toBeInTheDocument()
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: T1.up.tx, ty: T1.up.ty })
    expect(roomGate.joins).toContain('mine-5')
  })

  test('같은 번호라도 층 모양이 다르면 그 층 도착 칸으로 옮긴다', async () => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    route({ mineHit: () => ok(makeView({ here: other(1) }), { broke: false, hp: 1, got: [], exit: null }) })
    tap()
    await flush()
    await flush()
    await advance(400)
    expect(lastScene().map.rows).toEqual(T1.rows)
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: T1.up.tx, ty: T1.up.ty })
  })

  test('응답에 머무는 층이 없으면(다른 창이 나갔다) 동굴 입구 앞으로', async () => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    route({ mineHit: () => ok(makeView({ here: null }), { broke: false, hp: 1, got: [], exit: null }) })
    tap()
    await flush()
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('cave')
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: MINE_DOOR_FRONT.tx, ty: MINE_DOOR_FRONT.ty })
  })

  test.each(['bad_rock', 'bad_spot'])('%s: 서버 상태를 한 번 다시 받아 다른 층이면 그 층으로', async (code) => {
    await enterFloor(fv({ objs: [IRON] }))
    await turn('ArrowDown')
    const loads = worldMock.mock.calls.filter(([b]) => (b as Body).action === 'load').length
    route({ mineHit: () => Promise.reject(new ApiError(code, 400)), load: () => ok(makeView({ here: other(2) })) })
    tap()
    await flush()
    await flush()
    await flush()
    await advance(400)
    expect(worldMock.mock.calls.filter(([b]) => (b as Body).action === 'load').length).toBe(loads + 1)
    expect(calls('mineHit')).toHaveLength(1)
    expect(screen.getByText('폐광 2층', { selector: '.fish-floor' })).toBeInTheDocument()
  })

  test('구멍이 나오면 떨어지는 층 수로 알린다', async () => {
    await enterFloor(fv({ objs: [[UP.tx, UP.ty + 1, 'rock', 1]] }))
    await turn('ArrowDown')
    const exit = { tx: UP.tx, ty: UP.ty + 1, kind: 'hole' as const, to: 4 }
    route({ mineHit: () => ok(makeView({ here: fv({ exit }) }), { broke: true, hp: 0, got: [], exit }) })
    tap()
    await flush()
    await flush()
    expect(screen.getByText('구멍이 나왔습니다! 3층 아래로 떨어집니다')).toBeInTheDocument()
  })
})

describe('내려가기', () => {
  test('나온 사다리 앞 행동 → mineDown { at }, 응답 뒤 새 층 here.up으로 페이드', async () => {
    await enterFloor(fv({ exit: { tx: UP.tx, ty: UP.ty + 1, kind: 'ladder', to: 2 } }))
    await turn('ArrowDown')
    const next = fv({ floor: 2 })
    route({ mineDown: () => ok(makeView({ here: next, deepest: 5 }), { floor: 2 }) })
    tap()
    await flush()
    expect(calls('mineDown')).toHaveLength(1)
    expect(calls('mineDown')[0].payload).toMatchObject({ at: { tx: UP.tx, ty: UP.ty } })
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('mine')
    expect(lastScene().player.facing).toBe('up')
    expect(screen.getByText('폐광 2층', { selector: '.fish-floor' })).toBeInTheDocument()
    expect(roomGate.joins).toContain('mine-2')
  })

  test('곡괭이질로 사다리가 막 나오면 0.5초 동안은 눌러도 내려가지 않는다(연타 보호)', async () => {
    const ROCK: MineObj = [UP.tx, UP.ty + 1, 'rock', 1]
    await enterFloor(fv({ objs: [ROCK] }))
    await turn('ArrowDown')
    const exit = { tx: UP.tx, ty: UP.ty + 1, kind: 'ladder' as const, to: 2 }
    route({
      mineHit: () => ok(makeView({ here: fv({ exit }) }), { broke: true, hp: 0, got: [], exit, lost: false }),
      mineDown: () => ok(makeView({ here: fv({ floor: 2 }) }), { floor: 2 }),
    })
    tap()
    await flush()
    await flush()
    await advance(100)
    // 연타: 사다리가 앞 칸에 나왔지만 아직 0.5초가 안 됐다
    tap()
    await flush()
    await advance(100)
    tap()
    await flush()
    expect(calls('mineDown')).toHaveLength(0)
    await advance(400)
    tap()
    await flush()
    expect(calls('mineDown')).toHaveLength(1)
  })

  test('곡괭이질을 보낸 직후 0.5초는 옆의 사다리로 돌아서 눌러도 내려가지 않는다', async () => {
    // 사다리는 왼쪽(아래를 볼 때 시계 방향으로 다음 칸), 바위는 아래
    const ROCK: MineObj = [UP.tx, UP.ty + 1, 'rock', 1]
    const exit = { tx: UP.tx - 1, ty: UP.ty, kind: 'ladder' as const, to: 2 }
    await enterFloor(fv({ objs: [ROCK], exit }))
    await turn('ArrowDown')
    route({
      mineHit: () => ok(makeView({ here: fv({ exit }) }), { broke: true, hp: 0, got: [], exit: null, lost: false }),
      mineDown: () => ok(makeView({ here: fv({ floor: 2 }) }), { floor: 2 }),
    })
    tap()
    await flush()
    await flush()
    expect(calls('mineHit')).toHaveLength(1)
    // 바위가 사라져 앞 칸이 비었으니 행동은 옆 칸 사다리로 돌아선다
    tap()
    await flush()
    expect(calls('mineDown')).toHaveLength(0)
    expect(calls('mineLeave')).toHaveLength(0)
    await advance(500)
    tap()
    await flush()
    expect(calls('mineDown')).toHaveLength(1)
  })

  test('구멍으로 떨어지면 "n층 아래로 떨어졌습니다"', async () => {
    await enterFloor(fv({ exit: { tx: UP.tx, ty: UP.ty + 1, kind: 'hole', to: 4 } }))
    await turn('ArrowDown')
    route({ mineDown: () => ok(makeView({ here: fv({ floor: 4 }) }), { floor: 4 }) })
    tap()
    await flush()
    await flush()
    await advance(200)
    expect(screen.getByText(/3층 아래로 떨어졌습니다/)).toBeInTheDocument()
    expect(screen.getByText('폐광 4층', { selector: '.fish-floor' })).toBeInTheDocument()
  })
})

describe('폭탄', () => {
  const ROCK: MineObj = [UP.tx + 2, UP.ty, 'rock', 1]

  test('B 키 → 앞 칸이 벽이면 발밑에 mineBomb, 2초 연출이 끝나고 응답도 오면 맵을 바꾸고 알림', async () => {
    await enterFloor(fv({ objs: [ROCK] }))
    route({ mineBomb: () => ok(makeView({ here: fv(), bombs: 2, bombsLeftToday: BOMB_DAILY - 1 }), { broke: 1, got: { mats: { stone: 2 }, gems: {} }, lost: false, exit: null }) })
    bombKey()
    await flush()
    expect(calls('mineBomb')).toHaveLength(1)
    expect(calls('mineBomb')[0].payload).toMatchObject({ tx: UP.tx, ty: UP.ty, at: { tx: UP.tx, ty: UP.ty } })
    await advance(100)
    expect(lastScene().bombAt).toEqual({ tx: UP.tx, ty: UP.ty })
    expect(lastScene().map.nodes).toHaveLength(1)
    await advance(1800)
    expect(lastScene().blast).toMatchObject({ tx: UP.tx, ty: UP.ty })
    await advance(300)
    await flush()
    await advance(50)
    expect(lastScene().bombAt ?? null).toBeNull()
    expect(lastScene().blast ?? null).toBeNull()
    expect(lastScene().map.nodes).toHaveLength(0)
    expect(screen.getByText('돌 +2')).toBeInTheDocument()
  })

  test('연출 중에 폐광을 나가면 늦은 폭탄 결과로 맵·알림을 건드리지 않는다', async () => {
    await enterFloor(fv({ objs: [ROCK] }))
    route({
      mineBomb: () => ok(makeView({ here: fv(), bombs: 2 }), { broke: 1, got: { mats: { stone: 2 }, gems: {} }, lost: false, exit: null }),
      mineLeave: () => ok(makeView({ here: null, bombs: 2 })),
    })
    bombKey()
    await flush()
    await advance(300)
    tap() // 올라가는 사다리 → 나가기
    await flush()
    await advance(400)
    expect(lastScene().map.id).toBe('cave')
    await advance(2000)
    expect(screen.queryByText('돌 +2')).toBeNull()
    expect(lastScene().map.id).toBe('cave')
  })

  test('줄에 넣은 폭탄을 그새 다 썼으면 보내지 않고 알린다', async () => {
    await enterFloor(fv({ objs: [ROCK] }), { bombs: 1 })
    let resolve: (r: Res) => void = () => {}
    route({ mineBomb: () => new Promise<Res>((r) => { resolve = r }) })
    bombKey()
    await flush()
    bombKey() // 응답 전: 폭탄 1개로 보여 줄에 넣는다
    await flush()
    resolve({ view: makeView({ here: fv(), bombs: 0 }), result: { broke: 1, got: { mats: {}, gems: {} }, lost: false, exit: null }, server_now: Date.now() })
    await flush()
    await advance(2100)
    await flush()
    expect(calls('mineBomb')).toHaveLength(1)
    expect(screen.getByText('폭탄이 없습니다')).toBeInTheDocument()
  })

  test('앞 칸이 빈 바닥이면 앞 칸에 놓는다', async () => {
    await enterFloor(fv({ objs: [ROCK] }))
    await turn('ArrowRight')
    route({ mineBomb: () => ok(makeView({ here: fv(), bombs: 2 }), { broke: 1, got: { mats: {}, gems: {} }, lost: false, exit: null }) })
    bombKey()
    await flush()
    expect(calls('mineBomb')[0].payload).toMatchObject({ tx: UP.tx + 1, ty: UP.ty, at: { tx: UP.tx, ty: UP.ty } })
  })

  test('폭탄이 없거나 오늘 다 썼으면 보내지 않고 알림', async () => {
    await enterFloor(fv(), { bombs: 0 })
    bombKey()
    await flush()
    expect(calls('mineBomb')).toHaveLength(0)
    expect(screen.getByText('폭탄이 없습니다')).toBeInTheDocument()
  })

  test('오늘 다 쓴 폭탄: 하루 한도 문구', async () => {
    await enterFloor(fv(), { bombsLeftToday: 0 })
    bombKey()
    await flush()
    expect(calls('mineBomb')).toHaveLength(0)
    expect(screen.getByText(`오늘은 폭탄을 더 쓸 수 없습니다 (하루 ${BOMB_DAILY}개)`)).toBeInTheDocument()
  })

  test('폐광 밖에서는 B 키가 아무것도 하지 않는다', async () => {
    await mount(makeView())
    bombKey()
    await flush()
    expect(calls('mineBomb')).toHaveLength(0)
  })

  test('터치: 폭탄 버튼은 폐광 안에서만 보이고 누르면 mineBomb', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(any-pointer: coarse)', media: q, addEventListener: () => {}, removeEventListener: () => {} }))
    await mount(makeView())
    expect(screen.queryByTestId('fish-bomb')).toBeNull()
    tap()
    await advance(320)
    route({ mineEnter: () => ok(makeView({ here: fv() }), { floor: 1 }) })
    fireEvent.click(screen.getByRole('button', { name: '1층' }))
    await flush()
    await advance(400)
    route({ mineBomb: () => new Promise(() => {}) })
    const b = screen.getByTestId('fish-bomb')
    fireEvent.pointerDown(b, { pointerId: 4 })
    fireEvent.pointerUp(b, { pointerId: 4 })
    await flush()
    expect(calls('mineBomb')).toHaveLength(1)
  })
})

test('작업대: 갱도를 보수했으면 폭탄 만들기 → mineCraftBomb', async () => {
  const isle = { ...newIsle('twin'), mats: { wood: 0, stone: 20, iron: 10, crystal: 0, goldOre: 0 } }
  const wb = isleMap('twin').fixtures.find((f) => f.act.kind === 'workbench')!.front
  await mount(makeView({}, { isle }), { area: 'isle', pos: tileCenter(wb.tx, wb.ty), facing: wb.facing })
  await advance(50)
  tap()
  await advance(320)
  route({ mineCraftBomb: () => ok(makeView({ bombs: 4 }, { isle }), { bombs: 4 }) })
  fireEvent.click(screen.getByRole('button', { name: '1개 만들기' }))
  await flush()
  expect(calls('mineCraftBomb')[0].payload).toMatchObject({ n: 1 })
})

test('작업대: 갱도를 보수하지 않았으면 폭탄 줄이 없다', async () => {
  const isle = { ...newIsle('twin'), mats: { wood: 0, stone: 20, iron: 10, crystal: 0, goldOre: 0 } }
  const wb = isleMap('twin').fixtures.find((f) => f.act.kind === 'workbench')!.front
  await mount({ ...makeView({}, { isle }), mine: null }, { area: 'isle', pos: tileCenter(wb.tx, wb.ty), facing: wb.facing })
  await advance(50)
  tap()
  await advance(320)
  expect(screen.getByRole('region', { name: '작업대' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '1개 만들기' })).toBeNull()
})
