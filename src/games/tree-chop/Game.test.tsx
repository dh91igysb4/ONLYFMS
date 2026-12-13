import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { branchAt } from '../fishing/chopGame.ts'
import { logic } from './logic.ts'

vi.mock('../../platform/auth/AuthProvider.tsx', () => ({ useAuth: () => ({ profile: { id: 'u1', handle: 'kane' } }) }))
vi.mock('../fem-trap/looks.ts', () => ({ loadLook: () => Promise.resolve(null) }))
vi.mock('../fishing/chopArt.ts', async (orig) => ({ ...(await orig<object>()), drawChop: vi.fn() }))

const { Game } = await import('./Game.tsx')

const ctx = { now: 0, startedAt: 0, deadline: null }
const P = { seed: 777 }

function setup(onAction = vi.fn()) {
  const st = logic.initState(P, ctx)
  const props = { publicState: logic.publicState(st), finished: false, score: null, busy: false, error: null, onAction, remainingMs: null }
  return { ...render(<Game {...props} />), onAction, props }
}

describe('tree-chop 화면', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'setTimeout'] })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('시작 전에는 안내와 시작 단추, 단추는 꺼져 있다', () => {
    setup()
    expect(screen.getByRole('button', { name: '시작' })).toBeTruthy()
    expect((screen.getByRole('button', { name: '왼쪽 베기' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('시작 뒤 맞는 키를 누르면 p 행동을 보내고, 가만히 있으면 기력이 바닥나 t 행동을 보낸다', () => {
    const { onAction } = setup()
    fireEvent.click(screen.getByRole('button', { name: '시작' }))
    act(() => { vi.advanceTimersByTime(500) })
    const right = branchAt(P.seed, 0) === 0 ? 'ArrowRight' : 'ArrowLeft'
    fireEvent.keyDown(window, { code: right })
    expect(onAction).toHaveBeenCalledTimes(1)
    const a = onAction.mock.calls[0][0]
    expect(a.type).toBe('p')
    expect(a.t).toBeGreaterThanOrEqual(480)
    // 같은 순간 반대 키(70ms 안)는 무시돼 보내지 않는다
    fireEvent.keyDown(window, { code: 'KeyA' })
    fireEvent.keyDown(window, { code: 'KeyD' })
    expect(onAction).toHaveBeenCalledTimes(1)
    act(() => { vi.advanceTimersByTime(12_000) })
    const last = onAction.mock.calls.at(-1)![0]
    expect(last.type).toBe('t')
    expect(onAction.mock.calls.filter((c) => c[0].type === 't')).toHaveLength(1)
  })

  it('스페이스로 시작한다', () => {
    setup()
    fireEvent.keyDown(window, { code: 'Space' })
    expect(screen.queryByRole('button', { name: '시작' })).toBeNull()
    expect((screen.getByRole('button', { name: '왼쪽 베기' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('끝나면 점수와 실수를 보여 준다', () => {
    const { rerender, props } = setup()
    rerender(<Game {...props} finished score={42} />)
    expect(screen.getByText('42번 벰')).toBeTruthy()
  })
})
