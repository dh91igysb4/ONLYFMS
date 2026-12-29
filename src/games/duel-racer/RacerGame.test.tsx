import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Controls } from './physics/controls.ts'

type Snap = Record<string, unknown> & { car: Record<string, unknown>; nitro: { gauge: number; burning: boolean } }
const h = vi.hoisted(() => ({
  snap: null as unknown as Snap,
  advanced: [] as Controls[],
  resets: 0,
  races: 0,
  sceneFail: false,
  scenes: [] as string[],
  qualityChanges: [] as string[],
  rapierFail: false,
  view: null as unknown as Record<string, unknown>,
  stepped: [] as number[],
  matchOpts: null as unknown as Record<string, unknown> | null,
  carModels: [] as string[],
  paints: [] as string[],
  oppPaints: [] as string[],
  courses: [] as string[],
  oppModels: [] as string[],
  raceSpecs: [] as unknown[],
  matchCars: [] as string[],
  opps: [] as { i: number; o: { pose: { pos: { x: number } }; fresh: boolean } | null }[],
  bumps: [] as number[],
}))
const baseSnap = (): Snap => ({
  tick: -180, countdown: 3, progress: 0, finishTicks: null,
  car: { speed: 0, grounded: true, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 } },
  nitro: { gauge: 0.3, burning: false },
})

const MINI_COURSE = vi.hoisted(() => ({ centerline: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 100 }, { x: 50, y: 0, z: 150 }] }))
vi.mock('./physics/rapier.ts', () => ({
  loadRapier: async () => {
    if (h.rapierFail) throw new Error('wasm')
    return {}
  },
}))
vi.mock('./race.ts', () => ({
  createRace: (_R: unknown, course: string, spec?: unknown) => { h.races++; h.courses.push(course); h.raceSpecs.push(spec); return { acc: 0, course: MINI_COURSE, car: { spec } } },
  advance: (_r: unknown, _ms: number, c: Controls) => { h.advanced.push(c) },
  snapshot: () => h.snap,
  requestReset: () => { h.resets++ },
  disposeRace: () => {},
}))
vi.mock('./render/scene.ts', () => ({
  createScene: (_canvas: unknown, _course: unknown, quality: string) => {
    h.scenes.push(quality)
    if (h.sceneFail) throw new Error('webgl')
    return {
      setGraphicsQuality: (q: string) => { h.qualityChanges.push(q) },
      draw: () => {}, bump: (dv: number) => { h.bumps.push(dv) }, setOpponent: (i: number, o: never) => { h.opps.push({ i, o }) }, resize: () => {}, dispose: () => {}, setItems: () => {}, setSpin: () => {},
      labelAt: (i: number) => (i === 0 ? { x: 0.25, y: 0.4, dist: 30 } : null),
      setCarModel: (c: string, paint?: string) => { h.carModels.push(c); h.paints.push(paint ?? 'stock') },
      setOpponentModel: (_i: number, c: string, paint?: string) => { h.oppModels.push(c); h.oppPaints.push(paint ?? 'stock') },
    }
  },
}))
vi.mock('./match.ts', () => ({
  createMatch: (_R: unknown, o: Record<string, unknown>) => { h.matchOpts = o; return { race: { acc: 0, course: MINI_COURSE } } },
  stepMatch: (_s: unknown, now: number) => { h.stepped.push(now) },
  matchView: () => h.view,
  setMatchCar: (_s: unknown, id: string) => { h.matchCars.push(id); return true },
  setMatchPaint: () => true,
  disposeMatch: () => {},
}))

import { RacerCarPick } from './RacerCarPick.tsx'
import { RacerGame } from './RacerGame.tsx'
import { CARS, RANKED_CAR } from './constants.ts'
import type { MultiLink, MultiResult } from '../ui.ts'

function matchViewOf(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    phase: 'waiting', stale: false, snap: baseSnap(), opponents: [], rank: null, field: 2, heard: false, myFinish: undefined, draft: 0, bump: { n: 0, dv: 0 },
    alpha: 0, ...over,
  }
}

let frames: ((t: number) => void)[] = []
let now = 0
async function frame(ms = 200) {
  now += ms
  const q = frames
  frames = []
  await act(async () => { for (const f of q) f(now) })
}
async function loaded() {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  await frame()
}

const onExit = vi.fn()
beforeEach(() => {
  h.snap = baseSnap()
  h.bumps = []
  h.advanced = []
  h.resets = 0
  h.races = 0
  h.scenes = []
  h.qualityChanges = []
  h.sceneFail = false
  h.rapierFail = false
  h.view = matchViewOf()
  h.stepped = []
  h.matchOpts = null
  h.carModels = []
  h.paints = []
  h.oppPaints = []
  h.oppModels = []
  h.raceSpecs = []
  h.matchCars = []
  h.courses = []
  h.opps = []
  localStorage.clear()
  onExit.mockReset()
  frames = []
  now = 0
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => { frames.push(cb); return frames.length })
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const mount = () => render(<RacerGame gameId="duel-racer" mode="practice" onExit={onExit} />)
/** 연습 메뉴에서 레이스 시작 */
async function start() {
  fireEvent.click(screen.getByRole('button', { name: '레이스 시작' }))
  await frame()
}

test('practice opens on a menu (map, car, 레이스 시작); the race only runs after starting', async () => {
  mount()
  expect(screen.getByText('불러오는 중…')).toBeTruthy()
  await loaded()
  expect(screen.getByRole('button', { name: '레이스 시작' })).toBeTruthy()
  expect(screen.getByRole('group', { name: '맵' })).toBeTruthy()
  expect(screen.getByRole('group', { name: '차' })).toBeTruthy()
  expect(screen.queryByTestId('racer-countdown')).toBeNull()
  await frame()
  expect(h.advanced).toEqual([])
    await start()
  expect(screen.getByTestId('racer-countdown').textContent).toBe('3')
  expect(screen.queryByRole('button', { name: '레이스 시작' })).toBeNull()
  await frame()
  expect(h.advanced.length).toBeGreaterThan(0)
})

test('after finishing, 메뉴로 goes back to the menu on a fresh race', async () => {
  mount()
  await loaded()
    await start()
  h.snap = { ...baseSnap(), tick: 4260, countdown: null, finishTicks: 4260, progress: 1 }
  await frame()
  fireEvent.click(screen.getByRole('button', { name: '메뉴로' }))
  await loaded()
  expect(h.races).toBe(2)
  expect(screen.getByRole('button', { name: '레이스 시작' })).toBeTruthy()
})

test('HUD shows km/h, a continuous nitro gauge and elapsed time', async () => {
  h.snap = { ...baseSnap(), tick: 3600, countdown: null, car: { ...baseSnap().car, speed: 50 }, nitro: { gauge: 0.6, burning: false } }
  mount()
  await loaded()
    await start()
  await frame()
  expect(screen.getByTestId('racer-speed').textContent).toBe('180')
  expect((screen.getByTestId('racer-nitro-fill') as HTMLElement).style.width).toBe('60%')
  expect(screen.queryByTestId(/nitro-cell/)).toBeNull()
  expect(screen.getByTestId('racer-time').textContent).toBe('01:00.00')
})

test('finish shows the result and restarting makes a new race with a session best', async () => {
  mount()
  await loaded()
    await start()
  h.snap = { ...baseSnap(), tick: 4260, countdown: null, finishTicks: 4260, progress: 1 }
  await frame()
  expect(screen.getByTestId('racer-result-time').textContent).toBe('01:11.00')
  fireEvent.click(screen.getByRole('button', { name: '다시 달리기' }))
  await loaded()
  expect(h.races).toBe(2)
  // 다시 달리기는 메뉴 없이 바로 카운트다운
  expect(screen.queryByRole('button', { name: '레이스 시작' })).toBeNull()
  h.snap = { ...baseSnap(), tick: 4500, countdown: null, finishTicks: 4500, progress: 1 }
  await frame()
  expect(screen.getByTestId('racer-result-best').textContent).toBe('01:11.00')
})

test('WebGL failure shows a Korean error with an exit button', async () => {
  h.sceneFail = true
  mount()
  await loaded()
  expect(screen.getByText('이 브라우저에서는 레이스를 열 수 없습니다')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '나가기' }))
  expect(onExit).toHaveBeenCalled()
})

