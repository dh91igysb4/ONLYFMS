// 레이스 소리(Web Audio 합성, 파일 에셋 없음). RacerGame이 동적 import()로만 불러 메인 번들에 들어가지 않는다.
// 버스: 마스터(사용자 음량 제곱 → 리미터 → 스피커) ← 효과음 / 엔진 / 안내음, 효과음·엔진은 짧은 잔향(합성 임펄스)에 조금 보낸다.
// 현실감(2026-12-08 사용자 요청 "소리를 좀 더 현실적으로"): 엔진은 실린더 점화 펄스 배음 + 흡기·배기 노이즈 + 포화·공명 필터,
// 스키드는 좁은 대역 여러 개를 겹친 끼익, 잔디는 낮은 럼블 + 자갈 알갱이, 충돌은 쿵 + 금속 공명.
// 반복 소리는 음높이·크기를 조금씩 흔든다. AudioContext가 없는 곳(jsdom·옛 브라우저)에서는 createRaceAudio가 null을 돌려 조용히 꺼진다.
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
const MIX = { sfx: 0.8, ui: 0.5, engine: 0.75, reverb: 0.16, engineReverb: 0.05 }
/** 한꺼번에 울리는 한 번 소리 상한 */
const MAX_VOICES = 40
/** 상대 엔진 목소리 상한(render OPP_MAX와 같다) */
const MAX_OPPS = 5
/**
 * 엔진 회전수(rpm): 공회전 ~ 최고. 4기통 4행정이면 점화 주파수 = rpm/60 × 2 → 약 28Hz ~ 173Hz
 * (2026-12-08 사용자 요청 "엔진이 더 저음이여야 돼": 6기통 42~380Hz에서 한 옥타브 가까이 내렸다)
 */
const IDLE_RPM = 850
const RED_RPM = 5200
const CYL_HALF = 2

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

