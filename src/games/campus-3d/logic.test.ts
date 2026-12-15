import { describe, expect, it } from 'vitest'
import { logic } from './logic.ts'
import { manifest } from './manifest.ts'

const ctx = { now: 0, startedAt: 0, deadline: null }

describe('campus-3d 로직', () => {
  it('공개·자유 플레이만, 골드 없음', () => {
    expect(manifest.hidden).toBe(false)
    expect(manifest.modes).toEqual({ daily: false, contest: false, free: true })
    expect(manifest.gold).toBeUndefined()
    expect(manifest.fame).toBe(false)
  })

  it('끝내기만 받고 점수는 0', () => {
    const p = logic.pickPuzzle(() => 0.5, {})
    expect(logic.puzzleKey(p)).toBe(String(p.seed))
    const st = logic.initState(p, ctx)
    expect(logic.isFinished(st, ctx)).toBe(false)
    expect(logic.apply(p, st, { type: 'move' } as never, ctx)).toEqual({ error: 'invalid_input' })
    const r = logic.apply(p, st, { type: 'give_up' }, ctx)
    if ('error' in r) throw new Error(r.error)
    expect(logic.isFinished(r.state, ctx)).toBe(true)
    expect(logic.score(r.state, ctx)).toBe(0)
    expect(logic.apply(p, r.state, { type: 'give_up' }, ctx)).toEqual({ error: 'finished' })
  })
})
