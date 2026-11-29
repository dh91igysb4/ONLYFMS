// 시험 전용: Supabase 브로드캐스트 채널과 RTCPeerConnection 가짜 (peer·mesh 시험이 함께 쓴다)
import type { ChannelLike, DataChannelLike, RTCPeerConnectionLike } from './peer.ts'

// ---- 가짜 채널: 같은 hub의 다른 채널에만 브로드캐스트를 넘긴다(Supabase는 기본으로 자기에게 되돌리지 않는다)
type Listener = { event: string; cb: (msg: { payload: unknown }) => void }
export function channelHub() {
  const all: FakeChannel[] = []
  const sent: { event: string; payload: unknown }[] = []
  class FakeChannel implements ChannelLike {
    listeners: Listener[] = []
    subscribed = false
    unsubscribed = false
    constructor() { all.push(this) }
    on(_type: 'broadcast', filter: { event: string }, cb: (msg: { payload: unknown }) => void) {
      this.listeners.push({ event: filter.event, cb })
      return this
    }
    subscribe(cb?: (status: string) => void) {
      queueMicrotask(() => { this.subscribed = true; cb?.('SUBSCRIBED') })
      return this
    }
    send(msg: { type: 'broadcast'; event: string; payload: unknown }) {
      sent.push({ event: msg.event, payload: msg.payload })
      for (const c of all) {
        if (c === this) continue
        for (const l of c.listeners) {
          if (l.event !== msg.event) continue
          // 받는 순간 구독 중인 채널에만(Supabase처럼 놓친 메시지는 다시 오지 않는다)
          queueMicrotask(() => { if (c.subscribed && !c.unsubscribed) l.cb({ payload: msg.payload }) })
        }
      }
      return Promise.resolve('ok')
    }
    unsubscribe() { this.unsubscribed = true; return Promise.resolve('ok') }
  }
  return { make: () => new FakeChannel(), sent }
}

// ---- 가짜 RTC: offer/answer가 둘 다 놓이면 DataChannel 한 쌍을 잇는다. works=false면 끝내 열리지 않는다
/** openDelayMs: 진짜 브라우저처럼 답을 놓은 뒤 연결이 열리기까지 걸리는 시간(가짜 타이머) */
export function rtcHub(works: boolean | ((a?: string, b?: string) => boolean) = true, openDelayMs = 0) {
  const pcs: FakePC[] = []
  class FakeDC implements DataChannelLike {
    readyState: 'connecting' | 'open' | 'closed' = 'connecting'
    binaryType = 'blob'
    onopen: (() => void) | null = null
    onclose: (() => void) | null = null
    onmessage: ((e: { data: unknown }) => void) | null = null
    peer: FakeDC | null = null
    send(d: ArrayBuffer) {
      const p = this.peer
      if (this.readyState !== 'open' || !p) throw new Error('not open')
      queueMicrotask(() => p.onmessage?.({ data: d }))
    }
    close() {
      if (this.readyState === 'closed') return
      this.readyState = 'closed'
      this.onclose?.()
      // 한쪽이 닫히면 다른 쪽도 곧 닫힌다
      const p = this.peer
      if (p) queueMicrotask(() => p.close())
    }
  }
  let seq = 0
  // gathered: 주소 모으기가 끝난 뒤의 설명(후보가 SDP 안에 들어 있다). 진짜 브라우저의 localDescription처럼
  type Desc = { type: string; sdp: string; for?: string; gathered?: boolean }
  class FakePC implements RTCPeerConnectionLike {
    onicecandidate: ((e: { candidate: unknown }) => void) | null = null
    ondatachannel: ((e: { channel: DataChannelLike }) => void) | null = null
    onicegatheringstatechange: (() => void) | null = null
    onconnectionstatechange: (() => void) | null = null
    iceGatheringState = 'new'
    connectionState = 'new'
    get localDescription() { return this.local && (this.iceGatheringState === 'complete' ? { ...this.local, gathered: true } : this.local) }
    local: Desc | null = null
    remote: Desc | null = null
    dc: FakeDC | null = null
    closed = false
    opts: unknown
    constructor(readonly tag?: string) { pcs.push(this) }
    createDataChannel(_label: string, opts: unknown) { this.opts = opts; this.dc = new FakeDC(); return this.dc }
    async createOffer() { return { type: 'offer', sdp: `o${++seq}` } }
    async createAnswer() { return { type: 'answer', sdp: `a${++seq}`, for: this.remote?.sdp } }
    async setLocalDescription(d: unknown) {
      this.local = d as Desc
      this.iceGatheringState = 'gathering'
      // 주소 모으기는 잠시 걸린다(가짜 타이머 30ms)
      setTimeout(() => {
        this.onicecandidate?.({ candidate: { c: 1 } })
        this.iceGatheringState = 'complete'
        this.onicegatheringstatechange?.()
        this.onicecandidate?.({ candidate: null })
      }, 30)
    }
    async setRemoteDescription(d: unknown) {
      const desc = d as Desc
      if (this.closed) throw new Error('InvalidStateError: closed')
      // 진짜 RTCPeerConnection처럼: 이미 답을 받았거나, 내 offer가 아닌 답이면 거절한다
      if (desc.type === 'answer' && (this.remote || this.local?.sdp !== desc.for)) throw new Error('InvalidStateError')
      this.remote = desc
      this.tryLink()
    }
    async addIceCandidate() {}
    close() { this.closed = true; if (this.dc) this.dc.close() }
    tryLink() {
      if (works === false) return
      for (const offerer of pcs) {
        if (offerer.closed || !offerer.dc || !offerer.remote || offerer.dc.peer) continue
        const answerer = pcs.find((p) => !p.closed && !p.dc && p.local?.sdp === offerer.remote!.sdp)
        if (!answerer) continue
        // 따로 오는 후보 메시지를 쓰지 않으므로, 양쪽 설명이 모두 후보를 품고 있어야 열린다
        if (!offerer.remote.gathered || !answerer.remote?.gathered) continue
        if (typeof works === 'function' && !works(offerer.tag, answerer.tag)) continue
        const mine = offerer.dc
        const theirs = new FakeDC()
        mine.peer = theirs
        theirs.peer = mine
        const open = () => {
          if (offerer.closed || answerer.closed) return
          answerer.ondatachannel?.({ channel: theirs })
          mine.readyState = 'open'
          theirs.readyState = 'open'
          mine.onopen?.()
          theirs.onopen?.()
        }
        if (openDelayMs > 0) setTimeout(open, openDelayMs)
        else queueMicrotask(open)
      }
    }
  }
  return { make: (tag?: string) => new FakePC(tag), pcs }
}