/** 고정 씨앗 난수(배음 성격이 매번 같게) */
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function build(ctx: AudioContext, initial: SoundPrefs): RaceAudio {
  let prefs = initial
  let hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
  let disposed = false
  const sr = ctx.sampleRate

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

  // 짧은 잔향: 지수 감쇠 노이즈 임펄스(좌우 따로) + 몇 개의 이른 반사
  const reverb = ctx.createConvolver()
  {
    const len = Math.max(1, Math.floor(sr * 0.75))
    const ir = ctx.createBuffer(2, len, sr)
    const rnd = seeded(7)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * Math.exp((-i / sr) * 7) * 0.5
      for (const ms of [11, 19, 29, 41]) {
        const at = Math.floor((ms + ch * 3) * sr / 1000)
        if (at < len) d[at] += 0.4 * Math.exp(-ms / 40)
      }
    }
    reverb.buffer = ir
  }
  const reverbOut = ctx.createGain()
  reverbOut.gain.value = 1
  reverb.connect(reverbOut).connect(master)
  const send = (from: AudioNode, amount: number) => {
    const g = ctx.createGain()
    g.gain.value = amount
    from.connect(g).connect(reverb)
  }

  const bus = (g: number) => {
    const n = ctx.createGain()
    n.gain.value = g
    n.connect(master)
    return n
  }
  const sfx = bus(MIX.sfx)
  send(sfx, MIX.reverb)
  const engineBus = bus(0)
  send(engineBus, MIX.engineReverb)
  // 안내음은 높은 쪽을 깎아 덜 날카롭게
  const ui = ctx.createGain()
  ui.gain.value = MIX.ui
  {
    const soft = ctx.createBiquadFilter()
    soft.type = 'lowpass'
    soft.frequency.value = 3800
    soft.Q.value = 0.5
    ui.connect(soft).connect(master)
  }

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
  const noise = ctx.createBuffer(1, sr * 2, sr)
  {
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  // 자갈 알갱이: 드문드문 짧게 감쇠하는 딸깍 소리
  const crackle = ctx.createBuffer(1, sr * 2, sr)
  {
    const d = crackle.getChannelData(0)
    const clicks = Math.floor(2 * 420)
    for (let c = 0; c < clicks; c++) {
      const at = Math.floor(Math.random() * d.length)
      const len = Math.floor(sr * (0.0015 + Math.random() * 0.005))
      const amp = 0.2 + Math.random() * 0.8
      for (let i = 0; i < len && at + i < d.length; i++) d[at + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (len * 0.25))
    }
  }
  // 점화 펄스열 파형: 짧은 펄스(듀티 ~18%)의 배음에 기통마다 다른 작은 흔들림을 섞는다(고르지 않은 배기 맥동)
  const fireWave = (() => {
    const n = 64
    const real = new Float32Array(n)
    const imag = new Float32Array(n)
    const rnd = seeded(31)
    const duty = 0.18
    for (let h = 1; h < n; h++) {
      const pulse = Math.abs(Math.sin(Math.PI * h * duty)) / (Math.PI * h * duty)
      const rough = 0.75 + 0.5 * rnd()
      // 기본음·2배음(배기 몸통)을 키우고 3~4배음은 남겨 작은 스피커에서도 들리게, 높은 배음은 줄여 째지지 않게
      const body = h === 1 ? 2 : h === 2 ? 1.7 : h <= 4 ? 1.3 : 1
      const tame = 1 / (1 + (h / 14) ** 2)
      imag[h] = pulse * rough * body * tame
      real[h] = pulse * 0.25 * (rnd() * 2 - 1)
    }
    return ctx.createPeriodicWave(real, imag)
  })()
  const satCurve = (() => {
    const n = 1024
    const c = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1
      c[i] = Math.tanh(x * 2.2) / Math.tanh(2.2)
    }
    return c
  })()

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

  const envelope = (g: GainNode, t: number, peak: number, attack: number, dur: number) => {
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur))
  }

  type ToneOpts = { type?: OscillatorType; f0: number; f1?: number; dur: number; gain: number; attack?: number; at?: number; pan?: number; to?: AudioNode; vib?: number; lp?: number }
  function tone(o: ToneOpts): void {
    if (busy() || o.gain <= 0) return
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
      lg.gain.value = o.f0 * 0.05
      lfo.connect(lg).connect(osc.frequency)
      lfo.start(t)
      lfo.stop(t + o.dur + 0.05)
    }
    const g = ctx.createGain()
    envelope(g, t, vary(o.gain, 0.12), o.attack ?? 0.005, o.dur)
    let head: AudioNode = osc
    if (o.lp) {
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = o.lp
      f.Q.value = 0.6
      head = head.connect(f)
    }
    head.connect(g).connect(outOf(o.to ?? sfx, o.pan))
    track(osc)
    osc.start(t)
    osc.stop(t + o.dur + 0.05)
  }

  type NoiseOpts = { filter?: BiquadFilterType; f0: number; f1?: number; q?: number; dur: number; gain: number; attack?: number; at?: number; pan?: number; to?: AudioNode; buf?: AudioBuffer; rate?: number }
  function hiss(o: NoiseOpts): void {
    if (busy() || o.gain <= 0) return
    const t = (o.at ?? 0) + ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = o.buf ?? noise
    if (o.rate) src.playbackRate.value = o.rate
    const f = ctx.createBiquadFilter()
    f.type = o.filter ?? 'bandpass'
    f.Q.value = o.q ?? 1
    const pitch = vary(1, 0.06)
    f.frequency.setValueAtTime(o.f0 * pitch, t)
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 * pitch), t + o.dur)
    const g = ctx.createGain()
    envelope(g, t, vary(o.gain, 0.12), o.attack ?? 0.003, o.dur)
    src.connect(f).connect(g).connect(outOf(o.to ?? sfx, o.pan))
    track(src)
    src.start(t, Math.random() * 1.5)
    src.stop(t + o.dur + 0.05)
  }

  /** 금속 공명: 서로 배수가 아닌 몇 개의 사인이 따로 감쇠한다(차체 판금이 울리는 소리) */
  function ring(freqs: number[], dur: number, gain: number, pan = 0, at = 0): void {
    freqs.forEach((f, i) => tone({ f0: vary(f, 0.04), dur: dur * (1 - i * 0.15), gain: gain / (1 + i * 0.6), attack: 0.002, pan, at }))
  }

  // ---- 이어지는 소리
  type Loop = { gain: GainNode; filter: BiquadFilterNode; src: AudioBufferSourceNode; stop(): void }
  function noiseLoop(filter: BiquadFilterType, freq: number, q: number, to: AudioNode, opts: { lfo?: { rate: number; depth: number; target: 'freq' | 'gain' }; buf?: AudioBuffer } = {}): Loop {
    const src = ctx.createBufferSource()
    src.buffer = opts.buf ?? noise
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
    if (opts.lfo) {
      osc = ctx.createOscillator()
      osc.frequency.value = opts.lfo.rate
      const d = ctx.createGain()
      d.gain.value = opts.lfo.depth
      osc.connect(d).connect(opts.lfo.target === 'freq' ? f.frequency : wob.gain)
      osc.start()
    }
    src.start(0, Math.random() * 1.5)
    return { gain: g, filter: f, src, stop: () => { try { src.stop(); osc?.stop() } catch { /* 이미 멈춤 */ } } }
  }

  /** 엔진 한 대. rich(내 차)는 배음 둘·흡기·배기 노이즈·오버런 팝까지, 상대 차는 가볍게 */
  type Engine = { set(rpm: number, throttle: number, level: number, nitro?: number, pan?: number): void; shift(): void; fade(): void; stop(): void }
  function engineVoice(to: AudioNode, rich: boolean): Engine {
    const pan = canPan ? ctx.createStereoPanner() : null
    const amp = ctx.createGain()
    amp.gain.value = 0
    const cut = ctx.createGain() // 변속 끊김
    cut.gain.value = 1
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 0.8
    lp.frequency.value = 500
    const shelf = ctx.createBiquadFilter() // 낮은 웅웅거림(니트로 때 키운다)
    shelf.type = 'lowshelf'
    shelf.frequency.value = 110
    shelf.gain.value = 3
    const res = ctx.createBiquadFilter() // 배기관 공명
    res.type = 'peaking'
    res.frequency.value = 120
    res.Q.value = 1.3
    res.gain.value = 5
    const drive = ctx.createGain()
    drive.gain.value = 0.7
    const sat = ctx.createWaveShaper()
    sat.curve = satCurve
    sat.oversample = rich ? '2x' : 'none'
    drive.connect(sat).connect(shelf).connect(res).connect(lp).connect(cut).connect(amp)
    if (pan) amp.connect(pan).connect(to)
    else amp.connect(to)

    const fire = ctx.createOscillator()
    fire.setPeriodicWave(fireWave)
    const fg = ctx.createGain()
    fg.gain.value = 0.55
    fire.connect(fg).connect(drive)
    // 반 차수(크랭크 한 바퀴): 기통 사이 맥동 차이에서 나오는 낮은 울림
    const half = ctx.createOscillator()
    half.type = 'triangle'
    const hg = ctx.createGain()
    hg.gain.value = 0.3
    half.connect(hg).connect(drive)
    const oscs: { o: OscillatorNode; mul: number }[] = [{ o: fire, mul: 1 }, { o: half, mul: 0.5 }]
    let intake: Loop | null = null
    let exhaust: Loop | null = null
    if (rich) {
      // 살짝 어긋난 두 번째 점화 파형(맥놀이로 두께)
      const fire2 = ctx.createOscillator()
      fire2.setPeriodicWave(fireWave)
      const f2g = ctx.createGain()
      f2g.gain.value = 0.3
      fire2.connect(f2g).connect(drive)
      oscs.push({ o: fire2, mul: 1.004 })
      // 흡기: 점화 주파수 위쪽 띠 노이즈(밟을 때 쉬이익), 배기: 낮은 쪽 거친 노이즈
      intake = noiseLoop('bandpass', 900, 1.4, cut)
      exhaust = noiseLoop('lowpass', 300, 0.9, drive)
    }
    for (const { o } of oscs) o.start()

    let lastThrottle = 0
    let lastRpm = 0
    let shiftUntil = 0
    let wander = 0
    return {
      set(rpm, throttle, level, nitro = 0, p = 0) {
        const t = ctx.currentTime
        // 아주 약한 흔들림: 천천히 떠도는 값 + 프레임마다 작은 지터
        wander = wander * 0.97 + (Math.random() - 0.5) * 0.004
        const jitter = 1 + wander + (Math.random() - 0.5) * 0.003
        const rev = IDLE_RPM + (RED_RPM - IDLE_RPM) * rpm
        const f = (rev / 60) * CYL_HALF * jitter
        // 변속 중에는 회전수가 빨리 떨어진다
        const tc = t < shiftUntil ? 0.012 : 0.05
        for (const { o, mul } of oscs) o.frequency.setTargetAtTime(f * mul, t, tc)
        const open = 0.35 + 0.65 * throttle
        // 컷오프는 낮게, 그래도 공회전에서 3~4배음(작은 스피커가 내는 대역)이 남게 바닥을 둔다
        lp.frequency.setTargetAtTime(Math.max(480, 140 + f * (3 + 4.5 * open)) + nitro * 300, t, 0.06)
        res.frequency.setTargetAtTime(80 + rpm * 110, t, 0.1)
        shelf.gain.setTargetAtTime(3 + nitro * 7, t, 0.08)
        drive.gain.setTargetAtTime(0.5 + 0.9 * throttle + 0.4 * nitro, t, 0.05)
        // 스로틀을 놓으면 부드럽게 줄고(엔진 브레이크), 밟으면 빨리 커진다
        const target = level * (0.3 + 0.4 * throttle + 0.3 * rpm)
        amp.gain.setTargetAtTime(target, t, throttle >= lastThrottle ? 0.05 : 0.18)
        if (intake) {
          intake.filter.frequency.setTargetAtTime(f * 5.5, t, 0.05)
          intake.gain.gain.setTargetAtTime(level * (0.01 + 0.06 * throttle * (0.3 + rpm)), t, 0.06)
        }
        if (exhaust) {
          exhaust.filter.frequency.setTargetAtTime(f * 2.2, t, 0.05)
          exhaust.gain.gain.setTargetAtTime(0.12 + 0.25 * throttle, t, 0.06)
        }
        if (pan) pan.pan.setTargetAtTime(p, t, 0.05)
        // 오버런 팝: 높은 회전에서 스로틀을 확 놓으면 배기에서 몇 번 탁탁
        if (rich && level > 0 && lastThrottle > 0.6 && throttle < 0.1 && lastRpm > 0.45) {
          const n = 2 + Math.floor(Math.random() * 3)
          for (let i = 0; i < n; i++) {
            const at = 0.05 + Math.random() * 0.45
            hiss({ filter: 'lowpass', f0: 1400, f1: 300, dur: 0.05, gain: 0.25 + Math.random() * 0.2, at, to })
            tone({ f0: 120, f1: 60, dur: 0.05, gain: 0.2, at, to })
          }
        }
        lastThrottle = throttle
        lastRpm = rpm
      },
      shift() {
        const t = ctx.currentTime
        shiftUntil = t + 0.12
        cut.gain.cancelScheduledValues(t)
        cut.gain.setValueAtTime(1, t)
        cut.gain.linearRampToValueAtTime(0.12, t + 0.025)
        cut.gain.setValueAtTime(0.12, t + 0.07)
        cut.gain.linearRampToValueAtTime(1, t + 0.17)
      },
      fade() { amp.gain.setTargetAtTime(0, ctx.currentTime, 0.08) },
      stop() {
        for (const { o } of oscs) { try { o.stop() } catch { /* 이미 멈춤 */ } }
        intake?.stop()
        exhaust?.stop()
        amp.disconnect()
      },
    }
  }

  /** 타이어 끼익: 좁은 대역 셋을 겹치고 각자 천천히 흔들어 음높이가 살아 있게, 아래에 넓은 마찰 노이즈 */
  function squealVoice(to: AudioNode) {
    const out = ctx.createGain()
    out.gain.value = 0
    out.connect(to)
    const base = [1080, 1690, 2480]
    const bands = base.map((f0, i) => {
      const l = noiseLoop('bandpass', f0, [14, 16, 10][i], out, { lfo: { rate: [4.3, 5.9, 3.1][i], depth: f0 * 0.035, target: 'freq' } })
      l.gain.gain.value = [7, 5, 3][i]
      return { l, f0 }
    })
    const scrub = noiseLoop('bandpass', 700, 0.7, out)
    scrub.gain.gain.value = 0.35
    return {
      set(level: number) {
        const t = ctx.currentTime
        const pitch = 0.88 + 0.24 * level
        for (const { l, f0 } of bands) l.filter.frequency.setTargetAtTime(f0 * pitch, t, 0.08)
        out.gain.setTargetAtTime(level * 0.11, t, level > 0 ? 0.04 : 0.09)
      },
      stop() { for (const { l } of bands) l.stop(); scrub.stop() },
    }
  }

  const me = engineVoice(engineBus, true)
  const squeal = squealVoice(sfx)
  const rumble = noiseLoop('lowpass', 130, 0.7, sfx, { lfo: { rate: 6.5, depth: 0.3, target: 'gain' } })
  const gravel = noiseLoop('bandpass', 2600, 0.8, sfx, { buf: crackle })
  const wind = noiseLoop('bandpass', 300, 0.5, sfx)
  const air = noiseLoop('highpass', 1800, 0.5, sfx)
  const nitroGas = noiseLoop('bandpass', 5200, 0.8, sfx, { lfo: { rate: 17, depth: 0.15, target: 'gain' } })
  const nitroHiss = noiseLoop('highpass', 2800, 0.6, sfx)
  const nitroRoar = noiseLoop('lowpass', 110, 1, sfx)
  const boostWhoosh = noiseLoop('bandpass', 900, 1.1, sfx, { lfo: { rate: 2.5, depth: 350, target: 'freq' } })
  const loops = [rumble, gravel, wind, air, nitroGas, nitroHiss, nitroRoar, boostWhoosh]
  const opps = new Map<number, Engine>()

  const level = (l: Loop, v: number, tc = 0.05) => l.gain.gain.setTargetAtTime(v, ctx.currentTime, tc)

  let nextRoulette = 0
  let nextWarn = 0
  function applyContinuous(c: Continuous): void {
    const t = ctx.currentTime
    me.set(c.rpm, c.throttle, c.engine, c.nitro)
    squeal.set(c.skid)
    level(rumble, c.offroad * 0.7)
    level(gravel, c.offroad * 0.55)
    gravel.src.playbackRate.setTargetAtTime(0.6 + 0.8 * c.offroad, t, 0.1)
    wind.filter.frequency.setTargetAtTime(250 + 750 * c.wind, t, 0.2)
    level(wind, c.wind * 0.28, 0.25)
    level(air, c.wind * c.wind * 0.06, 0.25)
    level(nitroGas, c.nitro * 0.22, 0.04)
    level(nitroHiss, c.nitro * 0.12, 0.04)
    level(nitroRoar, c.nitro * 0.6, 0.06)
    level(boostWhoosh, c.boost * 0.22, 0.08)
    if (c.roulette && t >= nextRoulette) {
      hiss({ f0: 2300 + Math.random() * 600, q: 5, dur: 0.025, gain: 0.25, to: ui })
      nextRoulette = t + 0.075
    }
    if (c.warn !== null && t >= nextWarn) {
      tone({ f0: 980, dur: 0.09, gain: 0.22, to: ui })
      tone({ type: 'triangle', f0: 1960, dur: 0.06, gain: 0.05, to: ui })
      nextWarn = t + Math.min(0.5, Math.max(0.1, 0.08 + c.warn / 200))
    }
    const live = new Set<number>()
    for (const o of c.opps.slice(0, MAX_OPPS)) {
      live.add(o.id)
      let v = opps.get(o.id)
      if (!v) { v = engineVoice(engineBus, false); opps.set(o.id, v) }
      v.set(o.rpm, 1, o.gain * 0.7, o.nitro ? 1 : 0, o.pan)
    }
    for (const [id, v] of opps) {
      if (live.has(id)) continue
      v.fade()
      opps.delete(id)
      setTimeout(() => v.stop(), 600)
    }
  }

  // ---- 한 번 소리
  function whoosh(lv: number): void {
    hiss({ f0: 350, f1: 2000, dur: 0.4 + 0.08 * lv, gain: 0.3 + 0.08 * lv, q: 0.9, attack: 0.04 })
    hiss({ filter: 'lowpass', f0: 500, f1: 120, dur: 0.25, gain: 0.3 })
  }
  function clink(): void {
    ring([1850, 2780, 4100], 0.22, 0.12)
  }
  function thud(force: number, pan = 0): void {
    hiss({ filter: 'lowpass', f0: 420, f1: 70, dur: 0.28, gain: 0.45 + 0.45 * force, pan })
    tone({ f0: 62, f1: 34, dur: 0.3, gain: 0.35 + 0.45 * force, pan })
  }
  const ITEM_USE: Partial<Record<ItemId, () => void>> = {
    blue: () => whoosh(2),
    blue3: () => whoosh(2),
    // 실드·고양이는 상태가 켜질 때(shieldOn·cat), 기어는 기어 수가 늘 때(gear), 던지고 쏘는 것은 물체가 생길 때(spawn) 소리를 낸다
    gull: () => hiss({ f0: 600, f1: 1500, dur: 0.35, gain: 0.2, q: 0.8 }),
    remote: () => tone({ type: 'triangle', f0: 900, f1: 1300, dur: 0.15, gain: 0.1, lp: 2500 }),
  }
  function spawn(kind: ObjectKind, g: number, pan: number): void {
    switch (kind) {
      case 'banana':
        tone({ f0: 300, f1: 140, dur: 0.12, gain: 0.3 * g, pan })
        hiss({ filter: 'lowpass', f0: 900, dur: 0.06, gain: 0.15 * g, pan })
        break
      case 'ice':
        tone({ type: 'triangle', f0: 1400, f1: 600, dur: 0.16, gain: 0.18 * g, pan, lp: 3000 })
        hiss({ filter: 'highpass', f0: 3500, dur: 0.14, gain: 0.16 * g, pan })
        break
      case 'bow':
        // 시위 퉁 + 바람 가르는 소리
        tone({ type: 'triangle', f0: 190, f1: 160, dur: 0.22, gain: 0.3 * g, pan, lp: 1200 })
        hiss({ f0: 1800, f1: 900, dur: 0.12, gain: 0.18 * g, q: 1.5, pan })
        break
      case 'bomb':
        hiss({ f0: 300, f1: 900, dur: 0.25, gain: 0.2 * g, q: 1, pan, attack: 0.03 })
        break
      case 'orb':
        tone({ type: 'triangle', f0: 95, dur: 0.35, gain: 0.14 * g, pan, vib: 31, lp: 900 })
        hiss({ f0: 2600, f1: 1200, dur: 0.3, gain: 0.12 * g, q: 3, pan })
        break
      case 'rocket':
        hiss({ f0: 450, f1: 2200, dur: 0.6, gain: 0.4 * g, q: 0.8, attack: 0.02, pan })
        hiss({ filter: 'lowpass', f0: 160, dur: 0.75, gain: 0.5 * g, pan })
        break
      case 'drone': tone({ type: 'sawtooth', f0: 175, f1: 210, dur: 0.6, gain: 0.1 * g, pan, vib: 18, attack: 0.05, lp: 1400 }); break
    }
  }

  function play(e: SoundEvent): void {
    switch (e.kind) {
      case 'count': tone({ f0: 660, dur: 0.2, gain: 0.35, to: ui }); break
      case 'go':
        tone({ f0: 990, dur: 0.55, gain: 0.38, to: ui })
        tone({ f0: 1980, dur: 0.35, gain: 0.08, to: ui })
        break
      case 'finish':
        [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: i === 3 ? 0.8 : 0.2, gain: 0.3, at: i * 0.11, to: ui }))
        break
      case 'shift':
        me.shift()
        // 변속기 철컥
        hiss({ filter: 'bandpass', f0: 1800, q: 2, dur: 0.03, gain: 0.08 })
        break
      case 'driftStart': hiss({ f0: 1900, f1: 1300, dur: 0.16, gain: 0.18, q: 6 }); break
      case 'driftLevel': tone({ type: 'triangle', f0: [0, 660, 880, 1175][Math.min(3, e.level)], dur: 0.16, gain: 0.2, to: ui }); break
      case 'turbo': whoosh(e.level); break
      case 'nitroOn':
        // 밸브가 열리며 가스가 확 터지는 소리
        hiss({ filter: 'highpass', f0: 2000, dur: 0.3, gain: 0.35, attack: 0.002 })
        hiss({ filter: 'lowpass', f0: 600, f1: 120, dur: 0.3, gain: 0.35 })
        break
      case 'land':
        thud(e.force)
        if (e.force > 0.3) ring([610, 1530], 0.15, 0.06 * e.force)
        break
      case 'crash':
        thud(e.force)
        hiss({ filter: 'highpass', f0: 1600, dur: 0.08, gain: 0.25 + 0.3 * e.force }) // 찌그러지는 소리
        ring([431, 1187, 2383, 3517], 0.45 + 0.4 * e.force, 0.06 + 0.12 * e.force)
        break
      case 'offCourse':
        tone({ type: 'triangle', f0: 392, dur: 0.15, gain: 0.22, to: ui })
        tone({ type: 'triangle', f0: 294, dur: 0.22, gain: 0.22, at: 0.16, to: ui })
        break
      case 'respawn': tone({ f0: 330, f1: 880, dur: 0.4, gain: 0.25, to: ui }); break
      case 'roulette': break // 도는 동안 딸깍(이어지는 소리)
      case 'itemGet':
        tone({ type: 'triangle', f0: 1319, dur: 0.14, gain: 0.25, to: ui })
        tone({ type: 'triangle', f0: 1760, dur: 0.3, gain: 0.25, at: 0.08, to: ui })
        break
      case 'itemUse': ITEM_USE[e.item]?.(); break
      case 'spawn': spawn(e.obj, e.gain, e.pan); break
      case 'blast':
        hiss({ filter: 'lowpass', f0: 1600, f1: 90, dur: 1.1, gain: 0.75 * e.gain, pan: e.pan, attack: 0.004 })
        tone({ f0: 55, f1: 28, dur: 0.7, gain: 0.6 * e.gain, pan: e.pan })
        hiss({ filter: 'bandpass', f0: 600, q: 0.6, dur: 1.4, gain: 0.25 * e.gain, pan: e.pan, attack: 0.05, buf: crackle }) // 파편
        break
      case 'stun':
        thud(0.4)
        tone({ type: 'triangle', f0: 650, f1: 200, dur: 0.6, gain: 0.18, vib: 12, lp: 2000 })
        break
      case 'freeze':
        hiss({ filter: 'highpass', f0: 3200, dur: 0.35, gain: 0.25, buf: crackle }) // 얼음 갈라짐
        ring([2100, 2950, 4200], 0.5, 0.06)
        break
      case 'shieldOn': tone({ f0: 420, f1: 840, dur: 0.55, gain: 0.2, vib: 6, attack: 0.05 }); break
      case 'shieldOff': tone({ f0: 760, f1: 300, dur: 0.35, gain: 0.15 }); break
      case 'cat':
        // 야옹(음높이가 올랐다 내려온다, 콧소리 필터) + 돌진
        tone({ type: 'sawtooth', f0: 620, f1: 1050, dur: 0.15, gain: 0.1, lp: 1800 })
        tone({ type: 'sawtooth', f0: 1050, f1: 600, dur: 0.24, gain: 0.1, at: 0.14, lp: 1800 })
        whoosh(2)
        break
      case 'gull':
        for (const at of [0, 0.22]) tone({ type: 'sawtooth', f0: 1300, f1: 800, dur: 0.2, gain: 0.1, vib: 38, at, lp: 2600 })
        break
      case 'jam':
        hiss({ f0: 1600, dur: 0.45, gain: 0.2, q: 0.7 })
        tone({ type: 'triangle', f0: 60, dur: 0.45, gain: 0.08, vib: 50 })
        break
      case 'warn': break // 경고 동안 삐 소리(이어지는 소리)
      case 'slip':
        whoosh(1)
        tone({ type: 'triangle', f0: 1568, dur: 0.22, gain: 0.12, to: ui })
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
      squeal.stop()
      for (const l of loops) l.stop()
      for (const v of opps.values()) v.stop()
      opps.clear()
      void ctx.close().catch(() => {})
    },
  }
}
