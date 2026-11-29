// N명(2~6) 메시 연결 (멀티 설계 §3). 좌석 쌍마다 1대1 링크(`openLink`)를 하나씩 열어 직접 연결(WebRTC)을 맡기고,
// 대체 경로는 메시가 직접 한다: 직접 연결이 안 된 상대가 하나라도 있으면 보내는 사람당 브로드캐스트 한 번(RELAY_HZ로 묶음).
// 받는 쪽은 그 보낸 사람과 직접 연결돼 있으면 대체 경로 사본을 버린다(한 번만 받게).
// 쌍 (lo < hi)에서 lo가 1대1 링크의 좌석 0(offer), hi가 좌석 1. 신호는 한 채널에서 쌍마다 이벤트 이름을 나눈다.
import {
  RELAY_HZ,
  openLink,
  type ChannelLike,
  type LinkStatus,
  type RTCPeerConnectionLike,
  type RealtimeLink,
} from '../../duel/realtime/peer.ts'

export type MeshLink = {
  /** 모두에게. urgent: 대체 경로의 보내기 간격을 건너뛴다(드문 중요 메시지) */
  send(data: ArrayBuffer, urgent?: boolean): void
  onMessage(cb: (data: ArrayBuffer, fromSeat: number) => void): () => void
  /** 그 좌석과의 연결 상태 */
  status(seat: number): LinkStatus
  close(): void
}

export const meshChannelName = (roundId: string) => `multi-rt:${roundId}`

export type MeshOpts = {
  mySeat: number
  seats: number
  channel: ChannelLike
  /** 시험용: 상대 좌석마다 RTCPeerConnection */
  rtc?: (peer: number) => RTCPeerConnectionLike
}

function toB64(buf: ArrayBuffer): string {
  let s = ''
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b)
  return btoa(s)
}
function fromB64(s: string): ArrayBuffer {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out.buffer
}

export function openMesh(opts: MeshOpts): MeshLink {
  const { mySeat, seats, channel } = opts
  let closed = false
  const msgCbs = new Set<(d: ArrayBuffer, from: number) => void>()
  const deliver = (d: ArrayBuffer, from: number) => { for (const cb of msgCbs) cb(d, from) }
  const subCbs: ((s: string) => void)[] = []

  /** 한 쌍만 보는 채널: 신호 이벤트 이름에 쌍을 붙이고, 1대1 링크의 대체 경로('s')는 삼킨다(메시가 대신 보낸다) */
  const pairChannel = (lo: number, hi: number): ChannelLike => {
    const ev = (e: string) => `${e}:${lo}-${hi}`
    const self: ChannelLike = {
      on(type, filter, cb) {
        if (filter.event !== 's') channel.on(type, { event: ev(filter.event) }, cb)
        return self
      },
      subscribe(cb) {
        if (cb) subCbs.push(cb)
        return self
      },
      send(msg) {
        if (msg.event === 's') return Promise.resolve('ok')
        return channel.send({ ...msg, event: ev(msg.event) })
      },
      unsubscribe: () => Promise.resolve('ok'),
    }
    return self
  }

  const links = new Map<number, RealtimeLink>()
  for (let peer = 0; peer < seats; peer++) {
    if (peer === mySeat) continue
    const lo = Math.min(peer, mySeat)
    const hi = Math.max(peer, mySeat)
    const link = openLink({
      matchId: `${lo}-${hi}`,
      mySeat: mySeat === lo ? 0 : 1,
      channel: pairChannel(lo, hi),
      rtc: opts.rtc ? () => opts.rtc!(peer) : undefined,
    })
    link.onMessage((d) => deliver(d, peer))
    links.set(peer, link)
  }

  // ---- 대체 경로(보내는 사람당 한 번)
  const gap = 1000 / RELAY_HZ
  let lastRelay = -Infinity
  let pending: ArrayBuffer | null = null
  let relayTimer: ReturnType<typeof setTimeout> | null = null
  const relayNow = (d: ArrayBuffer) => {
    lastRelay = Date.now()
    void channel.send({ type: 'broadcast', event: 'ms', payload: { from: mySeat, b: toB64(d) } }).catch(() => {})
  }
  const needsRelay = () => [...links.values()].some((l) => l.status() === 'relay')

  channel
    .on('broadcast', { event: 'ms' }, (m) => {
      const p = m.payload as { from?: unknown; b?: unknown }
      if (closed || typeof p.from !== 'number' || p.from === mySeat || typeof p.b !== 'string') return
      const l = links.get(p.from)
      if (!l || l.status() === 'direct') return
      try { deliver(fromB64(p.b), p.from) } catch { /* 깨진 값은 버린다 */ }
    })
    .subscribe((st) => { for (const cb of subCbs) cb(st) })

  return {
    send(d, urgent = false) {
      if (closed) return
      for (const l of links.values()) if (l.status() === 'direct') l.send(d)
      if (!needsRelay()) return
      if (urgent) { relayNow(d); return }
      const wait = lastRelay + gap - Date.now()
      if (wait <= 0 && !relayTimer) { relayNow(d); return }
      pending = d
      if (!relayTimer) {
        relayTimer = setTimeout(() => {
          relayTimer = null
          if (pending && !closed) { const p = pending; pending = null; relayNow(p) }
        }, Math.max(0, wait))
      }
    },
    onMessage(cb) { msgCbs.add(cb); return () => { msgCbs.delete(cb) } },
    status: (seat) => (closed ? 'closed' : links.get(seat)?.status() ?? 'closed'),
    close() {
      if (closed) return
      closed = true
      if (relayTimer) clearTimeout(relayTimer)
      for (const l of links.values()) l.close()
      void channel.unsubscribe().catch(() => {})
      msgCbs.clear()
    },
  }
}
