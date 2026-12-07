import { afterEach, expect, test, vi } from 'vitest'
import { createRaceAudio } from './synth.ts'
import { SOUND_DEFAULT } from '../prefs.ts'

afterEach(() => vi.unstubAllGlobals())

test('AudioContext가 없으면(jsdom) null: 소리 없이 조용히 넘어간다', () => {
  expect(createRaceAudio(SOUND_DEFAULT)).toBeNull()
})

/** 무엇을 불러도 받아 주는 가짜 Web Audio(그래프를 만들고 프레임을 돌려도 던지지 않는지만 본다) */
function fake(calls: string[]): unknown {
  const make = (path: string): unknown => new Proxy(function () {}, {
    get(t, k) {
      if (k === 'then') return undefined
      if (k === 'state') return 'running'
      if (k === 'currentTime') return 1
      if (k === 'sampleRate') return 8
      if (k === 'length') return 4
      if (typeof k === 'symbol') return undefined
      if (k in t && k !== 'name') return (t as unknown as Record<string, unknown>)[k as string]
      return make(`${path}.${k}`)
    },
    set(t, k, v) { (t as unknown as Record<string | symbol, unknown>)[k] = v; return true },
    apply() { calls.push(path); return make(`${path}()`) },
    construct() { return make('ctx') as object },
  })
  return make('AudioContext')
}

test('가짜 AudioContext로 소리 프레임을 돌려도 던지지 않고 사건 소리를 만든다', () => {
  const calls: string[] = []
  vi.stubGlobal('AudioContext', fake(calls))
  const a = createRaceAudio(SOUND_DEFAULT)
  expect(a).not.toBeNull()
  const snap = (over: Record<string, unknown> = {}) => ({
    countdown: null, finishTicks: null, offCourse: false, respawn: null,
    car: { speed: 30, grounded: true, vel: { x: 0, y: 0, z: 30 }, pos: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, slipDeg: 0, drift: null, boost: false, offroad: false },
    nitro: { burning: false }, ...over,
  })
  a!.update({ snap: snap({ countdown: 1 }) as never, throttle: 1, brake: 0, top: 52 })
  const before = calls.length
  a!.update({ snap: snap({ nitro: { burning: true } }) as never, throttle: 1, brake: 0, top: 52, opps: [{ seat: 1, view: { pose: { pos: { x: 5, y: 0, z: 5 } }, speed: 30, nitro: false } }] as never })
  expect(calls.length).toBeGreaterThan(before)
  a!.update(null)
  a!.setPrefs({ on: false, volume: 0, engine: 0 })
  a!.setHidden(true)
  a!.unlock()
  a!.dispose()
  a!.update(null)
})