test('Rapier failure shows the same error', async () => {
  h.rapierFail = true
  mount()
  await loaded()
  expect(screen.getByText('이 브라우저에서는 레이스를 열 수 없습니다')).toBeTruthy()
})

test('window blur releases held keys', async () => {
  mount()
  await loaded()
    await start()
  fireEvent.keyDown(window, { code: 'ArrowUp' })
  await frame()
  expect(h.advanced.at(-1)!.throttle).toBe(1)
  fireEvent.blur(window)
  await frame()
  expect(h.advanced.at(-1)!.throttle).toBe(0)
})

test('game keys do not scroll the page, other keys pass through', async () => {
  mount()
  await loaded()
    await start()
  const space = new KeyboardEvent('keydown', { code: 'Space', cancelable: true })
  window.dispatchEvent(space)
  expect(space.defaultPrevented).toBe(true)
  const other = new KeyboardEvent('keydown', { code: 'KeyQ', cancelable: true })
  window.dispatchEvent(other)
  expect(other.defaultPrevented).toBe(false)
})

test('Escape exits and R resets', async () => {
  mount()
  await loaded()
    await start()
  fireEvent.keyDown(window, { code: 'KeyR' })
  expect(h.resets).toBe(1)
  fireEvent.keyDown(window, { code: 'Escape' })
  expect(onExit).toHaveBeenCalled()
})

test('in the air: no tilt or spin from keys; A/D slide sideways and W pushes forward (2026-11-30)', async () => {
  h.snap = { ...baseSnap(), tick: 100, countdown: null }
  mount()
  await loaded()
  await start()
  fireEvent.keyDown(window, { code: 'KeyW' })
  await frame()
  h.snap = { ...baseSnap(), tick: 120, countdown: null, car: { ...baseSnap().car, grounded: false } }
  await frame()
  fireEvent.keyDown(window, { code: 'KeyD' })
  await frame()
  const c = h.advanced.at(-1)!
  expect(c).toMatchObject({ pitch: 0, yaw: 0, steer: 0, airX: 1, airZ: 1 })
})

describe('touch pad', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {} }))
  })

  test('touch devices get 러쉬플러스-style buttons over the game once the race starts: no gas button', async () => {
    mount()
    await loaded()
    expect(screen.queryByRole('button', { name: '왼쪽' })).toBeNull()
    await start()
    for (const name of ['왼쪽', '오른쪽', '브레이크', '니트로', '드리프트', '복귀']) expect(screen.getByRole('button', { name })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '가속' })).toBeNull()
  })

  test('the car accelerates by itself; left steers; brake stops the gas', async () => {
    h.snap = { ...baseSnap(), tick: 100, countdown: null }
    mount()
    await loaded()
    await start()
    await frame()
    expect(h.advanced.at(-1)!.throttle).toBe(1)
    fireEvent.pointerDown(screen.getByRole('button', { name: '왼쪽' }), { pointerId: 2 })
    await frame()
    expect(h.advanced.at(-1)!.steer).toBe(-1)
    fireEvent.pointerUp(screen.getByRole('button', { name: '왼쪽' }), { pointerId: 2 })
    fireEvent.pointerDown(screen.getByRole('button', { name: '브레이크' }), { pointerId: 1 })
    await frame()
    expect(h.advanced.at(-1)!.steer).toBe(0)
    expect(h.advanced.at(-1)!.throttle).toBe(0)
    expect(h.advanced.at(-1)!.brake).toBe(1)
  })

  test('복귀 on the pad resets the car', async () => {
    h.snap = { ...baseSnap(), tick: 100, countdown: null }
    mount()
    await loaded()
    await start()
    fireEvent.click(screen.getByRole('button', { name: '복귀' }))
    expect(h.resets).toBe(1)
  })

  test('drift button drifts', async () => {
    h.snap = { ...baseSnap(), tick: 100, countdown: null }
    mount()
    await loaded()
    await start()
    fireEvent.pointerDown(screen.getByRole('button', { name: '드리프트' }), { pointerId: 4 })
    await frame()
    expect(h.advanced.at(-1)!.drift).toBe(true)
  })

  test('nitro button boosts', async () => {
    h.snap = { ...baseSnap(), tick: 100, countdown: null }
    mount()
    await loaded()
    await start()
    fireEvent.pointerDown(screen.getByRole('button', { name: '니트로' }), { pointerId: 3 })
    await frame()
    expect(h.advanced.at(-1)!.nitro).toBe(true)
  })
})

test('mouse devices get no on-screen buttons', async () => {
  mount()
  await loaded()
  expect(screen.queryByRole('button', { name: '가속' })).toBeNull()
})

