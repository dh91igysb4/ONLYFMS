import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Game, GOAL_HOLD_MS } from './Game.tsx'
import { logic, type Action, type State, type View } from './logic.ts'
import { boardSize, fieldToScreen, PULL_GAIN } from './board.ts'
import { FORMATIONS } from './formations.ts'
import { toView } from './LineupEditor.tsx'
import { PULL_MAX, type Vec } from './physics.ts'
import { getDuelComponent, type DuelGameProps } from '../ui.ts'

const rng0 = () => 0.1
const F = (id: string) => (FORMATIONS.find((f) => f.id === id) as (typeof FORMATIONS)[number]).spots

function must(r: { state: State } | { error: string }): State {
  if ('error' in r) throw new Error(r.error)
  return r.state
}
function playing(): State {
  let s = logic.init(rng0, { goals: '3' })
  s = must(logic.apply(s, 0, { formation: F('2-1-1'), team: 'ger' }, rng0))
  return must(logic.apply(s, 1, { formation: F('2-1-1'), team: 'ger' }, rng0))
}

function props(view: View, over: Partial<DuelGameProps> = {}): DuelGameProps {
  return {
    view, mySeat: 0, toMove: view.turn, finished: false, busy: false, error: null,
    onAction: vi.fn(), names: ['가가', '나나'], ...over,
  }
}

const L = { rotate: false, flip: false }
const [BW, BH] = boardSize(L)

beforeEach(() => {
  // 캔버스 화면 크기 = 논리 크기(배율 1)
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0, top: 0, width: BW, height: BH, right: BW, bottom: BH, x: 0, y: 0, toJSON: () => ({}),
  } as DOMRect)
})
afterEach(() => vi.restoreAllMocks())

function canvas(): HTMLCanvasElement {
  return screen.getByLabelText('경기장') as HTMLCanvasElement
}

function drag(from: Vec, to: Vec, cancel = false) {
  const [ax, ay] = fieldToScreen(from, L, 1)
  const [bx, by] = fieldToScreen(to, L, 1)
  const c = canvas()
  fireEvent.pointerDown(c, { clientX: ax, clientY: ay, pointerId: 1 })
  fireEvent.pointerMove(c, { clientX: bx, clientY: by, pointerId: 1 })
  if (cancel) fireEvent.pointerCancel(c, { pointerId: 1 })
  fireEvent.pointerUp(c, { clientX: bx, clientY: by, pointerId: 1 })
}

