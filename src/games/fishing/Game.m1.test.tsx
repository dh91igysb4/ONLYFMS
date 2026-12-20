// 낚시 5부 M1 화면 배선: 물때(밀물 이동·안내), 얼음 구멍 뚫기, 새 오류 문구.
// 강 맵 자리에 합성 맵(진흙·갯골·얼음판)을 넣어 실제 지역 없이 검사한다(Game.test.tsx와 같은 가짜 서버·장면).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Game } from './Game.tsx'
import { ApiError, world } from '../../lib/api.ts'
import { drawWorld } from './scene.ts'
import { SEASON_ANCHOR_MS } from './clock.ts'
import { ALL_AREAS_OPEN, TILE, defineMap, nearestDryTile, tileAt, tileOf, type Facing, type Vec } from './map.ts'
import { pierEnd } from './map.ts'
import { VILLAGE } from './maps/village.ts'
import type { AreaId } from './data.ts'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import type { PendingView, View } from './logic.ts'
import { barParams, barResult } from './minigame.ts'
import { M1_FIXTURE, withTempData } from './testFixtures.ts'

const ROWS = Array.from({ length: 34 }, (_, ty) =>
  Array.from({ length: 30 }, (_, tx) => {
    if (ty === 6 && tx >= 8 && tx <= 10) return 'r' // 갯골(늘 물)
    if (ty >= 4 && ty <= 8 && tx >= 4 && tx <= 14) return 'm' // 진흙
    if (ty >= 28 && ty <= 31 && tx >= 18 && tx <= 23) return 'i' // 얼음판
    return '.'
  }).join(''),
)
const FLAT = vi.hoisted(() => ({ map: null as unknown }))
FLAT.map = defineMap('river', ROWS, {
  tidal: true,
  spots: { river: 'river', mud: 'river', hole: 'river' },
  exits: [{ edge: 's', from: 24, to: 25, target: 'village', entry: { tx: 24, ty: 2, facing: 'down' } }],
})
const flat = FLAT.map as ReturnType<typeof defineMap>

vi.mock('../../lib/api.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../lib/api.ts')>()
  return { ...orig, world: vi.fn() }
})
vi.mock('../../platform/auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }))
vi.mock('./scene.ts', () => ({ drawWorld: vi.fn(), releaseSceneCache: vi.fn(), SCENE_W: 160, SCENE_H: 240 }))
vi.mock('./maps/index.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./maps/index.ts')>()
  return { ...orig, mapFor: (area: AreaId) => (area === 'river' ? (FLAT.map as never) : orig.mapFor(area)) }
})
vi.mock('./minimap.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./minimap.ts')>()
  return { ...orig, minimapUrl: vi.fn(() => 'data:mini'), spotHighlightUrl: vi.fn(() => 'data:hl'), releaseMinimapCache: vi.fn() }
})
vi.mock('./sprites.ts', () => ({ spriteDataUrl: vi.fn((name: string) => `data:${name}`) }))
vi.mock('./minigame.ts', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./minigame.ts')>()
  return { ...orig, barResult: vi.fn(orig.barResult), barParams: vi.fn(orig.barParams) }
})

const worldMock = vi.mocked(world)
type Body = { game: string; action: 'load' } | { game: string; action: 'act'; payload: { type: string } & Record<string, unknown> }
type Handler = (body: Body) => Promise<{ view: View; result: unknown; server_now: number }>
function route(handlers: Record<string, Handler>) {
  worldMock.mockImplementation(((body: Body) => {
    const key = body.action === 'load' ? 'load' : body.payload.type
    const h = handlers[key]
    if (!h) return Promise.reject(new Error(`unexpected ${key}`))
    return h(body)
  }) as unknown as typeof world)
}
const ok = (view: View, result: unknown = null) => Promise.resolve({ view, result, server_now: Date.now() })
const makeView = (over: Partial<View> = {}): View => ({
  gold: 0, totalEarned: 0, rodTier: 1, bagTier: 1, areas: ['village', 'river', 'forest'], bag: [], dex: {}, legends: [], tackles: [], equipped: [], challenges: {}, wardrobe: [], outfit: { ...DEFAULT_OUTFIT }, pending: null, ...over,
})
const pending = (biteDelayMs = 60_000): PendingView => ({ biteDelayMs, startedAt: Date.now(), hooked: false, species: null, sizeCm: null })
const calls = (type: string) =>
  worldMock.mock.calls.map(([b]) => b as Body).filter((b) => b.action === 'act' && b.payload.type === type) as Extract<Body, { action: 'act' }>[]

