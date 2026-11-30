// 상대마다 왕복 지연(ms)을 잰다(2026-11-30 충돌 공평성). 최근 RTT_SAMPLES개의 중앙값: 한 번 튄 값에 흔들리지 않게.
export const RTT_SAMPLES = 5
export type Rtt = { samples: number[] }

export const newRtt = (): Rtt => ({ samples: [] })

export function addRtt(r: Rtt, ms: number): void {
  if (!Number.isFinite(ms) || ms < 0) return
  r.samples.push(ms)
  if (r.samples.length > RTT_SAMPLES) r.samples.shift()
}

export function rttOf(r: Rtt): number | null {
  if (r.samples.length === 0) return null
  const s = [...r.samples].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}
