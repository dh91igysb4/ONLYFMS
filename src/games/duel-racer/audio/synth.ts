// 레이스 소리(Web Audio 합성, 파일 에셋 없음). RacerGame이 동적 import()로만 불러 메인 번들에 들어가지 않는다.
// 버스: 마스터(사용자 음량 제곱 → 리미터 → 스피커) ← 효과음 / 엔진 / 안내음. 반복 소리는 음높이·크기를 조금씩 흔든다.
// AudioContext가 없는 곳(jsdom·옛 브라우저)에서는 createRaceAudio가 null을 돌려 조용히 꺼진다.
import type { SoundPrefs } from '../prefs.ts'
import type { ItemId } from '../items/constants.ts'
import type { ObjectKind } from '../items/session.ts'
import { continuousOf, diffFrames, frameOf, sliderGain, vary, type AudioFrame, type Continuous, type SoundEvent } from './frame.ts'

export type FrameInput = Omit<Parameters<typeof frameOf>[0], 't'>

export type RaceAudio = {
  /** 사용자 입력 때 부른다(브라우저 자동 재생 정책: 입력이 있어야 소리가 난다) */
  unlock(): void
  setPrefs(p: SoundPrefs): void
  /** 탭이 숨으면 멈춘다 */
  setHidden(hidden: boolean): void
  /** 매 프레임. null이면(메뉴·로딩) 이어지는 소리를 끈다 */
  update(input: FrameInput | null): void
  dispose(): void
}

type Win = typeof globalThis & { webkitAudioContext?: typeof AudioContext }

/** 버스 섞음 비율(사용자 슬라이더 앞) */
const MIX = { sfx: 0.8, ui: 0.55, engine: 0.6 }
/** 한꺼번에 울리는 한 번 소리 상한 */
const MAX_VOICES = 32
/** 상대 엔진 목소리 상한(render OPP_MAX와 같다) */
const MAX_OPPS = 5

export function createRaceAudio(prefs: SoundPrefs): RaceAudio | null {
  const AC = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as Win).webkitAudioContext)
  if (!AC) return null
  let ctx: AudioContext
  try {
    ctx = new AC()
  } catch {
    return null
  }
  try {
    return build(ctx, prefs)
  } catch {
    void ctx.close().catch(() => {})
    return null
  }
}