/** 게임 m분(0~1439)이 되는 실제 시각 */
const atMinute = (m: number) => SEASON_ANCHOR_MS + m * 1000
const tileCenter = (tx: number, ty: number): Vec => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 })
const flush = () => act(async () => { await Promise.resolve() })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const press = () => fireEvent.keyDown(window, { key: ' ', code: 'Space' })
const release = () => fireEvent.keyUp(window, { key: ' ', code: 'Space' })
const key = (code: string, down: boolean) => (down ? fireEvent.keyDown(window, { code, key: code }) : fireEvent.keyUp(window, { code, key: code }))
const lastScene = () => {
  const c = vi.mocked(drawWorld).mock.calls.at(-1)
  if (!c) throw new Error('drawWorld was not called')
  return c[1]
}
async function walk(code: string, ms: number) {
  key(code, true)
  await advance(ms)
  key(code, false)
  await advance(20)
}
async function mount(at: { area: AreaId; pos: Vec; facing: Facing }, view = makeView()) {
  localStorage.setItem('fishing-pos:u1', JSON.stringify(at))
  route({ load: () => ok(view) })
  render(<Game gameId="fishing" />)
  // 첫 view를 받고 첫 프레임을 그릴 때까지(첫 테스트는 모듈 준비로 늦을 수 있다)
  for (let i = 0; i < 20 && vi.mocked(drawWorld).mock.calls.length === 0; i++) {
    await flush()
    await advance(20)
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'] })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({ setTransform: vi.fn() }) as unknown as CanvasRenderingContext2D)
  worldMock.mockReset()
  localStorage.clear()
  vi.mocked(drawWorld).mockClear()
  vi.mocked(barResult).mockClear()
  vi.mocked(barParams).mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('물때', () => {
  test('등대 조수 웅덩이는 밀물에 물때 안내만, 썰물에는 제자리에서 낚시 가능하며 서버 거절도 해당 자리로 안내한다', async () => {
    vi.setSystemTime(atMinute(119))
    const view = makeView({ areas: ['village', 'cape'], rodTier: 5 })
    await mount({ area: 'cape', pos: tileCenter(23, 22), facing: 'down' }, view)
    expect(lastScene().map.tidal).toBe(true)
    expect(screen.getByText('스페이스로 물때')).toBeInTheDocument()
    const notice = '조수 웅덩이에서는 썰물(2~6시·14~18시)에만 낚시할 수 있습니다'
    press()
    release()
    await flush()
    expect(calls('cast')).toHaveLength(0)
    expect(screen.getByText(notice)).toBeInTheDocument()
    await advance(3200)
    expect(screen.getByText('스페이스로 낚시')).toBeInTheDocument()
    route({ load: () => ok(view), cast: () => Promise.reject(new ApiError('spot_closed', 400)) })
    press()
    await advance(100)
    release()
    await flush()
    expect(calls('cast')[0].payload).toMatchObject({ area: 'cape', spot: 'reef' })
    expect(screen.getByRole('alert')).toHaveTextContent(notice)
  })

  test('갯벌 갯골에서 충전한 뒤 서버가 밀물로 거절하면 갯골 안내를 유지한다', async () => {
    vi.setSystemTime(atMinute(3 * 60))
    const view = makeView({ areas: ['village', 'tideflat'] })
    await mount({ area: 'tideflat', pos: tileCenter(15, 11), facing: 'down' }, view)
    await walk('ArrowDown', 700)
    route({ load: () => ok(view), cast: () => Promise.reject(new ApiError('spot_closed', 400)) })
    press()
    await advance(100)
    release()
    await flush()
    expect(calls('cast')[0].payload).toMatchObject({ area: 'tideflat', spot: 'creek' })
    expect(screen.getByRole('alert')).toHaveTextContent('물이 들어와 갯골에 갈 수 없습니다')
  })

  test('썰물에 진흙으로 걸어 들어가고, 썰물 끝 30분 전 "곧 밀물입니다", 밀물이 들면 가장 가까운 땅으로 옮겨지고 알림', async () => {
    vi.setSystemTime(atMinute(5 * 60 + 25))
    await mount({ area: 'river', pos: tileCenter(3, 5), facing: 'right' })
    expect(lastScene().dyn?.tide).toBe('low')
    await walk('ArrowRight', 450)
    const onMud = tileOf(lastScene().player.pos)
    expect(tileAt(flat, onMud.tx, onMud.ty)).toBe('mud')
    expect(screen.queryByText('곧 밀물입니다')).toBeNull()
    await advance(6_000) // 5:31 → 썰물 끝 29분 전
    expect(screen.getByText('곧 밀물입니다')).toBeInTheDocument()
    await advance(28_000) // 5:59.5
    expect(tileOf(lastScene().player.pos)).toEqual(onMud)
    await advance(1_000) // 6:00.5 밀물 → 페이드(300ms) 뒤 옮김
    await advance(400)
    expect(lastScene().dyn?.tide).toBe('high')
    expect(tileOf(lastScene().player.pos)).toEqual(nearestDryTile(flat, onMud, ALL_AREAS_OPEN))
    expect(screen.getByText('밀물이 들어와 물가로 나왔습니다')).toBeInTheDocument()
  })

  test('낚시 중에는 밀물이 들어도 옮기지 않고, 끝난 뒤에 옮긴다', async () => {
    vi.setSystemTime(atMinute(5 * 60 + 50))
    await mount({ area: 'river', pos: tileCenter(3, 5), facing: 'right' })
    // 갯골 위(9, 5)까지 걸어가 아래(갯골)를 본다
    await walk('ArrowRight', 1300)
    await walk('ArrowDown', 30)
    const spot = tileOf(lastScene().player.pos)
    expect(tileAt(flat, spot.tx, spot.ty)).toBe('mud')
    expect(tileAt(flat, spot.tx, spot.ty + 1)).toBe('river')
    const view = makeView()
    route({
      load: () => ok(view),
      cast: () => { const p = pending(); return ok({ ...view, pending: p }, p) },
      resolve: () => ok(view, { caught: null }),
    })
    press()
    await advance(200)
    release()
    await flush()
    expect(calls('cast')).toHaveLength(1)
    expect(calls('cast')[0].payload.spot).toBe('river')
    await advance(15_000) // 6:05 밀물, 아직 기다리는 중
    expect(lastScene().phase).toBe('waiting')
    expect(tileOf(lastScene().player.pos)).toEqual(spot)
    press() // 너무 일찍 챔 → 놓침 → 결과 1.2초 뒤 대기
    release()
    await flush()
    await advance(1300)
    await advance(400)
    expect(tileOf(lastScene().player.pos)).toEqual(nearestDryTile(flat, spot, ALL_AREAS_OPEN))
  })
})

test('창이 열려 있으면 밀물이 들어도 옮기지 않고, 닫은 뒤에 옮긴다', async () => {
  vi.setSystemTime(atMinute(5 * 60 + 58))
  await mount({ area: 'river', pos: tileCenter(3, 5), facing: 'right' })
  await walk('ArrowRight', 450)
  const onMud = tileOf(lastScene().player.pos)
  expect(tileAt(flat, onMud.tx, onMud.ty)).toBe('mud')
  fireEvent.click(screen.getByRole('button', { name: '가방' }))
  await advance(3_000) // 6:01 밀물
  await advance(400)
  expect(tileOf(lastScene().player.pos)).toEqual(onMud)
  fireEvent.click(screen.getByRole('button', { name: '닫기' }))
  await advance(400)
  expect(tileOf(lastScene().player.pos)).toEqual(nearestDryTile(flat, onMud, ALL_AREAS_OPEN))
})

describe('얼음 구멍', () => {
  const ICE_FRONT = { area: 'river' as const, pos: tileCenter(24, 30), facing: 'left' as const }

  test('발이 새 구멍에 걸쳐 있으면 뚫은 뒤 서 있던 칸 가운데로 당긴다', async () => {
    vi.setSystemTime(atMinute(12 * 60))
    await mount({ ...ICE_FRONT, pos: { x: 24 * TILE + 4.5, y: 30 * TILE + 8 } })
    press()
    release()
    await advance(1300)
    expect([...lastScene().dyn!.holes]).toEqual(['23,30'])
    expect(lastScene().player.pos).toEqual(tileCenter(24, 30))
  })

  test('얼음을 보고 행동 → 1.2초 뚫기(그동안 drill 장면) → 같은 자리에서 낚시', async () => {
    vi.setSystemTime(atMinute(12 * 60))
    await mount(ICE_FRONT)
    expect(screen.getByText('스페이스로 구멍 뚫기')).toBeInTheDocument()
    press()
    release()
    await advance(100)
    expect(lastScene().drill).toMatchObject({ tx: 23, ty: 30 })
    await advance(1200)
    expect(lastScene().drill).toBeNull()
    expect([...lastScene().dyn!.holes]).toEqual(['23,30'])
    const view = makeView()
    route({ load: () => ok(view), cast: () => { const p = pending(); return ok({ ...view, pending: p }, p) } })
    press()
    await advance(100)
    expect(lastScene().phase).toBe('charging')
    release()
    await flush()
    expect(calls('cast')[0].payload).toMatchObject({ area: 'river', spot: 'river' })
  })

  test('뚫는 동안은 걷지 않고, 맵을 나갔다 오면 구멍이 없다', async () => {
    vi.setSystemTime(atMinute(12 * 60))
    await mount(ICE_FRONT)
    press()
    release()
    await advance(50)
    key('ArrowDown', true)
    await advance(300)
    expect(tileOf(lastScene().player.pos)).toEqual({ tx: 24, ty: 30 })
    await advance(1000)
    expect([...lastScene().dyn!.holes]).toEqual(['23,30'])
    await advance(1200) // 아래 출구 → 마을
    key('ArrowDown', false)
    await advance(400)
    expect(lastScene().map.id).toBe('village')
    await walk('ArrowUp', 900) // 마을 북쪽 출구 → 다시 합성 맵
    await advance(400)
    expect(lastScene().map.id).toBe('river')
    expect(lastScene().dyn!.holes.size).toBe(0)
  })

  test('넷째 구멍을 뚫으면 가장 오래된 구멍이 다시 얼고 알림', async () => {
    vi.setSystemTime(atMinute(12 * 60))
    // 얼음판 위 (19, 29)에서 네 방향 얼음을 차례로 뚫는다
    await mount({ area: 'river', pos: tileCenter(19, 29), facing: 'left' })
    for (const dir of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) {
      await walk(dir, 16)
      press()
      release()
      await advance(1300)
    }
    expect(lastScene().dyn!.holes.size).toBe(3)
    expect(screen.getByText('구멍이 다시 얼었습니다')).toBeInTheDocument()
  })
})

describe('새 오류 문구', () => {
  const PIER_END = pierEnd(VILLAGE)!
  test.each([
    ['need_rod', '백골 낚싯대 이상이 있어야 합니다'],
    ['spot_closed', '물때가 바뀌어 지금은 이 자리에서 낚시할 수 없습니다'],
  ])('cast %s → %s', async (code, text) => {
    vi.setSystemTime(atMinute(12 * 60))
    await mount({ area: 'village', pos: tileCenter(PIER_END.tx, PIER_END.ty), facing: 'down' })
    route({ load: () => ok(makeView()), cast: () => Promise.reject(new ApiError(code, 400)) })
    press()
    await advance(100)
    release()
    await flush()
    expect(screen.getByText(text)).toBeInTheDocument()
  })
})

describe('신화 잡기 알림', () => {
  withTempData(M1_FIXTURE)
  const PIER_END = pierEnd(VILLAGE)!
  test('"신화의 물고기!"와 새 힘 줄을 3.5초 보이고, 장면에 빛고리 시간을 넘긴다; 미니게임 바에 버프를 넘긴다', async () => {
    vi.setSystemTime(atMinute(12 * 60))
    const view = makeView({ rodTier: 5, buffs: ['dragon-breath'] })
    await mount({ area: 'village', pos: tileCenter(PIER_END.tx, PIER_END.ty), facing: 'down' }, view)
    const fish = { id: 901, origin: 'normal' as const, species: 'tmp-mythic', sizeCm: 420, perfect: false, locked: true as const }
    route({
      load: () => ok(view),
      cast: () => { const p = pending(3000); return ok({ ...view, pending: p }, p) },
      hook: () => ok(view, { species: 'tmp-mythic', sizeCm: 420 }),
      resolve: () => ok({ ...view, buffs: ['imugi-scale', 'dragon-breath'], bag: [fish] }, { caught: fish, buff: 'imugi-scale' }),
    })
    press()
    await advance(200)
    release()
    await flush()
    await advance(3050)
    press() // 챔
    release()
    await flush()
    expect(vi.mocked(barParams)).toHaveBeenLastCalledWith('tmp-mythic', 5, [], ['dragon-breath'])
    vi.mocked(barResult).mockReturnValue('caught')
    await advance(2200)
    await flush()
    expect(screen.getByText('신화의 물고기!')).toBeInTheDocument()
    expect(screen.getByText('새 힘: 이무기의 비늘 — 입질이 15% 빨라집니다')).toBeInTheDocument()
    await advance(100)
    const ms = lastScene().mythicFlashMs
    expect(ms).not.toBeNull()
    expect(ms!).toBeGreaterThanOrEqual(0)
    expect(ms!).toBeLessThan(1500)
    await advance(3000)
    expect(screen.getByText('신화의 물고기!')).toBeInTheDocument()
    await advance(600)
    expect(screen.queryByText('신화의 물고기!')).toBeNull()
  })
})