describe('two-player-football Game', () => {
  test('pull_keeps_tracking_outside_canvas', () => {
    const s = playing()
    const p = props(logic.view(s, 0))
    render(<Game {...p} />)
    const gk = s.world!.discs[0]
    const [ax, ay] = fieldToScreen(gk, L, 1)
    fireEvent.pointerDown(canvas(), { clientX: ax, clientY: ay, pointerId: 1 })
    // 캔버스 밖(왼쪽 바깥)에서 움직이고 놓아도 슛이 나간다
    fireEvent.pointerMove(window, { clientX: -30, clientY: ay, pointerId: 1 })
    fireEvent.pointerUp(window, { clientX: -30, clientY: ay, pointerId: 1 })
    expect(p.onAction).toHaveBeenCalledTimes(1)
    const a = (p.onAction as ReturnType<typeof vi.fn>).mock.calls[0][0] as { dx: number; dy: number }
    expect(a.dx).toBeLessThan(-100)
  })


  test('pick_phase_sends_preset_lineup', () => {
    const p = props(logic.view(logic.init(rng0, {}), 0))
    render(<Game {...p} />)
    fireEvent.click(screen.getByRole('button', { name: '수비' }))
    // 팀을 고르기 전에는 확인할 수 없다
    expect((screen.getByRole('button', { name: '이 배치로' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: '대한민국' }))
    fireEvent.click(screen.getByRole('button', { name: '이 배치로' }))
    expect(p.onAction).toHaveBeenCalledWith({ formation: F('2-2'), team: 'kor' })
  })

  test('drag_disc_moves_lineup', () => {
    const p = props(logic.view(logic.init(rng0, {}), 0))
    render(<Game {...p} />)
    const svg = screen.getByRole('group', { name: '배치판' })
    const vb = svg.getAttribute('viewBox')!.split(' ').map(Number)
    // 화면 크기 = viewBox 크기(배율 1)
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: vb[2], height: vb[3], right: vb[2], bottom: vb[3], x: 0, y: 0, toJSON: () => ({}),
    } as DOMRect)
    const [tx, ty] = toView([400, 520], false)
    fireEvent.pointerDown(screen.getByRole('button', { name: '5번 원판' }), { clientX: 0, clientY: 0, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: tx, clientY: ty, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: tx, clientY: ty, pointerId: 1 })
    fireEvent.click(screen.getByRole('radio', { name: '브라질' }))
    fireEvent.click(screen.getByRole('button', { name: '이 배치로' }))
    const want = F('2-1-1').map((q, i) => (i === 4 ? [400, 520] : q))
    expect(p.onAction).toHaveBeenCalledWith({ formation: want, team: 'bra' })
  })

  test('overlap_disables_confirm', () => {
    const p = props(logic.view(logic.init(rng0, {}), 1), { mySeat: 1, toMove: 0 })
    const s = must(logic.apply(logic.init(rng0, {}), 0, { formation: F('2-2'), team: 'ger' }, rng0))
    render(<Game {...props(logic.view(s, 1), { mySeat: 1, toMove: 1, onAction: p.onAction })} />)
    const svg = screen.getByRole('group', { name: '배치판' })
    const vb = svg.getAttribute('viewBox')!.split(' ').map(Number)
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: vb[2], height: vb[3], right: vb[2], bottom: vb[3], x: 0, y: 0, toJSON: () => ({}),
    } as DOMRect)
    // 좌석 1(좌우 반전) 화면에서 2번 원판을 3번 원판 위로
    const [tx, ty] = toView(F('2-1-1')[2], true)
    fireEvent.pointerDown(screen.getByRole('button', { name: '2번 원판' }), { clientX: 0, clientY: 0, pointerId: 1 })
    fireEvent.pointerMove(svg, { clientX: tx, clientY: ty, pointerId: 1 })
    fireEvent.pointerUp(svg, { clientX: tx, clientY: ty, pointerId: 1 })
    expect((screen.getByRole('button', { name: '이 배치로' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/놓을 수 없는 자리/)).toBeTruthy()
  })

  test('waiting_for_opponent_pick', () => {
    const s = must(logic.apply(logic.init(rng0, {}), 0, { formation: F('2-2'), team: 'ger' }, rng0))
    render(<Game {...props(logic.view(s, 0), { toMove: 1 })} />)
    expect(screen.getByText('상대가 팀과 진형을 고르는 중입니다')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '이 배치로' })).toBeNull()
  })

  test('header_shows_score_and_target', () => {
    const s: State = { ...playing(), score: [1, 2] }
    render(<Game {...props(logic.view(s, 0))} />)
    expect(screen.getByText('1 : 2')).toBeTruthy()
    expect(screen.getByText(/3골 먼저/)).toBeTruthy()
  })

  test('drag_sends_shot', () => {
    const s = playing()
    const p = props(logic.view(s, 0))
    render(<Game {...p} />)
    const gk = s.world!.discs[0]
    drag(gk, [gk[0] - 100 / PULL_GAIN, gk[1] + 30 / PULL_GAIN])
    expect(p.onAction).toHaveBeenCalledTimes(1)
    const a = (p.onAction as ReturnType<typeof vi.fn>).mock.calls[0][0] as Action & { piece: number; dx: number; dy: number }
    expect(a.piece).toBe(0)
    expect(Number.isInteger(a.dx) && Number.isInteger(a.dy)).toBe(true)
    expect(a.dx * a.dx + a.dy * a.dy).toBeLessThanOrEqual(PULL_MAX * PULL_MAX)
    expect(a.dx).toBe(-100)
    expect(a.dy).toBe(30)
  })

  test('no_shot_while_busy_or_animating', () => {
    const s = playing()
    const gk = s.world!.discs[0]
    const busy = props(logic.view(s, 0), { busy: true })
    const { unmount } = render(<Game {...busy} />)
    drag(gk, [gk[0] - 100, gk[1]])
    expect(busy.onAction).not.toHaveBeenCalled()
    unmount()

    // 상대가 방금 쏜 슛이 들어오면 재생하는 동안은 쏠 수 없다
    const before = must(logic.apply(s, 0, { pass: true }, rng0))
    const p = props(logic.view(before, 0), { toMove: 1 })
    const { rerender } = render(<Game {...p} />)
    const after = must(logic.apply(before, 1, { piece: 3, dx: 120, dy: 0 }, rng0))
    rerender(<Game {...p} view={logic.view(after, 0)} toMove={0} />)
    drag(after.world!.discs[0], [after.world!.discs[0][0] - 100, after.world!.discs[0][1]])
    expect(p.onAction).not.toHaveBeenCalled()
  })

  test('pointercancel_cancels', () => {
    const s = playing()
    const p = props(logic.view(s, 0))
    render(<Game {...p} />)
    const gk = s.world!.discs[0]
    drag(gk, [gk[0] - 100, gk[1]], true)
    expect(p.onAction).not.toHaveBeenCalled()
  })

  test('not_my_turn_no_shot', () => {
    const s = playing()
    const p = props(logic.view(s, 0), { toMove: 1 })
    render(<Game {...p} />)
    const gk = s.world!.discs[0]
    drag(gk, [gk[0] - 100, gk[1]])
    expect(p.onAction).not.toHaveBeenCalled()
  })

  test('short_pull_cancels', () => {
    const s = playing()
    const p = props(logic.view(s, 0))
    render(<Game {...p} />)
    const gk = s.world!.discs[0]
    drag(gk, [gk[0] - 3, gk[1]])
    expect(p.onAction).not.toHaveBeenCalled()
  })

  test('animation_finishes', () => {
    vi.useFakeTimers()
    try {
      const s = playing()
      const before = must(logic.apply(s, 0, { pass: true }, rng0))
      const p = props(logic.view(before, 0), { toMove: 1 })
      const { rerender } = render(<Game {...p} />)
      const after = must(logic.apply(before, 1, { piece: 3, dx: 120, dy: 0 }, rng0))
      rerender(<Game {...p} view={logic.view(after, 0)} toMove={0} />)
      // 시계가 한 번에 25초를 건너뛰어도 다음 틱에 끝난다
      act(() => { vi.advanceTimersByTime(25_000) })
      act(() => { vi.advanceTimersByTime(100) })
      act(() => { vi.advanceTimersByTime(100) })
      const gk = after.world!.discs[0]
      drag(gk, [gk[0] - 100, gk[1]])
      expect(p.onAction).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  test('late_shot_cancels_animation_and_goal', () => {
    vi.useFakeTimers()
    try {
      const s0 = playing()
      const w = JSON.parse(JSON.stringify(s0.world))
      w.ball = [970, 320]
      w.discs[4] = [910, 320]
      w.discs[5] = [940, 120]
      const s: State = { ...s0, world: w }
      const p = props(logic.view(s, 0))
      const { rerender } = render(<Game {...p} />)
      drag(w.discs[4], [w.discs[4][0] - 100, w.discs[4][1]])
      expect(p.onAction).toHaveBeenCalledTimes(1)
      // 마감이 먼저 지나 서버가 시간 초과 쉬기를 넣었다(409 stale + 새 view)
      const late = must(logic.apply(s, 0, { pass: true }, rng0))
      rerender(<Game {...p} view={logic.view(late, 0)} toMove={1} />)
      act(() => { vi.advanceTimersByTime(25_000) })
      act(() => { vi.advanceTimersByTime(100) })
      expect(screen.queryByRole('status')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  test('goal_banner_names_scorer_then_replace', () => {
    vi.useFakeTimers()
    try {
      const s0 = must(logic.apply(playing(), 0, { pass: true }, rng0))
      const w = JSON.parse(JSON.stringify(s0.world))
      w.ball = [60, 320]
      w.discs[0] = [60, 120]
      w.discs[9] = [120, 320]
      const before: State = { ...s0, world: w }
      const p = props(logic.view(before, 0), { toMove: 1 })
      const { rerender } = render(<Game {...p} />)
      const after = must(logic.apply(before, 1, { piece: 4, dx: 120, dy: 0 }, rng0))
      expect(after.score).toEqual([0, 1])
      rerender(<Game {...p} view={logic.view(after, 0)} toMove={1} />)
      act(() => { vi.advanceTimersByTime(25_000) })
      act(() => { vi.advanceTimersByTime(100) })
      expect(screen.getByRole('status').textContent).toContain('나나 득점!')
      // 득점 문구가 떠 있는 동안은 쏠 수 없다
      const gk = after.last!.kind === 'shot' ? (after.last as { from: { discs: Vec[] } }).from.discs[0] : [0, 0] as Vec
      drag(gk, [gk[0] - 40, gk[1]])
      expect(p.onAction).not.toHaveBeenCalled()
      act(() => { vi.advanceTimersByTime(GOAL_HOLD_MS + 50) })
      expect(screen.queryByRole('status')).toBeNull()
      // 득점한 상대가 먼저 다시 배치한다
      expect(screen.getByText('상대가 진형을 다시 배치하는 중입니다')).toBeTruthy()
      expect(screen.queryByLabelText('경기장')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  test('own_goal_banner', () => {
    vi.useFakeTimers()
    try {
      const s0 = must(logic.apply(playing(), 0, { pass: true }, rng0))
      const w = JSON.parse(JSON.stringify(s0.world))
      w.ball = [940, 320]
      w.discs[9] = [880, 320]
      w.discs[5] = [940, 120]
      const before: State = { ...s0, world: w }
      const p = props(logic.view(before, 0), { toMove: 1 })
      const { rerender } = render(<Game {...p} />)
      const after = must(logic.apply(before, 1, { piece: 4, dx: -120, dy: 0 }, rng0))
      expect(after.score).toEqual([1, 0])
      rerender(<Game {...p} view={logic.view(after, 0)} toMove={1} />)
      act(() => { vi.advanceTimersByTime(25_000) })
      act(() => { vi.advanceTimersByTime(100) })
      expect(screen.getByRole('status').textContent).toContain('가가 득점 (자책골)!')
    } finally {
      vi.useRealTimers()
    }
  })

  test('rejected_shot_frees_input_immediately', () => {
    const s = playing()
    const p = props(logic.view(s, 0))
    const { rerender } = render(<Game {...p} />)
    const gk = s.world!.discs[0]
    drag(gk, [gk[0] - 100, gk[1]])
    rerender(<Game {...p} busy={true} />)
    rerender(<Game {...p} busy={false} error="잘못된 행동입니다" />)
    drag(gk, [gk[0] - 100, gk[1]])
    expect(p.onAction).toHaveBeenCalledTimes(2)
  })

  test('place_phase_editor_starts_from_my_lineup', () => {
    const s0 = must(logic.apply(playing(), 0, { pass: true }, rng0))
    const w = JSON.parse(JSON.stringify(s0.world))
    w.ball = [60, 320]
    w.discs[0] = [60, 120]
    w.discs[9] = [120, 320]
    const after = must(logic.apply({ ...s0, world: w }, 1, { piece: 4, dx: 120, dy: 0 }, rng0))
    // 득점한 좌석 1 화면: 팀 고르기 없이 지금 진형에서 시작
    const p = props(logic.view(after, 1), { mySeat: 1, toMove: 1 })
    render(<Game {...p} />)
    expect(screen.queryByRole('radiogroup', { name: '팀' })).toBeNull()
    expect(screen.getByText(/진형을 다시 배치해 주세요/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '이 배치로' }))
    expect(p.onAction).toHaveBeenCalledWith({ formation: F('2-1-1') })
  })

  test('time_mode_shows_clock_and_golden', () => {
    let s = logic.init(rng0, { goals: 't3' })
    s = must(logic.apply(s, 0, { formation: F('2-1-1'), team: 'kor' }, rng0, Date.now()))
    s = must(logic.apply(s, 1, { formation: F('2-1-1'), team: 'jpn' }, rng0, Date.now()))
    const { unmount } = render(<Game {...props(logic.view(s, 0))} />)
    expect(screen.getByText(/남은 시간 [23]:\d\d/)).toBeTruthy()
    expect(screen.getByText('대한민국')).toBeTruthy()
    unmount()
    render(<Game {...props(logic.view({ ...s, golden: true }, 0))} />)
    expect(screen.getByText('골든골! 다음 골이 이깁니다')).toBeTruthy()
  })

  test('ui_registered', () => {
    expect(getDuelComponent('two-player-football')).toBe(Game)
  })
})

describe('spectator (mySeat null, 관전 2026-12-13)', () => {
  test('pick phase: neutral waiting text, no lineup editor', () => {
    const s = logic.init(rng0, { goals: '3' })
    render(<Game {...props(logic.view(s, null), { mySeat: null, toMove: 0 })} />)
    expect(screen.getByText('선수들이 팀과 진형을 고르는 중입니다')).toBeInTheDocument()
  })
  test('play phase: board renders and a drag sends nothing', () => {
    const p = props(logic.view(playing(), null), { mySeat: null })
    render(<Game {...p} />)
    const c = canvas()
    fireEvent.pointerDown(c, { clientX: 10, clientY: 10, pointerId: 1 })
    fireEvent.pointerUp(window, { clientX: 40, clientY: 40, pointerId: 1 })
    expect(p.onAction).not.toHaveBeenCalled()
  })
})