function build(ctx: AudioContext, initial: SoundPrefs): RaceAudio {
  let prefs = initial
  let hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
  let disposed = false

  // ---- 버스
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -8
  limiter.knee.value = 4
  limiter.ratio.value = 16
  limiter.attack.value = 0.003
  limiter.release.value = 0.2
  limiter.connect(ctx.destination)
  const master = ctx.createGain()
  master.connect(limiter)
  const bus = (g: number) => {
    const n = ctx.createGain()
    n.gain.value = g
    n.connect(master)
    return n
  }
  const sfx = bus(MIX.sfx)
  const ui = bus(MIX.ui)
  const engineBus = bus(0)

  const applyPrefs = () => {
    const t = ctx.currentTime
    master.gain.setTargetAtTime(prefs.on ? sliderGain(prefs.volume) : 0, t, 0.03)
    engineBus.gain.setTargetAtTime(sliderGain(prefs.engine) * MIX.engine, t, 0.03)
  }
  applyPrefs()

  const run = () => {
    if (disposed) return
    if (prefs.on && !hidden) { if (ctx.state !== 'running') void ctx.resume().catch(() => {}) }
    else if (ctx.state === 'running') void ctx.suspend().catch(() => {})
  }

  // ---- 재료
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  {
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const canPan = typeof ctx.createStereoPanner === 'function'
  const outOf = (to: AudioNode, pan = 0): AudioNode => {
    if (!canPan || Math.abs(pan) < 0.02) return to
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    p.connect(to)
    return p
  }

  let voices = 0
  const track = (src: AudioScheduledSourceNode) => {
    voices++
    src.onended = () => { voices--; src.disconnect() }
  }
  const busy = () => voices >= MAX_VOICES

  type ToneOpts = { type?: OscillatorType; f0: number; f1?: number; dur: number; gain: number; attack?: number; at?: number; pan?: number; to?: AudioNode; vib?: number }
  function tone(o: ToneOpts): void {
    if (busy()) return
    const t = (o.at ?? 0) + ctx.currentTime
    const osc = ctx.createOscillator()
    osc.type = o.type ?? 'sine'
    const pitch = vary(1, 0.025)
    osc.frequency.setValueAtTime(o.f0 * pitch, t)
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1 * pitch), t + o.dur)
    if (o.vib) {
      const lfo = ctx.createOscillator()
      const lg = ctx.createGain()
      lfo.frequency.value = o.vib
      lg.gain.value = o.f0 * 0.06
      lfo.connect(lg).connect(osc.frequency)
      lfo.start(t)
      lfo.stop(t + o.dur + 0.05)
    }
    const g = ctx.createGain()
    const peak = vary(o.gain, 0.12)
    const a = o.attack ?? 0.005
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, o.dur))
    osc.connect(g).connect(outOf(o.to ?? sfx, o.pan))
    track(osc)
    osc.start(t)
    osc.stop(t + o.dur + 0.05)
  }

  type NoiseOpts = { filter?: BiquadFilterType; f0: number; f1?: number; q?: number; dur: number; gain: number; attack?: number; at?: number; pan?: number; to?: AudioNode }
  function hiss(o: NoiseOpts): void {
    if (busy()) return
    const t = (o.at ?? 0) + ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noise
    const f = ctx.createBiquadFilter()
    f.type = o.filter ?? 'bandpass'
    f.Q.value = o.q ?? 1
    const pitch = vary(1, 0.06)
    f.frequency.setValueAtTime(o.f0 * pitch, t)
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 * pitch), t + o.dur)
    const g = ctx.createGain()
    const a = o.attack ?? 0.004
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vary(o.gain, 0.12), t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, o.dur))
    src.connect(f).connect(g).connect(outOf(o.to ?? sfx, o.pan))
    track(src)
    src.start(t, Math.random() * 1.5)
    src.stop(t + o.dur + 0.05)
  }

  // ---- 이어지는 소리
  type Loop = { gain: GainNode; stop(): void }
  function noiseLoop(filter: BiquadFilterType, freq: number, q: number, to: AudioNode, lfo?: { rate: number; depth: number; target: 'freq' | 'gain' }): Loop & { filter: BiquadFilterNode } {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = filter
    f.frequency.value = freq
    f.Q.value = q
    const g = ctx.createGain()
    g.gain.value = 0
    const wob = ctx.createGain()
    wob.gain.value = 1
    src.connect(f).connect(wob).connect(g).connect(to)
    let osc: OscillatorNode | null = null
    if (lfo) {
      osc = ctx.createOscillator()
      osc.frequency.value = lfo.rate
      const d = ctx.createGain()
      d.gain.value = lfo.depth
      osc.connect(d).connect(lfo.target === 'freq' ? f.frequency : wob.gain)
      osc.start()
    }
    src.start(0, Math.random() * 1.5)
    return { gain: g, filter: f, stop: () => { try { src.stop(); osc?.stop() } catch { /* 이미 멈춤 */ } } }
  }

  type Engine = { set(rpm: number, throttle: number, level: number, pan?: number): void; dip(): void; fade(): void; stop(): void }
  function engineVoice(to: AudioNode, rich: boolean): Engine {
    const pan = canPan ? ctx.createStereoPanner() : null
    const amp = ctx.createGain()
    amp.gain.value = 0
    const shift = ctx.createGain()
    shift.gain.value = 1
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 2
    lp.frequency.value = 600
    lp.connect(shift).connect(amp)
    if (pan) amp.connect(pan).connect(to)
    else amp.connect(to)
    const parts: [OscillatorType, number, number][] = rich
      ? [['sawtooth', 1, 0.45], ['square', 0.5, 0.35], ['sawtooth', 2.01, 0.12]]
      : [['sawtooth', 1, 0.5], ['square', 0.5, 0.3]]
    const oscs = parts.map(([type, mul, g]) => {
      const o = ctx.createOscillator()
      o.type = type
      const og = ctx.createGain()
      og.gain.value = g
      o.connect(og).connect(lp)
      o.start()
      return { o, mul }
    })
    // 배기음 거친 결: 노이즈를 회전수 따라 띠로 걸러 섞는다
    const rasp = rich ? noiseLoop('bandpass', 400, 3, lp) : null
    return {
      set(rpm, throttle, level, p = 0) {
        const t = ctx.currentTime
        const f = 36 + rpm * 165
        for (const { o, mul } of oscs) o.frequency.setTargetAtTime(f * mul, t, 0.04)
        lp.frequency.setTargetAtTime(260 + rpm * 1700 + throttle * 1300, t, 0.05)
        amp.gain.setTargetAtTime(level * (0.3 + 0.45 * throttle + 0.25 * rpm), t, 0.06)
        if (rasp) {
          rasp.filter.frequency.setTargetAtTime(f * 4, t, 0.05)
          rasp.gain.gain.setTargetAtTime(0.06 + 0.18 * throttle * rpm, t, 0.06)
        }
        if (pan) pan.pan.setTargetAtTime(p, t, 0.05)
      },
      dip() {
        const t = ctx.currentTime
        shift.gain.cancelScheduledValues(t)
        shift.gain.setValueAtTime(1, t)
        shift.gain.linearRampToValueAtTime(0.35, t + 0.035)
        shift.gain.linearRampToValueAtTime(1, t + 0.16)
      },
      fade() { amp.gain.setTargetAtTime(0, ctx.currentTime, 0.08) },
      stop() {
        for (const { o } of oscs) { try { o.stop() } catch { /* 이미 멈춤 */ } }
        rasp?.stop()
        amp.disconnect()
      },
    }
  }

  const me = engineVoice(engineBus, true)
  const skid = noiseLoop('bandpass', 1500, 4, sfx, { rate: 7, depth: 260, target: 'freq' })
  const grass = noiseLoop('lowpass', 380, 0.8, sfx, { rate: 11, depth: 0.45, target: 'gain' })
  const wind = noiseLoop('bandpass', 520, 0.6, sfx)
  const nitroHiss = noiseLoop('highpass', 2200, 0.7, sfx, { rate: 23, depth: 0.25, target: 'gain' })
  const nitroRoar = noiseLoop('lowpass', 220, 1.2, sfx)
  const boostWhoosh = noiseLoop('bandpass', 950, 1.4, sfx, { rate: 3, depth: 400, target: 'freq' })
  const loops = [skid, grass, wind, nitroHiss, nitroRoar, boostWhoosh]
  const opps = new Map<number, Engine>()

  const level = (l: Loop, v: number, tc = 0.05) => l.gain.gain.setTargetAtTime(v, ctx.currentTime, tc)

  let nextRoulette = 0
  let nextWarn = 0
  function applyContinuous(c: Continuous): void {
    me.set(c.rpm, c.throttle, c.engine)
    level(skid, c.skid * 0.32)
    level(grass, c.offroad * 0.5)
    level(wind, c.wind * 0.22, 0.2)
    level(nitroHiss, c.nitro * 0.2, 0.04)
    level(nitroRoar, c.nitro * 0.55, 0.04)
    level(boostWhoosh, c.boost * 0.3, 0.06)
    const now = ctx.currentTime
    if (c.roulette && now >= nextRoulette) {
      tone({ type: 'square', f0: 1100 + Math.random() * 300, dur: 0.035, gain: 0.08, to: ui })
      nextRoulette = now + 0.075
    }
    if (c.warn !== null && now >= nextWarn) {
      tone({ type: 'triangle', f0: 1250, dur: 0.07, gain: 0.22, to: ui })
      nextWarn = now + Math.min(0.5, Math.max(0.1, 0.08 + c.warn / 200))
    }
    const live = new Set<number>()
    for (const o of c.opps.slice(0, MAX_OPPS)) {
      live.add(o.id)
      let v = opps.get(o.id)
      if (!v) { v = engineVoice(engineBus, false); opps.set(o.id, v) }
      v.set(o.rpm, 1, o.gain * 0.7, o.pan)
    }
    for (const [id, v] of opps) {
      if (live.has(id)) continue
      v.fade()
      opps.delete(id)
      setTimeout(() => v.stop(), 600)
    }
  }

  // ---- 한 번 소리
  const ITEM_USE: Partial<Record<ItemId, () => void>> = {
    blue: () => whoosh(2),
    blue3: () => whoosh(2),
    // 실드·고양이는 상태가 켜질 때(shieldOn·cat), 기어는 기어 수가 늘 때(gear), 던지고 쏘는 것은 물체가 생길 때(spawn) 소리를 낸다
    gull: () => hiss({ f0: 700, f1: 1800, dur: 0.35, gain: 0.25, q: 0.8 }),
    remote: () => tone({ type: 'square', f0: 900, f1: 1400, dur: 0.15, gain: 0.12 }),
  }
  function whoosh(lv: number): void {
    hiss({ f0: 380, f1: 2400, dur: 0.35 + 0.08 * lv, gain: 0.35 + 0.1 * lv, q: 1.2, attack: 0.03 })
    tone({ f0: 110, f1: 55, dur: 0.18, gain: 0.35 })
  }
  function clink(): void {
    tone({ type: 'triangle', f0: 1850, dur: 0.12, gain: 0.18 })
    tone({ type: 'sine', f0: 2780, dur: 0.09, gain: 0.1, at: 0.015 })
  }
  function spawn(kind: ObjectKind, g: number, pan: number): void {
    switch (kind) {
      case 'banana': tone({ f0: 320, f1: 150, dur: 0.12, gain: 0.35 * g, pan }); break
      case 'ice':
        tone({ f0: 1600, f1: 650, dur: 0.16, gain: 0.25 * g, pan })
        hiss({ filter: 'highpass', f0: 4000, dur: 0.12, gain: 0.18 * g, pan })
        break
      case 'bow':
        tone({ type: 'triangle', f0: 240, f1: 200, dur: 0.18, gain: 0.35 * g, pan })
        hiss({ f0: 2500, dur: 0.04, gain: 0.25 * g, q: 2, pan })
        break
      case 'bomb': tone({ f0: 180, f1: 520, dur: 0.22, gain: 0.3 * g, pan }); break
      case 'orb':
        tone({ type: 'square', f0: 95, dur: 0.35, gain: 0.16 * g, pan, vib: 31 })
        hiss({ f0: 3000, f1: 1200, dur: 0.3, gain: 0.15 * g, q: 3, pan })
        break
      case 'rocket':
        hiss({ f0: 500, f1: 2600, dur: 0.6, gain: 0.45 * g, q: 0.9, attack: 0.02, pan })
        hiss({ filter: 'lowpass', f0: 180, dur: 0.7, gain: 0.5 * g, pan })
        break
      case 'drone': tone({ type: 'sawtooth', f0: 175, f1: 210, dur: 0.6, gain: 0.14 * g, pan, vib: 18, attack: 0.05 }); break
    }
  }

  function play(e: SoundEvent): void {
    switch (e.kind) {
      case 'count': tone({ f0: 523, dur: 0.18, gain: 0.4, to: ui }); break
      case 'go':
        tone({ f0: 1047, dur: 0.5, gain: 0.45, to: ui })
        tone({ type: 'triangle', f0: 1568, dur: 0.4, gain: 0.15, to: ui })
        break
      case 'finish':
        [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: i === 3 ? 0.7 : 0.18, gain: 0.35, at: i * 0.11, to: ui }))
        break
      case 'shift':
        me.dip()
        hiss({ filter: 'lowpass', f0: 600, dur: 0.06, gain: 0.12 })
        break
      case 'driftStart': hiss({ f0: 2400, f1: 1600, dur: 0.14, gain: 0.25, q: 3 }); break
      case 'driftLevel': tone({ type: 'triangle', f0: [0, 660, 880, 1175][Math.min(3, e.level)], dur: 0.14, gain: 0.25, to: ui }); break
      case 'turbo': whoosh(e.level); break
      case 'nitroOn':
        hiss({ filter: 'lowpass', f0: 900, f1: 200, dur: 0.25, gain: 0.45 })
        tone({ f0: 90, f1: 45, dur: 0.2, gain: 0.4 })
        break
      case 'land':
        tone({ f0: 95, f1: 40, dur: 0.2, gain: 0.25 + 0.45 * e.force })
        hiss({ filter: 'lowpass', f0: 700, dur: 0.15, gain: 0.15 + 0.3 * e.force })
        break
      case 'crash':
        hiss({ filter: 'lowpass', f0: 2200, f1: 300, dur: 0.4, gain: 0.3 + 0.5 * e.force })
        tone({ f0: 70, f1: 35, dur: 0.25, gain: 0.3 + 0.5 * e.force })
        tone({ type: 'square', f0: 233, dur: 0.12, gain: 0.08 * (0.5 + e.force) })
        tone({ type: 'square', f0: 347, dur: 0.1, gain: 0.06 * (0.5 + e.force), at: 0.01 })
        break
      case 'offCourse':
        tone({ type: 'triangle', f0: 330, dur: 0.14, gain: 0.25, to: ui })
        tone({ type: 'triangle', f0: 247, dur: 0.2, gain: 0.25, at: 0.15, to: ui })
        break
      case 'respawn': tone({ f0: 300, f1: 900, dur: 0.35, gain: 0.3, to: ui }); break
      case 'roulette': break // 도는 동안 tick(이어지는 소리)
      case 'itemGet':
        tone({ type: 'triangle', f0: 1319, dur: 0.12, gain: 0.3, to: ui })
        tone({ type: 'triangle', f0: 1760, dur: 0.25, gain: 0.3, at: 0.08, to: ui })
        break
      case 'itemUse': ITEM_USE[e.item]?.(); break
      case 'spawn': spawn(e.obj, e.gain, e.pan); break
      case 'blast':
        hiss({ filter: 'lowpass', f0: 1400, f1: 120, dur: 0.9, gain: 0.7 * e.gain, pan: e.pan, attack: 0.006 })
        tone({ f0: 60, f1: 30, dur: 0.6, gain: 0.6 * e.gain, pan: e.pan })
        break
      case 'stun':
        tone({ f0: 700, f1: 180, dur: 0.6, gain: 0.3, vib: 14 })
        hiss({ filter: 'lowpass', f0: 1500, f1: 300, dur: 0.25, gain: 0.35 })
        break
      case 'freeze':
        hiss({ filter: 'highpass', f0: 3500, dur: 0.3, gain: 0.3 })
        tone({ f0: 2100, f1: 2600, dur: 0.5, gain: 0.15, vib: 9 })
        tone({ type: 'triangle', f0: 3150, dur: 0.25, gain: 0.08, at: 0.08 })
        break
      case 'shieldOn': tone({ f0: 420, f1: 840, dur: 0.5, gain: 0.25, vib: 7, attack: 0.04 }); break
      case 'shieldOff': tone({ f0: 760, f1: 300, dur: 0.35, gain: 0.18 }); break
      case 'cat':
        // 야옹(음높이가 올랐다 내려오는 톱니파) + 돌진
        tone({ type: 'sawtooth', f0: 650, f1: 1100, dur: 0.14, gain: 0.12 })
        tone({ type: 'sawtooth', f0: 1100, f1: 620, dur: 0.22, gain: 0.12, at: 0.13 })
        whoosh(2)
        break
      case 'gull':
        for (const at of [0, 0.22]) tone({ type: 'sawtooth', f0: 1350, f1: 820, dur: 0.18, gain: 0.12, vib: 40, at })
        break
      case 'jam':
        hiss({ f0: 1800, dur: 0.45, gain: 0.25, q: 0.7 })
        tone({ type: 'square', f0: 60, dur: 0.45, gain: 0.08, vib: 50 })
        break
      case 'warn': break // 경고 동안 삐 소리(이어지는 소리)
      case 'slip':
        whoosh(1)
        tone({ type: 'triangle', f0: 1568, dur: 0.2, gain: 0.15, to: ui })
        break
      case 'gear': clink(); break
    }
  }

  let prev: AudioFrame | null = null
  return {
    unlock: run,
    setPrefs(p) {
      prefs = p
      applyPrefs()
      run()
    },
    setHidden(h) {
      hidden = h
      run()
    },
    update(input) {
      if (disposed) return
      if (!input) {
        prev = null
        applyContinuous(continuousOf(null, null))
        return
      }
      const cur = frameOf({ ...input, t: performance.now() / 1000 })
      const events = diffFrames(prev, cur)
      // 화면에 들어와 처음 본 카운트다운 숫자도 울린다
      if (!prev && cur.countdown !== null) events.push({ kind: 'count', n: cur.countdown })
      const sounding = ctx.state === 'running'
      if (sounding) for (const e of events) play(e)
      applyContinuous(continuousOf(prev, cur))
      prev = cur
    },
    dispose() {
      if (disposed) return
      disposed = true
      me.stop()
      for (const l of loops) l.stop()
      for (const v of opps.values()) v.stop()
      opps.clear()
      void ctx.close().catch(() => {})
    },
  }
}
