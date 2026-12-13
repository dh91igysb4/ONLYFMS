import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { aimVector, Game } from './Game.tsx'
import { logic, type SState } from './logic.ts'
import type { DuelGameProps } from '../ui.ts'

const base = (): SState => logic.init(() => 0.1, { team: '3', map: 'pier' })

function props(view: SState, over: Partial<DuelGameProps> = {}): DuelGameProps {
  return {
    view, mySeat: 0, toMove: view.turn, finished: false, busy: false, error: null,
    onAction: vi.fn(), names: ['가가', '나나'], ...over,
  }
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

describe('stickman Game', () => {
  test('내 차례: 이동 끝 → 총 → 쏘기', () => {
    const p = props(base())
    render(<Game {...p} />)
    expect(screen.getByText(/1번 차례/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '이동 끝' }))
    fireEvent.click(screen.getByRole('button', { name: /총/ }))
    fireEvent.click(screen.getByRole('button', { name: '쏘기' }))
    expect(p.onAction).toHaveBeenCalledWith({ walk: [], weapon: 'rifle', aim: aimVector(1, 45) })
    const action = (p.onAction as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(logic.apply(p.view as SState, 0, action, () => 0)).toHaveProperty('state')
  })

  test('가만히는 바로 보낸다', () => {
    const p = props(base())
    render(<Game {...p} />)
    fireEvent.click(screen.getByRole('button', { name: '이동 끝' }))
    fireEvent.click(screen.getByRole('button', { name: /가만히/ }))
    expect(p.onAction).toHaveBeenCalledWith({ walk: [], weapon: 'stay' })
  })

  test('키보드: Enter로 이동 끝, 4는 가만히', () => {
    const p = props(base())
    render(<Game {...p} />)
    act(() => { fireEvent.keyDown(window, { key: 'Enter' }) })
    act(() => { fireEvent.keyDown(window, { key: '4' }) })
    expect(p.onAction).toHaveBeenCalledWith({ walk: [], weapon: 'stay' })
  })

  test('상대 차례에는 조작이 없다', () => {
    const v = { ...base(), turn: 1 as const }
    render(<Game {...props(v, { toMove: 1 })} />)
    expect(screen.queryByRole('button', { name: '이동 끝' })).toBeNull()
    expect(screen.getByText('나나 차례입니다')).toBeTruthy()
  })

  test('이름을 정하면 다음 행동에 실려 간다', () => {
    localStorage.clear()
    const p = props(base())
    render(<Game {...p} />)
    fireEvent.click(screen.getByRole('button', { name: '내 막대 인간 이름 정하기' }))
    fireEvent.change(screen.getByLabelText('1번 이름'), { target: { value: '  번개  ' } })
    fireEvent.click(screen.getByRole('button', { name: '저장' }))
    fireEvent.click(screen.getByRole('button', { name: '이동 끝' }))
    fireEvent.click(screen.getByRole('button', { name: /가만히/ }))
    expect(p.onAction).toHaveBeenCalledWith({ walk: [], weapon: 'stay', names: ['번개', '', ''] })
    expect(JSON.parse(localStorage.getItem('stickman-battle-names') ?? '[]')[0]).toBe('번개')
  })

  test('발차기는 차기를 누르고 있다 놓으면 세기가 실려 간다', () => {
    let t = 1000
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => t)
    try {
      const p = props(base())
      render(<Game {...p} />)
      fireEvent.click(screen.getByRole('button', { name: '이동 끝' }))
      fireEvent.click(screen.getByRole('button', { name: /발차기/ }))
      const btn = screen.getByRole('button', { name: '차기' })
      fireEvent.pointerDown(btn)
      t += 700
      fireEvent.pointerUp(btn)
      const action = (p.onAction as ReturnType<typeof vi.fn>).mock.calls[0][0]
      expect(action.weapon).toBe('kick')
      expect(action.power).toBeGreaterThanOrEqual(40)
      expect(action.power).toBeLessThanOrEqual(60)
      expect(logic.apply(p.view as SState, 0, action, () => 0)).toHaveProperty('state')
    } finally {
      spy.mockRestore()
    }
  })

  test('전체화면을 켜고 끈다', () => {
    render(<Game {...props(base())} />)
    fireEvent.click(screen.getByRole('button', { name: '전체화면' }))
    expect(document.querySelector('.stickman-full')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '전체화면 끝' }))
    expect(document.querySelector('.stickman-full')).toBeNull()
  })

  test('상대가 행동하면 재생이 끝난 뒤에 내 차례가 시작된다', () => {
    let raf: FrameRequestCallback[] = []
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { raf.push(cb); return raf.length })
    let t = 0
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => t)
    try {
      // 상대(좌석 1) 차례에서 시작
      const v0 = { ...base(), turn: 1 as const }
      const p = props(v0, { toMove: 1 })
      const { rerender } = render(<Game {...p} />)
      // 상대가 오른쪽으로 걷고 총을 쏜다
      const r = logic.apply(v0, 1, { walk: [[1, 30]], weapon: 'rifle', aim: [-1000, 0] }, () => 0)
      if (!('state' in r)) throw new Error('apply')
      const v1 = r.state
      expect(v1.turn).toBe(0)
      rerender(<Game {...props(v1, { toMove: 0 })} />)
      // 재생 중: 아직 내 조작이 없고, 상대 행동을 보여 준다
      expect(screen.queryByRole('button', { name: '이동 끝' })).toBeNull()
      expect(screen.getByText('나나의 행동을 보는 중')).toBeTruthy()
      // 프레임을 돌려 재생을 끝낸다(걷기 30 + 쏘기·멈춤 + 0.8초)
      for (let k = 0; k < 400; k++) {
        t += 1000 / 60
        const cbs = raf
        raf = []
        act(() => { for (const cb of cbs) cb(t) })
      }
      expect(screen.getByRole('button', { name: '이동 끝' })).toBeTruthy()
    } finally {
      rafSpy.mockRestore()
      nowSpy.mockRestore()
    }
  })

  test('aimVector는 정수이고 방향을 따른다', () => {
    expect(aimVector(1, 0)).toEqual([1000, -0])
    expect(aimVector(-1, 0)[0]).toBe(-1000)
    const [x, y] = aimVector(1, 90)
    expect(x).toBe(1)
    expect(y).toBe(-1000)
  })
})

describe('spectator (mySeat null, 관전 2026-12-13)', () => {
  test('shows whose turn it is and offers no controls that act', () => {
    const p = props(base(), { mySeat: null })
    render(<Game {...p} />)
    expect(screen.getByText(/차례입니다/)).toBeInTheDocument()
    for (const b of screen.queryAllByRole('button')) if (!/전체화면/.test(b.textContent ?? '')) fireEvent.click(b)
    expect(p.onAction).not.toHaveBeenCalled()
  })
})