// ---------------------------------------------------------------- 온라인 대국 화면
describe('match mode', () => {
  let linkStatus = 'direct'
  const statusCbs: ((s: string) => void)[] = []
  const link: MultiLink = {
    send: () => {}, onMessage: () => () => {},
    status: () => linkStatus as 'direct',
  }
  const report = vi.fn()
  let serverTime = 1_000_000
  const mountMatch = (result: MultiResult | null = null, car = 'free') =>
    render(
      <RacerGame
        gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son']}
        startAt={1_005_000} serverNow={() => serverTime} link={link} result={result} report={report} view={{ course: 'coast', car }}
      />,
    )
  beforeEach(() => { linkStatus = 'direct'; statusCbs.length = 0; report.mockReset(); serverTime = 1_000_000 })

  test('item mode: mode and seed go into the session, item slot and gears show, no nitro gauge', async () => {
    const r = render(
      <RacerGame
        gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son']}
        startAt={1_005_000} serverNow={() => serverTime} link={link} result={null} report={report} view={{ course: 'coast', car: 'free', mode: 'item', seed: 77 }}
      />,
    )
    await loaded()
    expect(h.matchOpts).toMatchObject({ mode: 'item', seed: 77 })
    const items = { slots: [{ item: 'bow', uses: 3, max: 5, gauge: 4 }, { item: 'shield', uses: 1, max: 1, gauge: 4 }], roulette: null, gears: 4, lock: 'stun', lockLeft: 0.8, shield: 0, boxes: [], objects: [], blasts: [], blind: 0, invert: 0, cat: 0, warn: null, slip: 0, slipFired: false }
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 1, items, snap: { ...baseSnap(), countdown: null, tick: 600 } })
    await frame()
    expect(within(screen.getByTestId('racer-slot-0')).getByRole('img', { name: '석궁' })).toBeTruthy()
    expect(screen.getByTestId('racer-slot-0').textContent).toContain('×3')
    expect(within(screen.getByTestId('racer-slot-1')).getByRole('img', { name: '실드' })).toBeTruthy()
    expect(screen.getByTestId('racer-gears').getAttribute('aria-label')).toBe('기어 4')
    expect(screen.getByTestId('racer-lock').textContent).toContain('기절!')
    expect(screen.queryByTestId('racer-nitro-fill')).toBeNull()
    expect(screen.getByText(/아이템전/)).toBeTruthy()
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 1, items: { ...items, slots: [{ item: 'bow', uses: 3, max: 5, gauge: 4 }], roulette: 0.5, lock: null }, snap: { ...baseSnap(), countdown: null, tick: 610 } })
    await frame()
    expect(within(screen.getByTestId('racer-slot-1')).getByLabelText('뽑는 중')).toBeTruthy()
    expect(within(screen.getByTestId('racer-slot-0')).getByRole('img', { name: '석궁' })).toBeTruthy()
    expect(screen.queryByTestId('racer-blind')).toBeNull()
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 1, items: { ...items, lock: null, blind: 2, invert: 3.2, cat: 1.5 }, snap: { ...baseSnap(), countdown: null, tick: 620 } })
    await frame()
    expect(screen.getByTestId('racer-blind')).toBeTruthy()
    expect(screen.getByTestId('racer-invert').textContent).toContain('좌우 반대!')
    expect(screen.getByTestId('racer-cat').textContent).toContain('로봇고양이')
    expect(screen.queryByTestId('racer-warn')).toBeNull()
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 1, items: { ...items, lock: null, warn: { kind: 'rocket', dist: 42.4 }, slip: 0.6 }, snap: { ...baseSnap(), countdown: null, tick: 630 } })
    await frame()
    expect(screen.getByTestId('racer-warn').textContent).toContain('42m')
    expect(within(screen.getByTestId('racer-warn')).getByRole('img', { name: '로켓런처' })).toBeTruthy()
    expect(screen.getByTestId('racer-slip')).toBeTruthy()
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 1, items: { ...items, lock: null, slipFired: true }, snap: { ...baseSnap(), countdown: null, tick: 640 } })
    await frame()
    expect(screen.getByTestId('racer-slip').textContent).toBe('슬립스트림!')
    expect(screen.getByText(/Z·X 아이템/)).toBeTruthy()
    r.unmount()
  })

  test('local quality works in a locked car room, survives blocked storage and changes without restarting the match', async () => {
    const onPick = vi.fn()
    const picker = render(<RacerCarPick options={{ car: 'm5' }} value="m5" onPick={onPick} locked />)
    const save = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('denied') })
    try {
      fireEvent.click(screen.getByRole('button', { name: '낮음' }))
    } finally {
      save.mockRestore()
    }
    expect(onPick).not.toHaveBeenCalled()
    expect(localStorage.getItem('racer.graphicsQuality')).toBeNull()
    picker.unmount()
    mountMatch(null, 'm5')
    await loaded()
    const opts = h.matchOpts
    expect(h.scenes).toEqual(['low'])
    fireEvent.click(screen.getByRole('button', { name: '그래픽·소리 설정' }))
    expect(screen.getByRole('button', { name: '낮음', pressed: true })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '높음' }))
    await loaded()
    expect(h.qualityChanges).toEqual(['high'])
    expect(h.matchOpts).toBe(opts)
    expect(h.scenes).toEqual(['low'])
    expect(localStorage.getItem('racer.graphicsQuality')).toBe('high')
  })

  test('shows waiting, countdown, opponent name and rank', async () => {
    const r = mountMatch()
    await loaded()
    expect(h.matchOpts).toMatchObject({ mySeat: 0, seats: 2, startAt: 1_005_000, course: 'coast' })
    expect(screen.getByText('해안 산길')).toBeTruthy()
    expect(h.stepped.at(-1)).toBe(serverTime)
    expect(screen.getByText('다른 사람 기다리는 중')).toBeTruthy()
    h.view = matchViewOf({ phase: 'countdown', heard: true, snap: { ...baseSnap(), countdown: 2 } })
    await frame()
    expect(screen.getByTestId('racer-countdown').textContent).toBe('2')
    expect(screen.queryByText('다른 사람 기다리는 중')).toBeNull()
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 1, snap: { ...baseSnap(), countdown: null, tick: 600 } })
    await frame()
    expect(screen.getByTestId('racer-rank').textContent).toBe('1/2위')
    // 상대 표시가 없으면 진행 막대에 상대 점도 없다
    expect(screen.queryByTestId('racer-progress-opp')).toBeNull()
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 2, opponents: [{ seat: 1, view: null, progress: 0.42, car: null, finish: undefined }], snap: { ...baseSnap(), countdown: null, tick: 660 } })
    await frame()
    expect((screen.getByTestId('racer-progress-opp') as HTMLElement).style.left).toBe('42%')
    // 미니맵에도 상대 점
    h.view = matchViewOf({ phase: 'racing', heard: true, rank: 2, opponents: [{ seat: 1, progress: 0.42, car: null, finish: undefined, view: { pose: { pos: { x: 0, y: 0, z: 50 }, quat: { x: 0, y: 0, z: 0, w: 1 } }, prev: { pos: { x: 0, y: 0, z: 50 }, quat: { x: 0, y: 0, z: 0, w: 1 } }, fresh: true, speed: 0, steer: 0 } }], snap: { ...baseSnap(), countdown: null, tick: 670 } })
    await frame()
    expect(screen.getByTestId('racer-minimap-opp')).toBeTruthy()
    expect(screen.getByText('2명')).toBeTruthy()
    // 서버 시각으로 진행한다
    serverTime += 5000
    await frame()
    expect(h.stepped.at(-1)).toBe(serverTime)
    r.unmount()
  })

  test('friendly: my saved car goes into the session, I can change it before the start, the opponent car from hello is drawn', async () => {
    localStorage.setItem('racer.car', 'charger')
    const r = mountMatch()
    await loaded()
    expect(h.matchOpts).toMatchObject({ car: 'charger' })
    expect(h.carModels.at(-1)).toBe('charger')
    fireEvent.click(screen.getByRole('button', { name: `차 ${CARS.rmx.name}` }))
    expect(h.matchCars.at(-1)).toBe('rmx')
    expect(h.carModels.at(-1)).toBe('rmx')
    h.view = matchViewOf({ phase: 'countdown', heard: true, opponents: [{ seat: 1, view: null, progress: null, car: 'p993', finish: undefined }], snap: { ...baseSnap(), countdown: 2 } })
    await frame()
    expect(h.oppModels.at(-1)).toBe('p993')
    h.view = matchViewOf({ phase: 'racing', heard: true, opponents: [{ seat: 1, view: null, progress: null, car: 'p993', finish: undefined }], snap: { ...baseSnap(), countdown: null, tick: 100 } })
    await frame()
    expect(screen.queryByRole('button', { name: `차 ${CARS.rmx.name}` })).toBeNull()
    r.unmount()
  })

  test('fixed-car room: everybody drives the room car and there is no car picker', async () => {
    localStorage.setItem('racer.car', 'charger')
    const r = mountMatch(null, 'm5')
    await loaded()
    expect(h.matchOpts).toMatchObject({ car: 'm5' })
    expect(h.carModels.at(-1)).toBe('m5')
    expect(screen.queryByRole('group', { name: '차' })).toBeNull()
    expect(screen.getByText(`이 방은 ${CARS.m5.name} 고정`)).toBeTruthy()
    // 상대가 다른 차를 알려 와도 방 차로 그린다
    h.view = matchViewOf({ phase: 'countdown', heard: true, opponents: [{ seat: 1, view: null, progress: null, car: 'p993', finish: undefined }], snap: { ...baseSnap(), countdown: 2 } })
    await frame()
    expect(h.oppModels.at(-1)).toBe('m5')
    r.unmount()
  })

  test('three players: rank out of 3, a progress dot and a map dot per opponent, a model per slot', async () => {
    const pose = (z: number) => ({ pos: { x: 0, y: 0, z }, quat: { x: 0, y: 0, z: 0, w: 1 } })
    const draw = (z: number) => ({ pose: pose(z), prev: pose(z), fresh: true, speed: 0, steer: 0 })
    h.view = matchViewOf({
      phase: 'racing', heard: true, rank: 2, field: 3, snap: { ...baseSnap(), countdown: null, tick: 600 },
      opponents: [
        { seat: 1, view: draw(40), progress: 0.3, car: 'p993', finish: undefined },
        { seat: 2, view: draw(80), progress: 0.6, car: 'rmx', finish: undefined },
      ],
    })
    const r = render(
      <RacerGame
        gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son', 'mj']}
        startAt={1_005_000} serverNow={() => serverTime} link={link} result={null} report={report} view={{ course: 'coast', car: 'free' }}
      />,
    )
    await loaded()
    await frame()
    expect(h.matchOpts).toMatchObject({ seats: 3 })
    expect(screen.getByTestId('racer-rank').textContent).toBe('2/3위')
    expect(screen.getAllByTestId('racer-progress-opp')).toHaveLength(2)
    expect(screen.getAllByTestId('racer-minimap-opp')).toHaveLength(2)
    expect(h.oppModels).toEqual(expect.arrayContaining(['p993', 'rmx']))
    r.unmount()
  })

  test('name tags float over opponents where the scene says, hidden when off screen', async () => {
    const pose = { pos: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 } }
    const draw = { pose, prev: pose, fresh: true, speed: 0, steer: 0 }
    h.view = matchViewOf({
      phase: 'racing', heard: true, field: 3, snap: { ...baseSnap(), countdown: null, tick: 600 },
      opponents: [{ seat: 1, view: draw, progress: 0.3, car: null, finish: undefined }, { seat: 2, view: draw, progress: 0.2, car: null, finish: undefined }],
    })
    const r = render(
      <RacerGame
        gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son', 'mj']}
        startAt={1_005_000} serverNow={() => serverTime} link={link} result={null} report={report} view={{ course: 'coast', car: 'free' }}
      />,
    )
    await loaded()
    await frame()
    await frame()
    const tags = screen.getAllByTestId('racer-tag')
    expect(tags.map((t) => t.textContent)).toEqual(['son', 'mj'])
    expect(tags[0].style.display).toBe('')
    expect(tags[0].style.left).toBe('25%')
    expect(tags[1].style.display).toBe('none')
    r.unmount()
  })

  test('a new bump with another car shakes the camera once (2026-12-08)', async () => {
    h.view = matchViewOf({ phase: 'racing', heard: true, bump: { n: 1, dv: 6 }, snap: { ...baseSnap(), countdown: null, tick: 600 } })
    const r = mountMatch()
    await loaded()
    await waitFor(() => expect(h.bumps).toEqual([6]))
    await new Promise((res) => setTimeout(res, 50))
    expect(h.bumps).toEqual([6])
    r.unmount()
  })

  test('catch-up boost shows how much it adds', async () => {
    h.view = matchViewOf({ phase: 'racing', heard: true, draft: 0.8, snap: { ...baseSnap(), countdown: null, tick: 600 } })
    const r = mountMatch()
    await loaded()
    expect(screen.getByTestId('racer-draft').textContent).toBe('추격 부스트 +11km/h')
    r.unmount()
  })

  test('relay link shows 연결이 느립니다', async () => {
    linkStatus = 'relay'
    mountMatch()
    await loaded()
    expect(screen.getByText('연결이 느립니다')).toBeTruthy()
  })

  test('server result lists everybody by time with JWD won; void shows 무효', async () => {
    h.view = matchViewOf({ phase: 'done', heard: true, myFinish: 4500 })
    const r = mountMatch({ void: false, ticks: [4500, 4260], gold: [0, 2000] })
    await loaded()
    const rows = Array.from(screen.getByTestId('racer-results').querySelectorAll('li')).map((li) => li.textContent)
    expect(rows).toEqual(['son01:11.00+2,000 JWD', 'kane01:15.00'])
    r.unmount()
    const r2 = mountMatch({ void: false, ticks: [null, 4500], gold: [0, 0] })
    await loaded()
    expect(screen.getByTestId('racer-results').textContent).toContain('미완주')
    r2.unmount()
    mountMatch({ void: true, ticks: [null, null], gold: [0, 0] })
    await loaded()
    expect(screen.getByText('무효가 된 판입니다')).toBeTruthy()
  })

  test('done before the server result waits for the result', async () => {
    h.view = matchViewOf({ phase: 'done', heard: true, myFinish: 4260 })
    mountMatch()
    await loaded()
    expect(screen.getByText('결과를 기다리는 중…')).toBeTruthy()
    expect(screen.getByTestId('racer-my-time').textContent).toBe('01:11.00')
  })

  test('version mismatch shows 새로고침 안내 on the stale side and 무효 안내 on the other', async () => {
    h.view = matchViewOf({ phase: 'version_mismatch', stale: true })
    const r = mountMatch()
    await loaded()
    expect(screen.getByText('게임이 새로 바뀌었습니다. 새로고침해 주세요')).toBeTruthy()
    expect(screen.getByRole('button', { name: '새로고침' })).toBeTruthy()
    r.unmount()
    h.view = matchViewOf({ phase: 'version_mismatch', stale: false })
    mountMatch()
    await loaded()
    expect(screen.getByText('상대 화면이 옛 버전이라 이 대국은 무효가 됩니다')).toBeTruthy()
  })

  test('on touch devices the full-screen layer steps aside once the server result is in (최종 리뷰 I6)', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {} }))
    h.view = matchViewOf({ phase: 'racing', heard: true, snap: { ...baseSnap(), countdown: null } })
    const r = mountMatch()
    await loaded()
    expect(r.container.querySelector('.dr-touch')).not.toBeNull()
    r.rerender(
      <RacerGame
        gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son']}
        startAt={1_005_000} serverNow={() => serverTime} link={link} result={{ void: false, ticks: [10, 20], gold: [0, 0] }} report={report} view={{ course: 'coast' }}
      />,
    )
    await frame()
    // 판돈·레이팅·재대결이 있는 플랫폼 결과 카드가 가려지지 않게 보통 배치로 돌아간다
    expect(r.container.querySelector('.dr-touch')).toBeNull()
    expect(screen.queryByRole('button', { name: '드리프트' })).toBeNull()
  })
})

