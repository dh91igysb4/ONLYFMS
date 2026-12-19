import { expect, test, vi } from 'vitest'
import { joinWorldRoom } from '../../platform/world/room.ts'
import { MAX_OUTFIT } from '../../platform/world/peers.ts'
import { DEFAULT_OUTFIT } from './wardrobe.ts'
import { peerAppearance, publicLook } from './peerArt.ts'
import { encodeFace, preset } from '../../../valley-blockout/portrait-settings.mjs'

// A two-endpoint local transport. Both sides still use the live room,
// message filtering, cadence, interpolation and appearance decoder.
type Channel = { signal: (key: string, msg?: unknown) => void }
const links = new Set<Channel>()
vi.mock('../../lib/supabase.ts', () => ({
  supabase: {
    channel() {
      const handlers = new Map<string, (v: unknown) => void>()
      const ch = {
        on(type: string, filter: { event: string }, handler: (v: unknown) => void) {
          handlers.set(type + ':' + filter.event, handler)
          return ch
        },
        subscribe(fn: (s: string) => void) { fn('SUBSCRIBED') },
        presenceState: () => ({ a: [], b: [] }),
        track() {},
        signal(key: string, data?: unknown) { handlers.get(key)?.(data) },
        send(data: unknown) {
          for (const other of links) if (other !== ch) other.signal('broadcast:pos', data)
        },
      }
      links.add(ch)
      return ch
    },
    removeChannel(ch: Channel) { links.delete(ch) },
  },
}))

test('두 클라이언트가 다른 외형과 대각선 방향을 주고받고, 찌 위치만 알리며 결과는 공유하지 않는다', () => {
  vi.useFakeTimers()
  const a = joinWorldRoom('fishing', 'village', 'a')
  const b = joinWorldRoom('fishing', 'village', 'b')
  try {
    for (const ch of links) ch.signal('presence:sync')
    const face = encodeFace(preset('F'))
    const outfit = { ...DEFAULT_OUTFIT, top: 'kit-redwhite', bottom: 'shorts-navy', hat: 'beanie-coral', hair: 'ponytail', hairColor: 'ash', rodSkin: 'rainbow' }
    const state = { id: 'a', handle: '하늘', facing: 'down' as const, act: 'walk' as const, moving: true, x: 200, y: 340 }
    a.tick(Date.now(), { ...state, outfit: publicLook(outfit, 'axe', face, 3, 'idle', null) })
    b.tick(Date.now(), { ...state, id: 'b', handle: '노을', outfit: JSON.stringify(DEFAULT_OUTFIT) })
    const read = () => peerAppearance(b.peers(Date.now())[0].outfit)
    expect(read()).toMatchObject({ heading: 3, outfit, faceCode: face, held: 'axe' })
    expect(a.peers(Date.now()).map(p => p.id)).toEqual(['b'])
    expect(b.peers(Date.now()).map(p => p.id)).toEqual(['a'])
    const bobber = { x: 200.125, y: 404.75 }
    for (const phase of ['charging', 'waiting', 'bite', 'fighting', 'caught'] as const) {
      vi.advanceTimersByTime(300)
      const packet = publicLook(outfit, 'rod', face, 3, phase, bobber)
      expect(packet.length).toBeLessThanOrEqual(MAX_OUTFIT)
      a.tick(Date.now(), { ...state, moving: false, act: phase === 'caught' ? 'walk' : 'fish', outfit: packet })
      expect(read().cast).toBe(phase === 'caught' ? undefined : phase)
      expect(read().bobber).toEqual(phase === 'charging' || phase === 'caught' ? undefined : bobber)
      expect(read().outfit).toEqual(outfit)
    }
    vi.advanceTimersByTime(10001)
    b.tick(Date.now(), { ...state, id: 'b', outfit: '{}' })
    expect(b.peers(Date.now())).toEqual([])
  } finally {
    a.leave(); b.leave()
    vi.useRealTimers()
  }
})

test('옛 메시지, 깨진 외형과 잘못된 동작은 안전한 기본값으로 처리한다', () => {
  for (const raw of ['{}', '{', 'false', 'null', '{"cast":"caught","bobber":{"x":1,"y":1},"heading":9}']) {
    const a = peerAppearance(raw)
    expect(a.outfit).toEqual(DEFAULT_OUTFIT)
    expect(a.held).toBe('rod')
    expect(a.cast).toBeUndefined()
    expect(a.bobber).toBeUndefined()
    expect(a.heading).toBeUndefined()
  }
  expect(peerAppearance('{"cast":"waiting","bobber":{"x":"no","y":0}}').bobber).toBeUndefined()
})
