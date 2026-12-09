// 펨트랩 판 진행(설계 §4.2·§4.5): 방장이 사건 순서를 정하고, 끊기면 다음 좌석이 이어받아 상태 전체(snap)를 보낸다.
// 시계·연결은 주입받는다(시험에서 가짜로 돌린다). React를 모른다.
import { apply, phaseDone, type MatchEvent, type MatchState, type NewEvent } from './match.ts'

/** 보기 전용 위치(판정 무관): 달리기 중 캐릭터, 배치 중 끌고 있는 사물 */
export type Pos =
  | { m: 'run'; x: number; y: number; f: 1 | -1; e?: 'goal' | 'dead' | 'time'; r: number; /** 자세 번호(draw.ts POSE_CODE), 그리기 전용 */ s?: number; /** 끝난 까닭 번호(fx.ts HOW_CODE), 그리기 전용 */ h?: number; /** 이 사람이 아는 무너지는 발판을 밟은 걸음 [id, 걸음, …](v6). 내 화면 달리기용, 판정은 기록 전체를 함께 다시 돌린다 */ c?: number[] }
  | { m: 'place'; cx: number; cy: number; rot: number; r: number }

export type Msg =
  | { k: 'ev'; e: MatchEvent }
  | { k: 'snap'; s: MatchState }
  | { k: 'req'; r: { t: 'pick'; slot: number } | { t: 'place'; x: number; y: number; rot: number } | { t: 'run'; input: number[] } | { t: 'cap'; pct: number } }
  | { k: 'hb'; seq: number; /** 상태 지문(stateHash): 같은 번호인데 다르면 갈라진 것 */ h?: number; /** 게임 코드 버전(logic.version): 다르면 새로고침 안내 */ v?: number }
  | { k: 'pos'; p: Pos }

export type Net = {
  send(m: Msg, urgent: boolean): void
  onMessage(cb: (m: Msg, from: number) => void): () => void
}

/** 이 시간 동안 소식이 없으면 끊긴 좌석 */
export const ALIVE_MS = 3_500
/** 처음 이 시간은 모두 살아 있는 것으로 친다(연결이 열리는 동안) */
export const GRACE_MS = 6_000
export const HB_MS = 1_000

/** 상태 지문(FNV-1a, JSON 문자열). 같은 사건 열이면 같은 값 */
const hashes = new WeakMap<MatchState, number>()
export function stateHash(st: MatchState): number {
  const hit = hashes.get(st)
  if (hit !== undefined) return hit
  const txt = JSON.stringify(st)
  let h = 0x811c9dc5
  for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 0x01000193) >>> 0
  hashes.set(st, h)
  return h
}

/** 상태 순서: 번호가 크면 앞서고, 번호가 같으면 지문이 작은 쪽을 고른다(모두가 같은 하나로 모인다) */
function ahead(a: { seq: number; h: number }, b: { seq: number; h: number }): boolean {
  return a.seq > b.seq || (a.seq === b.seq && a.h < b.h)
}

/** 내 달리기 기록이 상태에 없으면 다시 보낸다(갈라진 상태를 맞추다 빠졌을 때) */
export const RERUN_MS = 1_500

export class Session {
  state: MatchState
  readonly mySeat: number
  private now: () => number
  private net: Net | null
  private heard: number[]
  private behind: number[]
  private pending = new Map<number, MatchEvent>()
  private wasHost: boolean
  private readonly version: number | null
  private peerVer: (number | null)[]
  private myRun: { round: number; input: number[]; at: number } | null = null
  private lastHb = -Infinity
  private off: (() => void) | null = null
  private listeners = new Set<() => void>()
  readonly peers: (Pos | null)[]

  constructor(o: { state: MatchState; mySeat: number; now: () => number; net: Net | null; version?: number }) {
    this.state = o.state
    this.version = o.version ?? null
    this.mySeat = o.mySeat
    this.now = o.now
    this.net = o.net
    const t = o.now() + GRACE_MS - ALIVE_MS
    this.heard = Array.from({ length: o.state.seats }, () => t)
    this.behind = Array.from({ length: o.state.seats }, () => 0)
    this.peers = Array.from({ length: o.state.seats }, () => null)
    this.peerVer = Array.from({ length: o.state.seats }, () => null)
    this.wasHost = this.host() === this.mySeat
    if (o.net) this.off = o.net.onMessage((m, from) => this.receive(m, from))
  }

  dispose() { this.off?.(); this.off = null; this.listeners.clear() }
  subscribe(cb: () => void): () => void { this.listeners.add(cb); return () => { this.listeners.delete(cb) } }
  private changed() { for (const cb of this.listeners) cb() }

  alive(seat: number): boolean {
    return seat === this.mySeat || this.now() - this.heard[seat] < ALIVE_MS
  }
  aliveSeats(): number[] {
    return Array.from({ length: this.state.seats }, (_, i) => i).filter((s) => this.alive(s))
  }
  /** 방장 = 지금 연결된 좌석 중 가장 작은 번호 */
  host(): number {
    for (let s = 0; s < this.state.seats; s++) if (this.alive(s)) return s
    return this.mySeat
  }
  get isHost(): boolean { return this.host() === this.mySeat }

  private send(m: Msg, urgent: boolean) { this.net?.send(m, urgent) }