// ---------------------------------------------------------------- 차 고르기·원작자 표기
test('practice: the car picker swaps the model and physics, remembers the choice, shows stats and the model credit', async () => {
  const r = mount()
  await loaded()
  expect(h.carModels.at(-1)).toBe(RANKED_CAR)
  expect(screen.getAllByRole('button', { name: /^차 / })).toHaveLength(7)
  fireEvent.click(screen.getByRole('button', { name: `차 ${CARS.aristocrat.name}` }))
  await frame()
  expect(screen.getByRole('button', { name: `차 ${CARS.aristocrat.name}` }).getAttribute('aria-pressed')).toBe('true')
  expect(h.raceSpecs.at(-1)).toBe(CARS.aristocrat)
  expect(h.carModels.at(-1)).toBe('aristocrat')
  expect(screen.getByText(CARS.aristocrat.blurb)).toBeTruthy()
  expect(screen.getByText(`차 모델: ${CARS.aristocrat.credit}`)).toBeTruthy()
  r.unmount()
  // 다시 열면 고른 차로
  h.carModels = []
  mount()
  await loaded()
  expect(h.carModels.at(-1)).toBe('aristocrat')
})

test('practice: the map picker restarts the race on the chosen map and remembers it', async () => {
  const r = mount()
  await loaded()
  expect(h.courses).toEqual(['neon-1'])
  fireEvent.click(screen.getByRole('button', { name: '맵 사막 협곡' }))
  await loaded()
  expect(h.courses.at(-1)).toBe('canyon')
  expect(screen.getByRole('button', { name: '맵 사막 협곡' }).getAttribute('aria-pressed')).toBe('true')
  r.unmount()
  h.courses = []
  mount()
  await loaded()
  expect(h.courses).toEqual(['canyon'])
})

