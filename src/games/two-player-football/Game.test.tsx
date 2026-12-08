import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Game } from './Game.tsx'
import { logic, type Action, type State, type View } from './logic.ts'
import { boardSize, fieldToScreen } from './board.ts'
import { PULL_MAX, type Vec } from './physics.ts'
import { getDuelComponent, type DuelGameProps } from '../ui.ts'

const rng0 = () => 0.1

function must(r: { state: State } | { error: string }): State {
  if ('error' in r) throw new Error(r.error)
  return r.state
}
function playing(): State {
  let s = logic.init(rng0, { goals: '3' })
  s = must(logic.apply(s, 0, { formation: '2-1-1' }, rng0))
  return must(logic.apply(s, 1, { formation: '2-1-1' }, rng0))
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
  test('pick_phase_sends_formation', () => {
    const p = props(logic.view(logic.init(rng0, {}), 0))
    render(<Game {...p} />)
    fireEvent.click(screen.getByRole('button', { name: /수비/ }))
    fireEvent.click(screen.getByRole('button', { name: '이 진형으로' }))
    expect(p.onAction).toHaveBeenCalledWith({ formation: '2-2' })
  })

  test('waiting_for_opponent_pick', () => {
    const s = must(logic.apply(logic.init(rng0, {}), 0, { formation: '2-2' }, rng0))
    render(<Game {...props(logic.view(s, 0), { toMove: 1 })} />)
    expect(screen.getByText('상대가 진형을 고르는 중이에요')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '이 진형으로' })).toBeNull()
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
    drag(gk, [gk[0] - 100, gk[1] + 30])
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
    drag(gk, [gk[0] - 5, gk[1]])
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

  test('rejected_shot_frees_input_immediately', () => {
    const s = playing()
    const p = props(logic.view(s, 0))
    const { rerender } = render(<Game {...p} />)
    const gk = s.world!.discs[0]
    drag(gk, [gk[0] - 100, gk[1]])
    rerender(<Game {...p} busy={true} />)
    rerender(<Game {...p} busy={false} error="잘못된 행동이에요" />)
    drag(gk, [gk[0] - 100, gk[1]])
    expect(p.onAction).toHaveBeenCalledTimes(2)
  })

  test('ui_registered', () => {
    expect(getDuelComponent('two-player-football')).toBe(Game)
  })
})