  private adopt(e: MatchEvent) {
    const r = apply(this.state, e)
    if (!r.used) return false
    this.state = r.state
    return true
  }

  /** 방장: 사건을 만들어 적용해 보고, 맞으면 모두에게 보낸다 */
  private emit(e: NewEvent): boolean {
    const ev = { ...e, seq: this.state.seq + 1 } as MatchEvent
    const r = apply(this.state, ev)
    if (!r.ok) return false
    this.state = r.state
    this.send({ k: 'ev', e: ev }, true)
    this.changed()
    return true
  }

  private handleReq(seat: number, r: Extract<Msg, { k: 'req' }>['r']) {
    if (r.t === 'pick') this.emit({ t: 'pick', seat, slot: r.slot })
    else if (r.t === 'place') this.emit({ t: 'place', seat, x: r.x, y: r.y, rot: r.rot })
    else if (r.t === 'run') this.emit({ t: 'run', seat, input: r.input })
    else if (r.t === 'cap') this.emit({ t: 'cap', seat, pct: r.pct })
  }

  private request(r: Extract<Msg, { k: 'req' }>['r']) {
    if (this.isHost) this.handleReq(this.mySeat, r)
    else this.send({ k: 'req', r }, true)
  }
  pick(slot: number) { this.request({ t: 'pick', slot }) }
  /** 내 핸디캡(%, v13) */
  setCap(pct: number) { this.request({ t: 'cap', pct }) }
  place(x: number, y: number, rot: number) { this.request({ t: 'place', x, y, rot }) }
  submitRun(input: number[]) {
    this.myRun = { round: this.state.round, input: [...input], at: this.now() }
    this.request({ t: 'run', input })
  }
  /** 게임 코드 버전이 나와 다른 좌석(새로고침하지 않은 화면) */
  staleSeats(): number[] {
    if (this.version === null) return []
    return this.peerVer.flatMap((v, i) => (v !== null && v !== this.version ? [i] : []))
  }
  sendPos(p: Pos) { this.send({ k: 'pos', p }, false) }

  receive(m: Msg, from: number) {
    if (!Number.isInteger(from) || from < 0 || from >= this.state.seats || from === this.mySeat || !m || typeof m !== 'object') return
    this.heard[from] = this.now()
    switch (m.k) {
      case 'ev': {
        const e = m.e
        if (!e || typeof e.seq !== 'number' || e.seq <= this.state.seq) return
        this.pending.set(e.seq, e)
        let moved = false
        for (let next = this.pending.get(this.state.seq + 1); next; next = this.pending.get(this.state.seq + 1)) {
          this.pending.delete(next.seq)
          if (!this.adopt(next)) break
          moved = true
        }
        for (const k of this.pending.keys()) if (k <= this.state.seq) this.pending.delete(k)
        if (moved) this.changed()
        return
      }
      case 'snap':
        if (!m.s || typeof m.s.seq !== 'number') return
        // 새 방장이 보낸 상태는 받는다. 그 밖에는 앞선 상태(번호가 크거나, 같은 번호면 지문이 작은 쪽)만
        if (from !== this.host() && !ahead({ seq: m.s.seq, h: stateHash(m.s) }, { seq: this.state.seq, h: stateHash(this.state) })) return
        this.state = m.s
        for (const k of [...this.pending.keys()]) if (k <= m.s.seq) this.pending.delete(k)
        this.changed()
        return
      case 'req':
        if (this.isHost && m.r) this.handleReq(from, m.r)
        return
      case 'hb': {
        if (typeof m.v === 'number') this.peerVer[from] = m.v
        if (typeof m.seq !== 'number') return
        // 상대가 뒤처졌거나 같은 번호인데 상태가 갈라졌으면(방장이 둘이던 때 등) 두 번 연속일 때 상태 전체를 보낸다.
        // 누가 보내든 모두가 '앞선 상태' 하나로 모인다
        const mine = { seq: this.state.seq, h: stateHash(this.state) }
        const theirs = { seq: m.seq, h: typeof m.h === 'number' ? m.h : mine.h }
        if (ahead(mine, theirs)) {
          if (++this.behind[from] >= 2) { this.behind[from] = 0; this.send({ k: 'snap', s: this.state }, true) }
        } else this.behind[from] = 0
        return
      }
      case 'pos':
        this.peers[from] = m.p
        return
    }
  }

  /** 자주(100ms 안팎) 부른다: 심장 박동, 방장 승계, 단계 마감 */
  tick() {
    const now = this.now()
    if (now - this.lastHb >= HB_MS) {
      this.lastHb = now
      this.send({ k: 'hb', seq: this.state.seq, h: stateHash(this.state), ...(this.version !== null ? { v: this.version } : {}) }, true)
    }
    const r = this.myRun
    const st0 = this.state
    if (r && st0.phase === 'run' && st0.round === r.round && st0.runs[this.mySeat] === null && now - r.at >= RERUN_MS) {
      r.at = now
      this.request({ t: 'run', input: r.input })
    }
    const host = this.isHost
    if (host && !this.wasHost) this.send({ k: 'snap', s: this.state }, true)
    this.wasHost = host
    if (!host) return
    const st = this.state
    if (st.phase === 'over') return
    if (now >= st.end || phaseDone(st, this.aliveSeats())) this.emit({ t: 'next', at: now })
  }
}