test('no speed lines overlay (사용자 요청 2026-11-29)', async () => {
  const r = mount()
  await loaded()
    await start()
  h.snap = { ...baseSnap(), tick: 200, countdown: null, car: { ...baseSnap().car, speed: 48 }, nitro: { gauge: 0.5, burning: true } }
  await frame()
  expect(r.container.querySelector('.dr-speedlines')).toBeNull()
})

test('레이스 시작 goes fullscreen; the 전체화면 button toggles it during the race', async () => {
  const req = vi.fn(() => Promise.resolve())
  const exit = vi.fn(() => Promise.resolve())
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { value: req, configurable: true })
  Object.defineProperty(document, 'exitFullscreen', { value: exit, configurable: true })
  const r = mount()
  await loaded()
  expect(req).not.toHaveBeenCalled()
    await start()
  expect(req).toHaveBeenCalledTimes(1)
  expect((req.mock.contexts[0] as HTMLElement).classList.contains('dr')).toBe(true)
  // 전체화면 상태에서 버튼을 누르면 나간다
  Object.defineProperty(document, 'fullscreenElement', { value: r.container.querySelector('.dr'), configurable: true })
  fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
  expect(exit).toHaveBeenCalledTimes(1)
  Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true })
  fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
  expect(req).toHaveBeenCalledTimes(2)
})

test('match mode also has a 전체화면 button', async () => {
  h.view = matchViewOf({ phase: 'countdown', heard: true, snap: { ...baseSnap(), countdown: 2 } })
  render(
    <RacerGame
      gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son']}
      startAt={1_005_000} serverNow={() => 1_000_000} link={{ send() {}, onMessage: () => () => {}, status: () => 'direct' }}
      result={null} report={() => {}} view={{ course: 'neon-1' }}
    />,
  )
  await loaded()
  expect(screen.getByRole('button', { name: '전체화면' })).toBeTruthy()
})

test('HUD shows the mini-turbo level while drifting and a notice when off the course', async () => {
  mount()
  await loaded()
  await start()
  h.snap = { ...baseSnap(), tick: 100, countdown: null, car: { ...baseSnap().car, drift: { dir: 1, t: 1.5, level: 2 } } }
  await frame()
  expect(screen.getByTestId('racer-turbo').textContent).toBe('터보 2')
  h.snap = { ...baseSnap(), tick: 120, countdown: null, offCourse: true }
  await frame()
  expect(screen.queryByTestId('racer-turbo')).toBeNull()
  expect(screen.getByText('코스로 돌아갑니다')).toBeTruthy()
})

test('HUD shows the respawn hold', async () => {
  h.snap = { ...baseSnap(), tick: 100, countdown: null, respawn: 1.25 }
  mount()
  await loaded()
  await start()
  await frame()
  expect(screen.getByTestId('racer-respawn').textContent).toBe('복귀 중 1.3')
})

test('help mentions Space drift', async () => {
  mount()
  await loaded()
  expect(screen.getByText(/Space 드리프트/)).toBeTruthy()
})

