import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { channelHub, rtcHub } from './testFakes.ts'
import {
  CONNECT_TIMEOUT_MS,
  RELAY_HZ,
  openLink,
  type RealtimeLink,
} from './peer.ts'

const flush = async (n = 20) => { for (let i = 0; i < n; i++) await Promise.resolve() }
/** 마이크로태스크를 비우고, 주소 모으기(가짜 30ms)가 끝나도록 시간을 조금씩 흘린다(연결이 열리는 시험용) */
const settle = async (n = 20) => {
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < n; i++) await Promise.resolve()
    vi.advanceTimersByTime(40)
  }
  for (let i = 0; i < n; i++) await Promise.resolve()
}
const bytes = (...v: number[]) => new Uint8Array(v).buffer
const got = (link: RealtimeLink) => {
  const out: number[][] = []
  link.onMessage((d) => out.push(Array.from(new Uint8Array(d))))
  return out
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

function pair(works = true) {
  const ch = channelHub()
  const rtc = rtcHub(works)
  const a = openLink({ matchId: 'm1', mySeat: 0, channel: ch.make(), rtc: rtc.make })
  const b = openLink({ matchId: 'm1', mySeat: 1, channel: ch.make(), rtc: rtc.make })
  return { a, b, ch, rtc }
}

test('seat 0 offers, seat 1 answers, both reach direct and exchange bytes', async () => {
  const { a, b, rtc, ch } = pair()
  expect(a.status()).toBe('connecting')
  await settle()
  expect(a.status()).toBe('direct')
  expect(b.status()).toBe('direct')
  // 좌석 0만 DataChannel을 만든다. 순서 없음·재전송 없음
  expect(rtc.pcs.filter((p) => p.dc).length).toBe(1)
  expect(rtc.pcs.find((p) => p.dc)!.opts).toEqual({ ordered: false, maxRetransmits: 0 })
  const fromA = got(b)
  const fromB = got(a)
  a.send(bytes(1, 2, 3))
  b.send(bytes(9))
  await settle()
  expect(fromA).toEqual([[1, 2, 3]])
  expect(fromB).toEqual([[9]])
  // 직접 연결 중에는 상태를 채널로 보내지 않는다
  expect(ch.sent.filter((s) => s.event === 's')).toEqual([])
})

test('falls back to relay after CONNECT_TIMEOUT_MS and still delivers', async () => {
  const { a, b } = pair(false)
  const statuses: string[] = []
  a.onStatus((s) => statuses.push(s))
  await flush()
  expect(a.status()).toBe('connecting')
  vi.advanceTimersByTime(CONNECT_TIMEOUT_MS - 1)
  expect(a.status()).toBe('connecting')
  vi.advanceTimersByTime(1)
  expect(a.status()).toBe('relay')
  expect(b.status()).toBe('relay')
  expect(statuses).toEqual(['relay'])
  const fromA = got(b)
  a.send(bytes(7, 8))
  await flush()
  expect(fromA).toEqual([[7, 8]])
})

test('relay sends at most RELAY_HZ, keeping the latest packet', async () => {
  const { a, b, ch } = pair(false)
  await flush()
  vi.advanceTimersByTime(CONNECT_TIMEOUT_MS)
  const fromA = got(b)
  const gap = 1000 / RELAY_HZ
  a.send(bytes(1)) // 바로 나간다
  a.send(bytes(2)) // 다음 슬롯을 기다리다
  a.send(bytes(3)) // 2를 덮어쓴다
  await flush()
  expect(fromA).toEqual([[1]])
  vi.advanceTimersByTime(gap - 1)
  await flush()
  expect(fromA).toEqual([[1]])
  vi.advanceTimersByTime(1)
  await flush()
  expect(fromA).toEqual([[1], [3]])
  expect(ch.sent.filter((s) => s.event === 's').length).toBe(2)
  // 1초 동안 매 틱 보내도 RELAY_HZ번 남짓
  for (let i = 0; i < 60; i++) { a.send(bytes(i)); vi.advanceTimersByTime(1000 / 60) }
  await flush()
  expect(ch.sent.filter((s) => s.event === 's').length).toBeLessThanOrEqual(2 + RELAY_HZ + 1)
})

test('a late DataChannel upgrades relay to direct', async () => {
  const ch = channelHub()
  const rtc = rtcHub()
  const a = openLink({ matchId: 'm1', mySeat: 0, channel: ch.make(), rtc: rtc.make })
  await settle()
  vi.advanceTimersByTime(CONNECT_TIMEOUT_MS)
  expect(a.status()).toBe('relay') // 상대가 아직 안 들어옴
  const b = openLink({ matchId: 'm1', mySeat: 1, channel: ch.make(), rtc: rtc.make })
  await settle()
  expect(a.status()).toBe('direct')
  expect(b.status()).toBe('direct')
})

test('close unsubscribes the channel and closes the peer', async () => {
  const ch = channelHub()
  const rtc = rtcHub()
  const chan = ch.make()
  const a = openLink({ matchId: 'm1', mySeat: 0, channel: chan, rtc: rtc.make })
  await settle()
  a.close()
  expect(a.status()).toBe('closed')
  expect(chan.unsubscribed).toBe(true)
  expect(rtc.pcs.every((p) => p.closed)).toBe(true)
  a.send(bytes(1)) // 닫힌 뒤에는 조용히 무시
  vi.advanceTimersByTime(CONNECT_TIMEOUT_MS)
  expect(a.status()).toBe('closed')
})

test('urgent packets skip the relay limit and do not replace the pending one', async () => {
  const { a, b } = pair(false)
  await flush()
  vi.advanceTimersByTime(CONNECT_TIMEOUT_MS)
  const fromA = got(b)
  a.send(bytes(1))
  a.send(bytes(2)) // 다음 슬롯을 기다린다
  a.send(bytes(42), true) // 바로 나간다
  await flush()
  expect(fromA).toEqual([[1], [42]])
  vi.advanceTimersByTime(1000 / RELAY_HZ)
  await flush()
  expect(fromA).toEqual([[1], [42], [2]])
})

test('both sides subscribing at the same moment still reach direct (최종 리뷰 I4a)', async () => {
  const { a, b } = pair()
  await settle(60)
  expect(a.status()).toBe('direct')
  expect(b.status()).toBe('direct')
  const fromA = got(b)
  a.send(bytes(5))
  await settle()
  expect(fromA).toEqual([[5]])
})

test('a refreshed seat reconnects directly (최종 리뷰 I4b)', async () => {
  for (const seat of [0, 1] as const) {
    const ch = channelHub()
    const rtc = rtcHub()
    const links = [openLink({ matchId: 'm1', mySeat: 0, channel: ch.make(), rtc: rtc.make }), openLink({ matchId: 'm1', mySeat: 1, channel: ch.make(), rtc: rtc.make })]
    await settle(60)
    expect(links.map((l) => l.status())).toEqual(['direct', 'direct'])
    links[seat].close()
    const again = openLink({ matchId: 'm1', mySeat: seat, channel: ch.make(), rtc: rtc.make })
    await settle(80)
    const other = links[1 - seat]
    expect(again.status()).toBe('direct')
    expect(other.status()).toBe('direct')
    const got2 = got(again)
    other.send(bytes(seat + 1))
    await settle()
    expect(got2).toEqual([[seat + 1]])
  }
})

test('a hi that arrives while the connection is still opening does not restart it (실제 브라우저 시험: ICE가 바로 failed)', async () => {
  const ch = channelHub()
  const rtc = rtcHub(true, 300)
  const a = openLink({ matchId: 'm1', mySeat: 0, channel: ch.make(), rtc: rtc.make })
  const b = openLink({ matchId: 'm1', mySeat: 1, channel: ch.make(), rtc: rtc.make })
  await flush(60)
  // 열리는 동안 좌석 1이 인사를 또 보내도(예: 늦게 온 구독 인사·답 인사) 좌석 0은 offer를 다시 내지 않는다
  for (let i = 0; i < 5; i++) {
    vi.advanceTimersByTime(50)
    await flush(20)
  }
  vi.advanceTimersByTime(300)
  await flush(40)
  expect(rtc.pcs.filter((p) => p.dc).length).toBe(1)
  expect(a.status()).toBe('direct')
  expect(b.status()).toBe('direct')
})

test('offer and answer carry the gathered candidates; no separate ice messages', async () => {
  const { a, ch } = pair()
  await settle(40)
  expect(a.status()).toBe('direct')
  const sigs = ch.sent.filter((x) => x.event === 'sig').map((x) => x.payload as { kind: string; data?: { gathered?: boolean } })
  expect(sigs.some((x) => x.kind === 'ice')).toBe(false)
  for (const x of sigs.filter((y) => y.kind === 'offer' || y.kind === 'answer')) expect(x.data?.gathered).toBe(true)
})
