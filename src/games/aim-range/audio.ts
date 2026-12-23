// 짧은 효과음(Web Audio 합성, 파일 없음). 화면 전용.
let ctx: AudioContext | null = null

function beep(freq: number, ms: number, gain: number, type: OscillatorType): void {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(gain, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + ms / 1000)
  } catch {
    // 소리를 낼 수 없으면 조용히 넘어간다
  }
}

export const playHit = (): void => beep(1320, 70, 0.12, 'sine')
export const playShot = (): void => beep(180, 35, 0.05, 'square')
export const playHead = (): void => beep(1980, 80, 0.14, 'triangle')
export const playKill = (): void => beep(660, 160, 0.16, 'sine')