test('a minimap in the corner shows the course and my car', async () => {
  mount()
  await loaded()
  await start()
  h.snap = { ...baseSnap(), tick: 10, countdown: null, car: { ...baseSnap().car, pos: { x: 0, y: 0, z: 100 } } }
  await frame()
  const map = screen.getByTestId('racer-minimap')
  expect(map.querySelector('path')?.getAttribute('d')).toMatch(/^M/)
  expect(screen.getByTestId('racer-minimap-me')).toBeTruthy()
  expect(screen.queryByTestId('racer-minimap-opp')).toBeNull()
})

test('car stats read like FM attributes: four 1–20 ratings, the best car in a stat gets the top rating', async () => {
  mount()
  await loaded()
  const ratings = screen.getAllByTestId('racer-stat-rating').map((e) => Number(e.textContent))
  expect(ratings).toHaveLength(4)
  for (const r of ratings) {
    expect(Number.isInteger(r)).toBe(true)
    expect(r).toBeGreaterThanOrEqual(1)
    expect(r).toBeLessThanOrEqual(20)
  }
  // 아벤투스는 최고 속도가 가장 높다
  fireEvent.click(screen.getByRole('button', { name: `차 ${CARS.aventus.name}` }))
  await frame()
  expect(Number(screen.getAllByTestId('racer-stat-rating')[0].textContent)).toBe(18)
})

// ---------------------------------------------------------------- 드리프트 조정은 공개 때 뺐다(2026-11-29)
test('practice has no drift tuning panel and ignores old saved tuning', async () => {
  const { driftTune, DRIFT_DEFAULTS, setDriftTune } = await import('./physics/tune.ts')
  localStorage.setItem('racer.driftTune', JSON.stringify({ turn: 2 }))
  setDriftTune({ turn: 2 })
  mount()
  await loaded()
  expect(screen.queryByRole('button', { name: '드리프트 조정' })).toBeNull()
  // 메뉴의 슬라이더는 소리 설정뿐
  expect(screen.queryAllByRole('slider').map((x) => x.getAttribute('aria-label'))).toEqual(['전체 음량', '엔진 소리'])
  expect({ ...driftTune }).toEqual(DRIFT_DEFAULTS)
  // 남은 옛 저장값은 지운다
  expect(localStorage.getItem('racer.driftTune')).toBeNull()
})

test('a match always drives the default drift, even if practice settings were saved, and has no tuning panel', async () => {
  const { driftTune, DRIFT_DEFAULTS, setDriftTune } = await import('./physics/tune.ts')
  localStorage.setItem('racer.driftTune', JSON.stringify({ turn: 2 }))
  setDriftTune({ turn: 2 })
  render(
    <RacerGame
      gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son']}
      startAt={1_005_000} serverNow={() => 1_000_000} link={{ send() {}, onMessage: () => () => {}, status: () => 'direct' }}
      result={null} report={() => {}} view={{ course: 'coast' }}
    />,
  )
  await loaded()
  expect(driftTune.turn).toBe(DRIFT_DEFAULTS.turn)
  expect(screen.queryByRole('button', { name: '드리프트 조정' })).toBeNull()
})

test('practice offers the flat practice map (평지) and remembers it', async () => {
  mount()
  await loaded()
  fireEvent.click(screen.getByRole('button', { name: '맵 평지(연습)' }))
  await frame()
  expect(h.courses.at(-1)).toBe('flat')
  expect(localStorage.getItem('racer.course')).toBe('flat')
})

// ---------------------------------------------------------------- 타임어택(멀티 설계 §2.4)
describe('time attack', () => {
  const submit = vi.fn()
  const board = [{ course: 'coast', top: { handle: 'son', ticks: 9000 }, mine: 9600 }]
  const mountTA = () => render(<RacerGame gameId="duel-racer" mode="practice" onExit={onExit} submitTime={submit} board={board} />)
  beforeEach(() => { submit.mockReset() })

  test('menu says 스피드 개인전 and shows the course record and my best', async () => {
    localStorage.setItem('racer.course', 'coast')
    mountTA()
    await loaded()
    expect(screen.getByText('스피드 개인전')).toBeTruthy()
    expect(screen.getByTestId('racer-board').textContent).toBe('1위 son 02:30.00 · 내 기록 02:40.00')
  })

  test('finishing with the record car submits the time and shows 신기록', async () => {
    localStorage.setItem('racer.course', 'coast')
    localStorage.setItem('racer.car', RANKED_CAR)
    submit.mockResolvedValue({ best: 8900, improved: true })
    mountTA()
    await loaded()
    await start()
    h.snap = { ...baseSnap(), tick: 8900, countdown: null, finishTicks: 8900, progress: 1 }
    await frame()
    await act(async () => { await Promise.resolve() })
    expect(submit).toHaveBeenCalledWith('coast', 4, 8900, undefined) // 틀이 하나뿐이면 고스트 없이
    expect(screen.getByTestId('racer-record').textContent).toBe('신기록!')
  })

  test('a record run sends its ghost: a string the ghost reader can play back', async () => {
    const { decodeGhost } = await import('./ghost.ts')
    localStorage.setItem('racer.course', 'coast')
    localStorage.setItem('racer.car', RANKED_CAR)
    submit.mockResolvedValue({ best: 100, improved: true })
    mountTA()
    await loaded()
    await start()
    for (let t = 0; t <= 96; t += 8) {
      h.snap = { ...baseSnap(), tick: t, countdown: null, car: { ...baseSnap().car, pos: { x: t, y: 0, z: 0 } } }
      await frame()
    }
    h.snap = { ...baseSnap(), tick: 100, countdown: null, finishTicks: 100, progress: 1, car: { ...baseSnap().car, pos: { x: 100, y: 0, z: 0 } } }
    await frame()
    const ghost = submit.mock.calls[0][3] as string
    const g = decodeGhost(ghost)!
    expect(g.end).toBe(100)
    expect(g.ticks[0]).toBe(0)
  })

  test('another car or the flat map: no record, with a note', async () => {
    localStorage.setItem('racer.course', 'coast')
    localStorage.setItem('racer.car', 'm5')
    mountTA()
    await loaded()
    await start()
    h.snap = { ...baseSnap(), tick: 8900, countdown: null, finishTicks: 8900, progress: 1 }
    await frame()
    expect(submit).not.toHaveBeenCalled()
    expect(screen.getByTestId('racer-record').textContent).toBe(`기록은 ${CARS[RANKED_CAR].name}로 달릴 때만 남습니다`)
  })
})

// ---------------------------------------------------------------- 고스트(2026-12-03)
describe('ghost', () => {
  const loadGhost = vi.fn()
  const submit = vi.fn()
  const board = [{ course: 'coast', top: { handle: 'son', ticks: 9000, ghost: true }, mine: 9600, mineGhost: false }]
  const mountG = (b: unknown = board) => render(<RacerGame gameId="duel-racer" mode="practice" onExit={onExit} submitTime={submit} board={b as never} loadGhost={loadGhost} />)
  let data = ''
  beforeEach(async () => {
    loadGhost.mockReset()
    submit.mockReset()
    localStorage.setItem('racer.course', 'coast')
    const { createGhostRecorder } = await import('./ghost.ts')
    const r = createGhostRecorder()
    const q = { x: 0, y: 0, z: 0, w: 1 }
    r.push(0, { pos: { x: 0, y: 0, z: 0 }, quat: q })
    r.push(60, { pos: { x: 60, y: 0, z: 0 }, quat: q })
    r.finish(120, { pos: { x: 120, y: 0, z: 0 }, quat: q })
    data = r.encode()
  })

  test('menu picker: off by default; 내 기록 is off when I have no ghost; the choice is remembered', async () => {
    mountG()
    await loaded()
    const g = within(screen.getByRole('group', { name: '고스트' }))
    expect(g.getByRole('button', { name: '고스트 끄기' }).getAttribute('aria-pressed')).toBe('true')
    expect((g.getByRole('button', { name: '고스트 내 기록' }) as HTMLButtonElement).disabled).toBe(true)
    loadGhost.mockResolvedValue({ handle: 'son', ticks: 9000, data })
    fireEvent.click(g.getByRole('button', { name: '고스트 1위' }))
    expect(localStorage.getItem('racer.ghost')).toBe('top')
    await act(async () => { await Promise.resolve() })
    expect(loadGhost).toHaveBeenCalledWith('coast', 'top')
  })

  test('the chosen ghost drives along as a see-through car in slot 0, with its name on the HUD', async () => {
    localStorage.setItem('racer.ghost', 'top')
    loadGhost.mockResolvedValue({ handle: 'son', ticks: 9000, data })
    mountG()
    await loaded()
    await act(async () => { await Promise.resolve() })
    await start()
    h.opps = []
    h.snap = { ...baseSnap(), tick: 30, countdown: null }
    await frame()
    const last = h.opps.filter((x) => x.i === 0).at(-1)!
    expect(last.o!.fresh).toBe(false)
    expect(last.o!.pose.pos.x).toBeCloseTo(30, 1)
    expect(h.oppModels).toContain(RANKED_CAR)
    expect(screen.getByTestId('racer-ghost').textContent).toBe('고스트 1위 son 02:30.00')
  })

  test('no ghost on the server (or a map without records): no car, picker says so', async () => {
    localStorage.setItem('racer.ghost', 'top')
    loadGhost.mockResolvedValue(null)
    mountG([{ course: 'coast', top: { handle: 'son', ticks: 9000, ghost: false }, mine: null, mineGhost: false }])
    await loaded()
    await act(async () => { await Promise.resolve() })
    expect((screen.getByRole('button', { name: '고스트 1위' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: '고스트 끄기' }).getAttribute('aria-pressed')).toBe('true')
    await start()
    h.snap = { ...baseSnap(), tick: 30, countdown: null }
    await frame()
    expect(h.opps.filter((x) => x.i === 0 && x.o !== null)).toEqual([])
    expect(screen.queryByTestId('racer-ghost')).toBeNull()
  })
})

// ---------------------------------------------------------------- 차 색(2026-11-30)
test('practice: the colour picker repaints my car and remembers the colour', async () => {
  mount()
  await loaded()
  fireEvent.click(screen.getByRole('button', { name: '색 파랑' }))
  expect(h.paints.at(-1)).toBe('blue')
  expect(localStorage.getItem('racer.paint')).toBe('blue')
  expect(screen.getByRole('button', { name: '색 파랑' }).getAttribute('aria-pressed')).toBe('true')
})

test('match: my saved colour goes into the session and opponents are drawn in theirs', async () => {
  localStorage.setItem('racer.paint', 'yellow')
  h.view = matchViewOf({ phase: 'countdown', heard: true, opponents: [{ seat: 1, view: null, progress: null, car: 'p993', paint: 'green', finish: undefined }], snap: { ...baseSnap(), countdown: 2 } })
  render(
    <RacerGame
      gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son']}
      startAt={1_005_000} serverNow={() => 1_000_000} link={{ send() {}, onMessage: () => () => {}, status: () => 'direct' }}
      result={null} report={() => {}} view={{ course: 'coast', car: 'free' }}
    />,
  )
  await loaded()
  await frame()
  expect(h.matchOpts).toMatchObject({ paint: 'yellow' })
  expect(h.paints.at(-1)).toBe('yellow')
  expect(h.oppPaints.at(-1)).toBe('green')
  expect(screen.getByRole('group', { name: '색' })).toBeTruthy()
})

// ---------------------------------------------------------------- 게임패드(2026-12-03)
describe('gamepad', () => {
  const padOf = (b: Record<number, number> = {}, axes = [0, 0, 0, 0]) => ({
    connected: true, mapping: 'standard', axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: b[i] ?? 0, pressed: (b[i] ?? 0) > 0.5 })),
  })
  let current: ReturnType<typeof padOf> | null = null
  beforeEach(() => {
    current = null
    vi.stubGlobal('navigator', { ...navigator, getGamepads: () => [current] })
  })

  test('Start on the menu starts the race; RT and the stick drive the car', async () => {
    mount()
    await loaded()
    current = padOf({ 9: 1 })
    await frame()
    await frame()
    expect(screen.queryByRole('button', { name: '레이스 시작' })).toBeNull()
    current = padOf({ 7: 0.8 }, [1, 0, 0, 0])
    h.advanced = []
    await frame()
    await frame()
    const c = h.advanced.at(-1)!
    expect(c.throttle).toBeCloseTo(0.8, 5)
    expect(c.steer).toBe(1)
  })

  test('Back resets the car once per press, and a connected pad shows the pad help', async () => {
    mount()
    await loaded()
    await start()
    current = padOf({ 8: 1 })
    await frame()
    await frame()
    await frame()
    expect(h.resets).toBe(1)
    expect(screen.getByText(/패드: RT·A 가속/)).toBeTruthy()
  })
})

// ---------------------------------------------------------------- 키 설정(2026-12-03)
describe('key settings', () => {
  beforeEach(async () => {
    const { setKeyMap } = await import('./keymap.ts')
    setKeyMap(null)
  })

  test('menu: rebind drift to C by clicking its slot and pressing C; C then drifts and Space does not', async () => {
    mount()
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: '조작 설정' }))
    const dialog = screen.getByRole('region', { name: '조작 설정' })
    fireEvent.click(within(dialog).getByRole('button', { name: '드리프트 키보드 1칸: Space' }))
    expect(within(dialog).getByText(/바꿀 키를 누르세요/)).toBeTruthy()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' })) })
    expect(within(dialog).getByRole('button', { name: '드리프트 키보드 1칸: C' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('racer.keys')!).kb.drift).toEqual(['KeyC'])
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    await start()
    h.advanced = []
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })) })
    await frame()
    expect(h.advanced.at(-1)!.drift).toBe(false)
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' })) })
    await frame()
    expect(h.advanced.at(-1)!.drift).toBe(true)
  })

  test('waiting for a key: Escape cancels without leaving the game; 기본값으로 resets', async () => {
    const { bindKey, DEFAULT_KEYMAP, setKeyMap } = await import('./keymap.ts')
    setKeyMap(bindKey(DEFAULT_KEYMAP, 'drift', 0, 'KeyC'))
    mount()
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: '조작 설정' }))
    const dialog = screen.getByRole('region', { name: '조작 설정' })
    fireEvent.click(within(dialog).getByRole('button', { name: '드리프트 키보드 1칸: C' }))
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' })) })
    expect(onExit).not.toHaveBeenCalled()
    expect(within(dialog).getByRole('button', { name: '드리프트 키보드 1칸: C' })).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '기본값으로' }))
    expect(within(dialog).getByRole('button', { name: '드리프트 키보드 1칸: Space' })).toBeTruthy()
    expect(localStorage.getItem('racer.keys')).toBeNull()
  })

  test('a remapped reset key resets; R no longer does', async () => {
    const { bindKey, DEFAULT_KEYMAP, setKeyMap } = await import('./keymap.ts')
    setKeyMap(bindKey(DEFAULT_KEYMAP, 'reset', 0, 'KeyT'))
    mount()
    await loaded()
    await start()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })) })
    expect(h.resets).toBe(0)
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT' })) })
    expect(h.resets).toBe(1)
  })

  test('pad slot: press a pad button to bind it', async () => {
    const padOf = (b: Record<number, number> = {}) => ({
      connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ value: b[i] ?? 0, pressed: (b[i] ?? 0) > 0.5 })),
    })
    let current: ReturnType<typeof padOf> | null = padOf()
    vi.stubGlobal('navigator', { ...navigator, getGamepads: () => [current] })
    mount()
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: '조작 설정' }))
    const dialog = screen.getByRole('region', { name: '조작 설정' })
    fireEvent.click(within(dialog).getByRole('button', { name: '드리프트 패드 1칸: RB' }))
    expect(within(dialog).getByText(/바꿀 버튼을 누르세요/)).toBeTruthy()
    current = padOf({ 0: 1 })
    await frame()
    await frame()
    expect(within(dialog).getByRole('button', { name: '드리프트 패드 1칸: A' })).toBeTruthy()
    // A로 시작하지 않았다(고르는 동안 게임 입력 무시): 닫으면 아직 메뉴
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    expect(screen.getByRole('button', { name: '레이스 시작' })).toBeTruthy()
  })
})

// ---------------------------------------------------------------- 그래픽과 소리
describe('graphics quality', () => {
  test('the menu defaults to high, applies choices immediately and remembers them in a new race', async () => {
    mount()
    await loaded()
    expect(h.scenes).toEqual(['high'])
    const menu = within(screen.getByRole('group', { name: '그래픽 품질' }))
    expect(menu.getByRole('button', { name: '높음', pressed: true })).toBeTruthy()
    const low = menu.getByRole('button', { name: '낮음' })
    low.focus()
    fireEvent.keyDown(low, { code: 'Enter' })
    fireEvent.click(low)
    expect(document.activeElement).toBe(low)
    fireEvent.click(low, { detail: 1 })
    expect(document.activeElement).not.toBe(low)
    expect(h.qualityChanges).toEqual(['low'])
    expect(localStorage.getItem('racer.graphicsQuality')).toBe('low')
    expect(screen.getByRole('button', { name: '레이스 시작' })).toBeTruthy()
    cleanup()
    mount()
    await loaded()
    expect(h.scenes).toEqual(['high', 'low'])
    expect(screen.getByRole('button', { name: '낮음', pressed: true })).toBeTruthy()
    await start()
    fireEvent.click(screen.getByRole('button', { name: '그래픽·소리 설정' }))
    fireEvent.click(screen.getByRole('button', { name: '높음' }))
    await loaded()
    expect(h.qualityChanges).toEqual(['low', 'high'])
    expect(h.races).toBe(2)
    expect(h.scenes).toHaveLength(2)
    expect(screen.getByTestId('racer-countdown')).toBeTruthy()
  })

  test('time attack ignores invalid settings and uses the same picker', async () => {
    localStorage.setItem('racer.graphicsQuality', 'unknown')
    render(<RacerGame gameId="duel-racer" mode="practice" onExit={onExit} submitTime={vi.fn()} />)
    await loaded()
    expect(h.scenes).toEqual(['high'])
    fireEvent.click(screen.getByRole('button', { name: '낮음' }))
    expect(h.qualityChanges).toEqual(['low'])
  })
})

describe('sound', () => {
  test('practice menu turns sound off and sets volume, and remembers it', async () => {
    mount()
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: '소리 켜짐' }))
    expect(JSON.parse(localStorage.getItem('racer.sound')!).on).toBe(false)
    expect((screen.getByRole('slider', { name: '전체 음량' }) as HTMLInputElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '소리 꺼짐' }))
    fireEvent.change(screen.getByRole('slider', { name: '전체 음량' }), { target: { value: '30' } })
    expect(JSON.parse(localStorage.getItem('racer.sound')!)).toMatchObject({ on: true, volume: 0.3 })
    cleanup()
    mount()
    await loaded()
    expect((screen.getByRole('slider', { name: '전체 음량' }) as HTMLInputElement).value).toBe('30')
  })

  test('during a race the 그래픽·소리 설정 button opens the sound panel (no AudioContext in jsdom: the race still runs)', async () => {
    mount()
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: '레이스 시작' }))
    await frame()
    await frame()
    expect(screen.queryByRole('slider', { name: '엔진 소리' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '그래픽·소리 설정' }))
    fireEvent.change(screen.getByRole('slider', { name: '엔진 소리' }), { target: { value: '0' } })
    expect(JSON.parse(localStorage.getItem('racer.sound')!).engine).toBe(0)
  })

  test('match mode also has the 그래픽·소리 설정 button', async () => {
    h.view = matchViewOf({ phase: 'countdown', heard: true, snap: { ...baseSnap(), countdown: 2 } })
    render(
      <RacerGame
        gameId="duel-racer" mode="match" onExit={onExit} roundId="r1" mySeat={0} names={['kane', 'son']}
        startAt={1_005_000} serverNow={() => 1_000_000} link={{ send() {}, onMessage: () => () => {}, status: () => 'direct' }}
        result={null} report={() => {}} view={{ course: 'neon-1' }}
      />,
    )
    await loaded()
    expect(screen.getByRole('button', { name: '그래픽·소리 설정' })).toBeTruthy()
  })
})
